# 01 · Data Contract 数据契约（V1.1 定稿）

> 状态：**已定稿**，作为 CPD（App）、CTCP（Node-RED）、Mock 数据、快照导出四方唯一真值。
> 任何字段改动必须先改本文件 → 通知全员 → 同步 mock / flows / 前端解析，禁止单方面改。

## 0. 基本约定

| 项 | 约定 |
| --- | --- |
| 基础地址 | `http://[电脑IPv4]:1880`，局域网内手机与电脑同一 WiFi |
| 协议 | 仅 HTTP `GET` / `POST`，不引入 MQTT / WebSocket |
| 请求体 | `POST` 一律 `Content-Type: application/json` |
| 响应体 | 一律 `Content-Type: application/json; charset=utf-8` |
| 编码 | UTF-8 |
| 字段命名 | camelCase |
| 单位 | 电价 `元/MWh`；功率 `MW`；SOC `%`；时间 `HH:mm`，末点写 `24:00` |
| 时间粒度 | 电价 / 供需 / 节点 96 点/天（15 分钟）；预测 24 点/天（小时） |
| 成功标志 | 顶层 `success: true` |
| 失败标志 | 顶层 `success: false` + `error: { code, message }` + 对应 HTTP 状态码 |

### 统一错误结构

```json
{
  "success": false,
  "error": { "code": "NO_DATA", "message": "没有 2026-01-01 的快照，当前快照日期为 2026-12-02" }
}
```

| HTTP | code | 含义 |
| --- | --- | --- |
| 400 | `INVALID_COMMAND` / `INVALID_PAYLOAD` / `INVALID_PARAM` | 指令、请求体或查询参数非法 |
| 404 | `NO_DATA` | 请求日期在快照中不存在 |
| 409 | `SOC_LIMIT` | SOC 已满/已空，指令无法执行 |
| 400 | `DEVICE_OFFLINE` | 设备已关机，需先 `setPower on` |
| 500 | `INTERNAL` | 后端内部异常（文件缺失、解析失败等） |

## 1. 接口总表（8 个，固定）

| Method | Path | 用途 | 调用方 | 快照文件 |
| --- | --- | --- | --- | --- |
| GET | `/api/health` | 健康检测 | App 全局 | `summary.json` |
| GET | `/api/device/status` | 读取设备状态 | 设备页（B） | flow context |
| GET | `/api/device/log` | 设备指令日志 | 设备页（B） | flow context |
| POST | `/api/device/command` | 下发控制指令（**唯一写接口**） | 设备页（B） | flow context |
| GET | `/api/map/nodes` | 电网节点与节点电价 | 地图页（C） | `map_nodes.json` |
| GET | `/api/price/series` | 现货电价时序 | 电价页（D） | `price_series.json` |
| GET | `/api/supply/overview` | 机组出力与供需平衡 | 供需页（E） | `supply_overview.json` |
| GET | `/api/price/forecast` | 电价预测 | 预测页（F） | `price_forecast.json` |

> `/api/summary` 不进入 8 接口清单，仅作为数据侧统计快照，前端不得依赖。

## 2. GET `/api/health`

响应 200：

```json
{
  "success": true,
  "time": "2026-12-03T08:47:21.317Z",
  "runtime": "Node-RED 4.1.15",
  "snapshotDate": "2026-12-02",
  "snapshotReady": true
}
```

`snapshotReady=false` 表示快照未就绪，App 应提示"后端在线但数据未就绪"。

## 3. GET `/api/device/status`

```json
{
  "success": true,
  "device": {
    "deviceId": "PI-STORAGE-001",
    "powerEnabled": true,
    "mode": "auto",
    "threshold": 200,
    "lowPriceCharge": false,
    "soc": 55,
    "capacityKwh": 10.0,
    "ratedPowerKw": 3.0,
    "currentPowerKw": -3.0,
    "gridPrice": 264.7,
    "thresholds": { "chargeBelowPrice": 200, "dischargeAbovePrice": 500 },
    "updatedAt": "2026-12-03T08:47:27.401Z"
  }
}
```

