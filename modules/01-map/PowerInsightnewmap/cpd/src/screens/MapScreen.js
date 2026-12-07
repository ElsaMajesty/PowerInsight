// 陕西历史节点电价与机组状态
import React, { useEffect, useState } from 'react';
import { Platform, ScrollView, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import LineChart from '../components/LineChart';
import { fetchMapHistory } from '../api/mapHistory';
import { LAST_DAY, TIMES, MapButton, MapClock, MapTimeline, UnitOverview, UnitStatus } from './MapHistoryControls';
import { appConfig } from '../theme';
import boundary from '../../assets/shaanxi.json';

const { colors, radius } = appConfig;

const priceColor = (p) => {
  if (p >= 400) return colors.bad;
  if (p >= 280) return colors.primary;
  return colors.good;
};

const mapWidth = 300;
const mapHeight = 350;
const longitudeScale = Math.cos(35.5 * Math.PI / 180);
const scale = 316 / (39.3 - 31.6);

function project(lng, lat) {
  return [
    mapWidth / 2 + (lng - 108.5) * longitudeScale * scale,
    mapHeight / 2 - (lat - 35.45) * scale,
  ];
}

const outline = boundary.coordinates.map((polygon) =>
  polygon.map((ring) => ring.map(([lng, lat], i) =>
    `${i ? 'L' : 'M'}${project(lng, lat).join(',')}`
  ).join(' ') + ' Z').join(' ')
).join(' ');

function NodeMap({ nodes, selected, onSelect, price }) {
  const markers = nodes.filter(({ lng, lat }) => Number.isFinite(lng) && Number.isFinite(lat));

  return (
    <View style={{ backgroundColor: colors.card, borderRadius: radius, marginBottom: 12, padding: 12 }}>
      <Text style={{ color: colors.text, fontWeight: '700' }}>陕西省 · 节点位置</Text>
      <Svg width="100%" height={mapHeight} viewBox={`0 0 ${mapWidth} ${mapHeight}`}>
        <Path d={outline} fill={colors.bg} fillRule="evenodd" stroke={colors.primary} strokeWidth={1} />
        {markers.map((node) => {
          const [x, y] = project(node.lng, node.lat);
          const select = () => onSelect(node.name);
          const selectionProps = Platform.OS === 'web' ? { onClick: select } : { onPress: select };
          return (
            <Circle key={node.name} cx={x} cy={y} r={selected === node ? 5.5 : 3.8}
              fill={priceColor(price(node))}
              stroke={selected === node ? colors.text : node.congested ? colors.muted : colors.bg}
              strokeWidth={selected === node ? 2 : 1.2} {...selectionProps}
              accessibilityLabel={`${node.name}，${price(node)} 元每兆瓦时`} />
          );
        })}
      </Svg>
      <Text style={{ color: colors.muted, fontSize: 12 }}>
        时点电价 · 绿 &lt; 280 · 蓝 280–399.99 · 红 ≥ 400 元/MWh
      </Text>
    </View>
  );
}

export default function MapScreen() {
  const [date, setDate] = useState(LAST_DAY);
  const [point, setPoint] = useState(57);
  const [market, setMarket] = useState('da');
  const [view, setView] = useState('map');
  const [result, setResult] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const [selected, setSelected] = useState(null);
  const [onlyCongested, setOnlyCongested] = useState(false);
  const [dragging, setDragging] = useState(false);
  const { width } = useWindowDimensions();
  const wide = width >= 820;

  useEffect(() => {
    const request = new AbortController();
    fetchMapHistory(date, request.signal)
      .then((data) => { if (!request.signal.aborted) setResult({ date, attempt, data }); })
      .catch((error) => { if (!request.signal.aborted) setResult({ date, attempt, error }); });
    return () => request.abort();
  }, [date, attempt]);

  const current = result?.date === date && result?.attempt === attempt ? result : null;
  const data = current?.data;
  const price = (node) => node[market][point];
  const nodes = data ? data.nodes.filter((node) => !onlyCongested || node.congested)
    .sort((a, b) => price(b) - price(a)) : [];
  const shown = nodes.find((node) => node.name === selected) ?? nodes[0];
  const curve = shown?.[market];
  const note = view === 'map' ? data?.priceNature : data?.unitNature;

  const details = shown && (
    <View style={styles.card}>
      <View style={styles.between}>
        <Text style={styles.section}>{shown.name} · {shown.voltage} kV</Text>
        <Text style={{ color: priceColor(price(shown)), fontSize: 18, fontWeight: '700' }}>
          {price(shown).toFixed(2)}
        </Text>
      </View>
      <Text style={styles.muted}>
        {TIMES[point]} · 元/MWh · {shown.region} {shown.city}{shown.congested ? ' · 当日标记阻塞' : ''}
      </Text>
      <LineChart data={curve.map((y, i) => ({ x: i + 1, y }))} color={priceColor(price(shown))} />
      <View style={styles.between}>
        <Text style={styles.muted}>00:15</Text>
        <Text style={styles.muted}>当日 96 点曲线</Text>
        <Text style={styles.muted}>24:00</Text>
      </View>
    </View>
  );

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <View style={styles.between}>
          <Text style={styles.title}>陕西电力地图</Text>
          <MapClock date={date} point={point} onDate={setDate} onPoint={setPoint} />
        </View>
        <View style={styles.actions}>
          <MapButton label="节点电价" active={view === 'map'} onPress={() => setView('map')} />
          <MapButton label="机组状态" active={view === 'units'} onPress={() => setView('units')} />
        </View>
      </View>
      <ScrollView key={view} style={{ flex: 1 }} scrollEnabled={!dragging}
        contentContainerStyle={styles.content}>
        {!current && <Text style={styles.muted}>正在读取 {date} 的数据…</Text>}
        {!!current?.error && <View style={styles.card}>
          <Text style={{ color: colors.bad }}>{current.error.message}</Text>
          <MapButton label="重试" onPress={() => setAttempt((value) => value + 1)} />
        </View>}
        {!!note && <Text style={styles.muted}>数据标注 · {note}</Text>}
        {data && (view === 'units' ? <UnitStatus units={data.units} point={point} onPoint={setPoint} /> : <>
          <View style={styles.actions}>
            <MapButton label="日前" active={market === 'da'} onPress={() => setMarket('da')} />
            <MapButton label="实时" active={market === 'rt'} onPress={() => setMarket('rt')} />
            <MapButton label={onlyCongested ? '显示全部节点' : '只看阻塞节点'} active={onlyCongested}
              onPress={() => setOnlyCongested((value) => !value)} />
            <Text style={styles.muted}>{TIMES[point]} · {nodes.length}/{data.nodes.length} 个节点</Text>
          </View>
          <View style={{ flexDirection: wide ? 'row' : 'column', gap: 12 }}>
            <View style={wide && { flex: 1.5 }}>
              <NodeMap nodes={nodes} selected={shown} onSelect={setSelected} price={price} />
            </View>
            <View style={wide && { flex: 1 }}>
              <UnitOverview units={data.units} point={point} onDetails={() => setView('units')} />
            </View>
          </View>
          {details}
          <View style={styles.card}>
            <Text style={styles.section}>节点电价 · {TIMES[point]}</Text>
            {nodes.length === 0 && <Text style={styles.muted}>该日没有标记为阻塞的节点。</Text>}
            {nodes.map((node) => (
              <TouchableOpacity key={node.name} style={[styles.between, styles.listRow]}
                accessibilityRole="button" accessibilityState={{ selected: shown === node }}
                onPress={() => setSelected(node.name)}>
                <View>
                  <Text style={styles.listName}>{node.name}</Text>
                  <Text style={styles.muted}>{node.region} · {node.voltage} kV{node.congested ? ' · 阻塞' : ''}</Text>
                </View>
                <Text style={{ color: priceColor(price(node)), fontWeight: '700' }}>{price(node).toFixed(2)}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </>)}
      </ScrollView>
      <MapTimeline point={point} onPoint={setPoint} onDragging={setDragging} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  header: { padding: 14, gap: 8, borderBottomWidth: 1, borderBottomColor: colors.border },
  title: { color: colors.text, fontSize: 22, fontWeight: '700' },
  content: { padding: 14, gap: 12 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 },
  actions: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  muted: { color: colors.muted, fontSize: 12 },
  card: { padding: 13, borderRadius: radius, backgroundColor: colors.card, gap: 7 },
  section: { color: colors.text, fontSize: 16, fontWeight: '700' },
  listName: { color: colors.text, fontSize: 14 },
  listRow: { borderTopWidth: 1, borderTopColor: colors.border, paddingVertical: 8 },
});

