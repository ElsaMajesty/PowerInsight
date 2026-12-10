# 数据服务：零依赖本地 HTTP 接口

`server/app.py` 是 App 唯一的数据来源。只用 Python 标准库（`http.server` + `sqlite3`），
不需要 FastAPI / Flask，也不需要装任何包。

## 启动

```bash
# 默认读 ~/PowerInsightData/powerinsight.db，监听 0.0.0.0:1881
python3 server/app.py

# 自定义
python3 server/app.py --db ~/PowerInsightData/powerinsight.db --port 1881 --host 0.0.0.0
```

环境变量：`PI_DB`（库路径）、`PI_PORT`（端口）、`PI_ADMIN_PASSWORD`（初始管理员密码）。

启动时若 `app_user` 表为空，会建默认账号：

- 账号 `admin`，显示名 `张宝琦`
- 密码取自 `PI_ADMIN_PASSWORD`，缺省用项目约定的默认密码（见 `docs/13-本地数据库与合体App.md`）
- 口令用 `pbkdf2-sha256`（20 万轮 + 随机 salt）存储，不存明文

## 接口一览（21 个 GET + 1 个 POST）

| 接口 | 参数 | 内容 |
| --- | --- | --- |
| `GET /api/health` | — | 库路径、日期区间、天数、体积 |
| `GET /api/meta/dates` | `year?` | 可用日期全集 |
| `GET /api/meta/day` | `date` | 当日总览（机组/电价/供需/阻塞/负荷） |
| `GET /api/meta/catalog` | — | 数据目录与统计口径 |
| `GET /api/map/overview` | `date` | 机组总览 + 地市/集团/类型拆分 |
| `GET /api/map/nodes` | `date` | 37 个节点的经纬度、电压、均价、阻塞标记 |
| `GET /api/map/node/curve` | `date`、`node` | 单节点 96 点电价曲线 |
| `GET /api/price/spot` | `date`、`points=24\|96` | 全品类/新能源/火电 × 日前/实时 |
| `GET /api/price/spread` | `date` | 日前 − 实时价差序列与统计 |
| `GET /api/price/trade` | `month` | 中长期分时段成交 + 每日融合成交 |
| `GET /api/supply/overview` | `date`、`dataType=日前\|实时`、`points` | 负荷/风/光/水/非市场化火电/出清空间 |
| `GET /api/supply/congestion` | `date` | 受阻断面明细 + 断面价差曲线 |
| `GET /api/supply/weather` | `date` | 10 个地市 × 11 个气象要素 |
| `GET /api/supply/load` | `date` | 用电预测偏差 + 行业拆分 |
| `GET /api/forecast/multi` | `runDate?` | 多日预测（4 天 × 96 点） |
| `GET /api/forecast/ten` | `runDate?` | 旬度预测（10 天 × 24 点） |
| `GET /api/forecast/month` | `month?` | 月度预测（31 天 × 24 点） |
| `GET /api/forecast/similar` | `runDate?` | 相似日排名 |
| `GET /api/month/supply` | — | 84 个月供需月报 |
| `GET /api/month/node` | `month` | 节点月度电价与阻塞统计 |
| `GET /api/month/coal` | `month` | 煤价指数、港口库存、电厂可用天数 |
| `POST /api/auth/login` | `{username,password}` | 返回 `token`、`expiresAt`、`user` |

统一返回格式：

```json
{ "success": true,  "...": "..." }
{ "success": false, "error": { "code": "NO_DATA", "message": "库里没有 2026-12-02 这一天" } }
```

错误码：`NO_DATA`(404)、`INVALID_PARAM`(400)、`AUTH_FAILED`(401)、`NOT_FOUND`(404)、`INTERNAL`(500)。

## 实现要点

- 只读连接 `file:...?mode=ro`，服务本身不会写坏库；只有建 `app_user` 时才短暂用可写连接
- 所有 SQL 走参数绑定，不拼接用户输入
- 单进程 `ThreadingHTTPServer`，局域网够用；App 侧有 8 秒超时与中文错误映射

## 自检

```bash
bash scripts/api_smoke.sh      # 21 个接口 + 登录 + 错误日期，逐条打印状态码
```