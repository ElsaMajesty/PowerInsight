# Data format and API cheat sheet

One page for teammates: what the data looks like and what each endpoint returns. The full contract (all error codes and field-by-field notes) is in **[01-Data-Contract.md](./01-Data-Contract.md)** (V1.1, 8 endpoints).

## 1. Three data layers

| Layer | Location | Produced by | Committed |
| --- | --- | --- | --- |
| raw data | team shared drive `datasets/01-04` | M1 crawls / curates | no (hundreds of GB) |
| API snapshots | `PI_SNAPSHOT_DIR` (default `/data/powerinsight`) | `modules/*/src/export*.py` | no (`.gitignore`) |
| API responses | Node-RED port 1880 | flows read snapshots + device state | — |

## 2. Shared conventions (everyone follows)

| Item | Convention |
| --- | --- |
| time zone | Asia/Shanghai (UTC+8) |
| grain | one point per 15 minutes, 96 per day; `points=24` averages each run of four |
| timestamps | point time `00:15 … 24:00`; the last point is written `24:00`, not `00:00` |
| price unit | CNY/MWh (not CNY/kWh, never divided by 1000) |
| power / load unit | MW (the app may convert for display, the API never does) |
| device power unit | kW, negative charging, positive discharging |
| date parameter | `YYYY-MM-DD` |
| price type | `da` (day-ahead, currently the only one in snapshots) / `rt` (real-time, not yet exported) |
| decimals | price 2, load 1, share 1 |
| negatives | preserved (negative prices, pumped-storage negative output); never `max(0, x)` them away |
| field naming | camelCase throughout |
| success flag | top-level `"success": true` |
| failure flag | top-level `"success": false` plus `"error": { "code", "message" }` and the matching HTTP status |

Error codes: `NO_DATA` (404), `INVALID_COMMAND` / `INVALID_PAYLOAD` / `INVALID_PARAM` / `DEVICE_OFFLINE` (400), `SOC_LIMIT` (409), `INTERNAL` (500).

## 3. Snapshot files (read by Node-RED `file in`)

| File | Generator | Serves |
| --- | --- | --- |
| `map_nodes.json` | `modules/01-map/src/export_nodes.py` | `/api/map/nodes` |
| `price_series.json` | `modules/02-spot-price/src/export_price_series.py` | `/api/price/series` |
| `supply_overview.json` | `modules/03-supply-demand/src/export_supply.py` | `/api/supply/overview` |
| `price_forecast.json` | `modules/04-forecast/src/export_forecast_window.py` | `/api/price/forecast` |

`summary.json` is produced by `export_summary.py` but is **not one of the eight endpoints** and the app does not depend on it.

Every snapshot carries its own `date`; when a request `date` does not match the file, return 404 `NO_DATA` instead of silently serving the old date.

## 4. The eight endpoints

| # | Method | Path | Query / body | Top-level fields | Source |
| --- | --- | --- | --- | --- | --- |
| 1 | GET | `/api/health` | — | `success, time, runtime, snapshotDate, snapshotReady` | constants + snapshot date |
| 2 | GET | `/api/device/status` | — | `success, device` | flow context |
| 3 | GET | `/api/device/log` | `limit` (1-50) | `success, total, logs[]` | flow context |
| 4 | POST | `/api/device/command` | `{command, value}` | `success, device, message` | flow context |
| 5 | GET | `/api/map/nodes` | `date, priceType` | `success, date, area, priceType, unit, summary, nodes[]` | `map_nodes.json` |
| 6 | GET | `/api/price/series` | `date, priceType, points` | `success, date, priceType, unit, points, stats, series` | `price_series.json` |
| 7 | GET | `/api/supply/overview` | `date, points` | `success, date, unit, points, series, stats, monthly` | `supply_overview.json` |
| 8 | GET | `/api/price/forecast` | `horizonDays` (1-7) | `success, model, generatedAt, horizonDays, unit, points, series` | `price_forecast.json` |

Only endpoint 4 writes; everything else is read-only. The course requires exactly this "can read, can command" pair.

## 5. Key response samples

### 5.1 Price series `/api/price/series`

```json
{
  "success": true,
  "date": "2026-12-02", "priceType": "da", "unit": "CNY/MWh", "points": 96,
  "stats": { "avg": 264.73, "max": 436.72, "maxTime": "21:00",
             "min": 35.51, "minTime": "12:45", "spread": 401.21 },
  "series": [ { "point": 1, "time": "00:15", "price": 278.92 } ]
}
```

