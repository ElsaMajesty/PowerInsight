# analytics/ · Streamlit analysis workspace (legacy)

The original Streamlit prototype, kept for analysis and for the charts that fed the web app. It is **not** part of the delivered product; the app is `cpd/` and the web build in `web/`.

## Run

```bash
pip install -r requirements.txt
streamlit run main.py
```

## Pages

| File | Content |
| --- | --- |
| `pages/01_supply.py` | supply and demand balance, bid space |
| `pages/02_weather_unit.py` | weather by city, unit output and load rate |
| `pages/03_price.py` | spot price curves, peak/valley, spread |
| `pages/04_block.py` | congestion sections and block volumes |
| `pages/05_forecast.py` | price forecast and similar days |
| `pages/06_load_forecast.py` | load forecast |
| `pages/07_report.py` | daily report export |

Shared code lives in `utils/`, `model/` and `config/`. Data is read from `PI_DATA_ROOT` / the local SQLite database.
