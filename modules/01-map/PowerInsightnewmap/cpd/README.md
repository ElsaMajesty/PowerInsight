# CPD · React Native App

用户唯一操作终端。五个 Tab：地图 / 电价 / 供需 / 预测 / 设备。前四个只读，设备页是唯一会发 POST 的页面。

## 目录

```
cpd/
├── App.js                  底部导航（5 个 Tab）
├── package.json
└── src/
    ├── api/
    │   ├── client.js        fetch 封装，USE_MOCK 开关在这里
    │   └── endpoints.js     9 个接口函数，与 docs/01-数据契约.md 一一对应
    ├── components/
    │   └── LineChart.js     react-native-svg 手绘折线，没有图表库
    ├── mock/                9 份样例 JSON，离线开发用
    ├── screens/
    │   ├── MapScreen.js     节点电价 + 机组开机概况
    │   ├── PriceScreen.js   96 点现货曲线 + 当日峰谷
    │   ├── SupplyScreen.js  六条供需曲线 + 峰谷/负荷率/新能源占比
    │   ├── ForecastScreen.js 未来 4 天预测 + 区间
    │   └── DeviceScreen.js  储能设备状态 + 四种指令
    └── theme.js             颜色与圆角，页面不写死色值
```

## 跑起来

```bash
cd cpd
npm install
npx expo start
```

默认 `USE_MOCK = true`，不连后端也能跑通全部页面。

联调时改 `src/api/client.js` 里的 `BASE_URL` 为电脑局域网地址（如 `http://192.168.1.20:1880`），关闭 `USE_MOCK`。手机和电脑必须在同一个 Wi-Fi 下，电脑设为专用网络，否则访问不到 1880 端口。

## 页面与数据对应

| Tab | 接口 | 数据来源 |
| --- | --- | --- |
| 地图 | `GET /api/map/nodes` | 01_地图 / 06_节点电价分布 |
| 电价 | `GET /api/price/series` | 02_实时电价 / 01_现货出清 |
| 供需 | `GET /api/supply/overview` | 03_供需 / 01_供需平衡 |
| 预测 | `GET /api/price/forecast` | 04_预测 / 01_电价预测 |
| 设备 | `GET /api/device/status`、`POST /api/device/command` | pi-core flow 内部状态 |

## 约定

1. 页面不直接 `fetch`，只调用 `src/api/endpoints.js` 里的函数。
2. 字段名以 `docs/01-数据契约.md` 为准，不许在页面里改名或加默认值掩盖缺失。
3. `mock/` 里的 JSON 是真实导出脚本跑出来的样例，改造后要同步更新，避免 mock 与后端返回结构漂移。
4. 新增页面先加 mock，再写 UI，最后切真实接口，顺序不要倒。
