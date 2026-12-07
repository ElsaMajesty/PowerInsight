# model /

电价预测与相似日检索的算法代码存放处（负责人：M5）。

## 约定

- 训练脚本：`train_price_model.py`（占位）
- 推理产物输出到 `data/processed/price_forecast.parquet`，供页面读取
- 模型权重、checkpoint **不提交仓库**（已写入 `.gitignore`）
- 运行命令统一：`python -m model.train_price_model`

## 待实现

1. 特征工程：负荷、风光出力、竞价空间、煤价、气象、阻塞标志、机组开机率、星期/节假日、滞后与滚动统计
2. 基准模型：LightGBM（按 point 分建多模型或单模型 + point 特征）
3. 进阶模型：TFT（可选）
4. 分场景评估：阻塞日 / 新能源大发日 / 煤价冲高日
5. 相似日：DTW + 特征权重（负荷 + 风光 + 阻塞状态）
6. 输出：yhat / yhat_lower / yhat_upper / model 四列，写入 parquet
