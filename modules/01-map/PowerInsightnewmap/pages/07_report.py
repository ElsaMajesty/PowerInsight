"""自动分析报告页（负责人：M6）。

数据：聚合 supply_day / spot_price / block / price_forecast / user_forecast
能力：日期选择 → 生成六组指标 → 导出 Markdown / HTML 报告
"""

from datetime import datetime

import streamlit as st

from config.settings import OUTPUT_DIR
from utils.common_chart import kpi_row, line_chart
from utils.data_loader import load_dataset, points_to_time
from utils.metrics import block_summary, deviation_rate, spread_stats

st.title("自动分析报告")
st.caption("选定日期一键生成当日市场分析，可导出 Markdown / HTML")

spot = load_dataset("spot_price")
blk = load_dataset("block")
supply = load_dataset("supply_day")
ufc = load_dataset("user_forecast")

with st.sidebar:
    day = st.selectbox("报告日期", sorted(spot["ds"].dt.date.unique()) if not spot.empty else [])
    fmt = st.radio("导出格式", ["markdown", "html"], horizontal=True)
    gen = st.button("生成报告", type="primary")

if spot.empty or day is None:
    st.stop()

da = spot[(spot["price_type"] == "da") & (spot["energy_type"] == "all") & (spot["ds"].dt.date == day)]
rt = spot[(spot["price_type"] == "rt") & (spot["energy_type"] == "all") & (spot["ds"].dt.date == day)]
supply_cur = supply[supply["ds"].dt.date == day] if not supply.empty else supply
blk_cur = blk[blk["ds"].dt.date == day] if not blk.empty else blk

st.subheader(f"{day} 六组指标")
ss = spread_stats(da["price"])
kpi_row([
    ("日前均价", f"{da['price'].mean():,.1f}" if not da.empty else "—", None),
    ("实时均价", f"{rt['price'].mean():,.1f}" if not rt.empty else "—", None),
    ("最大价差", f"{ss.get('max', 0):,.1f}", None),
    ("负荷峰值", f"{supply_cur['load_mw'].max():,.0f}" if not supply_cur.empty else "—", None),
    ("阻塞断面数", f"{blk_cur[blk_cur['blocked'] == 1]['section_id'].nunique()}" if not blk_cur.empty else "—", None),
    ("用户偏差 MAPE", f"{deviation_rate(ufc['yhat'], ufc['actual']).get('mape', 0)}%" if not ufc.empty else "—", None),
])

if not da.empty:
    st.plotly_chart(line_chart(points_to_time(da, 96), "ts", "price", y_title="元/MWh"),
                    use_container_width=True)

st.subheader("报告正文预览")
body = f"""# {day} 陕西电力市场日报

## 一、价格
- 日前均价：{da['price'].mean():,.1f} 元/MWh
- 实时均价：{rt['price'].mean():,.1f} 元/MWh

## 二、供需
- 负荷峰值：{supply_cur['load_mw'].max():,.0f} MW（时点 {supply_cur.loc[supply_cur['load_mw'].idxmax(), 'point'] if not supply_cur.empty else '—'}
- 风光合计最大出力：{(supply_cur['wind_mw'] + supply_cur['solar_mw']).max():,.0f} MW

## 三、阻塞
- 发生阻塞断面：{blk_cur[blk_cur['blocked'] == 1]['section_id'].nunique() if not blk_cur.empty else 0} 个

## 四、用电
- 用户数：{ufc['user_id'].nunique() if not ufc.empty else 0}
"""
st.markdown(body)

if gen:
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    suffix = "md" if fmt == "markdown" else "html"
    path = OUTPUT_DIR / f"report_{day}.{suffix}"
    path.write_text(body if fmt == "markdown" else f"<pre>{body}</pre>", encoding="utf-8")
    st.success(f"已生成：{path}")
    st.download_button("下载报告", path.read_text(encoding="utf-8"),
                       file_name=path.name)

st.info("待完善：四个专题 tab（新能源、阻塞、用户、价格）、逐时段六组指标表、Html 模板美化。")
