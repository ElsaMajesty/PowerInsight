# -*- coding: utf-8 -*-
"""供需平衡 → /api/supply/overview。

输入：03_供需/01_供需平衡/supply_YYYY-MM-DD_日前_96.json
      03_供需/06_月度统计/supply_monthly_YYYY-MM.json（可选）

用法：
    python export_supply.py --date 2026-11-30 --root ../datasets_四类/03_供需 \
        --points 96 --out supply_overview.json
"""
import argparse
import json
from pathlib import Path

# 契约字段 <- 源数据的 series.key
KEY_MAP = {
    "load": "loadTieLine",
    "wind": "windTotal",
    "solar": "solarTotal",
    "hydro": "hydroTotal",
    "nonMarketFire": "nonMarketFire",
    "bidSpace": "clearingSpaceActual",
}


def read_json(path: Path) -> dict:
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def downsample(values, size):
    if size == len(values):
        return values
    step = len(values) // size
    return [round(sum(values[i * step:(i + 1) * step]) / step, 1) for i in range(size)]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--date", required=True)
    ap.add_argument("--root", default=".")
    ap.add_argument("--data-type", choices=["日前", "实时"], default="日前")
    ap.add_argument("--points", type=int, choices=[24, 96], default=96)
    ap.add_argument("--out", default="supply_overview.json")
    args = ap.parse_args()

    root = Path(args.root)
    src = root / "01_供需平衡" / f"supply_{args.date}_{args.data_type}_96.json"
    if not src.exists():
        src = root / "01_供需平衡" / f"supply_{args.date}_{args.data_type}_24.json"
    if not src.exists():
        raise SystemExit(f"缺 {args.date} 供需文件")

    data = read_json(src)["data"]
    raw = {s["key"]: s for s in data.get("series", [])}
    col = lambda k: raw[k].get(args.data_type) or raw[k].get("实时") or []

    series = {}
    for out_key, src_key in KEY_MAP.items():
        if src_key == "clearingSpaceActual":
            # 整理后的数据里竞价空间在顶层 clearingSpace{actual, forecast}
            cs = data.get("clearingSpace") or {}
            values = cs.get("actual") or cs.get("forecast")
            if not values:
                raise SystemExit("缺竞价空间曲线")
        else:
            if src_key not in raw:
                raise SystemExit(f"缺曲线 {src_key}")
            values = col(src_key)
        series[out_key] = downsample(values, args.points)

    load = series["load"]
    renew = [w + s for w, s in zip(series["wind"], series["solar"])]
    total_energy = sum(load) or 1.0

    stats = {
        "loadPeak": max(load),
        "loadValley": min(load),
        "loadRate": round((sum(load) / len(load)) / max(load), 3),
        "renewShare": round(100 * sum(renew) / total_energy, 1),
    }

    monthly = {}
    month_file = root / "06_月度统计" / f"supply_monthly_{args.date[:7]}.json"
    if month_file.exists():
        m = read_json(month_file)["data"]
        monthly = {
            "peakLoadMW": m.get("peakLoadMW"),
            "valleyLoadMW": m.get("valleyLoadMW"),
            "renewShare": m.get("renewShare"),
            "avgSpaceMW": m.get("avgSpaceMW"),
        }

    body = {
        "result": "ok",
        "date": args.date,
        "unit": "MW",
        "points": args.points,
        "series": series,
        "stats": stats,
        "monthly": monthly,
    }

    Path(args.out).parent.mkdir(parents=True, exist_ok=True)
    with open(args.out, "w", encoding="utf-8") as f:
        json.dump(body, f, ensure_ascii=False, separators=(",", ":"))
    print(f"{args.date} {args.points} 点  峰 {stats['loadPeak']} MW  新能源占比 {stats['renewShare']}% -> {args.out}")


if __name__ == "__main__":
    main()
