"""PowerInsight 应用入口。

职责（M4）：
- 全局页面配置、侧边导航、首页总览
- 全局时间范围选择器（写入 st.session_state，供各页面读取）
- 数据就绪状态与文档入口

本文件改动需要群内通知，所有页面都依赖这里。
"""

import streamlit as st

from config.settings import APP_TITLE, APP_VERSION, COLORS, ensure_dirs
from utils.data_loader import available_datasets, load_dataset

st.set_page_config(
    page_title=APP_TITLE,
    page_icon="⚡",
    layout="wide",
    initial_sidebar_state="expanded",
)
ensure_dirs()


def _global_filters() -> None:
    """全局口径。各页面统一读 st.session_state["price_type"]。"""
    st.session_state.setdefault("price_type", "da")


def main() -> None:
    st.title(APP_TITLE)
    st.caption(
        f"v{APP_VERSION} · 陕西电力现货市场分析、电价预测与可视化看板 "
        "· 数据粒度 96 点 / 24 点 / 日 / 月"
    )

    _global_filters()

    with st.sidebar:
        st.header("全局口径")
        st.session_state["price_type"] = st.radio(
            "价格类型",
            ["da", "rt"],
            format_func=lambda x: "日前" if x == "da" else "实时",
            horizontal=True,
        )
        st.divider()
        st.caption("各页面统一读取侧边栏选择的全局口径。")

    left, right = st.columns([2, 1])

    with left:
        st.subheader("项目概览")
        st.markdown(
            """
            **PowerInsight** 是一个 6 人小组并行开发的电力市场分析应用，当前处于「骨架与布局」阶段。

            | 能力模块 | 主要指标 | 负责成员 |
            | --- | --- | --- |
            | 供需态势 | 负荷、风光水、联络线、竞价空间、峰谷 | M2 |
            | 气象与机组 | 10 城气象、81 台机组开停与检修 | M3 |
            | 现货与节点电价 | 日前/实时价、价差、37 节点 | M6 |
            | 断面阻塞 | 12 断面 0/1、阻塞电量与价差 | M6 |
            | 电价预测 | 96 点预测、置信区间、Top10 相似日 | M5 |
            | 用户用电 | 150 户偏差率、行业月报 | M5 |
            | 自动报告 | 日报六组指标、专题 tab | M6 |
            """
        )

        st.subheader("快速入口")
        st.markdown(
            "- 使用说明与目录：`README.md`\n"
            "- 数据字段与粒度：`docs/01-数据字典.md`\n"
            "- 读取接口约定：`docs/02-接口契约.md`\n"
            "- 分支与代码规范：`docs/03-开发规范.md`\n"
            "- 人员分工：`docs/00-团队分工.md`"
        )

    with right:
        st.subheader("数据就绪状态")
        status = available_datasets()
        ready = sum(1 for v in status.values() if v)
        st.metric("已接入数据集", f"{ready} / {len(status)}")
        st.dataframe(
            [{"数据集": k, "状态": "就绪" if v else "演示"} for k, v in status.items()],
            hide_index=True,
            use_container_width=True,
        )
        if ready == 0:
            st.info("当前全部为演示数据，页面可正常开发；数据快照就位后自动切换。")

    st.divider()
    st.subheader("现货日均价速览（最近 14 日）")
    df = load_dataset("spot_price")
    if df.empty:
        st.warning("未取到数据，请检查 data/processed 目录或快照。")
        return

    pt = st.session_state.get("price_type", "da")
    sub = df[(df["price_type"] == pt) & (df["energy_type"] == "all")]
    daily = sub.groupby("ds")["price"].mean().reset_index().tail(14)

    import plotly.graph_objects as go

    fig = go.Figure(
        go.Scatter(
            x=daily["ds"],
            y=daily["price"],
            mode="lines+markers",
            line={"color": COLORS["primary"], "width": 2},
            name="日均价",
        )
    )
    fig.update_layout(
        height=320,
        margin={"l": 10, "r": 10, "t": 30, "b": 10},
        xaxis_title="日期",
        yaxis_title="电价 (元/MWh)",
    )
    st.plotly_chart(fig, use_container_width=True)


if __name__ == "__main__":
    main()
