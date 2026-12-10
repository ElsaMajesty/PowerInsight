# 14 · Data usage audit: table ↔ endpoint ↔ view

Goal: every table in the database can answer "who reads it", and conversely every field the app shows traces back to a table and an endpoint. Data is only displayed here; all computation happens offline in Python before loading (see `etl/`, `data-platform/`).

## 1. Grouped by view

### Map (01-map)

| Table | Endpoint | Content |
| --- | --- | --- |
| `map_day_overview` | `/api/map/overview` | daily unit count, capacity, online count/rate, nodal price range, most expensive node |
| `map_city_day` | `/api/map/overview` | split by city (units, online, capacity, online rate) |
| `map_group_day` | `/api/map/overview` | split by group (including online capacity) |
| `map_type_day` | `/api/map/overview` | split by unit type |
| `node` | `/api/map/nodes` | name, voltage level, city, region, lon/lat for the 37 nodes |
| `node_day_stat` | `/api/map/nodes`, `/api/map/overview` | node daily average / high / low price, congestion flag |
| `node_price` | `/api/map/node/curve` | single-node 96-point price curve |
| `node_month` | `/api/month/node` | monthly nodal prices and congestion statistics |

### Prices (02-spot-price)

| Table | Endpoint | Content |
| --- | --- | --- |
| `spot` | `/api/price/spot` | 96- or 24-point clearing prices, all/renewables/thermal x day-ahead/real-time |
| `spot_day_summary` | `/api/price/spot`, `/api/meta/day` | day-ahead/real-time average price and volume, morning/midday/evening averages |
| `spot_spread` | `/api/price/spread` | day-ahead minus real-time series plus positive/negative/zero counts |
| `trade_month` | `/api/price/trade` | mid/long-term trade by period (volume, average price, peak blocks) |
| `trade_month_summary` | `/api/price/trade` | monthly summary |
| `fused_trade` | `/api/price/trade` | daily blended trade (volume + weighted average price) |
| `coal_day`, `coal_index`, `coal_port`, `coal_plant` | `/api/month/coal` | coal price, index, port stock, plant days of cover |

### Supply (03-supply-demand)

| Table | Endpoint | Content |
| --- | --- | --- |
| `supply` | `/api/supply/overview` | 96-point load / wind / solar / hydro / non-market thermal / clearing space |
| `supply_day_summary` | `/api/supply/overview`, `/api/meta/day` | peak/valley, daily average load, load factor, renewable share, clearing space |
| `congestion_day` | `/api/supply/overview`, `/api/supply/congestion`, `/api/meta/day` | blocked section count and blocked energy |
| `congestion_section` | `/api/supply/congestion` | per-section blocked points/hours/energy/max spread |
| `congestion_curve` | `/api/supply/congestion` | 96-point section spread curve |
| `weather_day` | `/api/supply/weather` | 10 cities x 11 elements (temperature, wind speed, irradiance, humidity, precipitation probability …) |
| `load_day` | `/api/supply/load`, `/api/meta/day` | account count, forecast/actual energy, deviation rate |
| `load_industry` | `/api/supply/load` | industry-level forecast/actual/deviation |
| `supply_month` | `/api/month/supply` | 84 months of supply-demand reports |

### Forecast (04-forecast)

| Table | Endpoint | Content |
| --- | --- | --- |
| `forecast_multi`, `forecast_multi_day` | `/api/forecast/multi` | multi-day 4 days x 96 points plus daily morning/midday/evening/extremes |
| `forecast_ten`, `forecast_ten_day` | `/api/forecast/ten` | 10-day x 24 points |
| `forecast_month`, `forecast_month_day` | `/api/forecast/month` | monthly 31 days x 24 points |
| `similar_day` | `/api/forecast/similar` | similar-day ranking (total, load, tie-line, renewable, space ratios) |

### Global

| Table | Endpoint | Content |
| --- | --- | --- |
| `calendar` | `/api/meta/dates`, `/api/meta/day` | the 2557-day date set (year/month/day/weekday/quarter) |
| `catalog` | `/api/meta/catalog` | data catalogue and metric definitions |
| `unit_day_summary` | `/api/meta/day` | daily unit summary for the overview card |
| `etl_run` | `/api/health` | build-run records (data time and row counts for provenance) |
| `app_user`, `app_session` | `/api/auth/*` | accounts (pbkdf2 hash + role/status) and session tokens |

## 2. Tables that exist but nobody reads (`--lean` skips them)

| Table | Full row count | Why it is not in the app |
| --- | --- | --- |
| `unit_status_day` | 207,117 | per-unit daily on/off state; the UI only shows the aggregated online rate |
| `unit_capacity_curve` | 245,472 | online capacity curve, already aggregated into `map_day_overview` |
| `maintenance` | 2,976 | maintenance plan; no view for it in the four pages |
| `must_run` | 28,250 | must-run list, same reason |
| `region_profile` | 252 | regional profile, overlaps `map_city_day` |
| `report_month` | 15,342 | raw monthly report rows; the monthly view uses the `*_month` tables |
| `report_month_summary` | 168 | monthly aggregation, same reason |
| `spread_month` | 0 | defined in the schema, never written by the ETL |

About 470k rows and 196 MB in total. After `python3 etl/build_db.py --fresh --lean` the database drops from 1.08 GB to 887 MB with 41 tables, and all 24 data endpoints plus 4 auth endpoints keep working (`bash scripts/api_smoke.sh`, 29 checks passing).

## 3. Definition reminders

- `map_day_overview.open_ratio` and the summed `map_city_day` online rate are not the same definition (84.8% vs 89.2%); each page shows its own source value without re-conversion.
- The node curve endpoint returns no time field, so the x axis maps 96 point indices onto 00:00-23:45 (identical handling in web and app).
- A full backup is kept at `~/PowerInsightData/powerinsight-full.bak.db` if those 7 tables are ever needed.