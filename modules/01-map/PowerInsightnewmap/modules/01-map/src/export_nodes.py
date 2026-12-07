# -*- coding: utf-8 -*-
"""把共享盘的节点电价分布导出成 App 用的 /api/map/nodes 结构。

输入：datasets_四类/01_地图/06_节点电价分布/distribution_YYYY-MM-DD.json
      以及 01_机组分布地图/overview_YYYY-MM-DD.json（可选，取汇总）
输出：契约中的 map 响应 JSON

用法：
    python export_nodes.py --date 2026-11-30 --root ../../.. --out map_nodes.json
"""
import argparse
import json
from pathlib import Path


def read_json(path: Path) -> dict:
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def round_list(values, nd=2):
    return [round(float(v), nd) for v in values]


def build(dist_path: Path, overview_path: Path | None, price_type: str) -> dict:
    dist = read_json(dist_path)["data"]
    key = "实时" if price_type == "rt" else "日前"

    nodes = []
    for n in dist.get("nodes", []):
        curve = n.get("price", {}).get(key) or []
        if not curve:
            continue
        da = n["price"].get("日前") or []
        rt = n["price"].get("实时") or []
        nodes.append({
            "name": n["name"],
            "voltage": n.get("voltage"),
            "city": n.get("city", ""),
            "region": n.get("region", ""),
            "lng": n.get("longitude"),
            "lat": n.get("latitude"),
            "congested": bool(n.get("congested")),
            "avgDa": round(sum(da) / len(da), 2) if da else None,
            "avgRt": round(sum(rt) / len(rt), 2) if rt else None,
            "maxPrice": round(max(curve), 2),
            "minPrice": round(min(curve), 2),
            "curve": round_list(curve),
        })

    summary = {}
    if overview_path and overview_path.exists():
        ov = read_json(overview_path)["data"].get("overview", {})
        summary = {
            "unitCount": ov.get("统调机组(台)"),
            "capacityMw": ov.get("装机容量(MW)"),
            "openRatio": ov.get("开机容量占比(%)"),
        }

    return {
        "result": "ok",
        "date": dist.get("date"),
        "area": dist.get("area", "陕西省"),
        "priceType": price_type,
        "unit": "元/MWh",
        "summary": summary,
        "nodes": nodes,
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--date", required=True)
    ap.add_argument("--root", default=".", help="datasets_四类/01_地图 的路径")
    ap.add_argument("--type", dest="price_type", choices=["da", "rt"], default="da")
    ap.add_argument("--out", default="map_nodes.json")
    args = ap.parse_args()

    root = Path(args.root)
    dist = root / "06_节点电价分布" / f"distribution_{args.date}.json"
    overview = root / "01_机组分布地图" / f"overview_{args.date}.json"
    if not dist.exists():
        raise SystemExit(f"找不到 {dist}")

    body = build(dist, overview, args.price_type)
    Path(args.out).parent.mkdir(parents=True, exist_ok=True)
    with open(args.out, "w", encoding="utf-8") as f:
        json.dump(body, f, ensure_ascii=False, separators=(",", ":"))
    print(f"{len(body['nodes'])} 个节点 -> {args.out}")


if __name__ == "__main__":
    main()
