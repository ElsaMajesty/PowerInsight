# 13 · 本地数据库与合体 App

这一版把原来分开跑的四个模块合成了一个 App：**一个登录页 + 四个功能界面**（设备页从地图页右上角进入），
数据不再靠 Node-RED 拼快照，而是统一读本机 SQLite。

## 为什么换成"本地库 + 只读接口"

| | 旧做法 | 现在 |
| --- | --- | --- |
| 数据形态 | 一天一个快照目录，Node-RED `file in` 读 8 个 JSON | 2557 天全量进一张库，21 个接口按需查 |
| 切换日期 | 造快照 → 改环境变量 → 重启 | 日历里点一天，毫秒级返回 |
| 一致性 | 快照与报告口径容易走偏 | 库由 ETL 一次建好，展示与报告同源 |
| 重算 | App 端偶有计算 | **完全不重算**，只读已落库的结果 |

运算代码没有删：爬虫、构造、特征、训练、预测、月报全部还在 `data-platform/`、`modules/`、
`analytics/`。库只是"运算结果的物化视图"，改了原始数据就重跑 ETL 或补算落库。

## 架构

```
桌面原始数据 ~/Desktop/分类数据/datasets_四类（160 万 JSON / ~10 GB）
        │  python3 etl/build_db.py（一次性，约 35 秒）
        ▼
~/PowerInsightData/powerinsight.db（41 表 / 1173 万行 / 887 MB，只留接口会用到的表）
        │  python3 server/app.py（标准库 http.server，只读连接）
        ▼  http://0.0.0.0:1881  21 个 GET + 4 个认证接口 + 托管 web/
两个前端：Web（web/，浏览器直接开）/ Expo App（cpd/）
          登录页 → 地图 / 电价 / 供需 / 预测（设备从地图进入）
```

设备页仍走 Node-RED（1880）的模拟储能状态机，两个后端互不影响：
**数据服务 1881 只读，设备服务 1880 可写**。

## 三步跑起来

```bash
# 1. 建库（已建过就跳过，加 --fresh 会重建）
cd <repo> && python3 etl/build_db.py

# 2. 起数据服务（另开一个终端）
python3 server/app.py            # http://0.0.0.0:1881

# 3. 起 App
cd cpd && npm install && npm start
```

自检：

```bash
bash scripts/api_smoke.sh        # 21 接口 + 登录 + 错误日期，逐条打印状态码
npm --prefix cpd run check       # App 层语法自检
```

## 登录

四个认证接口，都在 `server/app.py` 里，零依赖：

| 接口 | 作用 | 说明 |
| --- | --- | --- |
| `POST /api/auth/login` | 登录 | 返回 `token`（有效期 7 天）与 `user{username,displayName,role}` |
| `POST /api/auth/register` | 注册 | 账号 3~20 位字母数字下划线，密码 ≥8 位，显示名 ≤20 字，默认角色 `viewer`；`PI_ALLOW_REGISTER=0` 可关 |
| `POST /api/auth/change-password` | 改密 | 校验旧密码，换新 salt，清掉该用户全部旧 token 后发新 token |
| `POST /api/auth/logout` | 退出 | 删掉本次 token |
| `GET /api/auth/me` | 当前用户 | 带 `Authorization: Bearer <token>` 校验登录态 |

- 默认账号 `张宝琦`（显示名同上、角色 admin），密码取 `PI_ADMIN_PASSWORD`，缺省是项目约定的演示口令；`PI_ADMIN_USER` 可改账号名，`admin` 作为历史别名统一映射到它
- 口令存 `pbkdf2-sha256`（20 万轮 + salt），不存明文；`app_user` 有 `role` / `status`，`status` 非 `active` 直接 403
- token 落 `app_session` 表，**服务重启后仍然有效**；Web 端存 `localStorage`，App 端只放内存
- 退出登录：Web 在右上角用户菜单；App 在「设备」页右上角

## 四个界面

| 界面 | 看什么 | 用到的接口 |
| --- | --- | --- |
| **地图** | 81 台机组开机率/装机；37 个节点按真实经纬度归一化散点；单节点 96 点电价曲线；地市/集团机组拆分 | `/api/map/overview`、`/api/map/nodes`、`/api/map/node/curve` |
| **电价** | 96/24 点现货曲线（全品类/新能源/火电 × 日前/实时）、早午晚时段均价、日前−实时价差、中长期分时段成交与融合成交走势 | `/api/price/spot`、`/api/price/spread`、`/api/price/trade` |
| **供需** | 负荷/风/光/水/非市场化火电/出清空间曲线、负荷率与新能源占比、受阻断面明细与价差、10 市气象、用电预测偏差与行业拆分 | `/api/supply/*` |
| **预测** | 多日 4 天·96 点 / 旬度 10 天·24 点 / 月度 31 天·24 点三条预测链路，逐日汇总与相似日排名 | `/api/forecast/*` |
| **设备**（地图页右上「设备」进入，不占底部 Tab） | 模拟储能 SOC/模式/功率、阈值调节、指令历史（走 1880）＋「账户与安全」改密卡 | Node-RED 8 接口 |

日期选择器接的是库里真实存在的 2557 天，默认停在"不晚于今天的最后一天"；
越界日期直接给中文提示而不是白屏。

## 配置

App 侧只有 `cpd/src/config.js` 两行要确认：

```js
export const API_BASE_URL = 'http://192.168.1.12:1880';       // 设备服务（Node-RED）
export const DATA_API_BASE_URL = 'http://192.168.1.12:1881';  // 数据服务（server/app.py）
```

真机填电脑的局域网 IPv4；Android Emulator 用 `10.0.2.2`；iOS 模拟器用 `127.0.0.1`。

## 入库范围的取舍

只有接口真的读的表才进库。`etl/build_db.py --lean` 会跳过 7 张没有 endpoint 读的表
（`unit_status_day`、`unit_capacity_curve`、`maintenance`、`must_run`、`region_profile`、
`report_month`、`report_month_summary`，合计约 47 万行），建完即 DROP + VACUUM：

```bash
python3 etl/build_db.py --fresh --lean      # 新建瘦身库（887 MB，原 1.08 GB）
python3 etl/build_db.py --prune             # 给已经建好的老库做同样的裁剪
```

表 ↔ 接口 ↔ 界面的完整对照见 `docs/14-数据使用审计.md`。

- **入**：四大类展示所需的全部日频数据（机组、节点电价、现货、中长期、供需、断面、气象、煤价、用电汇总、预测、相似日、月报）
- **不入**：`04_训练数据`（79 万文件，模型输入）、`03_汇总与档案` 下的单户用电明细（77 万文件，已被行业汇总覆盖）
- 需要这两块时直接读原始目录，或改 `etl/build_db.py` 的 `ingest_*` 增表

## 常见问题

| 现象 | 原因 / 处理 |
| --- | --- |
| App 一直"连不上后端" | 数据服务没起，或手机与电脑不在同一 Wi-Fi，或 1881 被防火墙挡 |
| 登录提示"账号或密码不正确" | 账号不存在或密码错；忘记密码直接删 `app_user` 表重启服务，会按 `PI_ADMIN_PASSWORD` 重建管理员 |
| 某天一片空白 | 该日期库里没有（`NO_DATA`）。日期选择器里灰掉的日期就是没有数据 |
| 设备页连不上 | Node-RED 没起（1880）；数据页不受影响 |