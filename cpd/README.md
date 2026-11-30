# CPD：React Native App

## 硬性要求（直接对应评分点）

| 项 | 要求 | 位置 |
| --- | --- | --- |
| 能读取后端数据实时展示状态 | GET 接口 + 5 s 轮询 | `src/screens/DeviceScreen.js` `HomeScreen.js` |
| 能发送 POST 下发控制指令 | `sendCommand()` | `src/api/endpoints.js` |
| 字段与契约一致，不得改动 | 全部解析集中在 `src/api/endpoints.js` | `docs/01-数据契约.md` |
| 能在模拟器 / 真机运行 | Expo | `package.json` |

## 启动

```bash
cd cpd
npm install
npm start          # 扫码用 Expo Go 打开，或按 i / a 进模拟器
```

## 四个页面

| 页面 | 文件 | 负责人 | 展示内容 |
| --- | --- | --- | --- |
| 首页 | `src/screens/HomeScreen.js` | M1 | 供需概览、日前均价、设备状态卡 |
| 电价 | `src/screens/PriceScreen.js` | M2 | 96 点曲线、日前/实时切换、峰谷统计 |
| 预测 | `src/screens/ForecastScreen.js` | M4 | 预测曲线 + 区间、低价时段推荐 |
| 设备 | `src/screens/DeviceScreen.js` | M3 | 开关、模式、阈值、一键低价充电、指令历史 |

## Mock 与真实联调的切换（只改一个地方）

`src/api/client.js`：

```js
// W6：先用 mock 开发
export const USE_MOCK = true;

// W7 联调：改成电脑 IPv4，并关闭 mock
export const BASE_URL = 'http://192.168.1.12:1880';
export const USE_MOCK = false;
```

**字段不动、页面不动**，只切这一处 —— 这就是契约优先的意义。

## Mock 说明

- `src/mock/*.json` 是 M2 交付物，结构逐字段对齐 `docs/01-数据契约.md`
- `price_forecast.json` 目前只含 1 天 96 点（演示足够）；真实后端返回 `horizonDays` 天，页面不依赖天数
- mock 只验证页面与交互，不产生真实状态变更

## 答辩会问到的点（提前背）

1. App 怎么判断后端在不在？→ 首页 `fetchSummary` 失败就渲染错误页
2. 为什么用轮询而不是长连接？→ 课程要求仅 HTTP GET/POST
3. 点击“充电”后 UI 为什么立即变？→ `sendCommand` 返回完整 `device` 对象，直接 `setDevice(r.device)`
4. mock 与真实数据怎么共存？→ `USE_MOCK` 一处开关，页面逻辑完全相同
