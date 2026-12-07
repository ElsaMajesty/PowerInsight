"""唯一数据读取入口（负责人：M1）。

所有页面禁止直接 read_csv。这里提供：
- load_dataset(name, demo=True)：按契约返回标准 DataFrame
- available_datasets()：数据就绪状态
- ensure_point / points_to_time：96 点网格与时刻映射

真实数据未就绪时，demo=True 返回结构一致的模拟数据，保证前端可先开发。
"""

from __future__ import annotations

import json
from datetime import datetime, timedelta
from typing import Any

import numpy as np
import pandas as pd
import streamlit as st

from config.settings import PROCESSED_DIR

# key -> (文件名主干, 时间列, 主键列)
DATASET_SPEC: dict[str, dict[str, Any]] = {
    "supply_day": {"file": "supply_day", "time": "ds", "keys": ["ds", "point"]},
    "supply_month": {"file": "supply_month", "time": "month", "keys": ["month"]},
    "unit_status": {"file": "unit_status", "time": "ds", "keys": ["unit_id", "ds", "point"]},
    "unit_overview": {"file": "unit_overview", "time": None, "keys": ["unit_id"]},
    "block": {"file": "block", "time": "ds", "keys": ["section_id", "ds", "point"]},
    "weather": {"file": "weather", "time": "ds", "keys": ["city", "ds", "point"]},
    "coal": {"file": "coal", "time": "ds", "keys": ["ds"]},
    "trade": {"file": "trade", "time": "ds", "keys": ["ds", "commodity", "point"]},
    "spot_kline": {"file": "spot_kline", "time": "ds", "keys": ["ds", "point"]},
    "spot_price": {"file": "spot_price", "time": "ds", "keys": ["ds", "point", "price_type", "energy_type"]},
    "zone_month": {"file": "zone_month", "time": "month", "keys": ["month", "zone"]},
    "price_forecast": {"file": "price_forecast", "time": "ds", "keys": ["ds", "point", "horizon"]},
    "price_spread": {"file": "price_spread", "time": "ds", "keys": ["ds", "point"]},
    "node_price": {"file": "node_price", "time": "ds", "keys": ["node_id", "ds", "point", "price_type"]},
    "node_month": {"file": "node_month", "time": "month", "keys": ["month", "node_id"]},
    "similar_day": {"file": "similar_day", "time": "ds", "keys": ["ds"]},
    "user_profile": {"file": "user_profile", "time": None, "keys": ["user_id"]},
    "user_forecast": {"file": "user_forecast", "time": "ds", "keys": ["user_id", "ds"]},
    "user_month": {"file": "user_month", "time": "month", "keys": ["month", "region"]},
}

MOCK_DAYS = 30


def _read_processed(name: str) -> pd.DataFrame:
    spec = DATASET_SPEC[name]
    for suffix, reader in ((".parquet", pd.read_parquet), (".csv", pd.read_csv)):
        path = PROCESSED_DIR / f"{spec['file']}{suffix}"
        if path.exists():
            return reader(path)
    return pd.DataFrame()


