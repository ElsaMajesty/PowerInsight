# Development schedule and task breakdown (4 weeks)

Assumes data is already in place, so no heavy ETL. One merge window per week.

## W1 Skeleton and data snapshots

| Member | Task | Deliverable |
| --- | --- | --- |
| M1 | unified time index, export parquet snapshots, extend the data dictionary | `data/processed/*.parquet` |
| M2 | finish the `common_chart` base component, freeze the supply layout | chart and table components |
| M3 | scaffold the weather and unit pages (demo data) | two clickable tabs |
| M4 | `main.py` navigation, global filters, theme | application shell |
| M5 | first feature table, LightGBM baseline running | baseline MAPE |
| M6 | scaffold the price and congestion pages | two clickable tabs |

Weekend: everyone merges into main and deploys a cloud preview.

## W2 Feature delivery

- M1: flag outliers instead of deep cleaning; extract shared metrics into `metrics.py`
- M2: supply page on real data, peak/valley annotations
- M3: unit map (GeoJSON), online-rate curve, maintenance table
- M4: time range picker, cross-page linking, hover/click callbacks, heatmap time slider
- M5: model comparison, per-scenario evaluation, factor importance
- M6: nodal price heatmap, spread distribution, candlesticks

## W3 Forecast and reports

- M5: TFT (optional), DTW similar-day retrieval, results written to parquet
- M6: automatic report template and export, four topic tabs
- M1: forecast write-back validation, field consistency review
- M2/M3: chart interaction details, empty and loading states
- M4: consistent styling across the app, demo page order

## W4 Integration and defence

- End-to-end testing, error scenarios, README and docs updates
- Three demo cases: a congestion price spike day, a high renewable low price day, a demand peak day
- Report and defence material

## Risks and mitigations

| Risk | Mitigation |
| --- | --- |
| large data slows the page | precompute summary tables, pages read aggregates only |
| misaligned time slots | M1 owns the `ds + point` composite key, everyone uses it |
| unstable forecast quality | LightGBM as the baseline in production, sequence models as comparison |
| several people editing one file | file ownership, shared-layer changes go through the owner's PR |
| demo stalls | fixed demo date plus pre-generated report files |
