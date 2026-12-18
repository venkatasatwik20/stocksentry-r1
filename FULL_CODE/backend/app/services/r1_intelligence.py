"""Read-only summaries over the ranked R1 lists and recorded manager checks.

Neither feature writes to the model, detector artifacts or submission predictions.
Dates refer to the organiser's synthetic replay, not a live intervention study.
"""

from __future__ import annotations

from collections import Counter, defaultdict
from datetime import date, timedelta
from typing import Iterable, TypeVar

from sqlalchemy import func, select, tuple_
from sqlalchemy.orm import Session

from app import models_r1 as m
from app.services.r1_lists import K, latest_run_id

ISSUES = ("phantom", "misplaced")
FOLLOW_UP_DAYS = 7
DETAIL_LIMIT = 200
T = TypeVar("T")


class NoListError(ValueError):
    """The requested analysis date has no model lists."""


def _batches(values: list[T], size: int = 200) -> Iterable[list[T]]:
    for index in range(0, len(values), size):
        yield values[index : index + size]


def list_period(db: Session, end: date | None) -> tuple[int, date, date, date]:
    run = latest_run_id(db)
    first, last = db.execute(
        select(func.min(m.ShelfFlag.date), func.max(m.ShelfFlag.date)).where(m.ShelfFlag.run_id == run)
    ).one()
    if run is None or first is None or last is None:
        raise NoListError("No ranked lists are loaded. Build the R1 serving bundle first.")
    end = end or last
    if not first <= end <= last:
        raise NoListError(f"Choose a report date from {first} to {last}.")
    return run, first, last, end


def _share(part: int, total: int) -> float:
    return round(100 * part / total, 1) if total else 0.0


