// 电价页 —— 现货出清曲线（96/24 点 · 日前/实时 · 全品类/新能源/火电）
//             + 时段均价 + 日前-实时价差 + 中长期月度成交
import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { fetchSpot, fetchSpread, fetchTrade } from '../api/data';
import useApi from '../hooks/useApi';
import { useApp } from '../context/AppContext';
import LineChart from '../components/LineChart';
import Segmented from '../components/Segmented';
import DateField from '../components/DateField';
import { Card, Row, Kpi, KpiRow } from '../components/Card';
import { Screen, PageHeader, Loading, ErrorState, Banner } from '../components/ScreenState';
import { appConfig } from '../theme';
import { num } from '../utils/format';

const { colors, spacing, fontSize } = appConfig;

const CATEGORY = [
  { key: '全部类型', label: '全部' },
  { key: '新能源', label: '新能源' },
  { key: '火电', label: '火电' },
];

const STOCK = [
  { key: 'da', label: '日前' },
  { key: 'rt', label: '实时' },
];

const POINTS = [
  { key: 96, label: '96 点' },
  { key: 24, label: '24 点' },
];

export default function PriceScreen() {
  const { date, setDate, availableDates } = useApp();
  const [category, setCategory] = useState('全部类型');
  const [priceType, setPriceType] = useState('da');
  const [points, setPoints] = useState(96);

  const spot = useApi(() => fetchSpot(date, points), [date, points]);
  const spread = useApi(() => fetchSpread(date), [date]);
  const month = date ? date.slice(0, 7) : '';
  const trade = useApi(() => fetchTrade(month), [month]);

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

  const tradeSummary = (trade.data && trade.data.summary) || null;

  if (!spot.data) {
    return spot.error ? (
      <ErrorState error={spot.error} onRetry={spot.reload} />
    ) : (
      <Loading text="正在读取电价曲线…" />
    );
  }

  return (
    <Screen onRefresh={spot.refresh} refreshing={spot.refreshing}>
      <PageHeader
        title="现货电价"
        subtitle={`${date} · ${points} 点 · ${spot.data.unit}`}
        right={<DateField value={date} onChange={setDate} availableDates={availableDates} />}
      />

      {spot.error ? (
        <Banner tone="warn" title="刷新失败，显示的是上一次数据">
          {spot.error.code === 'NO_DATA' ? '该日期库里没有数据，换一个日期试试。' : spot.error.message}
        </Banner>
      ) : null}

      <Segmented options={CATEGORY} value={category} onChange={setCategory} />
      <Segmented options={STOCK} value={priceType} onChange={setPriceType} />
      <Segmented options={POINTS} value={points} onChange={setPoints} />

      <Card
        title="出清价格曲线"
        subtitle={`${category} · ${priceType === 'da' ? '日前' : '实时'} · ${spot.data.unit}`}
        right={
          summary ? (
            <Text style={styles.badge}>
              早 {num(summary.morning_price, 0)} / 晚 {num(summary.evening_price, 0)}
            </Text>
          ) : null
        }
      >
        <LineChart
          series={[
            {
              key: 'price',
              label: priceType === 'da' ? '日前电价' : '实时电价',
              color: priceType === 'da' ? colors.primary : colors.accent,
              data: block ? block.values : [],
            },
          ]}
          labels={block ? block.times : []}
          height={200}
          digits={1}
          yUnit="元/MWh"
        />
      </Card>

      {summary ? (
        <Card title="当日成交概览" subtitle={`${category} · 电量 MWh / 电价 元/MWh`}>
          <KpiRow>
            <Kpi label="日前均价" value={num(summary.da_price, 1)} unit="元/MWh" />
            <Kpi label="实时均价" value={num(summary.rt_price, 1)} unit="元/MWh" color={colors.accent} />
          </KpiRow>
          <Row label="日前电量" value={`${num(summary.da_energy, 0)} MWh`} />
          <Row label="实时电量" value={`${num(summary.rt_energy, 0)} MWh`} />
          <Row label="早高峰均价" value={`${num(summary.morning_price, 1)} 元/MWh`} valueColor={colors.warn} />
          <Row label="午间均价" value={`${num(summary.noon_price, 1)} 元/MWh`} valueColor={colors.good} />
          <Row label="晚高峰均价" value={`${num(summary.evening_price, 1)} 元/MWh`} valueColor={colors.bad} />
        </Card>
      ) : null}

      {spread.data ? (
        <Card
          title="日前 - 实时价差"
          subtitle={`正价差 ${spread.data.stats.positive} 点 · 负价差 ${spread.data.stats.negative} 点`}
          right={
            <Text style={styles.badge}>
              区间 {num(spread.data.stats.min, 1)} ~ {num(spread.data.stats.max, 1)}
            </Text>
          }
        >
          <LineChart
            series={[{ key: 'spread', label: '价差', color: colors.accent, data: spreadSeries }]}
            labels={spread.data.series.map((p) => p.time)}
            height={150}
            digits={1}
            zeroBased
            yUnit="元/MWh"
          />
          <Text style={styles.tip}>
            价差 = 日前价 − 实时价。负价差说明实时价高于日前价，日前多买有利；正价差相反。
          </Text>
        </Card>
      ) : null}

      {tradeSummary ? (
        <Card title="中长期成交（月）" subtitle={`${trade.data.month} · 汇总数据`}>
          <KpiRow>
            <Kpi label="月成交电量" value={num(tradeSummary.volume / 10000, 1)} unit="万 MWh" />
            <Kpi label="加权均价" value={num(tradeSummary.price, 1)} unit="元/MWh" color={colors.accent} />
          </KpiRow>
          <Row
            label="早高峰"
            value={`${num(tradeSummary.morning_volume / 10000, 1)} 万MWh · ${num(tradeSummary.morning_price, 1)} 元/MWh`}
          />
          <Row
            label="午间"
            value={`${num(tradeSummary.noon_volume / 10000, 1)} 万MWh · ${num(tradeSummary.noon_price, 1)} 元/MWh`}
          />
          <Row
            label="晚高峰"
            value={`${num(tradeSummary.evening_volume / 10000, 1)} 万MWh · ${num(tradeSummary.evening_price, 1)} 元/MWh`}
          />
        </Card>
      ) : null}

      {trade.data && trade.data.fused && trade.data.fused.length ? (
        <Card title="融合成交日走势" subtitle="当月每日成交量（MWh）与加权均价">
          <LineChart
            series={[
              {
                key: 'vol',
                label: '成交量',
                color: colors.primary,
                data: trade.data.fused.map((f) => f.volume),
              },
            ]}
            labels={trade.data.fused.map((f) => f.date.slice(5))}
            height={150}
            digits={0}
            yUnit="MWh"
          />
          <LineChart
            series={[
              {
                key: 'px',
                label: '加权均价',
                color: colors.accent,
                data: trade.data.fused.map((f) => f.weighted_avg),
              },
            ]}
            labels={trade.data.fused.map((f) => f.date.slice(5))}
            height={130}
            digits={1}
            yUnit="元/MWh"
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