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
  Polygon,
  Polyline,
  Rect,
  Text as SvgText,
} from 'react-native-svg';

import { fetchSupplyOverview, supplyAvailableDates, today } from '../api/endpoints';
import CalendarModal from '../components/CalendarModal';
import { lightPageConfig } from '../theme';

const { colors, radius } = lightPageConfig;

const SERIES = [
  {
    key: 'load',
    label: 'Load + Tie-line',
    color: colors.primary,
    desc: 'Total social load plus the tie-line schedule, the starting point of the supply-demand balance.',
  },
  {
    key: 'wind',
    label: 'Wind',
    color: colors.good,
    desc: 'Total wind output, usually higher at night and in the early morning.',
  },
  {
    key: 'solar',
    label: 'Solar',
    color: '#C58A12',
    desc: 'Total solar output, peaking around noon and dropping to zero at night.',
  },
  {
    key: 'hydro',
    label: 'Hydro (incl. pumped storage)',
    color: '#2E7BC4',
    desc: 'Total hydro and pumped-storage output; pumping conditions are negative by design.',
  },
  {
    key: 'nonMarketFire',
    label: 'Non-market thermal',
    color: colors.bad,
    desc: 'Non-market thermal output, treated as rigid supply in the balance.',
  },
  {
    key: 'bidSpace',
    label: 'Bidding space',
    color: '#7C5BCB',
    desc: 'Space left after subtracting wind, solar, hydro and non-market thermal from load; drives price elasticity.',
  },
];
const SERIES_MAP = SERIES.reduce((map, item) => {
  map[item.key] = item;
  return map;
}, {});
const POINT_MODES = [
  { key: 96, label: '96 pts' },
  { key: 24, label: '24 pts' },
];
const CARD = { backgroundColor: colors.card, borderRadius: radius, padding: 14, marginBottom: 12 };
const MUTED = { color: colors.muted, fontSize: 11 };

const pad2 = (n) => String(n).padStart(2, '0');

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function weekdayOf(date) {
  const d = new Date(`${date}T00:00:00Z`);
  return WEEKDAYS[d.getUTCDay()];
}

function timeOf(index, points) {
  const total = 24 * 60;
  const minutes = Math.round(((index + 1) * total) / points);
  if (minutes >= total) return '24:00';
  return `${pad2(Math.floor(minutes / 60))}:${pad2(minutes % 60)}`;
}

function fmt(value, digits = 1) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '—';
  const [int, dec] = n.toFixed(digits).split('.');
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return dec ? `${grouped}.${dec}` : grouped;
}

function indexOfMax(values) {
  if (!values || !values.length) return 0;
  let idx = 0;
  values.forEach((v, i) => { if (v > values[idx]) idx = i; });
  return idx;
}

function indexOfMin(values) {
  if (!values || !values.length) return 0;
  let idx = 0;
  values.forEach((v, i) => { if (v < values[idx]) idx = i; });
  return idx;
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
              paddingHorizontal: 14,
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

function StatCard({ label, value, unit, note, color }) {
  return (
    <View style={{
      width: '48.5%',
      backgroundColor: colors.card,
      borderRadius: radius,
      padding: 12,
      marginBottom: 8,
    }}>
      <Text style={{ color: colors.muted, fontSize: 11, marginBottom: 4 }}>{label}</Text>
      <Text style={{ color: color || colors.text, fontSize: 20, fontWeight: '700' }}>
        {value}
        {unit ? <Text style={{ color: colors.muted, fontSize: 10, fontWeight: '400' }}> {unit}</Text> : null}
      </Text>
      {note ? <Text style={{ color: colors.muted, fontSize: 10, marginTop: 3 }}>{note}</Text> : null}
    </View>
  );
}

function InfoRow({ label, value, note, color, strong }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 5 }}>
      <Text style={{ color: strong ? colors.text : colors.muted, fontSize: 12, fontWeight: strong ? '600' : '400' }}>
        {label}
      </Text>
      <View style={{ flexDirection: 'row', alignItems: 'baseline' }}>
        <Text style={{ color: color || colors.text, fontSize: 13, fontWeight: strong ? '700' : '600' }}>{value}</Text>
        {note ? <Text style={{ color: colors.muted, fontSize: 10, marginLeft: 6 }}>{note}</Text> : null}
      </View>
    </View>
  );
}

