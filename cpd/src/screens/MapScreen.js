// 地图页 —— 机组分布 + 节点电价分布（经纬度散点）+ 单节点 96 点曲线
//
// 课程约定不接第三方地图 SDK，所以用真实 lng/lat 画归一化散点图：位置关系准确，只是没有底图瓦片。
import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Circle, Text as SvgText } from 'react-native-svg';
import { fetchMapNodes, fetchMapOverview, fetchNodeCurve } from '../api/data';
import useApi from '../hooks/useApi';
import { useApp } from '../context/AppContext';
import LineChart from '../components/LineChart';
import Segmented from '../components/Segmented';
import DateField from '../components/DateField';
import { Card, Row, Kpi, KpiRow } from '../components/Card';
import { Screen, PageHeader, Loading, ErrorState, Banner } from '../components/ScreenState';
import { appConfig } from '../theme';
import { nodeName, cityName, regionName, groupName } from '../utils/enums';
import { num } from '../utils/format';

const { colors, radius, spacing, fontSize } = appConfig;

const priceColor = (p) => {
  if (p >= 400) return colors.bad;
  if (p >= 280) return colors.primary;
  return colors.good;
};

const VIEW = [
  { key: 'nodes', label: 'Node price' },
  { key: 'cities', label: 'Units by city' },
  { key: 'groups', label: 'By group' },
];

const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'congested', label: 'Congested' },
  { key: '750', label: '750 kV' },
  { key: '330', label: '330 kV' },
  { key: '220', label: '220 kV' },
];

const SORTS = [
  { key: 'price', label: 'By price' },
  { key: 'name', label: 'By name' },
];

function timeLabels(n) {
  const step = 1440 / n;
  return Array.from({ length: n }, (_, i) => {
    const total = Math.round(step * (i + 1));
    if (total >= 1440) return '24:00';
    return `${`${Math.floor(total / 60)}`.padStart(2, '0')}:${`${total % 60}`.padStart(2, '0')}`;
  });
}

// Lat/lon scatter plot without a basemap.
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
                  fill={priceColor(p.avg_price)}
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
                {nodeName(p.name)}
              </SvgText>
            ))}
        </Svg>
      )}
    </View>
  );
}

