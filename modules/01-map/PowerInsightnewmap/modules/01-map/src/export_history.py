"""Export and verify daily map history from the group's classified ZIP."""
import argparse
from collections import Counter
from datetime import date, timedelta
import json
import math
from pathlib import Path
from zipfile import ZipFile

START = date(2020, 1, 1)
END = date(2026, 11, 30)
AXIS = [f"{minute // 60:02}:{minute % 60:02}" for minute in range(15, 1441, 15)]
SERIES = {"06": "distribution", "02": "status"}


def index_map_files(archive):
    by_name = {}
    for entry in archive.infolist():
        parts = entry.filename.split("/")
        if len(parts) != 5 or not parts[1].startswith("datasets_") or not parts[2].startswith("01_"):
            continue
        _, _, _, directory, filename = parts
        prefix = SERIES.get(directory.partition("_")[0])
        if not prefix or not filename.startswith(prefix + "_") or not filename.endswith(".json"):
            continue
        if filename in by_name:
            raise ValueError(f"Conflicting ZIP entries for {filename}")
        by_name[filename] = entry
    return by_name


def read(zip_file, index, filename, day):
    source = json.loads(zip_file.read(index[f"{filename}_{day}.json"]))
    body = source["data"]
    if body["date"] != day or body["timeAxis"] != AXIS:
        raise ValueError(f"{day} {filename}: unexpected date or time axis")
    return body, source.get("meta", {}).get("数据性质")


def export_day(zip_file, index, day):
    dist, price_nature = read(zip_file, index, "distribution", day)
    status, unit_nature = read(zip_file, index, "status", day)
    nodes = []
    for node in dist["nodes"]:
        da, rt = (node["price"][kind] for kind in ("日前", "实时"))
        if not all(len(curve) == 96 and all(math.isfinite(p) for p in curve) for curve in (da, rt)):
            raise ValueError(f"{day} {node['name']}: invalid prices")
        nodes.append({
            **{key: node[key] for key in ("name", "voltage", "city", "region", "congested")},
            "lng": node["longitude"], "lat": node["latitude"], "da": da, "rt": rt,
        })
    if len({node["name"] for node in nodes}) != 37 or len(nodes) != 37:
        raise ValueError(f"{day}: expected 37 unique nodes")
    units = status["units"]
    if not units or any(len(unit["status"]) != 96 for unit in units):
        raise ValueError(f"{day}: expected 96 states per unit")
    return {
        "result": "ok", "date": day, "area": dist["area"], "timeAxis": AXIS,
        "priceNature": price_nature, "unitNature": unit_nature,
        "nodes": nodes, "units": units,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--zip", required=True, type=Path)
    parser.add_argument("--out", required=True, type=Path)
    args = parser.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    counts = Counter()
    with ZipFile(args.zip) as archive:
        index = index_map_files(archive)
        for offset in range((END - START).days + 1):
            day = (START + timedelta(days=offset)).isoformat()
            body = export_day(archive, index, day)
            for unit in body["units"]:
                counts.update(unit["status"])
            (args.out / f"{day}.json").write_text(
                json.dumps(body, ensure_ascii=False, separators=(",", ":")), encoding="utf-8"
            )
    print(f"Exported {(END - START).days + 1} dates; unit states: {counts}")


if __name__ == "__main__":
    main()
