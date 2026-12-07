# 联调与演示 Checklist

> W7 联调前、M3 提交前、现场演示前，各跑一遍。任何一项不过不要上。

## A. 环境与版本

- [ ] `node-red --version` 输出 **4.1.15**（不是 4.x 其他版本）
- [ ] Node-RED 里导入了 `ctcp/flows/powerinsight-flows.json`，点击过 **Deploy**
- [ ] `settings.js` 已配 `contextStorage: localfilesystem`（重启不丢状态）
- [ ] 手机与电脑同一 Wi-Fi / 热点
- [ ] App 的 `BASE_URL` = `http://电脑IPv4:1880`，`USE_MOCK = false`

## B. 六个接口（浏览器 / curl 逐个验）

- [ ] `GET /api/health` → 200，`nodeRedVersion` 为 4.1.15
- [ ] `GET /api/device/status` → 有 `device`，所有字段类型与契约一致（`soc` 是 number 不是 string）
- [ ] `POST /api/device/command` `{setMode, charge}` → `currentPowerKw` 变负
- [ ] `POST` 非法 mode `foo` → 400 `INVALID_PAYLOAD`
- [ ] `POST` 关机后 `setMode=charge` → 400 `DEVICE_OFFLINE`
- [ ] `GET /api/price/series?date=...&points=96` → `series` 长度 96，`point` 1..96 连续
- [ ] `GET /api/price/series?points=30` → 400
- [ ] `GET /api/price/forecast?horizonDays=3` → `yhat` 在 `lower`~`upper` 之间
- [ ] `GET /api/summary` → 10 个数值字段齐全
- [ ] `GET /api/device/log` → `logs` 倒序，id 递增

## C. 契约一致性（大扣分点）

- [ ] App 解析的每个字段，都能在 `docs/01-数据契约.md` 找到
- [ ] mock JSON 与真实返回 diff：字段名、类型、嵌套层级一致
- [ ] 没有任何字段只在一边存在
- [ ] 错误响应也是 `{result, code, message}` 三字段

## D. App 闭环

- [ ] 首页能拿到 summary + device
- [ ] 电价页日前/实时切换正常
- [ ] 预测页显示曲线 + 区间
- [ ] 设备页点“充电” → 后端状态变 → 页面 5 s 内同步
- [ ] 关闭手机 Wi-Fi 后 App 显示错误页而不是白屏

## E. 提交材料（M3，12/13）

- [ ] App 源码（`cpd/`）能 `npm install && npm start`
- [ ] `ctcp/flows/powerinsight-flows.json` 已导出并入库
- [ ] Presentation slides：八个强制板块都有
- [ ] Poster：框图 App ↔ HTTP ↔ Node-RED ↔ Hardware
- [ ] 数据契约 PDF（从 docs/01 导出）
- [ ] 分工表（谁做 CPD / CTCP / 海报 PPT）写进 PPT

## F. 现场演示前 30 分钟

- [ ] 电脑固定 IP，关掉热点省电模式
- [ ] Node-RED 已启动，Deploy 过，`/api/health` 能在手机浏览器打开
- [ ] 防火墙放行 1880
- [ ] App 已登录/已装，不用现场 npm install
- [ ] 备一伪截图：万一网络挂了，能展示之前的联调截图
- [ ] 演示顺序演练两遍：首页 → 电价 → 预测 → 设备（切 charge / 设阈值 / 一键低价充电）
