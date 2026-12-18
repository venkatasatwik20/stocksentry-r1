# StockSentry security audit, December 2026

Scope: branch `r1-backend-ml` at commit `bbaaf38` (backend, frontend, Dockerfile, render.yaml), reviewed from source. Fixes are on branch `redesign-frontend-security`, not committed. This audit lowers risk; it does not show that the app has no vulnerabilities.

## How it was done

- Cloudflare security-audit skill, unit-review workflow: 13 units (110 files), one read-only reviewer per unit, a second check of every finding, the cross-unit pass (round 1, 15 stated invariants), the entry-point pass (40 routes), the dependency-parser pass (PyJWT source fetched and read), and the variant search. Model `claude-opus-5-5`, effort high.
- Dependency advisories: the skill's OSV lookup was blocked by this environment's network policy (`api.osv.dev` refused). Instead `npm audit` (frontend, all dependencies) and `pip-audit -r requirements.txt` (backend) were run: both report no known vulnerabilities on 17 Dec 2026.
- Not run: round 2 of the cross-unit pass (round 1 left no item that a dependency decides), the lifecycle pass and the history lens (the skill did not list them for this repository; the clone is shallow), the chain step (no primitives).
- Every finding below was checked against the code by hand, and each fix has a test.

## Confirmed findings (all fixed)

| # | Severity | Where | Problem | Trust boundary | Fix | Verified by |
|---|---|---|---|---|---|---|
| 1 | Medium (conditional) | `deploy/Dockerfile:22`, `app/security.py` `client_key` | `uvicorn --forwarded-allow-ips='*'` trusted `X-Forwarded-For` from any peer and took the left-most entry, which the client writes. Each fake address got a fresh rate-limit key: unlimited password guesses on `/api/auth/login`. Holds if Render appends to a client-sent header instead of replacing it, which the repository cannot show. | Internet visitor → API | Uvicorn proxy trust turned off (`--no-proxy-headers`). `client_key` takes the right-most entry (the one Render's proxy adds), counted by `STOCKSENTRY_PROXY_HOPS=1` in the Dockerfile; local runs use the socket address. | `test_rate_limit_key_ignores_client_written_forwarded_entries` |
| 2 | Medium (conditional) | `app/security.py` harden middleware, `app/main.py` body limit | The rate limit chose its rule from `request.url.path`, which Starlette rebuilds from the Host header, while the router uses `scope["path"]`. A Host such as `x?` could hide `/api/...` from the limiter. Not reproduced on the installed Starlette 1.10 (the limit still applied), so it depends on the framework version and on Render passing such a Host. | Internet visitor → API | Both middlewares read `request.scope["path"]`, the path the router matches. | `test_a_crafted_host_header_does_not_skip_the_login_rate_limit`, plus a manual probe against uvicorn |
| 3 | Low | `app/auth.py` `revoke_tokens` | Revocation had one-second precision: a token issued earlier in the same second as "sign out everywhere" or a password change stayed valid for its full 8 hours. | Holder of a stolen token | Tokens carry `iat_us` (microseconds) and revocation keeps microseconds. Older tokens fall back to `iat`. | `test_sign_out_everywhere_ends_a_token_from_the_same_second`; existing token tests pass |
| 4 | Low | `app/routes/reports.py` `_csv_response` | Formula escaping looked only at the first character. A product name such as `Widget;=HYPERLINK(...)` has no comma or quote, so it was written unquoted, and Excel set to a `;` separator splits it into a cell that starts with `=`. | Anyone who can upload a CSV → whoever opens an export | Every text cell is quoted (`csv.QUOTE_NONNUMERIC`); numbers stay bare. | `test_export_quotes_text_so_a_separator_cannot_start_a_formula_cell`; existing formula test passes |
| 5 | Low | `app/security.py` `RateLimiter.check` | Above 20,000 keys the limiter scanned the whole table on every request under one lock and still added keys, so a flood of addresses made every request slower. | Internet visitor → API | After pruning, the oldest keys are dropped down to 90% of the cap, so the table stays bounded and the scan runs about once per 2,000 new keys. | `test_rate_limiter_key_table_stays_bounded` |

## Refuted

- Store managers can replace the shared demo snapshot and change any legacy alert. The second check refuted it as a vulnerability: the legacy snapshot has no store, and the README says its writes are open to every signed-in role. It matters if the legacy endpoints ever hold real multi-store data.

## Potential and unverified

- What Render's edge does with a client-sent `X-Forwarded-For` and with a malformed Host. Both fixes above hold either way; behind a second proxy (Cloudflare in front of Render), set `STOCKSENTRY_PROXY_HOPS=2`.
- Rate limits are in memory per process. A restart clears them, and several instances would each count separately.
- No per-account lockout after failed sign-ins: the limit is per address only. Someone with many addresses can still guess slowly; scrypt slows each guess.
- The sign-in token is kept in `sessionStorage` so it survives a reload in one tab. Any script running on the frontend's origin could read it. The CSP (`script-src 'self'`) and React's escaping are what stop that; no `dangerouslySetInnerHTML`, `innerHTML` or `eval` is used.
- The deployed site was not tested. All checks ran locally.

## Checked and found sound

Output escaping in every page (React text only); the sign-in redirect accepts only same-app paths (`/signin?next=`); no secrets in the frontend bundle; role checks on every write route are on the server (the frontend only hides buttons); CSV upload checks size (2 MB), extension, encoding, header and every row on the server; parameterised queries throughout; generic error messages with no stack traces; CORS limited to configured origins; security headers (CSP, HSTS in production, nosniff, frame-ancestors none); non-root container; PyJWT decoding pins HS256 and requires issuer, audience and expiry.
