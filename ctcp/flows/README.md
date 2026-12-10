# ctcp/flows/

Exported Node-RED flows.

## `powerinsight-flows.json`

One deployable flow set containing:

1. **HTTP in** nodes for the eight endpoints, each wired to a function node that usually just shapes the payload
2. **snapshot readers** — `file in` on `PI_SNAPSHOT_DIR` for `map_nodes.json`, `price_series.json`, `supply_overview.json`, `price_forecast.json`
3. **device state** — read and written in `flow` context (`device` object), mutated only by `/api/device/command`
4. **command log** — a bounded array in flow context, newest first, 50 entries max
5. **error branches** — `INVALID_COMMAND`, `INVALID_PARAM`, `DEVICE_OFFLINE`, `SOC_LIMIT`, `NO_DATA`

## Import

Menu → Import → select the file → **Deploy**. The flow set is self-contained; no extra nodes from the palette are required.

## Export before committing

Menu → Export → All flows → Download, then overwrite this file. Commit message should say what changed in the API.