def _mock(name: str) -> pd.DataFrame:
    """演示数据：列名、主键、量级与正式数据一致，仅用于页面开发与云端预览。"""
    rng = np.random.default_rng(abs(hash(name)) % (2**32))
    end = datetime(2026, 11, 29)
    days = pd.date_range(end - timedelta(days=MOCK_DAYS - 1), end, freq="D")
    points = np.arange(1, 97)
    idx = pd.MultiIndex.from_product([days, points], names=["ds", "point"])
    hour_shape = (
        1
        + 0.35 * np.sin((points - 20) / 96 * 2 * np.pi * 2)
        + 0.15 * np.sin((points - 60) / 96 * 2 * np.pi * 4)
    )
    shape_long = np.tile(hour_shape, MOCK_DAYS)

    base = pd.DataFrame(index=idx).reset_index()

    if name == "spot_price":
        price = 320 * shape_long + rng.normal(0, 25, len(base))
        frame = pd.DataFrame(
            {
                "ds": base["ds"],
                "point": base["point"],
                "price_type": "da",
                "energy_type": "all",
                "price": np.clip(price, 0, 1500).round(2),
                "volume": rng.integers(50, 900, len(base)),
            }
        )
        rt = frame.assign(
            price_type="rt",
            price=(frame["price"] * rng.normal(1, 0.06, len(frame))).round(2),
        )
        re_p = frame.assign(
            energy_type="re",
            price=(frame["price"] * rng.uniform(0.6, 0.9, len(frame))).round(2),
        )
        th_p = frame.assign(
            energy_type="thermal",
            price=(frame["price"] * rng.uniform(1.1, 1.25, len(frame))).round(2),
        )
        return pd.concat([frame, rt, re_p, th_p], ignore_index=True)

    if name == "supply_day":
        cols = {
            "load_mw": 24000,
            "tie_line_mw": 900,
            "wind_mw": 4200,
            "solar_mw": 3800,
            "hydro_mw": 1100,
            "thermal_mw": 15500,
        }
        out = base.copy()
        for k, v in cols.items():
            out[k] = (v * shape_long * rng.normal(1, 0.05, len(base))).round(1)
        out["bid_space_act"] = (
            out["load_mw"]
            - out["wind_mw"]
            - out["solar_mw"]
            - out["hydro_mw"]
            - out["tie_line_mw"]
        ).round(1)
        out["bid_space_fcst"] = (
            out["bid_space_act"] * rng.normal(1.02, 0.04, len(base))
        ).round(1)
        out["price_type"] = "da"
        return out

    if name == "block":
        rows = []
        for i in range(1, 13):
            sub = base.copy()
            sub["section_id"] = f"S{i:02d}"
            sub["blocked"] = (rng.random(len(sub)) < 0.18).astype(int)
            sub["block_energy_mwh"] = (
                sub["blocked"] * rng.uniform(10, 260, len(sub))
            ).round(1)
            sub["block_hours"] = sub["blocked"] * 0.25
            sub["spread"] = (
                sub["blocked"] * rng.uniform(20, 400, len(sub))
            ).round(2)
            rows.append(sub)
        return pd.concat(rows, ignore_index=True)

    if name == "weather":
        cities = ["西安", "铜川", "宝鸡", "咸阳", "渭南", "延安", "汉中", "榆林", "安康", "商洛"]
        rows = []
        for i, c in enumerate(cities):
            sub = base.copy()
            sub["city"] = c
            sub["temp"] = (
                18
                + 8 * np.sin((sub["point"] - 30) / 96 * 2 * np.pi)
                + rng.normal(0, 1.2, len(sub))
                + i * 0.3
            ).round(1)
            sub["irradiance"] = np.clip(
                700 * np.sin(np.clip((sub["point"] - 24) / 52, 0, 1) * np.pi), 0, None
            ).round(1)
            sub["wind_speed"] = rng.uniform(0, 12, len(sub)).round(1)
            sub["humidity"] = rng.uniform(20, 90, len(sub)).round(1)
            rows.append(sub)
        return pd.concat(rows, ignore_index=True)

    if name == "unit_status":
        rows = []
        for i in range(1, 82):
            sub = base.copy()
            sub["unit_id"] = f"U{i:03d}"
            sub["status"] = (rng.random(len(sub)) < 0.87).astype(int)
            sub["capacity_mw"] = int(rng.integers(300, 1000))
            sub["group_name"] = rng.choice(["大唐", "华能", "国能", "陕煤"])
            sub["city"] = rng.choice(["榆林", "延安", "关中", "汉中"])
            sub["type"] = rng.choice(["火电", "风电", "光伏", "水电"])
            rows.append(sub)
        return pd.concat(rows, ignore_index=True)

    if name == "unit_overview":
        rows = []
        for i in range(1, 82):
            rows.append(
                {
                    "unit_id": f"U{i:03d}",
                    "capacity_mw": int(rng.integers(300, 1000)),
                    "group_name": rng.choice(["大唐", "华能", "国能", "陕煤"]),
                    "city": rng.choice(["榆林", "延安", "关中", "汉中"]),
                    "type": rng.choice(["火电", "风电", "光伏", "水电"]),
                    "lat": round(rng.uniform(32.5, 39.5), 3),
                    "lon": round(rng.uniform(106.5, 110.5), 3),
                    "on_rate": round(rng.uniform(0.6, 0.98), 3),
                }
            )
        return pd.DataFrame(rows)

    if name == "coal":
        return pd.DataFrame(
            {
                "ds": days,
                "cctd_5500": (560 + rng.normal(0, 12, len(days))).round(1),
                "cctd_5000": (510 + rng.normal(0, 11, len(days))).round(1),
                "cctd_4500": (455 + rng.normal(0, 9, len(days))).round(1),
                "qinhuangdao": (575 + rng.normal(0, 15, len(days))).round(1),
                "plant_daily_burn": (18 + rng.normal(0, 2, len(days))).round(1),
            }
        )

    if name == "trade":
        rows = []
        for c in ["中长期", "年度", "月度", "月内", "日前", "实时", "挂牌", "摘牌"]:
            sub = base.copy()
            sub["commodity"] = c
            sub["price"] = (300 * shape_long + rng.normal(0, 20, len(sub))).round(1)
            sub["volume"] = rng.integers(10, 400, len(sub))
            rows.append(sub)
        return pd.concat(rows, ignore_index=True)

    if name == "spot_kline":
        out = base.copy()
        out["open"] = (320 * shape_long + rng.normal(0, 10, len(out))).round(1)
        out["close"] = (out["open"] + rng.normal(0, 8, len(out))).round(1)
        out["high"] = (
            out[["open", "close"]].max(axis=1) + rng.uniform(0, 10, len(out))
        ).round(1)
        out["low"] = (
            out[["open", "close"]].min(axis=1) - rng.uniform(0, 10, len(out))
        ).round(1)
        out["limit_up"] = 1500.0
        out["limit_down"] = 0.0
        out["volume"] = rng.integers(50, 900, len(out))
        return out

    if name == "price_forecast":
        rows = []
        for h in (0, 1, 2, 3):
            sub = base.copy()
            sub["horizon"] = h
            sub["yhat"] = (320 * shape_long + rng.normal(0, 20, len(sub))).round(2)
            sub["yhat_lower"] = (sub["yhat"] - rng.uniform(15, 45, len(sub))).round(2)
            sub["yhat_upper"] = (sub["yhat"] + rng.uniform(15, 45, len(sub))).round(2)
            sub["model"] = "lgbm"
            rows.append(sub)
        return pd.concat(rows, ignore_index=True)

    if name == "price_spread":
        out = base.copy()
        out["spread"] = rng.normal(0, 60, len(out)).round(2)
        out["ratio_pos"] = round(float((out["spread"] > 0).mean()), 3)
        out["ratio_neg"] = round(float((out["spread"] < 0).mean()), 3)
        out["ratio_zero"] = round(float((out["spread"] == 0).mean()), 3)
        return out

    if name == "node_price":
        rows = []
        for n in range(1, 38):
            sub = base.copy()
            sub["node_id"] = f"N{n:02d}"
            sub["price_type"] = "da"
            sub["price"] = (320 * shape_long + rng.normal(0, 40, len(sub))).round(2)
            sub["congestion"] = rng.normal(0, 12, len(sub)).round(2)
            rows.append(sub)
        return pd.concat(rows, ignore_index=True)

    if name == "similar_day":
        rows = []
        for i, d in enumerate(days[-10:]):
            rows.append(
                {
                    "ds": d,
                    "rank": i + 1,
                    "similarity": float(round(1 - i * 0.06 + rng.normal(0, 0.01), 3)),
                    "zone_curve": json.dumps({"陕北": [], "关中": [], "陕南": []}),
                }
            )
        return pd.DataFrame(rows)

    if name == "user_profile":
        return pd.DataFrame(
            {
                "user_id": [f"C{i:03d}" for i in range(1, 151)],
                "industry": rng.choice(["钢铁", "化工", "有色", "建材", "商业", "食品"], 150),
                "capacity": rng.integers(500, 20000, 150),
                "region": rng.choice(["陕北", "关中", "陕南"], 150),
            }
        )

    if name == "user_forecast":
        rows = []
        for u in range(1, 151):
            sub = pd.DataFrame({"ds": days})
            sub["user_id"] = f"C{u:03d}"
            sub["actual"] = rng.uniform(200, 3000, len(sub)).round(1)
            sub["yhat"] = (sub["actual"] * (1 + rng.normal(0, 0.06, len(sub)))).round(1)
            sub["dev_rate"] = ((sub["yhat"] - sub["actual"]) / sub["actual"]).round(4)
            rows.append(sub)
        return pd.concat(rows, ignore_index=True)

    months = pd.date_range(end=end.replace(day=1), periods=6, freq="MS")

    if name == "zone_month":
        rows = []
        for m in months:
            for z in ("陕北", "关中", "陕南"):
                rows.append({"month": m, "zone": z, "avg_price": round(rng.uniform(280, 420), 2)})
        return pd.DataFrame(rows)

    if name == "node_month":
        return pd.DataFrame(
            {
                "month": [m for m in months for _ in range(3)],
                "node_id": [f"N{i:02d}" for _ in months for i in range(1, 4)],
                "avg_price": rng.uniform(280, 460, len(months) * 3).round(2),
                "block_count": rng.integers(0, 60, len(months) * 3),
            }
        )

    if name == "user_month":
        return pd.DataFrame(
            {
                "month": [m for m in months for _ in range(3)],
                "region": [z for _ in months for z in ("陕北", "关中", "陕南")],
                "dev_rate": rng.uniform(-0.1, 0.1, len(months) * 3).round(4),
                "rank": rng.integers(1, 150, len(months) * 3),
            }
        )

    if name == "supply_month":
        return pd.DataFrame(
            {
                "month": months,
                "load_mw": rng.uniform(20000, 26000, len(months)).round(0),
                "price_avg": rng.uniform(300, 400, len(months)).round(2),
            }
        )

    return base


