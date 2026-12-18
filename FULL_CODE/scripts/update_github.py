"""Apply the verified release to the known StockSentry R1 repo on a review branch.

Run from the extracted corrected SOURCE archive, not an existing Git checkout.
On the user's computer Git must be configured and authenticated for --push.
The script refuses a changed main or dirty checkout and never pushes main.
"""

from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path
import shutil
import subprocess

SOURCE = Path(__file__).resolve().parents[2]
MANIFEST = Path("FULL_CODE/scripts/source_manifest.json")
BASE = "a5f7df3c703328d2ad0eee14cc944837c0c3f38a"
REMOTE = "https://github.com/venkatasatwik20/stocksentry-r1.git"
BRANCH = "r1-recovery-chain-intelligence"
GENERATED = (
    "FULL_CODE/backend/r1_bundle",
    "FULL_CODE/detector/artifacts/flag_candidates.parquet",
    "FULL_CODE/detector/artifacts/detector.txt",
    "FULL_CODE/detector/artifacts/typer.txt",
)


def git(repo: Path, *args: str, capture: bool = False) -> str:
    result = subprocess.run(["git", "-C", str(repo), *args], check=True, text=True, capture_output=capture)
    return result.stdout.strip() if capture else ""


def verify_source() -> list[Path]:
    hashes = json.loads((SOURCE / MANIFEST).read_text(encoding="utf-8"))
    paths = []
    for name, expected in hashes.items():
        relative = Path(name)
        if (
            relative.is_absolute()
            or ".." in relative.parts
            or relative.parts[0] not in {".github", ".gitignore", "README.md", "FULL_CODE", "submission"}
        ):
            raise SystemExit(f"Unexpected manifest entry: {name}")
        file = SOURCE / relative
        if not file.is_file() or hashlib.sha256(file.read_bytes()).hexdigest() != expected:
            raise SystemExit(
                f"Release checksum mismatch: {name}. Extract the original corrected source ZIP again."
            )
        paths.append(relative)
    return paths + [MANIFEST]


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--repo", type=Path, required=True, help="fresh local clone destination or clean clone path"
    )
    parser.add_argument("--push", action="store_true", help="push the review branch, never main")
    args = parser.parse_args()
    repo = args.repo.resolve()
    if repo == SOURCE or SOURCE in repo.parents or repo in SOURCE.parents:
        raise SystemExit("Choose a clone folder separate from the extracted corrected source.")
    paths = verify_source()
    if not repo.exists():
        subprocess.run(["git", "clone", REMOTE, str(repo)], check=True)
    origin = git(repo, "remote", "get-url", "origin", capture=True)
    valid_origins = {REMOTE, REMOTE.removesuffix(".git"), "git@github.com:venkatasatwik20/stocksentry-r1.git"}
    if origin not in valid_origins:
        raise SystemExit("The destination is not the expected StockSentry R1 GitHub repository.")
    if git(repo, "status", "--porcelain", capture=True):
        raise SystemExit(
            "The clone has local changes. Use a fresh clone; your work has not been overwritten."
        )
    git(repo, "fetch", "origin", "main")
    if git(repo, "rev-parse", "origin/main", capture=True) != BASE:
        raise SystemExit(
            "GitHub main changed since the audited version. Review and merge the changes manually."
        )
    git(repo, "switch", "-c", BRANCH, "origin/main")
    for relative in paths:
        target = repo / relative
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(SOURCE / relative, target)
    # Retain the local data for preview but remove generated files from the Git index.
    git(repo, "rm", "-r", "--cached", "--ignore-unmatch", "--", *GENERATED)
    git(repo, "add", "--", ".github", ".gitignore", "README.md", "FULL_CODE", "submission")
    git(repo, "diff", "--cached", "--stat")
    git(repo, "commit", "-m", "Add recovery tracker and chain intelligence; harden R1 source packaging")
    if args.push:
        git(repo, "push", "-u", "origin", BRANCH)
        print(f"Review branch pushed: https://github.com/venkatasatwik20/stocksentry-r1/tree/{BRANCH}")
    else:
        print(f'Review branch committed locally. To push: git -C "{repo}" push -u origin {BRANCH}')
    print("Main and production deployment were not changed.")


if __name__ == "__main__":
    main()
