# ETL：桌面原始数据 → 本地 SQLite

把 `~/Desktop/分类数据/datasets_四类` 下的日频 JSON（2020-01-01 ~ 2026-12-31）一次性揉进
`~/PowerInsightData/powerinsight.db`，供 `server/app.py` 只读查询、供 App 展示。

## 为什么这样做

原始数据是 4 大类 28 子类、约 160 万个小 JSON（10 GB 量级），直接读文件一次查询要开几百个
文件；而 Python 侧的复杂运算（模型训练、预测、月报汇总）已经在离线阶段算完。所以：

- **展示侧只读库**，不重算，一次查询毫秒级；
- **运算侧仍在 `analytics/`**，模型代码、接口、训练脚本全部保留，改动数据就重跑 ETL 或补算落库。

## 表结构

`etl/schema.sql` 共 48 张表，按四大类分组：

| 分组 | 表 |
| --- | --- |
| 元数据 | `calendar`、`catalog`、`app_user` |
| 01 地图 | `unit`、`unit_status_day`、`unit_capacity_curve`、`node`、`node_price`、`node_day_stat`、`map_city_day`、`map_group_day`、`map_type_day` |
| 02 电价 | `spot`、`spot_day_summary`、`spot_spread`、`trade_month`、`trade_fused_day` |
| 03 供需 | `supply`、`supply_day_summary`、`congestion_curve`、`congestion_section`、`weather_day`、`load_day`、`load_industry` |
| 04 预测 | `forecast_multi_day`、`forecast_ten_day`、`forecast_month_day`、`similar_day` |
| 月报 | `report_month`、`coal_index` |

> 训练数据（793,299 个文件）与单户用电明细（769,913 个文件）不入库：前者是模型输入、后者已被
> `usage_summary_*` 的行业汇总覆盖。需要时用 `analytics/` 的脚本直接读原始目录。

## 用法

```bash
# 全量建库（约 30~40 秒，产出 1.0~1.1 GB）
python3 etl/build_db.py

# 只跑一段日期做验证
python3 etl/build_db.py --since 2026-12-01 --until 2026-12-03 --limit-days 3

# 指定库路径 / 重建
python3 etl/build_db.py --db /tmp/t.db --fresh

# 瘦身：只入接口真的会读的表（省约 47 万行 / 196 MB）
python3 etl/build_db.py --fresh --lean
# 给已经建好的库做同样的裁剪（DROP + VACUUM）
python3 etl/build_db.py --prune
```

参数：

| 参数 | 说明 |
| --- | --- |
| `--db` | 目标库，默认 `~/PowerInsightData/powerinsight.db`，也可用环境变量 `PI_DB` |
| `--since` / `--until` | 只处理区间内的日期 |
| `--limit-days N` | 最多处理 N 天，用于快速冒烟 |
| `--fresh` | 先删库再建，避免旧 schema 残留 |

原始数据根目录默认 `~/Desktop/分类数据/datasets_四类`，可用 `PI_DATA_ROOT` 覆盖。

## 全量库现状（2026-12 实测）

- 文件大小 **1083.5 MB**，约 **1220 万行**，2557 天（2020-01-01 ~ 2026-12-31）无缺失
- 最大表：`node_price` 9,082,464 行（37 节点 × 96 点 × 2557 天）
- 其他大表：`spot` 1,472,832、`forecast_multi` 981,888、`supply` 490,944、`weather_day` 281,270

坏文件会被跳过并记入日志，不会中断建库；结束时打印每天的成功/失败计数。