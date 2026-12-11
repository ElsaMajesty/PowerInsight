// 电价页 —— 现货出清曲线（96/24 pts · 日前/实时 · 全品类/新能源/火电）
//             + 时段均价 + 日前-实时价差 + 中长期月度成交
import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { fetchSpot, fetchSpread, fetchTrade } from '../api/data';
import useApi from '../hooks/useApi';
import { useApp } from '../context/AppContext';
import LineChart from '../components/LineChart';
import Segmented from '../components/Segmented';
import { useMarketWindow } from '../utils/marketClock';
import DateField from '../components/DateField';
import { Card, Row, Kpi, KpiRow } from '../components/Card';
import { Screen, PageHeader, Loading, ErrorState, Banner } from '../components/ScreenState';
import { appConfig } from '../theme';
import { num } from '../utils/format';

const { colors, spacing, fontSize } = appConfig;

const CATEGORY = [
  { key: 'All', label: 'All' },
  { key: 'Renewables', label: 'Renewables' },
  { key: 'Thermal', label: 'Thermal' },
];

const STOCK = [
  { key: 'da', label: 'Day-ahead' },
  { key: 'rt', label: 'Real-time' },
];

const POINTS = [
  { key: 96, label: '96 pts' },
  { key: 24, label: '24 pts' },
];

