# PowerInsight CTCP

## Run Node-RED 4.1.15

Install Node.js and npm, then run from the repository root:

```console
npx node-red@4.1.15 --settings ctcp/settings.js ctcp/flows.json
```

The settings file listens on port 1880 and sets the editor language to English.

Alternatively, start `npx node-red@4.1.15 --settings ctcp/settings.js`, open <http://localhost:1880>,
choose **Menu → Import → File**, select `ctcp/flows.json`, import both tabs,
and click **Deploy**. Use a clean workspace to avoid importing duplicate
routes. The flow uses core nodes only. Open the read-only status and command
log dashboard at <http://localhost:1880/device-dashboard>.

## Independent services

| Service | Port | Responsibility |
| --- | --- | --- |
| Node-RED CTCP | 1880 | Simulated device, device commands, SOC and audit log |
| Python backend | 1881 | Sign-in and market data such as prices, load, forecasts and unit status |

Run the Python service separately using the existing project instructions.
Connect the demo phone and PC to the same Wi-Fi network. In the release APK,
open **Server connection** on the sign-in screen and enter the PC's Wi-Fi IPv4
address. **Check and save** tests both services and remembers the address.
Use the same account as the web app. Both clients read their data from the PC.
If the Wi-Fi address changes, update it in **Server connection** after signing
out. For development builds, Expo uses the Metro host or the emulator's
`10.0.2.2` address. Web uses the browser host by default.

## HTTP API

| Method and route | Result |
| --- | --- |
| GET `/api/health` | CTCP readiness, simulator identifier and mode. Check port 1880. |
| GET `/api/device` | Complete device state. `/api/device/status` is an alias. |
| POST `/api/device/command` | Validate and apply a command, then return updated state. |
| GET `/api/device/log?limit=20` | Up to 50 events retained in memory, newest first. |
| GET `/device-dashboard` | Read-only HTML status and log panel. |

Example request: `{"command":"adjustPower","value":-1.5,"actor":"demo"}`.
The signed-in app supplies a username as the audit label. The label is
client-supplied. Use the simulator on a trusted development network.

| Command | Value |
| --- | --- |
| `setPower` | `"on"` or `"off"` |
| `adjustPower` | Numeric kW in [-3, 3]. Negative charges, positive discharges. Power on first. |
| `setMode` | `"idle"`, `"auto"`, `"charge"`, or `"discharge"`. Power on first. |
| `setThresholds` | `{"chargeBelowPrice":200,"dischargeAbovePrice":500}`. Ordered thresholds within [-500, 3000]. |
| `chargeInLowPrice` | Omit value. Power on first. |

Example successful response:

```json
{"success":true,"device":{"deviceId":"PI-STORAGE-001","powerEnabled":true,"mode":"manual","soc":55,"capacityKwh":10,"ratedPowerKw":3,"currentPowerKw":-1.5,"gridPrice":320,"threshold":200,"lowPriceCharge":false,"thresholds":{"chargeBelowPrice":200,"dischargeAbovePrice":500},"powerSetpointKw":-1.5,"updatedAt":"2026-12-11T01:30:00.000Z"},"message":"Command accepted"}
```

Example HTTP 400 response:

```json
{"success":false,"error":{"code":"INVALID_PAYLOAD","message":"Power must be between -3 and 3 kW"}}
```

The five-second simulation tick uses elapsed time, battery capacity and 95%
charge/discharge efficiency. Commands change power immediately. SOC advances
over successive ticks and stays within 0–100%. Startup initializes the device
to off, idle, 0 kW and 55% SOC. Restart or deploy clears the in-memory log.

## Self-test

```sh
curl -s http://localhost:1880/api/health
curl -s http://localhost:1880/api/device
curl -s -H 'Content-Type: application/json' --data '{"command":"setPower","value":"on","actor":"demo"}' http://localhost:1880/api/device/command
curl -s -H 'Content-Type: application/json' --data '{"command":"adjustPower","value":-1.5,"actor":"demo"}' http://localhost:1880/api/device/command
curl -s http://localhost:1880/api/device
curl -i -H 'Content-Type: application/json' --data '{"command":"adjustPower","value":99,"actor":"demo"}' http://localhost:1880/api/device/command
curl -s http://localhost:1880/api/device/log
```

In PowerShell use `Invoke-RestMethod` with `-ContentType application/json`.

## Defense walkthrough

Open these three URLs in separate tabs before the demo:

1. [Node-RED editor](http://localhost:1880/) — the actual editor with the imported flow.
2. [Node-RED dashboard](http://localhost:1880/device-dashboard) — storage state, rolling SOC chart and accepted command log.
3. [PowerInsight web](http://localhost:1881/) — sign in and open **Devices**. The Android App may be used for this step.

In **Device Logic**, show the three labeled groups: GET queries, POST/state machine,
and runtime errors. Double-click the function **Validate Command / Update State / Advance SOC** to show the code
and its **On Start** initialization. Close the dialog without editing. Open the editor’s **Debug**
sidebar. It shows an accepted command event with actor, action, time and state, or a rejected
event with the HTTP status and error code. Rejections never enter the accepted-command log.
In **Dashboard / Log**, show the HTTP In → Template → HTTP Response path.
The dashboard refreshes every 2.5 seconds and plots up to three minutes of readings from the
time it was opened. Deploy or restart only when demonstrating safe initialization.

## Demo

1. Start both services and sign in to PowerInsight.
2. On **Devices**, turn on the simulator and apply **-1.5 kW**.
3. Observe the successful POST, subsequent GET refresh, gradual SOC increase,
   and the actor and command in the Node-RED dashboard.
4. Send the out-of-range example. Show the rejected event in the editor Debug sidebar. Verify HTTP 400 and that the power setpoint,
   mode and command log stay unchanged by that request.
5. Turn off the simulator at the end.