@st.cache_data(show_spinner=False)
def load_dataset(name: str, demo: bool = True, _version: str = "v1") -> pd.DataFrame:
    """按契约返回标准 DataFrame。demo=True 时真实数据缺失自动回退演示数据。"""
    if name not in DATASET_SPEC:
        raise KeyError(f"未定义的数据集：{name}")

    df = _read_processed(name)
    if df.empty:
        if not demo:
            return pd.DataFrame()
        df = _mock(name)

    spec = DATASET_SPEC[name]
    tcol = spec["time"]
    if tcol and tcol in df.columns:
        df[tcol] = pd.to_datetime(df[tcol], errors="coerce")
        df = df.sort_values(spec["keys"]).reset_index(drop=True)
    return df


def available_datasets() -> dict[str, bool]:
    """真实数据是否就绪，供首页与各页提示使用。"""
    return {k: not _read_processed(k).empty for k in DATASET_SPEC}


def ensure_point(df: pd.DataFrame, points: int = 96) -> pd.DataFrame:
    """补齐 96 点 / 24 点网格，缺失点标记 flag=1（M1 使用）。"""
    if "point" not in df.columns or "ds" not in df.columns:
        return df
    out = []
    for d, g in df.groupby("ds", sort=True):
        full = pd.DataFrame({"ds": d, "point": range(1, points + 1)})
        merged = full.merge(g, on=["ds", "point"], how="left")
        if "flag" not in merged.columns:
            merged["flag"] = 0
        merged.loc[merged.filter(like="mwh").isna().all(axis=1), "flag"] = 1
        out.append(merged)
    return pd.concat(out, ignore_index=True) if out else df


def points_to_time(df: pd.DataFrame, points: int = 96) -> pd.DataFrame:
    """把 point(1..96) 映射为具体时刻，便于横轴直接画时间。"""
    if "point" not in df.columns:
        return df
    step = 24 * 60 // points
    out = df.copy()
    out["ts"] = out["ds"] + pd.to_timedelta((out["point"] - 1) * step, unit="m")
    return out
