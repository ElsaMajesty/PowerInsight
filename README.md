# PowerInsight

陕西电力现货市场分析、电价预测与可视化看板。

> Shaanxi electricity spot market dashboard & price forecasting app.

## 这个仓库是什么

基于陕西电力市场公开数据（供需态势 96 点、机组状态、断面阻塞、气象、煤价、交易行情、现货电价、节点电价、用户用电预测）构建的一个 **Streamlit 可视化看板 + 电价预测应用**，6 人小组并行开发。

当前阶段：**项目骨架与协作布局**。所有页面已经有可运行的占位实现，用演示数据就能跑通，正式数据接入后逐个替换即可。

## 技术栈

| 层 | 选型 |
| --- | --- |
| 数据 | Python 3.10 · pandas · polars · pyarrow |
| 模型 | LightGBM · scikit-learn · dtaidistance (DTW 相似日) |
| 应用 | Streamlit |
| 图表 | Plotly（**全项目唯一绘图库**） |
| 部署 | Streamlit Community Cloud（绑定 main 分支自动部署） |

## 快速开始

```bash
# 1. 拉代码
git clone https://github.com/ElsaMajesty/PowerInsight.git
cd PowerInsight

# 2. 统一环境
conda create -n power_dashboard python=3.10 -y
conda activate power_dashboard
pip install -r requirements.txt

# 3. 启动
streamlit run main.py
```

浏览器打开 http://localhost:8501 。

## 目录结构

```
PowerInsight/
├── main.py                 # 应用入口：首页总览 + 全局导航
├── config/
│   └── settings.py         # 全局配置：路径、配色、页面注册表
├── utils/
│   ├── data_loader.py      # 唯一数据读取入口（所有页面只调用这里）
│   ├── common_chart.py     # 通用图表封装（曲线 / 柱状 / 热力 / K 线）
│   └── metrics.py          # 业务指标计算（峰谷、价差、偏差率）
├── pages/                  # 每个成员只改自己这一个文件
│   ├── 01_supply.py        # 供需态势
│   ├── 02_weather_unit.py  # 气象看板 + 机组状态
│   ├── 03_price.py         # 现货电价 + 节点电价 + 价差
│   ├── 04_block.py         # 断面阻塞分析
│   ├── 05_forecast.py      # 电价预测 + 相似日
│   ├── 06_load_forecast.py # 用户用电预测与偏差
│   └── 07_report.py        # 自动分析报告
├── model/                  # 算法脚本与训练产物（不提交权重）
├── data/                   # 数据快照（不提交原始数据）
├── assets/                 # 静态资源、地图 JSON
├── docs/                   # 分工 / 数据字典 / 接口契约 / 开发规范
└── requirements.txt
```

## 文档

- [`docs/00-团队分工.md`](docs/00-团队分工.md) — 6 人职责与交付物
- [`docs/01-数据字典.md`](docs/01-数据字典.md) — 各数据集字段与粒度
- [`docs/02-接口契约.md`](docs/02-接口契约.md) — 数据读取函数与 DataFrame 字段约定
- [`docs/03-开发规范.md`](docs/03-开发规范.md) — 分支、提交、代码风格、并行开发规则

## 协作一句话

只动自己 `pages/` 下的文件，数据只经 `utils/data_loader.py`，图表只用 `common_chart.py`，依赖改动必须同步 `requirements.txt`。

## License

MIT，见 [LICENSE](LICENSE)。
