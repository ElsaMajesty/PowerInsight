"""断面阻塞分析页（负责人：M6）。

数据：block（12 断面 × 96 点 0/1、阻塞电量、阻塞时长、价差）
展示：断面阻塞时长/电量排行、阻塞价差曲线、与电价的联动
"""

import streamlit as st

from utils.common_chart import bar_chart, kpi_row, line_chart, heatmap
from utils.data_loader import load_dataset, points_to_time
from utils.metrics import block_summary

st.title("断面阻塞")
st.caption("12 个断面 96 点阻塞状态、阻塞电量与价差")

blk = load_dataset("block")
if blk.empty:
    st.stop()

with st.sidebar:
    section = st.selectbox("断面", sorted(blk["section_id"].unique()))
    day = st.selectbox("日期", sorted(blk["ds"].dt.date.unique()))

summary = block_summary(blk)
kpi_row([
    ("断面数", f"{blk['section_id'].nunique()}", None),
    ("阻塞总时长 (h)", f"{summary['block_hours'].sum():,.2f}", None),
    ("阻塞总电量 (MWh)", f"{summary['block_energy_mwh'].sum():,.0f}", None),
    ("平均价差 (元/MWh)", f"{summary['avg_spread'].mean():,.1f}", None),
])

st.subheader("断面阻塞排行")
st.plotly_chart(bar_chart(summary, "section_id", "block_hours", height=320), use_container_width=True)
st.dataframe(summary, hide_index=True, use_container_width=True)

st.subheader(f"断面 {section} 的动态（{day}）")
sub = points_to_time(blk[(blk["section_id"] == section) & (blk["ds"].dt.date == day)], 96)
if not sub.empty:
    st.plotly_chart(line_chart(sub, "ts", ["spread", "blocked"], y_title="价差 / 状态"),
                    use_container_width=True)

st.subheader("断面 × 时点阻塞矩阵")
m = blk[blk["ds"] == sorted(blk["ds"].unique())[0]].copy()
m["hour"] = (m["point"] - 1) // 4 + 1
st.plotly_chart(heatmap(m, "hour", "section_id", "blocked", height=420, colorscale="Blues"),
                use_container_width=True)

st.caption("联动待接入：点选断面 → 自动带出同期电价与开机情况（M4 交互模块负责）。")