- `mode` 取值：`auto` / `charge` / `discharge` / `idle`。
- `currentPowerKw`：正值放电、负值充电、0 为待机。
- `powerEnabled` 为 `false` 时 `mode` 强制为 `idle`、功率为 0。
- 设备状态每 10 秒自动演进一次（SOC 按功率与容量计算，`auto` 模式按阈值与 `gridPrice` 自动充放）。
- 设备为**软件模拟**（课程方案 A），无实物开发板。

## 4. GET `/api/device/log?limit=20`

```json
{
  "success": true,
  "total": 4,
  "logs": [
    { "time": "2026-12-03T08:47:27.458Z", "action": "chargeInLowPrice", "detail": "", "mode": "charge", "soc": 55 }
  ]
}
```

`limit` 取值 1–50，默认 20，返回按时间倒序，最多保留最近 50 条。

## 5. POST `/api/device/command`

请求体：

```json
{ "command": "setMode", "value": "charge" }
```

- `command` 必填，取值 `setPower` / `setMode` / `setThresholds` / `chargeInLowPrice`。
- `value` 必填（`chargeInLowPrice` 可省略），格式随指令而定。
- 兼容早期写法 `payload`（等价于 `value`），新代码统一用 `value`。

| command | value | 行为 |
| --- | --- | --- |
| `setPower` | `"on"` / `"off"` | 开关机；关机后 `mode=idle`、功率 0 |
| `setMode` | `"auto"` / `"charge"` / `"discharge"` / `"idle"` | 切换运行模式；关机状态返回 `DEVICE_OFFLINE` |
| `setThresholds` | `{"chargeBelowPrice":150,"dischargeAbovePrice":480}` 或数字 | 更新充放阈值，数字表示只改充电阈值 |
| `chargeInLowPrice` | 省略 | 立即充满电（自动开机、`mode=charge`） |

成功 200：返回**完整 device 对象**（与 `/api/device/status` 的 `device` 完全一致）并附 `message`：

```json
{
  "success": true,
  "device": { "...": "同 GET /api/device/status 的 device" },
  "message": "setMode 已执行"
}
```

失败示例（400）：

```json
{ "success": false, "error": { "code": "DEVICE_OFFLINE", "message": "设备已关机，先执行 setPower on" } }
```

**这是全系统唯一的写接口，课程强制要求保留。**

## 6. GET `/api/map/nodes?date=2026-12-02&priceType=da`

```json
{
  "date": "2026-12-02",
  "area": "陕西省",
  "priceType": "da",
  "unit": "元/MWh",
  "summary": { "unitCount": 81, "capacityMw": 34910, "openRatio": 89.2 },
  "nodes": [
    {
      "name": "榆林变",
      "voltage": 750,
      "city": "榆林",
      "region": "陕北",
      "lng": 109.74,
      "lat": 38.29,
      "congested": false,
      "avgDa": 244.59,
      "avgRt": 280.81,
      "maxPrice": 565.08,
      "minPrice": 0.0,
      "curve": [300.34, 297.56, 289.06]
    }
  ],
  "success": true
}
```

- `nodes` 37 个节点，电压等级 220/330/750 kV，坐标为 `lng` / `lat`（GCJ-02 无需转换，直接用系统地图组件）。
- `curve` 为该节点当日 96 点日前电价曲线（示例仅列前 3 点）；`avgDa` / `avgRt` 为日均日前价与实时价。
- 查询参数均可省略；`date` 与快照不一致返回 404 `NO_DATA`。

## 7. GET `/api/price/series?date=2026-12-02&points=96`

