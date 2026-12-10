# cpd/ · React Native app (Expo)

The CPD layer: an Expo / React Native client with a login screen and four business tabs (map, price, supply, forecast) plus a device control page.

## Run it

```bash
npm install
npm start          # Expo dev server, scan with Expo Go
npm run android    # Android emulator (host reachable at 10.0.2.2)
npm run ios        # iOS simulator (127.0.0.1)
npm run check      # syntax check of every source file
```

## Configuration

`src/config.js`

| Key | Meaning |
| --- | --- |
| `API_BASE_URL` | auth and data base, e.g. `http://10.179.44.13:1881`; Android emulator uses `http://10.0.2.2:1881` |
| `DATA_API_BASE_URL` | read-only data service, same host and port as above |
| `USE_MOCK` | `true` serves `src/mock/*.json` instead of the local service |
| `USE_DEVICE_MOCK` | the storage device has no Python backend, so it always runs the on-device state machine |
| `REQUEST_TIMEOUT` | request timeout in ms |

Keep `USE_MOCK = false` for real data. Start the data service first:
`python3 server/app.py` in the repository root, then `curl http://<lan-ip>:1881/api/health`.

### See it on a phone

1. Phone and computer on the same Wi-Fi.
2. `python3 server/app.py` in the repo root (port 1881).
3. `cd cpd && npx expo start --lan`.
4. Install Expo Go on the phone, scan the QR code, sign in with `张宝琦 / Frozen ELSA 122159`.
5. If the LAN IP changes, edit `API_BASE_URL` and `DATA_API_BASE_URL` and restart the dev server.

The screen is a light theme: drifting light orbs behind a glass card on the login page, then the
four data tabs, with every chart drawn by `react-native-svg` instead of a chart library.

## Structure

| Path | Content |
| --- | --- |
| `src/api/` | request layer, one module per endpoint group, error normalisation |
| `src/components/` | chart, card, table, loading overlay, error banner |
| `src/screens/` | login, map, price, supply, forecast, device |
| `src/context/` | auth and app state; reads `/api/health` at startup and exposes `snapshotDate` |
| `src/mock/` | mock payloads identical to the contract |
| `src/theme.js` | colours, spacing, type scale |

## Rules

- JavaScript only, no TypeScript
- navigation and the request layer are owned centrally; page work does not touch them
- dependencies are fixed; ask before adding a package
