"""Fetch or unpack the exact public organiser data pack, outside version control."""

from __future__ import annotations

import argparse
import hashlib
import shutil
import tempfile
import urllib.request
import zipfile
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from stocksentry import config  # noqa: E402

PACK_URL = "https://www.zenith2k26.tech/packs/R1_Phantom_StockOut_Detector.zip"
PACK_SHA256 = "f21920983018f2172c20595ebf82dc2e2e4a229e84843079bcf9e1515134b376"
FILES = (
    "daily_sales_inventory.parquet",
    "store_master.csv",
    "sku_master.csv",
    "promotion_calendar.csv",
    "holiday_calendar.csv",
    "dev_labels.csv",
    "dev_truth.csv",
)


def extract(archive: Path, destination: Path) -> None:
    with archive.open("rb") as file:
        if hashlib.file_digest(file, "sha256").hexdigest() != PACK_SHA256:
            raise ValueError("Data pack SHA-256 differs from the organiser's supplied archive")
    with zipfile.ZipFile(archive) as pack:
        members = {
            name: [
                entry
                for entry in pack.namelist()
                if Path(entry).name == name and Path(entry).parent.name == "data"
            ]
            for name in FILES
        }
        if any(len(paths) != 1 for paths in members.values()):
            raise ValueError("Missing or duplicate required pack data files")
        destination.mkdir(parents=True, exist_ok=True)
        for name, paths in members.items():
            with pack.open(paths[0]) as source, (destination / name).open("wb") as target:
                shutil.copyfileobj(source, target)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--archive", type=Path, help="use the organiser ZIP already downloaded")
    parser.add_argument("--data", type=Path, default=config.DATA_DIR)
    args = parser.parse_args()
    if args.archive:
        extract(args.archive, args.data)
    else:
        with tempfile.TemporaryDirectory() as temp:
            archive = Path(temp) / "official_pack.zip"
            with urllib.request.urlopen(PACK_URL, timeout=120) as source, archive.open("wb") as target:
                shutil.copyfileobj(source, target)
            extract(archive, args.data)
    print(f"Verified organiser pack; data written to {args.data}")


if __name__ == "__main__":
    main()
