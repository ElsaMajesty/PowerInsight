# 04-forecast · Forecasts

Produces multi-day, ten-day and monthly price forecasts and the similar-day lookup.

## Output
`price_forecast.json` — model name, generation time, horizon (1-7 days), `points` and per-day series with `yhat`, `lower`, `upper`.

The band is generated with `BAND_RATIO = 0.18` (`yhat ± 18%`) for chart display; it is not a statistical confidence interval.

## Entry points
```bash
python3 src/export_forecast_window.py --run-date 2026-12-08 --horizon 7 --out ../../data/price_forecast.json
```

## Backtest
`/api/forecast/accuracy` compares the run against actuals five days earlier and reports MAPE per day.
