# 04 预测

电价预测，对应 App 的「预测」页，同时是储能自动充放策略的输入。

平台只开放未来 4 天的预测窗口，更远的日期由这里的模型外推。这也是项目里唯一真正训练模型的地方。

## 流程

```
四类数据 ──build_features.py──► features.parquet
                                      │
                                 train_price.py ──► model.lgb + metrics.json
                                      │
                                   predict.py ──► forecast_YYYY-MM-DD.json
                                      │
                              export_forecast.py ──► /api/price/forecast 结构
```

## 特征

| 类别 | 特征 |
| --- | --- |
| 时间 | 小时、15 分钟序号、星期、是否周末、月、是否节假日 |
| 价格滞后 | 前一日同点价、前一周同点价、前 1/4 点价、日内均值与波动 |
| 供需 | 负荷、风电、光伏、水电、竞价空间及其与负荷的比值 |
| 气象 | 全省平均气温、风速、辐照 |
| 价差 | 前一日日前−实时价差均值 |

目标：`y` = 该 15 分钟的日前电价（元/MWh）。

## 模型

- 主模型 LightGBM 回归（`objective=regression_l1`，对尖峰更稳），按时间切分，前 80% 训练、后 20% 验证，不打乱。
- 备选 scikit-learn `MLPRegressor`（两层 64–32），用 `--mlp` 开关对比，PPT 里出对比表。
- 区间：用验证集残差的 10% / 90% 分位数加在 `yhat` 上，不假设正态。

## 接口

`GET /api/price/forecast?horizonDays=1..4&points=24|96`（契约第 5 节）

返回 `model`、`generatedAt`、`series[]`（horizon、date、point、time、yhat、lower、upper），约束 `lower <= yhat <= upper`。

## 脚本

```bash
cd modules/04-forecast/src
python build_features.py --root "../../datasets_四类" --out features.parquet
python train_price.py    --features features.parquet --out model.lgb --report metrics.json --mlp
python predict.py        --model model.lgb --root "../../datasets_四类" --date 2026-12-01 --days 4 --out forecast.json
python export_forecast.py --in forecast.json --report metrics.json --out ../../../cpd/src/mock/price_forecast.json
```

## 验收

- 验证集 MAPE 有报告（`metrics.json`），分时段也给（早/午/晚）。午间光伏压价段误差通常最大，PPT 里要说明。
- 预测曲线不出现负值（除真实的负电价时段），尖峰不超过 1500 元/MWh。
- `lower <= yhat <= upper` 全部成立。

## 页面

`cpd/src/screens/ForecastScreen.js`：yhat 曲线 + 上下界，下方列出预测低价时段（用于一键充电）。