`series` length equals `points`; `points` accepts 96 or 24 only, anything else returns 400 `INVALID_PARAM`.

### 5.2 Map nodes `/api/map/nodes`

```json
{
  "success": true, "date": "2026-12-02", "area": "Shaanxi",
  "priceType": "da", "unit": "CNY/MWh",
  "summary": { "unitCount": 81, "capacityMw": 34910, "openRatio": 89.2 },
  "nodes": [{
    "name": "Yulin", "voltage": 750, "city": "Yulin", "region": "Northern Shaanxi",
    "lng": 109.74, "lat": 38.29, "congested": false,
    "avgDa": 244.59, "avgRt": 280.81, "maxPrice": 565.08, "minPrice": 0.0,
    "curve": [300.34, 297.56]
  }]
}
```

37 nodes across 3 voltage levels (220/330/750 kV); `curve` has 96 points. The app mocks share the same source, so they also have 37 nodes.

### 5.3 Supply `/api/supply/overview`

```json
{
  "success": true, "date": "2026-12-02", "unit": "MW", "points": 96,
  "series": {
    "load": [35969.4], "wind": [2842.4], "solar": [0.0],
    "hydro": [1020.5], "nonMarketFire": [12800.3], "bidSpace": [16404.3]
  },
  "stats": { "loadPeak": 43488.7, "loadValley": 32510.6,
             "loadRate": 0.887, "renewShare": 19.2 },
  "monthly": { "peakLoadMW": 48142.6, "valleyLoadMW": 27070.1,
               "renewShare": 25.56, "avgSpaceMW": 13273.0 }
}
```

All six `series` keys must exist and be equal length; `hydro` can be negative (pumping), which is not dirty data.
`loadRate` is a **ratio** (0.887 = 88.7%) while `renewShare` is already a percentage (19.2 = 19.2%); the frontend must not mix them up.

### 5.4 Device object (shared by endpoints 2 and 4)

```json
{
  "success": true,
  "device": {
    "deviceId": "PI-STORAGE-001",
    "powerEnabled": true,
    "mode": "auto",
    "threshold": 200,
    "lowPriceCharge": false,
    "soc": 55,
    "capacityKwh": 10.0,
    "ratedPowerKw": 3.0,
    "currentPowerKw": -3.0,
    "gridPrice": 264.7,
    "thresholds": { "chargeBelowPrice": 200, "dischargeAbovePrice": 500 },
    "updatedAt": "2026-12-03T08:47:27.401Z"
  }
}
```

`currentPowerKw` is negative charging, positive discharging, 0 idle; `soc` is 0-100; `mode` is `charge|discharge|idle|auto`;
when `powerEnabled=false`, `mode` is forced to `idle` and power to 0. **There are no `power` / `name` / `hardwareType` fields.**

### 5.5 Command log `/api/device/log`

```json
{
  "success": true, "total": 4,
  "logs": [ { "time": "2026-12-03T09:58:20.118Z", "action": "setThresholds",
              "detail": "chargeBelowPrice=200, dischargeAbovePrice=500",
              "mode": "auto", "soc": 55 } ]
}
```

Newest first, at most 50 entries. **No `id` / `command` / `payload` / `source` / `timestamp`** - do not render the old fields.

## 6. POST commands (endpoint 4 only)

Body `{ "command": ..., "value": ... }`; omit `value` for `chargeInLowPrice`.

| command | value | Notes |
| --- | --- | --- |
| `setPower` | `"on"` / `"off"` | when off, `mode` is forced to `idle` and power to 0 |
| `setMode` | `"auto"` / `"charge"` / `"discharge"` / `"idle"` | returns 400 `DEVICE_OFFLINE` while powered off |
| `setThresholds` | `{"chargeBelowPrice":150,"dischargeAbovePrice":480}` or a single number | a number changes only the charging threshold |
| `chargeInLowPrice` | omitted | powers on automatically, `mode=charge`, `lowPriceCharge=true` |

Success returns `{ success, device, message }` where `device` is identical to `/api/device/status`, so the app can refresh immediately without waiting for the next poll. **There is no `applied` field.**

## 7. Forecast band definition

`price_forecast.json` is exported by `export_forecast_window.py`; `lower` / `upper` are approximate bands generated with `BAND_RATIO = 0.18` (`yhat ± 18%`), for chart display only and **not a 90% confidence interval**. Answer exactly that if asked during the defence; do not upgrade the claim.
