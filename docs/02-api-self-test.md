# 02 · CTCP API self-test record

- Tested by: A (data + CTCP backend)
- Date: 2026-12-03
- Runtime: Node-RED **4.1.15** (`npx node-red@4.1.15` / `node_modules/.bin/node-red`), port `1880`
- Snapshot directory: `PI_SNAPSHOT_DIR`, here `~/pi-ctcp/snapshot`
- Snapshot date: 2026-12-02 (forecast window starts 2026-12-03, 4 days)
- Method: `curl` against every endpoint, checking HTTP status, `success`, and that fields match the contract

## 1. How to reproduce

```bash
mkdir -p ~/pi-ctcp && cd ~/pi-ctcp
npm i node-red@4.1.15

# build snapshots (scripts in modules/*/src; --root points at the raw data directory)
python3 modules/01-map/src/export.py           --root <raw-data>/01_map
python3 modules/02-spot-price/src/export.py    --root <raw-data>/02_spot_price
python3 modules/03-supply-demand/src/export.py --root <raw-data>/03_supply
python3 modules/04-forecast/src/export_forecast_window.py --root <raw-data>/04_forecast/01_forecast

export PI_SNAPSHOT_DIR=$HOME/pi-ctcp/snapshot
./node_modules/.bin/node-red --userDir ./nr -p 1880 ./flows.json
```

## 2. GET results

| # | Endpoint | HTTP | Result | Key checks |
| --- | --- | --- | --- | --- |
| 1 | `/api/health` | 200 | pass | `snapshotDate=2026-12-02`, `snapshotReady=true`, `runtime=Node-RED 4.1.15` |
| 2 | `/api/device/status` | 200 | pass | `device` carries `powerEnabled/mode/threshold/lowPriceCharge` plus extensions, matching contract §3 |
| 3 | `/api/device/log` | 200 | pass | `total` equals the number of `logs`, newest first, `limit` applied |
| 4 | `/api/map/nodes` | 200 | pass | 37 nodes with `lng/lat/curve(96)/avgDa/avgRt`, `success=true` |
| 5 | `/api/price/series` | 200 | pass | 96 points, `avg=264.73`, `max=436.72@21:00`, `min=35.51@12:45` |
| 6 | `/api/supply/overview` | 200 | pass | six series of 96 points, `loadPeak=43488.7`, `renewShare=19.2` |
| 7 | `/api/price/forecast` | 200 | pass | 4 days x 24 points = 96 rows, first `2026-12-03 01:00 yhat=308.5` |

Sample responses:

```json
GET /api/health
{"success":true,"time":"2026-12-03T00:47:21.317Z","runtime":"Node-RED 4.1.15","snapshotDate":"2026-12-02","snapshotReady":true}

GET /api/price/series
{"date":"2026-12-02","priceType":"da","unit":"CNY/MWh","points":96,"stats":{"avg":264.73,"max":436.72,"maxTime":"21:00","min":35.51,"minTime":"12:45","spread":401.21},"series":[{"point":1,"time":"00:15","price":278.92}, ...],"success":true}

GET /api/map/nodes
{"date":"2026-12-02","area":"Shaanxi","priceType":"da","unit":"CNY/MWh","summary":{"unitCount":81,"capacityMw":34910,"openRatio":89.2},"nodes":[{"name":"Yulin","voltage":750,"city":"Yulin","region":"Northern Shaanxi","lng":109.74,"lat":38.29,"congested":false,"avgDa":244.59,"avgRt":280.81,"maxPrice":565.08,"minPrice":0.0,"curve":[...96...]}, ...],"success":true}
```

## 3. POST control chain (the course requires two-way communication)

| Case | Body | HTTP | Result |
| --- | --- | --- | --- |
| switch to charge | `{"command":"setMode","value":"charge"}` | 200 | `mode=charge`, `lowPriceCharge=true`, full device returned |
| change thresholds | `{"command":"setThresholds","value":{"chargeBelowPrice":150,"dischargeAbovePrice":480}}` | 200 | `threshold=150`, `thresholds` updated too |
| power off | `{"command":"setPower","value":"off"}` | 200 | `powerEnabled=false`, `mode=idle`, `currentPowerKw=0` |
| mode change while off | `{"command":"setMode","value":"auto"}` | 400 | `DEVICE_OFFLINE` (rejected as expected) |
| cheap-window charge | `{"command":"chargeInLowPrice"}` | 200 | powers on automatically, `mode=charge` |
| invalid command | `{"command":"nope"}` | 400 | `INVALID_COMMAND` |

State evolution (`charge` mode, GET the status after 22 s):

```json
{"mode":"charge","powerEnabled":true,"currentPowerKw":-3,"soc":55.3,"gridPrice":264.7}
```

Power is negative (charging) and SOC rose from 55 to 55.3, so "POST changes state → timer evolves it → GET reads the new state" holds.

Log check (`GET /api/device/log?limit=5`):

```json
{"success":true,"total":4,"logs":[
 {"time":"2026-12-03T00:47:27.458Z","action":"chargeInLowPrice","detail":"","mode":"charge","soc":55},
 {"time":"2026-12-03T00:47:27.440Z","action":"setPower","detail":"\"off\"","mode":"idle","soc":55},
 {"time":"2026-12-03T00:47:27.411Z","action":"setThresholds","detail":"{\"chargeBelowPrice\":150,\"dischargeAbovePrice\":480}","mode":"charge","soc":55},
 {"time":"2026-12-03T00:47:27.401Z","action":"setMode","detail":"\"charge\"","mode":"charge","soc":55}]}
```

## 4. Parameters and error cases

| Case | Request | HTTP | Response |
| --- | --- | --- | --- |
| down-sampled prices | `/api/price/series?points=24` | 200 | `points=24`, 24 rows, first `01:00 / 307.47` |
| missing date | `/api/price/series?date=2026-01-01` | 404 | `NO_DATA`, message echoes the current snapshot date |
| trimmed forecast | `/api/price/forecast?horizonDays=2` | 200 | `horizonDays=2`, 48 rows, first `yhat=308.5 lower=252.97 upper=364.03` |
| bad point count | `/api/price/series?points=48` | 400 | `INVALID_PARAM`, only 96 or 24 allowed |
| missing file | restart and request with the snapshot removed | 500 | `INTERNAL`, message names the missing file (catch node) |

## 5. Known limits

1. The forecast `lower/upper` band is approximated at ±18% by the export script; the platform only provides point forecasts, so the band is display-only.
2. The `price_series` snapshot currently holds day-ahead (`da`) prices only; `priceType=rt` returns `NO_DATA` until the export script is extended.
3. Device state lives in flow context, so **restarting Node-RED resets it** (soc=55, mode=auto); run `chargeInLowPrice` once before a demo so the curve moves.
4. CORS: Node-RED `http in` does not enable CORS by default; the React Native fetch is not subject to same-origin, but browser-based testing needs an `Access-Control-Allow-Origin` header.
