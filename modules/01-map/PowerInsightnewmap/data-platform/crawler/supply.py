# -*- coding: utf-8 -*-
"""供需平衡采集：负荷+联络线、风电、光伏、水电、非市场化火电、竞价空间。

接口按 日前/实时 x 24/96 分四次返回，落盘 supply_{date}_{dataType}_{points}.json

用法：
    python -m crawler.supply --start 2026-11-01 --end 2026-11-30 \
        --out ../datasets_四类/03_供需/01_供需平衡
"""
import argparse
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

from crawler.common import append_log, date_range, dump, make_session, request

API = "/prod-api/business/hisData/hisData/getAllPlData"
DATA_TYPES = ["日前", "实时"]
POINTS = [24, 96]


def fetch_day(day, sess, out_dir):
    ok = 0
    for dt in DATA_TYPES:
        for p in POINTS:
            out = out_dir / f"supply_{day}_{dt}_{p}.json"
            if out.exists():
                ok += 1
                continue
            try:
                body = request(
                    sess, "POST", API, "market/supply",
                    payload={"date": day, "dataType": dt, "pointSize": p},
                )
            except Exception as exc:
                append_log(out_dir / "fail.log", f"{day} | {dt} | {p} | {exc}")
                continue
            if body.get("code") != 200 or body.get("data") is None:
                append_log(out_dir / "nodata.log", f"{day} | {dt} | {p}")
                continue
            dump(out, body)
            ok += 1
    return f"{ok}/{len(DATA_TYPES) * len(POINTS)}"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--start", required=True)
    ap.add_argument("--end", required=True)
    ap.add_argument("--out", default="datasets/supply")
    ap.add_argument("--worker", type=int, default=4)
    args = ap.parse_args()

    out_dir = Path(args.out)
    out_dir.mkdir(parents=True, exist_ok=True)
    sess = make_session()
    days = list(date_range(args.start, args.end))
    with ThreadPoolExecutor(max_workers=args.worker) as pool:
        futures = {pool.submit(fetch_day, d, sess, out_dir): d for d in days}
        for fut in as_completed(futures):
            print(futures[fut], fut.result())


if __name__ == "__main__":
    main()
