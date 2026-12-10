// 电价预测页（负责人：M4）—— 4 天窗口、24 点/天、上下区间带
import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { fetchForecast } from '../api/endpoints';
import useApi from '../hooks/useApi';
import LineChart from '../components/LineChart';
import Segmented from '../components/Segmented';
import HealthBanner from '../components/HealthBanner';
import { Card, Row, Kpi, KpiRow } from '../components/Card';
import { Screen, PageHeader, Loading, ErrorState } from '../components/ScreenState';
import { appConfig } from '../theme';
import { formatStamp, num } from '../utils/format';

const { colors, radius, spacing, fontSize } = appConfig;

const WEEKDAY = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

function weekdayOf(dateStr) {
  const [y, m, d] = String(dateStr).split('-').map(Number);
  if (!y) return '';
  return WEEKDAY[new Date(y, m - 1, d).getDay()];
}

// 取分位数，用来挑"相对低价时段"——比硬编码 300 元/MWh 合理
function quantile(values, q) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const pos = (sorted.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  if (sorted[base + 1] !== undefined) return sorted[base] + rest * (sorted[base + 1] - sorted[base]);
  return sorted[base];
}

export default function ForecastScreen() {
  const { data, error, refreshing, refresh, reload } = useApi(() => fetchForecast(4), []);

  const days = useMemo(() => {
    if (!data || !data.series) return [];
    const map = new Map();
    data.series.forEach((row) => {
      if (!map.has(row.horizon)) map.set(row.horizon, { horizon: row.horizon, date: row.date, rows: [] });
      map.get(row.horizon).rows.push(row);
    });
    return Array.from(map.values()).sort((a, b) => a.horizon - b.horizon);
  }, [data]);

  const [horizon, setHorizon] = useState(0);
  const current = days.find((d) => d.horizon === horizon) || days[0];

  const stats = useMemo(() => {
    if (!current) return null;
    const yhat = current.rows.map((r) => r.yhat);
    const low = quantile(yhat, 0.25);
    return {
      yhat,
      labels: current.rows.map((r) => r.time),
      upper: current.rows.map((r) => r.upper),
      lower: current.rows.map((r) => r.lower),
      avg: yhat.reduce((a, b) => a + b, 0) / yhat.length,
      max: Math.max(...yhat),
      min: Math.min(...yhat),
      threshold: low,
      cheapSlots: current.rows.filter((r) => r.yhat <= low).map((r) => r.time),
      peakRow: current.rows.reduce((a, b) => (b.yhat > a.yhat ? b : a), current.rows[0]),
      valleyRow: current.rows.reduce((a, b) => (b.yhat < a.yhat ? b : a), current.rows[0]),
    };
  }, [current]);

  if (!data) {
    return error ? <ErrorState error={error} onRetry={reload} /> : <Loading text="正在读取预测曲线…" />;
  }

  return (
    <Screen onRefresh={refresh} refreshing={refreshing}>
      <PageHeader
        title="电价预测"
        subtitle={`${data.model} · ${data.points} 点/天 · 共 ${data.horizonDays} 天`}
      />
      <HealthBanner />

      <Card
        title="预测区间带"
        subtitle={`阴影为 ±18% 近似区间（BAND_RATIO=0.18），仅用于展示，不作为精度承诺`}
        right={<Text style={styles.stamp}>{formatStamp(data.generatedAt)}</Text>}
      >
        <Segmented
          scrollable
          style={{ marginBottom: spacing.sm }}
          options={days.map((d) => ({
            key: d.horizon,
            label: `${d.date.slice(5)} ${weekdayOf(d.date)}`,
          }))}
          value={current ? current.horizon : 0}
          onChange={(key) => setHorizon(Number(key))}
        />

        <LineChart
          series={[{ key: 'yhat', label: '预测电价', color: colors.primary, data: stats ? stats.yhat : [] }]}
          labels={stats ? stats.labels : []}
          band={stats ? { upper: stats.upper, lower: stats.lower } : null}
          height={210}
          digits={1}
          yUnit="元/MWh"
        />
      </Card>

      {stats ? (
        <>
          <Card title={`${current.date} ${weekdayOf(current.date)} · 当日概况`}>
            <KpiRow>
              <Kpi label="日均预测" value={num(stats.avg, 1)} unit="元/MWh" />
              <Kpi label="峰谷差" value={num(stats.max - stats.min, 1)} unit="元/MWh" color={colors.accent} />
            </KpiRow>
            <Row label="最高" value={`${num(stats.peakRow.yhat, 1)} @ ${stats.peakRow.time}`} valueColor={colors.bad} />
            <Row label="最低" value={`${num(stats.valleyRow.yhat, 1)} @ ${stats.valleyRow.time}`} valueColor={colors.good} />
            <Row label="区间宽度" value={`±${num((stats.upper[0] - stats.yhat[0]) / 2, 1)} 元/MWh 起，随时段变化`} />
          </Card>

          <Card
            title="低价时段建议"
            subtitle={`预测价不高于当日 25% 分位（${num(stats.threshold, 1)} 元/MWh）的时段`}
          >
            <View style={styles.slotWrap}>
              {stats.cheapSlots.length ? (
                stats.cheapSlots.map((t) => (
                  <View key={t} style={styles.slot}>
                    <Text style={styles.slotText}>{t}</Text>
                  </View>
                ))
              ) : (
                <Text style={styles.note}>当日没有明显低价时段</Text>
              )}
            </View>
            <Text style={styles.note}>
              共 {stats.cheapSlots.length} 个时段，约 {((stats.cheapSlots.length * 60) / 60).toFixed(0)} 小时；
              可在设备页切换到「自动」模式，让阈值触发充电。
            </Text>
          </Card>
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  stamp: { color: colors.muted, fontSize: fontSize.caption },
  slotWrap: { flexDirection: 'row', flexWrap: 'wrap' },
  slot: {
    backgroundColor: appConfig.colors.cardAlt,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius - 4,
    paddingVertical: 4,
    paddingHorizontal: 8,
    marginRight: 6,
    marginBottom: 6,
  },
  slotText: { color: colors.good, fontSize: fontSize.small, fontWeight: '600' },
  note: { color: colors.muted, fontSize: fontSize.caption, lineHeight: 17, marginTop: spacing.sm },
});
