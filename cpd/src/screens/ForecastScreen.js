// 预测页 —— 三个预测周期：多日（4 天 · 96 点）/ 旬度（10 天 · 24 点）/ 月度（31 天 · 24 点）
//          + 相似日匹配。全部读本地库里已算好的预测结果，App 不做任何重算。
import React, { useMemo, useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import { fetchForecastMonth, fetchForecastMulti, fetchForecastTen, fetchSimilar } from '../api/data';
import useApi from '../hooks/useApi';
import LineChart from '../components/LineChart';
import Segmented from '../components/Segmented';
import { Card, Row, Kpi, KpiRow } from '../components/Card';
import { Screen, PageHeader, Loading, ErrorState, Banner } from '../components/ScreenState';
import { appConfig } from '../theme';
import { num } from '../utils/format';

const { colors, spacing, fontSize } = appConfig;

const HORIZONS = [
  { key: 'multi', label: 'Next 4 days' },
  { key: 'ten', label: '10-day' },
  { key: 'month', label: '31-day' },
];

const timeLabels = (n) => {
  const step = 1440 / n;
  return Array.from({ length: n }, (_, i) => {
    const total = Math.round(step * (i + 1));
    if (total >= 1440) return '24:00';
    return `${`${Math.floor(total / 60)}`.padStart(2, '0')}:${`${total % 60}`.padStart(2, '0')}`;
  });
};

export default function ForecastScreen() {
  const [horizon, setHorizon] = useState('multi');
  const [dayIdx, setDayIdx] = useState(0);

  const multi = useApi(() => fetchForecastMulti(), []);
  const ten = useApi(() => fetchForecastTen(), []);
  const month = useApi(() => fetchForecastMonth(), []);
  const similar = useApi(() => fetchSimilar(), []);

  const active = horizon === 'multi' ? multi : horizon === 'ten' ? ten : month;

  const days = (active.data && active.data.days) || [];
  const series = (active.data && active.data.series) || [];
  const safeIdx = Math.min(dayIdx, Math.max(days.length - 1, 0));
  const day = days[safeIdx] || null;
  const daySeries = series[safeIdx] || null;

  const dayOptions = useMemo(
    () =>
      days.map((d, i) => ({
        key: i,
        label: (d.target_date || '').slice(5),
      })),
    [days],
  );

  const ranking = (similar.data && similar.data.ranking) || [];

  if (!active.data) {
    return active.error ? (
      <ErrorState error={active.error} onRetry={active.reload} />
    ) : (
      <Loading text="Loading the forecast…" />
    );
  }

  const runDate =
    horizon === 'month' ? active.data.month : active.data.runDate;

  return (
    <Screen onRefresh={active.refresh} refreshing={active.refreshing}>
      <PageHeader
        title="Price forecast"
        subtitle={`Run ${runDate} · ${active.data.pointSize} pts/day · ${active.data.unit || 'CNY/MWh'}`}
      />

      {active.error ? (
        <Banner tone="warn" title="Refresh failed, showing the previous data">
          {active.error.message}
        </Banner>
      ) : null}

      <Segmented
        options={HORIZONS}
        value={horizon}
        onChange={(k) => {
          setHorizon(k);
          setDayIdx(0);
        }}
      />

      <Segmented options={dayOptions} value={safeIdx} onChange={setDayIdx} />

      {day ? (
        <Card
          title={`${day.target_date} Forecast curve`}
          subtitle={`Early ${num(day.early_avg != null ? day.early_avg : day.early, 0)} · noon ${num(
            day.noon_avg != null ? day.noon_avg : day.noon,
            0,
          )} · evening ${num(day.evening_avg != null ? day.evening_avg : day.evening, 0)} CNY/MWh`}
        >
          <LineChart
            series={[
              {
                key: 'fc',
                label: 'Forecast price',
                color: colors.primary,
                data: (daySeries && daySeries.values) || [],
              },
            ]}
            labels={timeLabels(active.data.pointSize)}
            height={200}
            digits={1}
            yUnit="CNY/MWh"
          />
          <KpiRow>
            <Kpi label="Average" value={num(day.arith_mean, 1)} unit="CNY/MWh" />
            <Kpi
              label="Band"
              value={`${num(day.min_price, 0)}~${num(day.max_price, 0)}`}
              unit="CNY/MWh"
              color={colors.accent}
            />
          </KpiRow>
        </Card>
      ) : null}

      {days.length ? (
        <Card title="Daily summary" subtitle={`${days.length} days · tap a date above to switch the curve`}>
          {days.map((d, i) => (
            <Row
              key={d.target_date || i}
              label={`${d.target_date}${i === safeIdx ? ' · current' : ''}`}
              value={`Early ${num(d.early_avg != null ? d.early_avg : d.early, 0)} / evening ${num(
                d.evening_avg != null ? d.evening_avg : d.evening,
                0,
              )} · avg ${num(d.arith_mean, 0)}`}
              valueColor={i === safeIdx ? colors.primary : colors.text}
            />
          ))}
        </Card>
      ) : null}

      {ranking.length ? (
        <Card
          title="Similar days"
          subtitle={`Run ${similar.data.runDate} · sorted by overall similarity`}
        >
          {ranking.slice(0, 10).map((r) => (
            <Row
              key={`${r.run_date}-${r.rank}`}
              label={`No.${r.rank} ${r.date}`}
              value={`Overall ${num(r.total_rate * 100, 1)}% · load ${num(r.load_rate * 100, 0)}% / renewables ${num(
                r.renew_rate * 100,
                0,
              )}%`}
              valueColor={r.rank === 1 ? colors.accent : colors.text}
            />
          ))}
        </Card>
      ) : null}

      <Text style={styles.note}>
        Forecasts come from offline Python models (LightGBM / similar days / ten-day and monthly decomposition) stored in the database; the app only reads and displays them,
        never recomputing on the device, so numbers match the report.
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  note: { color: colors.muted, fontSize: fontSize.caption, lineHeight: 17, marginTop: spacing.sm },
});