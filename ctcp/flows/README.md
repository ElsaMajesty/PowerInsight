# ctcp/flows

`powerinsight-flows.json` 是可直接导入的 Node-RED 流程，包含 **8 个 HTTP 接口**和一台软件模拟储能单元。
`make_flows.py` 是生成它的脚本——**要改流程请先改脚本再重跑**，不要只在界面上手改，否则下次重跑就被覆盖。

## 两个 flow tab

| Tab | 内容 |
| --- | --- |
| `PowerInsight · 设备状态机` | 初始化、`GET /api/device/status`、`GET /api/device/log`、`POST /api/device/command`，状态存在 flow context |
| `PowerInsight · 数据接口` | `GET /api/health`、`/api/map/nodes`、`/api/price/series`、`/api/supply/overview`、`/api/price/forecast`，全部走 `file in` 读快照 JSON |

接口契约见 `docs/01-Data-Contract.md`（V1.1 定稿），字段改动必须先改文档。

## 生成与部署

```bash
python3 ctcp/flows/make_flows.py            # 重新生成 powerinsight-flows.json（含画布坐标）
```

生成后导入：

1. Node-RED 右上菜单 → Import → 选择 `powerinsight-flows.json` → Import
2. **Deploy**（不点不生效）
3. 浏览器打开 `http://127.0.0.1:1880/api/health` 看是否 `success: true`

脚本里的 `decorate()` 做两件事：把 http response 节点按上游 `http in` 自动命名成"响应 /api/xxx"；
再按"一条链路一行、列位等于链路深度"算坐标。所以重跑脚本不会把画布冲成左上角一团，
**编辑器里看到的排布就是这个脚本产出的**，不需要手工拖。

`decorate()` 同时按 id 去重——早期版本在末尾又追加了一份 tab 节点，导出的 JSON 会有 4 个 tab，
这个坑已经在脚本里修掉。

## 数据从哪来

- 数据接口全部由 **`file in`** 节点读取快照文件，**不在函数节点里 `require('fs')`**。
  原因：Node-RED 4.1.15 的函数节点沙箱里没有 `require`，`functionExternalModules: true` 也压不住，
  会在 Deploy 后直接抛 `require is not defined`。这是本项目踩过的坑，不要改回去。
- 快照目录由环境变量 `PI_SNAPSHOT_DIR` 指定，默认 `/data/powerinsight`。
  本地开发用 `PI_SNAPSHOT_DIR=~/pi-ctcp/snapshot`。
- `file in` 节点必须设 `filenameType: "msg"` + `filename: "filename"`，路径拼接记得加括号保证优先级。
- 换快照**不用重启**：每次请求都重新读文件。
- 快照只需要 **4 个文件**（`map_nodes` / `price_series` / `supply_overview` / `price_forecast`）。
  启动链与 `/api/health` 都从 `price_series.json` 取日期和均价，**不读 `summary.json`**；
  `summary.json` 即使不存在也不影响任何接口（已实测）。

## 设备状态

- 状态存在 **flow context（内存）**，重新 Deploy 会回到初始值（SOC 55%、auto 模式）。
  答辩演示前 Deploy 一次即可，不需要 `localfilesystem`。
- `inject` 节点每 10 秒推进一次：按模式与阈值调整 SOC 与当前功率。
- `chargeInLowPrice` 会同时把 `powerEnabled` 置 true、`mode` 置 `charge`，并写一条日志。

## 修改流程

1. 改 `make_flows.py`（节点、连线、函数体、坐标都在里面）
2. `python3 make_flows.py` 重新生成
3. 导入 Node-RED，Deploy，按 `docs/02-接口自测记录.md` 的方法 curl 一遍
4. 提交两个文件：`make_flows.py` 与 `powerinsight-flows.json`
5. 群里通知：字段若有变化，必须先改 `docs/01-Data-Contract.md`