function ChartMarker({ x, y, text, color, chartWidth, chartHeight, placement }) {
  const boxW = Math.min(Math.max(chartWidth - 4, 60), 132, Math.max(72, text.length * 7 + 10));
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

function SelectionTooltip({ x, y, time, value, color, chartWidth, chartHeight, padding }) {
  const boxW = 96;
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
        {`${fmt(value)} MW`}
      </SvgText>
    </G>
  );
}

function SupplyChart({
  values,
  color = colors.primary,
  points = 96,
  height = 220,
  selectedIndex,
  onSelectIndex,
}) {
  const [width, setWidth] = useState(0);
  const touchStartRef = useRef(null);
  const count = values ? values.length : 0;
  if (!count) return null;

  const padding = { top: 38, right: 14, bottom: 24, left: 14 };
  const plotW = Math.max(width - padding.left - padding.right, 1);
  const plotH = Math.max(height - padding.top - padding.bottom, 1);
  const max = Math.max(...values);
  const min = Math.min(...values);
  const span = max - min || Math.max(Math.abs(max) * 0.1, 1);
  const yMax = max + span * 0.12;
  const yMin = min < 0 ? min - span * 0.12 : Math.max(0, min - span * 0.12);
  const range = yMax - yMin || 1;
  const xOf = (i) => padding.left + (count <= 1 ? 0 : (i / (count - 1)) * plotW);
  const yOf = (v) => padding.top + (1 - (v - yMin) / range) * plotH;
  const pointStr = values.map((v, i) => `${xOf(i)},${yOf(v)}`).join(' ');
  const baseValue = yMin <= 0 && yMax >= 0 ? 0 : yMin;
  const areaStr = `${xOf(0)},${yOf(baseValue)} ${pointStr} ${xOf(count - 1)},${yOf(baseValue)}`;
  const zeroY = yMin < 0 && yMax > 0 ? yOf(0) : null;
  const peakIndex = indexOfMax(values);
  const valleyIndex = indexOfMin(values);
  const flat = Math.abs(values[peakIndex] - values[valleyIndex]) < 0.01;
  const safeSelected = Number.isInteger(selectedIndex) && selectedIndex >= 0 && selectedIndex < count
    ? selectedIndex
    : null;
  const labelIndexes = Array.from(new Set([
    0,
    Math.round((count - 1) * 0.25),
    Math.round((count - 1) * 0.5),
    Math.round((count - 1) * 0.75),
    count - 1,
  ]));
  const indexAt = (x) => Math.round(((x - padding.left) / plotW) * (count - 1));
  const handleTouchStart = (event) => {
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
    const clamped = Math.max(0, Math.min(count - 1, indexAt(start.x)));
    if (onSelectIndex) onSelectIndex(clamped);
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
          <Polygon points={areaStr} fill={color} opacity={0.1} />
          <Polyline points={pointStr} fill="none" stroke={color} strokeWidth={2.2} />

          {!flat && (
            <ChartMarker
              x={xOf(peakIndex)}
              y={yOf(values[peakIndex])}
              text={`Peak ${fmt(values[peakIndex])}`}
              color={colors.bad}
              chartWidth={width}
              chartHeight={height}
              placement="top"
            />
          )}
          {!flat && (
            <ChartMarker
              x={xOf(valleyIndex)}
              y={yOf(values[valleyIndex])}
              text={`Valley ${fmt(values[valleyIndex])}`}
              color={colors.good}
              chartWidth={width}
              chartHeight={height}
              placement="bottom"
            />
          )}
          {safeSelected !== null && (
            <SelectionTooltip
              x={xOf(safeSelected)}
              y={yOf(values[safeSelected])}
              time={timeOf(safeSelected, points)}
              value={values[safeSelected]}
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
              textAnchor={index === 0 ? 'start' : index === count - 1 ? 'end' : 'middle'}
            >
              {timeOf(index, points)}
            </SvgText>
          ))}
          <SvgText x={width - padding.right} y={yOf(max) - 4} fill={colors.muted} fontSize={10} textAnchor="end">
            {fmt(max, 0)}
          </SvgText>
          <SvgText x={width - padding.right} y={yOf(min) + 12} fill={colors.muted} fontSize={10} textAnchor="end">
            {fmt(min, 0)}
          </SvgText>
        </Svg>
      )}
    </View>
  );
}



