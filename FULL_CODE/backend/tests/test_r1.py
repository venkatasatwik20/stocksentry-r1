"""R1 merge: the detector's lists served by the API, sign-in and roles, and the shelf-check loop
that reuses the original rule engine. Runs on the real R1 serving bundle (loaded once)."""

import csv
import dataclasses
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app import auth
from app.database import Base, engine
from app.main import app
from app.security import rate_limiter
from app.config import settings
from tests.conftest import make_user_token

BUNDLE = settings.r1_bundle
SUBMISSION = Path(__file__).resolve().parents[3] / "submission" / "R1_predictions.csv"
pytestmark = pytest.mark.skipif(not (BUNDLE / "manifest.json").exists(), reason="R1 bundle not built")


@pytest.fixture(scope="module")
def anon():
    from app.services.r1_bundle import load_bundle

    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    res = load_bundle()
    assert res["loaded"]
    rate_limiter.reset()
    with TestClient(app) as c:
        yield c


@pytest.fixture(autouse=True)
def _fresh_limits():
    rate_limiter.reset()


def _as(client, token):
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture(scope="module")
def tokens(anon):
    return {
        "admin": make_user_token("admin", email="admin@r1.test"),
        "area": make_user_token("area_manager", email="area@r1.test"),
        "bfpw": make_user_token("store_manager", "STR-BFPW", email="bfpw@r1.test"),
    }


# --------------------------------------------------------------- lists match the submission
def test_api_list_is_exactly_the_submitted_list(anon):
    with SUBMISSION.open() as f:
        want = [
            r["sku_id"]
            for r in sorted(
                (r for r in csv.DictReader(f) if r["date"] == "2026-09-10" and r["store_id"] == "STR-0XRP"),
                key=lambda r: int(r["rank"]),
            )
        ]
    got = anon.get("/api/r1/stores/STR-0XRP/lists/2026-09-10").json()
    assert [i["sku_id"] for i in got["items"]] == want and len(want) == 20


def test_list_outside_the_window_is_a_clear_404(anon):
    r = anon.get("/api/r1/stores/STR-0XRP/lists/2026-01-10")
    assert r.status_code == 404 and "2026-06-04" in r.json()["detail"]


def test_bad_ids_are_rejected_before_any_query(anon):
    assert anon.get("/api/r1/stores/str-0xrp'--/lists/2026-09-10").status_code == 422
    assert anon.get("/api/r1/stores/STR-NOPE/lists/2026-09-10").status_code == 404


def test_chart_series_hides_test_labels_and_shows_dev_labels(anon):
    item = anon.get("/api/r1/stores/STR-0XRP/lists/2026-09-10").json()["items"][0]
    r = anon.get(
        f"/api/r1/stores/STR-0XRP/skus/{item['sku_id']}/series", params={"end": "2026-09-09", "days": 60}
    ).json()
    assert len(r["points"]) == 60 and r["labels"] == [] and r["flags"]
    dev_item = anon.get("/api/r1/stores/STR-BFPW/lists/2026-08-10").json()["items"][0]
    d = anon.get(
        f"/api/r1/stores/STR-BFPW/skus/{dev_item['sku_id']}/series", params={"end": "2026-08-10"}
    ).json()
    assert all(label["label_type"] in ("phantom", "misplaced", "delisted") for label in d["labels"])


def test_reports_are_served(anon):
    assert anon.get("/api/r1/reports/dev-score").json()["dev"]["primary_score"] > 0.5
    assert "arithmetic" in anon.get("/api/r1/reports/impact").json()
    assert anon.get("/api/r1/reports/secrets").status_code == 422


# ------------------------------------------------------------------------- sign-in and roles
def test_writes_need_sign_in(anon):
    body = {
        "store_id": "STR-BFPW",
        "sku_id": "SKU-02PUN3",
        "business_date": "2026-08-10",
        "outcome": "on_shelf",
    }
    assert anon.post("/api/r1/shelf-checks", json=body).status_code == 401
    assert (
        anon.post("/api/r1/stock-entries", json={**body, "entry_type": "count", "quantity": 1}).status_code
        == 401
    )
    assert anon.post("/api/demo/clear").status_code == 401
    assert (
        anon.post(
            "/api/r1/shelf-checks", json=body, headers={"Authorization": "Bearer not.a.token"}
        ).status_code
        == 401
    )