export default function PriceScreen() {
  const { date: dashboardDate, availableDates } = useApp();
  const [selectedDate, setDate] = useState('');
  const window = useMarketWindow(availableDates);
  const requestedDate = selectedDate || dashboardDate;
  const date = window.includes(requestedDate) ? requestedDate : window.dates.at(-1) || requestedDate;
  const fullDay = window.complete(date);
  const [category, setCategory] = useState('All');
  const [priceType, setPriceType] = useState('da');
  const [points, setPoints] = useState(96);

  const spot = useApi(() => fetchSpot(date, points), [date, points], { clearOnLoad: true });
  const spread = useApi(() => fetchSpread(date), [date], { clearOnLoad: true });
  const month = date ? date.slice(0, 7) : '';
  const trade = useApi(() => fetchTrade(month), [month], { clearOnLoad: true });

  const block = useMemo(() => {
    const s = spot.data && spot.data.series;
    return (s && s[category] && s[category][priceType]) || null;
  }, [spot.data, category, priceType]);

  const summary = useMemo(() => {
    const list = (spot.data && spot.data.summary) || [];
    return list.find((s) => s.category === category) || list[0] || null;
  }, [spot.data, category]);

  const spreadSeries = useMemo(() => {
    const list = (spread.data && spread.data.series) || [];
    return list.map((p) => p.spread);
  }, [spread.data]);

  const shownPoints = window.count(date, points);
  const priceTimes = points === 24
    ? Array.from({ length: Math.min(shownPoints, block?.values.length || 0) }, (_, i) => String(i + 1).padStart(2, '0') + ':00')
    : (block?.times || []).slice(0, shownPoints);
  const spreadPoints = window.count(date);
  const completeMonth = window.monthComplete(month);
  const fused = (trade.data?.fused || []).filter(row => window.complete(row.date));
  const tradeSummary = completeMonth && trade.data?.summary;


  return (
    <Screen onRefresh={spot.refresh} refreshing={spot.refreshing}>
      <PageHeader
        title="Spot prices"
        subtitle={`${date} · ${shownPoints} pts · ${spot.data?.unit || 'CNY/MWh'}`}
        right={<DateField value={date} onChange={setDate} availableDates={window.dates} window={window} />}
      />

      {!spot.data && (spot.error ? <ErrorState error={spot.error} onRetry={spot.reload} /> : <Loading text="Loading the price curve…" />)}
      {spot.error && spot.data ? (
        <Banner tone="warn" title="Refresh failed, showing the previous data">
          {spot.error.code === 'NO_DATA' ? 'No data for that date, try another day.' : spot.error.message}
        </Banner>
      ) : null}

      <Segmented options={CATEGORY} value={category} onChange={setCategory} />
      <Segmented options={STOCK} value={priceType} onChange={setPriceType} />
      <Segmented options={POINTS} value={points} onChange={setPoints} />

      <Card
        title="Clearing price"
        subtitle={`${category} · ${priceType === 'da' ? 'Day-ahead' : 'Real-time'} · ${spot.data?.unit || 'CNY/MWh'}`}
        right={
          fullDay && summary ? (
            <Text style={styles.badge}>
              Early {num(summary.morning_price, 0)} / evening {num(summary.evening_price, 0)}
            </Text>
          ) : null
        }
      >
        <LineChart
          series={[
            {
              key: 'price',
              label: priceType === 'da' ? 'Day-ahead price' : 'Real-time price',
              color: priceType === 'da' ? colors.primary : colors.accent,
              data: block ? block.values.slice(0, shownPoints) : [],
            },
          ]}
          labels={priceTimes}
          height={200}
          digits={1}
          yUnit="CNY/MWh"
        />
      </Card>

      {fullDay && summary ? (
        <Card title="Today's trade" subtitle={`${category} · MWh / CNY/MWh`}>
          <KpiRow>
            <Kpi label="DA average" value={num(summary.da_price, 1)} unit="CNY/MWh" />
            <Kpi label="RT average" value={num(summary.rt_price, 1)} unit="CNY/MWh" color={colors.accent} />
          </KpiRow>
          <Row label="DA volume" value={`${num(summary.da_energy, 0)} MWh`} />
          <Row label="RT volume" value={`${num(summary.rt_energy, 0)} MWh`} />
          <Row label="Morning peak" value={`${num(summary.morning_price, 1)} CNY/MWh`} valueColor={colors.warn} />
          <Row label="Midday" value={`${num(summary.noon_price, 1)} CNY/MWh`} valueColor={colors.good} />
          <Row label="Evening peak" value={`${num(summary.evening_price, 1)} CNY/MWh`} valueColor={colors.bad} />
        </Card>
      ) : null}

      {spread.data ? (
        <Card
          title="Day-ahead − real-time spread"
          subtitle={fullDay ? `positive ${spread.data.stats.positive} pts · negative ${spread.data.stats.negative} pts` : undefined}
          right={fullDay && (
            <Text style={styles.badge}>
              Range {num(spread.data.stats.min, 1)} ~ {num(spread.data.stats.max, 1)}
            </Text>
          )}
        >
          <LineChart
            series={[{ key: 'spread', label: 'Spread', color: colors.accent, data: spreadSeries.slice(0, spreadPoints) }]}
            labels={spread.data.series.slice(0, spreadPoints).map((p) => p.time)}
            height={150}
            digits={1}
            zeroBased
            yUnit="CNY/MWh"
          />
          <Text style={styles.tip}>
            Spread = day-ahead − real-time. A negative spread means real-time cleared above day-ahead, so buying day-ahead pays off; a positive spread is the opposite.
          </Text>
        </Card>
      ) : null}

      {tradeSummary ? (
        <Card title="Mid-term trade (month)" subtitle={`${trade.data.month} · aggregated`}>
          <KpiRow>
            <Kpi label="Monthly volume" value={num(tradeSummary.volume / 10000, 1)} unit="k MWh" />
            <Kpi label="Weighted average" value={num(tradeSummary.price, 1)} unit="CNY/MWh" color={colors.accent} />
          </KpiRow>
          <Row
            label="Morning peak"
            value={`${num(tradeSummary.morning_volume / 10000, 1)} k MWh · ${num(tradeSummary.morning_price, 1)} CNY/MWh`}
          />
          <Row
            label="Midday"
            value={`${num(tradeSummary.noon_volume / 10000, 1)} k MWh · ${num(tradeSummary.noon_price, 1)} CNY/MWh`}
          />
          <Row
            label="Evening peak"
            value={`${num(tradeSummary.evening_volume / 10000, 1)} k MWh · ${num(tradeSummary.evening_price, 1)} CNY/MWh`}
          />
        </Card>
      ) : null}

      {fused.length ? (
        <Card title="Daily blended trade" subtitle="Daily volume (MWh) and weighted average price for the month">
          <LineChart
            series={[
              {
                key: 'vol',
                label: 'Volume',
                color: colors.primary,
                data: fused.map((f) => f.volume),
              },
            ]}
            labels={fused.map((f) => f.date.slice(5))}
            height={150}
            digits={0}
            yUnit="MWh"
          />
          <LineChart
            series={[
              {
                key: 'px',
                label: 'Weighted average',
                color: colors.accent,
                data: fused.map((f) => f.weighted_avg),
              },
            ]}
            labels={fused.map((f) => f.date.slice(5))}
            height={130}
            digits={1}
            yUnit="CNY/MWh"
          />
        </Card>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  badge: {
    color: colors.accent,
    fontSize: fontSize.caption,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  tip: { color: colors.muted, fontSize: fontSize.caption, marginTop: spacing.sm, lineHeight: 16 },
});