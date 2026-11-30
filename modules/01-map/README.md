# 01 地图

机组空间分布与 37 个节点电价。对应 App 的「地图」页。

## 负责的数据

共享盘 `datasets_四类/01_地图/`：

- `01_机组分布地图/overview_YYYY-MM-DD.json`：统调机组台数、装机、开机率，按地市/集团/类型三套汇总，`mapDistribution[]` 提供地市维度的开机/停机台数。
- `06_节点电价分布/distribution_YYYY-MM-DD.json`：37 个节点，字段 `name`、`voltage`、`city`、`region`、`longitude`、`latitude`、`congested`、`price.日前[96]`、`price.实时[96]`。
- 辅助：`03_检修计划`、`04_必开必停`、`05_分区概况`、`07_节点月报`，用于弹出层和月报。

## 接口

`GET /api/map/nodes?date=YYYY-MM-DD&type=da|rt`（完整字段见 `docs/01-数据契约.md` 第 8 节）

```json
{
  "result": "ok",
  "date": "2026-11-30",
  "priceType": "da",
  "unit": "元/MWh",
  "summary": { "unitCount": 81, "capacityMw": 34910, "openRatio": 75.7 },
  "nodes": [
    { "name": "榆林变", "voltage": 750, "city": "榆林", "region": "陕北",
      "lng": 109.74, "lat": 38.29, "congested": false,
      "avgDa": 255.21, "avgRt": 310.07, "maxPrice": 551.86, "minPrice": 0.0,
      "curve": ["...96 个点"] }
  ]
}
```

`avgDa` / `avgRt` 是当日 96 点算术均值，`curve` 默认返回日前价。

## 脚本

```bash
python modules/01-map/src/export_nodes.py \
    --date 2026-11-30 --root "../datasets_四类/01_地图" \
    --out ../cpd/src/mock/map_nodes.json
```

## 验收

- 37 个节点全在内，经纬度不为空且落在陕西范围内（经度 105.5–111.5，纬度 31.7–39.6）。
- 每个节点 `curve` 长度 96，`avgDa` 与 `curve` 的均值偏差小于 0.5。
- 3 个电压等级（750 / 330 / 220 kV）数量与月报一致。

## 页面

`cpd/src/screens/MapScreen.js`：顶部汇总卡（机组台数、装机、开机率），中部节点列表按均价排序，点开看 96 点曲线，可筛选阻塞节点。
