-- PowerInsight 本地库结构（SQLite 3）
-- 口径：一天一文件 → 规范化成"日期 + 点位/对象 + 数值"的长表，界面按日期切片查询。
-- 时间：全部点位时间用 'HH:MM'（最后一点为 24:00），日期用 'YYYY-MM-DD'。

PRAGMA journal_mode = WAL;
PRAGMA synchronous = OFF;

-- ---------------------------------------------------------------- 目录与日历

CREATE TABLE IF NOT EXISTS catalog (
    category    TEXT,        -- 01 地图 / 02 实时电价 / 03 供需 / 04 预测
    category_name TEXT,
    sub_class   TEXT,
    module      TEXT,
    data_class  TEXT,
    unit        TEXT,
    granularity TEXT,
    files       INTEGER,
    size_mb     REAL,
    start_date  TEXT,
    end_date    TEXT
);

CREATE TABLE IF NOT EXISTS calendar (
    date    TEXT PRIMARY KEY,
    year    INTEGER,
    month   INTEGER,
    day     INTEGER,
    weekday INTEGER,          -- 1=周一 … 7=周日
    quarter INTEGER
);

-- ---------------------------------------------------------------- 01 地图

-- 机组台账（跨日期合并，不重复）
CREATE TABLE IF NOT EXISTS unit (
    plant      TEXT,
    region     TEXT,
    city       TEXT,
    unit_name  TEXT,
    capacity   REAL,
    must_run   INTEGER,
    PRIMARY KEY (plant, unit_name)
);

-- 每日机组开停（每机组当天开了几个点）
CREATE TABLE IF NOT EXISTS unit_status_day (
    date    TEXT,
    plant   TEXT,
    unit_name TEXT,
    on_points INTEGER,        -- 0..96
    PRIMARY KEY (date, plant, unit_name)
);

-- 每日全网开机容量曲线（96 点）
CREATE TABLE IF NOT EXISTS unit_capacity_curve (
    date  TEXT,
    point INTEGER,
    time  TEXT,
    mw    REAL,
    PRIMARY KEY (date, point)
);

-- 每日机组汇总
CREATE TABLE IF NOT EXISTS unit_day_summary (
    date TEXT PRIMARY KEY,
    open_units INTEGER,
    must_open_units INTEGER,
    off_units INTEGER,
    total_capacity_mw REAL,
    open_capacity_mw REAL,
    open_ratio REAL,
    latest_data_time TEXT
);

-- 节点（37 个）台账 + 每日 96 点电价
CREATE TABLE IF NOT EXISTS node (
    name     TEXT PRIMARY KEY,
    voltage  INTEGER,
    city     TEXT,
    region   TEXT,
    lng      REAL,
    lat      REAL
);

CREATE TABLE IF NOT EXISTS node_price (
    date  TEXT,
    node  TEXT,
    point INTEGER,
    price REAL,
    PRIMARY KEY (date, node, point)
) WITHOUT ROWID;

-- 每日节点电价统计（每节点当日均值/极值/阻塞）
CREATE TABLE IF NOT EXISTS node_day_stat (
    date TEXT,
    node TEXT,
    avg_price REAL,
    max_price REAL,
    min_price REAL,
    congested INTEGER,
    PRIMARY KEY (date, node)
);

-- 每日：按地市 / 集团 / 类型三维汇总（机组分布地图页）
CREATE TABLE IF NOT EXISTS map_city_day (
    date TEXT, city TEXT, region TEXT,
    units INTEGER, open_units INTEGER, shut_units INTEGER,
    open_rate REAL, capacity_mw REAL,
    PRIMARY KEY (date, city)
);

CREATE TABLE IF NOT EXISTS map_group_day (
    date TEXT, grp TEXT,
    units INTEGER, open_units INTEGER, shut_units INTEGER,
    capacity_mw REAL, open_capacity_mw REAL, open_rate REAL,
    PRIMARY KEY (date, grp)
);

CREATE TABLE IF NOT EXISTS map_type_day (
    date TEXT, unit_type TEXT,
    units INTEGER, capacity_mw REAL, open_units INTEGER, open_rate REAL,
    PRIMARY KEY (date, unit_type)
);

CREATE TABLE IF NOT EXISTS map_day_overview (
    date TEXT PRIMARY KEY,
    total_units INTEGER, total_capacity_mw REAL, open_capacity_ratio REAL,
    open_capacity_curve TEXT,      -- 96 点 JSON
    data_time TEXT
);

-- 月度：检修 / 必开必停 / 分区概况 / 节点月报
CREATE TABLE IF NOT EXISTS maintenance (
    month TEXT,
    seq   INTEGER,
    owner TEXT,
    device TEXT,
    level TEXT,
    capacity_mw REAL,
    start_time TEXT,
    end_time   TEXT,
    days REAL
);

