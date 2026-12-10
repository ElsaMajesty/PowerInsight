# data-platform/ · crawlers, quality checks, synthetic shapes

Offline Python that produces the raw datasets and the snapshots. Nothing here runs inside the app or the Node-RED chain.

| Folder | Content |
| --- | --- |
| `crawler/` | `spot.py` (spot prices), `supply.py` (load and renewables), `unit.py` (unit inventory), `forecast.py` (model runs), `usage.py` (node usage), `common.py` (shared helpers) |
| `quality/audit.py` | completeness and range checks over the cleaned tables |
| `synth/shapes.py` | realistic daily shapes used to fill gaps and to build the demo window |

## Run

```bash
python3 -m venv .venv && . .venv/bin/activate
pip install -r requirements.txt
python3 -m crawler.spot --start 2026-11-01 --end 2026-12-02
python3 -m quality.audit
```

Output goes to `PI_DATA_ROOT` (default `~/PowerInsightData`), never into Git.

Database build: `etl/build_db.py` (see `docs/13-local-database-and-app.md`).
