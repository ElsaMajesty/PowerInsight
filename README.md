# PowerInsight

互联产品（Connected Product）课程项目 —— CPD + CTCP 联合小组作业。

> 产品创意：面向高耗能工商业与家庭用户的 **“电价看板 + 储能智控”互联应用**。App 看电价与预测，并把储能设备的充放策略真正下发给设备。

---

## 一、产品四个问题（M1 已提交内容）

**1. What is the product & who is it for？**
PowerInsight 是一个“电价感知型储能控制”互联产品，目标用户是 **工商业用电大户**（峰谷价差敏感、有储能/可调负荷）与 **关注电价的家庭用户**。

**2. What can the device do？**
设备为 **模拟储能单元（simulated hardware）**：开/关机、充/放/待机/自动四种模式、额定功率 3 kW、容量 10 kWh、SOC 0-100%、按价格阈值自动充放。全部状态存在 Node-RED 流上下文，不依赖开发板。

**3. What information is shown on the App？**
实时电价（日前/实时、96 点）、日峰谷与价差、未来多日电价预测与置信区间、供需概览（负荷/风光/竞价空间）、设备状态（电源、模式、SOC、当前功率）、指令历史。

**4. What action can the user perform from the App？**
开/关设备、切换模式（充/放/待机/自动）、设置自动充放价格阈值、一键“按预测低价时段充电”。

---

## 二、系统架构（老师现场看的就是这条链路）

```
React Native App (CPD)
        │  HTTP GET / POST  (JSON，契约固定)
        ▼
Node-RED 4.1.15 (CTCP)  ──►  流上下文保存设备状态
        │                        │
        │                        └──► Simulated Hardware（状态机）
        ▼
Python 预计算层（可选）  ──►  电价 / 预测 / 供需 JSON
```

- App 与 Node-RED 必须同一局域网，App 访问 `http://<电脑IPv4>:1880`
- 接口定义见 **[`docs/01-数据契约.md`](docs/01-数据契约.md)**，字段定稿后不得改动
- 硬件为 simulated：无需实物接线，全部状态在 Node-RED 上下文变量里

---

## 三、里程碑与当前进度

| 节点 | 日期 | 状态 | 交付 |
| --- | --- | --- | --- |
| M1 组队 + 产品创意 | 11/25 | ✅ 已交 | 名单 + 2-3 页 idea |
| M2 原型 + 数据契约 + Mock | 11/26 | ✅ 已完成 | 契约文档 + mock JSON |
| W6 Node-RED 接口调通 | 11/30 – 12/03 | 🔄 进行中 | `ctcp/flows/` 六个接口、浏览器单个调通 |
| W7 全链路联调 | 12/07 – 12/10 | ⏳ | App 真实对接 Node-RED |
| M3 最终提交 | 12/13 | ⏳ | App 源码 + PPT + Poster + flows.json |
| 现场演示 | 12/14 08:00–12:00 / 12/17 14:00–18:00 | ⏳ | 全链路现场跑通 + 全员可解释代码 |

---

## 四、仓库结构

```
PowerInsight/
├── cpd/                      # React Native App（CPD 交付物）
│   ├── App.js
│   ├── package.json
│   └── src/
│       ├── api/              # HTTP 封装，唯一网络出口
│       ├── mock/             # 契约一致的静态 mock JSON
│       ├── components/       # 图表、卡片、设备控件
│       ├── screens/          # 首页 / 电价 / 预测 / 设备
│       └── theme.js
├── ctcp/                     # Node-RED 后端（CTCP 交付物）
│   ├── README.md             # 版本、部署、上下文存储、局域网说明
│   └── flows/
│       ├── powerinsight-flows.json   # 导入即用，含 6 个接口
│       └── README.md
├── docs/                     # 契约、分工、时间线、答辩材料
├── poster/                   # 海报文案与框图规格
├── slides/                   # PPT 强制板块大纲
├── analytics/                # 数据分析与预计算（可选层）
├── assets/
└── requirements.txt          # 分析层依赖
```

---

## 五、快速开始

**CTCP：跑 Node-RED**
```bash
npx -y node-red@4.1.15           # 固定版本，不能换
# 导入 ctcp/flows/powerinsight-flows.json → Deploy
# 验证：http://127.0.0.1:1880/api/health
```

**CPD：跑 App**
```bash
cd cpd && npm install && npm start
```
把 `src/api/client.js` 里的 `BASE_URL` 改成电脑 IPv4，手机与电脑同一 Wi-Fi。

**分析层（可选）**
```bash
conda create -n power_dashboard python=3.10 -y && conda activate power_dashboard
pip install -r requirements.txt && streamlit run analytics/main.py
```

---

## 六、分工（6 人）

| 成员 | 团组 | 负责 |
| --- | --- | --- |
| M1 / M2 | CPD | App 框架、首页、电价图表、导航 |
| M3 / M4 | CPD | 设备控制页、预测页、交互与真机调试 |
| M5 | CTCP | Node-RED flows、API、上下文状态、flows 导出 |
| M6 | CTCP | 模拟硬件状态机、预计算数据源、部署与网络 |
| M7（6 人时合并） | 交付 | Poster、PPT、演示脚本、契约维护 |

详情：**[`docs/00-团队分工.md`](docs/00-团队分工.md)**

---

## 七、红线（会直接扣分）

1. Node-RED 版本不是 4.1.15
2. App 与后端 JSON 字段不一致（契约漂移）
3. 只能读状态、不能下发控制（单向通信）
4. 现场演示连不上后端（网络未准备）
5. 最终交付缺 Poster 或缺 flows.json
6. 组员答不上不属于自己模块的代码逻辑

自查清单：**[`docs/05-联调与演示Checklist.md`](docs/05-联调与演示Checklist.md)**

## License

MIT，见 [LICENSE](LICENSE)。
