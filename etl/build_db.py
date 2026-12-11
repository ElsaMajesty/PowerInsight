#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""把 datasets_四类（一天一 JSON）规范化进 SQLite。

用法：
    python3 etl/build_db.py                       # 全量 2020-01-01 ~ 2026-12-31
    python3 etl/build_db.py --limit-days 5        # 只跑前 5 天，验证用
    python3 etl/build_db.py --since 2025-01-01 --until 2025-12-31

环境变量：
    PI_DATA_ROOT  数据根目录，默认 ~/Desktop/分类数据/datasets_四类
    PI_DB         库文件，默认 ~/PowerInsightData/powerinsight.db

设计：
    只入展示需要的表。79 万个训练数据文件与 77 万个单户用电文件不进库，
    单户用电只入"当日汇总 + 行业拆分"（03_供需/05_用电负荷/03_汇总与档案）。
"""
import argparse
import json
import os
import sqlite3
import sys
import time
from datetime import date, datetime, timedelta
from pathlib import Path

HOME = Path.home()
DATA_ROOT = Path(os.environ.get("PI_DATA_ROOT", HOME / "Desktop" / "分类数据" / "datasets_四类"))
DB_PATH = Path(os.environ.get("PI_DB", HOME / "PowerInsightData" / "powerinsight.db"))
SCHEMA = Path(__file__).with_name("schema.sql")

C01 = "01_地图"
C02 = "02_实时电价"
C03 = "03_供需"
C04 = "04_预测"


# 瘦身模式：只入库「有接口读取」的表。
# 被跳过的是纯中间/备用表（没有 endpoint 读）：unit_status_day / unit_capacity_curve /
# maintenance / must_run / region_profile / report_month / report_month_summary。
LEAN = False
LEAN_TABLES = (
    "unit_status_day", "unit_capacity_curve", "maintenance",
    "must_run", "region_profile", "report_month", "report_month_summary",
)


def log(msg):
    print(msg, flush=True)


def load_json(path):
    """读一个文件，坏文件返回 None 并记录。"""
    try:
        with open(path, encoding="utf-8") as f:
            obj = json.load(f)
    except Exception as exc:  # noqa: BLE001
        BAD.append((str(path), repr(exc)[:120]))
        return None
    if isinstance(obj, dict) and "data" in obj:
        return obj.get("data")
    return obj


BAD = []


def dated_files(folder, prefix, suffix=".json"):
    """folder 下 prefix_YYYY-MM-DD.json 形式的文件 → {date: path}"""
    out = {}
    if not folder.exists():
        return out
    for p in folder.iterdir():
        if not p.is_file() or p.suffix != suffix or not p.name.startswith(prefix):
            continue
        stem = p.stem[len(prefix):].lstrip("_")
        try:
            out[stem] = p
        except Exception:  # noqa: BLE001
            continue
    return out


def days_range(since, until):
    d0 = datetime.strptime(since, "%Y-%m-%d").date()
    d1 = datetime.strptime(until, "%Y-%m-%d").date()
    out = []
    while d0 <= d1:
        out.append(d0.isoformat())
        d0 += timedelta(days=1)
    return out


def month_list(days):
    seen = []
    for d in days:
        m = d[:7]
        if not seen or seen[-1] != m:
            if m not in seen:
                seen.append(m)
    return seen


# ------------------------------------------------------------------ 01 地图

def ingest_map(conn, days):
    root = DATA_ROOT / C01
    ov = dated_files(root / "01_机组分布地图", "overview")
    st = dated_files(root / "02_机组状态", "status")
    nd = dated_files(root / "06_节点电价分布", "distribution")

    cur = conn.cursor()
    n_units = 0
    for d in days:
        if d in ov:
            data = load_json(ov[d])
            if data:
                city_rows, group_rows, type_rows = [], [], []
                for r in data.get("citySummary") or []:
                    city_rows.append((d, r.get("city"), r.get("region"), r.get("units"),
                                      r.get("openUnits"), r.get("shutUnits"), r.get("openRate"),
                                      r.get("capacity")))
                for r in data.get("groupSummary") or []:
                    group_rows.append((d, r.get("group"), r.get("units"), r.get("openUnits"),
                                       r.get("shutUnits"), r.get("capacity"),
                                       r.get("openCapacity"), r.get("openRate")))
                for r in data.get("typeSummary") or []:
                    type_rows.append((d, r.get("type"), r.get("units"), r.get("capacity"),
                                      r.get("openUnits"), r.get("openRate")))
                cur.executemany("INSERT OR REPLACE INTO map_city_day VALUES (?,?,?,?,?,?,?,?)", city_rows)
                cur.executemany("INSERT OR REPLACE INTO map_group_day VALUES (?,?,?,?,?,?,?,?)", group_rows)
                cur.executemany("INSERT OR REPLACE INTO map_type_day VALUES (?,?,?,?,?,?)", type_rows)
                o = data.get("overview") or {}
                cur.execute("INSERT OR REPLACE INTO map_day_overview VALUES (?,?,?,?,?,?)", (
                    d, o.get("统调机组(台)"), o.get("装机容量(MW)"), o.get("开机容量占比(%)"),
                    json.dumps(data.get("openCapacityCurve") or []), data.get("dataTime")))

        if d in st:
            data = load_json(st[d])
            if data:
                units, rows = data.get("units") or [], []
                for u in units:
                    cur.execute(
                        "INSERT OR REPLACE INTO unit VALUES (?,?,?,?,?,?)",
                        (u.get("plant"), u.get("region"), u.get("city"), u.get("unitName"),
                         u.get("capacity"), 1 if u.get("mustRun") else 0))
                    status = u.get("status") or []
                    on = sum(1 for s in status if s == "开机")
                    rows.append((d, u.get("plant"), u.get("unitName"), on))
                if not LEAN:
                    cur.executemany("INSERT OR REPLACE INTO unit_status_day VALUES (?,?,?,?)", rows)
                n_units += len(rows)
                curve = data.get("openCapacityCurve") or []
                axis = data.get("timeAxis") or []
                if not LEAN:
                    cur.executemany(
                        "INSERT OR REPLACE INTO unit_capacity_curve VALUES (?,?,?,?)",
                        [(d, i + 1, axis[i] if i < len(axis) else None, v) for i, v in enumerate(curve)])
                s = data.get("summary") or {}
                cur.execute("INSERT OR REPLACE INTO unit_day_summary VALUES (?,?,?,?,?,?,?,?)", (
                    d, s.get("开机台数"), s.get("必开机台数"), s.get("停机台数"),
                    s.get("全网装机容量"), s.get("开机容量"), s.get("开机容量占比"),
                    data.get("latestDataTime")))

        if d in nd:
            data = load_json(nd[d])
            if data:
                axis = data.get("timeAxis") or []
                for node in data.get("nodes") or []:
                    name = node.get("name")
                    voltage = node.get("voltage")
                    cur.execute("INSERT OR REPLACE INTO node VALUES (?,?,?,?,?,?)", (
                        name, voltage, node.get("city"), node.get("region"),
                        node.get("longitude") or node.get("lng"),
                        node.get("latitude") or node.get("lat")))
                    price = node.get("price") or {}
                    curve = (price.get("日前") if isinstance(price, dict) else None) \
                        or node.get("curve") or node.get("values") or []
                    cur.executemany(
                        "INSERT OR REPLACE INTO node_price VALUES (?,?,?,?)",
                        [(d, name, i + 1, v) for i, v in enumerate(curve)])
                    vals = [v for v in curve if isinstance(v, (int, float))]
                    if vals:
                        cur.execute("INSERT OR REPLACE INTO node_day_stat VALUES (?,?,?,?,?,?)", (
                            d, name, sum(vals) / len(vals), max(vals), min(vals),
                            1 if node.get("congested") else 0))

    # 月度四张表：只跑一次（全部月份）；瘦身模式跳过没有接口读取的三张
    for p in ([] if LEAN else sorted((root / "03_检修计划").glob("maintenance_*.json"))):
        data = load_json(p)
        if not data:
            continue
        m = data.get("month")
        cur.executemany("INSERT INTO maintenance VALUES (?,?,?,?,?,?,?,?,?)", [
            (m, r.get("序号"), r.get("申请单位"), r.get("设备名称"), r.get("检修等级"),
             r.get("容量(MW)"), r.get("申请开工时间"), r.get("申请完工时间"), r.get("工期(天)"))
            for r in data.get("list") or []])

    for p in ([] if LEAN else sorted((root / "04_必开必停").glob("mustrun_*.json"))):
        data = load_json(p)
        if not data:
            continue
        m = data.get("month")
        cur.executemany("INSERT INTO must_run VALUES (?,?,?,?,?,?,?)", [
            (m, r.get("日期"), r.get("机组编码"), r.get("机组名称"), r.get("机组容量(MW)"),
             r.get("状态"), r.get("原因"))
            for r in data.get("list") or []])

    for p in ([] if LEAN else sorted((root / "05_分区概况").glob("region_profile_*.json"))):
        data = load_json(p)
        if not data:
            continue
        m = data.get("month")
        cur.executemany("INSERT INTO region_profile VALUES (?,?,?,?,?,?,?,?,?,?,?)", [
            (m, r.get("region"), r.get("units"), r.get("openUnits"), r.get("shutUnits"),
             r.get("capacityMW"), r.get("openCapacityMW"), r.get("openRate"),
             r.get("loadShare"), r.get("avgLoadMW"), r.get("renewShare"))
            for r in data.get("regions") or []])

    for p in sorted((root / "07_节点月报").glob("node_month_*.json")):
        data = load_json(p)
        if not data:
            continue
        m = data.get("month")
        cur.executemany("INSERT INTO node_month VALUES (?,?,?,?,?,?,?,?,?,?)", [
            (m, r.get("name"), r.get("voltageLevel"), r.get("city"), r.get("avgPrice"),
             r.get("maxPrice"), r.get("minPrice"), r.get("congestedDays"),
             r.get("congestedHours"), r.get("rank"))
            for r in data.get("nodes") or []])

    conn.commit()
    return f"unit_status {n_units} 行" if not LEAN else "机组/节点（瘦身模式，跳过状态明细）"


# ------------------------------------------------------------------ 02 电价

def ingest_price(conn, days):
    root = DATA_ROOT / C02
    spot = dated_files(root / "01_现货出清", "spot")
    spread = dated_files(root / "04_现货价差", "spread")
    cur = conn.cursor()
    n_spot = n_spread = 0

    for d in days:
        if d in spot:
            data = load_json(spot[d])
            if data:
                axis = data.get("timeAxis96") or []
                rows = []
                for i, item in enumerate(data.get("detail96") or []):
                    for cat in data.get("categories") or ["全部类型", "新能源", "火电"]:
                        c = item.get(cat) or {}
                        rows.append((d, cat, "da", i + 1, axis[i] if i < len(axis) else None,
                                     c.get("日前电量"), c.get("日前电价")))
                        rows.append((d, cat, "rt", i + 1, axis[i] if i < len(axis) else None,
                                     c.get("实时电量"), c.get("实时电价")))
                cur.executemany("INSERT OR REPLACE INTO spot VALUES (?,?,?,?,?,?,?)", rows)
                n_spot += len(rows)

                srows = []
                for cat, s in (data.get("summary") or {}).items():
                    if not isinstance(s, dict):
                        continue
                    m, no, ev = s.get("早间") or {}, s.get("午间") or {}, s.get("晚间") or {}
                    srows.append((d, cat, s.get("日前电量"), s.get("日前加权均价"),
                                  s.get("实时电量"), s.get("实时加权均价"),
                                  m.get("电量"), m.get("电价"), no.get("电量"), no.get("电价"),
                                  ev.get("电量"), ev.get("电价")))
                cur.executemany("INSERT OR REPLACE INTO spot_day_summary VALUES (?,?,?,?,?,?,?,?,?,?,?,?)", srows)

        if d in spread:
            data = load_json(spread[d])
            if data:
                axis = data.get("timeAxis") or []
                rows = data.get("rows") or []
                cur.executemany("INSERT OR REPLACE INTO spot_spread VALUES (?,?,?,?,?)", [
                    (d, i + 1, axis[i] if i < len(axis) else None, r.get("spread"), r.get("cls"))
                    for i, r in enumerate(rows)])
                n_spread += len(rows)

    conn.commit()
    return f"spot {n_spot} 行, spread {n_spread} 行"


def ingest_price_month(conn):
    root = DATA_ROOT / C02
    cur = conn.cursor()
    for p in sorted((root / "01_现货出清").glob("spot_*.json")):
        pass  # 日文件已在 ingest_price 处理

    for p in sorted((root / "02_中长期交易行情").glob("trade_*.json")):
        data = load_json(p)
        if not data:
            continue
        m = data.get("month")
        types = data.get("periods") or []
        rows = []
        for item in (data.get("detail24") or data.get("detail") or []):
            for t in types:
                v = item.get(t) or {}
                if isinstance(v, dict):
                    rows.append((m, item.get("period"), t, v.get("成交量"), v.get("加权均价")))
        cur.executemany("INSERT INTO trade_month VALUES (?,?,?,?,?)", rows)
        s = data.get("summary") or {}
        mo, no, ev = s.get("早间") or {}, s.get("午间") or {}, s.get("晚间") or {}
        cur.execute("INSERT INTO trade_month_summary VALUES (?,?,?,?,?,?,?,?,?,?)", (
            m, "汇总数据", s.get("合计成交量"), s.get("加权均价"),
            mo.get("成交量"), mo.get("加权均价"), no.get("成交量"), no.get("加权均价"),
            ev.get("成交量"), ev.get("加权均价")))

    for p in sorted((root / "03_融合成交").glob("history_*.json")):
        data = load_json(p)
        if not data:
            continue
        m = data.get("month")
        cur.executemany("INSERT INTO fused_trade VALUES (?,?,?,?,?,?)", [
            (m, r.get("date"), r.get("volume"), r.get("high"), r.get("low"), r.get("weightedAvg"))
            for r in data.get("clearing") or []])

    # 现货价差：月度三类占比
    for p in sorted((root / "04_现货价差").glob("spread_*.json")):
        data = load_json(p)
        if not data:
            continue
    conn.commit()
    return "中长期 + 融合成交完成"


# ------------------------------------------------------------------ 03 供需

def ingest_supply(conn, days):
    root = DATA_ROOT / C03
    cur = conn.cursor()
    n_supply = n_block = n_weather = 0

    for d in days:
        for dt in ("日前", "实时"):
            p = root / "01_供需平衡" / f"supply_{d}_{dt}_96.json"
            data = load_json(p) if p.exists() else None
            if not data:
                continue
            axis = data.get("timeAxis") or []
            series = {s.get("key"): (s.get(dt) or []) for s in (data.get("series") or [])}
            cs = data.get("clearingSpace") or {}
            if isinstance(cs, dict):
                space = cs.get("actual") if dt == "实时" else cs.get("forecast")
                space = space or cs.get("actual") or cs.get("forecast") or []
            else:
                space = cs
            n = max(len(axis), len(space))
            rows = []
            for i in range(n):
                def get(key):
                    arr = series.get(key) or []
                    return arr[i] if i < len(arr) else None
                rows.append((d, dt, i + 1, axis[i] if i < len(axis) else None,
                             get("loadTieLine"), get("windTotal"), get("solarTotal"),
                             get("hydroTotal"), get("nonMarketFire"),
                             space[i] if i < len(space) else None))
            cur.executemany("INSERT OR REPLACE INTO supply VALUES (?,?,?,?,?,?,?,?,?,?)", rows)
            n_supply += len(rows)

            load = [v for v in (series.get("loadTieLine") or []) if isinstance(v, (int, float))]
            wind = [v for v in (series.get("windTotal") or []) if isinstance(v, (int, float))]
            solar = [v for v in (series.get("solarTotal") or []) if isinstance(v, (int, float))]
            renew_total = (sum(wind) + sum(solar)) if wind or solar else 0.0
            load_total = sum(load) or 0.0
            cur.execute("INSERT OR REPLACE INTO supply_day_summary VALUES (?,?,?,?,?,?,?,?)", (
                d, dt,
                max(load) if load else None,
                min(load) if load else None,
                (load_total / len(load)) if load else None,
                (load_total / (max(load) * len(load))) if load and max(load) else None,
                (renew_total / load_total * 100) if load_total else None,
                (sum(space) / len(space)) if space else None))

        p = root / "02_断面阻塞" / f"congestion_{d}.json"
        data = load_json(p) if p.exists() else None
        if data:
            cur.executemany("INSERT INTO congestion_section VALUES (?,?,?,?,?,?)", [
                (d, r.get("section"), r.get("blockCount"), r.get("blockHours"),
                 r.get("blockMWh"), r.get("maxSpread"))
                for r in data.get("blockSummary") or []])
            axis = data.get("timeAxis") or []
            curve = data.get("spreadCurve") or []
            cur.executemany("INSERT OR REPLACE INTO congestion_curve VALUES (?,?,?,?)", [
                (d, i + 1, axis[i] if i < len(axis) else None, v) for i, v in enumerate(curve)])
            cur.execute("INSERT OR REPLACE INTO congestion_day VALUES (?,?,?)", (
                d, data.get("blockedSectionCount"), data.get("totalBlockMWh")))
            n_block += 1

        p = root / "03_气象" / f"weather_{d}.json"
        data = load_json(p) if p.exists() else None
        if data:
            rows = []
            for city in data.get("cities") or []:
                for element in data.get("elements") or []:
                    arr = [v for v in (city.get(element) or []) if isinstance(v, (int, float))]
                    if not arr:
                        continue
                    rows.append((d, city.get("city"), city.get("region"), element,
                                 sum(arr) / len(arr), max(arr), min(arr)))
            cur.executemany("INSERT OR REPLACE INTO weather_day VALUES (?,?,?,?,?,?,?)", rows)
            n_weather += 1

        p = root / "05_用电负荷" / "03_汇总与档案" / f"usage_summary_{d}.json"
        data = load_json(p) if p.exists() else None
        if data:
            cur.execute("INSERT OR REPLACE INTO load_day VALUES (?,?,?,?,?,?)", (
                d, data.get("accountCount"), data.get("predTotalMWh"), data.get("actTotalMWh"),
                data.get("deviation"), data.get("deviationRate")))
            cur.executemany("INSERT INTO load_industry VALUES (?,?,?,?,?)", [
                (d, r.get("industry"), r.get("predMWh"), r.get("actMWh"), r.get("deviationRate"))
                for r in data.get("byIndustry") or []])

    conn.commit()
    return f"supply {n_supply} 行, 阻塞 {n_block} 天, 气象 {n_weather} 天"


def ingest_supply_month(conn):
    root = DATA_ROOT / C03
    cur = conn.cursor()
    for p in sorted((root / "06_月度统计").glob("supply_monthly_*.json")):
        data = load_json(p)
        if not data:
            continue
        cur.execute("INSERT INTO supply_month VALUES (?,?,?,?,?,?,?,?)", (
            data.get("month"), data.get("days"), data.get("peakLoadMW"), data.get("valleyLoadMW"),
            data.get("avgLoadMW"), data.get("renewMWh"), data.get("renewShare"),
            data.get("avgSpaceMW")))

    for p in sorted((root / "04_煤价").glob("coal_*.json")):
        data = load_json(p)
        if not data:
            continue
        m = data.get("month")
        cur.executemany("INSERT INTO coal_day VALUES (?,?,?,?)", [
            (m, r.get("date"), grade, r.get(grade))
            for r in data.get("daily") or []
            for grade in data.get("grades") or []])
        for idx in data.get("indices") or []:
            cur.executemany("INSERT INTO coal_index VALUES (?,?,?,?)", [
                (m, idx.get("name"), s.get("date"), s.get("value"))
                for s in idx.get("series") or []])
        port = data.get("port") or {}
        cur.executemany("INSERT INTO coal_port VALUES (?,?,?,?,?,?,?)", [
            (m, r.get("date"), r.get("stock"), r.get("inFlow"), r.get("outFlow"),
             r.get("anchorShip"), r.get("preArriveShip"))
            for r in port.get("daily") or []])
        plant = data.get("plant") or {}
        cur.executemany("INSERT INTO coal_plant VALUES (?,?,?,?,?)", [
            (m, r.get("date"), r.get("consumption"), r.get("stock"), r.get("availableDays"))
            for r in plant.get("daily") or []])
    conn.commit()
    return "供需月表 + 煤价完成"


# ------------------------------------------------------------------ 04 预测

def ingest_forecast(conn, days):
    root = DATA_ROOT / C04
    cur = conn.cursor()
    n = 0
    for d in days:
        p = root / "01_预测结果" / "多日" / f"forecast_multi_{d}.json"
        if not p.exists():
            p = root / "01_电价预测" / p.name
        data = load_json(p) if p.exists() else None
        if data:
            axis = data.get("timeAxis") or []
            price_type = data.get("priceType")
            rows = []
            for s in data.get("series") or []:
                for i, v in enumerate(s.get("values") or []):
                    rows.append((d, s.get("date"), price_type, i + 1,
                                 axis[i] if i < len(axis) else None, v))
            cur.executemany("INSERT INTO forecast_multi VALUES (?,?,?,?,?,?)", rows)
            cur.executemany("INSERT INTO forecast_multi_day VALUES (?,?,?,?,?,?,?,?,?)", [
                (d, r.get("日期"), r.get("类型"), r.get("早间均价"), r.get("午间均价"),
                 r.get("晚间均价"), r.get("最高价"), r.get("最低价"), r.get("算术均"))
                for r in data.get("listTable") or []])
            n += len(rows)

        p = root / "02_相似日" / f"similar_{d}.json"
        data = load_json(p) if p.exists() else None
        if data:
            cur.executemany("INSERT INTO similar_day VALUES (?,?,?,?,?,?,?,?)", [
                (d, r.get("排名"), r.get("日期"), r.get("总相似率"), r.get("负荷相似率"),
                 r.get("联络线相似率"), r.get("新能源相似率"), r.get("竞价空间相似率"))
                for r in data.get("ranking") or []])

    conn.commit()
    return f"多日预测 {n} 行"


def forecast_files(root, period, pattern):
    files = {p.name: p for p in (root / "01_电价预测").glob(pattern)}
    files.update({p.name: p for p in (root / "01_预测结果" / period).glob(pattern)})
    return [files[name] for name in sorted(files)]


def ingest_forecast_month(conn):
    root = DATA_ROOT / C04
    cur = conn.cursor()
    for p in forecast_files(root, "旬度", "forecast_ten_*.json"):
        data = load_json(p)
        if not data:
            continue
        rd = data.get("runDate")
        axis = data.get("timeAxis") or []
        rows = []
        for s in data.get("series") or []:
            for i, v in enumerate(s.get("values") or []):
                rows.append((rd, s.get("date"), i + 1, axis[i] if i < len(axis) else None, v))
        cur.executemany("INSERT INTO forecast_ten VALUES (?,?,?,?,?)", rows)
        cur.executemany("INSERT INTO forecast_ten_day VALUES (?,?,?,?,?,?)", [
            (rd, r.get("date"), r.get("early"), r.get("noon"), r.get("evening"), r.get("arithMean"))
            for r in data.get("rows") or []])

    for p in forecast_files(root, "月度", "forecast_month_*.json"):
        data = load_json(p)
        if not data:
            continue
        m = data.get("month")
        axis = data.get("timeAxis") or []
        rows = []
        for s in data.get("series") or []:
            for i, v in enumerate(s.get("values") or []):
                rows.append((m, s.get("date"), i + 1, axis[i] if i < len(axis) else None, v))
        cur.executemany("INSERT INTO forecast_month VALUES (?,?,?,?,?)", rows)
        cur.executemany("INSERT INTO forecast_month_day VALUES (?,?,?,?,?,?,?,?)", [
            (m, r.get("date"), r.get("arithMean"), r.get("early"), r.get("noon"),
             r.get("evening"), r.get("max"), r.get("min"))
            for r in data.get("rows") or []])

    for p in sorted((root / "03_月度分析报告").glob("report_*.json")):
        data = load_json(p)
        if not data:
            continue
        m = data.get("month")
        rows = []
        for r in data.get("dailyTable") or []:
            for key, v in r.items():
                if key == "date" or not isinstance(v, dict):
                    continue
                rows.append((m, r.get("date"), key, v.get("电量"), v.get("均价")))
        if not LEAN:
            cur.executemany("INSERT INTO report_month VALUES (?,?,?,?,?)", rows)
        for k, v in (data.get("monthlySummary") or {}).items():
            if isinstance(v, (int, float)):
                if not LEAN:
                    cur.execute("INSERT INTO report_month_summary VALUES (?,?,?)", (m, k, v))
    conn.commit()
    return "旬/月预测 + 报告完成"


# ------------------------------------------------------------------ 目录与日历

def ingest_catalog(conn):
    idx = DATA_ROOT.parent / "索引" / "index.json"
    if not idx.exists():
        return "无 index.json，跳过"
    data = json.loads(idx.read_text(encoding="utf-8"))
    cur = conn.cursor()
    cur.execute("DELETE FROM catalog")
    for cat in data.get("categories") or []:
        for sub in cat.get("subClasses") or []:
            cur.execute("INSERT INTO catalog VALUES (?,?,?,?,?,?,?,?,?,?,?)", (
                cat.get("code"), cat.get("name"), sub.get("subClass"), sub.get("module"),
                sub.get("dataClass"), sub.get("unit"), sub.get("granularity"),
                sub.get("files"), sub.get("sizeMB"), None, None))
    conn.commit()
    return f"catalog {len(data.get('categories') or [])} 类"


def fill_calendar(conn, days):
    cur = conn.cursor()
    rows = []
    for d in days:
        dt = datetime.strptime(d, "%Y-%m-%d").date()
        rows.append((d, dt.year, dt.month, dt.day, dt.isoweekday(), (dt.month - 1) // 3 + 1))
    cur.executemany("INSERT OR REPLACE INTO calendar VALUES (?,?,?,?,?,?)", rows)
    conn.commit()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--since", default="2020-01-01")
    ap.add_argument("--until", default="2026-12-31")
    ap.add_argument("--limit-days", type=int, default=0)
    ap.add_argument("--db", default=str(DB_PATH))
    ap.add_argument("--fresh", action="store_true", help="删库重建")
    ap.add_argument("--lean", action="store_true",
                    help="瘦身模式：跳过没有接口读取的表（状态明细/机组曲线/检修/必开必停/分区概况/月报）")
    ap.add_argument("--prune", action="store_true",
                    help="建完后 DROP 上述表并 VACUUM（用于已建好的老库）")
    global LEAN
    args = ap.parse_args()
    LEAN = bool(args.lean)

    db = Path(args.db)
    if args.fresh and db.exists():
        for suffix in ("", "-wal", "-shm"):
            p = Path(str(db) + suffix)
            if p.exists():
                p.unlink()
    db.parent.mkdir(parents=True, exist_ok=True)

    days = days_range(args.since, args.until)
    if args.limit_days:
        days = days[: args.limit_days]

    conn = sqlite3.connect(db)
    conn.executescript(SCHEMA.read_text(encoding="utf-8"))

    t0 = time.time()
    started = datetime.now().isoformat(timespec="seconds")
    log(f"[etl] 数据根目录 {DATA_ROOT}")
    log(f"[etl] 目标库 {db}")
    log(f"[etl] 日期 {days[0]} ~ {days[-1]}（{len(days)} 天）")

    fill_calendar(conn, days)
    log(f"[etl] 日历 {len(days)} 天")

    log("[etl] 01 地图 ...")
    log("      " + ingest_map(conn, days))
    log("[etl] 02 电价 ...")
    log("      " + ingest_price(conn, days))
    log("      " + ingest_price_month(conn))
    log("[etl] 03 供需 ...")
    log("      " + ingest_supply(conn, days))
    log("      " + ingest_supply_month(conn))
    log("[etl] 04 预测 ...")
    log("      " + ingest_forecast(conn, days))
    log("      " + ingest_forecast_month(conn))
    log("[etl] 目录 ...")
    log("      " + ingest_catalog(conn))

    cur = conn.cursor()
    cur.execute("INSERT INTO etl_run (started_at, finished_at, source_root, date_from, date_to, days, note)"
                " VALUES (?,?,?,?,?,?,?)",
                (started, datetime.now().isoformat(timespec="seconds"), str(DATA_ROOT),
                 days[0], days[-1], len(days), f"{len(BAD)} 个坏文件"))
    conn.commit()

    tables = [r[0] for r in cur.execute(
        "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name")]
    log("[etl] 行数统计")
    for t in tables:
        n = cur.execute(f"SELECT COUNT(*) FROM {t}").fetchone()[0]
        if n:
            log(f"      {t:<24} {n:>10,}")
    if args.prune or LEAN:
        log("[etl] 瘦身：DROP 无接口读取的表并 VACUUM ...")
        for t in LEAN_TABLES:
            cur.execute(f"DROP TABLE IF EXISTS {t}")
        conn.commit()
        conn.execute("VACUUM")
        conn.commit()

    if BAD:
        log(f"[etl] 坏文件 {len(BAD)} 个，前 5 条：")
        for p, e in BAD[:5]:
            log(f"      {p} -> {e}")
    log(f"[etl] 完成，用时 {time.time() - t0:.1f}s，库大小 {db.stat().st_size / 1024 / 1024:.1f} MB")
    conn.close()


if __name__ == "__main__":
    main()