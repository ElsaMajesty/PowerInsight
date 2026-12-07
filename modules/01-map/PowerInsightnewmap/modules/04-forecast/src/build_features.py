# -*- coding: utf-8 -*-
"""从四类数据构造电价预测训练集。

输入（共享盘）：
    02_实时电价/01_现货出清/spot_YYYY-MM-DD.json
    03_供需/01_供需平衡/supply_YYYY-MM-DD_日前_96.json
    03_供需/03_气象/weather_YYYY-MM-DD.json
输出：
    features.parquet  每行一次采样（date + point），列见 COLUMNS

用法：
    python build_features.py --root ../datasets_四类 --start 2024-01-01 --end 2026-11-30 --out features.parquet
"""
import argparse
import json
from datetime import datetime, timedelta
from pathlib import Path

import pandas as pd

HOLIDAYS = {
    # 简化的固定/近似假期，够模型区分“节假日负荷形态”即可
    (1, 1), (5, 1), (5, 2), (5, 3),
    (10, 1), (10, 2), (10, 3), (10, 4), (10, 5), (10, 6), (10, 7),
    (2, 10), (2, 11), (2, 12), (2, 13), (2, 14), (2, 15), (2, 16),
}

COLUMNS = [
    "date", "point", "time", "y",
    "hour", "quarter", "weekday", "is_weekend", "month", "is_holiday",
    "lag_1d", "lag_7d", "lag_1", "lag_4",
    "day_mean", "day_std",
    "load_mw", "wind_mw", "solar_mw", "hydro_mw", "space_mw", "space_ratio",
    "temp_avg", "wind_speed", "irradiance",
    "spread_prev",
]


def read_json(path: Path):
    if not path.exists():
        return None
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def spot_prices(root: Path, day: str):
    body = (read_json(root / "02_实时电价" / "01_现货出清" / f"spot_{day}.json")
            or read_json(root / "02_实时电价" / "01_现货出清" / f"spot_{day}_all_96.json"))
    if not body:
        return None
    rows = body["data"].get("detail96") or []
    return [(r["period"], float(r["全部类型"]["日前电价"])) for r in rows] or None


def supply_curves(root: Path, day: str):
    body = read_json(root / "03_供需" / "01_供需平衡" / f"supply_{day}_日前_96.json")
    if not body:
        return None
    data = body["data"]
    series = {s["key"]: s for s in data.get("series", [])}
    pick = lambda k: series[k].get("日前") or series[k].get("实时")
    n = len(pick("loadTieLine"))
    out = {}
    for key, name in [("loadTieLine", "load"), ("windTotal", "wind"), ("solarTotal", "solar"),
                      ("hydroTotal", "hydro")]:
        vals = pick(key)
        if n == 24:
            vals = [v for v in vals for _ in range(4)]
        out[name] = vals
    space = (data.get("clearingSpace") or {}).get("actual") or []
    out["space"] = [v for v in space for _ in range(4)] if len(space) == 24 else space
    return out


def weather_summary(root: Path, day: str):
    body = read_json(root / "03_供需" / "03_气象" / f"weather_{day}.json")
    if not body:
        return {}
    cities = body["data"].get("cities") or []
    if not cities:
        return {}

    def avg(key):
        vals = [v for c in cities for v in (c.get(key) or [])]
        return round(sum(vals) / len(vals), 2) if vals else 0.0

    return {"temp_avg": avg("temperature"), "wind_speed": avg("windSpeed"), "irradiance": avg("irradiance")}


def prev_spread(root: Path, day: str):
    body = read_json(root / "02_实时电价" / "04_现货价差" / f"spread_{day}.json")
    if not body:
        return 0.0
    rows = body["data"].get("rows") or []
    return round(sum(r["spread"] for r in rows) / len(rows), 2) if rows else 0.0


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", required=True)
    ap.add_argument("--start", default="2024-01-01")
    ap.add_argument("--end", required=True)
    ap.add_argument("--out", default="features.parquet")
    args = ap.parse_args()

    root = Path(args.root)
    days = []
    cur = datetime.strptime(args.start, "%Y-%m-%d")
    stop = datetime.strptime(args.end, "%Y-%m-%d")
    while cur <= stop:
        days.append(cur.strftime("%Y-%m-%d"))
        cur += timedelta(days=1)

    price_cache = {d: spot_prices(root, d) for d in days}
    supply_cache = {d: supply_curves(root, d) for d in days}
    weather_cache = {d: weather_summary(root, d) for d in days}

    records = []
    for d in days:
        prices = price_cache[d]
        supply = supply_cache[d]
        if not prices or not supply or not supply.get("space"):
            continue
        dt = datetime.strptime(d, "%Y-%m-%d")
        values = [p for _, p in prices]
        day_mean = sum(values) / len(values)
        day_std = (sum((v - day_mean) ** 2 for v in values) / len(values)) ** 0.5
        prev = price_cache.get((dt - timedelta(days=1)).strftime("%Y-%m-%d"))
        week = price_cache.get((dt - timedelta(days=7)).strftime("%Y-%m-%d"))
        w = weather_cache[d]
        spread = prev_spread(root, (dt - timedelta(days=1)).strftime("%Y-%m-%d"))

        for i, (time_str, price) in enumerate(prices):
            hour, minute = (int(x) for x in time_str.split(":"))
            records.append({
                "date": d, "point": i + 1, "time": time_str, "y": price,
                "hour": hour % 24, "quarter": minute // 15 + 1,
                "weekday": dt.weekday(), "is_weekend": int(dt.weekday() >= 5),
                "month": dt.month, "is_holiday": int((dt.month, dt.day) in HOLIDAYS),
                "lag_1d": prev[i][1] if prev and i < len(prev) else price,
                "lag_7d": week[i][1] if week and i < len(week) else price,
                "lag_1": values[i - 1] if i > 0 else price,
                "lag_4": values[i - 4] if i >= 4 else price,
                "day_mean": round(day_mean, 2), "day_std": round(day_std, 2),
                "load_mw": supply["load"][i], "wind_mw": supply["wind"][i],
                "solar_mw": supply["solar"][i], "hydro_mw": supply["hydro"][i],
                "space_mw": supply["space"][i],
                "space_ratio": round(supply["space"][i] / max(supply["load"][i], 1), 4),
                "temp_avg": w.get("temp_avg", 0.0),
                "wind_speed": w.get("wind_speed", 0.0),
                "irradiance": w.get("irradiance", 0.0),
                "spread_prev": spread,
            })

    if not records:
        raise SystemExit("没有可用样本，检查共享盘路径与日期范围")

    df = pd.DataFrame(records, columns=COLUMNS)
    df.to_parquet(args.out, index=False)
    print(f"{len(df)} 行 x {len(COLUMNS)} 列 -> {args.out}")
    print(f"日期范围 {df['date'].min()} ~ {df['date'].max()}，均价 {df['y'].mean():.1f} 元/MWh")


if __name__ == "__main__":
    main()