function BalanceCard({ series, index, points }) {
  const at = (key) => (series[key] && Number.isFinite(series[key][index]) ? series[key][index] : 0);
  const load = at('load');
  const wind = at('wind');
  const solar = at('solar');
  const hydro = at('hydro');
  const fire = at('nonMarketFire');
  const actual = at('bidSpace');
  const expected = load - wind - solar - hydro - fire;
  const error = actual - expected;
  const errorColor = Math.abs(error) < 1 ? colors.good : colors.bad;
  const shareNote = (value) => {
    if (!load) return '';
    return `${(100 * value / load).toFixed(1)}% of load`;
  };

  return (
    <View style={CARD}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text style={{ color: colors.text, fontSize: 14, fontWeight: '600' }}>
          Balance sheet · {timeOf(index, points)}
        </Text>
        <Text style={MUTED}>Point {index + 1} / {points}</Text>
      </View>
      <Text style={{ color: colors.muted, fontSize: 10, marginTop: 3, marginBottom: 6 }}>
        Bidding space = Load + Tie-line − Wind − Solar − Hydro − Non-market thermal
      </Text>
      <InfoRow label="Load + Tie-line" value={`${fmt(load)} MW`} color={colors.primary} strong />
      <InfoRow label="− Wind" value={`${fmt(wind)} MW`} note={shareNote(wind)} color={colors.good} />
      <InfoRow label="− Solar" value={`${fmt(solar)} MW`} note={shareNote(solar)} color={SERIES_MAP.solar.color} />
      <InfoRow label="− Hydro (incl. pumped storage)" value={`${fmt(hydro)} MW`} note={hydro < 0 ? 'Negative when pumping' : shareNote(hydro)} color={SERIES_MAP.hydro.color} />
      <InfoRow label="− Non-market thermal" value={`${fmt(fire)} MW`} note={shareNote(fire)} color={colors.bad} />
      <View style={{ height: 1, backgroundColor: colors.border, marginVertical: 4 }} />
      <InfoRow label="= Bidding space (actual)" value={`${fmt(actual)} MW`} color={SERIES_MAP.bidSpace.color} strong />
      <InfoRow label="Back-calculated" value={`${fmt(expected)} MW`} />
      <InfoRow
        label="Closure error"
        value={`${fmt(Math.abs(error), 2)} MW`}
        note={Math.abs(error) < 1 ? 'Passed' : 'Exceeds 1 MW'}
        color={errorColor}
      />
    </View>
  );
}

function MonthlyCard({ monthly, date, stats }) {
  if (!monthly || monthly.peakLoadMW === undefined || monthly.peakLoadMW === null) return null;
  const month = date.slice(0, 7);
  const diff = Number(monthly.renewShare) - Number(stats.renewShare);
  return (
    <View style={CARD}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
        <Text style={{ color: colors.text, fontSize: 14, fontWeight: '600' }}>Monthly stats</Text>
        <Text style={MUTED}>{month} · Full-month basis</Text>
      </View>
      <InfoRow label="Monthly peak load" value={`${fmt(monthly.peakLoadMW)} MW`} note={`Day ${fmt(stats.loadPeak)}`} />
      <InfoRow label="Monthly valley load" value={`${fmt(monthly.valleyLoadMW)} MW`} note={`Day ${fmt(stats.loadValley)}`} />
      <InfoRow
        label="Renewable energy share"
        value={`${fmt(monthly.renewShare, 2)} %`}
        note={`Day ${fmt(stats.renewShare)}%`}
        color={colors.good}
      />
      <InfoRow label="Average bidding space" value={`${fmt(monthly.avgSpaceMW)} MW`} />
      <Text style={{ color: colors.muted, fontSize: 10, marginTop: 3 }}>
        Monthly values use the full-month energy basis; the daily renewable share differs from the monthly figure by {fmt(Math.abs(diff), 1)} percentage points.
      </Text>
    </View>
  );
}

