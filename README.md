# PowerInsight

A connected product for the Shaanxi electricity market. The app shows unit distribution, real-time prices, supply-demand balance and price forecasts, and remotely drives a simulated storage unit: charge when prices are low, discharge when they are high.

Course: *A Connected Product* (joint CPD + CTCP project). One team, one set of deliverables, graded by both courses.

## Architecture

```
Expo App (cpd/)  /  Web App (web/)
   ├── Sign-in → Map / Prices / Supply / Forecast ──►  data service server/app.py :1881  ──►  local SQLite
   └────────────────── Device ──────────────────────►  Node-RED 4.1.15 :1880  ──►  Simulated Storage 3 kW / 10 kWh

The local database is built once from the raw datasets by etl/build_db.py.
All computation (crawl → build → features → forecast → export) lives in data-platform/ and modules/;
the database only holds results.
```

The data layer computes and persists, the service layer only reads, the app layer only displays. Nothing is recomputed in the browser, so on-screen figures always match the report definitions.

The device is pure software: all state lives in Node-RED flow context, no board is involved. Communication is HTTP GET/POST only.

## Product Q&A (M1 four questions)

**1. What it is, and who it is for**

A tool that puts Shaanxi spot-market prices and storage scheduling on the same phone screen. Target users are industrial and commercial consumers with storage or flexible load: they care about the current price and about when to charge and discharge.

**2. What the device does**

A simulated storage unit: power on/off, four modes (charge / discharge / idle / auto), automatic charging and discharging by price threshold, SOC and power reporting. Rated 3 kW / 10 kWh, SOC range 0-100%.

**3. What the app shows**

Unit distribution and nodal price map, 96-point spot price curves (day-ahead / real-time), supply-demand balance (load, wind / solar / hydro, clearing space), 1-30 day price forecasts with ranges, and the storage unit's SOC / mode / power / command history.

**4. What the app can do**

Send four kinds of control command (power, mode, threshold, one-tap cheap charging) and poll device state. Every control is a POST that returns the full updated device object.

## Layout

```
.
├── cpd/                  Expo app
│   ├── App.js            auth gate + four tabs: Map / Prices / Supply / Forecast (device opens from the map header)
│   └── src/
│       ├── config.js     the only file you normally edit (device 1880 / data 1881 / USE_MOCK)
│       ├── api/          dataClient.js + data.js (data service), client.js + endpoints.js (device), mockServer.js
│       ├── components/   hand-drawn line chart, date picker, cards, tri-state widgets
│       ├── context/      AuthContext (session), AppContext (database health + 2557-day date set)
│       ├── hooks/        useApi (load / error / refresh / poll)
│       ├── mock/         static payloads for the device endpoints
│       └── screens/      sign-in, four views, device view
├── ctcp/                 Node-RED backend
│   └── flows/            make_flows.py (generator) + powerinsight-flows.json (device endpoints + state machine)
├── data-platform/        shared data-side capability
│   ├── crawler/          SpiritFox platform crawler (spot, supply, units, forecast, demand)
│   ├── synth/            curve shapes and gap filling
│   └── quality/          self-consistency audit
├── modules/              four business modules, the unit of team division
│   ├── 01-map/           unit distribution, nodal price map
│   ├── 02-spot-price/    spot clearing, spreads, peak/valley statistics
│   ├── 03-supply-demand/ supply balance, congestion, weather, coal, demand
│   └── 04-forecast/      feature engineering, model training, forecast export
├── etl/                  desktop data → local SQLite (schema.sql, build_db.py)
├── server/               data service: stdlib http.server, 24 read-only endpoints + 4 auth endpoints, no dependencies
├── web/                  web release: sign-in + four views, no dependencies, same-origin calls to 1881
├── analytics/            optional analysis layer (not a course deliverable): Streamlit dashboard + LightGBM skeleton
├── docs/                 contract, roles, milestones, data dictionary, defence notes
├── poster/               poster spec
└── slides/               deck outline
```

Data files are not committed (a single category holds hundreds of thousands of small JSON files, hundreds of GB). The repo keeps only crawl, build, compute and forecast code plus field documentation; data lives on the shared drive.

## Quick start

Data layer (one-off; skip if already built):

```bash
python3 etl/build_db.py          # ~35 s, writes ~/PowerInsightData/powerinsight.db
python3 server/app.py            # data service on http://0.0.0.0:1881
bash scripts/api_smoke.sh        # 29 self-checks (data endpoints, auth, bad dates)
bash scripts/release_web.sh      # packs dist/powerinsight-web-<version>.zip
```

Web app: open `http://127.0.0.1:1881/` after starting the service, or double-click `Start PowerInsight.command` (macOS), which builds the database if needed, starts the service and opens the browser.

