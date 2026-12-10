// 供需页 —— 供需平衡曲线 + 出清空间 + 断面阻塞 + 气象 + 用电负荷
import React, { useMemo, useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import { fetchCongestion, fetchLoad, fetchSupply, fetchWeather } from '../api/data';
import useApi from '../hooks/useApi';
import { useApp } from '../context/AppContext';
import LineChart from '../components/LineChart';
import Segmented from '../components/Segmented';
import DateField from '../components/DateField';
import { Card, Row, Kpi, KpiRow } from '../components/Card';
import { Screen, PageHeader, Loading, ErrorState, Banner } from '../components/ScreenState';
import { appConfig, seriesColors } from '../theme';
import { num } from '../utils/format';

const { colors, spacing, fontSize } = appConfig;

const DATA_TYPE = [
  { key: '日前', label: '日前' },
  { key: '实时', label: '实时' },
];

const ELEMENTS = [
  { key: 'temperature', label: '气温' },
  { key: 'windSpeed', label: '风速' },
  { key: 'irradiance', label: '辐照' },
  { key: 'humidity', label: '湿度' },
  { key: 'precipitationProb', label: '降水概率' },
];

const SERIES_META = {
  load: { label: '统调负荷', color: seriesColors.load },
  wind: { label: '风电', color: seriesColors.wind },
  solar: { label: '光伏', color: seriesColors.solar },
  hydro: { label: '水电', color: seriesColors.hydro },
  nonMarketFire: { label: '非市场化火电', color: seriesColors.nonMarketFire },
};

export default function SupplyScreen() {
  const { date, setDate, availableDates } = useApp();
  const [dataType, setDataType] = useState('日前');
  const [element, setElement] = useState('temperature');

  const supply = useApi(() => fetchSupply(date, dataType, 96), [date, dataType]);
  const congestion = useApi(() => fetchCongestion(date), [date]);
  const weather = useApi(() => fetchWeather(date), [date]);
  const load = useApi(() => fetchLoad(date), [date]);

  const times = (supply.data && supply.data.times) || [];
  const series = (supply.data && supply.data.series) || {};
  const stats = (supply.data && supply.data.stats) || null;

  const mainSeries = useMemo(
    () =>
      ['load', 'wind', 'solar', 'hydro', 'nonMarketFire']
        .filter((k) => Array.isArray(series[k]))
        .map((k) => ({
          key: k,
          label: SERIES_META[k].label,
          color: SERIES_META[k].color,
          data: series[k],
        })),
    [series],
  );

  const spaceSeries = useMemo(
    () =>
      Array.isArray(series.clearingSpace)
        ? [{ key: 'space', label: '出清空间', color: seriesColors.bidSpace, data: series.clearingSpace }]
        : [],
    [series],
  );

  const weatherRows = useMemo(() => {
    const list = (weather.data && weather.data.cities) || [];
    return list.filter((c) => c.element === element).sort((a, b) => b.avg_value - a.avg_value);
  }, [weather.data, element]);

  const loadDay = (load.data && load.data.day) || null;
  const industries = (load.data && load.data.industries) || [];

  if (!supply.data) {
    return supply.error ? (
      <ErrorState error={supply.error} onRetry={supply.reload} />
    ) : (
      <Loading text="正在读取供需平衡…" />
    );
  }

  return (
    <Screen onRefresh={supply.refresh} refreshing={supply.refreshing}>
      <PageHeader
        title="供需平衡"
        subtitle={`${date} · ${supply.data.dataType} · ${supply.data.points} 点 · ${supply.data.unit}`}
        right={<DateField value={date} onChange={setDate} availableDates={availableDates} />}
      />

      {supply.error ? (
        <Banner tone="warn" title="刷新失败，显示的是上一次数据">
          {supply.error.message}
        </Banner>
      ) : null}

      <Segmented options={DATA_TYPE} value={dataType} onChange={setDataType} />

      <Card title="负荷与新能源出力" subtitle="单位 MW · 96 点">
        <LineChart series={mainSeries} labels={times} height={210} digits={0} yUnit="MW" />
        <Row label="统调负荷峰值" value={`${num(stats && stats.load_peak, 0)} MW`} valueColor={colors.bad} />
        <Row label="统调负荷谷值" value={`${num(stats && stats.load_valley, 0)} MW`} valueColor={colors.good} />
        <Row label="日均负荷" value={`${num(stats && stats.load_avg, 0)} MW`} />
        <Row label="负荷率" value={`${num((stats && stats.load_rate) * 100, 1)} %`} />
        <Row label="新能源占比" value={`${num(stats && stats.renew_share, 1)} %`} valueColor={colors.good} />
      </Card>

      <Card title="出清空间" subtitle="负荷 − 非市场化机组出力 − 新能源，即市场化机组可竞争空间">
        <LineChart series={spaceSeries} labels={times} height={160} digits={0} yUnit="MW" />
        <Row label="日均出清空间" value={`${num(stats && stats.space_avg, 0)} MW`} />
      </Card>

      {congestion.data ? (
        <Card
          title="断面阻塞"
          subtitle={`${congestion.data.day.blocked_sections} 个断面受阻 · 受阻电量 ${num(
            congestion.data.day.total_block_mwh,
            1,
          )} MWh`}
        >
          {congestion.data.sections.map((s) => (
            <Row
              key={s.section}
              label={s.section}
              value={`${s.block_count} 点 · ${num(s.block_mwh, 1)} MWh`}
              valueColor={colors.warn}
            />
          ))}
          <LineChart
            series={[
              {
                key: 'spread',
                label: '断面价差',
                color: colors.bad,
                data: congestion.data.curve.map((p) => p.spread),
              },
            ]}
            labels={congestion.data.curve.map((p) => p.time)}
            height={140}
            digits={1}
            zeroBased
            yUnit="元/MWh"
          />
        </Card>
      ) : null}

      <Card title="气象" subtitle="10 个地市 · 日均值从高到低">
        <Segmented options={ELEMENTS} value={element} onChange={setElement} />
        {weatherRows.map((c) => (
          <Row
            key={c.city}
            label={`${c.region} · ${c.city}`}
            value={`均 ${num(c.avg_value, 1)} · ${num(c.min_value, 1)}~${num(c.max_value, 1)}`}
          />
        ))}
        {!weatherRows.length ? <Text style={styles.empty}>该日期没有气象数据</Text> : null}
      </Card>

      {loadDay ? (
        <Card
          title="用电负荷预测偏差"
          subtitle={`${loadDay.account_count} 个账户 · 偏差率 ${num(loadDay.deviation_rate, 2)}%`}
        >
          <KpiRow>
            <Kpi label="预测电量" value={num(loadDay.pred_mwh, 1)} unit="MWh" />
            <Kpi label="实际电量" value={num(loadDay.act_mwh, 1)} unit="MWh" color={colors.accent} />
          </KpiRow>
          <Row label="偏差电量" value={`${num(loadDay.deviation, 1)} MWh`} />
          {industries.map((i) => (
            <Row
              key={i.industry}
              label={i.industry}
              value={`${num(i.pred_mwh, 1)} / ${num(i.act_mwh, 1)} MWh · 偏差 ${num(i.deviation_rate, 2)}%`}
              valueColor={i.deviation_rate > 5 ? colors.bad : colors.text}
            />
          ))}
        </Card>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  empty: { color: colors.muted, fontSize: fontSize.small, paddingVertical: spacing.lg },
});