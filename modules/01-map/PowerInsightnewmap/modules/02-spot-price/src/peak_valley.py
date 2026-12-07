# -*- coding: utf-8 -*-
"""月度峰谷统计：给储能策略做收益估算，也给 PPT 出图。

输出 CSV：date, avg, max, maxTime, min, minTime, spread, negativeHours, middayAvg
negativeHours = 负电价点数 x 0.25 小时

用法：
    python peak_valley.py --start 2026-11-01 --end 2026-11-30 \
        --root ../datasets_四类/02_实时电价 --out peak_valley.csv
"""
import argparse
import csv
import json
from datetime import datetime, timedelta
from pathlib import Path

MIDDAY = {f"{h:02d}:{m:02d}" for h in range(11, 15) for m in (0, 15, 30, 45)} | {"15:00"}
FIELDS = ["date", "avg", "max", "maxTime", "min", "minTime", "spread", "negativeHours", "middayAvg"]


def load_rows(root: Path, day: str):
    for name in (f"spot_{day}.json", f"spot_{day}_all_96.json"):
        p = root / "01_现货出清" / name
        if p.exists():
            with open(p, encoding="utf-8") as f:
                return json.load(f)["data"].get("detail96") or []
    return None


def summarize(day, rows):
    prices = [(r["period"], float(r["全部类型"]["日前电价"])) for r in rows]
    hi = max(prices, key=lambda x: x[1])
    lo = min(prices, key=lambda x: x[1])
    avg = sum(p for _, p in prices) / len(prices)
    neg = sum(1 for _, p in prices if p < 0)
    midday = [p for t, p in prices if t in MIDDAY]
    return {
        "date": day,
        "avg": round(avg, 2),
        "max": hi[1],
        "maxTime": hi[0],
        "min": lo[1],
        "minTime": lo[0],
        "spread": round(hi[1] - lo[1], 2),
        "negativeHours": round(neg * 0.25, 2),
        "middayAvg": round(sum(midday) / len(midday), 2) if midday else "",
    }


def _dates(start, end):
    cur = datetime.strptime(start, "%Y-%m-%d")
    stop = datetime.strptime(end, "%Y-%m-%d")
    while cur <= stop:
        yield cur.strftime("%Y-%m-%d")
        cur += timedelta(days=1)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--start", required=True)
    ap.add_argument("--end", required=True)
    ap.add_argument("--root", default=".")
    ap.add_argument("--out", default="peak_valley.csv")
    args = ap.parse_args()

    root = Path(args.root)
    rows_out = []
    for day in _dates(args.start, args.end):
        rows = load_rows(root, day)
        if rows:
            rows_out.append(summarize(day, rows))

    if not rows_out:
        raise SystemExit("没有可用文件")

    with open(args.out, "w", encoding="utf-8-sig", newline="") as f:
        w = csv.DictWriter(f, fieldnames=FIELDS)
        w.writeheader()
        w.writerows(rows_out)

    spread_avg = sum(r["spread"] for r in rows_out) / len(rows_out)
    print(f"{len(rows_out)} 天  平均峰谷价差 {spread_avg:.1f} 元/MWh  -> {args.out}")


if __name__ == "__main__":
    main()
