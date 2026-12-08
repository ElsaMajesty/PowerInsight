import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useIsFocused } from '@react-navigation/native';
import Svg, {
  Circle,
  G,
  Line,
  Polyline,
  Rect,
  Text as SvgText,
} from 'react-native-svg';

import { fetchPriceSeries, priceAvailableDates, today } from '../api/endpoints';
import CalendarModal from '../components/CalendarModal';
import { lightPageConfig } from '../theme';

const { colors, radius } = lightPageConfig;

const PRICE_TYPES = [
  { key: 'da', label: 'Day-ahead' },
  { key: 'rt', label: 'Real-time' },
];
const PRICE_CATEGORIES = [
  { key: 'all', label: 'All' },
  { key: 're', label: 'Renewable' },
  { key: 'thermal', label: 'Thermal' },
];
const POINT_MODES = [
  { key: 96, label: '96 pts' },
  { key: 24, label: '24 pts' },
];
const SEGMENTS = [
  { key: 'morning', label: 'Morning', range: '06–11', color: colors.accent },
  { key: 'midday', label: 'Midday', range: '11–15', color: colors.good },
  { key: 'evening', label: 'Evening', range: '17–22', color: colors.bad },
  { key: 'night', label: 'Night / Off-peak', range: 'Rest', color: colors.primary },
];
const CARD = { backgroundColor: colors.card, borderRadius: radius, padding: 14, marginBottom: 12 };
const MUTED = { color: colors.muted, fontSize: 11 };
const PRICE_MIN = 0;
const PRICE_MAX = 1500;
const round2 = (v) => Math.round(v * 100) / 100;
const unitLabel = (unit) => String(unit || 'CNY/MWh').replace(/元/g, 'CNY');

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function weekdayOf(date) {
  const d = new Date(`${date}T00:00:00Z`);
  return WEEKDAYS[d.getUTCDay()];
}

function labelOf(list, key) {
  const hit = list.find((item) => item.key === key);
  return hit ? hit.label : String(key);
}

function hourOf(time) {
  const h = parseInt(String(time).slice(0, 2), 10);
  return Number.isFinite(h) ? h % 24 : 0;
}

function segmentKeyOf(hour) {
  if (hour >= 6 && hour < 11) return 'morning';
  if (hour >= 11 && hour < 15) return 'midday';
  if (hour >= 17 && hour < 22) return 'evening';
  return 'night';
}

