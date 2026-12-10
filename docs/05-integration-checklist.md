# Integration and demo checklist

> Run before W7 integration, before submission, and before the live demo. If any line fails, do not ship.

## A. Environment and versions

- [ ] `npx node-red@4.1.15` is running and the log shows `Node-RED version: v4.1.15`
- [ ] `ctcp/flows/powerinsight-flows.json` imported and **Deploy** pressed
- [ ] the four snapshot files exist under `PI_SNAPSHOT_DIR` and `date` is the demo day
- [ ] `curl http://127.0.0.1:1880/api/health` → `snapshotReady: true`
- [ ] phone and computer on the same Wi-Fi (or hotspot)
- [ ] `cpd/src/config.js`: `API_BASE_URL = 'http://<computer IPv4>:1880'`, `USE_MOCK = false`

State is intentionally memory-only; `contextStorage: localfilesystem` is **not** needed (early docs said so, now obsolete). One Deploy resets state to initial values, which is convenient before a demo.

## B. Check all eight endpoints with curl

- [ ] `GET /api/health` → 200, `snapshotDate` is the demo day
- [ ] `GET /api/device/status` → `device` matches V1.1 (`powerEnabled` is boolean, `soc` is numeric, no `power`/`name`/`hardwareType`)
- [ ] `POST /api/device/command {"command":"setMode","value":"charge"}` → `currentPowerKw` turns negative
- [ ] invalid mode `foo` → 400 `INVALID_PAYLOAD`
- [ ] `setMode=charge` while powered off → 400 `DEVICE_OFFLINE`
- [ ] missing `value` (except `chargeInLowPrice`) → 400 `INVALID_PAYLOAD`
- [ ] `GET /api/price/series?date=...&points=96` → `series` length 96, `point` continuous 1..96
- [ ] `GET /api/price/series?points=30` → 400 `INVALID_PARAM`
- [ ] `GET /api/map/nodes?date=...&priceType=da` → 37 nodes
- [ ] `GET /api/supply/overview?date=...` → six keys of equal length
- [ ] `GET /api/price/forecast?horizonDays=4` → 4x24 points, `lower ≤ yhat ≤ upper`
- [ ] date `2026-01-01` → 404 `NO_DATA`
- [ ] `GET /api/summary` → **404** (never part of the eight endpoints)

## C. Contract consistency (the big mark loser)

- [ ] every field the app parses exists in `docs/01-Data-Contract.md`
- [ ] mock JSON diffed against real responses: names, types, nesting identical
- [ ] no field exists on only one side
- [ ] errors are always `{success:false, error:{code,message}}`
- [ ] log fields are `time/action/detail/mode/soc`, not `id/command/payload/timestamp`

## D. App loop

- [ ] all five tabs open, no white or red screen
- [ ] no red banner at the top (meaning `/api/health` works and the snapshot is ready)
- [ ] prices: picker selects the snapshot day, 96/24 switch works
- [ ] supply: six series with multi-select legend, load factor formatted like 88.7%
- [ ] forecast: one band chart, date pills switch
- [ ] map: dots are selectable, switching filters leaves no stale node
- [ ] device: power off → off + idle; power on; switch to charge
- [ ] device: both threshold inputs submit
- [ ] "cheap-window charge" → success toast and a new log entry
- [ ] turn off phone Wi-Fi → readable error with code and retry button, never a white page

## E. Submission material

- [ ] app source (`cpd/`): `npm install && npm run check && npm start` all pass
- [ ] `ctcp/flows/powerinsight-flows.json` exported (56 nodes, 2 tabs, with coordinates) and committed
- [ ] `git status` clean, no snapshots / data / `node_modules` committed by mistake
- [ ] presentation covers all eight mandatory sections
- [ ] poster print-ready PDF at hand
