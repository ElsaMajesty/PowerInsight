# cpd/ · React Native app (Expo)

The CPD layer: an Expo / React Native client with a sign-in screen and six bottom tabs: Map, Weather, Prices, Supply, Forecast, and Devices.

## Run it

```bash
npm install
npm start          # Expo dev server, scan with Expo Go
npm run android    # Android emulator (host reachable at 10.0.2.2)
npm run ios        # iOS simulator (127.0.0.1)
npm run check      # syntax check of every source file
```

## Data service

Run the Python service before signing in. From the repository root:

```powershell
$env:PI_DATA_ROOT = 'D:\分类数据\datasets_四类'
python etl/build_db.py --lean
python server/app.py
```

Skip the import if the database already exists. To use an existing database at a custom path, run
`python server/app.py --db 'C:\path\to\powerinsight.db'`. The service listens on port 1881.

Accounts and sessions are stored in `<database-name>-accounts.sqlite3` beside the market database.
On its first launch, the service imports existing accounts and active sessions. Rebuilding the market
database at the same path preserves this account store. Set `PI_AUTH_DB` to a fixed path when switching
between market databases that should share accounts.

From `cpd/`, run `npm run web` for the Expo browser preview. For Android Studio's emulator, set
`$env:ANDROID_HOME = 'D:\sdk'` if the SDK is there, then run `npm run android`.
Expo Web uses the browser host for the local service. The Android emulator uses `10.0.2.2` for a local
Expo server. To use a custom API host or port, set `EXPO_PUBLIC_API_BASE_URL` before starting Expo.

Weather requests a seven-day hourly forecast directly from Open-Meteo. This tab requires internet access.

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

## Android LAN demo

1. On the PC, start the Python data service with the demo database and start Node-RED using [the CTCP instructions](../ctcp/README.md).
2. Join the phone and PC to the same Wi-Fi network. Install the signed APK on the phone and open PowerInsight.
3. On the login screen, open **Server connection**, enter the PC Wi-Fi IPv4 address (without a port), and tap **Check and save**. The app uses that address for both port 1881 and port 1880. Use `ipconfig` on Windows to find the Wi-Fi IPv4 address.
4. Sign in, open **Devices**, and turn on the simulator. Apply `-1.5` kW to charge. The computer's [Node-RED dashboard](http://localhost:1880/device-dashboard) shows the updated power, rising SOC and the command with the signed-in username. The editor's **Debug** sidebar shows the command outcome. Turn the simulator off after the demo.

Market data, sign-in and device control use the PC. Weather continues to obtain its forecast from Open-Meteo.

To build another release, set `EXPO_PUBLIC_LAN_HOST` to the demo PC address, run `npx expo prebuild --platform android`, and build and sign the Android release. Keep the existing signing certificate for upgrades. The prefilled address can be changed in the APK without rebuilding.
