"""电价预测训练骨架（负责人：M5）。

流程：读取 utils.data_loader 标准数据 → 构造特征 → LightGBM 训练 → 输出预测 parquet
当前为骨架，可直接运行（演示数据下也能跑通）。

运行：python -m model.train_price_model
"""

from __future__ import annotations

import pandas as pd

from config.settings import PROCESSED_DIR, ensure_dirs
from utils.data_loader import load_dataset

FEATURES = [
    "point", "dow", "is_weekend", "load_mw", "wind_mw", "solar_mw", "hydro_mw",
    "thermal_mw", "bid_space_act", "lag_1d_price", "rolling_7d_price",
]
TARGET = "price"


def build_features() -> pd.DataFrame:
    """合并供需与电价，构造时间特征与滞后特征。"""
    spot = load_dataset("spot_price", demo=True)
    spot = spot[(spot["price_type"] == "da") & (spot["energy_type"] == "all")]
    supply = load_dataset("supply_day", demo=True)

    df = spot.merge(supply.drop(columns=["price_type"], errors="ignore"),
                    on=["ds", "point"], how="left")
    df["dow"] = df["ds"].dt.dayofweek
    df["is_weekend"] = (df["dow"] >= 5).astype(int)
    daily = df.groupby("ds")[TARGET].mean()
    df["lag_1d_price"] = df["ds"].map(daily.shift(1))
    df["rolling_7d_price"] = df["ds"].map(daily.rolling(7).mean())
    return df.dropna(subset=[TARGET])


def train(df: pd.DataFrame) -> tuple[object, float]:
    """按时序切分训练，返回模型与验证 MAPE。"""
    from lightgbm import LGBMRegressor

    dates = sorted(df["ds"].unique())
    cut = dates[int(len(dates) * 0.8)]
    tr, va = df[df["ds"] < cut], df[df["ds"] >= cut]

    model = LGBMRegressor(n_estimators=400, learning_rate=0.05, max_depth=6, verbose=-1)
    model.fit(tr[FEATURES], tr[TARGET])

    pred = model.predict(va[FEATURES])
    mape = float(((va[TARGET] - pred).abs() / va[TARGET].replace(0, pd.NA)).mean() * 100)
    return model, mape


def export(model: object, df: pd.DataFrame) -> None:
    """输出预测结果到 data/processed/price_forecast.parquet。"""
    ensure_dirs()
    pred = model.predict(df[FEATURES])
    out = df[["ds", "point"]].copy()
    out["horizon"] = 0
    out["yhat"] = pred.round(2)
    out["yhat_lower"] = (out["yhat"] * 0.9).round(2)
    out["yhat_upper"] = (out["yhat"] * 1.1).round(2)
    out["model"] = "lgbm"
    path = PROCESSED_DIR / "price_forecast.parquet"
    out.to_parquet(path, index=False)
    print(f"已输出：{path}（{len(out)} 行）")


def main() -> None:
    df = build_features()
    model, mape = train(df)
    print(f"验证集 MAPE：{mape:.2f}%")
    export(model, df)


if __name__ == "__main__":
    main()
