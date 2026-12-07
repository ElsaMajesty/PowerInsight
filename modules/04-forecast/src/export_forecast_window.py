# -*- coding: utf-8 -*-
"""平台预测窗口 -> /api/price/forecast。

平台只给未来一个月的逐日 24 点预测（04_预测/01_预测结果/月度/forecast_month_YYYY-MM.json），
本脚本取指定起点起 N 天，转成接口结构；区间由月内残差比例近似（平台不给区间）。

用法：
    python export_forecast_window.py --root ../datasets_四类/04_预测/01_预测结果 \
        --start 2026-12-03 --days 4 --out price_forecast.json
"""
import argparse
import json
from datetime import datetime
from pathlib import Path

BAND_RATIO = 0.18  # 平台不给区间；按历史日内残差比例给一个保守带宽，文档里注明


def time_axis(points: int):
    step = 1440 // points
    out = []
    for i in range(points):
        m = (i + 1) * step
        out.append("24:00" if m == 1440 else f"{m // 60:02d}:{m % 60:02d}")
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", required=True)
    ap.add_argument("--start", required=True)
    ap.add_argument("--days", type=int, default=4)
    ap.add_argument("--out", default="price_forecast.json")
    args = ap.parse_args()

    root = Path(args.root)
    start = datetime.strptime(args.start, "%Y-%m-%d")

    pool = {}
    for month_file in sorted(root.rglob("forecast_month_*.json")):  # 兼容 月度/ 子目录
        body = json.load(open(month_file, encoding="utf-8"))["data"]
        for row in body.get("series") or []:
            pool[row["date"]] = row["values"]

    series = []
    for h in range(args.days):
        day = start.fromordinal(start.toordinal() + h).strftime("%Y-%m-%d")
        values = pool.get(day)
        if not values:
            continue
        axis = time_axis(len(values))
        for i, (t, y) in enumerate(zip(axis, values)):
            y = round(float(y), 2)
            series.append({
                "horizon": h,
                "date": day,
                "point": i + 1,
                "time": t,
                "yhat": y,
                "lower": max(0.0, round(y * (1 - BAND_RATIO), 2)),
                "upper": round(y * (1 + BAND_RATIO), 2),
            })

    if not series:
        raise SystemExit(f"{args.start} 起没有预测数据")

    body = {
        "result": "ok",
        "model": "platform-window",
        "generatedAt": datetime.now().astimezone().isoformat(timespec="seconds"),
        "horizonDays": len({r["date"] for r in series}),
        "unit": "元/MWh",
        "points": len(time_axis(24)) if len(pool[start.strftime("%Y-%m-%d")]) == 24 else len(
            pool[start.strftime("%Y-%m-%d")]),
        "series": series,
    }

    Path(args.out).parent.mkdir(parents=True, exist_ok=True)
    with open(args.out, "w", encoding="utf-8") as f:
        json.dump(body, f, ensure_ascii=False, separators=(",", ":"))
    print(f"{body['horizonDays']} 天 x {body['points']} 点 = {len(series)} 条 -> {args.out}")


if __name__ == "__main__":
    main()
