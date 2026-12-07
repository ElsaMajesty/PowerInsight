# 02 实时电价

现货出清与价差，对应 App 的「电价」页。

## 负责的数据

共享盘 `datasets_四类/02_实时电价/`：

- `01_现货出清/spot_YYYY-MM-DD.json`：`detail96[]` 每行 `period` + 三类型（全部类型/新能源/火电）× 四字段（日前电量、日前电价、实时电量、实时电价）；`summary` 给分类型加权均价与早间/午间/晚间三段。
- `04_现货价差/spread_YYYY-MM-DD.json`：96 点日前－实时价差，`cls` 分正/零/负，`summary` 给三类占比。
- 辅助：`02_中长期交易行情`、`03_融合成交`，用于「按品种看价格」的次级页。

## 接口

`GET /api/price/series?date=YYYY-MM-DD&priceType=da|rt&points=24|96`（完整字段见 `docs/01-数据契约.md` 第 4 节）

```json
{
  "result": "ok",
  "date": "2026-11-30",
  "priceType": "da",
  "unit": "元/MWh",
  "points": 96,
  "stats": { "avg": 261.43, "max": 448.79, "maxTime": "20:30", "min": 24.03, "minTime": "12:45", "spread": 424.76 },
  "series": [{ "point": 1, "time": "00:15", "price": 276.07 }]
}
```

规则：

- `series` 长度必须等于 `points`，`point` 从 1 连续到 `points`。
- `points=24` 时按 4 点取均值（不是抽样），保证 24 点均价与 96 点均价接近。
- `stats.spread` = 当日最高 − 最低，用于储能收益估算。

## 脚本

```bash
python modules/02-spot-price/src/export_price_series.py \
    --date 2026-11-30 --root "../datasets_四类/02_实时电价" --points 96 --out price_series.json

python modules/02-spot-price/src/peak_valley.py --start 2026-11-01 --end 2026-11-30 \
    --root "../datasets_四类/02_实时电价"      # 月度峰谷统计表
```

## 验收

- 96 点均值与文件 `summary.全部类型.日前加权均价` 偏差 < 3%。
- 日前价在 0–1500 之间，异常点（<0 或 >1500）要能被识别。
- 24 点与 96 点两条曲线的日总量一致。

## 页面

`cpd/src/screens/PriceScreen.js`：曲线 + 日前/实时切换 + 峰谷卡 + 分段（早/午/晚）均价。
