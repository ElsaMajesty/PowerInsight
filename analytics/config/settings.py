from pathlib import Path

# 本文件现在位于 analytics/config/settings.py
ANALYTICS_DIR = Path(__file__).resolve().parent.parent   # analytics/
ROOT_DIR = ANALYTICS_DIR.parent                            # 仓库根

DATA_DIR = ROOT_DIR / "data"                               # 数据仍放在仓库根的 data/
PROCESSED_DIR = DATA_DIR / "processed"
OUTPUT_DIR = ANALYTICS_DIR / "output"
MODEL_DIR = ANALYTICS_DIR / "model"
ASSETS_DIR = ANALYTICS_DIR / "assets"

APP_TITLE = "PowerInsight · 陕西电力现货看板"
APP_VERSION = "0.1.0"

# 全局配色，所有图表从这里取色
COLORS = {
    "primary": "#2F6BFF",
    "wind": "#4CC9F0",
    "solar": "#FFB703",
    "hydro": "#06A77D",
    "thermal": "#8D99AE",
    "tie": "#B5179E",
    "load": "#1B1B1E",
    "up": "#D62828",
    "down": "#2A9D8F",
    "neutral": "#ADB5BD",
    "grid": "#E9ECEF",
}

PRICE_TYPE_LABEL = {"da": "日前", "rt": "实时"}
ENERGY_TYPE_LABEL = {"all": "全部", "re": "新能源", "thermal": "火电"}
ZONES = ["陕北", "关中", "陕南"]
POINT_PER_DAY = {"15min": 96, "1h": 24}

# 页面注册表：M4 维护，新增页面只改这里
PAGES = [
    {"group": "总览", "items": [("首页", "main.py")]},
    {"group": "供需与机组", "items": [
        ("供需态势", "pages/01_supply.py"),
        ("气象与机组", "pages/02_weather_unit.py"),
    ]},
    {"group": "市场与电价", "items": [
        ("现货与节点电价", "pages/03_price.py"),
        ("断面阻塞", "pages/04_block.py"),
    ]},
    {"group": "预测", "items": [
        ("电价预测与相似日", "pages/05_forecast.py"),
        ("用户用电偏差", "pages/06_load_forecast.py"),
    ]},
    {"group": "输出", "items": [("自动分析报告", "pages/07_report.py")]},
]


def ensure_dirs() -> None:
    """保证运行目录存在，避免首次启动报错。"""
    for d in (DATA_DIR, PROCESSED_DIR, OUTPUT_DIR, MODEL_DIR, ASSETS_DIR):
        d.mkdir(parents=True, exist_ok=True)
