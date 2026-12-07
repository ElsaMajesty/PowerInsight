# -*- coding: utf-8 -*-
"""机组状态采集：概览（按地市/集团/类型 + 开机率）与逐机组 96 点开停。

与平台菜单对应：机组概览 getUnitInfoForFire、机组状态统计 getUnitInfoStat。

用法：
    python -m crawler.unit --start 2026-11-01 --end 2026-11-30 \
        --out ../datasets_四类/01_地图
"""
import argparse
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

from crawler.common import append_log, date_range, dump, make_session, request

API_OVERVIEW = "/prod-api/business/unit/getUnitInfoForFire"
API_STAT = "/prod-api/business/unit/getUnitInfoStat"


def fetch_day(day, sess, out_dir):
    out_dir.mkdir(parents=True, exist_ok=True)
    targets = [
        (out_dir / "overview" / f"overview_{day}.json", "GET",
         API_OVERVIEW, {"genTime": day, "unitType": 0, "unitStatus": 0}),
        (out_dir / "status" / f"status_{day}.json", "GET",
         API_STAT, {"genTime": day}),
    ]
    done = 0
    for path, method, api, params in targets:
        if path.exists():
            done += 1
            continue
        try:
            body = request(sess, method, api, "market/unitStatus", params=params)
        except Exception as exc:
            append_log(out_dir / "fail.log", f"{day} | {api.rsplit('/', 1)[-1]} | {exc}")
            continue
        # 平台对非交易日/无数据日期返回 code=500
        if body.get("code") != 200:
            append_log(out_dir / "nodata.log", f"{day} | {api.rsplit('/', 1)[-1]}")
            continue
        dump(path, body)
        done += 1
    return f"{done}/2"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--start", required=True)
    ap.add_argument("--end", required=True)
    ap.add_argument("--out", default="datasets/unit")
    ap.add_argument("--worker", type=int, default=4)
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
