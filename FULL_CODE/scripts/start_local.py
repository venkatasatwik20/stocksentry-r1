"""Launch the StockSentry R1 demo on the user's own computer, bound to loopback.

Windows: py -3.12 FULL_CODE/scripts/start_local.py --pack "C:\\path\\R1_Phantom_StockOut_Detector.zip"
macOS/Linux: python3.12 FULL_CODE/scripts/start_local.py --pack /path/to/organiser.zip
"""

from __future__ import annotations

import argparse
import getpass
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import venv

ROOT = Path(__file__).resolve().parents[2]
CODE = ROOT / "FULL_CODE"
BACKEND = CODE / "backend"
DETECTOR = CODE / "detector"
FRONTEND = CODE / "frontend"


def run(*args: str | Path, cwd: Path = ROOT, env: dict[str, str] | None = None) -> None:
    subprocess.run([str(arg) for arg in args], cwd=cwd, env=env, check=True)


def environment(folder: Path) -> Path:
    target = folder / ".venv"
    executable = target / ("Scripts/python.exe" if os.name == "nt" else "bin/python")
    if not executable.is_file():
        venv.EnvBuilder(with_pip=True).create(target)
    run(executable, "-m", "pip", "install", "-r", folder / "requirements.txt")
    return executable


def build_bundle(pack: Path | None) -> None:
    if (BACKEND / "r1_bundle" / "manifest.json").is_file():
        print("Using the already generated serving bundle.", flush=True)
        return
    if pack is not None:
        run(sys.executable, DETECTOR / "tools/fetch_pack.py", "--archive", pack.resolve())
    elif not (CODE / "data" / "daily_sales_inventory.parquet").is_file():
        raise SystemExit(
            "Provide the original organiser ZIP with --pack, or put its data files in FULL_CODE/data/."
        )
    detector_python = environment(DETECTOR)
    # Reproduce to a temporary output directory (never overwrite the scored submission).
    with tempfile.TemporaryDirectory(prefix="stocksentry-") as output:
        run(detector_python, DETECTOR / "run_pipeline.py", "--out-dir", output)
    run(detector_python, DETECTOR / "tools/build_bundle.py")


def launch_settings() -> dict[str, str]:
    env = os.environ.copy()
    env.update(
        STOCKSENTRY_ENV="development",
        STOCKSENTRY_PUBLIC_READ="true",
        STOCKSENTRY_DEMO_CONTROLS="false",
        STOCKSENTRY_LOAD_R1="true",
        STOCKSENTRY_SEED_DEMO="true",
        STOCKSENTRY_STATIC_DIR=str(FRONTEND / "dist"),
    )
    # Keep the localhost demo separate from a previously configured production database.
    env["STOCKSENTRY_DB_URL"] = f"sqlite:///{(BACKEND / 'local_preview.db').as_posix()}"
    if not env.get("STOCKSENTRY_ADMIN_EMAIL"):
        email = input("Local admin email (Enter for read-only preview): ").strip()
        if email:
            password = getpass.getpass("New local admin password (12+ characters): ")
            if len(password) < 12:
                raise SystemExit("Use a password of at least 12 characters.")
            env["STOCKSENTRY_ADMIN_EMAIL"] = email
            env["STOCKSENTRY_ADMIN_PASSWORD"] = password
    return env


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--pack", type=Path, help="original R1 ZIP; never included in Git")
    parser.add_argument("--port", type=int, default=8000)
    args = parser.parse_args()
    if sys.version_info[:2] not in ((3, 12), (3, 13)):
        raise SystemExit("Use Python 3.12 or 3.13 for the pinned detector dependencies.")
    if not 1024 <= args.port <= 65535:
        raise SystemExit("Choose a localhost port between 1024 and 65535.")
    npm = shutil.which("npm.cmd" if os.name == "nt" else "npm")
    if not npm:
        raise SystemExit("Install Node.js 22 or newer (including npm) and try again.")
    build_bundle(args.pack)
    backend_python = environment(BACKEND)
    run(npm, "ci", cwd=FRONTEND)
    run(npm, "run", "build", cwd=FRONTEND)
    env = launch_settings()
    print(
        f"\nOpen http://localhost:{args.port}/ once Uvicorn reports startup complete. Ctrl+C stops it.\n",
        flush=True,
    )
    run(
        backend_python,
        "-m",
        "uvicorn",
        "app.main:app",
        "--host",
        "127.0.0.1",
        "--port",
        str(args.port),
        cwd=BACKEND,
        env=env,
    )


if __name__ == "__main__":
    main()