def test_login_and_me(anon, tokens):
    r = anon.post("/api/auth/login", json={"email": "ADMIN@r1.test", "password": "correct horse battery"})
    assert r.status_code == 200 and r.json()["user"]["role"] == "admin"
    me = anon.get("/api/auth/me", headers=_as(anon, r.json()["access_token"])).json()
    assert me["email"] == "admin@r1.test"
    bad = anon.post("/api/auth/login", json={"email": "admin@r1.test", "password": "wrong password!"})
    assert bad.status_code == 401 and bad.json()["detail"] == "Wrong email or password."
    unknown = anon.post("/api/auth/login", json={"email": "nobody@r1.test", "password": "wrong password!"})
    assert unknown.json() == bad.json()  # same answer: no account discovery


def test_login_is_rate_limited(anon):
    codes = [
        anon.post("/api/auth/login", json={"email": "x@y.zz", "password": "nope"}).status_code
        for _ in range(12)
    ]
    assert codes[:10] == [401] * 10 and codes[-1] == 429


def test_store_manager_is_scoped_to_their_store(anon, tokens):
    h = _as(anon, tokens["bfpw"])
    assert anon.get("/api/r1/stores/STR-BFPW/lists/2026-08-10", headers=h).status_code == 200
    assert anon.get("/api/r1/stores/STR-0XRP/lists/2026-09-10", headers=h).status_code == 403
    assert [s["store_id"] for s in anon.get("/api/r1/stores", headers=h).json()] == ["STR-BFPW"]
    assert anon.get("/api/r1/chain/2026-09-10", headers=h).status_code == 403
    other = {
        "store_id": "STR-0XRP",
        "sku_id": "SKU-02PUN3",
        "business_date": "2026-09-10",
        "outcome": "on_shelf",
    }
    assert anon.post("/api/r1/shelf-checks", json=other, headers=h).status_code == 403
    assert anon.post("/api/demo/clear", headers=h).status_code == 403


def test_only_admins_create_users(anon, tokens):
    body = {
        "email": "new@r1.test",
        "password": "a long enough password",
        "role": "store_manager",
        "store_id": "STR-0XRP",
    }
    assert anon.post("/api/auth/users", json=body, headers=_as(anon, tokens["area"])).status_code == 403
    r = anon.post("/api/auth/users", json=body, headers=_as(anon, tokens["admin"]))
    assert r.status_code == 201 and r.json()["store_id"] == "STR-0XRP"
    assert anon.post("/api/auth/users", json=body, headers=_as(anon, tokens["admin"])).status_code == 409


def test_reads_can_be_closed_to_the_public(anon, monkeypatch, tokens):
    monkeypatch.setattr(auth, "settings", dataclasses.replace(settings, public_read=False))
    assert anon.get("/api/r1/stores").status_code == 401
    assert anon.get("/api/summary").status_code == 401
    assert anon.get("/api/r1/stores", headers=_as(anon, tokens["area"])).status_code == 200


