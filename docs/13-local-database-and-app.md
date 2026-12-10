# 13 · Local database and the merged app

This release merges the four separately running modules into one app: **one sign-in screen plus four views** (the device view opens from the map header). Data no longer comes from Node-RED snapshots; every view reads the local SQLite database.

## Why "local database + read-only API"

| | Before | Now |
| --- | --- | --- |
| Data shape | one snapshot directory per day, Node-RED `file in` reading 8 JSON files | 2557 days in one database, 24 endpoints queried on demand |
| Switching date | build a snapshot → change env vars → restart | pick a day in the calendar, answer comes back in milliseconds |
| Consistency | snapshot and report definitions drifted apart | built once by the ETL, display and reports share one source |
| Recomputation | the app occasionally computed things | **no recomputation at all**, only stored results are read |

The compute code was not deleted: crawlers, builders, features, training, forecasting and monthly reports all remain in `data-platform/`, `modules/` and `analytics/`. The database is just a materialised view of those results; change the raw data and you re-run the ETL or write back the extra results.

## Architecture

```
raw desktop data (≈1.6 M JSON files, tens of GB)
        │  python3 etl/build_db.py  (one-off, about 35 s)
        ▼
~/PowerInsightData/powerinsight.db  (41 tables, 887 MB, only tables an endpoint reads)
        │  python3 server/app.py  (stdlib http.server, read-only connection)
        ▼  http://0.0.0.0:1881  24 GETs + 4 auth endpoints + serves web/
two frontends: web (web/, opened straight in a browser) and the Expo app (cpd/)
          sign-in → map / prices / supply / forecast (device opens from the map)
```

The device view still goes through the Node-RED (1880) simulated-storage state machine; the two backends are independent: **data service on 1881 is read-only, device service on 1880 accepts writes**.

## Three steps

```bash
# 1. build the database (skip if present; --fresh rebuilds)
cd <repo> && python3 etl/build_db.py

# 2. start the data service (another terminal)
python3 server/app.py            # http://0.0.0.0:1881

# 3. start the app
cd cpd && npm install && npm start
```

Self-check:

```bash
bash scripts/api_smoke.sh        # 24 endpoints + auth + bad dates, prints a status code per check
npm --prefix cpd run check       # app-layer syntax check
```

## Sign-in

Four auth endpoints, all in `server/app.py`, zero dependencies:

| Endpoint | Purpose | Notes |
| --- | --- | --- |
| `POST /api/auth/login` | sign in | returns `token` (valid 7 days) and `user{username,displayName,role}` |
| `POST /api/auth/register` | register | username 3-20 chars letters/digits/underscore, password ≥8, display name ≤20, default role `viewer`; `PI_ALLOW_REGISTER=0` closes it |
| `POST /api/auth/change-password` | change password | verifies the old password, rotates the salt, drops all old tokens, issues a new one |
| `POST /api/auth/logout` | sign out | deletes this token |
| `GET /api/auth/me` | current user | validates the session from `Authorization: Bearer <token>` |

- Default account `张宝琦` (display name `Baoqi Zhang`, role admin); the password comes from `PI_ADMIN_PASSWORD`, otherwise the team's demo password. `PI_ADMIN_USER` renames the account; `admin` is still mapped to it as a legacy alias.
- Passwords are stored with `pbkdf2-sha256` (200k rounds + salt), never in plain text. `app_user` carries `role` / `status`; any `status` other than `active` gets a 403.
- Tokens live in `app_session`, so **they survive a service restart**. The web app keeps the token in `localStorage`; the Expo app keeps it in memory only.
- Signing out: web uses the user menu in the top right; the app uses the top right of the device view.

## Four views

| View | What it shows | Endpoints |
| --- | --- | --- |
| **Map** | 81 units and their online rate / capacity; 37 nodes as a lon/lat-normalised scatter; single-node 96-point price curve; units split by city and group | `/api/map/overview`, `/api/map/nodes`, `/api/map/node/curve` |
| **Prices** | 96/24-point spot curves (all / renewables / thermal x day-ahead / real-time), morning / midday / evening averages, day-ahead minus real-time spread, mid/long-term trade by period and blended daily trade | `/api/price/spot`, `/api/price/spread`, `/api/price/trade` |
| **Supply** | load / wind / solar / hydro / non-market thermal / clearing space curves, load factor and renewable share, blocked-section detail and its spread, weather for 10 cities, demand forecast deviation and industry split | `/api/supply/*` |
| **Forecast** | three chains: multi-day 4 days x 96 points, 10-day x 24 points, monthly 31 days x 24 points, plus daily summaries and the similar-day ranking | `/api/forecast/*` |
| **Device** (from the map header, no bottom tab) | simulated storage SOC / mode / power, threshold control, command history (via 1880) and an "account and security" password card | Node-RED, 8 endpoints |

The date picker is bound to the 2557 days actually present in the database and defaults to "the last day not later than today"; out-of-range dates produce a readable message instead of a blank page.

## Configuration

Only two lines in `cpd/src/config.js` need checking:

```js
export const API_BASE_URL = 'http://192.168.1.12:1880';       // device service (Node-RED)
export const DATA_API_BASE_URL = 'http://192.168.1.12:1881';  // data service (server/app.py)
```

Use the computer's LAN IPv4 on a real phone, `10.0.2.2` in the Android Emulator and `127.0.0.1` in the iOS simulator.

## What gets loaded

Only tables that an endpoint really reads are loaded. `etl/build_db.py --lean` skips the 7 tables no endpoint reads (`unit_status_day`, `unit_capacity_curve`, `maintenance`, `must_run`, `region_profile`, `report_month`, `report_month_summary`, about 470k rows) and drops them with VACUUM after the build:

```bash
python3 etl/build_db.py --fresh --lean      # new lean database (887 MB, down from 1.08 GB)
python3 etl/build_db.py --prune             # apply the same pruning to an existing database
```

The full table ↔ endpoint ↔ view map is in `docs/14-data-usage-audit.md`.

- **Loaded**: every daily series the four views need (units, nodal prices, spot, mid/long-term, supply, congestion, weather, coal, demand aggregates, forecasts, similar days, monthly reports).
- **Not loaded**: the training dataset (790k files, model input) and the per-customer demand detail under the summary category (770k files, already covered by industry aggregates).
- When those are needed, read the raw directories or extend `etl/build_db.py` with another `ingest_*` function.

## Troubleshooting

| Symptom | Cause / fix |
| --- | --- |
| The app keeps saying it cannot reach the backend | the data service is not running, the phone and computer are on different Wi-Fi networks, or the firewall blocks 1881 |
| Sign-in says the username or password is wrong | the account does not exist or the password is wrong; to reset, delete the `app_user` table and restart, the admin is recreated from `PI_ADMIN_PASSWORD` |
| A day renders empty | that date is not in the database (`NO_DATA`); greyed-out dates in the picker have no data |
| The device view cannot connect | Node-RED is not running on 1880; the data views are unaffected |