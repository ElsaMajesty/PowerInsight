// 全局上下文：后端健康状态 + 可用快照日期
//
// App 启动时打一次 /api/health：
//   - 拿到 snapshotDate 作为所有数据页的默认日期（旧版用 new Date() 导致必然 404）；
//   - snapshotReady=false 时在页面顶部提示"后端在线但数据未就绪"。

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { FALLBACK_SNAPSHOT_DATE } from '../config';
import { fetchHealth } from '../api/endpoints';

const AppContext = createContext({
  health: null,
  healthError: null,
  snapshotDate: FALLBACK_SNAPSHOT_DATE,
  availableDates: [FALLBACK_SNAPSHOT_DATE],
  baseUrl: '',
  refreshHealth: () => {},
});

export function AppProvider({ children }) {
  const [health, setHealth] = useState(null);
  const [healthError, setHealthError] = useState(null);

  const loadHealth = useCallback(() => {
    fetchHealth()
      .then((res) => {
        setHealth(res);
        setHealthError(null);
      })
      .catch((error) => {
        setHealth(null);
        setHealthError(error);
      });
  }, []);

  useEffect(() => {
    loadHealth();
  }, [loadHealth]);

  const snapshotDate = (health && health.snapshotDate) || FALLBACK_SNAPSHOT_DATE;
  const availableDates = useMemo(() => [snapshotDate], [snapshotDate]);

  const value = useMemo(
    () => ({ health, healthError, snapshotDate, availableDates, refreshHealth: loadHealth }),
    [health, healthError, snapshotDate, availableDates, loadHealth],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export const useApp = () => useContext(AppContext);
export default AppContext;