function Segmented({ options, value, onChange }) {
  return (
    <View style={{ flexDirection: 'row', backgroundColor: colors.card, borderRadius: radius, padding: 3 }}>
      {options.map((option) => {
        const active = value === option.key;
        return (
          <TouchableOpacity
            key={option.key}
            onPress={() => onChange(option.key)}
            style={{
              paddingVertical: 6,
              paddingHorizontal: 12,
              borderRadius: radius - 3,
              backgroundColor: active ? colors.primary : 'transparent',
            }}
          >
            <Text style={{ color: active ? '#fff' : colors.muted, fontSize: 12, fontWeight: active ? '600' : '400' }}>
              {option.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

function Kpi({ label, value, unit, color, style }) {
  return (
    <View style={[{
      flex: 1,
      backgroundColor: colors.card,
      borderRadius: radius,
      padding: 12,
      marginRight: 8,
    }, style]}>
      <Text style={{ color: colors.muted, fontSize: 11, marginBottom: 4 }}>{label}</Text>
      <Text style={{ color: color || colors.text, fontSize: 20, fontWeight: '700' }}>
        {value}
        {unit ? <Text style={{ color: colors.muted, fontSize: 10, fontWeight: '400' }}> {unit}</Text> : null}
      </Text>
    </View>
  );
}

function Row({ label, value, note, color }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 6 }}>
      <Text style={{ color: colors.muted, fontSize: 13 }}>{label}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'baseline' }}>
        <Text style={{ color: color || colors.text, fontSize: 14, fontWeight: '600' }}>{value}</Text>
        {note ? <Text style={{ color: colors.muted, fontSize: 11, marginLeft: 6 }}>{note}</Text> : null}
      </View>
    </View>
  );
}

function SegmentCard({ segment }) {
  return (
    <View style={{
      width: '48%',
      backgroundColor: colors.bg,
      borderRadius: radius,
      padding: 10,
      marginBottom: 8,
      borderLeftWidth: 3,
      borderLeftColor: segment.color,
    }}>
      <Text style={{ color: colors.text, fontSize: 12 }}>{segment.label}</Text>
      <Text style={{ color: segment.color, fontSize: 17, fontWeight: '700', marginTop: 4 }}>
        {segment.avg === null ? '—' : segment.avg.toFixed(1)}
      </Text>
      <Text style={{ color: colors.muted, fontSize: 10, marginTop: 2 }}>
        {segment.range} · {segment.count} pts
      </Text>
    </View>
  );
}

function Metric({ label, value, unit, color }) {
  return (
    <View style={{ flex: 1, marginRight: 6 }}>
      <Text style={{ color: colors.muted, fontSize: 10, marginBottom: 2 }}>{label}</Text>
      <Text style={{ color: color || colors.text, fontSize: 15, fontWeight: '700' }}>
        {value}
        {unit ? <Text style={{ color: colors.muted, fontSize: 9, fontWeight: '400' }}> {unit}</Text> : null}
      </Text>
    </View>
  );
}

function PointDetailCard({ detail, points, onClose }) {
  const spreadColor = detail.spread === null
    ? colors.text
    : detail.spread > 0 ? colors.bad : detail.spread < 0 ? colors.good : colors.text;
  const diffColor = detail.diffAvg === null
    ? colors.text
    : detail.diffAvg > 0 ? colors.bad : detail.diffAvg < 0 ? colors.good : colors.text;
  const tags = [];
  if (detail.isPeak) tags.push('Peak');
  if (detail.isValley) tags.push('Valley');
  if (detail.isAbnormal) tags.push('Out of range');
  const priceText = (v) => (v === null ? '—' : v.toFixed(1));
  const volumeText = (v) => (v === null ? '—' : `${v.toFixed(1)} MWh`);
  const diffText = detail.diffAvg === null
    ? '—'
    : `${detail.diffAvg > 0 ? '+' : ''}${detail.diffAvg.toFixed(2)} CNY/MWh`;

  return (
    <View style={CARD}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
        <Text style={{ color: colors.text, fontSize: 14, fontWeight: '600' }}>
          Selected point · {detail.point.time}
        </Text>
        <TouchableOpacity onPress={onClose}>
          <Text style={{ color: colors.muted, fontSize: 11 }}>Clear selection ✕</Text>
        </TouchableOpacity>
      </View>
      <Text style={{ color: colors.muted, fontSize: 10, marginBottom: 10 }}>
        Point {detail.index + 1} / {detail.total} · {detail.segment.label} ({detail.segment.range}) · {points === 24 ? '24 pts averaged from 4' : '15-min resolution'}
      </Text>
      <View style={{ flexDirection: 'row', marginBottom: 6 }}>
        <Metric label="Day-ahead price" value={priceText(detail.daPrice)} unit="CNY/MWh" color={colors.primary} />
        <Metric label="Real-time price" value={priceText(detail.rtPrice)} unit="CNY/MWh" color={colors.accent} />
        <Metric label="DA − RT" value={priceText(detail.spread)} unit="CNY/MWh" color={spreadColor} />
      </View>
      <Row label={`Day-ahead volume${points === 24 ? ' (avg)' : ''}`} value={volumeText(detail.daVolume)} />
      <Row label={`Real-time volume${points === 24 ? ' (avg)' : ''}`} value={volumeText(detail.rtVolume)} />
      <Row
        label="Diff. from daily average"
        value={diffText}
        note={detail.avg === null ? '' : `Avg ${detail.avg.toFixed(1)}`}
        color={diffColor}
      />
      <Row
        label="Daily rank (high to low)"
        value={`Rank ${detail.rank} / ${detail.total}`}
        note="Higher = pricier"
      />
      <Row
        label="Tags"
        value={tags.length ? tags.join(' / ') : 'Normal'}
        color={tags.length ? colors.accent : colors.text}
      />
    </View>
  );
}

function Marker({ x, y, label, value, time, color, chartWidth, chartHeight, placement }) {
  const text = `${label} ${value.toFixed(1)} · ${time}`;
  const boxW = Math.min(Math.max(chartWidth - 4, 60), 150, Math.max(78, text.length * 7 + 12));
  const boxH = 18;
  let boxX = x - boxW / 2;
  boxX = Math.max(2, Math.min(boxX, chartWidth - boxW - 2));
  let boxY = placement === 'bottom' ? y + 10 : y - boxH - 10;
  if (boxY < 2) boxY = y + 10;
  if (boxY + boxH > chartHeight - 2) boxY = y - boxH - 10;

  return (
    <G>
      <Line
        x1={x}
        y1={y}
        x2={x}
        y2={boxY + boxH / 2}
        stroke={color}
        strokeWidth={1}
        strokeDasharray="2,2"
        opacity={0.6}
      />
      <Circle cx={x} cy={y} r={4} fill={color} stroke="#FFFFFF" strokeWidth={1.5} />
      <Rect x={boxX} y={boxY} width={boxW} height={boxH} rx={4} fill={colors.card} stroke={color} strokeWidth={1} />
      <SvgText x={boxX + boxW / 2} y={boxY + 13} fill={color} fontSize={10} fontWeight="600" textAnchor="middle">
        {text}
      </SvgText>
    </G>
  );
}


function SelectionTooltip({ x, y, time, price, color, chartWidth, chartHeight, padding }) {
  const boxW = 94;
  const boxH = 32;
  let boxX = x - boxW / 2;
  boxX = Math.max(padding.left, Math.min(boxX, chartWidth - padding.right - boxW));
  let boxY = y - boxH - 12;
  if (boxY < 2) boxY = y + 12;
  if (boxY + boxH > chartHeight - padding.bottom) boxY = y - boxH - 12;

  return (
    <G>
      <Line
        x1={x}
        y1={padding.top}
        x2={x}
        y2={chartHeight - padding.bottom}
        stroke={color}
        strokeWidth={1}
        strokeDasharray="3,3"
        opacity={0.85}
      />
      <Circle cx={x} cy={y} r={5} fill={color} stroke="#FFFFFF" strokeWidth={2} />
      <Rect x={boxX} y={boxY} width={boxW} height={boxH} rx={6} fill={colors.card} stroke={color} strokeWidth={1.2} />
      <SvgText x={boxX + boxW / 2} y={boxY + 13} fill={colors.muted} fontSize={9} textAnchor="middle">
        {time}
      </SvgText>
      <SvgText x={boxX + boxW / 2} y={boxY + 26} fill={color} fontSize={11} fontWeight="700" textAnchor="middle">
        {`${price.toFixed(1)} CNY/MWh`}
      </SvgText>
    </G>
  );
}

function PriceChart({
  series,
  peakIndex,
  valleyIndex,
  height = 220,
  color = colors.primary,
  showMarkers = true,
  abnormalIndexes = [],
  selectedIndex: selectedIndexProp,
  onSelectIndex,
  interactive = true,
}) {
  const [width, setWidth] = useState(0);
  const [innerSelected, setInnerSelected] = useState(null);
  const touchStartRef = useRef(null);
  useEffect(() => { setInnerSelected(null); }, [series]);
  if (!series || !series.length) return null;

  const controlled = selectedIndexProp !== undefined;
  const currentSelected = controlled ? selectedIndexProp : innerSelected;
  const safeSelected = Number.isInteger(currentSelected) && currentSelected >= 0 && currentSelected < series.length
    ? currentSelected
    : null;

  const padding = { top: 38, right: 12, bottom: 22, left: 12 };
  const plotW = Math.max(width - padding.left - padding.right, 1);
  const plotH = Math.max(height - padding.top - padding.bottom, 1);
  const prices = series.map((p) => p.price);
  const max = Math.max(...prices);
  const min = Math.min(...prices);
  const span = max - min || Math.max(Math.abs(max) * 0.1, 1);
  const yMax = max + span * 0.12;
  const yMin = min < 0 ? min - span * 0.12 : Math.max(0, min - span * 0.12);
  const range = yMax - yMin || 1;
  const xOf = (i) => padding.left + (series.length <= 1 ? 0 : (i / (series.length - 1)) * plotW);
  const yOf = (v) => padding.top + (1 - (v - yMin) / range) * plotH;
  const points = series.map((p, i) => `${xOf(i)},${yOf(p.price)}`).join(' ');
  const peak = showMarkers ? series[peakIndex] : null;
  const valley = showMarkers ? series[valleyIndex] : null;
  const labelIndexes = Array.from(new Set([
    0,
    Math.round((series.length - 1) * 0.25),
    Math.round((series.length - 1) * 0.5),
    Math.round((series.length - 1) * 0.75),
    series.length - 1,
  ]));
  const zeroY = yMin < 0 && yMax > 0 ? yOf(0) : null;
  const selected = safeSelected === null ? null : series[safeSelected];
  const selectPoint = (index) => {
    if (!interactive) return;
    const clamped = Math.max(0, Math.min(series.length - 1, index));
    if (onSelectIndex) onSelectIndex(clamped);
    else setInnerSelected(clamped);
  };
  const indexAt = (x) => Math.round(((x - padding.left) / plotW) * (series.length - 1));
  const handleTouchStart = (event) => {
    if (!interactive) return;
    const touch = (event.nativeEvent.touches && event.nativeEvent.touches[0]) || event.nativeEvent;
    if (touch && Number.isFinite(touch.locationX)) {
      touchStartRef.current = { x: touch.locationX, y: touch.locationY };
    }
  };
  const handleTouchMove = (event) => {
    const start = touchStartRef.current;
    const touch = (event.nativeEvent.touches && event.nativeEvent.touches[0]) || event.nativeEvent;
    if (!start || !touch) return;
    if (Math.abs(touch.locationX - start.x) > 8 || Math.abs(touch.locationY - start.y) > 8) {
      touchStartRef.current = null;
    }
  };
  const handleTouchEnd = () => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (!start) return;
    selectPoint(indexAt(start.x));
  };

  return (
    <View
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
    >
      {width > 0 && (
        <Svg width={width} height={height}>
          {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
            const y = padding.top + ratio * plotH;
            return (
              <Line
                key={`grid-${ratio}`}
                x1={padding.left}
                y1={y}
                x2={width - padding.right}
                y2={y}
                stroke={colors.border}
                strokeWidth={0.6}
                opacity={0.7}
              />
            );
          })}
          {zeroY !== null && (
            <Line
              x1={padding.left}
              y1={zeroY}
              x2={width - padding.right}
              y2={zeroY}
              stroke={colors.muted}
              strokeWidth={0.8}
              strokeDasharray="2,3"
              opacity={0.8}
            />
          )}
          {peak && (
            <Line
              x1={padding.left}
              y1={yOf(peak.price)}
              x2={width - padding.right}
              y2={yOf(peak.price)}
              stroke={colors.bad}
              strokeWidth={1}
              strokeDasharray="4,4"
              opacity={0.65}
            />
          )}
          {valley && (
            <Line
              x1={padding.left}
              y1={yOf(valley.price)}
              x2={width - padding.right}
              y2={yOf(valley.price)}
              stroke={colors.good}
              strokeWidth={1}
              strokeDasharray="4,4"
              opacity={0.65}
            />
          )}
          <Polyline points={points} fill="none" stroke={color} strokeWidth={2.2} />
          {abnormalIndexes.map((index) => {
            const point = series[index];
            if (!point) return null;
            return (
              <Circle
                key={`abnormal-${index}`}
                cx={xOf(index)}
                cy={yOf(point.price)}
                r={4.5}
                fill={colors.accent}
                stroke={colors.bad}
                strokeWidth={1.2}
              />
            );
          })}
          {peak && (
            <Marker
              x={xOf(peakIndex)}
              y={yOf(peak.price)}
              label="Peak"
              value={peak.price}
              time={peak.time}
              color={colors.bad}
              chartWidth={width}
              chartHeight={height}
              placement="top"
            />
          )}
          {valley && (
            <Marker
              x={xOf(valleyIndex)}
              y={yOf(valley.price)}
              label="Valley"
              value={valley.price}
              time={valley.time}
              color={colors.good}
              chartWidth={width}
              chartHeight={height}
              placement="bottom"
            />
          )}
          {selected && (
            <SelectionTooltip
              x={xOf(safeSelected)}
              y={yOf(selected.price)}
              time={selected.time}
              price={selected.price}
              color={color}
              chartWidth={width}
              chartHeight={height}
              padding={padding}
            />
          )}
          {labelIndexes.map((index) => (
            <SvgText
              key={`x-${index}`}
              x={xOf(index)}
              y={height - 6}
              fill={colors.muted}
              fontSize={10}
              textAnchor={index === 0 ? 'start' : index === series.length - 1 ? 'end' : 'middle'}
            >
              {series[index].time}
            </SvgText>
          ))}
          <SvgText x={width - padding.right} y={yOf(max) - 4} fill={colors.muted} fontSize={10} textAnchor="end">
            {max.toFixed(0)}
          </SvgText>
          <SvgText x={width - padding.right} y={yOf(min) + 12} fill={colors.muted} fontSize={10} textAnchor="end">
            {min.toFixed(0)}
          </SvgText>
        </Svg>
      )}
    </View>
  );
}


