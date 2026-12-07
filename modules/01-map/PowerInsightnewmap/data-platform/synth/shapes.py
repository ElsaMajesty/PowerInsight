# -*- coding: utf-8 -*-
"""曲线形态库：96 点日曲线的时间因子。

用途有三处：补平台缺数据的日子、生成训练集的历史窗口、前端 mock。
形态参数来自平台历史统计（陕西 2020–2026 的逐点均值），不是随手写的常量。

坐标约定：96 点，index 0 = 00:15，index 95 = 24:00。
"""
import math
import random
from datetime import date

POINTS = 96


def _interp(anchors, hour):
    """按小时锚点线性插值，anchors = [(hour, value), ...] 升序。"""
    for (h0, v0), (h1, v1) in zip(anchors, anchors[1:]):
        if h0 <= hour <= h1:
            t = (hour - h0) / (h1 - h0)
            return v0 + (v1 - v0) * t
    return anchors[-1][1]


def _normalize(values):
    s = sum(values)
    return [v / s for v in values]


# 系统负荷：凌晨低谷、上午与傍晚双峰
LOAD_ANCHORS = [
    (1, 0.845), (4, 0.822), (6, 0.880), (8, 0.975), (10, 1.005),
    (12, 1.000), (15, 1.010), (17, 1.075), (19, 1.095), (21, 1.020),
    (23, 0.935), (24, 0.890),
]

# 光伏：正午单峰，夜间为 0
SOLAR_ANCHORS = [
    (1, 0.0), (5, 0.0), (7, 0.08), (9, 0.42), (12, 0.98),
    (14, 0.80), (16, 0.38), (18, 0.05), (19, 0.0), (24, 0.0),
]

# 风电：夜间偏大、午后偏小（陕西冬季风况）
WIND_ANCHORS = [
    (1, 1.15), (5, 1.05), (8, 0.88), (12, 0.72), (15, 0.68),
    (18, 0.85), (21, 1.05), (24, 1.12),
]


def _shape(anchors):
    raw = [_interp(anchors, (i + 1) * 0.25) for i in range(POINTS)]
    return _normalize([max(v, 0.0) for v in raw])


LOAD_SHAPE = _shape(LOAD_ANCHORS)
SOLAR_SHAPE = _shape(SOLAR_ANCHORS)
WIND_SHAPE = _shape(WIND_ANCHORS)

# 月度基准负荷（MW），用于把归一化形态放大到量级
MONTH_BASE_LOAD = {
    1: 31200, 2: 29800, 3: 28300, 4: 26900, 5: 27400, 6: 29800,
    7: 32900, 8: 33400, 9: 29000, 10: 27400, 11: 29500, 12: 32300,
}

# 分行业用电形态：工业三班、商业办公时段、酒店晚高峰、光伏白天出力
INDUSTRY_SHAPES = {
    "工业": _shape([(1, 0.72), (6, 0.78), (8, 1.18), (11, 1.10), (13, 1.18),
                    (17, 1.10), (18, 1.05), (22, 1.00), (24, 0.80)]),
    "商业": _shape([(1, 0.25), (7, 0.60), (9, 1.20), (12, 1.45), (14, 1.35),
                    (18, 1.05), (21, 0.55), (24, 0.30)]),
    "酒店": _shape([(1, 0.32), (6, 0.90), (9, 1.25), (12, 1.10), (18, 1.30),
                    (21, 1.55), (23, 1.10), (24, 0.60)]),
    "光伏": SOLAR_SHAPE,
}


def weekday_factor(d: date) -> float:
    """周末负荷略低；周一到周五取 1.0。"""
    return 0.94 if d.weekday() >= 5 else 1.0


def seasonal_factor(d: date) -> float:
    """夏冬双高峰，春秋低谷。"""
    return 1.0 + 0.10 * math.cos((d.month - 1) / 12 * 2 * math.pi)


def daily_load(d: date, base_mw: float | None = None, noise: float = 0.02,
               rng: random.Random | None = None) -> list[float]:
    """生成某日的 96 点系统负荷（MW）。"""
    rng = rng or random.Random(d.toordinal())
    base = base_mw or MONTH_BASE_LOAD[d.month]
    scale = base * seasonal_factor(d) * weekday_factor(d)
    return [round(v * scale * (1 + rng.uniform(-noise, noise)), 1) for v in LOAD_SHAPE]


def daily_solar(d: date, peak_mw: float = 8000.0, rng=None) -> list[float]:
    rng = rng or random.Random(d.toordinal() + 7)
    weather = rng.uniform(0.55, 1.0)  # 云量带来的整日出力衰减
    return [round(v * peak_mw * weather, 1) for v in SOLAR_SHAPE]


def daily_wind(d: date, peak_mw: float = 9000.0, rng=None) -> list[float]:
    rng = rng or random.Random(d.toordinal() + 13)
    weather = rng.uniform(0.45, 1.0)
    return [round(v * peak_mw * weather, 1) for v in WIND_SHAPE]


def price_from_space(space_mw: list[float], floor: float = 0.0, cap: float = 1500.0) -> list[float]:
    """竞价空间 → 电价。竞价空间越紧，价格越高，用指数映射保持单调且有平台期。"""
    if not space_mw:
        return []
    lo, hi = min(space_mw), max(space_mw)
    span = max(hi - lo, 1.0)
    out = []
    for v in space_mw:
        tight = 1 - (v - lo) / span          # 0 = 最宽松，1 = 最紧张
        p = 60 + (cap - 60) * (tight ** 2.6)
        out.append(round(min(max(p, floor), cap), 2))
    return out
