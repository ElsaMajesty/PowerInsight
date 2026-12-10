// 全局上下文：数据服务健康状态 + 可用日期全集 + 当前选中日期
//
// 与旧版差异：数据来源从 Node-RED 快照（单日）换成本地 SQLite（2020-01-01 ~ 2026-12-31）。
// 启动流程：/api/health 拿库区间 → /api/meta/dates 拿全量日期 → 默认日期取「不晚于今天」的最后一天。
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { FALLBACK_SNAPSHOT_DATE } from '../config';
import { fetchHealth, fetchDates } from '../api/data';

const AppContext = createContext({
  health: null,
  healthError: null,
  snapshotDate: FALLBACK_SNAPSHOT_DATE,
  date: FALLBACK_SNAPSHOT_DATE,
  setDate: () => {},
  availableDates: [FALLBACK_SNAPSHOT_DATE],
  years: [],
  loading: true,
  refresh: () => {},
});

const todayStr = () => {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

export function AppProvider({ children }) {
  const [health, setHealth] = useState(null);
  const [healthError, setHealthError] = useState(null);
  const [allDates, setAllDates] = useState([]);
  const [date, setDate] = useState(FALLBACK_SNAPSHOT_DATE);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const h = await fetchHealth();
      setHealth(h);
      setHealthError(null);
      const res = await fetchDates();
      const dates = (res && res.dates) || [];
      setAllDates(dates);
      if (dates.length) {
        const today = todayStr();
        const within = dates.filter((d) => d <= today);
        setDate(within.length ? within[within.length - 1] : dates[dates.length - 1]);
      }
    } catch (error) {
      setHealth(null);
      setHealthError(error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const availableDates = useMemo(
    () => (allDates.length ? allDates : [FALLBACK_SNAPSHOT_DATE]),
    [allDates],
  );
  const years = useMemo(() => {
    const set = new Set(availableDates.map((d) => d.slice(0, 4)));
    return Array.from(set).sort();
  }, [availableDates]);

  const value = useMemo(
    () => ({
      health,
      healthError,
      snapshotDate: date,
      date,
      setDate,
      availableDates,
      years,
      loading,
      refresh: load,
    }),
    [health, healthError, date, availableDates, years, loading, load],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export const useApp = () => useContext(AppContext);
export default AppContext;