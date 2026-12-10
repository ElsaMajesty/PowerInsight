# Data dictionary

Four dataset categories, split by business purpose and mapping one-to-one onto the four data views in the app. They live in `datasets/` on the team shared drive.

```
datasets/
├── 01_map/
├── 02_spot_price/
├── 03_supply/
└── 04_forecast/
```

Common file format:

```json
{
  "code": 200,
  "msg": "ok",
  "data": { "...": "business payload" },
  "meta": {
    "province": "Shaanxi",
    "domain": "market insight",
    "module": "spot",
    "category": "all/renewables/thermal x day-ahead/real-time x 24/96",
    "unit": "MWh / CNY per MWh",
    "grain": "day + 24/96 points",
    "date": "2020-01-01",
    "nature": "simulated (system integration only, not real trading data)",
    "source": "business.spiritfox.cn",
    "dataset": "spot price",
    "datasetCode": "02",
    "subCategory": "01_spot_clearing",
    "sourceDataset": "market_insight_sx",
    "sourcePath": "market_insight_sx/spot/spot_2020-01-01.json"
  }
}
```

`meta` is the global index: statistics, cross-category retrieval and quality audits can locate a file from `meta` alone without parsing `data`.

---

## 01 Map

Spatial data: where units are, whether they are running, and how nodal prices spread.

| Sub-category | File naming | Grain | Key fields |
| --- | --- | --- | --- |
| 01_unit_distribution | `overview_YYYY-MM-DD.json` | day | `overview` (unit count, capacity MW, online capacity share), `mapDistribution[]` (city, region, openUnits, shutUnits), `citySummary`, `groupSummary`, `typeSummary`, `timeAxis[96]` |
| 02_unit_status | `status_YYYY-MM-DD.json` | day + 96 points | per unit `unitName`, `capacity`, `status[]` (0 off / 1 on) |
| 03_maintenance | `maintenance_YYYY-MM.json` | month | `applicant`, `device`, `level`, `startDate`, `endDate`, `capacity` |
| 04_must_run | `must_YYYY-MM.json` | month | `unitName`, `state`, `reason`, `capacity` |
| 05_region_profile | `region_YYYY-MM.json` | month | per region (north / central / south): capacity, online rate, load share |
| 06_node_price | `distribution_YYYY-MM-DD.json` | day + 96 points | `nodes[]`: name, voltage, city, region, longitude, latitude, congested, `price.dayAhead[]`, `price.realTime[]` |
| 07_node_monthly | `node_month_YYYY-MM.json` | month | 37 nodes: average, peak/valley, congested days/hours, ranking |

37 nodes across 3 voltage levels (750 / 330 / 220 kV).

Endpoint exposed to the app: `GET /api/map/nodes`, reading the day's `distribution` and returning coordinates, day-ahead/real-time averages and the congestion flag.

---

## 02 Spot prices

Realised prices, not forecasts.

| Sub-category | File naming | Grain | Key fields |
| --- | --- | --- | --- |
| 01_spot_clearing | `spot_YYYY-MM-DD.json` | day + 24/96 points | `summary` (per type: day-ahead/real-time volume and weighted price, morning/midday/evening), `detail24[]`, `detail96[]` (period plus four volume/price fields for all/renewables/thermal), `byCategory[]` |
| 02_mid_long_term | `trade_YYYY-MM.json` | month + 24/96 points | volume and average price for 8 trade products |
| 03_fused_trade | `fusion_YYYY-MM.json` | month (daily rows) | daily volume and price, total clearing |
| 04_spot_spread | `spread_YYYY-MM-DD.json` | day + 96 points | `rows[]`: period, direction, spread (day-ahead minus real-time), cls (positive/zero/negative), `summary` shares |

Endpoint: `GET /api/price/spot?date=&priceType=da|rt&points=24|96`.
Day-ahead reads `detail96[].all.dayAheadPrice`; real-time reads the same structure under `realTimePrice`.

---

## 03 Supply and demand

Supply-side and demand-side fundamentals.

| Sub-category | File naming | Grain | Key fields |
| --- | --- | --- | --- |
| 01_balance | `supply_YYYY-MM-DD_dayAhead_96.json` | day + 24/96 points | `series[]`: `loadTieLine` (load plus tie-line), `windTotal`, `solarTotal`, `hydroTotal`, `nonMarketFire`; clearing space sits at the top level in `clearingSpace{actual, forecast}` (MW) |
| 02_congestion | `congestion_YYYY-MM-DD.json` | day + 96 points | `sections[]`, `table`, `blockedSectionCount`, `blockSummary`, `spreadCurve`, `totalBlockMWh` |
| 03_weather | `weather_YYYY-MM-DD.json` | day + 96 points | `elements[]` (11 elements), `cities[]`: city, region, temperature, windSpeed, irradiance … |
| 04_coal | `coal_YYYY-MM.json` | month (daily rows) | CCTD index, Qinhuangdao port stock, Shaanxi plant gate price |
| 05_demand | `usage_forecast_{account}_{date}.json` | day + 96 points | 150 accounts: `account`, `industry`, `load[96]`, `totalMWh` |
| 06_monthly | `supply_monthly_YYYY-MM.json` | month | `peakLoadMW`, `valleyLoadMW`, `avgLoadMW`, `renewMWh`, `renewShare`, `avgSpaceMW` |

The supply identity: `clearing space = load + tie-line − wind − solar − hydro − non-market thermal`. The audit script checks exactly this.

Endpoints: `GET /api/supply/overview?date=` (six curves, daily indicators, monthly stats), `GET /api/supply/load`, `GET /api/supply/congestion`, `GET /api/supply/weather`.

---

## 04 Forecast

| Sub-category | File naming | Grain | Key fields |
| --- | --- | --- | --- |
| 01_price_forecast | `forecast_month_YYYY-MM.json` | month + 24 points | `monthlyMean`, `rows[]` (date, arithMean, early, noon, evening, max, min), `series[]` (date + values[24]) |
| 02_similar_day | `similar_YYYY-MM-DD.json` | day + 96 points | `runDate`, `weights`, `ranking[]` (top-10 similar days with similarity), `priceCurves[]` |
| 03_monthly_report | `report_YYYY-MM.json` | month | daily x 6 metric groups, period tables, four topic pages |

The platform only exposes a 4-day window; beyond that the models in `modules/04-forecast/` extrapolate.

Endpoints: `GET /api/forecast/multi|ten|month|similar|accuracy`.

---

## Derived metric definitions

| Metric | Formula | Used by |
| --- | --- | --- |
| day-ahead weighted price | Σ(price × volume) / Σ volume | spot summary, overview cards |
| peak-valley spread | max(96 points) − min(96 points) | prices view, storage revenue estimate |
| load factor | average load / peak load | supply view |
| renewable share | renewable energy / total energy | supply view, monthly stats |
| forecast MAPE | mean(\|y−ŷ\|/\|y\|), excluding points with \|y\|<10 | model evaluation |

## Data volume (shared drive today)

| Category | Files | Size |
| --- | --- | --- |
| 01_map | 8,007 | 357 MB |
| 02_spot_price | 7,839 | 146 MB |
| 03_supply | 785,420 | 2,020 MB |
| 04_forecast | 5,356 | 49 MB |

Too many files for git, so only code is committed. To get sample data for frontend work, export a small JSON with `modules/*/src/export_*.py` into `cpd/src/mock/`.
