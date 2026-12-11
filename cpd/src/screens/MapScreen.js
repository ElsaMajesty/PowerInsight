import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Animated, Easing, Platform, ScrollView, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import Svg, { Circle, ClipPath, Defs, G, Line, Path, Rect, Text as MapLabel } from 'react-native-svg';
import { useShanghaiClock, lastMapPoint } from '../utils/marketClock';
import useReducedMotion from '../hooks/useReducedMotion';
import GlassSurface from '../components/GlassSurface';
import { useApp } from '../context/AppContext';
import LineChart from '../components/LineChart';
import { fetchMapHistory } from '../api/mapHistory';
import { LAST_DAY, TIMES, MapButton, MapClock, MapTimeline, UnitOverview, UnitStatus } from './MapHistoryControls';
import { cityName, mapColors as colors, mapRadius as radius, nodeName, regionName } from './mapPresentation';
import boundary from '../../assets/shaanxi.json';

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

const bands = [
  { latitude: 40, color: '#d5eafa', label: 'Northern Shaanxi' },
  { latitude: 35.6, color: '#f9eac9', label: 'Guanzhong' },
  { latitude: 34.05, color: '#d5efdf', label: 'Southern Shaanxi' },
];
const grid = Array.from({ length: 13 }, (_, index) => index * 28);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

function NodeMap({ nodes, selected, onSelect, price }) {
  const markers = nodes.filter(({ lng, lat }) => Number.isFinite(lng) && Number.isFinite(lat));

  const selection = selected && markers.includes(selected) ? selected : null;
  const reduced = useReducedMotion();
  const pulse = useRef(new Animated.Value(0)).current;
  const selectedName = selection?.name;
  useEffect(() => {
    if (reduced || !selectedName) return undefined;
    pulse.setValue(1);
    const animation = Animated.timing(pulse, { toValue: 0, duration: 520, easing: Easing.out(Easing.quad),
      useNativeDriver: false, isInteraction: false });
    animation.start();
    return () => animation.stop();
  }, [pulse, reduced, selectedName]);
  const [left, top] = selection ? project(selection.lng, selection.lat) : [0, 0];
  const calloutX = left > 145 ? Math.max(4, left - 139) : Math.min(mapWidth - 134, left + 12);
  const calloutY = Math.max(3, Math.min(mapHeight - 42, top - 42));

  return (
    <View style={styles.card}>
      <GlassSurface radius={radius} />
      <Text style={styles.section}>Shaanxi substations</Text>
      <Svg width="100%" height={mapHeight} viewBox={`0 0 ${mapWidth} ${mapHeight}`}>
        <Defs><ClipPath id="substation-boundary"><Path d={outline} fillRule="evenodd" /></ClipPath></Defs>
        <Rect width={mapWidth} height={mapHeight} rx={12} fill="#f0f6fc" />
        {grid.map(value => <G key={value} stroke="#dce9f4" strokeWidth={0.7}>
          <Line x1={value} x2={value} y1="0" y2={mapHeight} />
          <Line x1="0" x2={mapWidth} y1={value} y2={value} />
        </G>)}
        <G clipPath="url(#substation-boundary)">
          {bands.map(({ latitude, color }, index) => {
            const y = Math.max(0, project(108.5, latitude)[1]);
            const lower = bands[index + 1] ? project(108.5, bands[index + 1].latitude)[1] : mapHeight;
            return <Rect key={latitude} width={mapWidth} y={y} height={lower - y} fill={color} />;
          })}
        </G>
        <Path d={outline} fill="none" stroke="#628fb8" strokeWidth={1.25} />
        {markers.map((node) => {
          const [x, y] = project(node.lng, node.lat);
          const select = () => onSelect(node.name);
          const selectionProps = Platform.OS === 'web' ? { onClick: select } : { onPress: select };
          return (
            <G key={node.name} {...selectionProps}
              accessibilityLabel={`${nodeName(node.name)}, ${price(node)} CNY per megawatt-hour`}>
              <Circle cx={x} cy={y} r={7} fill="#ffffff" fillOpacity={0.01} />
              {node.congested && <Circle cx={x} cy={y} r={6.7} fill="none" stroke={colors.bad} strokeOpacity={0.7} />}
              <Circle cx={x} cy={y} r={selected === node ? 5.5 : 3.8} fill={priceColor(price(node))}
                stroke={selected === node ? colors.text : colors.bg} strokeWidth={selected === node ? 2 : 1.2} />
            </G>
          );
        })}
        {selection && <G pointerEvents="none">
          {!reduced && <AnimatedCircle cx={left} cy={top} r={pulse.interpolate({ inputRange: [0, 1], outputRange: [17, 6] })}
            opacity={pulse} fill="none" stroke="#4b8ce7" strokeWidth={2} />}
          <Line x1={left} y1={top} x2={calloutX + 65} y2={calloutY + 32} stroke="#6388aa" />
          <Rect x={calloutX} y={calloutY} width={132} height={34} rx={8} fill="#fafdff" fillOpacity={0.97} stroke="#a8c7e4" />
          <MapLabel x={calloutX + 7} y={calloutY + 13} fontSize={9.1} fontFamily="sans-serif" fontWeight="700" fill="#163758">
            {nodeName(selection.name)}
          </MapLabel>
          <MapLabel x={calloutX + 7} y={calloutY + 26} fontSize={8} fontFamily="sans-serif" fill="#496782">
            {cityName(selection.city)} · {regionName(selection.region)}
          </MapLabel>
        </G>}
      </Svg>
      <View style={styles.actions}>{bands.map(({ label, color }) => <View key={label} style={styles.regionBadge}>
        <View style={[styles.regionDot, { backgroundColor: color }]} /><Text style={styles.muted}>{label}</Text>
      </View>)}</View>
      <Text style={{ color: colors.muted, fontSize: 12 }}>
        Regional shading is approximate.{"\n"}CNY/MWh · Green &lt; 280 · Blue 280–399.99 · Red ≥ 400
      </Text>
    </View>
  );
}

