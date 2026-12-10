# cpd · PowerInsight App

Expo SDK 51 / React Native 0.74 的移动端，五个 Tab：地图 / 电价 / 供需 / 预测 / 设备。
前四个是只读数据页，设备页是**全系统唯一发 POST 的页面**。

接口只走 HTTP GET/POST，契约见 `docs/01-Data-Contract.md`（V1.1）。

## 跑起来

```bash
cd cpd
npm install
npm start          # 扫码 / 按 i / 按 a
npm run check      # 语法自检，不需后端也不需要装依赖
```

- **默认 mock 模式**，`src/config.js` 里 `USE_MOCK = true`，不连后端也能演示全部交互（含开关机、切模式、改阈值）。
- 联调时改 `src/config.js`：

```js
export const API_BASE_URL = 'http://192.168.1.12:1880';  // 电脑的局域网 IPv4
export const USE_MOCK = false;
```

三种运行方式的地址差异（真机 / 安卓模拟器 / iOS 模拟器）、Expo Go 版本对应关系，见 `docs/12-App运行与真机调试.md`。

## 目录

```
cpd/
├── App.js                 导航容器：SafeAreaProvider + AppProvider + ErrorBoundary + 5 个 Tab
├── app.json               Expo 配置（名称、包名、竖屏、深色底）
├── src/
│   ├── config.js          唯一需要手改的配置：BASE_URL / USE_MOCK / 超时
│   ├── theme.js           颜色、间距、字号、六条曲线配色
│   ├── api/
│   │   ├── client.js      fetch 封装：超时、JSON 解析、success/error 归一化、错误码中文映射
│   │   ├── endpoints.js   8 个接口，与契约一一对应
│   │   └── mockServer.js  有状态的模拟设备 + 静态数据，用于离线演示
│   ├── context/
│   │   └── AppContext.js  启动时读 /api/health，把 snapshotDate 注入所有页面
│   ├── hooks/
│   │   └── useApi.js      加载/错误/下拉刷新/轮询（页面不可见自动暂停）
│   ├── components/
│   │   ├── LineChart.js   自绘折线：网格、刻度、面积、置信带、按住读数、多序列
│   │   ├── DateField.js   纯 JS 日历（只有快照日期可选，其余置灰）
│   │   ├── ScreenState.js 页面外壳 + 加载/错误/空态 + Banner
│   │   ├── Card.js        Card / Row / Kpi
│   │   ├── Segmented.js   胶囊选择器
│   │   ├── SocRing.js     SOC 环形
│   │   ├── HealthBanner.js 后端未连接 / 快照未就绪提示
│   │   └── ErrorBoundary.js 渲染兜底
│   ├── screens/           五个页面
│   ├── mock/              8 个接口的静态数据（与快照同源）
│   └── utils/format.js    日期、千分位、百分比
└── scripts/check-syntax.js  逐文件 node --check
```

## 几个必须知道的约定

**日期不是"今天"。** 快照只有一天（当前是 `2026-12-02`），所以所有数据页的默认日期取自
`/api/health` 的 `snapshotDate`，页面顶部用 `DateField` 切换。早期版本直接用 `new Date()`，
必然返回 404 `NO_DATA`，这是本次修掉的核心问题之一。

**错误结构是 `{ success: false, error: { code, message } }`**（V1.1），不是 `{result:'error'}`。
`client.js` 统一抛出 `ApiError`，`describeError()` 把 `NO_DATA` / `DEVICE_OFFLINE` / `SOC_LIMIT`
等错误码翻成中文提示 + 处理建议。

**写指令的字段是 `value`**，不是 `payload`：

```js
sendCommand('setPower', 'on');
sendCommand('setMode', 'charge');
sendCommand('setThresholds', { chargeBelowPrice: 150, dischargeAbovePrice: 480 });
sendCommand('chargeInLowPrice');        // 无需 value
```

**设备字段**：`powerEnabled`（不是 `power:'on'`）、`deviceId`（没有 `name` / `hardwareType`）、
`thresholds.chargeBelowPrice` / `dischargeAbovePrice`。日志字段是 `time` / `action` / `detail` / `mode` / `soc`。

**预测是 24 点/天**，不是 96 点；区间是 `BAND_RATIO=0.18` 的近似带，页面文案已按此更正，不要写"90% 置信区间"。

**`/api/summary` 不在 8 接口清单里**，前端不得依赖，`endpoints.js` 里没有这个函数。

## 依赖

expo 51 / react-native 0.74.5 / react-native-svg（自绘图表）/ react-navigation v6 /
react-native-safe-area-context / @expo/vector-icons（Tab 图标）。

图表是自绘的（`react-native-svg`），没有引第三方图表库：答辩时能讲清楚每个像素是怎么算的，
也避免 SDK 51 上某些图表库的兼容问题。
