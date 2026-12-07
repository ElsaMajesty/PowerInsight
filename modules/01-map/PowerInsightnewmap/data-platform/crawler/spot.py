# -*- coding: utf-8 -*-
"""现货出清采集（日前 / 实时，全部类型 / 新能源 / 火电，24 / 96 点）。

平台接口按 type + pointSize 分维度返回，一天要打 3 x 2 = 6 次。
落盘命名：spot_{date}_{type}_{points}.json

用法：
    python -m crawler.spot --start 2026-11-01 --end 2026-11-30 \
        --out ../datasets_四类/02_实时电价/01_现货出清
"""
import argparse
from pathlib import Path

from crawler.common import append_log, date_range, dump, make_session, request

API = "/prod-api/business/market/spot/situation/view"
TYPES = ["all", "newEnergy", "thermal"]
POINTS = [24, 96]


def fetch_day(day, sess, out_dir):
    ok = 0
    for t in TYPES:
        for p in POINTS:
            out = out_dir / f"spot_{day}_{t}_{p}.json"
            if out.exists():
                ok += 1
                continue
            try:
                body = request(
                    sess, "GET", API, "market/spotgoods",
                    params={"startDate": day, "endDate": day, "type": t, "pointSize": p},
                )
            except Exception as exc:
                append_log(out_dir / "fail.log", f"{day} | {t} | {p} | {exc}")
                continue
            if body.get("code") != 200 or not body.get("data"):
                append_log(out_dir / "nodata.log", f"{day} | {t} | {p}")
                continue
            dump(out, body)
            ok += 1
    return f"{ok}/{len(TYPES) * len(POINTS)}"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--start", required=True)
    ap.add_argument("--end", required=True)
    ap.add_argument("--out", default="datasets/spot")
    ap.add_argument("--worker", type=int, default=4)
    args = ap.parse_args()

    out_dir = Path(args.out)
    out_dir.mkdir(parents=True, exist_ok=True)
    sess = make_session()

    from concurrent.futures import ThreadPoolExecutor, as_completed

    days = list(date_range(args.start, args.end))
    with ThreadPoolExecutor(max_workers=args.worker) as pool:
        futures = {pool.submit(fetch_day, d, sess, out_dir): d for d in days}
        for fut in as_completed(futures):
            print(futures[fut], fut.result())


if __name__ == "__main__":
    main()
