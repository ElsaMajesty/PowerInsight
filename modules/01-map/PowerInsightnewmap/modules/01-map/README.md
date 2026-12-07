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

`cpd/src/screens/MapScreen.js` 显示机组汇总、陕西轮廓和节点电价。地图标记与均价列表共用当前选中的节点，点击任一处可查看该节点的 96 点曲线。开启阻塞筛选时，地图、详情和列表同时更新。

陕西省轮廓取自 [geoBoundaries 中国 ADM1](https://www.geoboundaries.org/api/current/gbOpen/CHN/ADM1/) 的简化版（Shaanxi Province，边界参考年份 2019）。该条数据的来源为 geoBoundaries、Wikimedia Commons，许可为 Public Domain。项目保留陕西省单一几何并将坐标四舍五入至五位小数。轮廓随 App 打包，绘图使用项目已有的 react-native-svg。

## 本地查看与联调

- 在 `cpd/` 下运行 `npm install`、`npm start`，用与 Expo SDK 51 兼容的运行环境打开 App。也可运行 `npm run web` 在浏览器查看。默认从 `cpd/src/mock/map_nodes.json` 读取快照。
- 37 节点演示快照来自组内资料中标为仿真构造的 2026-11-30 数据。组内使用完整快照；提交公共仓库时保留仓库原有 mock，避免公开分发组内数据。
- Node-RED 4.1.15 导入 `ctcp/flows/pi-analytics-flows.json` 后，将 `PI_DATA_DIR` 指向含 `map_nodes.json` 的本地目录，再启动或重启 Node-RED 并部署。地图页读取已部署的快照，显示响应里的日期和价格类型。
- 浏览器访问 `http://127.0.0.1:1880/api/map/nodes` 确认返回 37 个节点，随后在组内联调时配置 App 的 `BASE_URL` 并关闭 mock。
