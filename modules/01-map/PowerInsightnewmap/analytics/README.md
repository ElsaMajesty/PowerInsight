# analytics（可选分析层）

这一层**不是课程交付物**，只是我们项目的数据分析与预计算工具，答辩里作为“数据从哪来”的加分项。

代码目前放在仓库根目录：

| 文件 / 目录 | 作用 |
| --- | --- |
| `main.py` | Streamlit 探索式看板入口 |
| `config/settings.py` | 路径与配色 |
| `utils/data_loader.py` | 数据读取（演示数据回退） |
| `utils/common_chart.py` | Plotly 图表封装 |
| `utils/metrics.py` | 峰谷、价差、偏差率等指标 |
| `pages/` | 供需、气象机组、电价、阻塞、预测、用电、报告七页 |
| `model/train_price_model.py` | LightGBM 电价预测骨架 |
| `requirements.txt` | 本层依赖 |

## 跑起来

```bash
conda create -n power_dashboard python=3.10 -y
conda activate power_dashboard
pip install -r requirements.txt
streamlit run main.py
```

## 与主链路的关系

```
analytics（离线预计算） → 导出 JSON → Node-RED function 节点读取 → App 展示
```

现在 flows 里的电价/预测用的是内置生成器，保证演示不依赖外部文件。如果要接真实数据：

1. `analytics` 导出 `price_series.json` / `price_forecast.json` 到固定目录
2. 把 flows 中对应 function 节点换成 `file in` 节点，指向这两个文件
3. **字段不变**，App 无需改代码
