// Hand-drawn line chart on top of react-native-svg; no third-party chart library.
//
// 1. The y axis is not forced through zero (that flattened prices into a straight line);
//    pass zeroBased for series that really start at 0, such as installed capacity.
// 2. Horizontal grid lines, y ticks and x labels.
// 3. Confidence band support: upper and lower are drawn in one coordinate system.
// 4. Press and hold to read a point (vertical line, dot, value in the header).
// 5. Multiple series, so Supply can show load and wind together.

import React, { useMemo, useState } from 'react';
import { Platform, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Svg, { Circle, Defs, G, Line, LinearGradient, Path, Stop, Text as SvgText } from 'react-native-svg';
import GlassSurface from './GlassSurface';
import { appConfig } from '../theme';
import { clamp, num } from '../utils/format';

const { colors, fontSize } = appConfig;
const PAD = { left: 46, right: 10, top: 14, bottom: 22 };
const TICK_COUNT = 4;

function compact(value) {
  const abs = Math.abs(value);
  if (abs >= 10000) return `${(value / 1000).toFixed(0)}k`;
  if (abs >= 1000) return `${(value / 1000).toFixed(1)}k`;
  if (abs >= 10) return value.toFixed(0);
  return value.toFixed(1);
}

export default function LineChart({
  series = [],
  labels = [],
  band = null,
  height = 180,
  zeroBased = false,
  yUnit = '',
  digits = 0,
  showScrub = true,
  emptyText = 'No data',
}) {
  const win = useWindowDimensions();
  const [measured, setMeasured] = useState(0);
  // Fall back to the window width when onLayout has not fired yet (web first paint).
  const width = measured || Math.max(240, win.width - 72);
  const [scrub, setScrub] = useState(null);
  const [tipY, setTipY] = useState(12);

  const count = series.reduce((max, s) => Math.max(max, (s.data || []).length), 0);

  const scale = useMemo(() => {
    const values = [];
    series.forEach((s) => (s.data || []).forEach((v) => Number.isFinite(v) && values.push(v)));
    if (band) {
      (band.upper || []).forEach((v) => Number.isFinite(v) && values.push(v));
      (band.lower || []).forEach((v) => Number.isFinite(v) && values.push(v));
    }
    if (!values.length) return null;
    const rawMin = Math.min(...values);
    const rawMax = Math.max(...values);
    if (rawMax === rawMin) {
      const pad = Math.abs(rawMax) * 0.1 || 1;
      return { min: zeroBased ? Math.min(0, rawMin) : rawMin - pad, max: rawMax + pad };
    }
    const pad = (rawMax - rawMin) * 0.12;
    // A zero-based chart keeps its lower bound at 0 instead of padding below it.
    const min = zeroBased ? Math.min(0, rawMin) : rawMin - pad;
    return { min, max: rawMax + pad };
  }, [series, band, zeroBased]);

  const innerW = Math.max(0, width - PAD.left - PAD.right);
  const innerH = Math.max(0, height - PAD.top - PAD.bottom);

  const xAt = (i) => (count <= 1 ? PAD.left + innerW / 2 : PAD.left + (i / (count - 1)) * innerW);
  const yAt = (v) => {
    if (!scale) return PAD.top + innerH;
    const ratio = (v - scale.min) / (scale.max - scale.min || 1);
    return PAD.top + innerH - ratio * innerH;
  };

  const buildPath = (data) => {
    let drawing = false;
    return (data || []).map((value, index) => {
      if (!Number.isFinite(value)) {
        drawing = false;
        return '';
      }
      const start = drawing ? 'L' : 'M';
      drawing = true;
      return start + xAt(index).toFixed(2) + ',' + yAt(value).toFixed(2);
    }).join(' ');
  };

  const bandPath = useMemo(() => {
    if (!band || !band.upper || !band.lower) return '';
    const up = band.upper;
    const low = band.lower;
    const forward = up.map((v, i) => `${i === 0 ? 'M' : 'L'}${xAt(i).toFixed(2)},${yAt(v).toFixed(2)}`).join(' ');
    const backward = low
      .map((v, i) => ({ v, i }))
      .reverse()
      .map(({ v, i }) => `L${xAt(i).toFixed(2)},${yAt(v).toFixed(2)}`)
      .join(' ');
    return `${forward} ${backward} Z`;
  }, [band, count, width, scale]);

  const ticks = useMemo(() => {
    if (!scale) return [];
    const step = (scale.max - scale.min) / TICK_COUNT;
    return Array.from({ length: TICK_COUNT + 1 }, (_, i) => scale.min + step * i);
  }, [scale]);

  const xTickIndexes = useMemo(() => {
    if (count <= 1) return [0];
    const wanted = count > 40 ? [0, Math.round(count * 0.25), Math.round(count * 0.5), Math.round(count * 0.75), count - 1] : [0, Math.round((count - 1) / 2), count - 1];
    return Array.from(new Set(wanted)).filter((i) => i >= 0 && i < count);
  }, [count]);

  const single = series.length === 1 ? series[0] : null;
  const gradId = `area-${(single && single.color ? single.color : '#4C8DFF').replace('#', '')}`;

  const areaPath = useMemo(() => {
    if (!single || !single.data || single.data.length < 2 || !single.data.every(Number.isFinite)) return '';
    const base = yAt(scale ? scale.min : 0);
    const line = single.data.map((v, i) => `${i === 0 ? 'M' : 'L'}${xAt(i).toFixed(2)},${yAt(v).toFixed(2)}`).join(' ');
    return `${line} L${xAt(single.data.length - 1).toFixed(2)},${base.toFixed(2)} L${xAt(0).toFixed(2)},${base.toFixed(2)} Z`;
  }, [single, count, width, height, scale]);

  const onTouch = (event) => {
    if (!showScrub || !innerW || count < 2) return;
    const x = Platform.OS === 'web' && event.currentTarget?.getBoundingClientRect
      ? event.clientX - event.currentTarget.getBoundingClientRect().left
      : event.nativeEvent.locationX;
    const y = Platform.OS === 'web' && event.currentTarget?.getBoundingClientRect
      ? event.clientY - event.currentTarget.getBoundingClientRect().top
      : event.nativeEvent.locationY;
    if (!Number.isFinite(x)) return;
    if (Number.isFinite(y)) setTipY(Math.round(y / 4) * 4);
    const ratio = clamp((x - PAD.left) / innerW, 0, 1);
    setScrub(Math.round(ratio * (count - 1)));
  };

  const readout = scrub !== null && scrub >= 0 && scrub < count ? scrub : null;

  if (!scale) {
    return (
      <View style={[styles.emptyBox, { height }]}>
        <Text style={styles.emptyText}>{emptyText}</Text>
      </View>
    );
  }

  return (
    <View onLayout={(e) => setMeasured(e.nativeEvent.layout.width)}>
      {/* top row: legend by default, read-out while pressing */}
      <View style={styles.readoutRow}>
        {readout !== null ? (
          <>
            <Text style={styles.readoutTime}>{labels[readout] || `#${readout + 1}`}</Text>
            {series.map((s) => (
              <Text key={s.key || s.label} style={[styles.readoutValue, { color: s.color || colors.primary }]}>
                {s.label ? `${s.label} ` : ''}
                {num(s.data[readout], digits)}
              </Text>
            ))}
          </>
        ) : (
          series.map((s) => (
            <View key={s.key || s.label} style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: s.color || colors.primary }]} />
              <Text style={styles.legendText}>{s.label}</Text>
            </View>
          ))
        )}
      </View>

      <View
        style={{ height }}
        {...(Platform.OS === 'web' ? { onMouseMove: onTouch, onMouseDown: onTouch, onMouseLeave: () => setScrub(null) } : {})}
        onStartShouldSetResponder={() => showScrub}
        onMoveShouldSetResponder={() => showScrub}
        onResponderGrant={onTouch}
        onResponderMove={onTouch}
        onResponderRelease={() => setScrub(null)}
        onResponderTerminate={() => setScrub(null)}
      >
        <Svg pointerEvents="none" width={width} height={height}>
            <Defs>
              <LinearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={single ? single.color : colors.primary} stopOpacity="0.28" />
                <Stop offset="1" stopColor={single ? single.color : colors.primary} stopOpacity="0.02" />
              </LinearGradient>
            </Defs>

            {/* grid and y ticks */}
            {ticks.map((t) => {
              const y = yAt(t);
              return (
                <G key={`tick-${t}`}>
                  <Line x1={PAD.left} y1={y} x2={width - PAD.right} y2={y} stroke={colors.border} strokeWidth={1} strokeDasharray="3 5" />
                  <SvgText x={PAD.left - 6} y={y + 3} fill={colors.muted} fontSize={9} textAnchor="end">
                    {compact(t)}
                  </SvgText>
                </G>
              );
            })}

            {/* x labels */}
            {xTickIndexes.map((i) => (
              <SvgText
                key={`x-${i}`}
                x={xAt(i)}
                y={height - 6}
                fill={colors.muted}
                fontSize={9}
                textAnchor={i === 0 ? 'start' : i === count - 1 ? 'end' : 'middle'}
              >
                {labels[i] || `${i + 1}`}
              </SvgText>
            ))}

            {/* confidence band */}
            {bandPath ? <Path d={bandPath} fill="rgba(76, 141, 255, 0.14)" stroke="none" /> : null}

            {/* area and line */}
            {single && areaPath ? <Path d={areaPath} fill={`url(#${gradId})`} stroke="none" /> : null}
            {series.map((s) => (
              <Path
                key={s.key || s.label}
                d={buildPath(s.data)}
                fill="none"
                stroke={s.color || colors.primary}
                strokeWidth={2}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            ))}

            {/* read-out line and dots */}
            {readout !== null ? (
              <G>
                <Line
                  x1={xAt(readout)}
                  y1={PAD.top}
                  x2={xAt(readout)}
                  y2={PAD.top + innerH}
                  stroke={colors.textDim}
                  strokeWidth={1}
                  strokeDasharray="4 3"
                />
                {series.filter((s) => Number.isFinite(s.data?.[readout])).map((s) => (
                  <Circle
                    key={`dot-${s.key || s.label}`}
                    cx={xAt(readout)}
                    cy={yAt(s.data[readout])}
                    r={3.5}
                    fill={colors.bg}
                    stroke={s.color || colors.primary}
                    strokeWidth={2}
                  />
                ))}
              </G>
            ) : null}
          </Svg>
        {readout !== null && (
          <View pointerEvents="none" accessibilityLabel="Chart values" style={[styles.tooltip,
            { left: clamp(xAt(readout) > width * 0.55 ? xAt(readout) - 178 : xAt(readout) + 10, 0, Math.max(0, width - 168)),
              top: clamp(tipY - 24, 4, Math.max(4, height - 43 - 17 * series.length)) }]}>
            <GlassSurface radius={12} strong />
            <Text style={styles.tipTitle}>{labels[readout] || 'Point ' + (readout + 1)}</Text>
            {series.filter(item => Number.isFinite(item.data?.[readout])).map(item => (
              <Text key={item.key || item.label} style={styles.tipValue}>
                {item.label ? item.label + ': ' : ''}{num(item.data[readout], digits)} {yUnit}
              </Text>
            ))}
          </View>
        )}
      </View>

      <View style={styles.axisFoot}>
        <Text style={styles.axisFootText}>{yUnit}</Text>
        <Text style={styles.axisFootText}>{showScrub ? (Platform.OS === 'web' ? 'Hover to inspect' : 'Touch to inspect') : ''}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  tooltip: { position: 'absolute', width: 168, borderRadius: 12, padding: 8, borderWidth: 1,
    backgroundColor: '#e5f1fbe8', borderColor: '#ffffff', shadowColor: '#6483ae', shadowRadius: 10,
    shadowOpacity: 0.32, shadowOffset: { width: 0, height: 3 }, elevation: 4 },
  tipTitle: { color: '#142c4e', fontSize: 12, fontWeight: '800' },
  tipValue: { color: '#28496e', fontSize: 10, marginTop: 3 },
  emptyBox: { justifyContent: 'center', alignItems: 'center' },
  emptyText: { color: colors.muted, fontSize: fontSize.small },
  readoutRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', minHeight: 18, marginBottom: 2 },
  readoutTime: { color: colors.text, fontSize: fontSize.small, fontWeight: '700', marginRight: 10 },
  readoutValue: { fontSize: fontSize.small, fontWeight: '600', marginRight: 10 },
  legendItem: { flexDirection: 'row', alignItems: 'center', marginRight: 12, marginBottom: 2 },
  legendDot: { width: 7, height: 7, borderRadius: 4, marginRight: 5 },
  legendText: { color: colors.muted, fontSize: fontSize.caption },
  axisFoot: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 2 },
  axisFootText: { color: colors.muted, fontSize: 10 },
});
