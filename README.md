# PowerInsight

面向陕西省电力市场的移动端互联产品。App 展示机组分布、实时电价、供需与电价预测，并远程控制一套模拟储能单元：低价时段充电、高价时段放电。

课程：A Connected Product（CPD + CTCP 联合项目）。同一小组、同一套交付物，两门课共同评分。

## 系统结构

```
Expo App (cpd/)
   ├── 登录页 → 地图 / 电价 / 供需 / 预测 ──►  数据服务 server/app.py :1881  ──►  SQLite 本地库
   └──────────────── 设备 ─────────────────►  Node-RED 4.1.15 :1880  ──►  Simulated Storage 3 kW / 10 kWh

本地库由 etl/build_db.py 从桌面原始数据一次建成；
运算代码（采集 → 构造 → 特征 → 预测 → 导出）在 data-platform/ 与 modules/，库只是结果。
```

数据层负责"算好并落库"，服务层负责"只读查询"，App 层负责"展示"——
App 端不做任何重算，保证界面数字与报告口径完全一致。

设备为软件模拟：全部状态保存在 Node-RED 的 flow context，不接开发板。通信只用 HTTP GET/POST。

## 产品问答（M1 四问）

**1. 产品是什么、给谁用**

一个把陕西电力现货行情和储能调度放在同一块手机屏幕上的工具。目标用户是有储能或可调负荷的工商业用电户——他们关心两件事：现在电价多少、什么时候该充什么时候该放。

**2. 设备能做什么**

模拟储能单元：开关机、充/放/待机/自动四种模式、按电价阈值自动充放、SOC 与功率上报。额定 3 kW / 10 kWh，SOC 范围 0–100%。

**3. App 展示什么**

机组分布与节点电价地图、96 点现货电价曲线（日前/实时）、供需平衡（负荷、风光水、竞价空间）、未来 1–30 天电价预测及区间、储能设备的 SOC/模式/功率/指令历史。

**4. App 能做什么**

下发四类控制指令（开关、模式、阈值、一键低价充电），并轮询刷新设备状态。所有控制走 POST，返回更新后的完整设备对象。

## 目录

```
.
├── cpd/                  Expo App
│   ├── App.js            登录门 + 底部四个 Tab：地图 / 电价 / 供需 / 预测（设备从地图右上进入）
│   └── src/
│       ├── config.js     唯一需要手改的配置（设备 1880 / 数据 1881 / USE_MOCK）
│       ├── api/          dataClient.js + data.js（数据服务 21 接口）、client.js + endpoints.js（设备 8 接口）、mockServer.js
│       ├── components/   自绘折线图、日期选择器、卡片、三态组件
│       ├── context/      AuthContext（登录态）、AppContext（库健康 + 2557 天日期全集）
│       ├── hooks/        useApi（加载/错误/刷新/轮询）
│       ├── mock/         8 个接口的静态数据
│       └── screens/      登录 + 四页 + 设备页
├── ctcp/                 Node-RED 后端
│   └── flows/            make_flows.py（生成脚本）+ powerinsight-flows.json（8 接口 + 设备状态机）
├── data-platform/        数据侧公共能力
│   ├── crawler/          灵狐平台采集（现货、供需、机组、预测、用电）
│   ├── synth/            曲线形态与补数构造
│   └── quality/          数据自洽审计
├── modules/              四个业务板块，组内分工单位
│   ├── 01-map/           机组分布、节点电价地图
│   ├── 02-spot-price/    现货出清、价差、峰谷统计
│   ├── 03-supply-demand/ 供需平衡、断面阻塞、气象、煤价、用电
│   └── 04-forecast/      特征工程、模型训练、预测导出
├── etl/                  桌面数据 → 本地 SQLite（schema.sql 48 表 + build_db.py）
├── server/               数据服务：标准库 http.server，21 个只读接口 + 4 个认证接口，零依赖
├── web/                  Web 版（Release）：登录 + 四界面，零依赖，同源调用 1881
├── etl/                  schema.sql + build_db.py（--lean / --prune 只入接口用到的表）
├── analytics/            可选分析层（非课程交付物）：Streamlit 看板 + LightGBM 骨架
├── docs/                 契约、分工、里程碑、数据字典、答辩准备
├── poster/               海报规格
└── slides/               汇报 PPT 大纲
```

数据文件不入库（单类就有几十万个小 JSON，几百 GB）。仓库只保留采集、构造、计算、预测的代码与字段说明，数据放在组内共享盘。

## 快速开始

数据层（一次性，已建过可跳过）：

```bash
python3 etl/build_db.py          # 约 35 秒，产出 ~/PowerInsightData/powerinsight.db（48 表 / 1220 万行 / 1.08 GB）
python3 server/app.py            # 起数据服务 http://0.0.0.0:1881
bash scripts/api_smoke.sh        # 21 数据接口 + 认证 + 错误日期，26 项自检
bash scripts/release_web.sh      # 打包 dist/powerinsight-web-<版本>.zip
```

App：

