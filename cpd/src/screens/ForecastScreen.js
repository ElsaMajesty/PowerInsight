// 预测页 —— 三个预测周期：多日（4 天 · 96 点）/ 旬度（10 天 · 24 点）/ 月度（31 天 · 24 点）
//          + 相似日匹配。全部读本地库里已算好的预测结果，App 不做任何重算。
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { fetchForecastMonth, fetchForecastMulti, fetchForecastTen, fetchSimilar, fetchSupply, fetchLoad, fetchCoal, fetchSpot } from '../api/data';
import useApi from '../hooks/useApi';
import { useApp } from '../context/AppContext';
import GlassSurface from '../components/GlassSurface';
import { useMarketWindow } from '../utils/marketClock';
import DateField from '../components/DateField';
import { exportDailyReport } from '../api/report';
import LineChart from '../components/LineChart';
import Segmented from '../components/Segmented';
import { Card, Row, Kpi, KpiRow } from '../components/Card';
import { Screen, PageHeader, Loading, ErrorState } from '../components/ScreenState';
import { appConfig } from '../theme';
import { num } from '../utils/format';

const { colors, spacing, fontSize } = appConfig;

const HORIZONS = [
  { key: 'single', label: 'Single day' },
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

const CATEGORIES = [
  { key: 'electricity', label: 'Electricity price' }, { key: 'load', label: 'Load analysis' },
  { key: 'coal', label: 'Coal price' }, { key: 'spot', label: 'Spot clearing' },
];
const grades = ['5500K', '5000K', '4500K'];
const spotTypes = ['All', 'Renewables', 'Thermal'];
const loadSeries = (data) => data?.series?.load || [];

export default function ForecastScreen() {
  const { date: dashboardDate, availableDates } = useApp();
  const [date, setDate] = useState('');
  const [category, setCategory] = useState('electricity');
  const [horizon, setHorizon] = useState('multi');
  const [target, setTarget] = useState('');
  const [grade, setGrade] = useState(grades[0]);
  const [spotType, setSpotType] = useState(spotTypes[0]);
  const [reportState, setReportState] = useState('');
  const window = useMarketWindow(availableDates);
  const limitRun = category === 'electricity' && (horizon === 'multi' || horizon === 'single');
  const fallbackDate = !window.forecast && limitRun && dashboardDate >= window.today
    ? window.dates.filter(value => value < window.today).at(-1) || dashboardDate : dashboardDate;
  const requested = date || fallbackDate;
  const selectedDate = window.includes(requested) ? requested : window.dates.at(-1) || fallbackDate;
  const fullDay = window.complete(selectedDate);
  const monthKey = selectedDate.slice(0, 7);
  const price = useApi(() => {
    if (horizon === 'ten') return fetchForecastTen(selectedDate);
    if (horizon === 'month') return fetchForecastMonth(monthKey);
    return fetchForecastMulti(selectedDate);
  }, [selectedDate, horizon], { clearOnLoad: true });
  const similar = useApi(() => fetchSimilar(selectedDate), [selectedDate], { clearOnLoad: true });
  const extra = useApi(async () => {
    if (category === 'load') {
      const [forecast, actual, usage] = await Promise.all([
        fetchSupply(selectedDate), fetchSupply(selectedDate, 'Real-time'), fetchLoad(selectedDate).catch(() => null),
      ]);
      return { forecast, actual, usage };
    }
    if (category === 'coal') return fetchCoal(monthKey);
    if (category === 'spot') return fetchSpot(selectedDate);
    return null;
  }, [category, selectedDate], { clearOnLoad: true });
  const active = category === 'electricity' ? price : extra;
  const exportReport = async () => {
    setReportState('Preparing report…');
    try { await exportDailyReport(selectedDate); setReportState(''); }
    catch (error) { setReportState(error.message); }
  };
  const sections = (
    <>
      <PageHeader title="Forecast" subtitle="Price trends and market analysis"
        right={<Pressable accessibilityRole="button" disabled={!fullDay} onPress={exportReport} style={styles.action}>
          <GlassSurface radius={14} />
          <Text style={styles.actionText}>Daily report</Text>
        </Pressable>} />
      {!!reportState && <Text style={styles.note}>{reportState}</Text>}
      <DateField label={category === 'electricity' ? 'Forecast run date' : 'Analysis date'}
        value={selectedDate} availableDates={window.dates} window={window}
        onChange={(value) => { setDate(value); setTarget(''); }} />
      <Segmented options={CATEGORIES} value={category} onChange={setCategory} />
      {category === 'electricity' && <Segmented options={HORIZONS} value={horizon}
        onChange={(value) => { setHorizon(value); setTarget(''); }} />}
    </>
  );

  if (active.loading || !active.data || category !== 'electricity') {
    const payload = active.loading ? null : active.data;
    const coal = (payload?.daily || []).filter(row => row.grade === grade && window.complete(row.date));
    const spot = payload?.series?.[spotType];
    const chart = category === 'load' ? {
      label: 'Provincial load · 96 intervals', unit: 'MW', labels: timeLabels(96),
      series: [
        { key: 'forecast', label: 'Day-ahead load', data: loadSeries(payload?.forecast), color: colors.primary },
        { key: 'actual', label: 'Real-time load', data: loadSeries(payload?.actual), color: colors.accent },
      ],
    } : category === 'coal' ? {
      label: 'Monthly coal reference prices', unit: 'CNY/ton', labels: coal.map(row => row.date),
      series: [{ key: 'coal', label: grade, data: coal.map(row => row.price), color: '#896146' }],
    } : {
      label: 'Spot market clearing', unit: 'CNY/MWh', labels: spot?.da?.times || spot?.rt?.times || [],
      series: [
        { key: 'da', label: 'Day-ahead clearing', data: spot?.da?.values || [], color: colors.primary },
        { key: 'rt', label: 'Real-time clearing', data: spot?.rt?.values || [], color: colors.accent },
      ],
    };
    const chartCount = category === 'coal' ? chart.labels.length : window.count(selectedDate);
    return (
      <Screen onRefresh={active.refresh} refreshing={active.refreshing}>
        {sections}
        {!payload ? (active.error ? <ErrorState error={active.error} onRetry={active.reload} /> : <Loading text="Loading data…" />)
          : <Card title={chart.label}>
            {category === 'coal' && <Segmented options={grades.map(key => ({ key, label: key }))} value={grade} onChange={setGrade} />}
            {category === 'spot' && <Segmented options={spotTypes.map(key => ({ key, label: key }))} value={spotType} onChange={setSpotType} />}
            <LineChart series={chart.series.map(item => ({...item, data: item.data.slice(0, chartCount)}))} labels={chart.labels.slice(0, chartCount)} yUnit={chart.unit} digits={2} height={210} />
            {category === 'load' && fullDay && payload.usage?.day && <>
              <Row label="Forecast consumption" value={num(payload.usage.day.pred_mwh, 2) + ' MWh'} />
              <Row label="Actual consumption" value={num(payload.usage.day.act_mwh, 2) + ' MWh'} />
            </>}
          </Card>}
      </Screen>
    );
  }

  const days = (active.data && active.data.days) || [];
  const series = (active.data && active.data.series) || [];
  const allowedDays = days.filter(item => window.includes(item.target_date) && window.count(item.target_date, active.data.pointSize) > 0);
  const visibleDays = horizon === 'single' ? allowedDays.slice(0, 1) : allowedDays;
  const day = visibleDays.find(item => item.target_date === target) || visibleDays[0];
  const daySeries = series.find(item => item.date === day?.target_date);
  const count = day ? window.count(day.target_date, active.data.pointSize) : 0;
  const curve = (daySeries?.values || []).slice(0, count);
  const values = curve.filter(Number.isFinite);
  const ranking = similar.data?.ranking || [];
  const runDate = horizon === 'month' ? active.data.month : active.data.runDate;

  return (
    <Screen onRefresh={active.refresh} refreshing={active.refreshing}>
      {sections}
      <Text style={styles.note}>Run {runDate} · {active.data.pointSize} points per day</Text>
      {day && <DateField label="Target date" value={day.target_date}
        availableDates={visibleDays.map(item => item.target_date)} window={window} onChange={setTarget} />}
      {day ? (
        <Card
          title={`${day.target_date} Forecast curve`}
          subtitle={window.complete(day.target_date) ? `Early ${num(day.early_avg != null ? day.early_avg : day.early, 0)} · noon ${num(
            day.noon_avg != null ? day.noon_avg : day.noon,
            0,
          )} · evening ${num(day.evening_avg != null ? day.evening_avg : day.evening, 0)} CNY/MWh` : undefined}
        >
          <LineChart
            series={[
              {
                key: 'fc',
                label: 'Forecast price',
                color: colors.primary,
                data: curve,
              },
            ]}
            labels={timeLabels(active.data.pointSize).slice(0, count)}
            height={200}
            digits={1}
            yUnit="CNY/MWh"
          />
          <KpiRow>
            <Kpi label="Average" value={num(values.length ? values.reduce((sum, n) => sum + n, 0) / values.length : null, 1)} unit="CNY/MWh" />
            <Kpi
              label="Range"
              value={values.length ? `${num(Math.min(...values), 0)}–${num(Math.max(...values), 0)}` : '—'}
              unit="CNY/MWh"
              color={colors.accent}
            />
          </KpiRow>
        </Card>
      ) : <Text style={styles.note}>No target times are available up to now. Choose an earlier run or enable Forecast.</Text>}

      {visibleDays.some(d => window.complete(d.target_date)) ? (
        <Card title="Daily summary" subtitle={`${visibleDays.length} days · tap a date above to switch the curve`}>
          {visibleDays.filter(d => window.complete(d.target_date)).map((d, i) => (
            <Row
              key={d.target_date || i}
              label={`${d.target_date}${d.target_date === day?.target_date ? ' · current' : ''}`}
              value={`Early ${num(d.early_avg != null ? d.early_avg : d.early, 0)} / evening ${num(
                d.evening_avg != null ? d.evening_avg : d.evening,
                0,
              )} · avg ${num(d.arith_mean, 0)}`}
              valueColor={d.target_date === day?.target_date ? colors.primary : colors.text}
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
              key={`${r.run_date}-${r.rank}-${r.date}`}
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
  action: { padding: 10, borderRadius: 14, borderWidth: 1, borderColor: '#C2D6F5', backgroundColor: '#ECF4FF' },
  actionText: { color: colors.primary, fontWeight: '700' },
  note: { color: colors.muted, fontSize: fontSize.caption, lineHeight: 17, marginTop: spacing.sm },
});