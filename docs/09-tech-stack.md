# Tech stack and local environment (zero cost)

Conclusion: **Android first, iOS as backup, everything runs locally - no servers, no paid cloud services.**

## 1. Why Android first

| Consideration | Fact |
| --- | --- |
| course requirement | only that the lecturer can run it on a simulator or a real phone; either platform counts |
| teammates' laptops | mostly Windows, so Xcode and the iOS simulator are unavailable |
| debugging cost | Expo Go runs by scanning a QR code; no Android Studio, no Apple developer account |
| cross-check | a Mac with an iPhone running Expo Go on the same network verifies iOS compatibility |

So the **submission and demo baseline is a real Android phone with Expo Go**. An iPhone works too, with identical code.

### One hard constraint

Use only libraries Expo Go can run directly (`react-native`, `expo-*`, `react-native-svg`, `@react-navigation/*`). No native modules, no packages that need a dev client. Break this and iOS and Android diverge, which cannot be fixed in two weeks.

If an installable APK is required: prefer the live Expo Go demo plus a screen recording as evidence; if an APK is truly needed, build locally with `npx expo run:android` on a Windows machine (Android Studio required) rather than a paid cloud build.

## 2. Zero-cost list

| Purpose | Choice | Cost |
| --- | --- | --- |
| backend service | local Node-RED 4.1.15 | 0 (`npx`, no cloud host) |
| data storage | local disk + team shared drive | 0 (no cloud database) |
| data compute | local Python scripts | 0 |
| app runtime | Expo Go | 0 |
| code hosting | private GitHub repository | 0 (private repos and collaborators are free) |
| charts | `react-native-svg` hand-drawn lines (`LineChart.js`) | 0 (no chart or map service) |
| docs | Markdown in the repo | 0 |

## 3. Explicitly not used (saving time)

- no MQTT, WebSocket, Firebase, Supabase, cloud functions or cloud databases
- no TypeScript, Redux, Expo Router or GraphQL; no state library, `useState` inside pages is enough
- no Amap/Baidu map SDK: the map page is a node list plus curves, not real tiles, so no key and no real-name verification
- no Docker, no CI, no paid EAS builds
- no third-party chart library (the hand-drawn `LineChart` already exists; one less dependency means one less class of environment problems)

## 4. Three setup steps

```bash
# 1. backend (Node 20 LTS)
npx node-red@4.1.15
# open http://127.0.0.1:1880 → import ctcp/flows/*.json → Deploy

# 2. app (cpd/)
cd cpd && npm install && npm run check && npx expo start
# install Expo Go on the phone and scan the QR code; see docs/12 for the Android emulator

# 3. data (optional, M1 only)
cd data-platform && python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
```

## 5. LAN integration

1. Connect the computer and phone to the same Wi-Fi (use a phone hotspot if the dorm has none).
2. Find the computer's IPv4: `ipconfig` (Windows) / `ifconfig | grep inet` (macOS).
3. Edit `cpd/src/config.js`: `API_BASE_URL = 'http://192.168.x.x:1880'`, `USE_MOCK = false`.
4. Windows: set the network profile to Private and allow 1880 through the firewall (or temporarily disable the private-network firewall for the demo).
5. Open `http://192.168.x.x:1880/api/health` in the phone browser first; once JSON shows, start the app.

Addresses for the four runtime environments (real phone / Android emulator / iOS simulator / development build) and the official Android Emulator steps are in `docs/12-app-runtime-and-device-debugging.md`.

## 6. Language strategy: JavaScript first

| Layer | Language | Notes |
| --- | --- | --- |
| app | JavaScript (JSX) | no TypeScript, to avoid type errors eating time |
| Node-RED | JavaScript (function nodes) | read snapshots, maintain device state, build JSON |
| data side | Python | offline only, produces snapshot JSON; the course does not grade the language and it is not in the app chain |

Conventions: camelCase fields, lowercase string enums (`da`/`rt`/`charge`), timestamps with `+08:00`.

## 7. 30-minute pre-demo checklist

1. Re-run the export scripts and confirm the snapshot date is today or yesterday.
2. Start Node-RED, `curl /api/health` succeeds.
3. Phone on the same Wi-Fi, health endpoint reachable in the browser.
4. App with `USE_MOCK=false`, click through all five tabs.
5. Device view: off → on → charge → change thresholds → cheap charge, watch the state refresh.
6. Fallback: phone hotspot plus another computer running Node-RED with the same flows, imported and ready.