def chain_intelligence(db: Session, end: date | None, days: int, store_format: str | None = None) -> dict:
    run, first, last, end = list_period(db, end)
    start = max(first, end - timedelta(days=days - 1))
    store_query = select(m.Store).order_by(m.Store.store_id)
    if store_format:
        store_query = store_query.where(m.Store.format == store_format)
    stores = list(db.scalars(store_query))
    store_ids = [store.store_id for store in stores]
    rows = db.execute(
        select(m.ShelfFlag, m.Sku)
        .join(m.Sku, m.Sku.sku_id == m.ShelfFlag.sku_id)
        .where(
            m.ShelfFlag.run_id == run,
            m.ShelfFlag.rank <= K,
            m.ShelfFlag.date.between(start, end),
            m.ShelfFlag.store_id.in_(store_ids),
        )
    ).all()
    shelf_days: dict[tuple[str, str], set[date]] = defaultdict(set)
    sku_meta: dict[str, m.Sku] = {}
    sku_stores: dict[str, set[str]] = defaultdict(set)
    sku_flags: Counter[str] = Counter()
    store_today: Counter[str] = Counter()
    store_margin: dict[str, float] = defaultdict(float)
    store_days = {(flag.store_id, flag.date) for flag, _ in rows}
    delisted_slots = 0
    for flag, sku in rows:
        if flag.predicted_type not in ISSUES:
            delisted_slots += 1
            continue
        shelf_days[(flag.store_id, flag.sku_id)].add(flag.date)
        sku_meta[flag.sku_id] = sku
        sku_stores[flag.sku_id].add(flag.store_id)
        sku_flags[flag.sku_id] += 1
        if flag.date == end:
            store_today[flag.store_id] += 1
            store_margin[flag.store_id] += max(0, flag.margin_at_risk_per_day_inr) * flag.confidence

    repeat = {key for key, dates in shelf_days.items() if len(dates) >= 2}
    store_unique = Counter(store for store, _ in shelf_days)
    store_repeat = Counter(store for store, _ in repeat)
    category_unique = Counter(sku_meta[sku].category for _, sku in shelf_days)
    category_repeat = Counter(sku_meta[sku].category for _, sku in repeat)
    sku_repeat = Counter(sku for _, sku in repeat)
    store_data = [
        {
            "store_id": st.store_id,
            "store_name": st.store_name,
            "format": st.format,
            "city": st.city,
            "flagged_shelves": store_unique[st.store_id],
            "repeat_shelves": store_repeat[st.store_id],
            "repeat_share_pct": _share(store_repeat[st.store_id], store_unique[st.store_id]),
            "today_flags": store_today[st.store_id],
            "margin_at_risk_per_day_inr": round(store_margin[st.store_id], 2),
            "days_with_lists": sum(store == st.store_id for store, _ in store_days),
        }
        for st in stores
    ]
    category_data = [
        {
            "category": category,
            "flagged_shelves": total,
            "repeat_shelves": category_repeat[category],
            "repeat_share_pct": _share(category_repeat[category], total),
        }
        for category, total in category_unique.items()
    ]
    cross_store = [
        {
            "sku_id": sku,
            "sku_name": sku_meta[sku].sku_name,
            "category": sku_meta[sku].category,
            "store_count": len(sku_stores[sku]),
            "flag_days": sku_flags[sku],
            "repeat_shelves": sku_repeat[sku],
            "store_ids": sorted(sku_stores[sku]),
            "store_dates": {store: max(shelf_days[(store, sku)]) for store in sku_stores[sku]},
        }
        for sku in sku_stores
        if len(sku_stores[sku]) >= 2
    ]
    return {
        "start": start,
        "end": end,
        "first_date": first,
        "last_date": last,
        "store_count": len(stores),
        "covered_store_days": len(store_days),
        "flagged_shelves": len(shelf_days),
        "repeat_shelves": len(repeat),
        "cross_store_skus": len(cross_store),
        "delisted_slots_excluded": delisted_slots,
        "margin_at_risk_per_day_inr": round(sum(store_margin.values()), 2),
        "stores": sorted(
            store_data, key=lambda row: (-row["repeat_share_pct"], -row["repeat_shelves"], row["store_id"])
        ),
        "categories": sorted(category_data, key=lambda row: (-row["repeat_shelves"], row["category"])),
        "cross_store": sorted(
            cross_store,
            key=lambda row: (-row["store_count"], -row["repeat_shelves"], -row["flag_days"], row["sku_id"]),
        )[:20],
    }


def _recovery_evidence(
    db: Session,
    run: int,
    items: list[tuple],
    start: date,
    end: date,
) -> tuple[dict, dict]:
    """Read only up to the selected date; group by shelf to avoid per-check queries."""
    keys = [(check.store_id, check.sku_id) for check, _, _, _ in items if check.outcome in ISSUES]
    sales: dict[tuple, list[tuple[date, int]]] = defaultdict(list)
    flags: dict[tuple, list[date]] = defaultdict(list)
    for batch in _batches(keys):
        inventory = m.DailyInventory
        for store, sku, day, units in db.execute(
            select(inventory.store_id, inventory.sku_id, inventory.date, inventory.units_sold).where(
                tuple_(inventory.store_id, inventory.sku_id).in_(batch), inventory.date.between(start, end)
            )
        ):
            sales[(store, sku)].append((day, units))
        flag = m.ShelfFlag
        for store, sku, day in db.execute(
            select(flag.store_id, flag.sku_id, flag.date).where(
                flag.run_id == run,
                flag.rank <= K,
                flag.predicted_type.in_(ISSUES),
                tuple_(flag.store_id, flag.sku_id).in_(batch),
                flag.date.between(start, end),
            )
        ):
            flags[(store, sku)].append(day)
    return sales, flags


