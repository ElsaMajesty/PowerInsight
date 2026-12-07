# -*- coding: utf-8 -*-
"""现货出清 → /api/price/series。

输入：datasets_四类/02_实时电价/01_现货出清/spot_YYYY-MM-DD.json
输出：契约中的电价曲线响应

用法：
    python export_price_series.py --date 2026-11-30 --root ../datasets_四类/02_实时电价 \
        --points 96 --out price_series.json
"""
import argparse
import json
from pathlib import Path

TYPE_KEYS = {"da": "日前电价", "rt": "实时电价"}


def read_json(path: Path) -> dict:
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def pick_file(root: Path, day: str) -> Path:
    """兼容两种落盘命名：整理后的 spot_DATE.json 与采集原始 spot_DATE_all_96.json。"""
    for name in (f"spot_{day}.json", f"spot_{day}_all_96.json", f"spot_{day}_all_24.json"):
        p = root / "01_现货出清" / name
        if p.exists():
            return p
    raise SystemExit(f"{day} 没有现货文件，先跑 crawler.spot")


def to_points(rows, price_key: str):
    return [
        {"point": i + 1, "time": r["period"], "price": round(float(r["全部类型"][price_key]), 2)}
        for i, r in enumerate(rows)
    ]


def downsample(series, size: int):
    """96 → 24 用四点均值，避免抽样丢峰谷。"""
    if size == len(series):
        return series
    step = len(series) // size
    out = []
    for i in range(size):
        chunk = series[i * step:(i + 1) * step]
        out.append({
            "point": i + 1,
            "time": chunk[-1]["time"],
            "price": round(sum(c["price"] for c in chunk) / len(chunk), 2),
        })
    return out


def stats_of(series):
    hi = max(series, key=lambda p: p["price"])
    lo = min(series, key=lambda p: p["price"])
    return {
        "avg": round(sum(p["price"] for p in series) / len(series), 2),
        "max": hi["price"],
        "maxTime": hi["time"],
        "min": lo["price"],
        "minTime": lo["time"],
        "spread": round(hi["price"] - lo["price"], 2),
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--date", required=True)
    ap.add_argument("--root", default=".")
    ap.add_argument("--type", dest="price_type", choices=["da", "rt"], default="da")
    ap.add_argument("--points", type=int, choices=[24, 96], default=96)
    ap.add_argument("--out", default="price_series.json")
    args = ap.parse_args()

    root = Path(args.root)
    body = read_json(pick_file(root, args.date))
    rows = body["data"].get("detail96") or body["data"].get("detail24") or []
    if not rows:
        raise SystemExit("detail 为空")

    series = to_points(rows, TYPE_KEYS[args.price_type])
    series = downsample(series, args.points)

    result = {
        "result": "ok",
        "date": args.date,
        "priceType": args.price_type,
        "unit": "元/MWh",
        "points": len(series),
        "stats": stats_of(series),
        "series": series,
    }

    Path(args.out).parent.mkdir(parents=True, exist_ok=True)
    with open(args.out, "w", encoding="utf-8") as f:
        json.dump(result, f, ensure_ascii=False, separators=(",", ":"))
    print(f"{args.date} {args.price_type} {len(series)} 点 均价 {result['stats']['avg']} -> {args.out}")


if __name__ == "__main__":
    main()