CREATE TABLE IF NOT EXISTS must_run (
    month TEXT,
    date TEXT,
    unit_code TEXT,
    unit_name TEXT,
    capacity_mw REAL,
    status TEXT,          -- 必开 / 必停
    reason TEXT
);

CREATE TABLE IF NOT EXISTS region_profile (
    month TEXT,
    region TEXT,
    units INTEGER,
    open_units INTEGER,
    shut_units INTEGER,
    capacity_mw REAL,
    open_capacity_mw REAL,
    open_rate REAL,
    load_share REAL,
    avg_load_mw REAL,
    renew_share REAL
);

CREATE TABLE IF NOT EXISTS node_month (
    month TEXT,
    node TEXT,
    voltage TEXT,
    city TEXT,
    avg_price REAL,
    max_price REAL,
    min_price REAL,
    congested_days INTEGER,
    congested_hours REAL,
    rank INTEGER
);

-- ---------------------------------------------------------------- 02 实时电价

-- 现货出清：category ∈ 全部类型/新能源/火电，data_type ∈ da/rt
CREATE TABLE IF NOT EXISTS spot (
    date TEXT,
    category TEXT,
    data_type TEXT,
    point INTEGER,
    time TEXT,
    energy_mwh REAL,
    price REAL,
    PRIMARY KEY (date, category, data_type, point)
) WITHOUT ROWID;

CREATE TABLE IF NOT EXISTS spot_day_summary (
    date TEXT,
    category TEXT,
    da_energy REAL,
    da_price REAL,
    rt_energy REAL,
    rt_price REAL,
    morning_energy REAL,
    morning_price REAL,
    noon_energy REAL,
    noon_price REAL,
    evening_energy REAL,
    evening_price REAL,
    PRIMARY KEY (date, category)
);

-- 现货价差（日前 − 实时）
CREATE TABLE IF NOT EXISTS spot_spread (
    date TEXT,
    point INTEGER,
    time TEXT,
    spread REAL,
    cls TEXT,
    PRIMARY KEY (date, point)
) WITHOUT ROWID;

CREATE TABLE IF NOT EXISTS spread_month (
    month TEXT,
    cls TEXT,
    ratio REAL
);

-- 中长期交易行情（月，24 点视图）
CREATE TABLE IF NOT EXISTS trade_month (
    month TEXT,
    period TEXT,
    trade_type TEXT,
    volume REAL,
    price REAL
);

CREATE TABLE IF NOT EXISTS trade_month_summary (
    month TEXT,
    trade_type TEXT,
    volume REAL,
    price REAL,
    morning_volume REAL, morning_price REAL,
    noon_volume REAL,   noon_price REAL,
    evening_volume REAL, evening_price REAL
);

-- 月度每日融合成交
CREATE TABLE IF NOT EXISTS fused_trade (
    month TEXT,
    date TEXT,
    volume REAL,
    high REAL,
    low REAL,
    weighted_avg REAL
);

-- ---------------------------------------------------------------- 03 供需

-- 供需平衡六条曲线：data_type ∈ 日前/实时
CREATE TABLE IF NOT EXISTS supply (
    date TEXT,
    data_type TEXT,
    point INTEGER,
    time TEXT,
    load_tie_line REAL,
    wind_total REAL,
    solar_total REAL,
    hydro_total REAL,
    non_market_fire REAL,
    clearing_space REAL,
    PRIMARY KEY (date, data_type, point)
) WITHOUT ROWID;

CREATE TABLE IF NOT EXISTS supply_day_summary (
    date TEXT,
    data_type TEXT,
    load_peak REAL,
    load_valley REAL,
    load_avg REAL,
    load_rate REAL,
    renew_share REAL,
    space_avg REAL,
    PRIMARY KEY (date, data_type)
);

CREATE TABLE IF NOT EXISTS supply_month (
    month TEXT,
    days INTEGER,
    peak_load_mw REAL,
    valley_load_mw REAL,
    avg_load_mw REAL,
    renew_mwh REAL,
    renew_share REAL,
    avg_space_mw REAL
);

-- 断面阻塞
CREATE TABLE IF NOT EXISTS congestion_section (
    date TEXT,
    section TEXT,
    block_count INTEGER,
    block_hours REAL,
    block_mwh REAL,
    max_spread REAL
);

CREATE TABLE IF NOT EXISTS congestion_curve (
    date TEXT,
    point INTEGER,
    time TEXT,
    spread REAL,
    PRIMARY KEY (date, point)
) WITHOUT ROWID;

CREATE TABLE IF NOT EXISTS congestion_day (
    date TEXT PRIMARY KEY,
    blocked_sections INTEGER,
    total_block_mwh REAL
);

-- 气象：每城市每要素按日聚合（96 点存均值/极值，避免 2700 万行）
CREATE TABLE IF NOT EXISTS weather_day (
    date TEXT,
    city TEXT,
    region TEXT,
    element TEXT,
    avg_value REAL,
    max_value REAL,
    min_value REAL,
    PRIMARY KEY (date, city, element)
);