```bash
cd cpd
npm install
npm start          # 扫码 / 按 i 进 iOS 模拟器 / 按 a 进 Android 模拟器
npm run check      # 纯语法自检，不装依赖也能跑
```

登录账号 `张宝琦`，密码见 `docs/13-本地数据库与合体App.md`（服务端存 pbkdf2 哈希，`admin` 作历史别名仍可用）；
登录页也能自己注册新账号（默认权限 viewer，`PI_ALLOW_REGISTER=0` 可关）。

数据页直接读 1881 的本地库；设备页走 1880 的 Node-RED，`USE_MOCK = true` 时可用内置 mock 演示。
联调时把 `API_BASE_URL` / `DATA_API_BASE_URL` 改成电脑的局域网 IPv4。
三种运行环境（真机 / Android Emulator / iOS 模拟器）的地址差异与 Expo Go 版本对应见
`docs/12-App运行与真机调试.md`。

后端：

```bash
npx node-red@4.1.15
# 浏览器打开 http://127.0.0.1:1880，菜单 → 导入 → 选 ctcp/flows/powerinsight-flows.json → Deploy
curl http://127.0.0.1:1880/api/health
```

只有一个 flows 文件，两个 tab（设备状态机 / 数据接口），8 个接口全在里面。
数据接口用 `file in` 读快照，快照目录由环境变量 `PI_SNAPSHOT_DIR` 指定（默认 `/data/powerinsight`）。

```bash
PI_SNAPSHOT_DIR=/path/to/snapshot npx node-red@4.1.15
```

联调：手机与电脑连同一个 Wi-Fi，把 `cpd/src/config.js` 里的 `API_BASE_URL` 改成电脑的局域网 IPv4，`USE_MOCK` 改为 `false`。

数据侧采集：

```bash
cd data-platform
pip install -r requirements.txt
cp .env.example .env        # 填平台 token
python -m crawler.spot --start 2026-11-01 --end 2026-11-30
python -m quality.audit --root /path/to/datasets_四类
```

数据侧导出（把共享盘数据变成 App 能用的接口 JSON）：

```bash
ROOT=/path/to/datasets_四类
python modules/01-map/src/export_nodes.py           --date 2026-11-30 --root $ROOT/01_地图 --out map_nodes.json
python modules/02-spot-price/src/export_price_series.py --date 2026-11-30 --root $ROOT/02_实时电价 --out price_series.json
python modules/03-supply-demand/src/export_supply.py   --date 2026-11-30 --root $ROOT/03_供需 --out supply_overview.json
python modules/03-supply-demand/src/export_summary.py  --date 2026-11-30 --supply-root $ROOT/03_供需 \
       --price-root $ROOT/02_实时电价 --out summary.json
```

> `summary.json` 只是数据侧统计快照，**不在 8 接口清单里**，App 不依赖它；导出仅用于报表与答辩引用。

预测链路（特征 → 训练 → 外推 → 导出），见 `modules/04-forecast/README.md`。

## 数据层说明

- `etl/schema.sql` 48 张表，`etl/build_db.py` 把 `~/Desktop/分类数据/datasets_四类` 全量入库；
  训练数据与单户明细不入库（详见 `etl/README.md`）
- `server/app.py` 只用标准库，只读连接 `mode=ro`，21 个接口清单见 `server/README.md`
- 设计取舍、界面与接口对应、常见问题见 `docs/13-本地数据库与合体App.md`

## 数据说明

- 来源：灵狐售电系统（business.spiritfox.cn）陕西省市场，接口按平台前端请求还原，采集脚本在 `data-platform/crawler/`。
- 覆盖：2020-01-01 ~ 2026-12-31，日粒度 + 24/96 点。
- 平台只提供未来 4 天的预测窗口，长周期数据由 `synth/` 按平台口径补齐，电价预测由 `modules/04-forecast/` 的模型生成。
- 全部数据只用于课程联调与界面验证，不作为交易依据，也不对外分发。
- 每个 JSON 顶层 `{code, msg, data, meta}`，`meta` 标注省份、板块、模块、单位、粒度、日期、数据性质。

字段与目录的完整说明见 `docs/03-数据字典.md`。

## 协作约定

- 分支：`main` 只放可运行版本；每个人在 `feat/<板块>` 上开发，PR 合并。
- 接口字段以 `docs/01-数据契约.md` 为准。改字段必须同时改契约、mock、flows 三处，并在群里说一声。
- 提交信息用 `feat(cpd): ...` / `fix(ctcp): ...` / `docs: ...`。
- 不提交：数据文件、`.env`、`node_modules/`、日志。

## 红线

1. 通信只用 HTTP GET/POST，不引入 MQTT。
2. Node-RED 固定 4.1.15，不用其他版本。
3. App 必须既能读状态、也能下发指令，且不得用网页替代 App。
4. 两侧 JSON 字段必须一致，改一处就要改三处。
5. 最终交付：App 源码 + PPT + Poster + flows.json，缺一不可。
6. 每个人都要能讲清全链路，不只自己那一段。
