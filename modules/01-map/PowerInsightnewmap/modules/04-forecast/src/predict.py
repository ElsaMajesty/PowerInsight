# -*- coding: utf-8 -*-
"""用训练好的模型外推未来 1–4 天的 96 点电价。

未来 4 天平台会给负荷与风光预测，直接取用；更远的日期用 synth/shapes 的形态补。

输出：
    {"model": "lightgbm", "days": [{"date": ..., "values": [...96]}], "band": {...}}

用法：
    python predict.py --model model.lgb --root ../datasets_四类 --date 2026-12-01 --days 4 --out forecast.json
"""
import argparse
import json
import sys
from datetime import datetime, timedelta
from pathlib import Path

import lightgbm as lgb
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parents[3] / "data-platform"))
from synth import shapes  # noqa: E402

FEATURES = [
    "hour", "quarter", "weekday", "is_weekend", "month", "is_holiday",
    "lag_1d", "lag_7d", "lag_1", "lag_4", "day_mean", "day_std",
    "load_mw", "wind_mw", "solar_mw", "hydro_mw", "space_mw", "space_ratio",
    "temp_avg", "wind_speed", "irradiance", "spread_prev",
]
HOLIDAYS = {(1, 1), (5, 1), (5, 2), (5, 3), (10, 1), (10, 2), (10, 3),
            (10, 4), (10, 5), (10, 6), (10, 7)}


def read_json(path: Path):
    if not path.exists():
        return None
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def history_price(root: Path, day: str):
    for name in (f"spot_{day}.json", f"spot_{day}_all_96.json"):
        body = read_json(root / "02_实时电价" / "01_现货出清" / name)
        if body:
            values = [float(r["全部类型"]["日前电价"]) for r in body["data"].get("detail96", [])]
            return values or None
    return None


def day_supply(root: Path, day: str):
    body = read_json(root / "03_供需" / "06_月度统计/../01_供需平衡" / f"supply_{day}_日前_96.json")
    if body:
        data = body["data"]
        series = {s["key"]: s for s in data.get("series", [])}
        pick = lambda k: series[k].get("日前") or series[k].get("实时")
        space = (data.get("clearingSpace") or {}).get("actual") or []
        return {"load": pick("loadTieLine"), "wind": pick("windTotal"),
                "solar": pick("solarTotal"), "hydro": pick("hydroTotal"), "space": space}
    d = datetime.strptime(day, "%Y-%m-%d").date()
    load = shapes.daily_load(d)
    wind = shapes.daily_wind(d)
    solar = shapes.daily_solar(d)
    hydro = [round(0.02 * v, 1) for v in load]
    space = [round(l - w - s - h, 1) for l, w, s, h in zip(load, wind, solar, hydro)]
    return {"load": load, "wind": wind, "solar": solar, "hydro": hydro, "space": space}


def build_rows(day: str, supply: dict, lag_1d, lag_7d):
    dt = datetime.strptime(day, "%Y-%m-%d")
    rows = []
    for i in range(96):
        minute = (i + 1) * 15
        rows.append({
            "hour": (minute // 60) % 24,
            "quarter": (minute % 60) // 15 + 1,
            "weekday": dt.weekday(), "is_weekend": int(dt.weekday() >= 5),
            "month": dt.month, "is_holiday": int((dt.month, dt.day) in HOLIDAYS),
            "lag_1d": lag_1d[i] if lag_1d else 300.0,
            "lag_7d": lag_7d[i] if lag_7d else 300.0,
            "lag_1": 300.0, "lag_4": 300.0,
            "day_mean": 300.0, "day_std": 60.0,
            "load_mw": supply["load"][i], "wind_mw": supply["wind"][i],
            "solar_mw": supply["solar"][i], "hydro_mw": supply["hydro"][i],
            "space_mw": supply["space"][i],
            "space_ratio": round(supply["space"][i] / max(supply["load"][i], 1), 4),
            "temp_avg": 8.0, "wind_speed": 3.0, "irradiance": 200.0,
            "spread_prev": 0.0,
        })
    return pd.DataFrame(rows, columns=FEATURES)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--model", required=True)
    ap.add_argument("--root", required=True)
    ap.add_argument("--date", required=True, help="起始预测日（次日）")
    ap.add_argument("--days", type=int, default=4)
    ap.add_argument("--out", default="forecast.json")
    args = ap.parse_args()

    booster = lgb.Booster(model_file=args.model)
    root = Path(args.root)
    start = datetime.strptime(args.date, "%Y-%m-%d")

    lag_1d = history_price(root, (start - timedelta(days=1)).strftime("%Y-%m-%d"))
    lag_7d = history_price(root, (start - timedelta(days=7)).strftime("%Y-%m-%d"))

    days_out = []
    prev_values = lag_1d
    for k in range(args.days):
        day = (start + timedelta(days=k)).strftime("%Y-%m-%d")
        supply = day_supply(root, day)
        df = build_rows(day, supply, prev_values, lag_7d)
        values = booster.predict(df)
        values = [min(max(float(v), 0.0), 1500.0) for v in values]
        days_out.append({"date": day, "values": [round(v, 2) for v in values]})
        prev_values = values
        lag_7d = values

    body = {
        "model": "lightgbm",
        "generatedAt": datetime.now().astimezone().isoformat(timespec="seconds"),
        "days": days_out,
    }

    with open(args.out, "w", encoding="utf-8") as f:
        json.dump(body, f, ensure_ascii=False, separators=(",", ":"))
    print(f"{len(days_out)} 天 x 96 点 -> {args.out}")


if __name__ == "__main__":
    main()
