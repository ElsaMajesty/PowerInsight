import React, { useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line, Path, Text as SvgText } from 'react-native-svg';

const CHART_HEIGHT = 252;
const PLOT = { left: 42, right: 14, top: 18, bottom: 34 };
const BLUE = '#3478F6';
const GRID = '#E9EEF6';
const MUTED = '#94A1B2';
const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
function readPageX(event) {
  const n = event?.nativeEvent ?? {};
  const candidates = [
    n.pageX,
    n.touches?.[0]?.pageX,
    n.changedTouches?.[0]?.pageX,
  ];
  for (const value of candidates) {
    const number = Number(value);
    if (value !== undefined && value !== null && Number.isFinite(number)) return number;
  }
  return null;
}

// Android touch events can expose pageX without a chart-local locationX.
// Prefer local coordinates when available; otherwise subtract the View's
// measured screen position. Never treat a screen coordinate as a local X.
function readLocalX(event, chartPageX = null) {
  const n = event?.nativeEvent ?? {};
  const localCandidates = [
    n.locationX,
    n.touches?.[0]?.locationX,
    n.changedTouches?.[0]?.locationX,
    n.offsetX,
  ];
  for (const value of localCandidates) {
    const number = Number(value);
    if (value !== undefined && value !== null && Number.isFinite(number)) return number;
  }
  const pageX = readPageX(event);
  if (pageX !== null && Number.isFinite(chartPageX)) return pageX - chartPageX;
  return null;
}

