# Final R1 audit (18 December 2026)

Scope: public `venkatasatwik20/stocksentry-r1` main snapshot (a5f7df3); original
organiser R1 pack; provided coding guideline slides 1, 2, 3–4, 12; official R1
problem statement and README. Satwik confirmed that the earlier snapshot
app was originally developed for ZENITH'26. No remote repository or live
deployment was modified. Satwik confirmed on 19 December that those four slides were all the separate coding guidelines the team received. The review applies to the provided official problem statement, pack README, and those coding slides.

## Corrections

- Untracked copies of the organiser data, generated model files, flag-candidate
  Parquet and serving bundle. Source and original prediction CSVs are retained.
  Rebuild the bundle from the original ZIP using the README. Pack extraction
  verifies the original SHA-256 before copying known required files.
- Hardened the ZIP generator: checks allowed top-level names, disallows data,
  model files, secrets, caches, databases and generated outputs, checks original
  store/SKU catalogues, dates, reasons, rank limits, official CSV format and ZIP
  integrity. The submission ZIP is a local fresh clone of corrected committed
  source, not a copy of the dirty development directory.
- The shelf chart now stops at d−1, states its as-of date, displays nullable stock
  correctly and drops stale responses on store/date changes. The sidebar
  distinguishes snapshot-demo counts from the R1 historical dates.
- Anonymous chart readers cannot obtain workflow notes, check counts or stock
  ledger records. Signed-in records are bounded by the requested evidence date.
- Added regression tests, Ruff/ESLint checks, focused formatting checks,
  dependency lock changes for lint tools, dummy environment settings, and
  CI improvements. Original scorer and baseline remain unchanged.
- Documented originality, AI assistants, third-party licences, data setup,
  and the estimated (rather than measured) recovery figures.
- Docker build now derives its serving bundle from the verified original pack
  in a builder stage instead of requiring organiser data in Git.

## Independently verified results

| Check | Result |
|---|---|
| Test CSV | 14,000 rows, 700 store-days, 20 each, valid ranks and identifiers |
| Full test-window model rebuild from provided pack | Byte-identical test CSV (56.6 seconds in audit environment) |
| Physically cut Parquet after 2026-09-15 | 7,000 rebuilt rows, 14 days, all matching IDs, ranks, confidence, reasons and predicted type |
| Official scorer on dev labels | Precision@20 0.5202; row recall 0.5315; episode recall 0.3128; delisted decoys 0.0024; type accuracy 0.8082 |
| Original backend suite (SQLite) | 202 passed, 9 skipped (PostgreSQL-specific), dependency deprecation warnings |
| Updated R1 backend regression suite | 14 passed |
| Detector and packaging tests with actual pack | 27 passed |
| Frontend | 26 tests passed; TypeScript typecheck, lint and production build passed |
| Python lint | Ruff selected standard error checks pass, excluding unchanged organiser scripts |
| Local API and headless Chromium | Health, 25 stores, ranked 20-item list, 60-day chart drawer, hidden-label protection, anonymous write rejection; no uncaught browser JavaScript errors |
| Pack SHA-256 | Verified using the exact local original ZIP |
| Hidden test score | Unknown; only organisers possess the truth labels |

## Limitations and follow-up

The pipeline ranking logic and original submitted test/dev CSV content were
intentionally preserved. This audit does not guarantee winning or a hidden
leaderboard score. The app was run in the audit workspace, not on the team's
Windows machine. No remote production deployment was tested, and Docker and
PostgreSQL integration were not rerun. Docker requires a working organiser
pack URL and enough build-time memory to train; locally the verified ZIP can
be used instead. A Git history-wide secret scan is not possible from the
source snapshot; rotate any credential ever committed, even if removed in
this version. Use the provided dummy .env.example and set real credentials
only in a local untracked env file or host secret manager.

The screenshot and slides under docs/ are historical design material, not
authoritative evidence of current functionality. Model signals describe
inventory anomalies, not employee misconduct. Confidence scores are not
guarantees and the projected annual recovery (~INR 29.6 lakh margin) uses
synthetic dev data and stated simulation assumptions.


## Feature extension (19 December 2026)

Recovery Tracker and Chain Intelligence are read-only analytics modules built
from recorded checks and the existing ranked lists. The new APIs enforce
manager/area-manager scopes and selected dates. Tests cover anonymous access,
cross-store permissions, duplicate check records, date cutoffs, store filters,
and drill-downs. The original detector logic and prediction CSVs are unchanged.
No deployment is performed by the local launcher.

Latest feature checks: 16 R1 backend tests and 30 frontend tests passed;
TypeScript typecheck, ESLint, Prettier and production build passed.
The 14-day report ending 2026-09-15 covered 25 stores/350 store-days,
with 1,168 recurring store–SKU pairs and 541 cross-store SKUs. These are
historical model flags, not confirmed inventory losses.
The local Chromium walkthrough also passed chain filtering, anonymous recovery
access, sign-in, recording a shelf check and viewing the resulting corrective
entry, and 390px mobile layouts for both reports, without uncaught JavaScript
errors. The official prediction CSV is byte-identical to the corrected baseline.

## Dashboard navigation refinement (19 December 2026)

The supplied navy swatch is RGB (20, 28, 51), hex #141C33. The desktop
sidebar was replaced with responsive horizontal navigation, using an amber
active tab and preserving all existing dashboard routes and manager scopes.
The warm panels and semantic status colours are retained. All 33 frontend
tests (including three navigation regressions), typecheck, lint, formatting
and production build passed. Chromium tested the actual running app at widths
320, 390, 768, 1024, 1100, 1280, 1440, 1536, 1600 and 1920 pixels;
no header or page overflow, no uncaught JavaScript errors. Mobile navigation,
sign-in, Recovery Tracker, Chain Intelligence, search and alerts were verified.
The original prediction files and backend are unchanged.

## Production synchronization corrections (19 December 2026)

The live frontend used an outdated GitHub URL and the observed store selector
returned to its previous store. The selected store is now captured immediately,
its dates are scoped to that store, and mismatched lists are not displayed.
A regression test switches stores and dates and asserts the requested list.
The landing page links to the R1 source and prioritizes daily shelf checks and
verified held-out development metrics, distinguishing the separate snapshot demo.
The one-time source-archive updater and its outdated manifest are removed because
GitHub is now the source of truth. The detector and prediction files are unchanged.
Production deployment must be verified separately after both hosts are updated.

The production Vercel deployment was based on the separate `final-fixes`
branch. Its Products page, product-history charts, synthetic product names,
and API exception handling were integrated into this reviewed release rather
than overwritten. The navy horizontal navigation and both R1 analytics pages
are retained. The combined frontend passed 36 tests, TypeScript typecheck,
ESLint, focused formatting and a production build. All five required CI
checks for the preceding review commit passed; CI for the combined commit
must also pass before promoting it. Sample product names changed but the
inventory quantities, model features and official prediction CSV did not.
