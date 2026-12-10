# analytics/model/

Price forecast and similar-day retrieval code (owner: M5).

## Conventions

- training script: `train_price_model.py` (placeholder)
- inference output goes to `data/processed/price_forecast.parquet` for the pages to read
- weights and checkpoints are **not committed** (already in `.gitignore`)
- run with `python -m model.train_price_model`

## To implement

1. feature engineering: load, wind/solar output, bid space, coal price, weather, congestion flag, unit start-up ratio, weekday/holiday, lags and rolling stats
2. baseline: LightGBM (one model per point, or a single model with `point` as a feature)
3. advanced: TFT (optional)
4. scenario evaluation: congested days / high-renewable days / coal price spikes
5. similar days: DTW plus feature weights (load + renewables + congestion state)
6. output columns: `yhat / yhat_lower / yhat_upper / model`, written to parquet