function LoadingState() {
  return (
    <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.bg, padding: 24 }}>
      <ActivityIndicator color={colors.primary} />
      <Text style={{ color: colors.muted, marginTop: 10 }}>Loading price curve…</Text>
    </View>
  );
}

function ErrorState({ text, onRetry }) {
  return (
    <View style={{ flex: 1, justifyContent: 'center', backgroundColor: colors.bg, padding: 24 }}>
      <Text style={{ color: colors.bad, fontSize: 16, marginBottom: 6 }}>Load failed</Text>
      <Text style={{ color: colors.muted, fontSize: 12, lineHeight: 18 }}>{text}</Text>
      <TouchableOpacity
        onPress={onRetry}
        style={{
          alignSelf: 'flex-start',
          marginTop: 14,
          paddingVertical: 8,
          paddingHorizontal: 14,
          borderRadius: radius,
          backgroundColor: colors.primary,
        }}
      >
        <Text style={{ color: '#fff', fontSize: 12 }}>Retry</Text>
      </TouchableOpacity>
    </View>
  );
}

export default function PriceScreen() {
  const isFocused = useIsFocused();
  const [date, setDate] = useState(today());
  const [priceType, setPriceType] = useState('da');
  const [category, setCategory] = useState('all');
  const [points, setPoints] = useState(96);
  const [data, setData] = useState(null);
  const [compare, setCompare] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [calendarVisible, setCalendarVisible] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(null);
  const requestId = useRef(0);
  const availableDates = useMemo(() => priceAvailableDates(), []);

  const load = useCallback(async (isRefresh = false) => {
    const current = ++requestId.current;
    if (!isRefresh) {
      setLoading(true);
      setError(null);
    }
    try {
      const otherType = priceType === 'da' ? 'rt' : 'da';
      const [res, other] = await Promise.all([
        fetchPriceSeries(date, priceType, points, category),
        fetchPriceSeries(date, otherType, points, category).catch(() => null),
      ]);
      if (current !== requestId.current) return;
      if (!res || !Array.isArray(res.series) || !res.series.length) {
        throw new Error('The API did not return the price curve');
      }
      setData(res);
      setCompare(other && Array.isArray(other.series) && other.series.length ? other : null);
      setError(null);
    } catch (e) {
      if (current !== requestId.current) return;
      setError(e.message || 'Failed to load price data');
      if (!isRefresh) {
        setData(null);
        setCompare(null);
      }
    } finally {
      if (current === requestId.current) setLoading(false);
    }
  }, [date, priceType, category, points]);

  useEffect(() => {
    load(false);
    return () => { requestId.current += 1; };
  }, [load]);

  useEffect(() => {
    setSelectedIndex(null);
  }, [data, date, priceType, category, points]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await load(true);
    setRefreshing(false);
  }, [load]);


  const stats = useMemo(() => {
    if (!data || !data.series || !data.series.length) return null;
    const series = data.series;
    let peak = series[0];
    let valley = series[0];
    let sum = 0;
    series.forEach((p) => {
      sum += p.price;
      if (p.price > peak.price) peak = p;
      if (p.price < valley.price) valley = p;
    });
    const avg = data.stats && Number.isFinite(Number(data.stats.avg))
      ? Number(data.stats.avg)
      : sum / series.length;
    const spread = data.stats && Number.isFinite(Number(data.stats.spread))
      ? Number(data.stats.spread)
      : peak.price - valley.price;
    const negativeCount = series.filter((p) => p.price < 0).length;
    const abnormalPoints = series.filter((p) => p.price < PRICE_MIN || p.price > PRICE_MAX);
    return {
      avg,
      peak,
      valley,
      spread,
      negativeCount,
      abnormalCount: abnormalPoints.length,
      abnormalSamples: abnormalPoints.slice(0, 3),
      ratio: valley.price > 0 ? peak.price / valley.price : null,
    };
  }, [data]);

  const segmentStats = useMemo(() => {
    if (!data || !data.series) return [];
    const buckets = {};
    SEGMENTS.forEach((s) => { buckets[s.key] = { sum: 0, count: 0 }; });
    data.series.forEach((p) => {
      const key = segmentKeyOf(hourOf(p.time));
      buckets[key].sum += p.price;
      buckets[key].count += 1;
    });
    return SEGMENTS.map((s) => {
      const bucket = buckets[s.key];
      return { ...s, count: bucket.count, avg: bucket.count ? bucket.sum / bucket.count : null };
    });
  }, [data]);

  const peakIndex = useMemo(() => {
    if (!data || !data.series) return 0;
    let idx = 0;
    data.series.forEach((p, i) => { if (p.price > data.series[idx].price) idx = i; });
    return idx;
  }, [data]);

  const valleyIndex = useMemo(() => {
    if (!data || !data.series) return 0;
    let idx = 0;
    data.series.forEach((p, i) => { if (p.price < data.series[idx].price) idx = i; });
    return idx;
  }, [data]);

  const abnormalIndexes = useMemo(() => {
    if (!data || !data.series) return [];
    const out = [];
    data.series.forEach((p, i) => {
      if (p.price < PRICE_MIN || p.price > PRICE_MAX) out.push(i);
    });
    return out;
  }, [data]);

  const priceSpread = useMemo(() => {
    if (!data || !compare || !data.series || !compare.series) return null;
    if (data.series.length !== compare.series.length) return null;
    const da = data.priceType === 'da' ? data : compare;
    const rt = data.priceType === 'rt' ? data : compare;
    if (!da || !rt || da.priceType !== 'da' || rt.priceType !== 'rt') return null;
    if (da.date && rt.date && da.date !== rt.date) return null;
    if (da.category && rt.category && da.category !== rt.category) return null;

    const series = da.series.map((p, i) => ({
      point: p.point,
      time: p.time,
      price: round2(p.price - rt.series[i].price),
    }));
    let sum = 0;
    let max = series[0];
    let min = series[0];
    let pos = 0;
    let neg = 0;
    let zero = 0;
    series.forEach((p) => {
      sum += p.price;
      if (p.price > max.price) max = p;
      if (p.price < min.price) min = p;
      if (p.price > 0) pos += 1;
      else if (p.price < 0) neg += 1;
      else zero += 1;
    });
    const total = series.length;
    return {
      series,
      avg: round2(sum / total),
      max,
      min,
      pos,
      neg,
      zero,
      total,
      posRatio: round2((pos / total) * 100),
      negRatio: round2((neg / total) * 100),
      zeroRatio: round2((zero / total) * 100),
    };
  }, [data, compare]);

  const selectedDetail = useMemo(() => {
    if (!data || !data.series || selectedIndex === null) return null;
    const series = data.series;
    const point = series[selectedIndex];
    if (!point) return null;
    const otherSeries = compare && Array.isArray(compare.series) && compare.series.length === series.length
      ? compare.series
      : null;
    const otherPoint = otherSeries ? otherSeries[selectedIndex] : null;
    const daPoint = data.priceType === 'da' ? point : otherPoint;
    const rtPoint = data.priceType === 'rt' ? point : otherPoint;
    const num = (value) => (
      value !== null && value !== undefined && Number.isFinite(Number(value)) ? Number(value) : null
    );
    const daPrice = daPoint ? num(daPoint.price) : null;
    const rtPrice = rtPoint ? num(rtPoint.price) : null;
    const daVolume = daPoint ? num(daPoint.volume) : null;
    const rtVolume = rtPoint ? num(rtPoint.volume) : null;
    const higher = series.filter((p) => p.price > point.price).length;
    return {
      index: selectedIndex,
      point,
      total: series.length,
      segment: SEGMENTS.find((s) => s.key === segmentKeyOf(hourOf(point.time))) || SEGMENTS[SEGMENTS.length - 1],
      daPrice,
      rtPrice,
      daVolume,
      rtVolume,
      spread: daPrice !== null && rtPrice !== null ? round2(daPrice - rtPrice) : null,
      avg: stats ? round2(stats.avg) : null,
      diffAvg: stats ? round2(point.price - stats.avg) : null,
      rank: higher + 1,
      isPeak: selectedIndex === peakIndex,
      isValley: selectedIndex === valleyIndex,
      isAbnormal: point.price < PRICE_MIN || point.price > PRICE_MAX,
    };
  }, [data, compare, selectedIndex, stats, peakIndex, valleyIndex]);

  const mismatchedDate = data && data.date && data.date !== date;

  if (loading && !data) {
    return (
      <>
        {isFocused && <StatusBar style="dark" />}
        <LoadingState />
      </>
    );
  }
  if (error && !data) {
    return (
      <>
        {isFocused && <StatusBar style="dark" />}
        <ErrorState text={error} onRetry={() => load(false)} />
      </>
    );
  }

  return (
    <>
      {isFocused && <StatusBar style="dark" />}
      <ScrollView
        style={{ flex: 1, backgroundColor: colors.bg }}
      contentContainerStyle={{ padding: 16, paddingBottom: 28 }}
      refreshControl={(
        <RefreshControl
          refreshing={refreshing}
          onRefresh={onRefresh}
          tintColor={colors.primary}
          colors={[colors.primary]}
        />
      )}
    >
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <View style={{ flex: 1 }}>
          <Text style={{ color: colors.text, fontSize: 22, fontWeight: '700' }}>Spot Price</Text>
          <Text style={{ color: colors.muted, fontSize: 12, marginTop: 4 }}>
            {data ? (data.date || date) : date} · {labelOf(PRICE_CATEGORIES, category)} · {labelOf(PRICE_TYPES, priceType)} · {points} pts · {unitLabel(data ? data.unit : null)}
          </Text>
        </View>
        <TouchableOpacity
          onPress={onRefresh}
          style={{
            paddingVertical: 7,
            paddingHorizontal: 12,
            borderRadius: radius,
            backgroundColor: colors.card,
            borderWidth: 1,
            borderColor: colors.border,
          }}
        >
          <Text style={{ color: colors.primary, fontSize: 12 }}>{loading ? 'Updating…' : 'Refresh'}</Text>
        </TouchableOpacity>
      </View>

      {mismatchedDate && (
        <Text style={{ color: colors.warning, fontSize: 11, marginTop: 8 }}>
          Showing curves for {data.date} (requested {date}).
        </Text>
      )}

      <Text style={{ color: colors.text, fontSize: 14, fontWeight: '600', marginTop: 16, marginBottom: 8 }}>
        Select date
      </Text>
      <TouchableOpacity
        onPress={() => setCalendarVisible(true)}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          backgroundColor: colors.card,
          borderRadius: radius,
          borderWidth: 1,
          borderColor: colors.border,
          paddingVertical: 12,
          paddingHorizontal: 14,
        }}
      >
        <View style={{ flex: 1, paddingRight: 10 }}>
          <Text style={{ color: colors.text, fontSize: 20, fontWeight: '700' }}>{date}</Text>
          <Text style={{ color: colors.muted, fontSize: 11, marginTop: 3 }}>
            {weekdayOf(date)}
            {availableDates.length
              ? ` · ${availableDates.length} days available (${availableDates[0]} ~ ${availableDates[availableDates.length - 1]})`
              : ' · Tap to open the calendar'}
          </Text>
        </View>
        <View style={{
          paddingVertical: 8,
          paddingHorizontal: 14,
          borderRadius: radius,
          backgroundColor: colors.primary,
        }}>
          <Text style={{ color: '#fff', fontSize: 12, fontWeight: '600' }}>Open calendar</Text>
        </View>
      </TouchableOpacity>

      <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 14, marginBottom: 8 }}>
        <Text style={{ color: colors.muted, fontSize: 12, marginRight: 8 }}>Category</Text>
        <Segmented options={PRICE_CATEGORIES} value={category} onChange={setCategory} />
      </View>
      <View style={{
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 12,
      }}>
        <Segmented options={PRICE_TYPES} value={priceType} onChange={setPriceType} />
        <Segmented options={POINT_MODES} value={points} onChange={setPoints} />
      </View>


      {error && (
        <View style={{ backgroundColor: 'rgba(214,40,40,0.12)', borderRadius: radius, padding: 10, marginBottom: 12 }}>
          <Text style={{ color: colors.bad, fontSize: 12 }}>Load failed: {error}</Text>
        </View>
      )}

      {data && stats && (
        <>
          <View style={CARD}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 }}>
              <Text style={{ color: colors.text, fontSize: 14, fontWeight: '600' }}>Price curve</Text>
              <Text style={MUTED}>{labelOf(PRICE_CATEGORIES, category)} · {data.series.length} pts · CNY/MWh</Text>
            </View>
            <Text style={{ color: colors.muted, fontSize: 10, marginBottom: 2 }}>
              Tap any point on the curve to view details for that time
            </Text>
            <PriceChart
              series={data.series}
              peakIndex={peakIndex}
              valleyIndex={valleyIndex}
              abnormalIndexes={abnormalIndexes}
              selectedIndex={selectedIndex}
              onSelectIndex={setSelectedIndex}
            />
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 }}>
              <Text style={{ color: colors.bad, fontSize: 11 }}>
                Peak {stats.peak.price.toFixed(1)} @ {stats.peak.time}
              </Text>
              <Text style={{ color: colors.good, fontSize: 11 }}>
                Valley {stats.valley.price.toFixed(1)} @ {stats.valley.time}
              </Text>
            </View>
          </View>

          {selectedDetail && (
            <PointDetailCard
              detail={selectedDetail}
              points={points}
              onClose={() => setSelectedIndex(null)}
            />
          )}

          <View style={{ flexDirection: 'row', marginBottom: 12 }}>
            <Kpi label="Curve average" value={stats.avg.toFixed(1)} unit="CNY/MWh" />
            <Kpi label="Peak-valley spread" value={stats.spread.toFixed(1)} unit="CNY/MWh" style={{ marginRight: 0 }} />
          </View>

          <View style={CARD}>
            <Text style={{ color: colors.text, fontSize: 14, fontWeight: '600', marginBottom: 6 }}>Peak & valley</Text>
            <Row
              label="Peak"
              value={`${stats.peak.price.toFixed(2)} CNY/MWh`}
              note={`@ ${stats.peak.time}`}
              color={colors.bad}
            />
            <Row
              label="Valley"
              value={`${stats.valley.price.toFixed(2)} CNY/MWh`}
              note={`@ ${stats.valley.time}`}
              color={colors.good}
            />
            <Row label="Peak/valley ratio" value={stats.ratio === null ? '—' : stats.ratio.toFixed(2)} />
            <Row
              label="Negative price points"
              value={`${stats.negativeCount} pts`}
              color={stats.negativeCount > 0 ? colors.bad : colors.text}
            />
            {stats.negativeCount > 0 && (
              <Text style={{ color: colors.bad, fontSize: 10, marginTop: 4 }}>
                Negative prices present; the zero axis is dashed in the chart.
              </Text>
            )}
            <Row
              label="Out-of-range points"
              value={`${stats.abnormalCount} pts`}
              color={stats.abnormalCount > 0 ? colors.accent : colors.text}
            />
            {stats.abnormalCount > 0 && (
              <Text style={{ color: colors.bad, fontSize: 10, marginTop: 4 }}>
                {'Out-of-range points (<0 or >1500): '}
                {stats.abnormalSamples.map((p) => `${p.time} ${p.price.toFixed(1)}`).join(', ')}
                {stats.abnormalCount > stats.abnormalSamples.length ? `, ${stats.abnormalCount} pts total` : ''}
              </Text>
            )}
          </View>

          {priceSpread && (
            <View style={CARD}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 }}>
                <Text style={{ color: colors.text, fontSize: 14, fontWeight: '600' }}>
                  Day-ahead − Real-time spread · {labelOf(PRICE_CATEGORIES, category)}
                </Text>
                <Text style={MUTED}>{priceSpread.total} pts · CNY/MWh</Text>
              </View>
              <PriceChart
                series={priceSpread.series}
                height={150}
                color={colors.accent}
                showMarkers={false}
              />
              <View style={{ flexDirection: 'row', marginTop: 8, marginBottom: 4 }}>
                <Kpi label="Average spread" value={priceSpread.avg.toFixed(1)} unit="CNY/MWh" />
                <Kpi
                  label="Positive spread share"
                  value={`${priceSpread.posRatio.toFixed(0)}%`}
                  style={{ marginRight: 0 }}
                />
              </View>
              <Row
                label="Max spread"
                value={`${priceSpread.max.price.toFixed(2)} CNY/MWh`}
                note={`@ ${priceSpread.max.time}`}
                color={colors.bad}
              />
              <Row
                label="Min spread"
                value={`${priceSpread.min.price.toFixed(2)} CNY/MWh`}
                note={`@ ${priceSpread.min.time}`}
                color={colors.good}
              />
              <Row
                label="Positive / Negative / Zero"
                value={`${priceSpread.pos} / ${priceSpread.neg} / ${priceSpread.zero} pts`}
              />
              <Text style={{ color: colors.muted, fontSize: 10, marginTop: 2 }}>
                Spread = day-ahead price − real-time price; a positive value means day-ahead is higher.
              </Text>
            </View>
          )}

          <View style={CARD}>
            <Text style={{ color: colors.text, fontSize: 14, fontWeight: '600', marginBottom: 8 }}>Average by time segment</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' }}>
              {segmentStats.map((segment) => <SegmentCard key={segment.key} segment={segment} />)}
            </View>
            <Text style={{ color: colors.muted, fontSize: 10, marginTop: 2 }}>
              Morning 06–11 · Midday 11–15 · Evening 17–22 · rest is night/off-peak
            </Text>
          </View>

          <Text style={{ color: colors.muted, fontSize: 10, lineHeight: 16 }}>
            Basics: unit CNY/MWh; average is the arithmetic mean of the curve; 96 pts at 15-min resolution, 24 pts by averaging 4 consecutive points.
            {'\n'}Interaction: tap any point on the curve to view details for that time; dates support calendar selection and search, with notices for dates without data.
            {'\n'}Data source: GET /api/price/series ({labelOf(PRICE_CATEGORIES, category)}; day-ahead + real-time; spread computed locally).
          </Text>
        </>
      )}
      </ScrollView>

      <CalendarModal
        visible={calendarVisible}
        value={date}
        markerDates={availableDates}
        onClose={() => setCalendarVisible(false)}
        onSelect={(next) => {
          setDate(next);
          setCalendarVisible(false);
        }}
      />
    </>
  );
}

