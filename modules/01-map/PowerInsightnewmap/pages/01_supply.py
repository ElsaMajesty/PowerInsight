"""供需态势页（负责人：M2）。

数据：supply_day（96 点日粒度）、supply_month（月度统计）
展示：负荷与联络线、风光水出力、竞价空间双口径、日峰谷统计、月度趋势
"""

import streamlit as st

from utils.common_chart import area_stack, bar_chart, kpi_row, line_chart
from utils.data_loader import load_dataset, points_to_time
from utils.metrics import peak_valley

st.title("供需态势")
st.caption("96 点分时供需、竞价空间双口径（实际 / 预测）与峰谷特征")

df = load_dataset("supply_day")
if df.empty:
    st.stop()

dates = sorted(df["ds"].dt.date.unique())
with st.sidebar:
    day = st.selectbox("选择日期", dates, index=len(dates) - 1)
    show_month = st.toggle("显示月度统计", value=False)

cur = points_to_time(df[df["ds"].dt.date == day], 96)

# 指标卡片（M2 接入 metrics.peak_valley 后改为真实计算）
pv = peak_valley(cur, "load_mw")
if not pv.empty:
    row = pv.iloc[0]
    kpi_row([
        ("负荷峰值 (MW)", f"{row['peak']:,.0f}", None),
        ("负荷谷值 (MW)", f"{row['valley']:,.0f}", None),
        ("峰谷差 (MW)", f"{row['pv_diff']:,.0f}", None),
        ("峰谷比", f"{row['pv_ratio']}", None),
    ])

st.subheader("负荷与联络线")
st.plotly_chart(
    line_chart(cur, "ts", ["load_mw", "tie_line_mw"], y_title="MW"),
    use_container_width=True,
)

st.subheader("电源结构（堆叠）")
st.plotly_chart(
    area_stack(cur, "ts", ["thermal_mw", "wind_mw", "solar_mw", "hydro_mw"]),
    use_container_width=True,
)

st.subheader("竞价空间：实际 vs 预测")
st.plotly_chart(
    line_chart(cur, "ts", ["bid_space_act", "bid_space_fcst"], y_title="MW"),
    use_container_width=True,
)

st.subheader("点值明细")
st.dataframe(
    cur[["point", "ts", "load_mw", "wind_mw", "solar_mw", "hydro_mw",
         "thermal_mw", "tie_line_mw", "bid_space_act", "bid_space_fcst"]],
    hide_index=True,
    use_container_width=True,
)

if show_month:
    st.subheader("月度统计")
    mdf = load_dataset("supply_month")
    st.plotly_chart(bar_chart(mdf, "month", "load_mw", height=300), use_container_width=True)
    st.dataframe(mdf, hide_index=True, use_container_width=True)

st.info("待完善：日峰谷时点标注、月度同比环比、火电竞价空间边界校验。")
