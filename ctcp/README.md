# ctcp/ · Node-RED backend

The CTCP layer: a Node-RED 4.1.15 flow set that exposes the eight HTTP endpoints of the data contract, keeps the simulated device state in flow context, and reads the exported snapshots.

## Run it

```bash
npx node-red@4.1.15 --settings settings.js
```

Editor: `http://127.0.0.1:1880` (default credentials in `settings.js`).
API base: `http://<computer-LAN-IPv4>:1880`.

## Files

| File | Content |
| --- | --- |
| `flows/powerinsight-flows.json` | all flows: endpoints, state, snapshot readers, error branches |

Import via **Menu → Import → Clipboard/File → Deploy**. Importing restores the whole backend; no manual wiring needed.

## Endpoints

`GET /api/health`, `GET /api/device/status`, `GET /api/device/log`, `POST /api/device/command`, `GET /api/map/nodes`, `GET /api/price/series`, `GET /api/supply/overview`, `GET /api/price/forecast`.

Field-level contract: `docs/01-Data-Contract.md`. Quick reference: `docs/08-data-and-api-cheatsheet.md`.

## Rules

- HTTP GET/POST only — no MQTT, no WebSocket
- device state lives in `flow` context, so it survives a page reload but not a re-deploy
- snapshots are read with `file in` from `PI_SNAPSHOT_DIR`; a date mismatch returns `404 NO_DATA`
- every error response carries `{ success: false, error: { code, message } }` with the matching status

## LAN access

Find the IPv4 with `ipconfig getifaddr en0`. The Android emulator reaches the host at `10.0.2.2`, the iOS simulator at `127.0.0.1`.
