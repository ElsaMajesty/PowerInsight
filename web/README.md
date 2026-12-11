# PowerInsight web release (v1.1.0)

The version you can open straight in a browser: sign-in plus five bottom tabs (map / weather / prices / supply / forecast), sharing the same endpoints, metric definitions and colour system as the Expo app in `cpd/`.

No third-party dependencies: no React, no ECharts, no map SDK. Charts are drawn on canvas, the two maps use a bundled Shaanxi boundary. Market data and authentication use the same-origin Python service. Weather uses the Open-Meteo forecast API.

## Running

```bash
python3 etl/build_db.py --fresh --lean   # build the database (skip if it exists)
python3 server/app.py                    # start the service, 127.0.0.1:1881 by default
# open http://127.0.0.1:1881
```

`server/app.py` mounts `web/` as its static root, so there is no separate frontend server and no CORS.

On macOS the bundle script also ships `Start PowerInsight.command`, which builds the database if missing, starts the service and opens the browser in one double-click.

## Layout

```
web/
├── index.html   sign-in / register, header (date + user menu), four tabs, change-password modal
├── app.js       API wrapper + four views + canvas line/scatter charts + tooltips
├── styles.css   dark palette, cards, KPIs, tables, responsive rules
└── favicon.svg
```

## Feature map

| Where | What it does |
| --- | --- |
| Sign-in | Sign in / register tabs; registration asks for a display name; server error codes become readable messages |
| Header "Latest" | jumps to the last day in the database (never later than today) |
| Header date | native `<input type=date>`, limited to the 2557 days present in the database |
| User menu | change password, sign out; the session lives in localStorage for 7 days |
| Map | 5 KPIs, Shaanxi boundary with 37 nodes (colour = daily average, red ring = congested, click to select), single-node 96-point curve, node x time heatmap, units by city, capacity by unit type donut, capacity by group, node detail table |
| Weather | Shaanxi forecast map, hourly playback, city and county readings, and weather layers |
| Prices | all / renewables / thermal x 96 / 24 points; day-ahead vs real-time lines with a clickable legend, spread curve, spread composition donut, nodal price heatmap, mid-term trade by period (bars), daily blended trade, coal price and port stock |
| Supply | six day-ahead / real-time series (load, wind, solar, hydro, non-market thermal, clearing space) with toggleable legend, generation mix stack, clearing space curve, congestion ranking bars and detail table, weather (11 elements x 10 cities), demand forecast deviation, monthly supply-demand table |
| Forecast | 4-day / 10-day / 31-day modes, target-day KPIs, daily summary table (click a row to switch the curve), accuracy backtest (MAPE / bias), similar-day top 10 |
| Header "Daily report" | builds a Markdown report for the selected day and downloads it |

Deep links: `/#weather`, `/#price`, `/#supply`, `/#forecast` open straight on that tab.

## Self-check

A full browser interaction regression was run (failed sign-in message → sign-in → tab switching → date change → change-password modal open/close → sign-out → registration → deep link), 20 checks passing.

```bash
bash scripts/api_smoke.sh        # 24 data endpoints + 4 auth endpoints, 29 checks
bash scripts/release_web.sh      # packs dist/powerinsight-web-<version>.zip
```

## Constraints

- Display only: no statistics are computed in the browser. Every metric is computed offline in Python and stored in the database.
- Market views can run offline with the local database. The Weather tab requires internet access.
- Colours, cards and KPIs match the app, so the two frontends never tell different stories during the defence.
