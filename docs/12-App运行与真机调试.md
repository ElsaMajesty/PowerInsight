# 12 · App 运行方式与真机 / 模拟器调试

> 本文回答三个问题：Mac 上跑安卓的官方方式是什么、课程到底要求什么、仓库里对应的是哪些配置。

## 1. 课程要求（先澄清，避免被"听说"带偏）

翻遍 `docs/` 与课程说明，硬性要求只有这几条，**没有一条限制运行环境**：

- App 必须既能读状态、也能下发指令，**不得用网页替代 App**；
- 通信只用 HTTP `GET` / `POST`，不引入 MQTT / WebSocket；
- Node-RED 固定 **4.1.15**；
- 设备是软件模拟，状态存在 flow context；
- 最终交付：App 源码 + PPT + Poster + flows.json。

也就是说：真机 + Expo Go、电脑上的 Android 模拟器、iOS 模拟器、甚至 `expo run:android` 装到手机，
**都符合要求**。选哪个只看现场条件——投影答辩时模拟器最稳（不依赖现场 Wi-Fi 和手机型号）。

## 2. Mac 上跑安卓的官方方式

**官方模拟器只有一个：Android Emulator（AVD）**，由 Google 随 **Android Studio** 分发，
属于 Android SDK 的一部分，不是第三方模拟器（BlueStacks、MuMu、夜神那一类都不是官方）。

Apple Silicon（M 系列芯片）注意两点：

- System Image 选 **ARM64** 版本，不要选 x86_64（跑起来巨慢甚至起不来）；
- 安装 Android Studio 时选 Apple Silicon 版。

### 安装步骤

1. 装 Android Studio（官网 `.dmg`），首次启动走完 Setup Wizard，让它把 SDK 装好。
2. **SDK Manager** → SDK Platforms 勾 `Android 14.0 (API 34)`；
   SDK Tools 勾 `Android SDK Build-Tools`、`Android SDK Platform-Tools`、`Android Emulator`。
3. **Device Manager** → `Create Device` → 选 `Pixel 6` → System Image 选 `API 34 (Google APIs, arm64-v8a)`
   → 内存 2 GB 起、Internal Storage 2 GB 起 → Finish。
4. 启动 AVD，等桌面出现。
5. 命令行确认设备在线：

```bash
adb devices
# List of devices attached
# emulator-5554	device
```

`adb` 在 `~/Library/Android/sdk/platform-tools/adb`，建议加进 `PATH`。

## 3. 三种跑法的区别（重点是地址）

| 跑法 | 命令 | App 里 `API_BASE_URL` 填什么 |
| --- | --- | --- |
| 真机 + Expo Go | `npm start` 扫码 | `http://<电脑局域网IPv4>:1880`（手机与电脑同一 Wi-Fi） |
| Android Emulator | `npm run android` | `http://10.0.2.2:1880`（模拟器访问宿主机的固定地址） |
| iOS 模拟器 | `npm run ios` | `http://127.0.0.1:1880` |

`10.0.2.2` 是 Android Emulator 的约定：**模拟器里的 `127.0.0.1` 是模拟器自己**，宿主机要用 `10.0.2.2`。

也可以用端口反向代理，让模拟器直接用 `127.0.0.1`：

```bash
adb reverse tcp:1880 tcp:1880
```

（真机用 USB 连电脑时也能用这一招，省得查 IP。）

## 4. Expo Go 的版本坑（SDK 51）

App Store / Play 商店里的 Expo Go **只跟随最新 SDK**，SDK 51 已经对不上，扫码会提示版本不兼容。
两条出路：

**A. 装对应 SDK 51 的历史版 Expo Go**（最快）

打开 `https://expo.dev/go`，选 SDK 51 → 下载 Android APK（或 iOS 走 TestFlight 邀请），
装到设备上再扫码。注意卸载商店版，两个 Expo Go 不能共存。

**B. 不用 Expo Go，直接构建开发版**（最稳，但要本地有 Android SDK）

```bash
cd cpd
npx expo prebuild --platform android     # 生成 android/ 原生工程
npx expo run:android                     # 编译并装到已启动的模拟器/真机
```

这条路不需要 Expo Go，代价是首次编译要几分钟、需要 JDK 17。

## 5. Android 的明文 HTTP 限制

Android 9（API 28）起默认禁止明文 HTTP。本项目就靠 `http://` 局域网通信，所以：

- **Expo Go** 与 **debug 构建**默认允许明文，直接用没问题；
- 如果自己打 **release APK**，需要在 `app.json` 里加 `expo-build-properties` 把
  `android.usesCleartextTraffic` 打开，否则所有请求都会失败（表现为 `NETWORK` 错误）。

## 6. 仓库里对应的配置

| 位置 | 内容 |
| --- | --- |
| `cpd/package.json` | `start` / `android`（`expo start --android`）/ `ios` / `web` / `check` |
| `cpd/app.json` | 应用名 `PowerInsight`、竖屏、深色底、`android.package = com.elsamajesty.powerinsight` |
| `cpd/src/config.js` | `API_BASE_URL`、`USE_MOCK`、`REQUEST_TIMEOUT` |
| `cpd/src/context/AppContext.js` | 启动读 `/api/health`，拿 `snapshotDate` 注入所有页面 |
| `ctcp/README.md` | 后端启动与局域网 IP 查法 |
| `docs/09-技术选型与本地环境.md` | 版本与工具链总表 |

## 7. 现场排错顺序

出现"连不上后端"时，按这个顺序查，别一上来就改代码：

1. 后端在跑吗：电脑浏览器打开 `http://127.0.0.1:1880/api/health`。
2. 端口对吗：`lsof -nP -iTCP:1880 | grep LISTEN`。
3. 地址对吗：真机要填电脑 IPv4（`ipconfig getifaddr en0`），模拟器填 `10.0.2.2`，iOS 模拟器填 `127.0.0.1`。
4. 同一网段吗：手机和电脑连的是不是同一个 Wi-Fi；开了代理 / VPN 的话先关掉。
5. 防火墙：macOS「系统设置 → 网络 → 防火墙」是否拦了 node。
6. App 里 `USE_MOCK` 是不是还开着（开着就永远不打后端）。
7. 界面上的红条会给出具体错误码：`NETWORK` / `TIMEOUT` 是连不上，`NO_DATA` 是日期不对，`DEVICE_OFFLINE` 是设备关机。