export default function PriceLineChart({ values = [], tooltipLabels = [], xAxisLabels = [], valueDivisor = 1000, unit = 'RMB/kWh', seriesLabel = 'Forecast Electricity Price', lineColor = BLUE, yAxisMin, yAxisMax, yAxisStep, allowNegative = false }) {
  const chartRef = useRef(null);
  const [chartWidth, setChartWidth] = useState(340);
  const [chartPageX, setChartPageX] = useState(null);
  const [activeSampleIndex, setActiveSampleIndex] = useState(null);
  const numericValues = useMemo(() => values.map((v) => Number(v) / valueDivisor), [values, valueDivisor]);
  const sampleIndexes = useMemo(() => {
    const length = numericValues.length;
    if (length <= 1200) return Array.from({ length }, (_, i) => i);
    const step = Math.ceil((length - 1) / 1199);
    const result = [];
    for (let i = 0; i < length - 1; i += step) result.push(i);
    if (result[result.length - 1] !== length - 1) result.push(length - 1);
    return result;
  }, [numericValues.length]);
  const sampledValues = sampleIndexes.map((i) => numericValues[i]);
  const plotWidth = Math.max(1, chartWidth - PLOT.left - PLOT.right);
  const plotHeight = CHART_HEIGHT - PLOT.top - PLOT.bottom;
  const maxPrice = numericValues.reduce((max, v) => Math.max(max, v), 0.1);
  const minPrice = numericValues.reduce((min, v) => Math.min(min, v), 0);
  const hasFixedYAxis = Number.isFinite(yAxisMin) && Number.isFinite(yAxisMax) && Number.isFinite(yAxisStep) && yAxisMax > yAxisMin && yAxisStep > 0;
  const tickStep = valueDivisor === 1 ? Math.max(50, Math.ceil(Math.max(Math.abs(maxPrice), Math.abs(minPrice)) / (allowNegative ? 2 : 3) / 50) * 50) : 0.2;
  const negativeBound = Math.max(tickStep, Math.ceil(Math.max(Math.abs(minPrice), Math.abs(maxPrice)) / tickStep) * tickStep);
  const yMin = hasFixedYAxis ? yAxisMin : (allowNegative ? -negativeBound : 0);
  const yMax = hasFixedYAxis ? yAxisMax : (allowNegative ? negativeBound : Math.max(valueDivisor === 1 ? tickStep * 3 : 0.6, Math.ceil(maxPrice / tickStep) * tickStep));
  const yTicks = hasFixedYAxis
    ? Array.from({ length: Math.floor((yMax - yMin) / yAxisStep) + 1 }, (_, i) => yMin + i * yAxisStep).reverse()
    : Array.from({ length: allowNegative ? 5 : 4 }, (_, i) => Number((yMin + (yMax - yMin) * i / (allowNegative ? 4 : 3)).toFixed(valueDivisor === 1 ? 0 : 1))).reverse();
  const xForSample = (i) => PLOT.left + (i / Math.max(1, sampledValues.length - 1)) * plotWidth;
  const yForValue = (v) => PLOT.top + (1 - (v - yMin) / (yMax - yMin)) * plotHeight;
  const linePath = sampledValues.map((v, i) => `${i === 0 ? 'M' : 'L'} ${xForSample(i).toFixed(2)} ${yForValue(v).toFixed(2)}`).join(' ');
  const areaPath = sampledValues.length ? `${linePath} L ${xForSample(sampledValues.length - 1)} ${PLOT.top + plotHeight} L ${xForSample(0)} ${PLOT.top + plotHeight} Z` : '';

  const selectNearestPoint = (localX) => {
    if (!sampledValues.length || !Number.isFinite(localX)) return;
    const x = clamp(localX, PLOT.left, PLOT.left + plotWidth);
    const ratio = (x - PLOT.left) / plotWidth;
    setActiveSampleIndex(clamp(Math.round(ratio * (sampledValues.length - 1)), 0, sampledValues.length - 1));
  };
  const measureChart = () => {
    chartRef.current?.measureInWindow?.((pageX) => {
      if (Number.isFinite(pageX)) setChartPageX(pageX);
    });
  };
  const handlePointer = (event) => {
    const localX = readLocalX(event, chartPageX);
    if (localX !== null) {
      selectNearestPoint(localX);
      return;
    }
    // Some Android builds omit locationX from responder events. Measure the
    // chart on demand and convert the event's pageX into this View's space.
    const pageX = readPageX(event);
    if (pageX === null) return;
    chartRef.current?.measureInWindow?.((measuredX) => {
      if (!Number.isFinite(measuredX)) return;
      setChartPageX(measuredX);
      selectNearestPoint(pageX - measuredX);
    });
  };
  const activeOriginalIndex = activeSampleIndex === null ? null : sampleIndexes[activeSampleIndex];
  const activeX = activeSampleIndex === null ? null : xForSample(activeSampleIndex);
  const activeY = activeSampleIndex === null ? null : yForValue(sampledValues[activeSampleIndex]);
  // Use a native text container instead of SVG single-line text so long English
  // series labels and units wrap inside the tooltip rather than overflowing.
  const tooltipWidth = Math.min(300, Math.max(190, chartWidth - 16));
  const tooltipHeight = 88;
  const tooltipX = activeSampleIndex === null ? 0 : clamp(activeX - tooltipWidth / 2, 8, Math.max(8, chartWidth - tooltipWidth - 8));
  const tooltipY = activeSampleIndex === null ? 0 : clamp(activeY - tooltipHeight - 13, 6, CHART_HEIGHT - tooltipHeight - 44);
  const activeTooltipLabel = activeSampleIndex === null ? '' : ((typeof tooltipLabels === 'function' ? tooltipLabels(activeOriginalIndex) : tooltipLabels[activeOriginalIndex]) || `Point ${activeOriginalIndex + 1}`);
  const activeTooltipValue = activeSampleIndex === null ? '' : `${seriesLabel}: ${numericValues[activeOriginalIndex].toFixed(2)} ${unit}`;
  const axisLabels = xAxisLabels.length ? xAxisLabels : [
    { label: 'Start', index: 0 }, { label: '25%', index: Math.floor((numericValues.length - 1) * 0.25) },
    { label: '50%', index: Math.floor((numericValues.length - 1) * 0.5) }, { label: '75%', index: Math.floor((numericValues.length - 1) * 0.75) },
    { label: 'End', index: numericValues.length - 1 },
  ];

  // Native touch callbacks plus responder callbacks cover Android/iOS tap and drag input.
  // The measured screen position is used when a native event omits locationX.
  return <View ref={chartRef} style={styles.chartTouchArea}
    onLayout={(e) => {
      setChartWidth(Math.max(280, e.nativeEvent.layout.width));
      measureChart();
    }}
    onMouseMove={handlePointer}
    onMouseLeave={() => setActiveSampleIndex(null)}
    onTouchStart={handlePointer}
    onTouchMove={handlePointer}
    onStartShouldSetResponder={() => true}
    onMoveShouldSetResponder={() => true}
    onResponderGrant={handlePointer}
    onResponderMove={handlePointer}
    onResponderRelease={() => {}}
    onResponderTerminate={() => {}}
    accessible accessibilityLabel={`${seriesLabel} line chart with ${numericValues.length} points. Tap or drag to inspect values.`}>
    <Svg width="100%" height={CHART_HEIGHT} viewBox={`0 0 ${chartWidth} ${CHART_HEIGHT}`}>
      {yTicks.map((tick) => {
        const y = yForValue(tick);
        return <React.Fragment key={tick}><Line x1={PLOT.left} y1={y} x2={chartWidth - PLOT.right} y2={y} stroke={GRID} strokeWidth={1} /><SvgText x={PLOT.left - 8} y={y + 4} fontSize={10} fill={MUTED} textAnchor="end">{hasFixedYAxis ? tick.toFixed(0) : tick.toFixed(1)}</SvgText></React.Fragment>;
      })}
      {sampledValues.length > 1 ? <><Path d={areaPath} fill={lineColor} opacity={0.075} /><Path d={linePath} fill="none" stroke={lineColor} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" /></> : sampledValues.length === 1 ? <Circle cx={xForSample(0)} cy={yForValue(sampledValues[0])} r={5} fill={lineColor} /> : null}
      {axisLabels.map((item, i) => {
        const x = PLOT.left + (clamp(item.index, 0, Math.max(0, numericValues.length - 1)) / Math.max(1, numericValues.length - 1)) * plotWidth;
        return <SvgText key={`${item.label}-${i}`} x={x} y={CHART_HEIGHT - 9} fontSize={9} fill={MUTED} textAnchor={i === 0 ? 'start' : i === axisLabels.length - 1 ? 'end' : 'middle'}>{item.label}</SvgText>;
      })}
      {activeSampleIndex !== null && <>
        <Line x1={activeX} y1={PLOT.top - 3} x2={activeX} y2={PLOT.top + plotHeight + 1} stroke={lineColor} strokeWidth={1.2} strokeDasharray="4 4" />
        <Circle cx={activeX} cy={activeY} r={7} fill="#FFFFFF" stroke={lineColor} strokeWidth={2.7} /><Circle cx={activeX} cy={activeY} r={3} fill={lineColor} />

      </>}
    </Svg>
    {activeSampleIndex !== null ? <View pointerEvents="none" style={[styles.tooltip, { left: tooltipX, top: tooltipY, width: tooltipWidth }]}>
      <Text numberOfLines={2} style={styles.tooltipTime}>{activeTooltipLabel}</Text>
      <Text style={styles.tooltipValue}>{activeTooltipValue}</Text>
    </View> : null}
  </View>;
}
const styles = StyleSheet.create({
  chartTouchArea: { width: '100%', height: CHART_HEIGHT, minWidth: 280, cursor: 'crosshair', position: 'relative', overflow: 'visible' },
  tooltip: { position: 'absolute', backgroundColor: '#142238', borderRadius: 9, paddingHorizontal: 12, paddingVertical: 9, zIndex: 10, elevation: 12, minHeight: 64 },
  tooltipTime: { color: '#B8C8DD', fontSize: 10, lineHeight: 14, fontWeight: '600', marginBottom: 5, flexShrink: 1 },
  tooltipValue: { color: '#FFFFFF', fontSize: 12, lineHeight: 16, fontWeight: '700', flexShrink: 1, flexWrap: 'wrap' },
});
