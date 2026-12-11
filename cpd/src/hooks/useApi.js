// 统一的数据请求 hook：加载态 / 错误态 / 下拉刷新 / 定时轮询（页面不可见时自动暂停）
//
// 用法：
//   const { data, error, loading, refreshing, refresh, reload } = useApi(
//     () => fetchPriceSeries(date, type, points),
//     [date, type, points],
//   );
// 轮询：useApi(fetcher, deps, { pollMs: 5000 })

import { useCallback, useEffect, useRef, useState } from 'react';
import { useIsFocused } from '@react-navigation/native';

export default function useApi(fetcher, deps = [], options = {}) {
  const { pollMs = 0, skip = false, clearOnLoad = false } = options;
  const [state, setState] = useState({ data: null, error: null, loading: true, refreshing: false });

  const focused = useIsFocused();
  const alive = useRef(true);
  const seq = useRef(0);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const run = useCallback(
    async (mode = 'load') => {
      if (skip) return;
      const mine = seq.current + 1;
      seq.current = mine;
      if (mode !== 'silent') {
        setState((s) => ({
          ...s,
          data: mode === 'load' && clearOnLoad ? null : s.data,
          loading: mode === 'load',
          refreshing: mode === 'refresh',
          error: mode === 'load' ? null : s.error,
        }));
      }
      try {
        const data = await fetcher();
        if (!alive.current || mine !== seq.current) return;
        setState({ data, error: null, loading: false, refreshing: false });
      } catch (error) {
        if (!alive.current || mine !== seq.current) return;
        setState((s) => ({ ...s, error, loading: false, refreshing: false }));
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    deps,
  );

  // 参数变化时整体重载
  useEffect(() => {
    if (skip) return;
    run('load');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run, skip]);

  // 轮询：只在页面处于前units且当前 Tab 可见时进行
  useEffect(() => {
    if (!pollMs || skip || !focused) return undefined;
    const timer = setInterval(() => run('silent'), pollMs);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run, pollMs, focused, skip]);

  const refresh = useCallback(() => run('refresh'), [run]);
  const reload = useCallback(() => run('load'), [run]);

  return { ...state, refresh, reload, setData: (updater) => setState((s) => ({ ...s, data: typeof updater === 'function' ? updater(s.data) : updater })) };
}
