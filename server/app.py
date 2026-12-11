#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""PowerInsight local data service (stdlib only, no third-party dependencies).

    python3 server/app.py                # default 0.0.0.0:1881
    PI_DB=... PI_AUTH_DB=... PI_PORT=1881 python3 server/app.py

Accounts are stored beside the market database in <market-stem>-accounts.sqlite3
by default. The first launch imports legacy accounts and active sessions.

Why not FastAPI/Flask: the project requires "runs locally, no extra environment".
Read-only SQLite + JSON output; stdlib http.server is enough and works on any machine.
"""
from contextlib import closing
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
    """`admin` is a legacy alias, mapped to the canonical administrator name."""
    name = (name or "").strip()
    return ADMIN_USER if name == "admin" else name

_ROOT = Path(__file__).resolve().parent.parent
# Repo layout: /web at root; release layout: index.html sits next to server/app.py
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
    """One connection per thread (sqlite3 connections cannot be shared across threads)."""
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
        raise ApiError(400, "INVALID_PARAM", f"Missing parameter {name}")
    try:
        datetime.strptime(v, "%Y-%m-%d")
    except ValueError:
        raise ApiError(400, "INVALID_PARAM", f"{name} must be YYYY-MM-DD")
    return v


# ---------------------------------------------------------------- auth
def auth_db_path():
    configured = os.environ.get("PI_AUTH_DB")
    if configured:
        return Path(configured)
    return DB_PATH.with_name(f"{DB_PATH.stem}-accounts.sqlite3")


def rw():
    c = sqlite3.connect(auth_db_path(), timeout=5)
    c.row_factory = sqlite3.Row
    return c


def import_legacy_accounts(destination, market_db):
    with closing(sqlite3.connect(market_db.resolve().as_uri() + "?mode=ro", uri=True)) as source:
        account_columns = {row[1] for row in source.execute("PRAGMA table_info(app_user)")}
        if not account_columns:
            return
        columns = ("username", "salt", "pwd_hash", "display_name", "created_at", "last_login",
                   "role", "status", "must_change_password", "password_updated_at")
        defaults = {"role": "'viewer'", "status": "'active'", "must_change_password": "0"}
        fields = ", ".join(col if col in account_columns else defaults.get(col, "NULL") for col in columns)
        destination.executemany(
            f"INSERT INTO app_user ({', '.join(columns)}) VALUES ({','.join('?' for _ in columns)})",
            source.execute(f"SELECT {fields} FROM app_user"),
        )
        if source.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='app_session'").fetchone():
            sessions = source.execute(
                "SELECT token, username, created_at, expires_at FROM app_session WHERE expires_at>?", (int(time.time()),))
            destination.executemany("INSERT INTO app_session VALUES (?,?,?,?)", sessions)


def ensure_user_table(path, market_db):
    """Initialize accounts in their own SQLite database, independently of market-data rebuilds."""
    if path.resolve() == market_db.resolve():
        raise ValueError("PI_AUTH_DB must point to a separate file from PI_DB")
    path.parent.mkdir(parents=True, exist_ok=True)
    with closing(sqlite3.connect(path, timeout=10)) as c, c:
        c.execute("BEGIN IMMEDIATE")
        c.execute("""CREATE TABLE IF NOT EXISTS app_user (
            username TEXT PRIMARY KEY, salt TEXT, pwd_hash TEXT, display_name TEXT,
            created_at TEXT, last_login TEXT, role TEXT DEFAULT 'viewer', status TEXT DEFAULT 'active',
            must_change_password INTEGER NOT NULL DEFAULT 0, password_updated_at TEXT)""")
        c.execute("""CREATE TABLE IF NOT EXISTS app_session (
            token TEXT PRIMARY KEY, username TEXT, created_at INTEGER, expires_at INTEGER)""")
        if not c.execute("SELECT 1 FROM app_user LIMIT 1").fetchone():
            import_legacy_accounts(c, market_db)
            if ADMIN_USER != "admin" and not c.execute(
                "SELECT 1 FROM app_user WHERE username=?", (ADMIN_USER,)
            ).fetchone():
                c.execute("UPDATE app_user SET username=? WHERE username='admin'", (ADMIN_USER,))
                c.execute("UPDATE app_session SET username=? WHERE username='admin'", (ADMIN_USER,))
            if c.execute("SELECT 1 FROM app_user WHERE username=?", (ADMIN_USER,)).fetchone():
                c.execute("UPDATE app_user SET role='admin' WHERE username=?", (ADMIN_USER,))
            elif not c.execute("SELECT 1 FROM app_user WHERE role='admin'").fetchone():
                salt = secrets.token_hex(16)
                password = os.environ.get("PI_ADMIN_PASSWORD")
                if not password:
                    raise RuntimeError("Set PI_ADMIN_PASSWORD to create the first administrator.")
                c.execute("""INSERT INTO app_user (username, salt, pwd_hash, display_name, created_at, role)
                             VALUES (?,?,?,?,?,'admin')""",
                          (ADMIN_USER, salt, hash_pwd(salt, password), ADMIN_USER, datetime.now().isoformat(timespec="seconds")))
        c.execute("DELETE FROM app_session WHERE expires_at < ?", (int(time.time()),))


def hash_pwd(salt, pwd):
    return hashlib.pbkdf2_hmac("sha256", pwd.encode(), salt.encode(), 200_000).hex()


def user_public(row):
    return {"username": row["username"], "displayName": row["display_name"],
            "role": row["role"] or "viewer", "mustChangePassword": bool(row["must_change_password"])}


def issue_token(c, username):
    token = secrets.token_hex(24)
    exp = int(time.time()) + TOKEN_TTL
    c.execute("INSERT INTO app_session (token, username, created_at, expires_at) VALUES (?,?,?,?)",
              (token, username, int(time.time()), exp))
    return token, exp


def session_user(token):
    if not token:
        return None
    c = rw()
    row = c.execute("""SELECT u.* FROM app_session s JOIN app_user u ON u.username = s.username
                       WHERE s.token=? AND s.expires_at > ? AND COALESCE(u.status,'active')='active'""", (token, int(time.time()))).fetchone()
    c.close()
    return row


def token_of(handler, body=None):
    auth = handler.headers.get("Authorization") or ""
    if auth.lower().startswith("bearer "):
        return auth[7:].strip()
    if body and body.get("token"):
        return str(body["token"])
    return ""


def text_field(body, field):
    value = body.get(field, "")
    if not isinstance(value, str):
        raise ApiError(400, "INVALID_PARAM", f"{field} must be text")
    return value


def check_password(password):
    if not 8 <= len(password) <= 128:
        raise ApiError(400, "INVALID_PARAM", "Password must be 8–128 characters")


def check_register(body):
    username = text_field(body, "username").strip()
    password = text_field(body, "password")
    display = text_field(body, "displayName").strip() or username
    if (not 3 <= len(username) <= 20 or username.casefold() == "admin"
            or not all(ch.isalnum() or ch == "_" for ch in username)):
        raise ApiError(400, "INVALID_PARAM", "Use 3–20 letters, digits or underscores for an available username")
    check_password(password)
    if len(display) > 20:
        raise ApiError(400, "INVALID_PARAM", "Display name must be 20 characters or fewer")
    return username, password, display


def sign_in_result(c, row):
    token, exp = issue_token(c, row["username"])
    return {"success": True, "token": token, "expiresAt": exp, "user": user_public(row)}


def do_login(body):
    username = canon_user(text_field(body, "username"))
    password = text_field(body, "password")
    with closing(rw()) as c, c:
        row = c.execute("SELECT * FROM app_user WHERE username=?", (username,)).fetchone()
        if len(password) > 128 or not row or not hmac.compare_digest(hash_pwd(row["salt"], password), row["pwd_hash"]):
            raise ApiError(401, "AUTH_FAILED", "Incorrect username or password")
        updated = c.execute("""UPDATE app_user SET last_login=?
                           WHERE username=? AND pwd_hash=? AND COALESCE(status,'active')='active'""",
                            (datetime.now().isoformat(timespec="seconds"), username, row["pwd_hash"]))
        if not updated.rowcount:
            if (row["status"] or "active") != "active":
                raise ApiError(403, "ACCOUNT_DISABLED", "This account is disabled")
            raise ApiError(401, "AUTH_FAILED", "Sign in again with your current password")
        return sign_in_result(c, row)


def create_user(c, body, temporary=False):
    username, password, display = check_register(body)
    salt = secrets.token_hex(16)
    try:
        c.execute("""INSERT INTO app_user
                  (username, salt, pwd_hash, display_name, created_at, role, status, must_change_password, password_updated_at)
                  VALUES (?,?,?,?,?,'viewer','active',?,?)""",
                  (username, salt, hash_pwd(salt, password), display, datetime.now().isoformat(timespec="seconds"),
                   int(temporary), datetime.now().isoformat(timespec="seconds")))
    except sqlite3.IntegrityError:
        raise ApiError(409, "USER_EXISTS", "This username is already taken") from None
    return c.execute("SELECT * FROM app_user WHERE username=?", (username,)).fetchone()


def do_register(body):
    if not ALLOW_REGISTER:
        raise ApiError(403, "REGISTER_CLOSED", "Registration is closed on this machine (PI_ALLOW_REGISTER=0)")
    with closing(rw()) as c, c:
        return sign_in_result(c, create_user(c, body))


def do_change_password(body, handler):
    row = session_user(token_of(handler, body))
    if not row:
        raise ApiError(401, "AUTH_REQUIRED", "Please sign in first")
    old = text_field(body, "oldPassword")
    new = text_field(body, "newPassword")
    if len(old) > 128 or not hmac.compare_digest(hash_pwd(row["salt"], old), row["pwd_hash"]):
        raise ApiError(401, "AUTH_FAILED", "Current password is incorrect")
    check_password(new)
    if old == new:
        raise ApiError(400, "INVALID_PARAM", "Choose a password different from the current one")
    salt = secrets.token_hex(16)
    pwd = hash_pwd(salt, new)
    with closing(rw()) as c, c:
        result = c.execute("""UPDATE app_user SET salt=?, pwd_hash=?, must_change_password=0, password_updated_at=?
                          WHERE username=? AND pwd_hash=?""",
                           (salt, pwd, datetime.now().isoformat(timespec="seconds"), row["username"], row["pwd_hash"]))
        if not result.rowcount:
            raise ApiError(401, "AUTH_REQUIRED", "Password changed in another session. Sign in again.")
        c.execute("DELETE FROM app_session WHERE username=?", (row["username"],))
        current = c.execute("SELECT * FROM app_user WHERE username=?", (row["username"],)).fetchone()
        return sign_in_result(c, current)


def require_admin(handler):
    row = session_user(token_of(handler))
    if not row:
        raise ApiError(401, "AUTH_REQUIRED", "Please sign in first")
    if row["role"] != "admin" or row["must_change_password"]:
        raise ApiError(403, "ADMIN_REQUIRED", "Administrator access is required")
    return row


def list_users(handler):
    require_admin(handler)
    with closing(rw()) as c, c:
        return {"success": True, "users": [
            {**user_public(row), "status": row["status"], "createdAt": row["created_at"], "lastLogin": row["last_login"]}
            for row in c.execute("SELECT * FROM app_user ORDER BY username COLLATE NOCASE")
        ]}


def admin_create_user(body, handler):
    require_admin(handler)
    with closing(rw()) as c, c:
        return {"success": True, "user": user_public(create_user(c, body, temporary=True))}


def admin_reset_password(body, handler):
    require_admin(handler)
    username = text_field(body, "username").strip()
    password = text_field(body, "password")
    check_password(password)
    salt = secrets.token_hex(16)
    pwd = hash_pwd(salt, password)
    with closing(rw()) as c, c:
        row = c.execute("SELECT role, salt, pwd_hash FROM app_user WHERE username=?", (username,)).fetchone()
        if not row:
            raise ApiError(404, "USER_NOT_FOUND", "Account not found")
        if row["role"] == "admin":
            raise ApiError(403, "INVALID_PARAM", "Administrators change their own passwords in account settings")
        if hmac.compare_digest(hash_pwd(row["salt"], password), row["pwd_hash"]):
            raise ApiError(400, "INVALID_PARAM", "Choose a different temporary password")
        c.execute("""UPDATE app_user SET salt=?, pwd_hash=?, must_change_password=1, password_updated_at=?
                  WHERE username=?""", (salt, pwd, datetime.now().isoformat(timespec="seconds"), username))
        c.execute("DELETE FROM app_session WHERE username=?", (username,))
    return {"success": True}

# ---------------------------------------------------------------- data queries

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
        "source": "datasets_4 (simulated data)",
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
        raise ApiError(404, "NO_DATA", f"No data for {d}")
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
        raise ApiError(404, "NO_DATA", f"No unit breakdown for {d}")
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
        raise ApiError(404, "NO_DATA", f"No nodal prices for {d}")
    return {"success": True, "date": d, "count": len(nodes),
            "nodes": [dict(r) for r in nodes]}


def api_node_curve(p):
    d = need_date(p)
    name = p.get("node")
    if not name:
        raise ApiError(400, "INVALID_PARAM", "Missing parameter node")
    rows = q("SELECT point, price FROM node_price WHERE date=? AND node=? ORDER BY point", (d, name))
    if not rows:
        raise ApiError(404, "NO_DATA", f"No curve for {name} on {d}")
    return {"success": True, "date": d, "node": name, "unit": "CNY/MWh",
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
        raise ApiError(400, "INVALID_PARAM", "points must be 24 or 96")
    summary = one("SELECT * FROM spot_day_summary WHERE date=? AND category='全部类型'", (d,))
    if not summary:
        raise ApiError(404, "NO_DATA", f"No spot clearing result for {d}")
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
    return {"success": True, "date": d, "points": points, "unit": "CNY/MWh",
            "series": out, "summary": [dict(r) for r in cats]}


def api_price_spread(p):
    d = need_date(p)
    rows = q("SELECT point, time, spread, cls FROM spot_spread WHERE date=? ORDER BY point", (d,))
    if not rows:
        raise ApiError(404, "NO_DATA", f"No spread data for {d}")
    pos = sum(1 for r in rows if (r["spread"] or 0) > 0)
    neg = sum(1 for r in rows if (r["spread"] or 0) < 0)
    return {"success": True, "date": d, "unit": "CNY/MWh",
            "series": [dict(r) for r in rows],
            "stats": {"positive": pos, "negative": neg, "zero": len(rows) - pos - neg,
                      "max": max(r["spread"] or 0 for r in rows),
                      "min": min(r["spread"] or 0 for r in rows)}}


def api_price_trade(p):
    month = p.get("month")
    if not month:
        raise ApiError(400, "INVALID_PARAM", "Missing parameter month (YYYY-MM)")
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
        raise ApiError(400, "INVALID_PARAM", "points must be 24 or 96")
    rows = q("SELECT * FROM supply WHERE date=? AND data_type=? ORDER BY point", (d, dt))
    if not rows:
        raise ApiError(404, "NO_DATA", f"No supply-demand data for {d} ({dt})")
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
        raise ApiError(404, "NO_DATA", f"No weather data for {d}")
    return {"success": True, "date": d, "cities": [dict(r) for r in rows]}


def api_load(p):
    d = need_date(p)
    day = one("SELECT * FROM load_day WHERE date=?", (d,))
    if not day:
        raise ApiError(404, "NO_DATA", f"No load data for {d}")
    ind = q("SELECT * FROM load_industry WHERE date=? ORDER BY act_mwh DESC", (d,))
    return {"success": True, "date": d, "day": dict(day),
            "industries": [dict(r) for r in ind]}


def api_forecast_multi(p):
    run = p.get("runDate")
    if not run:
        row = one("SELECT MAX(run_date) FROM forecast_multi")
        run = row[0] if row else None
    if not run:
        raise ApiError(404, "NO_DATA", "No multi-day forecast in the database")
    days = q("""SELECT target_date, point, time, value FROM forecast_multi
                WHERE run_date=? ORDER BY target_date, point""", (run,))
    if not days:
        raise ApiError(404, "NO_DATA", f"No multi-day forecast for run {run}")
    table = q("SELECT * FROM forecast_multi_day WHERE run_date=? ORDER BY target_date", (run,))
    grouped = {}
    for r in days:
        g = grouped.setdefault(r["target_date"], {"values": [], "times": []})
        g["values"].append(r["value"])
        g["times"].append(r["time"])
    return {"success": True, "runDate": run, "unit": "CNY/MWh", "pointSize": 96,
            "priceType": "日前", "days": [dict(r) for r in table],
            "series": [{"date": k, "values": v["values"]} for k, v in grouped.items()]}


def api_forecast_ten(p):
    run = p.get("runDate")
    if run:
        requested = need_date({"date": run})
        row = one("SELECT MAX(run_date) FROM forecast_ten WHERE run_date<=? AND substr(run_date,1,7)=?", (requested, requested[:7]))
        run = row[0] if row else None
    else:
        row = one("SELECT MAX(run_date) FROM forecast_ten")
        run = row[0] if row else None
    if not run:
        raise ApiError(404, "NO_DATA", "No 10-day forecast in the database")
    rows = q("""SELECT target_date, point, time, value FROM forecast_ten
                WHERE run_date=? ORDER BY target_date, point""", (run,))
    if not rows:
        raise ApiError(404, "NO_DATA", f"No 10-day forecast for run {run}")
    days = q("SELECT * FROM forecast_ten_day WHERE run_date=? ORDER BY target_date", (run,))
    grouped = {}
    for r in rows:
        grouped.setdefault(r["target_date"], []).append(r["value"])
    return {"success": True, "runDate": run, "pointSize": 24, "unit": "CNY/MWh",
            "days": [dict(r) for r in days],
            "series": [{"date": k, "values": v} for k, v in grouped.items()]}


def api_forecast_month(p):
    month = p.get("month")
    if not month:
        row = one("SELECT MAX(month) FROM forecast_month")
        month = row[0] if row else None
    if not month:
        raise ApiError(404, "NO_DATA", "No monthly forecast in the database")
    rows = q("""SELECT target_date, point, value FROM forecast_month
                WHERE month=? ORDER BY target_date, point""", (month,))
    if not rows:
        raise ApiError(404, "NO_DATA", f"No monthly forecast for {month}")
    grouped = {}
    for r in rows:
        grouped.setdefault(r["target_date"], []).append(r["value"])
    days = q("SELECT * FROM forecast_month_day WHERE month=? ORDER BY target_date", (month,))
    return {"success": True, "month": month, "pointSize": 24, "unit": "CNY/MWh",
            "days": [dict(r) for r in days],
            "series": [{"date": k, "values": v} for k, v in grouped.items()]}


def api_forecast_similar(p):
    run = p.get("runDate")
    if not run:
        row = one("SELECT MAX(run_date) FROM similar_day")
        run = row[0] if row else None
    if not run:
        raise ApiError(404, "NO_DATA", "No similar-day records in the database")
    rows = q("SELECT DISTINCT * FROM similar_day WHERE run_date=? ORDER BY rank, date", (run,))
    if not rows:
        raise ApiError(404, "NO_DATA", f"No similar days for run {run}")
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
    """Node x time price matrix (used by the heatmaps on the map and price views)."""
    d = need_date(p)
    rows = q("SELECT node, point, price FROM node_price WHERE date=? ORDER BY node", (d,))
    if not rows:
        raise ApiError(404, "NO_DATA", f"No nodal prices for {d}")
    stat = q("SELECT node, avg_price, congested FROM node_day_stat WHERE date=? "
             "ORDER BY avg_price DESC", (d,))
    names = [r["node"] for r in stat if any(x["node"] == r["node"] for x in rows[:1])]
    # order by node_day_stat so the most expensive nodes come first
    order = [r["node"] for r in stat]
    grid_map = {}
    for r in rows:
        grid_map.setdefault(r["node"], {})[r["point"]] = r["price"]
    order = [n for n in order if n in grid_map] or list(grid_map)
    grid = [[grid_map[n].get(i) for i in range(1, 97)] for n in order]
    return {"success": True, "date": d, "unit": "CNY/MWh", "nodes": order,
            "times": ["%02d:%02d" % ((i - 1) // 4, ((i - 1) % 4) * 15) for i in range(1, 97)],
            "grid": grid}


def api_forecast_accuracy(p):
    """Forecast vs actual: MAPE / bias are computed only when the target day already has real day-ahead prices."""
    run = p.get("runDate")
    if not run:
        row = one("SELECT MAX(run_date) AS r FROM forecast_multi")
        run = row["r"] if row else None
    if not run:
        raise ApiError(404, "NO_DATA", "No forecast results in the database")
    rows = q("SELECT target_date, point, value, price_type FROM forecast_multi "
             "WHERE run_date=? ORDER BY target_date, point", (run,))
    if not rows:
        raise ApiError(404, "NO_DATA", f"No forecast for run date {run}")
    last = one("SELECT MAX(date) AS d FROM spot")["d"]
    days = []
    for td in sorted({r["target_date"] for r in rows}):
        if td > last:
            days.append({"date": td, "status": "Not yet due", "mape": None, "bias": None})
            continue
        pred = [r["value"] for r in rows if r["target_date"] == td and r["price_type"] in ("日前电价", "日前")]
        act_rows = q("SELECT point, price FROM spot WHERE date=? AND category='全部类型' "
                     "AND data_type='da' ORDER BY point", (td,))
        act = [r["price"] for r in act_rows]
        if not pred or not act:
            days.append({"date": td, "status": "No actuals", "mape": None, "bias": None})
            continue
        n = min(len(pred), len(act))
        pairs = [(pred[i], act[i]) for i in range(n) if act[i] not in (None, 0)]
        if not pairs:
            days.append({"date": td, "status": "No actuals", "mape": None, "bias": None})
            continue
        mape = sum(abs(pp - aa) / abs(aa) for pp, aa in pairs) / len(pairs) * 100
        bias = sum(pp - aa for pp, aa in pairs) / len(pairs)
        days.append({"date": td, "status": "Scored", "mape": round(mape, 2),
                     "bias": round(bias, 1),
                     "predAvg": round(sum(pp for pp, _ in pairs) / len(pairs), 1),
                     "actAvg": round(sum(aa for _, aa in pairs) / len(pairs), 1)})
    return {"success": True, "runDate": run, "days": days}


def api_report_daily(p):
    """Six metric groups for the daily report export, using the same definitions as the views."""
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



def map_data_root():
    configured = os.environ.get("PI_DATA_ROOT")
    if configured:
        return Path(configured) / "01_地图"
    table = one("SELECT 1 FROM sqlite_master WHERE type='table' AND name='etl_run'")
    stored = one("SELECT source_root FROM etl_run ORDER BY finished_at DESC LIMIT 1") if table else None
    if stored and stored["source_root"]:
        root = Path(stored["source_root"]) / "01_地图"
        if root.is_dir():
            return root
    return HOME / "Desktop" / "分类数据" / "datasets_四类" / "01_地图"


def api_map_history(p):
    day = need_date(p)
    root = map_data_root()
    def read_snapshot(folder, prefix):
        path = root / folder / f"{prefix}_{day}.json"
        try:
            with path.open(encoding="utf-8-sig") as source:
                document = json.load(source)
                return document["data"], document.get("meta", {}).get("数据性质")
        except FileNotFoundError:
            return None, None

    dist, price_nature = read_snapshot("06_节点电价分布", "distribution")
    status, unit_nature = read_snapshot("02_机组状态", "status")
    if dist:
        axis = dist["timeAxis"]
        nodes = [
            {**{key: node[key] for key in ("name", "voltage", "city", "region", "congested")},
             "lng": node["longitude"], "lat": node["latitude"],
             "da": node["price"]["日前"], "rt": node["price"]["实时"]}
            for node in dist["nodes"]
        ]
    else:
        rows = q("""SELECT n.name, n.city, n.region, n.voltage, n.lng, n.lat,
                           d.congested, p.point, p.price
                    FROM node_price p JOIN node n ON n.name=p.node
                    JOIN node_day_stat d ON d.node=p.node AND d.date=p.date
                    WHERE p.date=? ORDER BY n.name, p.point""", (day,))
        grouped = {}
        for row in rows:
            node = grouped.setdefault(row["name"], {
                **{key: row[key] for key in ("name", "city", "region", "voltage", "lng", "lat", "congested")},
                "da": [None] * 96, "rt": None,
            })
            node["da"][row["point"] - 1] = row["price"]
        if not grouped:
            raise ApiError(404, "NO_DATA", f"No node prices for {day}")
        nodes = list(grouped.values())
        axis = [f"{minutes // 60:02d}:{minutes % 60:02d}" for minutes in range(15, 1441, 15)]
    return {"success": True, "date": day, "timeAxis": axis,
            "hasRealTime": bool(dist), "priceNature": price_nature, "unitNature": unit_nature,
            "nodes": nodes, "units": status["units"] if status else None}


ROUTES = {
    "/api/health": api_health,
    "/api/map/history": api_map_history,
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

    # ---------------------------------------------------------- static files (web app)
    def _static(self, path):
        if not WEB_DIR.exists():
            return self._send(404, {"success": False, "error": {
                "code": "NOT_FOUND", "message": "No web/ directory: the web app is not deployed"}})
        rel = "index.html" if path in ("/", "/index.html") else path.lstrip("/")
        # basic path-traversal guard
        target = (WEB_DIR / rel).resolve()
        if not str(target).startswith(str(WEB_DIR.resolve())) or not target.is_file():
            return self._send(404, {"success": False, "error": {
                "code": "NOT_FOUND", "message": f"Static asset not found: {path}"}})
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
                    "code": "AUTH_REQUIRED", "message": "Not signed in, or the session has expired"}})
            return self._send(200, {"success": True, "user": user_public(row)})

        if u.path == "/api/admin/users":
            try:
                return self._send(200, list_users(self))
            except ApiError as e:
                return self._send(e.status, {"success": False, "error": {"code": e.code, "message": e.message}})

        fn = ROUTES.get(u.path)
        if fn:
            try:
                return self._send(200, fn(p))
            except ApiError as e:
                return self._send(e.status, {"success": False, "error": {"code": e.code, "message": e.message}})
            except Exception as e:  # noqa: BLE001
                return self._send(500, {"success": False, "error": {"code": "INTERNAL", "message": repr(e)}})

        # static assets: /, /app.js, /styles.css, /favicon.svg ...
        if u.path.startswith("/api/"):
            return self._send(404, {"success": False, "error": {
                "code": "NOT_FOUND", "message": f"No such endpoint: {u.path}"}})
        return self._static(u.path)

    def do_POST(self):
        u = urlparse(self.path)
        length = int(self.headers.get("Content-Length") or 0)
        raw = self.rfile.read(length) if length else b"{}"
        try:
            body = json.loads(raw or b"{}")
        except json.JSONDecodeError:
            return self._send(400, {"success": False, "error": {
                "code": "INVALID_PAYLOAD", "message": "Request body is not valid JSON"}})
        try:
            if not isinstance(body, dict):
                raise ApiError(400, "INVALID_PAYLOAD", "Expected a JSON object")
            if u.path == "/api/admin/users":
                return self._send(201, admin_create_user(body, self))
            if u.path == "/api/admin/users/reset-password":
                return self._send(200, admin_reset_password(body, self))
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
                return self._send(200, {"success": True, "message": "Signed out"})
            if u.path == "/api/auth/change-password":
                return self._send(200, do_change_password(body, self))
        except ApiError as e:
            return self._send(e.status, {"success": False, "error": {"code": e.code, "message": e.message}})
        except Exception as e:  # noqa: BLE001
            return self._send(500, {"success": False, "error": {"code": "INTERNAL", "message": repr(e)}})
        return self._send(404, {"success": False, "error": {
            "code": "NOT_FOUND", "message": f"No such endpoint: {u.path}"}})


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
        print(f"[server] database not found: {DB_PATH} - run python3 etl/build_db.py first")
        sys.exit(1)
    account_db = auth_db_path()
    ensure_user_table(account_db, DB_PATH)
    print(f"[server] accounts database {account_db}")
    srv = ThreadingHTTPServer((args.host, PORT), Handler)
    print(f"[server] database {DB_PATH} ({DB_PATH.stat().st_size / 1024 / 1024:.0f} MB)")
    print(f"[server] listening on http://{args.host}:{PORT}  {len(ROUTES)} data endpoints + 4 auth endpoints")
    if WEB_DIR.exists():
        print(f"[server] web app: http://127.0.0.1:{PORT}/  ({WEB_DIR})")
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        print("\n[server] stopped")


if __name__ == "__main__":
    main()