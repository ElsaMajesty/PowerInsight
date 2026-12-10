// 折线图（自绘，基于 react-native-svg，不引第三方图表库）
//
// 相比旧版的改动：
//   1. 纵轴不再强制包含 0（旧版 min = Math.min(...ys, 0) 把电价压成一条平线）；
//     需要从 0 起算的图（如装机容量）显式传 zeroBased。
//   2. 有横向网格线 + 纵轴刻度 + 横轴时间标签。
//   3. 支持置信带（upper / lower 一次画在同一坐标系里），不再叠三张独立图。
//   4. 支持手指按住读数（vertical line + dot + 顶部数值）。
//   5. 支持多序列（供需页可同时看负荷与风电）。

import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, G, Line, LinearGradient, Path, Stop, Text as SvgText } from 'react-native-svg';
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
  emptyText = '暂无数据',
}) {
  const [width, setWidth] = useState(0);
  const [scrub, setScrub] = useState(null);

  const count = series.reduce((max, s) => Math.max(max, (s.data || []).length), 0);

  const scale = useMemo(() => {
    const values = [];
    series.forEach((s) => (s.data || []).forEach((v) => Number.isFinite(v) && values.push(v)));
    if (band) {
      (band.upper || []).forEach((v) => Number.isFinite(v) && values.push(v));
      (band.lower || []).forEach((v) => Number.isFinite(v) && values.push(v));
    }
    if (!values.length) return null;
    let min = Math.min(...values);
    let max = Math.max(...values);
    if (zeroBased) min = Math.min(0, min);
    if (max === min) {
      const pad = Math.abs(max) * 0.1 || 1;
      min -= pad;
      max += pad;
    } else {
      const pad = (max - min) * 0.12;
      min -= pad;
      max += pad;
    }
    if (zeroBased && min < 0) min = Math.min(0, min);
    return { min, max };
  }, [series, band, zeroBased]);

  const innerW = Math.max(0, width - PAD.left - PAD.right);
  const innerH = Math.max(0, height - PAD.top - PAD.bottom);

  const xAt = (i) => (count <= 1 ? PAD.left + innerW / 2 : PAD.left + (i / (count - 1)) * innerW);
  const yAt = (v) => {
    if (!scale) return PAD.top + innerH;
    const ratio = (v - scale.min) / (scale.max - scale.min || 1);
    return PAD.top + innerH - ratio * innerH;
  };

  const buildPath = (data) =>
    (data || [])
      .map((v, i) => `${i === 0 ? 'M' : 'L'}${xAt(i).toFixed(2)},${yAt(v).toFixed(2)}`)
      .join(' ');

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
    if (!single || !single.data || single.data.length < 2) return '';
    const base = yAt(scale ? scale.min : 0);
    const line = single.data.map((v, i) => `${i === 0 ? 'M' : 'L'}${xAt(i).toFixed(2)},${yAt(v).toFixed(2)}`).join(' ');
    return `${line} L${xAt(single.data.length - 1).toFixed(2)},${base.toFixed(2)} L${xAt(0).toFixed(2)},${base.toFixed(2)} Z`;
  }, [single, count, width, height, scale]);

  const onTouch = (event) => {
    if (!showScrub || !innerW || count < 2) return;
    const x = event.nativeEvent.locationX;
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
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {/* 顶行：默认图例，按住时变成读数 */}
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
        onStartShouldSetResponder={() => showScrub}
        onMoveShouldSetResponder={() => showScrub}
        onResponderGrant={onTouch}
        onResponderMove={onTouch}
        onResponderRelease={() => setScrub(null)}
        onResponderTerminate={() => setScrub(null)}
      >
        {width > 0 && (
          <Svg width={width} height={height}>
            <Defs>
              <LinearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={single ? single.color : colors.primary} stopOpacity="0.28" />
                <Stop offset="1" stopColor={single ? single.color : colors.primary} stopOpacity="0.02" />
              </LinearGradient>
            </Defs>

            {/* 网格 + 纵轴刻度 */}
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

            {/* 横轴标签 */}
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

            {/* 置信带 */}
            {bandPath ? <Path d={bandPath} fill="rgba(76, 141, 255, 0.14)" stroke="none" /> : null}

            {/* 面积 + 折线 */}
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

            {/* 读数竖线与圆点 */}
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
                {series.map((s) => (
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
        )}
      </View>

      <View style={styles.axisFoot}>
        <Text style={styles.axisFootText}>{showScrub ? '按住图表可查看具体时点' : ''}</Text>
        <Text style={styles.axisFootText}>{yUnit}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  emptyBox: { alignItems: 'center', justifyContent: 'center' },
  emptyText: { color: colors.muted, fontSize: fontSize.small },
  readoutRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', minHeight: 18, marginBottom: 2 },
  readoutTime: { color: colors.text, fontSize: fontSize.small, fontWeight: '700', marginRight: 10 },
  readoutValue: { fontSize: fontSize.small, fontWeight: '600', marginRight: 10 },
  legendItem: { flexDirection: 'row', alignItems: 'center', marginRight: 12, marginBottom: 2 },
  legendDot: { width: 7, height: 7, borderRadius: 4, marginRight: 5 },
  legendText: { color: colors.muted, fontSize: fontSize.caption },
  axisFoot: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 2 },
  axisFootText: { color: colors.border, fontSize: 10 },
});
