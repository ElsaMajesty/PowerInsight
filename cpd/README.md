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
| `API_BASE_URL` | backend base, e.g. `http://192.168.1.20:1880`; emulator uses `http://10.0.2.2:1880` |
| `USE_MOCK` | `true` serves `src/mock/*.json` instead of the backend |
| `REQUEST_TIMEOUT` | request timeout in ms |

Keep `USE_MOCK = false` for integration and demos.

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
