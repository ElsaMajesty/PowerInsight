# Defence preparation (the lecturer picks people at random)

Rule: everyone must explain the whole chain, not only their own module. Below is organised by "who may be asked what".

## 1. The standard end-to-end answer (memorise)

1. the user taps "charge" on the device view
2. `apply()` in `DeviceScreen.js` calls `endpoints.sendCommand('setMode', {mode:'charge'})`
3. `post()` in `client.js` turns it into `fetch` to `http://<IPv4>:1880/api/device/command`
4. the Node-RED http in node receives it and hands it to the `apply command` function node
5. the function validates the payload, reads `flow.get('device')`, updates `mode` and `currentPowerKw`, calls `flow.set`, and appends a `logs` entry
6. the http response returns `{result, applied, device}`
7. the app receives the full `device` and refreshes the UI with `setDevice(r.device)`

## 2. High-frequency questions by role

### CPD (M1 home / network layer)
- Why does every request go through `client.js`? One exit point, one place to change during integration, shared timeout and error handling.
- How is `USE_MOCK` switched? A single constant, no page code changes.
- Why `Promise.all` for the two home requests? They run concurrently, saving one round of waiting.

### CPD (M2 prices)
- How are 96 points drawn? `LineChart` uses `Polyline` from `react-native-svg` with self-normalised coordinates.
- Why no chart library? Fewer dependencies and we can explain every pixel.
- How are peaks and valleys computed? Max/min over `series.price` locally, with the matching `time`.

### CPD (M3 device)
- Why poll every 5 s? HTTP-only protocol; polling surfaces state changes quickly.
- What happens when a command fails? `catch` reads `err.code` and shows a message; errors are never swallowed.
- Why does the button respond instantly? The backend returns the full new state, no waiting for the next poll.

### CPD (M4 forecast / styling)
- How is the confidence band drawn? Three stacked series: upper, yhat, lower.
- How are cheap windows chosen? Points with `yhat < 300`, first eight, used as the charging suggestion.

### CTCP (M5 flows / API)
- Where does device state live? In `flow` context; with `localfilesystem` it survives a restart.
- Why flow and not global? Device state belongs to this flow; isolation is cleaner.
- How were error codes designed? Per the contract: 400 for parameters and device state, 409 for SOC bounds.
- Why does GET also call `flow.set`? To refresh `gridPrice` and `updatedAt` so the response is current.

### CTCP (M6 state machine / deployment)
- How is the simulated hardware modelled? Mode to power: charge = -3 kW, discharge = +3 kW, idle = 0.
- The phone cannot connect, how do you debug? First open `/api/health` in the phone browser, then check the firewall and subnet.
- How is the Node-RED version pinned? `npx node-red@4.1.15`, never `latest`.

### Delivery (M7)
- What does the poster say? One picture for the whole App ↔ HTTP ↔ Node-RED ↔ Hardware chain.
- How are roles split? 2 CPD + 2 CTCP + 1 delivery (delivery folded into CPD for a team of six).

## 3. Risk questions and answers

| Likely question | Answer |
| --- | --- |
| Why not MQTT? | the course requires HTTP only, and polling is enough since no server push is needed |
| What if several users control it at once? | single device, single user today; state is serialised inside the flow, no concurrency control |
| Is the data real? | prices and forecasts are model output or generated; the device is simulated - say so proactively |
| Could it drive real hardware? | the state machine and transport are separate; replace the function node with a serial writer |
| How accurate is the forecast? | give MAPE and per-scenario error, without overclaiming |

## 4. Pre-demo self-check

See section F of `docs/05-integration-checklist.md`. The demo script has exactly three fixed actions; no improvisation.
