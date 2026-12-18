#!/usr/bin/env python3
"""Build a rule-compliant R1 ZIP from a fresh Git clone, never a working tree."""

from __future__ import annotations

import argparse
import re
import shutil
import subprocess
import sys
import tempfile
import zipfile
from pathlib import Path

import pandas as pd

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
sys.path.insert(0, str(HERE.parent))
import evaluate  # noqa: E402
from stocksentry import config  # noqa: E402

ALLOWED_TOP = {"README.md", "submission", "FULL_CODE", ".gitignore", "LICENSE"}
REQUIRED_TOP = ALLOWED_TOP - {"LICENSE"}
FORBIDDEN_PARTS = {"data", "models", ".env", ".venv", "venv", "node_modules", "__pycache__", ".pytest_cache"}
PACK_NAMES = {
    "daily_sales_inventory.parquet",
    "daily_sales_inventory_sample_2stores.csv",
    "store_master.csv",
    "sku_master.csv",
    "promotion_calendar.csv",
    "holiday_calendar.csv",
    "dev_labels.csv",
    "dev_truth.csv",
    "sample_submission.csv",
}
GENERATED = (
    "FULL_CODE/backend/r1_bundle",
    "FULL_CODE/detector/artifacts/flag_candidates.parquet",
    "FULL_CODE/detector/artifacts/detector.txt",
    "FULL_CODE/detector/artifacts/typer.txt",
    "FULL_CODE/detector/artifacts/baseline",
    "FULL_CODE/frontend/dist",
)


def fail(msg: str) -> None:
    sys.exit(f"PACKAGING STOPPED: {msg}")


def forbidden_file(path: Path) -> bool:
    """Reject secrets, downloaded data, generated bundles and local build outputs."""
    posix = path.as_posix()
    return (
        bool(set(path.parts) & FORBIDDEN_PARTS)
        or path.name in PACK_NAMES
        or (path.name.startswith(".env.") and path.name != ".env.example")
        or path.suffix.lower()
        in {".db", ".sqlite", ".sqlite3", ".pem", ".key", ".log", ".pyc", ".zip", ".parquet", ".tsbuildinfo"}
        or any(posix == prefix or posix.startswith(prefix + "/") for prefix in GENERATED)
    )


def check_predictions(sub_path: Path, data_dir: Path) -> int:
    """Official format check plus exact date/store coverage using the original catalog."""
    sub, _ = evaluate.load_submission(str(sub_path))
    stores = set(pd.read_csv(data_dir / "store_master.csv")["store_id"])
    skus = set(pd.read_csv(data_dir / "sku_master.csv")["sku_id"])
    expected = {
        (day.strftime("%Y-%m-%d"), store) for day in pd.date_range(*config.TEST_WINDOW) for store in stores
    }
    if len(stores) != 25 or set(zip(sub["date"], sub["store_id"])) != expected:
        raise ValueError("not all 25 stores and all 28 test dates are covered")
    if not set(sub["sku_id"]) <= skus:
        raise ValueError("unknown SKU in predictions")
    if not sub["reason"].str.strip().astype(bool).all():
        raise ValueError("blank reason in predictions")
    if (sub.groupby(["date", "store_id"]).size() > config.K).any():
        raise ValueError("more than 20 checks per store-day")
    return len(sub)


def main(argv: list[str] | None = None) -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--team", default="Ze2k26040")
    ap.add_argument("--out", default=str(config.PROJECT_ROOT.parent))
    ap.add_argument(
        "--data", type=Path, default=config.DATA_DIR, help="original pack data folder (not copied into ZIP)"
    )
    a = ap.parse_args(argv)
    if not re.fullmatch(r"[A-Za-z0-9_-]+", a.team):
        fail("team ID must contain letters, numbers, underscores or hyphens")
    root = config.PROJECT_ROOT
    dirty = subprocess.run(
        ["git", "-C", str(root), "status", "--porcelain"], capture_output=True, text=True, check=True
    ).stdout.strip()
    if dirty:
        fail(f"commit your final source and submission first:\n{dirty}")
    with tempfile.TemporaryDirectory() as tmp:
        clone = Path(tmp) / f"{a.team}_R1"
        subprocess.run(["git", "clone", "-q", str(root), str(clone)], check=True)
        shutil.rmtree(clone / ".git")
        if (clone / ".github").exists():
            shutil.rmtree(clone / ".github")
        top = {p.name for p in clone.iterdir()}
        if top - ALLOWED_TOP or REQUIRED_TOP - top:
            fail(f"unexpected or missing top-level entries: {sorted(top)}")
        bad = [str(p.relative_to(clone)) for p in clone.rglob("*") if forbidden_file(p.relative_to(clone))]
        if bad:
            fail(f"untrack generated data, secrets or build outputs before packaging: {bad[:8]}")
        big = [str(p.relative_to(clone)) for p in clone.rglob("*") if p.is_file() and p.stat().st_size > 50e6]
        if big:
            fail(f"files over 50 MB: {big}")
        sub = clone / "submission" / "R1_predictions.csv"
        try:
            rows = check_predictions(sub, a.data)
        except (evaluate.FormatError, OSError, ValueError) as exc:
            fail(str(exc))
        output = Path(a.out).resolve()
        output.mkdir(parents=True, exist_ok=True)
        out = output / f"{a.team}_R1.zip"
        with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
            for p in sorted(clone.rglob("*")):
                if p.is_file():
                    z.write(p, p.relative_to(clone.parent))
        with zipfile.ZipFile(out) as z:
            if z.testzip() is not None:
                fail("ZIP integrity check failed")
    print(f"{out} ({out.stat().st_size / 1e6:.1f} MB, {rows:,} submission rows)")


if __name__ == "__main__":
    main()
