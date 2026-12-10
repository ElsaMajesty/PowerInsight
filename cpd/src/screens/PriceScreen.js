// 电价页（负责人：M2）—— 96 / 24 点现货电价曲线 + 峰谷统计
import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { fetchPriceSeries } from '../api/endpoints';
import useApi from '../hooks/useApi';
import { useApp } from '../context/AppContext';
import LineChart from '../components/LineChart';
import Segmented from '../components/Segmented';
import DateField from '../components/DateField';
import HealthBanner from '../components/HealthBanner';
import { Card, Row, Kpi, KpiRow } from '../components/Card';
import { Screen, PageHeader, Loading, ErrorState, EmptyState, Banner } from '../components/ScreenState';
import { appConfig } from '../theme';
import { num } from '../utils/format';

const { colors, spacing, fontSize } = appConfig;

const TYPE_OPTIONS = [
  { key: 'da', label: '日前出清' },
  { key: 'rt', label: '实时出清' },
];

const POINT_OPTIONS = [
  { key: 96, label: '96 点（15 分钟）' },
  { key: 24, label: '24 点（小时）' },
];

export default function PriceScreen() {
  const { snapshotDate, availableDates } = useApp();
  const [date, setDate] = useState(snapshotDate);
  const [priceType, setPriceType] = useState('da');
  const [points, setPoints] = useState(96);

  // 快照当前只含日前价：选实时价时不发请求，直接给出说明
  const skip = priceType !== 'da';

  const { data, error, loading, refreshing, refresh, reload } = useApi(
    () => fetchPriceSeries(date, priceType, points),
    [date, priceType, points],
    { skip },
  );

  const chartData = useMemo(() => {
    if (!data || !data.series) return null;
    return {
      labels: data.series.map((s) => s.time),
      values: data.series.map((s) => s.price),
    };
  }, [data]);

  const header = (
    <PageHeader
      title="现货电价"
      subtitle={data ? `${data.date} · ${data.points} 点 · ${data.unit}` : `${date} · 单位 元/MWh`}
      right={<DateField value={date} onChange={setDate} availableDates={availableDates} />}
    />
  );

  if (!skip && !data) {
    return error ? <ErrorState error={error} onRetry={reload} /> : <Loading text="正在读取电价曲线…" />;
  }

  return (
    <Screen onRefresh={skip ? undefined : refresh} refreshing={refreshing}>
      {header}
      <HealthBanner />

      <Segmented options={TYPE_OPTIONS} value={priceType} onChange={setPriceType} />
      <Segmented options={POINT_OPTIONS} value={points} onChange={setPoints} />

      {skip ? (
        <EmptyState
          text="实时出清价快照尚未导出"
          hint="当前快照只含日前价（priceType=da）。等 modules/02 导出实时价后，把这个开关打开即可。"
        />
      ) : (
        <>
          {error ? (
            <Banner tone="warn" title="刷新失败，显示的是上一次数据">
              {error.code === 'NO_DATA' ? '该日期没有快照，换一个日期试试。' : error.message}
            </Banner>
          ) : null}

          <Card
            title="出清价格曲线"
            subtitle={data.unit}
            right={
              data.stats ? (
                <Text style={styles.badge}>
                  峰谷差 {num(data.stats.spread, 1)}
                </Text>
              ) : null
            }
          >
            <LineChart
              series={[{ key: 'price', label: '日前电价', color: colors.primary, data: chartData ? chartData.values : [] }]}
              labels={chartData ? chartData.labels : []}
              height={190}
              digits={1}
              yUnit="元/MWh"
            />
          </Card>

          {data.stats ? (
            <>
              <Card title="当日统计">
                <KpiRow>
                  <Kpi label="均价" value={num(data.stats.avg, 1)} unit="元/MWh" />
                  <Kpi label="峰谷差" value={num(data.stats.spread, 1)} unit="元/MWh" color={colors.accent} />
                </KpiRow>
                <Row label="最高价" value={`${num(data.stats.max, 2)} @ ${data.stats.maxTime}`} valueColor={colors.bad} />
                <Row label="最低价" value={`${num(data.stats.min, 2)} @ ${data.stats.minTime}`} valueColor={colors.good} />
              </Card>

              <Card title="调度提示" subtitle="低于充电阈值时适合吸电，高于放电阈值时适合放量">
                <Text style={styles.tip}>
                  谷段集中在 {data.stats.minTime} 前后（{num(data.stats.min, 1)} 元/MWh），
                  峰段出现在 {data.stats.maxTime} 前后（{num(data.stats.max, 1)} 元/MWh）。
                  峰谷价差 {num(data.stats.spread, 1)} 元/MWh，单次满充满放的理论套利空间约
                  {' '}
                  {num((data.stats.spread * 10) / 1000, 2)} 元（按 10 kWh 容量估算）。
                </Text>
              </Card>
            </>
          ) : null}
        </>
      )}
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
  tip: { color: colors.textDim, fontSize: fontSize.small + 1, lineHeight: 21 },
});
