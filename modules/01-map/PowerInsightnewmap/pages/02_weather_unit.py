"""气象与机组页（负责人：M3）。

数据：weather（10 城 × 11 要素 × 96 点）、unit_status（81 台 × 96 点开停）
      unit_overview（机组静态档案、经纬度）
展示：多城气象时序、要素热力矩阵、机组地图分布、开机率曲线、检修计划
"""

import streamlit as st

from utils.common_chart import bar_chart, heatmap, kpi_row, line_chart
from utils.data_loader import load_dataset, points_to_time

st.title("气象与机组")
st.caption("10 城气象要素、81 台机组开停状态与检修计划")

weather = load_dataset("weather")
units = load_dataset("unit_status")
overview = load_dataset("unit_overview")

with st.sidebar:
    st.header("筛选项")
    if not weather.empty:
        cities = sorted(weather["city"].unique())
        picked = st.multiselect("城市", cities, default=cities[:4])
        element = st.selectbox("气象要素", ["temp", "irradiance", "wind_speed", "humidity"])
        wday = st.selectbox("日期", sorted(weather["ds"].dt.date.unique()), index=0)
    if not units.empty:
        utype = st.multiselect("机组类型", sorted(units["type"].unique()),
                               default=sorted(units["type"].unique()))

col1, col2 = st.columns(2)

with col1:
    st.subheader("多城气象曲线")
    if not weather.empty and picked:
        w = points_to_time(
            weather[(weather["city"].isin(picked)) & (weather["ds"].dt.date == wday)], 96
        )
        w = w.assign(label=w["city"])
        colors = ["#2F6BFF", "#FFB703", "#06A77D", "#B5179E", "#4CC9F0"]
        st.plotly_chart(line_chart(w, "ts", [element], colors=colors), use_container_width=True)
        st.caption("多城市对比需要按 city 分组拆分 trace，M3 待完善。")

with col2:
    st.subheader("要素 × 时点热力矩阵")
    if not weather.empty:
        w = weather[weather["ds"] == wday].copy()
        w["hour"] = (w["point"] - 1) // 4 + 1
        st.plotly_chart(
            heatmap(w, "hour", "city", element, height=420),
            use_container_width=True,
        )

st.divider()
st.subheader("机组状态")

if not units.empty:
    u = units[units["type"].isin(utype)]
    open_rate = round(float(u["status"].mean()) * 100, 1)
    kpi_row([
        ("机组数", f"{u['unit_id'].nunique()}", None),
        ("平均开机率", f"{open_rate}%", None),
        ("在运容量 (MW)", f"{(u[u['status'] == 1]['capacity_mw'].sum()):,.0f}", None),
        ("停机台次", f"{int((u['status'] == 0).sum())}", None),
    ])

    tab_map, tab_curve, tab_plan = st.tabs(["地图分布", "开机率曲线", "检修计划"])

    with tab_map:
        st.caption("待接入陕西边界 GeoJSON 与 Plotly Scattermapbox；当前先用分地市汇总。")
        if not overview.empty:
            by_city = (
                overview.groupby("city")["capacity_mw"].agg(["count", "sum"]).reset_index()
            )
            st.plotly_chart(bar_chart(by_city, "city", "count", height=320), use_container_width=True)

    with tab_curve:
        rate = (
            u.groupby(["ds", "point"])["status"].mean().reset_index()
        )
        rate = points_to_time(rate, 96)
        st.plotly_chart(line_chart(rate, "ts", "status", y_title="开机率"), use_container_width=True)

    with tab_plan:
        st.caption("待接入检修计划字段：unit_id / 开始 / 结束 / 原因。")
        st.dataframe(u.groupby("unit_id")["status"].min().reset_index(),
                     hide_index=True, use_container_width=True)

st.info("待完善：陕西地图底图、分集团/分类型占比、必开必停标记。")
