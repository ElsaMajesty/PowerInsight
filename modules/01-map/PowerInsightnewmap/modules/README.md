# modules

四个业务板块，与 App 底部导航的四个数据栏目一一对应。组内按板块分工，每人认领一块，代码、数据口径、接口、页面都归自己。

| 目录 | 板块 | 对应的 App 页面 | 数据来源（共享盘） | 对外接口 |
| --- | --- | --- | --- | --- |
| `01-map/` | 机组分布与节点电价 | 地图 | `01_地图/` | `GET /api/map/nodes` |
| `02-spot-price/` | 现货电价与价差 | 电价 | `02_实时电价/` | `GET /api/price/series` |
| `03-supply-demand/` | 供需平衡与基本面 | 供需 | `03_供需/` | `GET /api/supply/overview`、`GET /api/summary` |
| `04-forecast/` | 电价预测 | 预测 | `04_预测/` | `GET /api/price/forecast` |

设备控制（`GET /api/device/status`、`POST /api/device/command`、`GET /api/device/log`）不在四个数据板块内，由 CTCP 侧负责，App 侧对应「设备」页。

## 每个板块里放什么

```
0X-xxx/
├── README.md        负责范围、数据字段、接口定义、验收标准
└── src/             聚合脚本：读共享盘 JSON → 计算 → 输出接口 JSON
```

脚本一律是「读原始数据 → 输出接口 JSON」的单向处理，不依赖数据库、不依赖网络。输出可以两种方式用：

1. 落盘成 JSON，Node-RED 用 `file in` 节点读；
2. 直接贴进 `cpd/src/mock/` 做前端开发数据。

## 约定

- 输出 JSON 必须符合 `docs/01-数据契约.md`，字段名不自己发明。
- 数值统一 JSON number，单位写进 `unit` 字段。
- 脚本可重复执行，同样的输入必须产出同样的输出（不要用随机数，除非固定 seed）。
- 大盘文件（几百 MB）不进 git，脚本进 git。