export default function MapScreen() {
  const { date: defaultDate } = useApp();
  const [selectedDate, setDate] = useState('');
  const stamp = useShanghaiClock();
  const today = stamp.slice(0, 10);
  const minute = Number(stamp.slice(11, 13)) * 60 + Number(stamp.slice(14));
  const [forecast, setForecast] = useState(false);
  const currentEnd = minute < 15 ? new Date(Date.parse(today + 'T00:00:00Z') - 86400000).toISOString().slice(0, 10) : today;
  const maxDate = forecast || currentEnd > LAST_DAY ? LAST_DAY : currentEnd;
  const date = [selectedDate || defaultDate || maxDate, maxDate].sort()[0];
  const maxPoint = lastMapPoint(date, today, minute, forecast);
  const [requestedPoint, setPoint] = useState(null);
  const point = Math.min(requestedPoint ?? maxPoint, maxPoint);
  const visibleTimes = TIMES.slice(0, maxPoint + 1);
  const [market, setMarket] = useState('da');
  const [view, setView] = useState('map');
  const [result, setResult] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const [selected, setSelected] = useState(null);
  const [onlyCongested, setOnlyCongested] = useState(false);
  const [dragging, setDragging] = useState(false);
  const { width } = useWindowDimensions();
  const wide = width >= 820;
  const insets = useSafeAreaInsets();

  useEffect(() => {
    const request = new AbortController();
    fetchMapHistory(date, request.signal)
      .then((data) => { if (!request.signal.aborted) setResult({ date, attempt, data }); })
      .catch((error) => { if (!request.signal.aborted) setResult({ date, attempt, error }); });
    return () => request.abort();
  }, [date, attempt]);

  const current = result?.date === date && result?.attempt === attempt ? result : null;
  const data = current?.data;
  const displayedMarket = data?.hasRealTime === false ? 'da' : market;
  const price = (node) => node[displayedMarket]?.[point];
  const formatPrice = (node) => Number.isFinite(price(node)) ? price(node).toFixed(2) : '—';
  const nodes = useMemo(() => data ? data.nodes.filter(node => !onlyCongested || node.congested)
    .sort((a, b) => (b[displayedMarket]?.[point] ?? -Infinity) - (a[displayedMarket]?.[point] ?? -Infinity)) : [],
    [data, onlyCongested, displayedMarket, point]);
  const shown = nodes.find((node) => node.name === selected) ?? nodes[0];
  const curve = shown?.[displayedMarket];

  const details = shown && (
    <View style={styles.card}>
      <View style={styles.between}>
        <Text style={styles.section}>{nodeName(shown.name)} · {shown.voltage} kV</Text>
        <Text style={{ color: priceColor(price(shown)), fontSize: 18, fontWeight: '700' }}>
          {formatPrice(shown)}
        </Text>
      </View>
      <Text style={styles.muted}>
        {TIMES[point]} · CNY/MWh · {regionName(shown.region)} · {cityName(shown.city)}{shown.congested ? ' · Congested that day' : ''}
      </Text>
      <LineChart series={[{ key: displayedMarket, label: displayedMarket === 'da' ? 'Day-ahead' : 'Real-time', data: curve?.slice(0, maxPoint + 1), color: priceColor(price(shown)) }]} labels={visibleTimes} digits={2} yUnit="CNY/MWh" />
    </View>
  );

  return (
    <View style={styles.screen}>
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <Text style={styles.title}>Shaanxi Power Map</Text>
        <Text style={styles.muted}>{date} · {TIMES[point]}</Text>
        <MapClock date={date} point={point} maxDate={maxDate} maxPoint={maxPoint} forecast={forecast}
          onForecast={setForecast} onDate={value => { setDate(value); setPoint(null); }} onPoint={setPoint} />
        <View style={styles.actions}>
          <MapButton label="Node prices" active={view === 'map'} onPress={() => setView('map')} />
          <MapButton label="Unit status" active={view === 'units'} onPress={() => setView('units')} />
        </View>
      </View>
      <ScrollView key={view} style={{ flex: 1 }} scrollEnabled={!dragging}
        contentContainerStyle={styles.content}>
        {!current && <Text style={styles.muted}>Loading data for {date}…</Text>}
        {!!current?.error && <View style={styles.card}>
          <Text style={{ color: colors.bad }}>{current.error.message}</Text>
          <MapButton label="Retry" onPress={() => setAttempt((value) => value + 1)} />
        </View>}
        {data?.hasRealTime === false && view === 'map' && <Text style={styles.muted}>Day-ahead prices from the local database.</Text>}
        {data && (view === 'units' ? (data.units ? <UnitStatus units={data.units} maxPoint={maxPoint} point={point} onPoint={setPoint} />
          : <Text style={styles.muted}>Unit snapshots are unavailable for this date.</Text>) : <>
          <View style={styles.actions}>
            <MapButton label="Day-ahead" active={displayedMarket === 'da'} onPress={() => setMarket('da')} />
            {data.hasRealTime !== false && <MapButton label="Real-time" active={displayedMarket === 'rt'} onPress={() => setMarket('rt')} />}
            <MapButton label={onlyCongested ? 'Show all nodes' : 'Congested only'} active={onlyCongested}
              onPress={() => setOnlyCongested((value) => !value)} />
          </View>
          <View style={{ flexDirection: wide ? 'row' : 'column', gap: 12 }}>
            <View style={wide && { flex: 1.5 }}>
              <NodeMap nodes={nodes} selected={shown} onSelect={setSelected} price={price} />
            </View>
            <View style={wide && { flex: 1 }}>
              {data.units && <UnitOverview units={data.units} point={point} onDetails={() => setView('units')} />}
            </View>
          </View>
          {details}
          <View style={styles.card}>
            <Text style={styles.section}>Node prices · {TIMES[point]}</Text>
            {nodes.length === 0 && <Text style={styles.muted}>No nodes were marked as congested on this date.</Text>}
            {nodes.map((node) => (
              <TouchableOpacity key={node.name} style={[styles.between, styles.listRow]}
                accessibilityRole="button" accessibilityState={{ selected: shown === node }}
                onPress={() => setSelected(node.name)}>
                <View>
                  <Text style={styles.listName}>{nodeName(node.name)}</Text>
                  <Text style={styles.muted}>{regionName(node.region)} · {node.voltage} kV{node.congested ? ' · Congested' : ''}</Text>
                </View>
                <Text style={{ color: priceColor(price(node)), fontWeight: '700' }}>{formatPrice(node)}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </>)}
      </ScrollView>
      <MapTimeline point={point} maxPoint={maxPoint} onPoint={setPoint} onDragging={setDragging} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { padding: 14, gap: 8, borderBottomWidth: 1, borderBottomColor: colors.border },
  title: { color: colors.text, fontSize: 24, fontWeight: '700' },
  content: { padding: 14, gap: 12 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 },
  regionBadge: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  regionDot: { width: 10, height: 10, borderRadius: 5, borderWidth: 1, borderColor: '#b4c8dc' },
  actions: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  muted: { color: colors.muted, fontSize: 12 },
  card: { padding: 13, borderRadius: radius, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, gap: 7 },
  section: { color: colors.text, fontSize: 16, fontWeight: '700' },
  listName: { color: colors.text, fontSize: 14 },
  listRow: { borderTopWidth: 1, borderTopColor: colors.border, paddingVertical: 8 },
});
