// 地图页（负责人：M1）—— 节点分布（经纬度散点）+ 节点电价
//
// 课程约定不接第三方地图 SDK，所以这里用真实 lng/lat 画一个按经纬度归一化的散点图：
// 位置关系是准确的，只是没有底图瓦片。点小圆点即可选中节点。
import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Svg, { Circle, Text as SvgText } from 'react-native-svg';
import { fetchMapNodes } from '../api/endpoints';
import useApi from '../hooks/useApi';
import { useApp } from '../context/AppContext';
import LineChart from '../components/LineChart';
import Segmented from '../components/Segmented';
import DateField from '../components/DateField';
import HealthBanner from '../components/HealthBanner';
import { Card, Row, Kpi, KpiRow } from '../components/Card';
import { Screen, PageHeader, Loading, ErrorState, Banner } from '../components/ScreenState';
import { appConfig } from '../theme';
import { num } from '../utils/format';

const { colors, radius, spacing, fontSize } = appConfig;

const priceColor = (p) => {
  if (p >= 400) return colors.bad;
  if (p >= 280) return colors.primary;
  return colors.good;
};

const FILTERS = [
  { key: 'all', label: '全部' },
  { key: 'congested', label: '阻塞' },
  { key: '750', label: '750 kV' },
  { key: '330', label: '330 kV' },
  { key: '220', label: '220 kV' },
];

const SORTS = [
  { key: 'price', label: '按均价' },
  { key: 'name', label: '按名称' },
];

function timeLabels(n) {
  const step = 1440 / n;
  return Array.from({ length: n }, (_, i) => {
    const total = Math.round(step * (i + 1));
    if (total >= 1440) return '24:00';
    return `${`${Math.floor(total / 60)}`.padStart(2, '0')}:${`${total % 60}`.padStart(2, '0')}`;
  });
}

// 经纬度散点图（无底图）
function ScatterMap({ nodes, selectedName, onSelect }) {
  const [width, setWidth] = useState(0);
  const height = 210;
  const pad = 18;

  const points = useMemo(() => {
    if (!nodes.length) return [];
    const lngs = nodes.map((n) => n.lng);
    const lats = nodes.map((n) => n.lat);
    const minLng = Math.min(...lngs);
    const maxLng = Math.max(...lngs);
    const minLat = Math.min(...lats);
    const maxLat = Math.max(...lats);
    const spanLng = maxLng - minLng || 1;
    const spanLat = maxLat - minLat || 1;
    return nodes.map((n) => ({
      ...n,
      x: pad + ((n.lng - minLng) / spanLng) * (width - pad * 2),
      // 纬度越大越靠北，屏幕上 y 越小
      y: pad + ((maxLat - n.lat) / spanLat) * (height - pad * 2),
    }));
  }, [nodes, width]);

  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ height }}>
      {width > 0 && (
        <Svg width={width} height={height}>
          {points.map((p) => {
            const isSelected = p.name === selectedName;
            return (
              <React.Fragment key={p.name}>
                {isSelected && (
                  <Circle cx={p.x} cy={p.y} r={11} fill="none" stroke={colors.text} strokeWidth={1} strokeDasharray="2 3" />
                )}
                <Circle
                  cx={p.x}
                  cy={p.y}
                  r={isSelected ? 6 : 4.5}
                  fill={priceColor(p.avgDa)}
                  stroke={colors.bg}
                  strokeWidth={1}
                  onPress={() => onSelect(p.name)}
                />
              </React.Fragment>
            );
          })}
          {points
            .filter((p) => p.name === selectedName)
            .map((p) => (
              <SvgText
                key={`label-${p.name}`}
                x={Math.min(p.x + 10, width - 4)}
                y={Math.max(p.y - 8, 12)}
                fill={colors.text}
                fontSize={10}
                textAnchor={p.x > width - 80 ? 'end' : 'start'}
              >
                {p.name}
              </SvgText>
            ))}
        </Svg>
      )}
    </View>
  );
}

