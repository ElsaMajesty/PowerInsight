"""业务指标计算（负责人：M1）。

所有页面统一调用，不要在页面里重复写统计逻辑。
"""

from __future__ import annotations

import numpy as np
import pandas as pd


def peak_valley(df: pd.DataFrame, col: str, by: str = "ds") -> pd.DataFrame:
    """日峰谷统计：返回 by, 峰值, 峰时点, 谷值, 谷时点, 峰谷差, 峰谷比。"""
    out = []
    for key, g in df.groupby(by, sort=True):
        if g[col].dropna().empty:
            continue
        i_max, i_min = g[col].idxmax(), g[col].idxmin()
        peak, valley = g.loc[i_max, col], g.loc[i_min, col]
        out.append(
            {
                by: key,
                "peak": peak,
                "peak_point": g.loc[i_max].get("point"),
                "valley": valley,
                "valley_point": g.loc[i_min].get("point"),
                "pv_diff": peak - valley,
                "pv_ratio": round(float(peak / valley), 3) if valley else np.nan,
            }
        )
    return pd.DataFrame(out)


def spread_stats(s: pd.Series) -> dict[str, float]:
    """价差分布：正 / 负 / 零占比、均值、极值。"""
    s = s.dropna()
    if s.empty:
        return {}
    total = len(s)
    return {
        "ratio_pos": round(float((s > 0).sum() / total), 3),
        "ratio_neg": round(float((s < 0).sum() / total), 3),
        "ratio_zero": round(float((s == 0).sum() / total), 3),
        "mean": round(float(s.mean()), 2),
        "max": round(float(s.max()), 2),
        "min": round(float(s.min()), 2),
    }


def deviation_rate(yhat: pd.Series, actual: pd.Series) -> dict[str, float]:
    """预测偏差：MAPE、平均偏差率、超 10% 户数占比（用电预测用）。"""
    mask = actual.notna() & (actual != 0)
    if not mask.any():
        return {}
    dev = (yhat[mask] - actual[mask]) / actual[mask]
    return {
        "mape": round(float(dev.abs().mean()) * 100, 2),
        "bias": round(float(dev.mean()) * 100, 2),
        "over_10pct": round(float((dev.abs() > 0.1).sum() / len(dev)) * 100, 2),
    }


def block_summary(df: pd.DataFrame, by: str = "section_id") -> pd.DataFrame:
    """断面阻塞汇总：阻塞时长(h)、阻塞电量(MWh)、平均价差。"""
    grouped = df.groupby(by)
    return pd.DataFrame(
        {
            "block_hours": grouped["block_hours"].sum().round(2),
            "block_energy_mwh": grouped["block_energy_mwh"].sum().round(1),
            "avg_spread": grouped["spread"].mean().round(2),
            "blocked_points": grouped["blocked"].sum(),
        }
    ).reset_index().sort_values("block_hours", ascending=False)


def bid_space(load: pd.Series, wind: pd.Series, solar: pd.Series,
              hydro: pd.Series, tie: pd.Series) -> pd.Series:
    """竞价空间 = 负荷 - 新能源 - 水电 - 联络线。"""
    return (load - wind - solar - hydro - tie).round(1)
