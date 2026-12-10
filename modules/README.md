# modules/

Single-purpose Python packages that turn the raw datasets into the four API snapshots and the local database. Each module keeps its own `README.md`, `src/` and CLI entry points, and can be run independently.

| Module | Purpose | Output |
| --- | --- | --- |
| `01-map` | node and unit inventory, node price curves | `map_nodes.json` |
| `02-spot-price` | spot price series, spread and trade curves | `price_series.json` |
| `03-supply-demand` | load, renewables, congestion, weather | `supply_overview.json` |
| `04-forecast` | multi-day / ten-day / monthly forecasts, similar days | `price_forecast.json` |

All modules share the same conventions: Asia/Shanghai time, 15-minute grain (96 points/day), CNY/MWh for prices, MW for power. See `docs/08-data-and-api-cheatsheet.md` for field formats.
