# Data service: zero-dependency local HTTP API

`server/app.py` is the app's only data source. It uses the Python standard library only (`http.server` + `sqlite3`); no FastAPI, no Flask, no packages to install.

## Running

```bash
# defaults: reads ~/PowerInsightData/powerinsight.db, listens on 0.0.0.0:1881
python3 server/app.py

# custom
python3 server/app.py --db ~/PowerInsightData/powerinsight.db --port 1881 --host 0.0.0.0
```

Environment variables: `PI_DB` (database path), `PI_PORT` (port), `PI_ADMIN_PASSWORD` (initial admin password), `PI_ALLOW_REGISTER` (default `1`; set `0` to close registration).

If the `app_user` table is empty at startup, the default account is created:

- username `张宝琦` (`admin` works as a legacy alias), display name `Baoqi Zhang`
- password from `PI_ADMIN_PASSWORD`, otherwise the team's default password (see `docs/13-local-database-and-app.md`)
- passwords are stored with `pbkdf2-sha256` (200k rounds + random salt), never in plain text

## Endpoints (24 data GETs + 4 auth POSTs + static hosting)

| Endpoint | Parameters | Content |
| --- | --- | --- |
| `GET /api/health` | — | database path, date range, day count, size |
| `GET /api/meta/dates` | `year?` | set of available dates |
| `GET /api/meta/day` | `date` | daily overview (units / prices / supply / congestion / load) |
| `GET /api/meta/catalog` | — | data catalogue and metric definitions |
| `GET /api/map/overview` | `date` | unit overview plus city / group / type splits |
| `GET /api/map/nodes` | `date` | 37 nodes: lon/lat, voltage, average price, congestion flag |
| `GET /api/map/node/curve` | `date`, `node` | 96-point price curve for one node |
| `GET /api/price/spot` | `date`, `points=24\|96` | all categories / renewables / thermal x day-ahead / real-time |
| `GET /api/price/spread` | `date` | day-ahead − real-time spread series and statistics |
| `GET /api/price/trade` | `month` | mid/long-term trade by period + daily blended trade |
| `GET /api/supply/overview` | `date`, `dataType=day-ahead\|real-time`, `points` | load / wind / solar / hydro / non-market thermal / clearing space |
| `GET /api/supply/congestion` | `date` | blocked-section detail + section spread curve |
| `GET /api/supply/weather` | `date` | 10 cities x 11 weather elements |
| `GET /api/supply/load` | `date` | demand forecast deviation + industry split |
| `GET /api/forecast/multi` | `runDate?` | multi-day forecast (4 days x 96 points) |
| `GET /api/forecast/ten` | `runDate?` | 10-day forecast (10 days x 24 points) |
| `GET /api/forecast/month` | `month?` | monthly forecast (31 days x 24 points) |
| `GET /api/forecast/similar` | `runDate?` | similar-day ranking |
| `GET /api/month/supply` | — | 84 months of supply-demand reports |
| `GET /api/month/node` | `month` | monthly nodal prices and congestion statistics |
| `GET /api/month/coal` | `month` | coal price index, port stock, plant days of cover |
| `GET /api/node/heat` | `date` | 37 nodes x 96 points price matrix (heatmap) |
| `GET /api/forecast/accuracy` | `runDate?` | forecast vs actual daily MAPE / bias (scored target days only) |
| `GET /api/report/daily` | `date` | daily report aggregate: prices, supply, congestion, price extremes, load deviation |
| `POST /api/auth/login` | `{username,password}` | returns `token` (7 days), `expiresAt`, `user{username,displayName,role}` |
| `POST /api/auth/register` | `{username,password,displayName?}` | 201, creates the account and returns a token; username 3-20 chars `[A-Za-z0-9_]`, password ≥8, display name ≤20; duplicates get 409 `USER_EXISTS` |
| `POST /api/auth/change-password` | `{username,oldPassword,newPassword}` | verifies the old password, rotates the salt, drops every old token for that user, issues a new one |
| `POST /api/auth/logout` | `Bearer token` | deletes this session |
| `GET /api/auth/me` | `Bearer token` | validates the session, returns `user` and expiry |
| `GET /`, `/app.js`, `/styles.css` … | — | serves `web/` (the web release); unmatched `/api/*` returns 404 JSON |

Response envelope:

```json
{ "success": true,  "...": "..." }
{ "success": false, "error": { "code": "NO_DATA", "message": "No data for 2026-12-02" } }
```

Error codes: `NO_DATA` (404), `INVALID_PARAM` (400), `AUTH_FAILED` (401), `AUTH_REQUIRED` (401), `USER_EXISTS` (409), `ACCOUNT_DISABLED` (403), `NOT_FOUND` (404), `INTERNAL` (500).

## Implementation notes

- Queries use a read-only connection (`file:...?mode=ro`); only auth writes (register / change password / logout) briefly open a writable connection.
- Sessions live in `app_session` (token + expiry), so **restarting the service does not sign anyone out**; the token travels only in `Authorization: Bearer`.
- Missing `role` / `status` columns in `app_user` are added with `ALTER TABLE`, so old databases need no manual migration.
- All SQL uses bound parameters; user input is never concatenated.
- Single-process `ThreadingHTTPServer`, enough for a LAN; the client applies an 8-second timeout and maps errors for display.

## Self-check

```bash
bash scripts/api_smoke.sh      # 24 data endpoints + login / wrong password + bad dates, 29 checks
```

For a fresh accounts database, set the `PI_ADMIN_PASSWORD` environment variable before starting the service. Existing accounts continue to use their stored password.