Expo app:

```bash
cd cpd
npm install
npm start          # scan the QR code, press i for the iOS simulator, a for the Android emulator
npm run check      # syntax-only check, works without installing dependencies
```

Sign in as `张宝琦`; the password is documented in `docs/13-local-database-and-app.md` (the server stores a pbkdf2 hash; `admin` still works as a legacy alias). The sign-in screen can also register new accounts (viewer role by default; set `PI_ALLOW_REGISTER=0` to close registration).

Data views read the local database on 1881; the device view talks to Node-RED on 1880, and `USE_MOCK = true` gives a built-in demo. For device testing point `API_BASE_URL` / `DATA_API_BASE_URL` at the computer's LAN IPv4. Address differences for the three runtime environments (real phone, Android Emulator, iOS simulator) are covered in `docs/12-app-runtime-and-device-debugging.md`.

Backend:

```bash
npx node-red@4.1.15
# open http://127.0.0.1:1880, menu → Import → ctcp/flows/powerinsight-flows.json → Deploy
curl http://127.0.0.1:1880/api/health
```

One flows file, two tabs (device state machine / data endpoints). The data endpoints read snapshots with `file in`; the snapshot directory is set by `PI_SNAPSHOT_DIR` (default `/data/powerinsight`).

```bash
PI_SNAPSHOT_DIR=/path/to/snapshot npx node-red@4.1.15
```

Device testing: phone and computer on the same Wi-Fi, set `API_BASE_URL` in `cpd/src/config.js` to the computer's LAN IPv4 and `USE_MOCK` to `false`.

Data-side crawling:

```bash
cd data-platform
pip install -r requirements.txt
cp .env.example .env        # platform token
python -m crawler.spot --start 2026-11-01 --end 2026-11-30
python -m quality.audit --root /path/to/datasets
```

Data-side export (shared drive → payloads the app can consume):

```bash
ROOT=/path/to/datasets
python modules/01-map/src/export_nodes.py           --date 2026-11-30 --root $ROOT/01_map --out map_nodes.json
python modules/02-spot-price/src/export_price_series.py --date 2026-11-30 --root $ROOT/02_spot_price --out price_series.json
python modules/03-supply-demand/src/export_supply.py   --date 2026-11-30 --root $ROOT/03_supply --out supply_overview.json
python modules/03-supply-demand/src/export_summary.py  --date 2026-11-30 --supply-root $ROOT/03_supply \
       --price-root $ROOT/02_spot_price --out summary.json
```

> `summary.json` is a data-side statistics snapshot only. It is **not** part of the endpoint list and the app does not depend on it; the export exists for reporting and defence material.

Forecast chain (features → training → extrapolation → export): see `modules/04-forecast/README.md`.

## Data layer notes

- `etl/schema.sql` defines the tables; `etl/build_db.py` loads the raw datasets into SQLite. Training data and per-customer detail are not loaded (see `etl/README.md`).
- `server/app.py` uses the standard library only and opens the database read-only (`mode=ro`); the endpoint list is in `server/README.md`.
- Design trade-offs, view-to-endpoint mapping and FAQ: `docs/13-local-database-and-app.md`.

## Data notes

- Source: SpiritFox retail platform (business.spiritfox.cn), Shaanxi market; requests were reconstructed from the platform frontend, crawlers live in `data-platform/crawler/`.
- Coverage: 2020-01-01 to 2026-12-31, daily grain with 24/96 points per day.
- The platform exposes only a 4-day forecast window; longer horizons are completed by `synth/` using the platform's own definitions, and price forecasts come from the models in `modules/04-forecast/`.
- All data is used for course integration and UI validation only. It is not trading advice and is not distributed outside the team.
- Every JSON payload is `{code, msg, data, meta}`, where `meta` carries province, domain, module, unit, grain, date and data nature.

Full field and directory documentation: `docs/03-data-dictionary.md`.

## Team conventions

- Branches: `main` holds runnable versions only; work on `feat/<module>` and merge through pull requests.
- Field definitions follow `docs/01-data-contract.md`. A field change must update the contract, the mocks and the flows together, and be announced in the group chat.
- Commit messages: `feat(cpd): ...` / `fix(ctcp): ...` / `docs: ...`.
- Never commit: data files, `.env`, `node_modules/`, logs.

## Hard rules

1. HTTP GET/POST only, no MQTT.
2. Node-RED pinned to 4.1.15.
3. The app must both read state and send commands, and a web page may not replace the app.
4. JSON fields must match on both sides; change one place and you change all three.
5. Final deliverables: app source + deck + poster + flows.json, all required.
6. Everyone must be able to explain the whole chain, not just their own slice.