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
# 固定版本，不要用 latest
npx -y node-red@4.1.15
```

启动后打开 `http://127.0.0.1:1880`。

## 导入与部署

1. 右上角菜单 → Import → 选择 `flows/powerinsight-flows.json` → Import
2. 点 **Deploy**（必须，否则接口不生效）
3. 左侧会出现 `PowerInsight API` 一个 flow tab，里面分三排：
   - 设备区：init、status、command、log
   - 数据区：price/series、price/forecast、summary

## 状态持久化（重要）

默认流上下文存在内存，重新 Deploy 会清空。要持久保存设备状态，编辑 Node-RED 的 `settings.js`：

```js
contextStorage: {
    default: { module: "localfilesystem" }
}
```

重启后设备状态与指令历史仍在（答辩现场切换页面时不会丢状态）。

## 局域网访问

```bash
# macOS / Linux 查本机 IPv4
ipconfig getifaddr en0        # macOS Wi-Fi
hostname -I                   # Linux
ipconfig                      # Windows：看 IPv4 地址
```

手机与电脑连同一个 Wi‑Fi，App 里把 `BASE_URL` 改成这个 IP。

## 六个接口自测（浏览器直接打开就行）

| 接口 | 方法 | 地址 |
| --- | --- | --- |
| 健康检查 | GET | `/api/health` |
| 设备状态 | GET | `/api/device/status` |
| 下发指令 | POST | `/api/device/command` |
| 电价曲线 | GET | `/api/price/series?date=2026-12-03&points=96` |
| 电价预测 | GET | `/api/price/forecast?horizonDays=3` |
| 供需概览 | GET | `/api/summary` |
| 指令历史 | GET | `/api/device/log?limit=20` |

POST 用 curl 测：

```bash
curl -X POST http://127.0.0.1:1880/api/device/command \
  -H 'Content-Type: application/json' \
  -d '{"command":"setMode","payload":{"mode":"charge"}}'
```

预期返回 `result: ok`，且 `device.currentPowerKw` 变为负值。

## 模拟硬件状态机（M6 维护）

```
power=off                 → currentPowerKw=0, mode=idle
power=on & mode=charge    → currentPowerKw=-ratedPowerKw, soc 上升
power=on & mode=discharge → currentPowerKw=+ratedPowerKw, soc 下降
power=on & mode=idle/auto → currentPowerKw=0（auto 时参照 thresholds 判断）
```

SOC 不做定时演进（答辩足够），如需演进：加一个 `inject`（每 10 s）+ `function` 更新 SOC 与 `currentPowerKw`，写入 flow context。

## 常见坑

- **Deploy 后接口 404**：检查 flow 是否为 enabled、URL 是否带 `/api/` 前缀
- **POST 返回 html 而不是 json**：检查是否在 http response 节点前设了 `msg.headers`
- **手机连不上**：防火墙拦截 1880，或不在同一网段；先用手机浏览器访问 `/api/health` 验证
- **试一次就重置**：未配置 contextStorage（见上文）
- **版本错误**：不要用 `node-red` 默认版本或 4.0.x，统一 4.1.15
