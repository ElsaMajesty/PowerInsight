"""电价预测与相似日页（负责人：M5）。

数据：price_forecast（多日 4×96 预测 + 置信区间）、similar_day（Top10 相似日）
展示：96 点预测与区间、多日对比、误差指标、相似日曲线叠加
"""

import streamlit as st

from utils.common_chart import forecast_band, kpi_row, line_chart
from utils.data_loader import load_dataset, points_to_time

st.title("电价预测与相似日")
st.caption("96 点日前/实时电价预测、置信区间与 Top10 相似日检索")

fc = load_dataset("price_forecast")
sim = load_dataset("similar_day")
actual = load_dataset("spot_price")

with st.sidebar:
    horizon = st.selectbox("预测时长（天）", sorted(fc["horizon"].unique()) if not fc.empty else [0])
    day = st.selectbox("基线日期", sorted(fc["ds"].dt.date.unique()) if not fc.empty else [])

if fc.empty:
    st.stop()

f = points_to_time(fc[(fc["horizon"] == horizon) & (fc["ds"].dt.date == day)], 96)

# 叠加真实日前电价作对比
base = actual[(actual["price_type"] == "da") & (actual["energy_type"] == "all")
              & (actual["ds"].dt.date == day)]
if not base.empty:
    f = f.merge(points_to_time(base, 96)[["ts", "price"]].rename(columns={"price": "actual"}),
                on="ts", how="left")

if not f.empty:
    mape = ((f["yhat"] - f["actual"]).abs() / f["actual"]).mean() * 100
    kpi_row([
        ("预测均价 (元/MWh)", f"{f['yhat'].mean():,.1f}", None),
        ("实际均价", f"{f['actual'].mean():,.1f}" if "actual" in f else "—", None),
        ("MAPE", f"{mape:.2f}%" if mape == mape else "—", None),
        ("模型", f["model"].iloc[0] if "model" in f else "—", None),
    ])

    st.subheader("预测曲线 + 置信区间")
    st.plotly_chart(forecast_band(f, "ts", actual="actual"), use_container_width=True)

    st.subheader("分时点明细")
    st.dataframe(f[[c for c in ["point", "ts", "yhat", "yhat_lower", "yhat_upper", "actual"] if c in f]],
                 hide_index=True, use_container_width=True)

st.divider()
st.subheader("相似日 Top10")
if not sim.empty:
    st.dataframe(sim.sort_values("rank"), hide_index=True, use_container_width=True)
    st.caption("曲线叠加需解析 zone_curve 字段，待 M5 接入 DTW 结果后完善。")
else:
    st.warning("暂无相似日结果，请先运行 model/ 下的检索脚本。")

st.info("待完善：多模型对比（LightGBM / TFT）、分场景误差（阻塞、新能源大发、煤价冲高）、因子重要性图。")
