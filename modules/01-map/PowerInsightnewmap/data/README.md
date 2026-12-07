# data /

数据快照目录，**不入库**。

- `processed/`：清洗后的 parquet（如 `spot_price.parquet`、`supply_day.parquet`），
  由 `utils/data_loader.py` 按同名规则读取，列名严格遵循 `docs/01-数据字典.md`。
- 大文件通过群内快照 / 网盘分发，每个人本地放到 `data/processed/`。
- 云端 Streamlit 不挂私有数据，未挂载时自动使用 `data_loader` 的演示数据。

命名规则：数据集 key 即文件名主干，`.parquet` 优先，`.csv` 兼作回退。
