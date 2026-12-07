"""现货与节点电价页（负责人：M6）。

数据：spot_price（全部/新能源/火电 × 日前/实时 × 96 点）、price_spread（价差）、
      node_price（37 节点 × 96 点）、zone_month（分区月报）
展示：日前实时对比、价差分布、节点电价热力、分区画像
"""

import streamlit as st

from utils.common_chart import heatmap, kpi_row, line_chart, pie_chart
from utils.data_loader import load_dataset, points_to_time
from utils.metrics import spread_stats

st.title("现货与节点电价")
st.caption("日前 / 实时、分能源类型、37 节点电价与价差")

spot = load_dataset("spot_price")
spread = load_dataset("price_spread")
nodes = load_dataset("node_price")

with st.sidebar:
    price_type = st.radio("价格口径", ["da", "rt"],
                          format_func=lambda x: "日前" if x == "da" else "实时", horizontal=True)
    energy = st.radio("能源类型", ["all", "re", "thermal"],
                      format_func=lambda x: {"all": "全部", "re": "新能源", "thermal": "火电"}[x],
                      horizontal=True)
    day = st.selectbox("日期", sorted(spot["ds"].dt.date.unique())
                       if not spot.empty else [])

if spot.empty:
    st.stop()

cur = points_to_time(
    spot[(spot["price_type"] == price_type) & (spot["energy_type"] == energy)
         & (spot["ds"].dt.date == day)], 96
)

stats = spread_stats(cur["price"])
if stats:
    kpi_row([
        ("日均价 (元/MWh)", f"{cur['price'].mean():,.1f}", None),
        ("最高", f"{stats['max']:,.1f}", None),
        ("最低", f"{stats['min']:,.1f}", None),
        ("价差点数", f"{len(cur)}", None),
    ])

st.subheader("日前 vs 实时")
if day is not None:
    d = spot[(spot["energy_type"] == energy) & (spot["ds"].dt.date == day)]
    da = points_to_time(d[d["price_type"] == "da"], 96)[["ts", "price"]].rename(columns={"price": "da"})
    rt = points_to_time(d[d["price_type"] == "rt"], 96)[["ts", "price"]].rename(columns={"price": "rt"})
    if not da.empty and not rt.empty:
        merged = da.merge(rt, on="ts", how="outer").sort_values("ts")
        st.plotly_chart(line_chart(merged, "ts", ["da", "rt"], y_title="元/MWh"),
                        use_container_width=True)

st.subheader("现货价差（日前 - 实时）")
if not spread.empty:
    s = points_to_time(spread[spread["ds"].dt.date == day], 96)
    st.plotly_chart(line_chart(s, "ts", "spread", y_title="元/MWh"), use_container_width=True)
    ss = spread_stats(s["spread"])
    if ss:
        st.plotly_chart(
            pie_chart(
                [{"类别": "正价差", "占比": ss["ratio_pos"]},
                 {"类别": "负价差", "占比": ss["ratio_neg"]},
                 {"类别": "零价差", "占比": ss["ratio_zero"]}],
                "类别", "占比", height=300,
            ),
            use_container_width=True,
        )

st.subheader("节点电价热力（37 节点 × 时点）")
if not nodes.empty:
    n = nodes[(nodes["price_type"] == price_type) & (nodes["ds"].dt.date == day)].copy()
    n["hour"] = (n["point"] - 1) // 4 + 1
    st.plotly_chart(heatmap(n, "hour", "node_id", "price", height=520), use_container_width=True)

st.subheader("分区月报")
zdf = load_dataset("zone_month")
if not zdf.empty:
    st.dataframe(zdf, hide_index=True, use_container_width=True)

st.info("待完善：节点拥堵分量拆分、分区画像雷达图、K 线与成交历史接入。")