# ------------------------------------------------------------------ the shelf-check loop
def test_counts_go_through_the_rule_engine_and_fix_the_record(anon, tokens):
    h = _as(anon, tokens["bfpw"])
    items = anon.get("/api/r1/stores/STR-BFPW/lists/2026-08-10").json()["items"]
    a, b, c = items[0], items[1], items[2]
    # nothing on the shelf or in the backroom: the engine calls it phantom, on-hand goes to 0, reorder suggested
    r = anon.post(
        "/api/r1/shelf-checks",
        headers=h,
        json={
            "store_id": "STR-BFPW",
            "sku_id": a["sku_id"],
            "business_date": "2026-08-10",
            "shelf_count": 0,
            "backroom_count": 0,
            "flag_id": a["flag_id"],
        },
    ).json()
    assert r["outcome"] == "phantom" and r["engine"]["finding"] == "phantom_stock_out"
    # The chart for an earlier morning must not expose this later count or audit entry.
    prior = anon.get(
        f"/api/r1/stores/STR-BFPW/skus/{a['sku_id']}/series",
        params={"end": "2026-08-09", "days": 60},
        headers=h,
    ).json()
    assert all(item["date"] <= "2026-08-09" for item in prior["points"])
    assert all(item["date"] <= "2026-08-09" for item in prior["stock_entries"])
    assert all(item["date"] <= "2026-08-09" for item in prior["shelf_checks"])
    # Public demo charts never expose manager-submitted records or free-form notes.
    public = anon.get(
        f"/api/r1/stores/STR-BFPW/skus/{a['sku_id']}/series",
        params={"end": "2026-08-10", "days": 60},
    ).json()
    assert public["stock_entries"] == [] and public["shelf_checks"] == []
    assert r["on_hand_after"] == 0 and r["reorder_suggestion"]["cases"] >= 1
    oh = anon.get(f"/api/r1/stores/STR-BFPW/skus/{a['sku_id']}/on-hand", params={"day": "2026-08-11"}).json()
    assert oh["system_on_hand"] == 0
    # shelf empty, all units in the backroom: misplaced, on-hand unchanged
    before = b["system_on_hand"]
    r = anon.post(
        "/api/r1/shelf-checks",
        headers=h,
        json={
            "store_id": "STR-BFPW",
            "sku_id": b["sku_id"],
            "business_date": "2026-08-10",
            "shelf_count": 0,
            "backroom_count": before,
            "flag_id": b["flag_id"],
        },
    ).json()
    assert r["outcome"] == "misplaced" and r["engine"]["finding"] == "replenish_shelf"
    assert r["on_hand_after"] == r["on_hand_before"]
    # false alarm, chosen directly
    anon.post(
        "/api/r1/shelf-checks",
        headers=h,
        json={
            "store_id": "STR-BFPW",
            "sku_id": c["sku_id"],
            "business_date": "2026-08-10",
            "outcome": "on_shelf",
            "flag_id": c["flag_id"],
        },
    )
    # the next morning's fresh list rotates all three out and still holds 20
    nxt = anon.get("/api/r1/stores/STR-BFPW/lists/2026-08-11", params={"mode": "fresh"}).json()
    skus = [i["sku_id"] for i in nxt["items"]]
    assert not {a["sku_id"], b["sku_id"], c["sku_id"]} & set(skus) and len(skus) == 20


def test_check_input_errors(anon, tokens):
    h = _as(anon, tokens["admin"])
    base = {"store_id": "STR-BFPW", "sku_id": "SKU-02PUN3", "business_date": "2026-08-10"}
    assert anon.post("/api/r1/shelf-checks", headers=h, json=base).status_code == 422
    assert anon.post("/api/r1/shelf-checks", headers=h, json={**base, "shelf_count": 1}).status_code == 422
    assert anon.post("/api/r1/shelf-checks", headers=h, json={**base, "outcome": "stolen"}).status_code == 422
    assert (
        anon.post(
            "/api/r1/shelf-checks", headers=h, json={**base, "sku_id": "SKU-NOPE1", "outcome": "on_shelf"}
        ).status_code
        == 404
    )
    flag = anon.get("/api/r1/stores/STR-0XRP/lists/2026-09-10").json()["items"][0]["flag_id"]
    assert (
        anon.post(
            "/api/r1/shelf-checks", headers=h, json={**base, "outcome": "on_shelf", "flag_id": flag}
        ).status_code
        == 422
    )


def test_stock_entries(anon, tokens):
    h = _as(anon, tokens["area"])
    r = anon.post(
        "/api/r1/stock-entries",
        headers=h,
        json={
            "store_id": "STR-0XRP",
            "sku_id": "SKU-02PUN3",
            "business_date": "2026-09-20",
            "entry_type": "count",
            "quantity": 3,
        },
    )
    assert r.status_code == 201 and r.json()["on_hand_after"] == 3
    r = anon.post(
        "/api/r1/stock-entries",
        headers=h,
        json={
            "store_id": "STR-0XRP",
            "sku_id": "SKU-02PUN3",
            "business_date": "2026-09-20",
            "entry_type": "write_off",
            "quantity": -10,
        },
    )
    assert r.status_code == 422 and "below zero" in r.json()["detail"]
    assert anon.get("/api/r1/stock-entries", headers=h).json()[0]["created_by"] is not None


