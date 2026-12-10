# 12 · Running the app and debugging on a device / emulator

> This answers three questions: what the official way to run Android on a Mac is, what the course actually requires, and which settings in this repo correspond to it.

## 1. Course requirements (clarified first, so hearsay does not mislead)

The hard requirements found in `docs/` and the course brief are only these, and **none of them restricts the runtime**:

- the app must both read state and send commands, and **a web page may not replace the app**;
- communication uses HTTP `GET` / `POST` only, no MQTT, no WebSocket;
- Node-RED is pinned to **4.1.15**;
- the device is software-simulated with state in flow context;
- final deliverables: app source + deck + poster + flows.json.

In other words, a real phone with Expo Go, the Android emulator, the iOS simulator, or even `expo run:android` installed on a phone are **all acceptable**. Pick by venue: an emulator is safest for a projected defence (it does not depend on the venue Wi-Fi or a phone model).

## 2. The official way to run Android on a Mac

**There is exactly one official emulator: Android Emulator (AVD)**, shipped by Google with **Android Studio** as part of the Android SDK. It is not a third-party emulator (BlueStacks, MuMu, Nox are not official).

On Apple Silicon (M-series) note two things:

- pick the **ARM64** system image, not x86_64 (x86 images are extremely slow or will not boot);
- install the Apple Silicon build of Android Studio.

### Installation

1. Install Android Studio (official `.dmg`) and complete the setup wizard so the SDK is installed.
2. **SDK Manager** → SDK Platforms: tick `Android 14.0 (API 34)`; SDK Tools: tick `Android SDK Build-Tools`, `Android SDK Platform-Tools`, `Android Emulator`.
3. **Device Manager** → `Create Device` → choose `Pixel 6` → system image `API 34 (Google APIs, arm64-v8a)` → 2 GB RAM or more, 2 GB internal storage or more → Finish.
4. Start the AVD and wait for the home screen.
5. Confirm the device is online:

```bash
adb devices
# List of devices attached
# emulator-5554	device
```

`adb` lives at `~/Library/Android/sdk/platform-tools/adb`; add it to `PATH`.

## 3. Differences between the three run modes (addresses matter)

| Mode | Command | `API_BASE_URL` in the app |
| --- | --- | --- |
| real phone + Expo Go | `npm start`, scan the code | `http://<computer LAN IPv4>:1880` (same Wi-Fi) |
| Android Emulator | `npm run android` | `http://10.0.2.2:1880` (fixed host alias inside the emulator) |
| iOS simulator | `npm run ios` | `http://127.0.0.1:1880` |

`10.0.2.2` is the Android Emulator convention: **inside the emulator `127.0.0.1` is the emulator itself**, so the host is reached at `10.0.2.2`.

You can also reverse-proxy the port so the emulator can use `127.0.0.1`:

```bash
adb reverse tcp:1880 tcp:1880
```

(The same trick works for a phone connected over USB, saving you from looking up the IP.)

## 4. The Expo Go version trap (SDK 51)

The Expo Go in the App Store / Play Store **tracks the newest SDK only**; SDK 51 no longer matches and scanning the code reports an incompatible version. Two ways out:

**A. Install the historical Expo Go build for SDK 51** (fastest)

Open `https://expo.dev/go`, choose SDK 51 → download the Android APK (or the TestFlight invite on iOS), install it and scan. Uninstall the store version first; two Expo Go builds cannot coexist.

**B. Skip Expo Go and build a development build** (most robust, needs the Android SDK locally)

```bash
cd cpd
npx expo prebuild --platform android     # generates the native android/ project
npx expo run:android                     # builds and installs on a running emulator / phone
```

This path does not need Expo Go, at the cost of a few minutes for the first build and JDK 17.

## 5. Android cleartext HTTP restriction

Android 9 (API 28) and later block cleartext HTTP by default. This project relies on `http://` over the LAN, so:

- **Expo Go** and **debug builds** allow cleartext by default, nothing to do;
- for a self-built **release APK**, add `expo-build-properties` in `app.json` and enable `android.usesCleartextTraffic`, otherwise every request fails (surfacing as a `NETWORK` error).

## 6. Corresponding settings in this repo

| Location | Content |
| --- | --- |
| `cpd/package.json` | `start` / `android` (`expo start --android`) / `ios` / `web` / `check` |
| `cpd/app.json` | app name `PowerInsight`, portrait, dark background, `android.package = com.elsamajesty.powerinsight` |
| `cpd/src/config.js` | `API_BASE_URL`, `USE_MOCK`, `REQUEST_TIMEOUT` |
| `cpd/src/context/AppContext.js` | reads `/api/health` at startup and injects `snapshotDate` into every page |
| `ctcp/README.md` | how to start the backend and find the LAN IP |
| `docs/09-tech-stack.md` | versions and toolchain overview |

## 7. On-site troubleshooting order

When "cannot reach the backend" appears, check in this order instead of editing code first:

1. Is the backend running? Open `http://127.0.0.1:1880/api/health` in the computer browser.
2. Is the port right? `lsof -nP -iTCP:1880 | grep LISTEN`.
3. Is the address right? A real phone needs the computer IPv4 (`ipconfig getifaddr en0`), the emulator uses `10.0.2.2`, the iOS simulator uses `127.0.0.1`.
4. Same subnet? Phone and computer on the same Wi-Fi; disable any proxy or VPN.
5. Firewall: does macOS "System Settings → Network → Firewall" block node?
6. Is `USE_MOCK` still on in the app? While on, the backend is never called.
7. The red banner shows the error code: `NETWORK` / `TIMEOUT` mean unreachable, `NO_DATA` means a wrong date, `DEVICE_OFFLINE` means the device is powered off.
