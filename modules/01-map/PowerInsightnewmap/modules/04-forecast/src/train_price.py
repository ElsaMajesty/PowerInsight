# -*- coding: utf-8 -*-
"""训练日前电价预测模型：LightGBM 主模型 + MLP 对照。

按时间切分（前 80% 训练 / 后 20% 验证），不打乱，避免未来信息泄漏。
输出 model.lgb、metrics.json，以及验证集残差分位数（供预测区间使用）。

用法：
    python train_price.py --features features.parquet --out model.lgb --report metrics.json
"""
import argparse
import json

import lightgbm as lgb
import numpy as np
import pandas as pd
from sklearn.neural_network import MLPRegressor
from sklearn.preprocessing import StandardScaler

FEATURES = [
    "hour", "quarter", "weekday", "is_weekend", "month", "is_holiday",
    "lag_1d", "lag_7d", "lag_1", "lag_4", "day_mean", "day_std",
    "load_mw", "wind_mw", "solar_mw", "hydro_mw", "space_mw", "space_ratio",
    "temp_avg", "wind_speed", "irradiance", "spread_prev",
]
TARGET = "y"


def mape(y_true, y_pred, floor=10.0):
    """剔除小值，避免接近 0 的电价把 MAPE 拉爆。"""
    mask = np.abs(y_true) >= floor
    if mask.sum() == 0:
        return float("nan")
    return float(np.mean(np.abs(y_true[mask] - y_pred[mask]) / np.abs(y_true[mask])) * 100)


def segment(y_true, y_pred, hours, lo, hi):
    mask = (hours >= lo) & (hours < hi)
    if mask.sum() == 0:
        return None
    return round(mape(y_true[mask], y_pred[mask]), 2)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--features", required=True)
    ap.add_argument("--out", default="model.lgb")
    ap.add_argument("--report", default="metrics.json")
    ap.add_argument("--mlp", action="store_true", help="同时训练 MLP 做对照，耗时较长")
    args = ap.parse_args()

    df = pd.read_parquet(args.features).sort_values(["date", "point"]).reset_index(drop=True)
    cut = int(len(df) * 0.8)
    train, valid = df.iloc[:cut], df.iloc[cut:]

    X_tr, y_tr = train[FEATURES], train[TARGET].values
    X_va, y_va = valid[FEATURES], valid[TARGET].values

    params = dict(
        objective="regression_l1", metric="mape", learning_rate=0.05,
        num_leaves=127, min_data_in_leaf=40, feature_fraction=0.85,
        bagging_fraction=0.85, bagging_freq=5, verbose=-1, num_threads=4,
    )
    dtrain = lgb.Dataset(X_tr, y_tr)
    dvalid = lgb.Dataset(X_va, y_va, reference=dtrain)

    booster = lgb.train(
        params, dtrain, num_boost_round=1500, valid_sets=[dvalid],
        callbacks=[lgb.early_stopping(80), lgb.log_evaluation(100)],
    )
    pred = booster.predict(X_va, num_iteration=booster.best_iteration)

    residual = y_va - pred
    lo, hi = np.percentile(residual, [10, 90])

    hours = valid["hour"].astype(int)
    report = {
        "model": "lightgbm",
        "train_rows": int(len(train)),
        "valid_rows": int(len(valid)),
        "valid_from": str(valid["date"].iloc[0]),
        "mape": round(mape(y_va, pred), 2),
        "mae": round(float(np.mean(np.abs(y_va - pred))), 2),
        "rmse": round(float(np.sqrt(np.mean((y_va - pred) ** 2))), 2),
        "mape_morning": segment(y_va, pred, hours, 6, 11),
        "mape_midday": segment(y_va, pred, hours, 11, 15),
        "mape_evening": segment(y_va, pred, hours, 17, 22),
        "residual_p10": round(float(lo), 2),
        "residual_p90": round(float(hi), 2),
        "features": FEATURES,
        "best_iteration": int(booster.best_iteration or 0),
    }

    if args.mlp:
        scaler = StandardScaler().fit(X_tr)
        mlp = MLPRegressor(hidden_layer_sizes=(64, 32), max_iter=400,
                           early_stopping=True, random_state=42)
        mlp.fit(scaler.transform(X_tr), y_tr)
        mlp_pred = mlp.predict(scaler.transform(X_va))
        report["mlp_mape"] = round(mape(y_va, mlp_pred), 2)

    booster.save_model(args.out)
    with open(args.report, "w", encoding="utf-8") as f:
        json.dump(report, f, ensure_ascii=False, indent=2)

    print(f"验证集 MAPE {report['mape']}%  MAE {report['mae']}  模型 -> {args.out}")
    print(f"早/午/晚 {report['mape_morning']} / {report['mape_midday']} / {report['mape_evening']}")


if __name__ == "__main__":
    main()
