# 03-supply-demand · Supply and demand

Aggregates load, wind, solar, hydro, non-market thermal output and bid space, plus congestion sections, weather by city and unit-level load rates.

## Output
`supply_overview.json` — 96-point series for the six supply keys, day stats (`loadPeak`, `loadValley`, `loadRate` as a 0-1 ratio, `renewShare` as a percentage) and monthly summaries.

## Entry points
```bash
python3 src/export_supply.py --date 2026-12-02 --out ../../data/supply_overview.json
```

`hydro` may be negative when pumped storage is pumping; that is real data, not an error.
