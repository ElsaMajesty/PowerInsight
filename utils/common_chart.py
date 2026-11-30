def candle_chart(
    df: pd.DataFrame,
    x: str,
    title: str | None = None,
    height: int = 420,
) -> go.Figure:
    """电力现货 K 线（需要列 open/high/low/close，可选 limit_up/limit_down、volume）。"""
