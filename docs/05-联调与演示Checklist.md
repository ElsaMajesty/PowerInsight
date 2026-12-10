# 联调与演示 Checklist

> W7 联调前、提交前、现场演示前各跑一遍。任何一项不过，不要上。

## A. 环境与版本

- [ ] `npx node-red@4.1.15` 启动，日志里 `Node-RED version: v4.1.15`
- [ ] 已导入 `ctcp/flows/powerinsight-flows.json`，并且点过 **Deploy**
- [ ] `PI_SNAPSHOT_DIR` 指向的目录里 4 个快照文件齐全，`date` 是演示当天
- [ ] `curl http://127.0.0.1:1880/api/health` → `snapshotReady: true`
- [ ] 手机与电脑同一 Wi-Fi（或热点）
- [ ] App 的 `cpd/src/config.js`：`API_BASE_URL = 'http://电脑IPv4:1880'`，`USE_MOCK = false`

状态存内存是刻意的，**不需要**配 `contextStorage: localfilesystem`（早期文档写过，已作废）。
Deploy 一次状态即回到初始值，演示前正好用。

## B. 八个接口逐个验（curl）

- [ ] `GET /api/health` → 200，`snapshotDate` 是演示日
- [ ] `GET /api/device/status` → `device` 字段与 V1.1 一致（`powerEnabled` 是布尔、`soc` 是数字，没有 `power`/`name`/`hardwareType`）
- [ ] `POST /api/device/command {"command":"setMode","value":"charge"}` → `currentPowerKw` 变负
- [ ] 非法 mode `foo` → 400 `INVALID_PAYLOAD`
- [ ] 关机后 `setMode=charge` → 400 `DEVICE_OFFLINE`
- [ ] 漏掉 `value`（除 `chargeInLowPrice`）→ 400 `INVALID_PAYLOAD`
- [ ] `GET /api/price/series?date=...&points=96` → `series` 长度 96，`point` 1..96 连续
- [ ] `GET /api/price/series?points=30` → 400 `INVALID_PARAM`
- [ ] `GET /api/map/nodes?date=...&priceType=da` → 37 个节点
- [ ] `GET /api/supply/overview?date=...` → 六个键等长
- [ ] `GET /api/price/forecast?horizonDays=4` → 4×24 点，`lower ≤ yhat ≤ upper`
- [ ] 日期传 `2026-01-01` → 404 `NO_DATA`
- [ ] `GET /api/summary` → **404**（本就不在 8 接口里，别慌）

## C. 契约一致性（大扣分点）

- [ ] App 解析的每个字段，都能在 `docs/01-Data-Contract.md` 找到
- [ ] mock JSON 与真实返回 diff：字段名、类型、嵌套层级一致
- [ ] 没有字段只在一边存在
- [ ] 错误响应统一 `{success:false, error:{code,message}}`
- [ ] 日志字段是 `time/action/detail/mode/soc`，不是 `id/command/payload/timestamp`

## D. App 闭环

- [ ] 五个 Tab 都能进，无白屏、无红屏
- [ ] 顶部无红条（说明 `/api/health` 通、快照就绪）
- [ ] 电价页：日期选择器能选快照日，96/24 切换生效
- [ ] 供需页：六条曲线图例可多选，负荷率显示 88.7% 这种格式
- [ ] 预测页：区间带只有一张图，日期胶囊可切换
- [ ] 地图页：散点可点选，切筛选不残留上一个节点
- [ ] 设备页：关机→已关机+待机；开机；切 charge
- [ ] 设备页：改阈值两个输入框都能提交
- [ ] 点“一键低价充电” → 提示成功、日志出现新记录
- [ ] 关掉手机 Wi-Fi → 页面显示中文错误 + 错误码 + 重试按钮，不是白屏

## E. 提交材料

- [ ] App 源码（`cpd/`）：`npm install && npm run check && npm start` 全通
- [ ] `ctcp/flows/powerinsight-flows.json` 已导出（56 节点、2 tab、有坐标）并入库
- [ ] `git status` 干净，没有快照 / 数据 / `node_modules` 被误提交
- [ ] Presentation 八个强制板块齐全
- [ ] Poster 打印版 PDF 就绪