def _follow_up(check: m.ShelfCheck, end: date, sales: list[tuple[date, int]], flags: list[date]) -> dict:
    through = min(end, check.business_date + timedelta(days=FOLLOW_UP_DAYS))
    points = [(day, units) for day, units in sales if check.business_date < day <= through]
    sale_days = [day for day, units in points if units > 0]
    observed_days = len({day for day, _ in points})
    if sale_days:
        status = "sale_observed"
    elif observed_days == FOLLOW_UP_DAYS:
        status = "no_sale_observed"
    elif observed_days:
        status = "monitoring"
    else:
        status = "awaiting_data"
    return {
        "status": status,
        "observed_days": observed_days,
        "observed_units": sum(units for _, units in points),
        "first_sale_date": min(sale_days) if sale_days else None,
        "reflagged": any(check.business_date < day <= through for day in flags),
    }


def recovery_tracker(db: Session, end: date | None, days: int, store_id: str | None) -> dict:
    run, first, last, end = list_period(db, end)
    start = max(first, end - timedelta(days=days - 1))
    check = m.ShelfCheck
    query = (
        select(check, m.Sku, m.Store, m.ShelfFlag)
        .join(m.Sku, m.Sku.sku_id == check.sku_id)
        .join(m.Store, m.Store.store_id == check.store_id)
        .outerjoin(m.ShelfFlag, m.ShelfFlag.flag_id == check.flag_id)
        .where(check.business_date.between(start, end))
        .order_by(check.business_date.desc(), check.check_id.desc())
    )
    if store_id is not None:
        query = query.where(check.store_id == store_id)
    records = db.execute(query).all()
    latest = {}
    for row in records:
        latest.setdefault((row[0].store_id, row[0].sku_id), row)
    items = list(latest.values())
    sales, flags = _recovery_evidence(db, run, items, start, end)
    rows = []
    for chk, sku, store, linked_flag in items:
        key = (chk.store_id, chk.sku_id)
        confirmed = chk.outcome in ISSUES
        follow = (
            _follow_up(chk, end, sales.get(key, []), flags.get(key, []))
            if confirmed
            else {
                "status": "not_applicable",
                "observed_days": 0,
                "observed_units": 0,
                "first_sale_date": None,
                "reflagged": False,
            }
        )
        rows.append(
            {
                "check_id": chk.check_id,
                "store_id": chk.store_id,
                "store_name": store.store_name,
                "sku_id": chk.sku_id,
                "sku_name": sku.sku_name,
                "category": sku.category,
                "business_date": chk.business_date,
                "outcome": chk.outcome,
                "action_recorded": chk.stock_entry_id is not None,
                "reorder_cases": chk.reorder_cases,
                "days_to_check": (chk.business_date - linked_flag.date).days if linked_flag else None,
                "estimated_daily_margin_inr": round(max(0, linked_flag.margin_at_risk_per_day_inr), 2)
                if confirmed and linked_flag
                else None,
                **follow,
            }
        )
    confirmed_rows = [row for row in rows if row["outcome"] in ISSUES]
    lags = [row["days_to_check"] for row in rows if row["days_to_check"] is not None]
    return {
        "start": start,
        "end": end,
        "first_date": first,
        "last_date": last,
        "store_id": store_id,
        "check_records": len(records),
        "checked_shelves": len(rows),
        "confirmed_issues": len(confirmed_rows),
        "actions_recorded": sum(row["action_recorded"] for row in confirmed_rows),
        "sale_observed": sum(row["status"] == "sale_observed" for row in confirmed_rows),
        "no_sale_observed": sum(row["status"] == "no_sale_observed" for row in confirmed_rows),
        "pending_monitoring": sum(row["status"] in ("awaiting_data", "monitoring") for row in confirmed_rows),
        "reflagged": sum(row["reflagged"] for row in confirmed_rows),
        "estimated_daily_margin_inr": round(
            sum(row["estimated_daily_margin_inr"] or 0 for row in confirmed_rows), 2
        ),
        "average_days_to_check": round(sum(lags) / len(lags), 1) if lags else None,
        "details_limit": DETAIL_LIMIT,
        "items": rows[:DETAIL_LIMIT],
    }