export default function MapScreen({ onOpenDevice }) {
  const { date, setDate, availableDates } = useApp();
  const [view, setView] = useState('nodes');
  const [filter, setFilter] = useState('all');
  const [sort, setSort] = useState('price');
  const [selectedName, setSelectedName] = useState(null);
  const [curve, setCurve] = useState([]);

  const nodesApi = useApi(() => fetchMapNodes(date), [date]);
  const overviewApi = useApi(() => fetchMapOverview(date), [date]);

  const nodes = useMemo(() => {
    const all = (nodesApi.data && nodesApi.data.nodes) || [];
    let list = all;
    if (filter === 'congested') list = list.filter((n) => n.congested);
    else if (filter !== 'all') list = list.filter((n) => String(n.voltage) === filter);
    const sorted = [...list];
    if (sort === 'price') sorted.sort((a, b) => b.avg_price - a.avg_price);
    else sorted.sort((a, b) => String(a.name).localeCompare(String(b.name), 'zh-Hans-CN'));
    return sorted;
  }, [nodesApi.data, filter, sort]);

  const selected = nodes.find((n) => n.name === selectedName) || nodes[0] || null;

  // 曲线单独请求：切换节点才拉，避免一次拉 37 条
  useEffect(() => {
    if (!selected) {
      setCurve([]);
      return;
    }
    let alive = true;
    fetchNodeCurve(date, selected.name)
      .then((res) => alive && setCurve((res.series || []).map((p) => p.price)))
      .catch(() => alive && setCurve([]));
    return () => {
      alive = false;
    };
  }, [date, selected && selected.name]);

  const ov = (overviewApi.data && overviewApi.data.overview) || null;
  const cities = (overviewApi.data && overviewApi.data.cities) || [];
  const groups = (overviewApi.data && overviewApi.data.groups) || [];

  if (!nodesApi.data) {
    return nodesApi.error ? (
      <ErrorState error={nodesApi.error} onRetry={nodesApi.reload} />
    ) : (
      <Loading text="Loading node prices…" />
    );
  }

  const avgList = nodes.map((n) => n.avg_price);
  const header = (
    <PageHeader
      title="Node prices"
      subtitle={`${date} · ${nodesApi.data.count} nodes · 81 units · CNY/MWh`}
      right={
        <View style={styles.headRight}>
          {onOpenDevice ? (
            <Pressable onPress={onOpenDevice} style={styles.deviceBtn} hitSlop={6}>
              <Ionicons name="battery-charging-outline" size={15} color={colors.primary} />
              <Text style={styles.deviceText}>Device</Text>
            </Pressable>
          ) : null}
          <DateField value={date} onChange={setDate} availableDates={availableDates} />
        </View>
      }
    />
  );

  return (
    <Screen onRefresh={nodesApi.refresh} refreshing={nodesApi.refreshing}>
      {header}

      {nodesApi.error ? (
        <Banner tone="warn" title="Refresh failed, showing the previous data">
          {nodesApi.error.message}
        </Banner>
      ) : null}

      <Card>
        <KpiRow>
          <Kpi label="Units" value={ov ? ov.totalUnits : '—'} unit="units" />
          <Kpi label="Installed capacity" value={ov ? num(ov.totalCapacityMw, 0) : '—'} unit="MW" />
          <Kpi label="Online ratio" value={ov ? num(ov.openRatio, 1) : '—'} unit="%" color={colors.good} />
        </KpiRow>
        <Row
          label="Average price range"
          value={avgList.length ? `${num(Math.min(...avgList), 1)} ~ ${num(Math.max(...avgList), 1)} CNY/MWh` : '—'}
        />
        <Row
          label="Congested nodes"
          value={`${nodes.filter((n) => n.congested).length} / ${nodes.length}`}
          valueColor={colors.warn}
        />
      </Card>

      <Segmented options={VIEW} value={view} onChange={setView} />

      {view === 'nodes' ? (
        <>
          <Card title="Node map" subtitle="Normalised real lat/lon; colour = daily average price">
            <ScatterMap nodes={nodes} selectedName={selected ? selected.name : null} onSelect={setSelectedName} />
            <View style={styles.legend}>
              <LegendDot color={colors.good} text="< 280" />
              <LegendDot color={colors.primary} text="280–400" />
              <LegendDot color={colors.bad} text="≥ 400" />
            </View>
          </Card>

          {selected ? (
            <Card
              title={`${nodeName(selected.name)} · ${selected.voltage} kV`}
              subtitle={`${regionName(selected.region)} ${cityName(selected.city)}${selected.congested ? ' · congested' : ''}`}
              right={
                <Text style={[styles.bigPrice, { color: priceColor(selected.avg_price) }]}>
                  {num(selected.avg_price, 2)}
                </Text>
              }
            >
              <LineChart
                series={[{ key: 'curve', label: 'Day-ahead', color: priceColor(selected.avg_price), data: curve }]}
                labels={timeLabels(curve.length)}
                height={165}
                digits={1}
                yUnit="CNY/MWh"
              />
              <Row label="Daily average" value={`${num(selected.avg_price, 2)} CNY/MWh`} />
              <Row label="Daily high" value={`${num(selected.max_price, 2)} CNY/MWh`} valueColor={colors.bad} />
              <Row label="Daily low" value={`${num(selected.min_price, 2)} CNY/MWh`} valueColor={colors.good} />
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
                    {nodeName(n.name)}
                    {n.congested ? <Text style={styles.itemTag}> congested</Text> : null}
                  </Text>
                  <Text style={styles.itemSub}>
                    {regionName(n.region)} · {n.voltage} kV
                  </Text>
                </View>
                <Text style={[styles.itemPrice, { color: priceColor(n.avg_price) }]}>
                  {num(n.avg_price, 2)}
                </Text>
              </TouchableOpacity>
            ))}
            {!nodes.length ? <Text style={styles.empty}>No nodes under this filter</Text> : null}
          </View>
        </>
      ) : null}

      {view === 'cities' ? (
        <Card title="Units by city" subtitle="Units and online ratio grouped by city">
          {cities.map((c) => (
            <Row
              key={c.city}
              label={`${regionName(c.region)} · ${cityName(c.city)}`}
              value={`${c.open_units}/${c.units} units · ${num(c.open_rate, 1)}%`}
            />
          ))}
          {!cities.length ? <Text style={styles.empty}>No city data for this date</Text> : null}
        </Card>
      ) : null}

      {view === 'groups' ? (
        <Card title="Units by group" subtitle="Installed vs online capacity">
          {groups.map((g) => (
            <Row
              key={g.grp}
              label={groupName(g.grp)}
              value={`${num(g.open_capacity_mw, 0)} / ${num(g.capacity_mw, 0)} MW · ${num(g.open_rate, 1)}%`}
            />
          ))}
          {!groups.length ? <Text style={styles.empty}>No group data for this date</Text> : null}
        </Card>
      ) : null}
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
  headRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  deviceBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  deviceText: { color: colors.primary, fontSize: fontSize.caption },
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