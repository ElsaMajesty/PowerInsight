# 11 · Dataset layout (the four categories)

> Records how the raw dataset directory is actually organised and what the forecast needs, and where it comes from.
> The data itself is not committed; this file only describes structure and extraction rules.

## 1. Four top-level categories

| Directory | Content | Approx. files |
| --- | --- | --- |
| `01_map` | unit distribution/status, maintenance, region profile, nodal prices, node monthly | 15k |
| `02_spot_price` | spot clearing, mid/long-term quotes, fused trade, spot spread | 10k |
| `03_supply` | balance, congestion, weather, **coal**, **demand**, monthly statistics | 12k + 770k (per-customer detail) |
| `04_forecast` | training-data copy, forecast results, similar days, monthly reports | 798k / 3.8 GB |

## 2. Inside 04_forecast (reorganised 2026-12-07)

```
04_forecast/
├── 00_training_data/         actual copy of feature data (2.4 GB) + manifest + sync.sh
├── 01_forecast_results/
│   ├── monthly/  forecast_month_YYYY-MM.json     84
│   ├── ten_day/  forecast_ten_YYYY-MM-DD.json    84
│   └── multi/    forecast_multi_YYYY-MM-DD.json  2557
├── 02_similar_days/          2547
├── 03_monthly_reports/       84
└── README.md
```

The reorganisation only introduced layers: 5356 files, contents unchanged.

## 3. Forecast inputs are not inside 04_forecast

This is the most commonly misunderstood point. 04 holds **forecast output**; the feature inputs are in 01/02/03:

| Input | Path | Grain | Role |
| --- | --- | --- | --- |
| Spot price | `02_spot_price/01_spot_clearing` | 96 points/day | history of the prediction target |
| Coal price | `03_supply/04_coal` | day | CCTD Bohai 5500/5000/4500K, cost-side exogenous variable |
| Demand | `03_supply/05_demand` | day (industry aggregate) | demand-side driver |
| Supply balance | `03_supply/01_balance` | 96 points/day | `load/wind/solar/hydro/bidSpace`, the core features |
| Weather | `03_supply/03_weather` | day/15 min | temperature, irradiance, wind speed |
| Congestion | `03_supply/02_congestion` | 96 points/day | zonal spread |
| Nodal prices | `01_map/06_node_price` | day + 96 points | 37-node spatial features |
| Unit status | `01_map/02_unit_status` | day | online capacity and maintenance |
| Monthly stats | `03_supply/06_monthly` | month | long-horizon features |

`04_forecast/00_training_data/` holds an **actual copy** of those nine inputs (793,091 files / 2.4 GB) with `manifest.json` (file count, size, unit, grain, date range) and `sync.sh`. Forecast work reads only inside 04_forecast; the source directories remain the single write point, and `sync.sh` incrementally syncs after source updates.

## 4. Corresponding code paths

| Purpose | Script | Read/write |
| --- | --- | --- |
| forecast snapshot export | `modules/04-forecast/src/export_forecast_window.py` | reads `04_forecast/01_forecast_results/monthly` (`rglob`, nesting-tolerant) |
| forecast crawling | `data-platform/crawler/forecast.py` | writes `04_forecast/01_forecast_results/multi` |
| data quality audit | `data-platform/quality/audit.py` | detects `01_forecast_results` (tolerates the old name) |

## 5. Conventions

1. New crawl files are filed by prefix: `forecast_month_*` → `monthly`, `forecast_ten_*` → `ten_day`, `forecast_multi_*` → `multi`.
2. `00_training_data` is a copy; never edit it directly. Change the source directories and run `./sync.sh`.
3. `05_demand` holds 760k files and about 3 GB; read it year by year, never in one load.
4. Raw data and snapshots never go into Git (`.gitignore` blocks them); only scripts and this documentation are committed.