```json
{
  "date": "2026-12-02",
  "priceType": "da",
  "unit": "元/MWh",
  "points": 96,
  "stats": { "avg": 264.73, "max": 436.72, "maxTime": "21:00", "min": 35.51, "minTime": "12:45", "spread": 401.21 },
  "series": [
    { "point": 1, "time": "00:15", "price": 278.92 }
  ],
  "success": true
}
```

- `points` 只允许 `96` 或 `24`；传 24 时后端对相邻 4 点取均值，`time` 取该小时末点。
- 负电价原样保留，不做截断。
- 查询参数：`date`、`points`、`priceType`（`da` 日前 / `rt` 实时，快照当前只含 `da`）。

## 8. GET `/api/supply/overview?date=2026-12-02&points=96`

```json
{
  "date": "2026-12-02",
  "unit": "MW",
  "points": 96,
  "stats": { "loadPeak": 43488.7, "loadValley": 32510.6, "loadRate": 0.887, "renewShare": 19.2 },
  "series": {
    "load": [35969.4, 35999.4],
    "wind": [2842.4, 2801.6],
    "solar": [0.0, 0.0],
    "hydro": [1020.5, 1018.2],
    "nonMarketFire": [12800.3, 12790.1],
    "bidSpace": [16404.3, 16210.7]
  },
  "monthly": { "peakLoadMW": 48142.6, "valleyLoadMW": 27070.1, "renewShare": 25.56, "avgSpaceMW": 13273.0 },
  "success": true
}
```

- 6 条序列等长且与 `points` 一致（示例仅列前 2 点）；`points=24` 时按小时取均值。
- `bidSpace` 为竞价空间（平台顶层 `clearingSpace` 换算），`monthly` 为当月月度统计，供页面显示同期参考。

## 9. GET `/api/price/forecast?horizonDays=4`

```json
{
  "model": "platform-window",
  "generatedAt": "2026-12-03T08:42:57+08:00",
  "horizonDays": 4,
  "unit": "元/MWh",
  "points": 24,
  "series": [
    { "horizon": 0, "date": "2026-12-03", "point": 1, "time": "01:00", "yhat": 308.5, "lower": 252.97, "upper": 364.03 }
  ],
  "success": true
}
```

- `horizon` 从 0 开始，0 表示预测首日；`horizonDays` 取 1–7，默认快照自带的 4。
- `points` 为预测日内的点数（24 点/天）。
- 平台只给点预测，`lower` / `upper` 由导出脚本按 `BAND_RATIO = 0.18` 近似生成，仅用于图表展示置信带，不作为精度承诺。

## 10. 快照文件与生成脚本

| 快照文件 | 生成脚本 | 数据来源 |
| --- | --- | --- |
| `map_nodes.json` | `modules/01-map/src/export.py` | `01_地图/06_节点电价分布` |
| `price_series.json` | `modules/02-spot-price/src/export.py` | `02_实时电价/01_现货出清` |
| `supply_overview.json` | `modules/03-supply-demand/src/export.py` | `03_供需/01_供需平衡` |
| `price_forecast.json` | `modules/04-forecast/src/export_forecast_window.py` | `04_预测/01_预测结果/月度` |
| `summary.json` | 数据侧汇总 | 上述快照统计 |

- 快照目录由 Node-RED 环境变量 `PI_SNAPSHOT_DIR` 指定，默认 `/data/powerinsight`。
- 快照 JSON **不入库**（`.gitignore` 已屏蔽），只提交生成脚本。
- 更新快照后无需重启，下一次请求即读新文件；`*_forecast.json` 等由 `file in` 实时读取。

## 11. 变更记录

| 版本 | 日期 | 变更 |
| --- | --- | --- |
| V1.0 | 2026-11-30 | 初版 9 接口草稿 |
| V1.1 | 2026-12-03 | 对齐课程《开发总纲》8 接口；POST 正式字段 `value`（兼容 `payload`）；device 为"四字段必填 + 扩展字段"超集；`/api/summary` 标为预留 |
