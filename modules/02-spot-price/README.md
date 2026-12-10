# 02-spot-price · Spot prices

Turns the node price table into the provincial spot price series, the inter-node spread and the mid/long-term trade curves.

## Output
`price_series.json` — one day, 96 points, `stats` (avg / max / min / spread) plus the series, split by category (all / renewables / thermal) and type (day-ahead / real-time).

## Entry points
```bash
python3 src/export_price_series.py --date 2026-12-02 --out ../../data/price_series.json
```
