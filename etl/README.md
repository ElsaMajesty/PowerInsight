# ETL: raw desktop data → local SQLite

Loads the daily JSON files under the raw data root (2020-01-01 to 2026-12-31) into `~/PowerInsightData/powerinsight.db` once, so `server/app.py` can serve read-only queries and the app can display them.

## Why

The raw data is four categories and 28 sub-categories, roughly 1.6 million small JSON files (tens of GB). Reading files per request would open hundreds of files per query, while the heavy Python work (training, forecasting, monthly aggregation) has already run offline. So:

- **the display side only reads the database** and never recomputes, so a query takes milliseconds;
- **the compute side stays in `analytics/`** with the model code, interfaces and training scripts intact; change the data and you re-run the ETL or write back the extra results.

## Tables

`etl/schema.sql` defines the tables, grouped by category:

| Group | Tables |
| --- | --- |
| Metadata | `calendar`, `catalog`, `app_user` |
| 01 Map | `unit`, `unit_status_day`, `unit_capacity_curve`, `node`, `node_price`, `node_day_stat`, `map_city_day`, `map_group_day`, `map_type_day` |
| 02 Prices | `spot`, `spot_day_summary`, `spot_spread`, `trade_month`, `trade_fused_day` |
| 03 Supply | `supply`, `supply_day_summary`, `congestion_curve`, `congestion_section`, `weather_day`, `load_day`, `load_industry` |
| 04 Forecast | `forecast_multi_day`, `forecast_ten_day`, `forecast_month_day`, `similar_day` |
| Monthly | `report_month`, `coal_index` |

> Training data (793,299 files) and per-customer demand detail (769,913 files) are not loaded: the former is model input, the latter is already covered by the `usage_summary_*` industry aggregates. Read the raw directories with the `analytics/` scripts when you need them.

## Usage

```bash
# full build (about 30-40 s, produces 1.0-1.1 GB)
python3 etl/build_db.py

# a short date range for validation
python3 etl/build_db.py --since 2026-12-01 --until 2026-12-03 --limit-days 3

# custom path / rebuild
python3 etl/build_db.py --db /tmp/t.db --fresh

# lean build: only the tables the endpoints actually read (saves ~470k rows / 196 MB)
python3 etl/build_db.py --fresh --lean
# apply the same pruning to an existing database (DROP + VACUUM)
python3 etl/build_db.py --prune
```

Options:

| Option | Meaning |
| --- | --- |
| `--db` | target database, defaults to `~/PowerInsightData/powerinsight.db`, also settable with `PI_DB` |
| `--since` / `--until` | only process dates in this range |
| `--limit-days N` | process at most N days, for quick smoke tests |
| `--fresh` | delete and rebuild, avoiding leftover schema |

The raw data root defaults to the desktop dataset folder and can be overridden with `PI_DATA_ROOT`.

## Current database (measured 2026-12)

- 887.5 MB after `--lean` (1083.5 MB full), about 12.2 million rows, 2557 days (2020-01-01 to 2026-12-31) with no gaps
- largest table: `node_price` with 9,082,464 rows (37 nodes x 96 points x 2557 days)
- other large tables: `spot` 1,472,832, `forecast_multi` 981,888, `supply` 490,944, `weather_day` 281,270

Bad files are skipped and logged instead of aborting the build; a per-day success/failure count is printed at the end.
