# PowerInsight

面向陕西省电力市场的移动端互联产品。App 展示机组分布、实时电价、供需与电价预测，并远程控制一套模拟储能单元：低价时段充电、高价时段放电。

课程：A Connected Product（CPD + CTCP 联合项目）。同一小组、同一套交付物，两门课共同评分。

## 系统结构

```
React Native App  ──HTTP/JSON──►  Node-RED 4.1.15  ──►  Simulated Storage
   (cpd/)                          (ctcp/)              3 kW / 10 kWh
        ▲                              │
        └──── GET 读状态 / POST 下发 ────┘
                                       │
                              数据由 data-platform/ 产出
                              (采集 → 构造 → 特征 → 预测 → 导出)
```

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
├── cpd/                  React Native App（Expo）
│   ├── App.js            底部导航：地图 / 电价 / 供需 / 预测 / 设备
│   └── src/
│       ├── config.js     唯一需要手改的配置（BASE_URL / USE_MOCK）
│       ├── api/          client.js（超时与错误归一化）、endpoints.js（8 接口）、mockServer.js
│       ├── components/   自绘折线图、日期选择器、卡片、三态组件
│       ├── context/      AppContext（health + snapshotDate）
│       ├── hooks/        useApi（加载/错误/刷新/轮询）
│       ├── mock/         8 个接口的静态数据
│       └── screens/      五个页面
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
├── analytics/            可选分析层（非课程交付物）：Streamlit 看板 + LightGBM 骨架
├── docs/                 契约、分工、里程碑、数据字典、答辩准备
├── poster/               海报规格
└── slides/               汇报 PPT 大纲
```

数据文件不入库（单类就有几十万个小 JSON，几百 GB）。仓库只保留采集、构造、计算、预测的代码与字段说明，数据放在组内共享盘。

## 快速开始

App：

```bash
cd cpd
npm install
npm start          # 扫码 / 按 i 进 iOS 模拟器 / 按 a 进 Android 模拟器
npm run check      # 纯语法自检，不装依赖也能跑
```

默认是 mock 模式（`src/config.js` 里 `USE_MOCK = true`），没有后端也能演示全部交互。
联调时把 `USE_MOCK` 改 `false`，`API_BASE_URL` 改成电脑的局域网 IPv4。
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
