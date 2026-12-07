# -*- coding: utf-8 -*-
"""用电采集：150 户的日用电 96 点（实际用电）。

接口：POST /prod-api/sell/actual/power/usage

用法：
    python -m crawler.usage --start 2026-11-01 --end 2026-11-30 \
        --out ../datasets_四类/03_供需/05_用电负荷/02_实际用电
"""
import argparse
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

from crawler.common import append_log, date_range, dump, make_session, request

API = "/prod-api/sell/actual/power/usage"


def fetch_day(day, sess, out_dir):
    out = out_dir / day[:4] / f"actualUsage_{day}.json"
    if out.exists():
        return "skip"
    payload = {
        "startDate": day,
        "endDate": day,
        "userName": "",
        "userNo": "",
        "userType": "",
        "minValue": 0,
    }
    try:
        body = request(sess, "POST", API, "spotTrading/actualUse", payload=payload)
    except Exception as exc:
        append_log(out_dir / "fail.log", f"{day} | {exc}")
        return "fail"
    if body.get("code") != 200 or not body.get("data"):
        append_log(out_dir / "nodata.log", f"{day}")
        return "nodata"
    dump(out, body)
    return "ok"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--start", required=True)
    ap.add_argument("--end", required=True)
    ap.add_argument("--out", default="datasets/usage/actual")
    ap.add_argument("--worker", type=int, default=8)
    args = ap.parse_args()

    out_dir = Path(args.out)
    sess = make_session()
    days = list(date_range(args.start, args.end))
    with ThreadPoolExecutor(max_workers=args.worker) as pool:
        futures = {pool.submit(fetch_day, d, sess, out_dir): d for d in days}
        for fut in as_completed(futures):
            print(futures[fut], fut.result())


if __name__ == "__main__":
    main()
