import { useEffect, useState } from 'react';

export function shanghaiNow(now = Date.now()) {
  return new Date(now + 8 * 3600000).toISOString().slice(0, 16);
}

export function useShanghaiClock() {
  const [stamp, setStamp] = useState(shanghaiNow);
  useEffect(() => {
    const timer = setInterval(() => setStamp(shanghaiNow()), 1000);
    return () => clearInterval(timer);
  }, []);
  return stamp;
}

export function lastMapPoint(date, today, minute, forecast) {
  if (forecast || date < today) return 95;
  return date === today ? Math.floor(minute / 15) - 1 : -1;
}

export function useMarketWindow(availableDates) {
  const stamp = useShanghaiClock();
  const [forecast, setForecast] = useState(false);
  const today = stamp.slice(0, 10);
  const minutes = Number(stamp.slice(11, 13)) * 60 + Number(stamp.slice(14));
  const includes = date => forecast || date < today || (date === today && minutes >= 15);
  return {
    forecast, setForecast, today, includes,
    dates: availableDates.filter(includes),
    count: (date, points = 96) => forecast || date < today ? points : date === today ? Math.floor(minutes * points / 1440) : 0,
    complete: date => forecast || date < today,
    monthComplete: month => forecast || month < today.slice(0, 7),
    cutoff: today + ' ' + String(Math.floor(minutes / 60)).padStart(2, '0') + ':' +
      String(Math.floor(minutes % 60 / 15) * 15).padStart(2, '0'),
  };
}
