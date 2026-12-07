# -*- coding: utf-8 -*-
"""当日摘要卡 → /api/summary。

同时读供需与现货两份数据，输出契约第 6 节的结构。

用法：
    python export_summary.py --date 2026-11-30 \
        --supply-root ../datasets_四类/03_供需 \
        --price-root ../datasets_四类/02_实时电价 \
        --out summary.json
"""
import argparse
import json
from datetime import datetime
from pathlib import Path


def read_json(path: Path) -> dict:
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def load_supply(root: Path, day: str):
    p = root / "01_供需平衡" / f"supply_{day}_日前_96.json"
    if not p.exists():
        return None
    data = read_json(p)["data"]
    series = {s["key"]: s for s in data.get("series", [])}
    pick = lambda k: series[k].get("日前") or series[k].get("实时")
    cs = data.get("clearingSpace") or {}
    return {
        "load": pick("loadTieLine"),
        "wind": pick("windTotal"),
        "solar": pick("solarTotal"),
        "space": cs.get("actual") or cs.get("forecast") or [],
    }


def load_price(root: Path, day: str):
    candidates = [root / "01_现货出清" / f"spot_{day}.json",
                  root / "01_现货出清" / f"spot_{day}_all_96.json"]
    for p in candidates:
        if p.exists():
            rows = read_json(p)["data"].get("detail96") or []
            prices = [float(r["全部类型"]["日前电价"]) for r in rows]
            return prices or None
    return None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--date", required=True)
    ap.add_argument("--supply-root", default=".")
    ap.add_argument("--price-root", required=True)
    ap.add_argument("--out", default="summary.json")
    args = ap.parse_args()

    supply = load_supply(Path(args.supply_root), args.date)
    prices = load_price(Path(args.price_root), args.date)
    if not supply or not prices:
        raise SystemExit(f"{args.date} 供需或电价数据缺失")

    load = supply["load"]
    peak_idx = load.index(max(load))

    body = {
        "result": "ok",
        "date": args.date,
        "loadMw": round(sum(load) / len(load), 1),
        "loadPeakMw": round(max(load), 1),
        "loadPeakPoint": peak_idx + 1,
        "loadValleyMw": round(min(load), 1),
        "windMw": round(sum(supply["wind"]) / len(supply["wind"]), 1),
        "solarMw": round(sum(supply["solar"]) / len(supply["solar"]), 1),
        "bidSpaceMw": round(sum(supply["space"]) / len(supply["space"]), 1),
        "priceAvg": round(sum(prices) / len(prices), 1),
        "priceMax": round(max(prices), 1),
        "priceMin": round(min(prices), 1),
        "updatedAt": datetime.now().astimezone().isoformat(timespec="seconds"),
    }

    Path(args.out).parent.mkdir(parents=True, exist_ok=True)
    with open(args.out, "w", encoding="utf-8") as f:
        json.dump(body, f, ensure_ascii=False, separators=(",", ":"))
    print(f"{args.date} 均负荷 {body['loadMw']} MW  均价 {body['priceAvg']} 元/MWh -> {args.out}")


if __name__ == "__main__":
    main()
