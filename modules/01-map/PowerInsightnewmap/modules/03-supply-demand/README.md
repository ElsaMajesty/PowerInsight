# 03 供需

供给侧与需求侧基本面，对应 App 的「供需」页，同时供概览卡使用。

## 负责的数据

共享盘 `datasets_四类/03_供需/`：

- `01_供需平衡/supply_YYYY-MM-DD_日前_96.json`：`series[]` 五条曲线 —— `loadTieLine`（负荷+联络线）、`windTotal`、`solarTotal`、`hydroTotal`、`nonMarketFire`，单位 MW；竞价空间在顶层 `clearingSpace{actual, forecast}`。
- `02_断面阻塞/congestion_YYYY-MM-DD.json`：阻塞断面、阻塞电量、价差曲线。
- `03_气象/weather_YYYY-MM-DD.json`：11 要素 × 10 城市，96 点。
- `04_煤价/coal_YYYY-MM.json`：CCTD 指数、秦皇岛港库存、陕西电厂到厂价。
- `06_月度统计/supply_monthly_YYYY-MM.json`：峰谷/均负荷、新能源电量与占比、竞价空间均值。

核心闭合关系（审计脚本按它校验）：

```
竞价空间 = 负荷+联络线 − 风电 − 光伏 − 水电 − 非市场化火电
```

## 接口

`GET /api/supply/overview?date=YYYY-MM-DD&points=24|96`（完整字段见 `docs/01-数据契约.md` 第 9 节）

```json
{
  "result": "ok",
  "date": "2026-11-30",
  "unit": "MW",
  "points": 96,
  "series": { "load": [], "wind": [], "solar": [], "hydro": [], "nonMarketFire": [], "bidSpace": [] },
  "stats": { "loadPeak": 35385.3, "loadValley": 26800.1, "loadRate": 0.88, "renewShare": 40.6 },
  "monthly": { "peakLoadMW": 38647.7, "valleyLoadMW": 21748.9, "renewShare": 18.3, "avgSpaceMW": 10155.8 }
}
```

另：`GET /api/summary?date=` 为当日摘要卡（契约第 6 节）。

## 脚本

```bash
python modules/03-supply-demand/src/export_supply.py --date 2026-11-30 \
    --root "../datasets_四类/03_供需" --out supply_overview.json

python modules/03-supply-demand/src/export_summary.py --date 2026-11-30 \
    --supply-root "../datasets_四类/03_供需" --price-root "../datasets_四类/02_实时电价" --out summary.json
```

## 验收

- 六条曲线长度一致，任意一点竞价空间闭合误差 < 1 MW。
- 风电、光伏不出负值；负荷落在 15–60 GW。
- `stats.renewShare` 与当月 `renewShare` 同量级（月内不跳变超过 10 个百分点）。

## 页面

`cpd/src/screens/SupplyScreen.js`：六条曲线可切换单条展示，下方峰谷/负荷率/新能源占比三个指标块，再下面是当月统计。