export default function MapScreen() {
  const { snapshotDate, availableDates } = useApp();
  const [date, setDate] = useState(snapshotDate);
  const [filter, setFilter] = useState('all');
  const [sort, setSort] = useState('price');
  const [selectedName, setSelectedName] = useState(null);

  const { data, error, refreshing, refresh, reload } = useApi(() => fetchMapNodes(date, 'da'), [date]);

  const nodes = useMemo(() => {
    if (!data || !data.nodes) return [];
    let list = data.nodes;
    if (filter === 'congested') list = list.filter((n) => n.congested);
    else if (filter !== 'all') list = list.filter((n) => String(n.voltage) === filter);
    const sorted = [...list];
    if (sort === 'price') sorted.sort((a, b) => b.avgDa - a.avgDa);
    else sorted.sort((a, b) => String(a.name).localeCompare(String(b.name), 'zh-Hans-CN'));
    return sorted;
  }, [data, filter, sort]);

  if (!data) {
    return error ? <ErrorState error={error} onRetry={reload} /> : <Loading text="正在读取节点电价…" />;
  }

  // 切换筛选后，之前选中的节点可能已不在列表里 —— 每次都用名字回查，不缓存对象
  const selected = nodes.find((n) => n.name === selectedName) || nodes[0] || null;
  const curve = selected && selected.curve ? selected.curve : [];

  return (
    <Screen onRefresh={refresh} refreshing={refreshing}>
      <PageHeader
        title="节点电价分布"
        subtitle={`${data.date} · ${data.area} · ${data.nodes.length} 个节点 · 单位 ${data.unit}`}
        right={<DateField value={date} onChange={setDate} availableDates={availableDates} />}
      />
      <HealthBanner />

      {error ? (
        <Banner tone="warn" title="刷新失败，显示的是上一次数据">
          {error.message}
        </Banner>
      ) : null}

      <Card>
        <KpiRow>
          <Kpi label="统调机组" value={data.summary.unitCount} unit="台" />
          <Kpi label="装机容量" value={num(data.summary.capacityMw, 0)} unit="MW" />
          <Kpi label="开机占比" value={num(data.summary.openRatio, 1)} unit="%" color={colors.good} />
        </KpiRow>
        <Row label="均价区间" value={`${num(Math.min(...data.nodes.map((n) => n.avgDa)), 1)} ~ ${num(Math.max(...data.nodes.map((n) => n.avgDa)), 1)} 元/MWh`} />
        <Row label="阻塞节点" value={`${data.nodes.filter((n) => n.congested).length} / ${data.nodes.length}`} valueColor={colors.warn} />
      </Card>

      <Card title="节点位置" subtitle="按真实经纬度归一化绘制，颜色=当日均价高低">
        <ScatterMap nodes={nodes} selectedName={selected ? selected.name : null} onSelect={setSelectedName} />
        <View style={styles.legend}>
          <LegendDot color={colors.good} text="< 280" />
          <LegendDot color={colors.primary} text="280–400" />
          <LegendDot color={colors.bad} text="≥ 400" />
        </View>
      </Card>

      {selected ? (
        <Card
          title={`${selected.name} · ${selected.voltage} kV`}
          subtitle={`${selected.region} ${selected.city}${selected.congested ? ' · 阻塞' : ''}`}
          right={
            <Text style={[styles.bigPrice, { color: priceColor(selected.avgDa) }]}>
              {num(selected.avgDa, 2)}
            </Text>
          }
        >
          <LineChart
            series={[{ key: 'curve', label: '日前电价', color: priceColor(selected.avgDa), data: curve }]}
            labels={timeLabels(curve.length)}
            height={165}
            digits={1}
            yUnit="元/MWh"
          />
          <Row label="日均日前价" value={`${num(selected.avgDa, 2)} 元/MWh`} />
          <Row label="日均实时价" value={`${num(selected.avgRt, 2)} 元/MWh`} />
          <Row label="当日最高" value={`${num(selected.maxPrice, 2)} 元/MWh`} valueColor={colors.bad} />
          <Row label="当日最低" value={`${num(selected.minPrice, 2)} 元/MWh`} valueColor={colors.good} />
        </Card>
      ) : null}

      <Segmented options={FILTERS} value={filter} onChange={setFilter} />
      <Segmented options={SORTS} value={sort} onChange={setSort} />

      <View style={styles.list}>
        {nodes.map((n) => (
          <TouchableOpacity
            key={n.name}
            onPress={() => setSelectedName(n.name)}
            activeOpacity={0.7}
            style={[styles.item, selected && n.name === selected.name && styles.itemActive]}
          >
            <View style={{ flex: 1 }}>
              <Text style={styles.itemName}>
                {n.name}
                {n.congested ? <Text style={styles.itemTag}> 阻塞</Text> : null}
              </Text>
              <Text style={styles.itemSub}>
                {n.region} · {n.voltage} kV · 实时 {num(n.avgRt, 1)}
              </Text>
            </View>
            <Text style={[styles.itemPrice, { color: priceColor(n.avgDa) }]}>{num(n.avgDa, 2)}</Text>
          </TouchableOpacity>
        ))}
        {!nodes.length ? <Text style={styles.empty}>该筛选条件下没有节点</Text> : null}
      </View>
    </Screen>
  );
}

function LegendDot({ color, text }) {
  return (
    <View style={styles.legendItem}>
      <View style={[styles.legendDot, { backgroundColor: color }]} />
      <Text style={styles.legendText}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  bigPrice: { fontSize: fontSize.h2, fontWeight: '700' },
  legend: { flexDirection: 'row', marginTop: spacing.sm },
  legendItem: { flexDirection: 'row', alignItems: 'center', marginRight: spacing.md },
  legendDot: { width: 7, height: 7, borderRadius: 4, marginRight: 5 },
  legendText: { color: colors.muted, fontSize: fontSize.caption },
  list: { marginTop: spacing.xs },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    borderRadius: radius - 6,
  },
  itemActive: { backgroundColor: colors.cardAlt },
  itemName: { color: colors.text, fontSize: fontSize.body },
  itemTag: { color: colors.warn, fontSize: fontSize.caption },
  itemSub: { color: colors.muted, fontSize: fontSize.caption, marginTop: 2 },
  itemPrice: { fontSize: fontSize.body, fontWeight: '700' },
  empty: { color: colors.muted, fontSize: fontSize.small, paddingVertical: spacing.lg },
});
