# -*- coding: utf-8 -*-
"""把模型输出转成契约里的 /api/price/forecast 结构（96 点 + 区间）。

区间取 train_price.py 报告的残差分位数 p10/p90，逐点加在 yhat 上，
再保证 lower <= yhat <= upper 且不低于 0。

用法：
    python export_forecast.py --in forecast.json --report metrics.json \
        --horizon-days 4 --out price_forecast.json
"""
import argparse
import json
from datetime import datetime
from pathlib import Path

TIME_AXIS = []
for i in range(96):
    minutes = (i + 1) * 15
    h, m = divmod(minutes, 60)
    TIME_AXIS.append("24:00" if minutes == 1440 else f"{h:02d}:{m:02d}")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--in", dest="src", required=True)
    ap.add_argument("--report", default="metrics.json")
    ap.add_argument("--horizon-days", type=int, default=4)
    ap.add_argument("--points", type=int, choices=[24, 96], default=96)
    ap.add_argument("--out", default="price_forecast.json")
    args = ap.parse_args()

    with open(args.src, encoding="utf-8") as f:
        body = json.load(f)

    p10, p90 = -85.0, 92.0
    if Path(args.report).exists():
        with open(args.report, encoding="utf-8") as f:
            report = json.load(f)
        p10 = report.get("residual_p10", p10)
        p90 = report.get("residual_p90", p90)

    series = []
    for h, day in enumerate(body["days"][: args.horizon_days]):
        values = day["values"]
        if args.points == 24:
            values = [round(sum(values[i * 4:(i + 1) * 4]) / 4, 2) for i in range(24)]
            axis = [f"{i + 1:02d}:00" for i in range(24)]
        else:
            axis = TIME_AXIS
        for i, (time_str, yhat) in enumerate(zip(axis, values)):
            yhat = round(yhat, 2)
            lower = max(0.0, round(yhat + p10, 2))
            upper = round(yhat + p90, 2)
            series.append({
                "horizon": h,
                "date": day["date"],
                "point": i + 1,
                "time": time_str,
                "yhat": yhat,
                "lower": min(lower, yhat),
                "upper": max(upper, yhat),
            })

    out = {
        "result": "ok",
        "model": body.get("model", "lightgbm"),
        "generatedAt": body.get("generatedAt") or datetime.now().astimezone().isoformat(timespec="seconds"),
        "horizonDays": len(body["days"][: args.horizon_days]),
        "unit": "元/MWh",
        "points": args.points,
        "series": series,
    }

    Path(args.out).parent.mkdir(parents=True, exist_ok=True)
    with open(args.out, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, separators=(",", ":"))
    print(f"{out['horizonDays']} 天 x {args.points} 点 = {len(series)} 条 -> {args.out}")


if __name__ == "__main__":
    main()
