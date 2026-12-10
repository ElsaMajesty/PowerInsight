# 01 · Data Contract (V1.1, final)

> Status: **final**. This file is the single source of truth for CPD (the app), CTCP (Node-RED), mock data and snapshot export.
> Any field change must start here, then be announced to everyone, then applied to mocks / flows / frontend parsing. Unilateral changes are forbidden.

## 0. Conventions

| Item | Convention |
| --- | --- |
| Base URL | `http://[computer IPv4]:1880`, phone and computer on the same Wi-Fi |
| Protocol | HTTP `GET` / `POST` only; no MQTT, no WebSocket |
| Request body | `POST` always `Content-Type: application/json` |
| Response body | always `Content-Type: application/json; charset=utf-8` |
| Encoding | UTF-8 |
| Field naming | camelCase |
| Units | price `CNY/MWh`; power `MW`; SOC `%`; time `HH:mm`, the last point written `24:00` |
| Time grain | prices / supply / nodes 96 points per day (15 min); forecast 24 points per day (hourly) |
| Success flag | top-level `success: true` |
| Failure flag | top-level `success: false` plus `error: { code, message }` and a matching HTTP status |

### Unified error shape

```json
{
  "success": false,
  "error": { "code": "NO_DATA", "message": "No snapshot for 2026-01-01; the current snapshot date is 2026-12-02" }
}
```

| HTTP | code | Meaning |
| --- | --- | --- |
| 400 | `INVALID_COMMAND` / `INVALID_PAYLOAD` / `INVALID_PARAM` | bad command, body or query parameter |
| 404 | `NO_DATA` | the requested date is not in the snapshot |
| 409 | `SOC_LIMIT` | SOC already full or empty, the command cannot run |
| 400 | `DEVICE_OFFLINE` | device is powered off; run `setPower on` first |
| 500 | `INTERNAL` | backend failure (missing file, parse error, …) |

## 1. Endpoint list (exactly 8)

| Method | Path | Purpose | Caller | Snapshot |
| --- | --- | --- | --- | --- |
| GET | `/api/health` | health check | whole app | `summary.json` |
| GET | `/api/device/status` | read device state | device view | flow context |
| GET | `/api/device/log` | device command log | device view | flow context |
| POST | `/api/device/command` | send a control command (**the only write endpoint**) | device view | flow context |
| GET | `/api/map/nodes` | grid nodes and nodal prices | map view | `map_nodes.json` |
| GET | `/api/price/series` | spot price time series | prices view | `price_series.json` |
| GET | `/api/supply/overview` | unit output and supply balance | supply view | `supply_overview.json` |
| GET | `/api/price/forecast` | price forecast | forecast view | `price_forecast.json` |

> `/api/summary` is not part of the eight; it is a data-side statistics snapshot and the frontend must not depend on it.

## 2. GET `/api/health`

200:

```json
{
  "success": true,
  "time": "2026-12-03T08:47:21.317Z",
  "runtime": "Node-RED 4.1.15",
  "snapshotDate": "2026-12-02",
  "snapshotReady": true
}
```

`snapshotReady=false` means the snapshot is not ready; the app should show "backend online, data not ready".

## 3. GET `/api/device/status`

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

- `mode` is one of `auto` / `charge` / `discharge` / `idle`.
- `currentPowerKw`: positive discharging, negative charging, 0 idle.
- when `powerEnabled` is `false`, `mode` is forced to `idle` and power to 0.
- state evolves automatically every 10 s (SOC from power and capacity; in `auto` mode charging and discharging follow the thresholds and `gridPrice`).
- the device is **software-simulated** (course option A); there is no physical board.

## 4. GET `/api/device/log?limit=20`

```json
{
  "success": true,
  "total": 4,
  "logs": [
    { "time": "2026-12-03T08:47:27.458Z", "action": "chargeInLowPrice", "detail": "", "mode": "charge", "soc": 55 }
  ]
}
```

`limit` is 1-50, default 20; entries are newest first and at most the last 50 are kept.

## 5. POST `/api/device/command`

Body:

```json
{ "command": "setMode", "value": "charge" }
```

- `command` is required, one of `setPower` / `setMode` / `setThresholds` / `chargeInLowPrice`.
- `value` is required (except for `chargeInLowPrice`) and its shape depends on the command.
- the legacy `payload` is accepted as an alias of `value`; new code uses `value`.

| command | value | Behaviour |
| --- | --- | --- |
| `setPower` | `"on"` / `"off"` | power on/off; when off, `mode=idle` and power 0 |
| `setMode` | `"auto"` / `"charge"` / `"discharge"` / `"idle"` | switch mode; returns `DEVICE_OFFLINE` when off |
| `setThresholds` | `{"chargeBelowPrice":150,"dischargeAbovePrice":480}` or a number | update thresholds; a number changes only the charging threshold |
| `chargeInLowPrice` | omitted | charge now (powers on automatically, `mode=charge`) |

200 returns the **complete device object** (identical to `device` from `/api/device/status`) plus a `message`:

```json
{
  "success": true,
  "device": { "...": "same device as GET /api/device/status" },
  "message": "setMode applied"
}
```

Failure example (400):