def test_chain_intelligence_real_data_and_roles(anon, tokens):
    params = {"end": "2026-09-15", "days": 14}
    response = anon.get("/api/r1/intelligence", params=params)
    assert response.status_code == 200
    report = response.json()
    assert report["store_count"] == 25
    assert report["covered_store_days"] == 25 * 14
    assert 0 < report["repeat_shelves"] <= report["flagged_shelves"]
    assert sum(row["flagged_shelves"] for row in report["stores"]) == report["flagged_shelves"]
    assert sum(row["repeat_shelves"] for row in report["categories"]) == report["repeat_shelves"]
    assert all(row["store_count"] >= 2 for row in report["cross_store"])
    assert all(
        report["start"] <= day <= report["end"]
        for row in report["cross_store"]
        for day in row["store_dates"].values()
    )
    filtered = anon.get("/api/r1/intelligence", params={**params, "store_format": "Express"}).json()
    assert 0 < filtered["store_count"] < 25
    assert all(store["format"] == "Express" for store in filtered["stores"])
    assert anon.get("/api/r1/intelligence", params={"days": 0}).status_code == 422
    assert anon.get("/api/r1/intelligence", params={"end": "2026-10-01"}).status_code == 404
    assert anon.get("/api/r1/intelligence", headers=_as(anon, tokens["bfpw"])).status_code == 403


def test_recovery_requires_auth_and_scopes_real_checks(anon, tokens):
    params = {"end": "2026-09-20", "days": 14, "store_id": "STR-0XRP"}
    assert anon.get("/api/r1/recovery", params=params).status_code == 401
    assert anon.get("/api/r1/recovery", params=params, headers=_as(anon, tokens["bfpw"])).status_code == 403
    before = anon.get("/api/r1/recovery", params=params, headers=_as(anon, tokens["admin"])).json()
    assert before["checked_shelves"] == 0
    flag = anon.get("/api/r1/stores/STR-0XRP/lists/2026-09-10").json()["items"][0]
    body = {
        "store_id": "STR-0XRP",
        "sku_id": flag["sku_id"],
        "business_date": "2026-09-10",
        "flag_id": flag["flag_id"],
        "outcome": "misplaced",
        "note": "Private test workflow note",
    }
    saved = anon.post("/api/r1/shelf-checks", json=body, headers=_as(anon, tokens["admin"]))
    assert saved.status_code == 201
    # A duplicate check must not double-count the shelf or the estimated opportunity.
    assert anon.post("/api/r1/shelf-checks", json=body, headers=_as(anon, tokens["admin"])).status_code == 201
    report = anon.get("/api/r1/recovery", params=params, headers=_as(anon, tokens["admin"])).json()
    assert report["check_records"] == 2
    assert report["checked_shelves"] == report["confirmed_issues"] == report["actions_recorded"] == 1
    assert len(report["items"]) == 1
    item = report["items"][0]
    assert item["observed_days"] == 7
    assert "Private test workflow note" not in str(report)
    history = anon.get(
        f"/api/r1/stores/STR-0XRP/skus/{flag['sku_id']}/series",
        params={"end": "2026-09-17", "days": 7},
    ).json()
    assert sum(point["units_sold"] for point in history["points"]) == item["observed_units"]
    earlier = anon.get(
        "/api/r1/recovery", params={**params, "end": "2026-09-10"}, headers=_as(anon, tokens["admin"])
    ).json()
    assert earlier["items"][0]["observed_days"] == 0
    assert earlier["items"][0]["status"] == "awaiting_data"
    scoped = anon.get("/api/r1/recovery", headers=_as(anon, tokens["bfpw"])).json()
    assert scoped["store_id"] == "STR-BFPW"
    assert all(row["store_id"] == "STR-BFPW" for row in scoped["items"])
