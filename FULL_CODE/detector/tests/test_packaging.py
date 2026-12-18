"""Submission files must be reproducible source, not secrets, models or data."""

from pathlib import Path

import pytest

from package_submission import check_predictions, forbidden_file
from stocksentry import config


@pytest.mark.parametrize(
    "name",
    [
        "FULL_CODE/.env",
        "FULL_CODE/backend/.env.local",
        "FULL_CODE/data/store_master.csv",
        "FULL_CODE/backend/r1_bundle/manifest.json",
        "FULL_CODE/detector/artifacts/detector.txt",
        "FULL_CODE/backend/stocksentry.db",
        "FULL_CODE/frontend/node_modules/readme.md",
    ],
)
def test_generated_or_private_files_rejected(name):
    assert forbidden_file(Path(name))


@pytest.mark.parametrize(
    "name",
    [
        "FULL_CODE/.env.example",
        "FULL_CODE/backend/app/models.py",
        "FULL_CODE/frontend/package-lock.json",
        "submission/R1_predictions.csv",
        "FULL_CODE/detector/artifacts/metrics.json",
    ],
)
def test_required_source_allowed(name):
    assert not forbidden_file(Path(name))


def test_packaging_checks_full_predictions():
    if not (config.DATA_DIR / "store_master.csv").exists():
        pytest.skip("original pack is needed for catalog verification")
    assert check_predictions(config.SUBMISSION_DIR / "R1_predictions.csv", config.DATA_DIR) == 14000