```json
{ "success": false, "error": { "code": "DEVICE_OFFLINE", "message": "Device is off, run setPower on first" } }
```

**This is the only write endpoint in the system and the course requires it.**

## 6. GET `/api/map/nodes?date=2026-12-02&priceType=da`

```json
{
  "date": "2026-12-02",
  "area": "Shaanxi",
  "priceType": "da",
  "unit": "CNY/MWh",
  "summary": { "unitCount": 81, "capacityMw": 34910, "openRatio": 89.2 },
  "nodes": [
    {
      "name": "Yulin",
      "voltage": 750,
      "city": "Yulin",
      "region": "Northern Shaanxi",
      "lng": 109.74,
      "lat": 38.29,
      "congested": false,
      "avgDa": 244.59,
      "avgRt": 280.81,
      "maxPrice": 565.08,
      "minPrice": 0.0,
      "curve": [300.34, 297.56, 289.06]
    }
  ],
  "success": true
}
```

- 37 nodes at 220/330/750 kV; coordinates are `lng` / `lat` and can be used directly.
- `curve` is the node's 96-point day-ahead curve for the day (only the first 3 points shown); `avgDa` / `avgRt` are the daily day-ahead and real-time averages.
- query parameters are optional; a `date` different from the snapshot returns 404 `NO_DATA`.

## 7. GET `/api/price/series?date=2026-12-02&points=96`

```json
{
  "date": "2026-12-02",
  "priceType": "da",
  "unit": "CNY/MWh",
  "points": 96,
  "stats": { "avg": 264.73, "max": 436.72, "maxTime": "21:00", "min": 35.51, "minTime": "12:45", "spread": 401.21 },
  "series": [
    { "point": 1, "time": "00:15", "price": 278.92 }
  ],
  "success": true
}
```

- `points` is `96` or `24` only; for 24 the backend averages each four adjacent points and uses the hour's last point as `time`.
- negative prices are preserved, never truncated.
- parameters: `date`, `points`, `priceType` (`da` day-ahead / `rt` real-time; the snapshot currently holds `da` only).

## 8. GET `/api/supply/overview?date=2026-12-02&points=96`

```json
{
  "date": "2026-12-02",
  "unit": "MW",
  "points": 96,
  "stats": { "loadPeak": 43488.7, "loadValley": 32510.6, "loadRate": 0.887, "renewShare": 19.2 },
  "series": {
    "load": [35969.4, 35999.4],
    "wind": [2842.4, 2801.6],
    "solar": [0.0, 0.0],
    "hydro": [1020.5, 1018.2],
    "nonMarketFire": [12800.3, 12790.1],
    "bidSpace": [16404.3, 16210.7]
  },
  "monthly": { "peakLoadMW": 48142.6, "valleyLoadMW": 27070.1, "renewShare": 25.56, "avgSpaceMW": 13273.0 },
  "success": true
}
```

- the six series are equal length and match `points` (only the first 2 points shown); `points=24` averages each hour.
- `bidSpace` is clearing space (derived from the platform's top-level `clearingSpace`); `monthly` holds the same month's statistics for reference.

## 9. GET `/api/price/forecast?horizonDays=4`

```json
{
  "model": "platform-window",
  "generatedAt": "2026-12-03T08:42:57+08:00",
  "horizonDays": 4,
  "unit": "CNY/MWh",
  "points": 24,
  "series": [
    { "horizon": 0, "date": "2026-12-03", "point": 1, "time": "01:00", "yhat": 308.5, "lower": 252.97, "upper": 364.03 }
  ],
  "success": true
}
```

- `horizon` starts at 0 for the first forecast day; `horizonDays` is 1-7, defaulting to the snapshot's 4.
- `points` is the number of points per forecast day (24).
- the platform provides point forecasts only; `lower` / `upper` are approximated by the export script with `BAND_RATIO = 0.18` for display only and are not an accuracy claim.

## 10. Snapshot files and generators

| Snapshot | Generator | Source |
| --- | --- | --- |
| `map_nodes.json` | `modules/01-map/src/export.py` | `01_map/06_node_price` |
| `price_series.json` | `modules/02-spot-price/src/export.py` | `02_spot_price/01_spot_clearing` |
| `supply_overview.json` | `modules/03-supply-demand/src/export.py` | `03_supply/01_balance` |
| `price_forecast.json` | `modules/04-forecast/src/export_forecast_window.py` | `04_forecast/01_forecast_results/monthly` |
| `summary.json` | data-side aggregation | statistics over the snapshots above |

- the snapshot directory is set by the Node-RED environment variable `PI_SNAPSHOT_DIR`, default `/data/powerinsight`.
- snapshots are **not committed** (`.gitignore`), only the generator scripts are.
- after updating a snapshot no restart is needed: the next request reads the new file, since `*_forecast.json` and friends are read live with `file in`.

## 11. Change log

| Version | Date | Change |
| --- | --- | --- |
| V1.0 | 2026-11-30 | first draft with 9 endpoints |
| V1.1 | 2026-12-03 | aligned to the course's 8 endpoints; `value` is the official POST field (`payload` still accepted); `device` is "four required fields plus extensions"; `/api/summary` marked as reserved |
