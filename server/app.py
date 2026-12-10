#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""PowerInsight 本地数据服务（零第三方依赖，只用标准库）。

    python3 server/app.py                # 默认 0.0.0.0:1881
    PI_DB=... PI_PORT=1881 python3 server/app.py

为什么不用 FastAPI/Flask：本项目要求"本地跑、不装额外环境"。
SQLite 只读 + JSON 输出，标准库 http.server 足够，且换台电脑也能起来。
"""
import argparse
import hashlib
import hmac
import json
import os
import secrets
import sqlite3
import sys
import threading
import time
from datetime import datetime, date, timedelta
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

HOME = Path.home()
DB_PATH = Path(os.environ.get("PI_DB", HOME / "PowerInsightData" / "powerinsight.db"))
PORT = int(os.environ.get("PI_PORT", "1881"))
TOKEN_TTL = 7 * 24 * 3600
ADMIN_USER = os.environ.get("PI_ADMIN_USER", "张宝琦")


def canon_user(name):
    """`admin` 是历史别名，统一映射到正式管理员名。"""
    name = (name or "").strip()
    return ADMIN_USER if name == "admin" else name

_ROOT = Path(__file__).resolve().parent.parent
# 仓库布局：根/web；release 布局：server/app.py 与 index.html 同级目录
WEB_DIR = _ROOT / "web" if (_ROOT / "web" / "index.html").exists() else _ROOT
MIME = {
    ".html": "text/html; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".ico": "image/x-icon",
    ".woff2": "font/woff2",
}
ALLOW_REGISTER = os.environ.get("PI_ALLOW_REGISTER", "1") != "0"


_local = threading.local()


def conn():
    """每个线程一个连接（sqlite3 连接不能跨线程共享）。"""
    c = getattr(_local, "c", None)
    if c is None:
        c = sqlite3.connect(f"file:{DB_PATH}?mode=ro", uri=True, check_same_thread=False)
        c.row_factory = sqlite3.Row
        _local.c = c
    return c


class ApiError(Exception):
    def __init__(self, status, code, message):
        super().__init__(message)
        self.status, self.code, self.message = status, code, message


def q(sql, args=()):
    return conn().execute(sql, args).fetchall()


def one(sql, args=()):
    row = conn().execute(sql, args).fetchone()
    return row


def need_date(p, name="date", default=None):
    v = p.get(name) or default
    if not v:
        raise ApiError(400, "INVALID_PARAM", f"缺少参数 {name}")
    try:
        datetime.strptime(v, "%Y-%m-%d")
    except ValueError:
        raise ApiError(400, "INVALID_PARAM", f"{name} 必须是 YYYY-MM-DD")
    return v


# ---------------------------------------------------------------- 认证
# 账号存在库里的 app_user（服务本身用只读连接，写账号时临时开可写连接）；
# 会话存在 app_session，token 落库，服务重启后仍然有效。

def rw():
    c = sqlite3.connect(DB_PATH, timeout=5)
    c.row_factory = sqlite3.Row
    return c


def ensure_user_table(path):
    """建/升级账号与会话表，并种一个默认管理员（服务本身是只读的）。"""
    c = sqlite3.connect(path)
    c.execute("""CREATE TABLE IF NOT EXISTS app_user (
        username TEXT PRIMARY KEY, salt TEXT, pwd_hash TEXT,
        display_name TEXT, created_at TEXT, last_login TEXT)""")
    cols = {r[1] for r in c.execute("PRAGMA table_info(app_user)")}
    for name, ddl in (("role", "TEXT DEFAULT 'viewer'"),
                      ("status", "TEXT DEFAULT 'active'")):
        if name not in cols:
            c.execute(f"ALTER TABLE app_user ADD COLUMN {name} {ddl}")
    c.execute("""CREATE TABLE IF NOT EXISTS app_session (
        token TEXT PRIMARY KEY, username TEXT, created_at INTEGER, expires_at INTEGER)""")
    c.execute("DELETE FROM app_session WHERE expires_at < ?", (int(time.time()),))
    row = c.execute("SELECT COUNT(*) FROM app_user").fetchone()[0]
    if not row:
        salt = secrets.token_hex(8)
        pwd = os.environ.get("PI_ADMIN_PASSWORD", "Frozen ELSA 122159")
        admin_name = ADMIN_USER
        h = hashlib.pbkdf2_hmac("sha256", pwd.encode(), salt.encode(), 200_000).hex()
        c.execute("""INSERT INTO app_user
                     (username, salt, pwd_hash, display_name, created_at, last_login, role, status)
                     VALUES (?,?,?,?,?,?,?,?)""",
                  (admin_name, salt, h, "张宝琦", datetime.now().isoformat(timespec="seconds"),
                   None, "admin", "active"))
        print(f"[server] 已建默认账号 {admin_name}（密码见 PI_ADMIN_PASSWORD 或内置默认）")
    else:
        # 老库把 admin 迁成正式管理员名（会话表一起改，登录态不丢）
        has_cn = c.execute("SELECT COUNT(*) FROM app_user WHERE username=?",
                           ("张宝琦",)).fetchone()[0]
        if has_cn == 0 and c.execute("SELECT COUNT(*) FROM app_user WHERE username='admin'").fetchone()[0]:
            c.execute("UPDATE app_user SET username=? WHERE username='admin'", ("张宝琦",))
            c.execute("UPDATE app_session SET username=? WHERE username='admin'", ("张宝琦",))
        c.execute("UPDATE app_user SET role='admin', status='active', display_name='张宝琦'"
                  " WHERE username IN ('张宝琦','admin')")
    c.commit()
    c.close()


def hash_pwd(salt, pwd):
    return hashlib.pbkdf2_hmac("sha256", pwd.encode(), salt.encode(), 200_000).hex()


def user_public(row):
    return {"username": row["username"], "displayName": row["display_name"],
            "role": row["role"] or "viewer"}


def issue_token(username):
    token = secrets.token_hex(24)
    exp = int(time.time()) + TOKEN_TTL
    c = rw()
    c.execute("INSERT INTO app_session (token, username, created_at, expires_at) VALUES (?,?,?,?)",
              (token, username, int(time.time()), exp))
    c.commit()
    c.close()
    return token, exp


def session_user(token):
    if not token:
        return None
    c = rw()
    row = c.execute("""SELECT u.* FROM app_session s JOIN app_user u ON u.username = s.username
                       WHERE s.token=? AND s.expires_at > ?""", (token, int(time.time()))).fetchone()
    c.close()
    return row


def token_of(handler, body=None):
    auth = handler.headers.get("Authorization") or ""
    if auth.lower().startswith("bearer "):
        return auth[7:].strip()
    if body and body.get("token"):
        return str(body["token"])
    return ""


def check_register(body):
    username = (body.get("username") or "").strip()
    password = body.get("password") or ""
    display = (body.get("displayName") or "").strip() or username
    if not (3 <= len(username) <= 20) or not all(ch.isalnum() or ch == "_" for ch in username):
        raise ApiError(400, "INVALID_PARAM", "账号需 3~20 位字母、数字或下划线")
    if len(password) < 8:
        raise ApiError(400, "INVALID_PARAM", "密码至少 8 位")
    if len(display) > 20:
        raise ApiError(400, "INVALID_PARAM", "显示名不超过 20 个字")
    return username, password, display


def do_login(body):
    username = canon_user(body.get("username"))
    password = body.get("password") or ""
    c = rw()
    row = c.execute("SELECT * FROM app_user WHERE username=?", (username,)).fetchone()
    if not row or not hmac.compare_digest(hash_pwd(row["salt"], password), row["pwd_hash"]):
        c.close()
        raise ApiError(401, "AUTH_FAILED", "账号或密码不正确")
    if (row["status"] or "active") != "active":
        c.close()
        raise ApiError(403, "ACCOUNT_DISABLED", "账号已被停用，请联系管理员")
    c.execute("UPDATE app_user SET last_login=? WHERE username=?",
              (datetime.now().isoformat(timespec="seconds"), username))
    c.commit()
    row = c.execute("SELECT * FROM app_user WHERE username=?", (username,)).fetchone()
    c.close()
    token, exp = issue_token(username)
    return {"success": True, "token": token, "expiresAt": exp, "user": user_public(row)}


def do_register(body):
    if not ALLOW_REGISTER:
        raise ApiError(403, "REGISTER_CLOSED", "本机已关闭注册（PI_ALLOW_REGISTER=0）")
    username, password, display = check_register(body)
    salt = secrets.token_hex(8)
    c = rw()
    if c.execute("SELECT 1 FROM app_user WHERE username=?", (username,)).fetchone():
        c.close()
        raise ApiError(409, "USER_EXISTS", "这个账号已被注册")
    c.execute("""INSERT INTO app_user
                 (username, salt, pwd_hash, display_name, created_at, last_login, role, status)
                 VALUES (?,?,?,?,?,?,?,?)""",
              (username, salt, hash_pwd(salt, password), display,
               datetime.now().isoformat(timespec="seconds"), None, "viewer", "active"))
    c.commit()
    row = c.execute("SELECT * FROM app_user WHERE username=?", (username,)).fetchone()
    c.close()
    token, exp = issue_token(username)
    return {"success": True, "token": token, "expiresAt": exp, "user": user_public(row)}


def do_change_password(body, handler):
    row = session_user(token_of(handler, body))
    if not row:
        raise ApiError(401, "AUTH_REQUIRED", "请先登录")
    old = body.get("oldPassword") or ""
    new = body.get("newPassword") or ""
    if not hmac.compare_digest(hash_pwd(row["salt"], old), row["pwd_hash"]):
        raise ApiError(401, "AUTH_FAILED", "原密码不正确")
    if len(new) < 8:
        raise ApiError(400, "INVALID_PARAM", "新密码至少 8 位")
    salt = secrets.token_hex(8)
    c = rw()
    c.execute("UPDATE app_user SET salt=?, pwd_hash=? WHERE username=?",
              (salt, hash_pwd(salt, new), row["username"]))
    c.execute("DELETE FROM app_session WHERE username=?", (row["username"],))
    c.commit()
    c.close()
    token, exp = issue_token(row["username"])
    return {"success": True, "token": token, "expiresAt": exp, "message": "密码已更新，其他设备已失效"}


# ---------------------------------------------------------------- 业务查询

def api_health(p):
    cal = one("SELECT MIN(date), MAX(date), COUNT(*) FROM calendar")
    ready = DB_PATH.exists()
    return {
        "success": True,
        "time": datetime.now().isoformat(timespec="seconds"),
        "database": str(DB_PATH),
        "ready": ready,
        "dateFrom": cal[0] if cal else None,
        "dateTo": cal[1] if cal else None,
        "days": cal[2] if cal else 0,
        "sizeMb": round(DB_PATH.stat().st_size / 1024 / 1024, 1) if ready else None,
        "source": "datasets_四类（仿真数据）",
    }


def api_catalog(p):
    rows = q("SELECT * FROM catalog ORDER BY category, sub_class")
    cats = {}
    for r in rows:
        c = cats.setdefault(r["category"], {
            "code": r["category"], "name": r["category_name"], "subClasses": []})
        c["subClasses"].append({
            "subClass": r["sub_class"], "module": r["module"], "dataClass": r["data_class"],
            "unit": r["unit"], "granularity": r["granularity"], "files": r["files"],
        })
    return {"success": True, "categories": list(cats.values())}


def api_days(p):
    year = p.get("year")
    if year:
        rows = q("SELECT date FROM calendar WHERE year=? ORDER BY date", (int(year),))
    else:
        rows = q("SELECT date FROM calendar ORDER BY date")
    return {"success": True, "dates": [r["date"] for r in rows]}


def api_day(p):
    d = need_date(p)
    cal = one("SELECT * FROM calendar WHERE date=?", (d,))
    if not cal:
        raise ApiError(404, "NO_DATA", f"库里没有 {d} 这一天")
    unit = one("SELECT * FROM unit_day_summary WHERE date=?", (d,))
    spot = one("SELECT * FROM spot_day_summary WHERE date=? AND category='全部类型'", (d,))
    sup = one("SELECT * FROM supply_day_summary WHERE date=? AND data_type='日前'", (d,))
    block = one("SELECT * FROM congestion_day WHERE date=?", (d,))
    load = one("SELECT * FROM load_day WHERE date=?", (d,))
    return {
        "success": True, "date": d,
        "weekday": cal["weekday"],
        "units": dict(unit) if unit else None,
        "spot": dict(spot) if spot else None,
        "supply": dict(sup) if sup else None,
        "congestion": dict(block) if block else None,
        "load": dict(load) if load else None,
    }


def api_map_overview(p):
    d = need_date(p)
    ov = one("SELECT * FROM map_day_overview WHERE date=?", (d,))
    if not ov:
        raise ApiError(404, "NO_DATA", f"没有 {d} 的机组分布")
    cities = q("SELECT * FROM map_city_day WHERE date=? ORDER BY capacity_mw DESC", (d,))
    groups = q("SELECT * FROM map_group_day WHERE date=? ORDER BY capacity_mw DESC", (d,))
    types = q("SELECT * FROM map_type_day WHERE date=? ORDER BY capacity_mw DESC", (d,))
    stat = one("SELECT * FROM node_day_stat WHERE date=? ORDER BY avg_price DESC LIMIT 1", (d,))
    low = one("SELECT * FROM node_day_stat WHERE date=? ORDER BY avg_price ASC LIMIT 1", (d,))
    return {
        "success": True, "date": d,
        "overview": {
            "totalUnits": ov["total_units"],
            "totalCapacityMw": ov["total_capacity_mw"],
            "openRatio": ov["open_capacity_ratio"],
            "openCapacityCurve": json.loads(ov["open_capacity_curve"] or "[]"),
            "dataTime": ov["data_time"],
            "maxNode": stat["node"] if stat else None,
            "maxNodePrice": round(stat["avg_price"], 2) if stat else None,
            "minNode": low["node"] if low else None,
            "minNodePrice": round(low["avg_price"], 2) if low else None,
        },
        "cities": [dict(r) for r in cities],
        "groups": [dict(r) for r in groups],
        "types": [dict(r) for r in types],
    }


def api_map_nodes(p):
    d = need_date(p)
    nodes = q("""SELECT n.name, n.voltage, n.city, n.region, n.lng, n.lat,
                        s.avg_price, s.max_price, s.min_price, s.congested
                 FROM node n LEFT JOIN node_day_stat s ON s.node = n.name AND s.date = ?
                 ORDER BY s.avg_price DESC""", (d,))
    if not nodes:
        raise ApiError(404, "NO_DATA", f"没有 {d} 的节点电价")
    return {"success": True, "date": d, "count": len(nodes),
            "nodes": [dict(r) for r in nodes]}


def api_node_curve(p):
    d = need_date(p)
    name = p.get("node")
    if not name:
        raise ApiError(400, "INVALID_PARAM", "缺少参数 node")
    rows = q("SELECT point, price FROM node_price WHERE date=? AND node=? ORDER BY point", (d, name))
    if not rows:
        raise ApiError(404, "NO_DATA", f"没有 {d} {name} 的曲线")
    return {"success": True, "date": d, "node": name, "unit": "元/MWh",
            "series": [{"point": r["point"], "price": r["price"]} for r in rows]}


def downsample(values, points):
    values = [v for v in values if isinstance(v, (int, float))]
    if points == 96 or not values:
        return values
    step = 96 // points
    return [round(sum(values[i:i + step]) / len(values[i:i + step]), 2)
            for i in range(0, len(values), step)]


def api_price_spot(p):
    d = need_date(p)
    points = int(p.get("points") or 96)
    if points not in (24, 96):
        raise ApiError(400, "INVALID_PARAM", "points 只允许 24 或 96")
    summary = one("SELECT * FROM spot_day_summary WHERE date=? AND category='全部类型'", (d,))
    if not summary:
        raise ApiError(404, "NO_DATA", f"没有 {d} 的现货出清")
    out = {}
    for cat in ("全部类型", "新能源", "火电"):
        for dt in ("da", "rt"):
            rows = q("""SELECT point, time, price FROM spot
                        WHERE date=? AND category=? AND data_type=? ORDER BY point""", (d, cat, dt))
            if not rows:
                continue
            out.setdefault(cat, {})[dt] = {
                "times": [r["time"] for r in rows][::(96 // points)],
                "values": downsample([r["price"] for r in rows], points),
            }
    cats = q("""SELECT category, da_energy, da_price, rt_energy, rt_price,
                       morning_price, noon_price, evening_price
                FROM spot_day_summary WHERE date=?""", (d,))
    return {"success": True, "date": d, "points": points, "unit": "元/MWh",
            "series": out, "summary": [dict(r) for r in cats]}


def api_price_spread(p):
    d = need_date(p)
    rows = q("SELECT point, time, spread, cls FROM spot_spread WHERE date=? ORDER BY point", (d,))
    if not rows:
        raise ApiError(404, "NO_DATA", f"没有 {d} 的价差")
    pos = sum(1 for r in rows if (r["spread"] or 0) > 0)
    neg = sum(1 for r in rows if (r["spread"] or 0) < 0)
    return {"success": True, "date": d, "unit": "元/MWh",
            "series": [dict(r) for r in rows],
            "stats": {"positive": pos, "negative": neg, "zero": len(rows) - pos - neg,
                      "max": max(r["spread"] or 0 for r in rows),
                      "min": min(r["spread"] or 0 for r in rows)}}


def api_price_trade(p):
    month = p.get("month")
    if not month:
        raise ApiError(400, "INVALID_PARAM", "缺少参数 month（YYYY-MM）")
    rows = q("""SELECT period, trade_type, volume, price FROM trade_month
                WHERE month=? AND trade_type='汇总数据' ORDER BY rowid""", (month,))
    s = one("SELECT * FROM trade_month_summary WHERE month=?", (month,))
    fused = q("SELECT date, volume, weighted_avg FROM fused_trade WHERE month=? ORDER BY date", (month,))
    return {"success": True, "month": month,
            "periods": [dict(r) for r in rows], "summary": dict(s) if s else None,
            "fused": [dict(r) for r in fused]}


def api_supply(p):
    d = need_date(p)
    dt = p.get("dataType") or "日前"
    points = int(p.get("points") or 96)
    if points not in (24, 96):
        raise ApiError(400, "INVALID_PARAM", "points 只允许 24 或 96")
    rows = q("SELECT * FROM supply WHERE date=? AND data_type=? ORDER BY point", (d, dt))
    if not rows:
        raise ApiError(404, "NO_DATA", f"没有 {d} {dt} 的供需数据")
    keys = [("load", "load_tie_line"), ("wind", "wind_total"), ("solar", "solar_total"),
            ("hydro", "hydro_total"), ("nonMarketFire", "non_market_fire"),
            ("clearingSpace", "clearing_space")]
    series = {k: downsample([r[col] for r in rows], points) for k, col in keys}
    s = one("SELECT * FROM supply_day_summary WHERE date=? AND data_type=?", (d, dt))
    block = one("SELECT * FROM congestion_day WHERE date=?", (d,))
    return {"success": True, "date": d, "dataType": dt, "points": points, "unit": "MW",
            "times": [r["time"] for r in rows][::(96 // points)],
            "series": series, "stats": dict(s) if s else None,
            "congestion": dict(block) if block else None}


def api_congestion_detail(p):
    d = need_date(p)
    sections = q("""SELECT section, block_count, block_hours, block_mwh, max_spread
                    FROM congestion_section WHERE date=? ORDER BY block_mwh DESC""", (d,))
    curve = q("SELECT point, time, spread FROM congestion_curve WHERE date=? ORDER BY point", (d,))
    day = one("SELECT * FROM congestion_day WHERE date=?", (d,))
    return {"success": True, "date": d, "day": dict(day) if day else None,
            "sections": [dict(r) for r in sections], "curve": [dict(r) for r in curve]}


def api_weather(p):
    d = need_date(p)
    rows = q("""SELECT city, region, element, avg_value, max_value, min_value
                FROM weather_day WHERE date=? ORDER BY region, city""", (d,))
    if not rows:
        raise ApiError(404, "NO_DATA", f"没有 {d} 的气象数据")
    return {"success": True, "date": d, "cities": [dict(r) for r in rows]}


def api_load(p):
    d = need_date(p)
    day = one("SELECT * FROM load_day WHERE date=?", (d,))
    if not day:
        raise ApiError(404, "NO_DATA", f"没有 {d} 的用电数据")
    ind = q("SELECT * FROM load_industry WHERE date=? ORDER BY act_mwh DESC", (d,))
    return {"success": True, "date": d, "day": dict(day),
            "industries": [dict(r) for r in ind]}


def api_forecast_multi(p):
    run = p.get("runDate")
    if run and not one("SELECT 1 FROM forecast_multi WHERE run_date=? LIMIT 1", (run,)):
        run = None
    if not run:
        row = one("SELECT MAX(run_date) FROM forecast_multi")
        run = row[0] if row else None
    if not run:
        raise ApiError(404, "NO_DATA", "库里没有多日预测")
    days = q("""SELECT target_date, point, time, value FROM forecast_multi
                WHERE run_date=? ORDER BY target_date, point""", (run,))
    if not days:
        raise ApiError(404, "NO_DATA", f"没有 {run} 的多日预测")
    table = q("SELECT * FROM forecast_multi_day WHERE run_date=? ORDER BY target_date", (run,))
    grouped = {}
    for r in days:
        g = grouped.setdefault(r["target_date"], {"values": [], "times": []})
        g["values"].append(r["value"])
        g["times"].append(r["time"])
    return {"success": True, "runDate": run, "unit": "元/MWh", "pointSize": 96,
            "priceType": "日前", "days": [dict(r) for r in table],
            "series": [{"date": k, "values": v["values"]} for k, v in grouped.items()]}


def api_forecast_ten(p):
    run = p.get("runDate")
    if not run:
        row = one("SELECT MAX(run_date) FROM forecast_ten")
        run = row[0] if row else None
    if not run:
        raise ApiError(404, "NO_DATA", "库里没有旬度预测")
    rows = q("""SELECT target_date, point, time, value FROM forecast_ten
                WHERE run_date=? ORDER BY target_date, point""", (run,))
    if not rows:
        raise ApiError(404, "NO_DATA", f"没有 {run} 的旬度预测")
    days = q("SELECT * FROM forecast_ten_day WHERE run_date=? ORDER BY target_date", (run,))
    grouped = {}
    for r in rows:
        grouped.setdefault(r["target_date"], []).append(r["value"])
    return {"success": True, "runDate": run, "pointSize": 24, "unit": "元/MWh",
            "days": [dict(r) for r in days],
            "series": [{"date": k, "values": v} for k, v in grouped.items()]}


def api_forecast_month(p):
    month = p.get("month")
    if not month:
        row = one("SELECT MAX(month) FROM forecast_month")
        month = row[0] if row else None
    if not month:
        raise ApiError(404, "NO_DATA", "库里没有月度预测")
    rows = q("""SELECT target_date, point, value FROM forecast_month
                WHERE month=? ORDER BY target_date, point""", (month,))
    if not rows:
        raise ApiError(404, "NO_DATA", f"没有 {month} 的月度预测")
    grouped = {}
    for r in rows:
        grouped.setdefault(r["target_date"], []).append(r["value"])
    days = q("SELECT * FROM forecast_month_day WHERE month=? ORDER BY target_date", (month,))
    return {"success": True, "month": month, "pointSize": 24, "unit": "元/MWh",
            "days": [dict(r) for r in days],
            "series": [{"date": k, "values": v} for k, v in grouped.items()]}


def api_forecast_similar(p):
    run = p.get("runDate")
    if not run:
        row = one("SELECT MAX(run_date) FROM similar_day")
        run = row[0] if row else None
    if not run:
        raise ApiError(404, "NO_DATA", "库里没有相似日")
    rows = q("SELECT * FROM similar_day WHERE run_date=? ORDER BY rank", (run,))
    if not rows:
        raise ApiError(404, "NO_DATA", f"没有 {run} 的相似日")
    return {"success": True, "runDate": run, "ranking": [dict(r) for r in rows]}


def api_month_supply(p):
    rows = q("SELECT * FROM supply_month ORDER BY month")
    return {"success": True, "months": [dict(r) for r in rows]}


def api_month_node(p):
    month = p.get("month")
    rows = q("SELECT * FROM node_month WHERE month=? ORDER BY rank", (month,))
    return {"success": True, "month": month, "nodes": [dict(r) for r in rows]}


def api_month_coal(p):
    month = p.get("month")
    if not month:
        row = one("SELECT MAX(month) FROM coal_day")
        month = row[0] if row else None
    rows = q("SELECT * FROM coal_day WHERE month=? ORDER BY date", (month,))
    idx = q("SELECT * FROM coal_index WHERE month=? ORDER BY name, date", (month,))
    port = q("SELECT * FROM coal_port WHERE month=? ORDER BY date", (month,))
    plant = q("SELECT * FROM coal_plant WHERE month=? ORDER BY date", (month,))
    return {"success": True, "month": month, "daily": [dict(r) for r in rows],
            "indices": [dict(r) for r in idx], "port": [dict(r) for r in port],
            "plant": [dict(r) for r in plant]}



def api_node_heat(p):
    """节点 × 时点电价矩阵（地图页/电价页热力图用）。"""
    d = need_date(p)
    rows = q("SELECT node, point, price FROM node_price WHERE date=? ORDER BY node", (d,))
    if not rows:
        raise ApiError(404, "NO_DATA", f"没有 {d} 的节点电价")
    stat = q("SELECT node, avg_price, congested FROM node_day_stat WHERE date=? "
             "ORDER BY avg_price DESC", (d,))
    names = [r["node"] for r in stat if any(x["node"] == r["node"] for x in rows[:1])]
    # 按 node_day_stat 排序，保证"最贵的在最上面"
    order = [r["node"] for r in stat]
    grid_map = {}
    for r in rows:
        grid_map.setdefault(r["node"], {})[r["point"]] = r["price"]
    order = [n for n in order if n in grid_map] or list(grid_map)
    grid = [[grid_map[n].get(i) for i in range(1, 97)] for n in order]
    return {"success": True, "date": d, "unit": "元/MWh", "nodes": order,
            "times": ["%02d:%02d" % ((i - 1) // 4, ((i - 1) % 4) * 15) for i in range(1, 97)],
            "grid": grid}


def api_forecast_accuracy(p):
    """预测 vs 实际：只在目标日已经有真实日前电价时算 MAPE / 偏差。"""
    run = p.get("runDate")
    if not run:
        row = one("SELECT MAX(run_date) AS r FROM forecast_multi")
        run = row["r"] if row else None
    if not run:
        raise ApiError(404, "NO_DATA", "库里没有预测结果")
    rows = q("SELECT target_date, point, value, price_type FROM forecast_multi "
             "WHERE run_date=? ORDER BY target_date, point", (run,))
    if not rows:
        raise ApiError(404, "NO_DATA", f"没有运行日 {run} 的预测")
    last = one("SELECT MAX(date) AS d FROM spot")["d"]
    days = []
    for td in sorted({r["target_date"] for r in rows}):
        if td > last:
            days.append({"date": td, "status": "未到日", "mape": None, "bias": None})
            continue
        pred = [r["value"] for r in rows if r["target_date"] == td and r["price_type"] in ("日前电价", "日前")]
        act_rows = q("SELECT point, price FROM spot WHERE date=? AND category='全部类型' "
                     "AND data_type='da' ORDER BY point", (td,))
        act = [r["price"] for r in act_rows]
        if not pred or not act:
            days.append({"date": td, "status": "缺数据", "mape": None, "bias": None})
            continue
        n = min(len(pred), len(act))
        pairs = [(pred[i], act[i]) for i in range(n) if act[i] not in (None, 0)]
        if not pairs:
            days.append({"date": td, "status": "缺数据", "mape": None, "bias": None})
            continue
        mape = sum(abs(pp - aa) / abs(aa) for pp, aa in pairs) / len(pairs) * 100
        bias = sum(pp - aa for pp, aa in pairs) / len(pairs)
        days.append({"date": td, "status": "可评估", "mape": round(mape, 2),
                     "bias": round(bias, 1),
                     "predAvg": round(sum(pp for pp, _ in pairs) / len(pairs), 1),
                     "actAvg": round(sum(aa for _, aa in pairs) / len(pairs), 1)})
    return {"success": True, "runDate": run, "days": days}


def api_report_daily(p):
    """当日六组指标，供「导出日报」用，口径与各页面一致。"""
    d = need_date(p)
    spot = one("SELECT * FROM spot_day_summary WHERE date=? AND category='全部类型'", (d,))
    sup = one("SELECT * FROM supply_day_summary WHERE date=? AND data_type='日前'", (d,))
    cg = one("SELECT * FROM congestion_day WHERE date=?", (d,))
    ld = one("SELECT * FROM load_day WHERE date=?", (d,))
    mp = one("SELECT node, avg_price FROM node_day_stat WHERE date=? ORDER BY avg_price DESC", (d,))
    tp = one("SELECT node, avg_price FROM node_day_stat WHERE date=? ORDER BY avg_price ASC", (d,))
    ok = one("SELECT COUNT(*) AS n FROM spot WHERE date=?", (d,))
    return {"success": True, "date": d,
            "spot": dict(spot) if spot else None,
            "supply": dict(sup) if sup else None,
            "congestion": dict(cg) if cg else None,
            "load": dict(ld) if ld else None,
            "nodeHigh": dict(mp) if mp else None,
            "nodeLow": dict(tp) if tp else None,
            "hasData": bool(ok and ok["n"])}



ROUTES = {
    "/api/health": api_health,
    "/api/meta/catalog": api_catalog,
    "/api/meta/dates": api_days,
    "/api/meta/day": api_day,
    "/api/map/overview": api_map_overview,
    "/api/map/nodes": api_map_nodes,
    "/api/map/node/curve": api_node_curve,
    "/api/price/spot": api_price_spot,
    "/api/price/spread": api_price_spread,
    "/api/price/trade": api_price_trade,
    "/api/supply/overview": api_supply,
    "/api/supply/congestion": api_congestion_detail,
    "/api/supply/weather": api_weather,
    "/api/supply/load": api_load,
    "/api/forecast/multi": api_forecast_multi,
    "/api/forecast/ten": api_forecast_ten,
    "/api/forecast/month": api_forecast_month,
    "/api/forecast/similar": api_forecast_similar,
    "/api/month/supply": api_month_supply,
    "/api/month/node": api_month_node,
    "/api/month/coal": api_month_coal,
    "/api/node/heat": api_node_heat,
    "/api/forecast/accuracy": api_forecast_accuracy,
    "/api/report/daily": api_report_daily,
}


class Handler(BaseHTTPRequestHandler):
    server_version = "PowerInsight/2.0"

    def log_message(self, fmt, *args):
        sys.stderr.write("  %s %s\n" % (self.address_string(), fmt % args))

    def _send(self, status, payload):
        body = json.dumps(payload, ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        self._send(200, {"success": True})

    # ---------------------------------------------------------- 静态文件（Web 版）
    def _static(self, path):
        if not WEB_DIR.exists():
            return self._send(404, {"success": False, "error": {
                "code": "NOT_FOUND", "message": "没有 web/ 目录，Web 版未部署"}})
        rel = "index.html" if path in ("/", "/index.html") else path.lstrip("/")
        # 简单的目录穿越防护
        target = (WEB_DIR / rel).resolve()
        if not str(target).startswith(str(WEB_DIR.resolve())) or not target.is_file():
            return self._send(404, {"success": False, "error": {
                "code": "NOT_FOUND", "message": f"找不到静态资源：{path}"}})
        body = target.read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", MIME.get(target.suffix.lower(), "application/octet-stream"))
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-cache" if target.suffix == ".html" else "max-age=3600")
        self.end_headers()
        self.wfile.write(body)

    def _send_text(self, status, text, ctype="text/plain; charset=utf-8"):
        body = text.encode()
        self.send_response(status)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        u = urlparse(self.path)
        p = {k: v[0] for k, v in parse_qs(u.query).items()}

        if u.path == "/api/auth/me":
            row = session_user(token_of(self))
            if not row:
                return self._send(401, {"success": False, "error": {
                    "code": "AUTH_REQUIRED", "message": "未登录或登录已过期"}})
            return self._send(200, {"success": True, "user": user_public(row)})

        fn = ROUTES.get(u.path)
        if fn:
            try:
                return self._send(200, fn(p))
            except ApiError as e:
                return self._send(e.status, {"success": False, "error": {"code": e.code, "message": e.message}})
            except Exception as e:  # noqa: BLE001
                return self._send(500, {"success": False, "error": {"code": "INTERNAL", "message": repr(e)}})

        # 静态资源：/ 、/app.js、/styles.css、/favicon.svg ……
        if u.path.startswith("/api/"):
            return self._send(404, {"success": False, "error": {
                "code": "NOT_FOUND", "message": f"没有这个接口：{u.path}"}})
        return self._static(u.path)

    def do_POST(self):
        u = urlparse(self.path)
        length = int(self.headers.get("Content-Length") or 0)
        raw = self.rfile.read(length) if length else b"{}"
        try:
            body = json.loads(raw or b"{}")
        except json.JSONDecodeError:
            return self._send(400, {"success": False, "error": {
                "code": "INVALID_PAYLOAD", "message": "请求体不是合法 JSON"}})
        try:
            if u.path == "/api/auth/login":
                return self._send(200, do_login(body))
            if u.path == "/api/auth/register":
                return self._send(201, do_register(body))
            if u.path == "/api/auth/logout":
                token = token_of(self, body)
                if token:
                    c = rw()
                    c.execute("DELETE FROM app_session WHERE token=?", (token,))
                    c.commit()
                    c.close()
                return self._send(200, {"success": True, "message": "已退出登录"})
            if u.path == "/api/auth/change-password":
                return self._send(200, do_change_password(body, self))
        except ApiError as e:
            return self._send(e.status, {"success": False, "error": {"code": e.code, "message": e.message}})
        except Exception as e:  # noqa: BLE001
            return self._send(500, {"success": False, "error": {"code": "INTERNAL", "message": repr(e)}})
        return self._send(404, {"success": False, "error": {
            "code": "NOT_FOUND", "message": f"没有这个接口：{u.path}"}})


def main():
    global PORT, DB_PATH
    ap = argparse.ArgumentParser()
    ap.add_argument("--db", default=str(DB_PATH))
    ap.add_argument("--port", type=int, default=PORT)
    ap.add_argument("--host", default="0.0.0.0")
    args = ap.parse_args()
    DB_PATH = Path(args.db)
    PORT = args.port
    if not DB_PATH.exists():
        print(f"[server] 找不到库 {DB_PATH}，先跑 python3 etl/build_db.py")
        sys.exit(1)
    ensure_user_table(DB_PATH)
    srv = ThreadingHTTPServer((args.host, PORT), Handler)
    print(f"[server] 库 {DB_PATH}（{DB_PATH.stat().st_size / 1024 / 1024:.0f} MB）")
    print(f"[server] 监听 http://{args.host}:{PORT}  {len(ROUTES)} 个数据接口 + 4 个认证接口")
    if WEB_DIR.exists():
        print(f"[server] Web 版：http://127.0.0.1:{PORT}/  （{WEB_DIR}）")
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        print("\n[server] 停止")


if __name__ == "__main__":
    main()