function AuditCard({ audit }) {
  if (!audit) return null;
  const ok = audit.maxError < 1
    && audit.windMin >= 0
    && audit.solarMin >= 0
    && audit.loadMin >= 15000
    && audit.loadMax <= 60000;
  return (
    <View style={CARD}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
        <Text style={{ color: colors.text, fontSize: 14, fontWeight: '600' }}>Data validation</Text>
        <Text style={{ color: ok ? colors.good : colors.bad, fontSize: 12, fontWeight: '700' }}>
          {ok ? 'Passed' : 'Out of bounds'}
        </Text>
      </View>
      <InfoRow
        label="Bidding space closure error"
        value={`${fmt(audit.maxError, 2)} MW`}
        note={`Max @ ${timeOf(audit.maxErrorIndex, audit.points)}`}
        color={audit.maxError < 1 ? colors.good : colors.bad}
      />
      <InfoRow label="Min wind output" value={`${fmt(audit.windMin)} MW`} color={audit.windMin >= 0 ? colors.good : colors.bad} />
      <InfoRow label="Min solar output" value={`${fmt(audit.solarMin)} MW`} color={audit.solarMin >= 0 ? colors.good : colors.bad} />
      <InfoRow
        label="Load range"
        value={`${fmt(audit.loadMin, 0)} – ${fmt(audit.loadMax, 0)} MW`}
        note="Required 15–60 GW"
        color={audit.loadMin >= 15000 && audit.loadMax <= 60000 ? colors.good : colors.bad}
      />
    </View>
  );
}

function LoadingState() {
  return (
    <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.bg, padding: 24 }}>
      <ActivityIndicator color={colors.primary} />
      <Text style={{ color: colors.muted, marginTop: 10 }}>Loading supply & demand curves…</Text>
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


