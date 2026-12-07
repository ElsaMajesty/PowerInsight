"""用户用电预测偏差页（负责人：M5）。

数据：user_profile（150 户档案）、user_forecast（预测/实际/偏差率）、user_month（月汇总排行）
展示：偏差率排行、行业对比、单户曲线、30 日汇总
"""

import streamlit as st

from utils.common_chart import bar_chart, kpi_row, line_chart
from utils.data_loader import load_dataset
from utils.metrics import deviation_rate

st.title("用户用电预测偏差")
st.caption("150 户用户预测 vs 实际、偏差率排行与行业月报")

prof = load_dataset("user_profile")
fc = load_dataset("user_forecast")
months = load_dataset("user_month")

if fc.empty:
    st.stop()

fc = fc.merge(prof, on="user_id", how="left")

with st.sidebar:
    region = st.multiselect("区域", ["陕北", "关中", "陕南"], default=["陕北", "关中", "陕南"])
    industry = st.multiselect("行业", sorted(fc["industry"].dropna().unique()),
                             default=sorted(fc["industry"].dropna().unique())[:4])

sel = fc[fc["region"].isin(region) & fc["industry"].isin(industry)]

metrics = deviation_rate(sel["yhat"], sel["actual"])
if metrics:
    kpi_row([
        ("户数", f"{sel['user_id'].nunique()}", None),
        ("MAPE", f"{metrics['mape']}%", None),
        ("系统偏差", f"{metrics['bias']}%", None),
        ("超 10% 偏差占比", f"{metrics['over_10pct']}%", None),
    ])

st.subheader("偏差率 Top20 用户")
top = (
    sel.groupby(["user_id", "industry"])["dev_rate"]
    .agg(["mean", "max"]).reset_index()
    .assign(abs_mean=lambda d: d["mean"].abs())
    .sort_values("abs_mean", ascending=False).head(20)
)
st.plotly_chart(bar_chart(top, "user_id", "mean", height=340), use_container_width=True)

st.subheader("行业平均偏差")
by_ind = sel.groupby("industry")["dev_rate"].mean().reset_index()
st.plotly_chart(bar_chart(by_ind, "industry", "dev_rate", height=300), use_container_width=True)

st.subheader("单户预测 vs 实际")
user = st.selectbox("选择用户", sorted(sel["user_id"].unique()))
u = sel[sel["user_id"] == user].sort_values("ds")
if not u.empty:
    st.plotly_chart(line_chart(u, "ds", ["yhat", "actual"], y_title="负荷"), use_container_width=True)

st.subheader("月度偏差与排行")
if not months.empty:
    st.dataframe(months.sort_values(["month", "rank"]), hide_index=True, use_container_width=True)

st.info("待完善：30 日汇总趋势图、行业月报两张专题表、异常户原因标注。")
