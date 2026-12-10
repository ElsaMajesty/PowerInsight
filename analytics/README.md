# analytics（可选分析层）

这一层**不是课程交付物**，是本项目的数据分析与预计算工具：探索式看板 + 预测模型骨架。
答辩里作为"数据从哪来、模型怎么训"的补充材料。

代码全部在本目录下：

| 文件 / 目录 | 作用 |
| --- | --- |
| `main.py` | Streamlit 看板入口（总览 + 全局时间筛选） |
| `config/settings.py` | 路径常量（`ROOT_DIR` 指仓库根）、配色、页面注册表 |
| `utils/data_loader.py` | 数据读取，带演示数据回退 |
| `utils/common_chart.py` | Plotly 图表封装 |
| `utils/metrics.py` | 峰谷、价差、偏差率等指标 |
| `pages/` | 供需、气象机组、电价、阻塞、预测、用电、报告七页 |
| `model/train_price_model.py` | LightGBM 电价预测骨架 |
| `requirements.txt` | 本层依赖（与 `data-platform/requirements.txt` 分开） |

## 跑起来

```bash
conda create -n power_dashboard python=3.10 -y
conda activate power_dashboard
pip install -r analytics/requirements.txt
streamlit run analytics/main.py
```

注意两点：

- 必须在**仓库根**执行 `streamlit run analytics/main.py`，这样 `from utils...` / `from config...` 才能解析（脚本目录会自动进入 `sys.path`）。
- 数据默认从 `data/` 读（`config/settings.py` 的 `DATA_DIR`），输出写到 `analytics/output/`，模型产物写到 `analytics/model/`。数据目录不随仓库分发。

## 与主链路的关系

```
analytics（离线分析 / 训练骨架）
        ↓ 不参与运行时
modules/01~04 export*.py  →  快照 JSON  →  Node-RED file in  →  App
```

运行时**不依赖**这一层：Node-RED 的数据接口读的是 `PI_SNAPSHOT_DIR` 里的快照文件，
由 `modules/` 的导出脚本产出。`analytics` 只用于离线验证与答辩展示。

早期文档写过"flows 里的电价/预测用内置生成器，保证演示不依赖外部文件"——那条已过时：
现在 flows 一律读快照文件，脚本不再内置生成数据。