-- 煤价
CREATE TABLE IF NOT EXISTS coal_day (
    month TEXT,
    date TEXT,
    grade TEXT,
    price REAL
);

CREATE TABLE IF NOT EXISTS coal_index (
    month TEXT,
    name TEXT,
    date TEXT,
    value REAL
);

CREATE TABLE IF NOT EXISTS coal_port (
    month TEXT,
    date TEXT,
    stock REAL,
    in_flow REAL,
    out_flow REAL,
    anchor_ship REAL,
    pre_arrive_ship REAL
);

CREATE TABLE IF NOT EXISTS coal_plant (
    month TEXT,
    date TEXT,
    consumption REAL,
    stock REAL,
    available_days REAL
);

-- 150 户用电
CREATE TABLE IF NOT EXISTS load_day (
    date TEXT PRIMARY KEY,
    account_count INTEGER,
    pred_mwh REAL,
    act_mwh REAL,
    deviation REAL,
    deviation_rate REAL
);

CREATE TABLE IF NOT EXISTS load_industry (
    date TEXT,
    industry TEXT,
    pred_mwh REAL,
    act_mwh REAL,
    deviation_rate REAL
);

-- ---------------------------------------------------------------- 04 预测

-- 多日预测：run_date 出报，target_date 被预测日，96 点
CREATE TABLE IF NOT EXISTS forecast_multi (
    run_date TEXT,
    target_date TEXT,
    price_type TEXT,
    point INTEGER,
    time TEXT,
    value REAL
);

CREATE TABLE IF NOT EXISTS forecast_multi_day (
    run_date TEXT,
    target_date TEXT,
    price_type TEXT,
    early_avg REAL,
    noon_avg REAL,
    evening_avg REAL,
    max_price REAL,
    min_price REAL,
    arith_mean REAL
);

-- 旬度预测：run_date 出报，10 天 × 24 点
CREATE TABLE IF NOT EXISTS forecast_ten (
    run_date TEXT,
    target_date TEXT,
    point INTEGER,
    time TEXT,
    value REAL
);

CREATE TABLE IF NOT EXISTS forecast_ten_day (
    run_date TEXT,
    target_date TEXT,
    early REAL, noon REAL, evening REAL, arith_mean REAL
);

-- 月度预测：month × 24 点 × 每日
CREATE TABLE IF NOT EXISTS forecast_month (
    month TEXT,
    target_date TEXT,
    point INTEGER,
    time TEXT,
    value REAL
);

CREATE TABLE IF NOT EXISTS forecast_month_day (
    month TEXT,
    target_date TEXT,
    arith_mean REAL, early REAL, noon REAL, evening REAL, max_price REAL, min_price REAL
);

-- 相似日
CREATE TABLE IF NOT EXISTS similar_day (
    run_date TEXT,
    rank INTEGER,
    date TEXT,
    total_rate REAL,
    load_rate REAL,
    tie_line_rate REAL,
    renew_rate REAL,
    space_rate REAL
);

-- 月度分析报告
CREATE TABLE IF NOT EXISTS report_month (
    month TEXT,
    target_date TEXT,
    category TEXT,      -- dayAhead / fireDayAhead / newEnergyDayAhead / realTime / ...
    energy REAL,
    price REAL
);

CREATE TABLE IF NOT EXISTS report_month_summary (
    month TEXT,
    key TEXT,
    value REAL
);

-- ---------------------------------------------------------------- 索引

CREATE INDEX IF NOT EXISTS idx_spot_date ON spot(date);
CREATE INDEX IF NOT EXISTS idx_supply_date ON supply(date);
CREATE INDEX IF NOT EXISTS idx_node_price_date ON node_price(date);
CREATE INDEX IF NOT EXISTS idx_node_day_stat_date ON node_day_stat(date);
CREATE INDEX IF NOT EXISTS idx_unit_status_date ON unit_status_day(date);
CREATE INDEX IF NOT EXISTS idx_fc_multi_run ON forecast_multi(run_date);
CREATE INDEX IF NOT EXISTS idx_fc_multi_target ON forecast_multi(target_date);
CREATE INDEX IF NOT EXISTS idx_fc_ten_run ON forecast_ten(run_date);
CREATE INDEX IF NOT EXISTS idx_fc_month_month ON forecast_month(month);
CREATE INDEX IF NOT EXISTS idx_congestion_date ON congestion_section(date);
CREATE INDEX IF NOT EXISTS idx_mustrun_month ON must_run(month);
CREATE INDEX IF NOT EXISTS idx_weather_date ON weather_day(date);

-- 导入台账
CREATE TABLE IF NOT EXISTS etl_run (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    started_at TEXT,
    finished_at TEXT,
    source_root TEXT,
    date_from TEXT,
    date_to TEXT,
    days INTEGER,
    note TEXT
);