// 供需页（负责人：M2）—— 六条曲线 + 峰谷 / 负荷率 / 新能源占比
import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { fetchSupplyOverview } from '../api/endpoints';
import useApi from '../hooks/useApi';
import { useApp } from '../context/AppContext';
import LineChart from '../components/LineChart';
import Segmented from '../components/Segmented';
import DateField from '../components/DateField';
import HealthBanner from '../components/HealthBanner';
import { Card, Row, Kpi, KpiRow } from '../components/Card';
import { Screen, PageHeader, Loading, ErrorState, Banner } from '../components/ScreenState';
import { appConfig, seriesColors } from '../theme';
import { num, percent } from '../utils/format';

const { colors, radius, spacing, fontSize } = appConfig;

const SERIES = [
  { key: 'load', label: '负荷', color: seriesColors.load },
  { key: 'wind', label: '风电', color: seriesColors.wind },
  { key: 'solar', label: '光伏', color: seriesColors.solar },
  { key: 'hydro', label: '水电', color: seriesColors.hydro },
  { key: 'nonMarketFire', label: '非市场化火电', color: seriesColors.nonMarketFire },
  { key: 'bidSpace', label: '竞价空间', color: seriesColors.bidSpace },
];

const POINT_OPTIONS = [
  { key: 96, label: '96 点' },
  { key: 24, label: '24 点' },
];

function timeLabels(points) {
  const step = 1440 / points;
  return Array.from({ length: points }, (_, i) => {
    const total = Math.round(step * (i + 1));
    if (total >= 1440) return '24:00';
    const hh = `${Math.floor(total / 60)}`.padStart(2, '0');
    const mm = `${total % 60}`.padStart(2, '0');
    return `${hh}:${mm}`;
  });
}

export default function SupplyScreen() {
  const { snapshotDate, availableDates } = useApp();
  const [date, setDate] = useState(snapshotDate);
  const [points, setPoints] = useState(96);
  const [active, setActive] = useState(['load']);

  const { data, error, refreshing, refresh, reload } = useApi(
    () => fetchSupplyOverview(date, points),
    [date, points],
  );

  const chartSeries = useMemo(() => {
    if (!data || !data.series) return [];
    return SERIES.filter((s) => active.includes(s.key)).map((s) => ({
      key: s.key,
      label: s.label,
      color: s.color,
      data: data.series[s.key] || [],
    }));
  }, [data, active]);

  const labels = useMemo(() => (data ? timeLabels(data.points || points) : []), [data, points]);

  const toggle = (key) => {
    setActive((prev) => {
      if (prev.includes(key)) return prev.length === 1 ? prev : prev.filter((k) => k !== key);
      return [...prev, key];
    });
  };

  if (!data) {
    return error ? <ErrorState error={error} onRetry={reload} /> : <Loading text="正在读取供需曲线…" />;
  }

  const stats = data.stats || {};
  const monthly = data.monthly;

  return (
    <Screen onRefresh={refresh} refreshing={refreshing}>
      <PageHeader
        title="供需平衡"
        subtitle={`${data.date} · ${data.points} 点 · 单位 ${data.unit}`}
        right={<DateField value={date} onChange={setDate} availableDates={availableDates} />}
      />
      <HealthBanner />

      {error ? (
        <Banner tone="warn" title="刷新失败，显示的是上一次数据">
          {error.message}
        </Banner>
      ) : null}

      <Segmented options={POINT_OPTIONS} value={points} onChange={setPoints} />

      <Card title="曲线对比" subtitle="可多选；负荷与竞价空间同屏时最能看出供需松紧">
        <LineChart series={chartSeries} labels={labels} height={205} digits={0} zeroBased yUnit="MW" />
        <View style={styles.chipRow}>
          {SERIES.map((s) => {
            const on = active.includes(s.key);
            return (
              <TouchableOpacity
                key={s.key}
                onPress={() => toggle(s.key)}
                activeOpacity={0.8}
                style={[styles.chip, on && { backgroundColor: s.color, borderColor: s.color }]}
              >
                <View style={[styles.dot, { backgroundColor: on ? colors.onPrimary : s.color }]} />
                <Text style={[styles.chipText, on && { color: colors.onPrimary }]}>{s.label}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </Card>

      <Card title="当日供需指标">
        <KpiRow>
          <Kpi label="峰负荷" value={num(stats.loadPeak, 0)} unit="MW" />
          <Kpi label="谷负荷" value={num(stats.loadValley, 0)} unit="MW" />
        </KpiRow>
        <KpiRow>
          <Kpi label="负荷率" value={percent(stats.loadRate)} color={colors.accent} />
          <Kpi label="新能源占比" value={percent((stats.renewShare || 0) / 100)} color={colors.good} />
        </KpiRow>
        <Row
          label="峰谷差"
          value={`${num((stats.loadPeak || 0) - (stats.loadValley || 0), 0)} MW`}
        />
        <Row
          label="负荷率含义"
          value={
            stats.loadRate >= 0.9 ? '高，机组调节压力大' : stats.loadRate >= 0.8 ? '中，运行平稳' : '低，深调空间大'
          }
        />
      </Card>

      {monthly ? (
        <Card title="当月同期参考">
          <Row label="月度峰负荷" value={`${num(monthly.peakLoadMW, 0)} MW`} />
          <Row label="月度谷负荷" value={`${num(monthly.valleyLoadMW, 0)} MW`} />
          <Row label="新能源电量占比" value={`${num(monthly.renewShare, 2)} %`} />
          <Row label="平均竞价空间" value={`${num(monthly.avgSpaceMW, 0)} MW`} />
          <Text style={styles.note}>
            竞价空间 ≈ 负荷 − 非市场化机组出力，是现货出清的核心供给盘子；空间越小，价格越容易被推高。
          </Text>
        </Card>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', marginTop: spacing.sm },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colors.border,
    marginRight: 6,
    marginBottom: 6,
  },
  dot: { width: 6, height: 6, borderRadius: 3, marginRight: 5 },
  chipText: { color: colors.textDim, fontSize: fontSize.caption + 1 },
  note: { color: colors.muted, fontSize: fontSize.caption, lineHeight: 17, marginTop: spacing.sm },
});