export default function SupplyScreen() {
  const isFocused = useIsFocused();
  const [date, setDate] = useState(() => {
    const dates = supplyAvailableDates();
    const now = today();
    if (!dates.length) return now;
    const earlier = dates.filter((d) => d <= now);
    return earlier.length ? earlier[earlier.length - 1] : dates[0];
  });
  const [points, setPoints] = useState(96);
  const [active, setActive] = useState(SERIES[0].key);
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [calendarVisible, setCalendarVisible] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(null);
  const requestId = useRef(0);
  const availableDates = useMemo(() => supplyAvailableDates(), []);

  const load = useCallback(async (isRefresh = false) => {
    const current = ++requestId.current;
    if (!isRefresh) {
      setLoading(true);
      setError(null);
    }
    try {
      const res = await fetchSupplyOverview(date, points);
      if (current !== requestId.current) return;
      const complete = res && res.series
        && SERIES.every((item) => Array.isArray(res.series[item.key]) && res.series[item.key].length);
      if (!complete) throw new Error('The API did not return all six supply & demand curves');
      setData(res);
      setError(null);
    } catch (e) {
      if (current !== requestId.current) return;
      setError(e.message || 'Failed to load supply & demand data');
      if (!isRefresh) setData(null);
    } finally {
      if (current === requestId.current) setLoading(false);
    }
  }, [date, points]);

  useEffect(() => {
    load(false);
    return () => { requestId.current += 1; };
  }, [load]);

  useEffect(() => {
    setSelectedIndex(null);
  }, [data, date, points]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await load(true);
    setRefreshing(false);
  }, [load]);

  const safeSeries = data && data.series ? data.series : null;
  const current = SERIES_MAP[active] || SERIES[0];
  const values = safeSeries && Array.isArray(safeSeries[active]) ? safeSeries[active] : [];
  const loadSeries = safeSeries ? safeSeries.load : [];
  const loadPeakIndex = indexOfMax(loadSeries);
  const loadValleyIndex = indexOfMin(loadSeries);
  const renewableCurve = useMemo(() => {
    if (!safeSeries) return [];
    return safeSeries.load.map((_, i) => (safeSeries.wind[i] || 0) + (safeSeries.solar[i] || 0));
  }, [safeSeries]);
  const renewPeakIndex = indexOfMax(renewableCurve);
  const spaceIndex = indexOfMin(safeSeries ? safeSeries.bidSpace : []);
  const selected = selectedIndex !== null && selectedIndex >= 0 && selectedIndex < values.length
    ? selectedIndex
    : loadPeakIndex;

  const audit = useMemo(() => {
    if (!safeSeries) return null;
    const { load, wind, solar, hydro, nonMarketFire, bidSpace } = safeSeries;
    let maxError = 0;
    let maxErrorIndex = 0;
    for (let i = 0; i < load.length; i += 1) {
      const expected = load[i] - wind[i] - solar[i] - hydro[i] - nonMarketFire[i];
      const err = Math.abs(bidSpace[i] - expected);
      if (err > maxError) {
        maxError = err;
        maxErrorIndex = i;
      }
    }
    return {
      maxError,
      maxErrorIndex,
      windMin: Math.min(...wind),
      solarMin: Math.min(...solar),
      loadMin: Math.min(...load),
      loadMax: Math.max(...load),
      points: Number(data.points) || load.length,
    };
  }, [safeSeries, data]);

  const mismatchedDate = data && data.date && data.date !== date;
  const pointsCount = Number(data && data.points) || points;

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


  const activeMax = values.length ? Math.max(...values) : 0;
  const activeMin = values.length ? Math.min(...values) : 0;
  const activePeakIndex = indexOfMax(values);
  const activeValleyIndex = indexOfMin(values);
  const avgLoad = loadSeries.length
    ? loadSeries.reduce((sum, v) => sum + v, 0) / loadSeries.length
    : 0;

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
            <Text style={{ color: colors.text, fontSize: 22, fontWeight: '700' }}>Supply & Demand Balance</Text>
            <Text style={{ color: colors.muted, fontSize: 12, marginTop: 4 }}>
              {data.date} · {pointsCount} pts · Unit {data.unit || 'MW'} · Day-ahead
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

        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 14, marginBottom: 12 }}>
          <Segmented options={POINT_MODES} value={points} onChange={setPoints} />
          <Text style={{ color: colors.muted, fontSize: 11 }}>{points === 24 ? '4-point average downsampling' : '15-min resolution'}</Text>
        </View>

        {error && (
          <View style={{ backgroundColor: 'rgba(214,40,40,0.12)', borderRadius: radius, padding: 10, marginBottom: 12 }}>
            <Text style={{ color: colors.bad, fontSize: 12 }}>Load failed: {error}</Text>
          </View>
        )}


        <View style={CARD}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={{ color: current.color, fontSize: 15, fontWeight: '700' }}>{current.label}</Text>
            <Text style={MUTED}>{values.length} pts · MW</Text>
          </View>
          <Text style={{ color: colors.muted, fontSize: 10, marginTop: 3 }}>{current.desc}</Text>

          <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 8, marginBottom: 2 }}>
            {SERIES.map((item) => {
              const isActive = item.key === active;
              return (
                <TouchableOpacity
                  key={item.key}
                  onPress={() => setActive(item.key)}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    paddingVertical: 5,
                    paddingHorizontal: 9,
                    borderRadius: radius,
                    marginRight: 6,
                    marginBottom: 6,
                    borderWidth: 1,
                    borderColor: isActive ? item.color : colors.border,
                    backgroundColor: isActive ? item.color : colors.bg,
                  }}
                >
                  <View style={{
                    width: 6,
                    height: 6,
                    borderRadius: 3,
                    marginRight: 5,
                    backgroundColor: isActive ? '#fff' : item.color,
                  }} />
                  <Text style={{ color: isActive ? '#fff' : colors.text, fontSize: 11 }}>{item.label}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <Text style={{ color: colors.muted, fontSize: 10, marginTop: 2, marginBottom: 2 }}>
            Tap any point on the curve to view the balance at that time
          </Text>
          <SupplyChart
            values={values}
            color={current.color}
            points={pointsCount}
            selectedIndex={selectedIndex}
            onSelectIndex={setSelectedIndex}
          />
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 }}>
            <Text style={{ color: colors.bad, fontSize: 11 }}>
              Peak {fmt(activeMax)} @ {timeOf(activePeakIndex, pointsCount)}
            </Text>
            <Text style={{ color: colors.good, fontSize: 11 }}>
              Valley {fmt(activeMin)} @ {timeOf(activeValleyIndex, pointsCount)}
            </Text>
          </View>
        </View>

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' }}>
          <StatCard
            label="Peak load"
            value={fmt(data.stats.loadPeak)}
            unit="MW"
            note={`@ ${timeOf(loadPeakIndex, pointsCount)}`}
            color={colors.bad}
          />
          <StatCard
            label="Valley load"
            value={fmt(data.stats.loadValley)}
            unit="MW"
            note={`@ ${timeOf(loadValleyIndex, pointsCount)}`}
            color={colors.good}
          />
          <StatCard
            label="Load factor"
            value={fmt(data.stats.loadRate, 2)}
            unit=""
            note={`Avg load ${fmt(avgLoad)} MW`}
            color={colors.primary}
          />
          <StatCard
            label="Renewable share"
            value={fmt(data.stats.renewShare)}
            unit="%"
            note={`Wind+solar peak @ ${timeOf(renewPeakIndex, pointsCount)}`}
            color={colors.good}
          />
        </View>

        <MonthlyCard monthly={data.monthly} date={data.date} stats={data.stats} />
        <BalanceCard series={data.series} index={selected} points={pointsCount} />
        <AuditCard audit={audit} />

        {safeSeries && (
          <View style={CARD}>
            <Text style={{ color: colors.text, fontSize: 14, fontWeight: '600', marginBottom: 6 }}>Bidding space overview</Text>
            <InfoRow
              label="Min bidding space"
              value={`${fmt(safeSeries.bidSpace[spaceIndex])} MW`}
              note={`@ ${timeOf(spaceIndex, pointsCount)}`}
              color={colors.accent}
            />
            <InfoRow
              label="Combined wind & solar peak"
              value={`${fmt(renewableCurve[renewPeakIndex])} MW`}
              note={`@ ${timeOf(renewPeakIndex, pointsCount)}`}
              color={colors.good}
            />
            <InfoRow
              label="Daily average load"
              value={`${fmt(avgLoad)} MW`}
              note={`Peak-valley spread ${fmt(data.stats.loadPeak - data.stats.loadValley)} MW`}
            />
            <Text style={{ color: colors.muted, fontSize: 10, marginTop: 4 }}>
              The smaller the bidding space, the tighter the thermal flexibility and the stronger the upward price pressure.
            </Text>
          </View>
        )}

        <Text style={{ color: colors.muted, fontSize: 10, lineHeight: 16 }}>
          Basics: unit MW; renewable share = (wind + solar) energy / load energy; 96 pts at 15-min resolution, 24 pts by averaging 4 consecutive points.
          {'\n'}Interaction: tap any point on the curve to view the balance at that time; dates support calendar selection and search, with notices for dates without data.
          {'\n'}Data source: GET /api/supply/overview (mock generated from the supply-balance and monthly-statistics datasets).
        </Text>
      </ScrollView>

      <CalendarModal
        visible={calendarVisible}
        value={date}
        markerDates={availableDates}
        subject="supply & demand"
        onClose={() => setCalendarVisible(false)}
        onSelect={(next) => {
          setDate(next);
          setCalendarVisible(false);
        }}
      />
    </>
  );
}

