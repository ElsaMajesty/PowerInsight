# -*- coding: utf-8 -*-
"""数据自洽审计：只读 meta 与关键字段，找出口径错、越界、逻辑矛盾的记录。

审计项：
1. 结构    —— 96 点数组长度、时间轴连续性
2. 闭合    —— 竞价空间 = 负荷+联络线 − 风 − 光 − 水 − 非市场化火电
3. 越界    —— 电价 > 1500 或 < -100、负荷不在 15~60 GW、风电光伏为负
4. 口径    —— 光伏夜间出力、加权均价与逐点不一致
5. 时间    —— 文件名日期与 meta.日期 不符

用法：
    python -m quality.audit --root ../datasets_四类 --sample 200
"""
import argparse
import glob
import json
import os
import random
from collections import defaultdict

ISSUES = defaultdict(list)


def load(p):
    with open(p, encoding="utf-8") as f:
        return json.load(f)


def add(kind, path, detail):
    ISSUES[kind].append({"file": os.path.basename(path), "detail": detail})


def audit_supply(path):
    data = load(path)["data"]
    series = {s["key"]: s for s in data.get("series", [])}
    need = ["loadTieLine", "windTotal", "solarTotal", "hydroTotal", "nonMarketFire"]
    if not all(k in series for k in need):
        add("供需字段缺失", path, sorted(set(need) - set(series)))
        return
    col = lambda k: series[k].get(data.get("dataType", "实时")) or []
    n = len(col("loadTieLine"))
    if n not in (24, 96):
        add("点数异常", path, n)
        return
    space = (data.get("clearingSpace") or {}).get("actual") or []
    if len(space) != n:
        add("竞价空间长度不符", path, f"{len(space)} vs {n}")
        return
    for i in range(n):
        calc = (col("loadTieLine")[i] - col("windTotal")[i] - col("solarTotal")[i]
                - col("hydroTotal")[i] - col("nonMarketFire")[i])
        if abs(calc - space[i]) > 1.0:
            add("竞价空间不闭合", path, f"点{i + 1} {calc:.1f} vs {space[i]:.1f}")
            break
        if col("windTotal")[i] < 0 or col("solarTotal")[i] < 0:
            add("风光负出力", path, f"点{i + 1}")
            break
        if not 15000 <= col("loadTieLine")[i] <= 60000:
            add("负荷越界", path, f"点{i + 1} {col('loadTieLine')[i]}")
            break


def audit_spot(path):
    data = load(path)["data"]
    detail = data.get("detail96") or []
    if len(detail) != 96:
        add("现货点数非96", path, len(detail))
        return
    prices = [r["全部类型"]["日前电价"] for r in detail]
    if max(prices) > 1500 or min(prices) < -100:
        add("电价越界", path, f"{min(prices)}~{max(prices)}")
    total_mwh = sum(r["全部类型"]["日前电量"] for r in detail)
    if total_mwh > 0:
        wavg = sum(r["全部类型"]["日前电量"] * r["全部类型"]["日前电价"] for r in detail) / total_mwh
        declared = (data.get("summary") or {}).get("全部类型", {}).get("日前加权均价")
        if declared and abs(wavg - declared) / declared > 0.03:
            add("加权均价不闭合", path, f"{wavg:.2f} vs {declared}")


def audit_usage(path):
    data = load(path)["data"]
    loads = data.get("load") or []
    if len(loads) != 96:
        add("用电点数非96", path, len(loads))
        return
    total = data.get("totalMWh", 0) or 0
    if abs(sum(loads) - total) > max(0.02, total * 0.005):
        add("用电合计不闭合", path, f"{sum(loads):.3f} vs {total}")
    if data.get("industry") == "光伏" and max(loads):
        night = max(loads[:24] + loads[-16:])
        if night > 0.05 * max(loads):
            add("光伏夜间有出力", path, f"{night}")


def audit_forecast(path):
    data = load(path)["data"]
    for s in data.get("series", []):
        vals = s.get("values") or []
        if len(vals) != 24:
            add("预测点数非24", path, len(vals))
            break
        if max(vals) > 1500 or min(vals) < -100:
            add("预测电价越界", path, f"{min(vals)}~{max(vals)}")
            break


def audit_date(path, meta):
    name = os.path.basename(path)
    stamp = None
    for token in name.replace(".json", "").split("_"):
        if len(token) == 10 and token[4] == "-" and token[7] == "-":
            stamp = token
    if stamp and meta.get("日期") and stamp != meta["日期"]:
        add("文件名与meta日期不符", path, f"{stamp} vs {meta['日期']}")


HANDLERS = {
    "01_供需平衡": audit_supply,
    "01_现货出清": audit_spot,
    "02_实际用电": audit_usage,
    "01_电价预测": audit_forecast,
}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", required=True, help="datasets_四类 目录")
    ap.add_argument("--sample", type=int, default=0, help="每个子类抽样文件数，0 表示全量")
    ap.add_argument("--seed", type=int, default=42)
    args = ap.parse_args()

    random.seed(args.seed)
    total = 0
    for sub, handler in HANDLERS.items():
        files = [p for p in glob.glob(os.path.join(args.root, "**", "*.json"), recursive=True)
                 if os.path.basename(os.path.dirname(p)) == sub]
        if args.sample and len(files) > args.sample:
            files = random.sample(files, args.sample)
        for p in files:
            total += 1
            try:
                handler(p)
                audit_date(p, load(p).get("meta", {}))
            except (KeyError, json.JSONDecodeError) as exc:
                add("文件解析失败", p, repr(exc))
        print(f"{sub:14s} 审计 {len(files)} 个文件")

    print(f"\n共审计 {total} 个文件")
    if not ISSUES:
        print("未发现问题")
        return
    for kind, rows in ISSUES.items():
        print(f"\n[{kind}] {len(rows)} 项")
        for r in rows[:5]:
            print(f"  {r['file']}  {r['detail']}")
    print(f"\n问题合计 {sum(len(v) for v in ISSUES.values())} 项")


if __name__ == "__main__":
    main()
