# -*- coding: utf-8 -*-
"""电价预测采集：平台 one-day-forecast 接口，按发布日期拉未来 1 天曲线。

平台只开放 4 天窗口，更远的日期由 modules/04-forecast 的模型外推。

用法：
    python -m crawler.forecast --start 2026-11-01 --end 2026-11-30 \
        --out ../datasets_四类/04_预测/01_电价预测
"""
import argparse
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

from crawler.common import append_log, date_range, dump, make_session, request

API = "/prod-api/business/price/forecast/one-day-forecast"
POINTS = ["24", "96"]
PRICE_TYPES = ["日前电价"]
DATA_TYPES = ["全省"]


def fetch_day(day, sess, out_dir):
    ok = 0
    total = len(POINTS) * len(PRICE_TYPES) * len(DATA_TYPES)
    for p in POINTS:
        for pt in PRICE_TYPES:
            for dt in DATA_TYPES:
                out = out_dir / f"forecast_{day}_{p}_{pt}_{dt}.json"
                if out.exists():
                    ok += 1
                    continue
                payload = {
                    "dateList": [day],
                    "selectCondition": p,
                    "dataType": dt,
                    "priceType": pt,
                }
                try:
                    body = request(sess, "POST", API, "price/prediction", payload=payload)
                except Exception as exc:
                    append_log(out_dir / "fail.log", f"{day} | {p} | {exc}")
                    continue
                if body.get("code") != 200 or not body.get("data"):
                    append_log(out_dir / "nodata.log", f"{day} | {p} | {pt} | {dt}")
                    continue
                dump(out, body)
                ok += 1
    return f"{ok}/{total}"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--start", required=True)
    ap.add_argument("--end", required=True)
    ap.add_argument("--out", default="datasets/forecast")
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
