"""通用图表封装（负责人：M2）。

全项目唯一绘图入口。页面不要自己写 plotly.express，
需要新图形先把函数加到这里，再在所有页面复用。
"""

from __future__ import annotations

import pandas as pd
import plotly.express as px
import plotly.graph_objects as go

from config.settings import COLORS

BASE_LAYOUT = {
    "template": "plotly_white",
    "font": {"family": "PingFang SC, Microsoft YaHei, sans-serif", "size": 12},
    "margin": {"l": 10, "r": 10, "t": 36, "b": 10},
    "hovermode": "x unified",
    "legend": {"orientation": "h", "y": 1.02, "x": 0},
}


def apply_theme(fig: go.Figure, height: int = 360, title: str | None = None) -> go.Figure:
    """统一套用项目主题。"""
    layout = dict(BASE_LAYOUT)
    layout["height"] = height
    if title:
        layout["title"] = {"text": title, "x": 0.01, "font": {"size": 14}}
    fig.update_layout(**layout)
    fig.update_xaxes(showgrid=False, linecolor=COLORS["grid"])
    fig.update_yaxes(gridcolor=COLORS["grid"], zeroline=False)
    return fig


def line_chart(
    df: pd.DataFrame,
    x: str,
    y: str | list[str],
    title: str | None = None,
    height: int = 360,
    colors: list[str] | None = None,
    y_title: str | None = None,
) -> go.Figure:
    """单/多曲线时序图。"""
    ys = [y] if isinstance(y, str) else list(y)
    palette = colors or [COLORS["primary"], COLORS["solar"], COLORS["wind"], COLORS["hydro"]]
    fig = go.Figure()
    for i, col in enumerate(ys):
        fig.add_trace(
            go.Scatter(
                x=df[x],
                y=df[col],
                mode="lines",
                name=col,
                line={"width": 1.8, "color": palette[i % len(palette)]},
            )
        )
    fig = apply_theme(fig, height, title)
    if y_title:
        fig.update_yaxes(title_text=y_title)
    return fig


def area_stack(
    df: pd.DataFrame,
    x: str,
    ys: list[str],
    title: str | None = None,
    height: int = 360,
) -> go.Figure:
    """堆叠面积图，用于电源结构 / 供需构成。"""
    fig = go.Figure()
    for col in ys:
        fig.add_trace(
            go.Scatter(
                x=df[x], y=df[col], mode="lines", name=col,
                stackgroup="one", line={"width": 0.8},
            )
        )
    return apply_theme(fig, height, title)


def bar_chart(
    df: pd.DataFrame,
    x: str,
    y: str,
    title: str | None = None,
    height: int = 320,
    orientation: str = "v",
    color_by: str | None = None,
) -> go.Figure:
    """柱状图 / 条形图。"""
    fig = px.bar(df, x=x, y=y, orientation=orientation, color=color_by)
    return apply_theme(fig, height, title)


def heatmap(
    df: pd.DataFrame,
    x: str,
    y: str,
    z: str,
    title: str | None = None,
    height: int = 460,
    colorscale: str = "RdBu_r",
) -> go.Figure:
    """热力图：节点电价、开机状态矩阵、气象要素矩阵均可用。"""
    pivot = df.pivot_table(index=y, columns=x, values=z, aggfunc="mean")
    fig = go.Figure(
        go.Heatmap(
            z=pivot.values,
            x=pivot.columns,
            y=pivot.index,
            colorscale=colorscale,
            colorbar={"thickness": 10},
        )
    )
    return apply_theme(fig, height, title)


def candle_chart(
    df: pd.DataFrame,
    x: str,
    title: str | None = None,
    height: int = 420,
) -> go.Figure:
    """电力现货 K 线（需要列 open/high/low/close，可选 limit_up/limit_down、volume）。"""
    fig = go.Figure(
        go.Candlestick(
            x=df[x],
            open=df["open"],
            high=df["high"],
            low=df["low"],
            close=df["close"],
            increasing_line_color=COLORS["up"],
            decreasing_line_color=COLORS["down"],
            name="OHLC",
        )
    )
    if "limit_up" in df.columns:
        fig.add_hline(y=float(df["limit_up"].iloc[0]), line_dash="dot",
                      line_color=COLORS["neutral"], annotation_text="上限价")
    if "limit_down" in df.columns:
        fig.add_hline(y=float(df["limit_down"].iloc[0]), line_dash="dot",
                      line_color=COLORS["neutral"], annotation_text="下限价")
    fig = apply_theme(fig, height, title)
    fig.update_layout(xaxis_rangeslider_visible=False)
    return fig


def forecast_band(
    df: pd.DataFrame,
    x: str,
    yhat: str = "yhat",
    lower: str = "yhat_lower",
    upper: str = "yhat_upper",
    actual: str | None = None,
    title: str | None = None,
    height: int = 380,
) -> go.Figure:
    """预测曲线 + 置信区间 + 可选实际值叠加。"""
    fig = go.Figure()
    fig.add_trace(go.Scatter(x=df[x], y=df[upper], line={"width": 0},
                             showlegend=False, hoverinfo="skip",
                             name="upper"))
    fig.add_trace(go.Scatter(x=df[x], y=df[lower], line={"width": 0},
                             fill="tonexty", fillcolor="rgba(47,107,255,0.15)",
                             hoverinfo="skip", name="置信区间"))
    fig.add_trace(go.Scatter(x=df[x], y=df[yhat], mode="lines",
                             line={"color": COLORS["primary"], "width": 2},
                             name="预测"))
    if actual and actual in df.columns:
        fig.add_trace(go.Scatter(x=df[x], y=df[actual], mode="lines",
                                 line={"color": COLORS["load"], "width": 1.2, "dash": "dot"},
                                 name="实际"))
    return apply_theme(fig, height, title)


def pie_chart(df: pd.DataFrame, names: str, values: str,
              title: str | None = None, height: int = 320) -> go.Figure:
    """占比图：价差正/负/零比例、电源结构占比。"""
    fig = px.pie(df, names=names, values=values, hole=0.45)
    return apply_theme(fig, height, title)


def kpi_row(items: list[tuple[str, str, str | None]], columns: int = 4) -> None:
    """指标卡片行。items = [(标题, 值, 备注), ...]，需在 Streamlit 上下文调用。"""
    import streamlit as st

    cols = st.columns(columns)
    for i, (label, value, note) in enumerate(items):
        with cols[i % columns]:
            st.metric(label, value, note)
