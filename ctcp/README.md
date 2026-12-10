# CTCP：Node-RED 后端

## 硬性要求（老师直接查）

| 项 | 要求 |
| --- | --- |
| 版本 | **Node-RED 4.1.15**，固定，不能换 |
| 协议 | 只用 HTTP GET / POST，禁止 MQTT / WebSocket |
| 状态保存 | 设备状态存在流上下文（flow context），GET 读取、POST 修改 |
| 网络 | 电脑与手机同一 Wi‑Fi / 热点，手机访问 `http://<电脑IPv4>:1880` |
| 硬件 | simulated（纯软件），状态机在 Node-RED 里 |
| 交付 | Deploy 后导出 `flows/powerinsight-flows.json` |

## 启动

```bash
# 方案 A：直接跑（快照目录默认 /data/powerinsight）
npx -y node-red@4.1.15

# 方案 B：指定快照目录（本地开发推荐）
PI_SNAPSHOT_DIR=$HOME/pi-ctcp/snapshot npx -y node-red@4.1.15
```

启动后打开 `http://127.0.0.1:1880`。

## 导入与部署

1. 右上角菜单 → Import → 选择 `flows/powerinsight-flows.json` → Import
2. 点 **Deploy**（必须，否则接口不生效）
3. 左侧会出现两个 flow tab：

| Tab | 内容 |
| --- | --- |
| `设备状态机` | init / status / log / command，状态存 flow context |
| `数据接口` | health / map/nodes / price/series / supply/overview / price/forecast，`file in` 读快照 |

## 8 个接口

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/health` | 健康检测，返回 `snapshotDate` / `snapshotReady` |
| GET | `/api/device/status` | 设备状态 |
| GET | `/api/device/log?limit=20` | 指令日志，倒序，最多 50 条 |
| POST | `/api/device/command` | **唯一写接口**，体 `{command, value}` |
| GET | `/api/map/nodes?date=&priceType=` | 37 个节点与节点电价 |
| GET | `/api/price/series?date=&points=96` | 电价时序，`points` 只允许 24 / 96 |
| GET | `/api/supply/overview?date=&points=96` | 六条曲线 + 峰谷 + 月度 |
| GET | `/api/price/forecast?horizonDays=4` | 预测，24 点/天，`horizonDays` 1–7 |

契约与错误码见 `docs/01-Data-Contract.md`（V1.1）。`/api/summary` 不在清单里。

## 状态存哪里（重要）

默认流上下文在**内存**里，重新 Deploy 会回到初始状态（SOC 55%、auto、开机）。这是刻意的：

- 答辩演示前 Deploy 一次，状态干净；
- 不需要配 `contextStorage: localfilesystem`（早期文档写过这条，已作废）。

如果确实需要重启后保留状态，再在 `settings.js` 里加：

```js
contextStorage: {
    default: { module: "localfilesystem" }
}
```

## 快照从哪来

`PI_SNAPSHOT_DIR` 下需要 4 个文件：

```
map_nodes.json  price_series.json  supply_overview.json  price_forecast.json
```

由 `modules/01~04` 的 `export*.py` 产出，**不入库**。换快照不用重启 Node-RED，下一次请求即读新文件。
目录里没有文件时，接口返回 `500 INTERNAL`；`date` 与快照日期不一致返回 `404 NO_DATA`。

## 局域网访问

```bash
ipconfig getifaddr en0        # macOS Wi-Fi 的 IPv4
hostname -I                   # Linux
ipconfig                      # Windows：看 IPv4 地址
```

手机与电脑连同一个 Wi‑Fi，App 里把 `cpd/src/config.js` 的 `API_BASE_URL` 改成这个 IP。

## 自测

```bash
curl http://127.0.0.1:1880/api/health
curl "http://127.0.0.1:1880/api/price/series?date=2026-12-02&points=96"
curl -X POST -H 'Content-Type: application/json' \
     -d '{"command":"setMode","value":"charge"}' \
     http://127.0.0.1:1880/api/device/command
```

逐条记录见 `docs/02-接口自测记录.md`。
