import React, { useEffect, useMemo, useRef } from 'react';
import { useIsFocused } from '@react-navigation/native';
import useReducedMotion from '../hooks/useReducedMotion';
import { Animated, Easing, Platform, StyleSheet, View } from 'react-native';
import Svg, { Circle, ClipPath, Defs, G, Line, Path, Rect, Text as SvgText } from 'react-native-svg';
import { layerValue, shaanxiCities, weatherValue } from '../api/weather';
import boundary from '../../assets/shaanxi.json';

const width = 460;
const height = 500;
const project = (longitude, latitude) => [width / 2 + (longitude - 108.5) * 49, height / 2 - (latitude - 35.45) * 56];
const rings = boundary.coordinates.flat().map(ring => ring.map(coords => project(...coords)));
const outline = rings.map(ring => ring.map(([x, y], i) =>
  (i ? 'L' : 'M') + x.toFixed(1) + ',' + y.toFixed(1)).join(' ') + 'Z').join(' ');
const anchors = shaanxiCities.map(city => project(city.longitude, city.latitude));
const weightsAt = (x, y) => anchors.map(([ax, ay]) => 1 / Math.max(1, (x - ax) ** 2 + (y - ay) ** 2));
const step = 6;
const AnimatedPath = Animated.createAnimatedComponent(Path);
const extent = rings.flat();
const xStart = Math.floor(Math.min(...extent.map(([x]) => x)) / step) * step;
const xEnd = Math.max(...extent.map(([x]) => x));
const yStart = Math.floor(Math.min(...extent.map(([, y]) => y)) / step) * step;
const yEnd = Math.max(...extent.map(([, y]) => y));
function insideProvince(x, y) {
  let inside = false;
  for (const ring of rings) for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [a, b] = ring[i];
    const [c, d] = ring[j];
    if ((b > y) !== (d > y) && x < (c - a) * (y - b) / (d - b) + a) inside = !inside;
  }
  return inside;
}

const cells = [];
const arrows = [];
for (let y = yStart; y < yEnd; y += step) {
  for (let x = xStart; x < xEnd; x += step) {
    if (!insideProvince(x + step / 2, y + step / 2)) continue;
    cells.push({ move: 'M' + x + ',' + y + 'h' + step + 'v' + step + 'h-' + step + 'Z', weights: weightsAt(x + step / 2, y + step / 2) });
    if ((x - xStart) % 24 === 0 && (y - yStart) % 24 === 0) arrows.push({ x, y, weights: weightsAt(x, y) });
  }
}

function interpolate(values, weights) {
  let total = 0;
  let sum = 0;
  values.forEach((value, index) => {
    if (value !== null) {
      total += value * weights[index];
      sum += weights[index];
    }
  });
  return sum > 0 ? total / sum : null;
}

const subdivisions = 10;

const palettes = new WeakMap();
function palette(field) {
  if (palettes.has(field)) return palettes.get(field);
  const rgb = field.colors.map(color => color.slice(1).match(/../g).map(channel => parseInt(channel, 16)));
  const result = Array.from({ length: (rgb.length - 1) * subdivisions + 1 }, (_, index) => {
    const segment = Math.min(rgb.length - 2, Math.floor(index / subdivisions));
    const fraction = (index - segment * subdivisions) / subdivisions;
    return '#' + rgb[segment].map((channel, c) =>
      Math.round(channel + (rgb[segment + 1][c] - channel) * fraction).toString(16).padStart(2, '0')).join('');
  });
  palettes.set(field, result);
  return result;
}

function colorIndex(value, ticks) {
  const index = ticks.findIndex(tick => value < tick);
  if (index < 0) return (ticks.length - 1) * subdivisions;
  if (index === 0) return 0;
  return Math.round((index - 1 + (value - ticks[index - 1]) / (ticks[index] - ticks[index - 1])) * subdivisions);
}

function fieldColors(series, field, time, windHeight) {
  const values = shaanxiCities.map(({ id }) => layerValue(series[id], field, time, windHeight));
  if (values.every(value => value === null)) return [];
  const groups = palette(field).map(fill => ({ fill, d: '' }));
  for (const { move, weights } of cells) {
    const index = colorIndex(interpolate(values, weights), field.ticks);
    groups[index].d += move;
  }
  return groups.filter(({ d }) => d);
}

function windArrows(series, time, windHeight) {
  const vectors = shaanxiCities.map(({ id }) => {
    const direction = weatherValue(series[id], 'wind_direction_' + windHeight + 'm', time);
    const speed = weatherValue(series[id], 'wind_speed_' + windHeight + 'm', time);
    if (direction === null || speed === null) return [null, null];
    const radians = direction * Math.PI / 180;
    return [-speed * Math.sin(radians), speed * Math.cos(radians)];
  });
  if (vectors.every(([x]) => x === null)) return '';
  const [horizontal, vertical] = [0, 1].map(axis => vectors.map(vector => vector[axis]));
  return arrows.map(({ x, y, weights }) => {
    const u = interpolate(horizontal, weights);
    const v = interpolate(vertical, weights);
    const speed = Math.hypot(u, v);
    if (speed < 0.35) return '';
    const length = Math.min(12, 4 + speed * 1.15);
    const dx = u / speed;
    const dy = v / speed;
    const px = x + dx * length;
    const py = y + dy * length;
    const ends = [1, -1].map(side => [px - dx * 3.6 - side * dy * 2.2, py - dy * 3.6 + side * dx * 2.2]);
    return 'M' + x + ',' + y + 'L' + px.toFixed(1) + ',' + py.toFixed(1) +
      ends.map(([ex, ey]) => 'M' + px.toFixed(1) + ',' + py.toFixed(1) + 'L' + ex.toFixed(1) + ',' + ey.toFixed(1)).join('');
  }).join('');
}

function rainStreaks(series, time) {
  const rainfall = shaanxiCities.map(({ id }) => weatherValue(series[id], 'precipitation', time));
  return arrows.map(({ x, y, weights }) => {
    const mm = interpolate(rainfall, weights);
    if (!(mm > 0.05)) return '';
    const length = Math.min(28, 12 + mm * 3);
    return 'M' + (x + (y % 11)) + ',' + y + 'l4,' + length.toFixed(1);
  }).join(' ');
}

const offsets = { Baoji: [-9, -8], Xianyang: [-8, -10], "Xi'an": [8, 15], Weinan: [8, -7], Tongchuan: [8, -5] };
const grid = Array.from({ length: 13 }, (_, i) => i * 40);

export default function WeatherMap({ series, field, time, windHeight, place, onPlace, zoom, viewportHeight }) {
  const fills = useMemo(() => fieldColors(series, field, time, windHeight), [series, field, time, windHeight]);
  const showWind = field.key === 'wind' || field.key === 'wind_gusts_10m';
  const wind = useMemo(() => showWind ? windArrows(series, time, field.key === 'wind' ? windHeight : 10) : '',
    [series, field, time, windHeight, showWind]);
  const rain = useMemo(() => field.key === 'precipitation' ? rainStreaks(series, time) : '', [series, field.key, time]);
  const reduced = useReducedMotion();
  const focused = useIsFocused();
  const dash = useRef(new Animated.Value(0)).current;
  const flow = Boolean(wind || rain);
  useEffect(() => {
    if (reduced || !flow || !focused) return undefined;
    dash.setValue(0);
    const motion = Animated.loop(Animated.timing(dash, { toValue: -18, duration: 760,
      useNativeDriver: false, easing: Easing.linear, isInteraction: false }));
    motion.start();
    return () => motion.stop();
  }, [dash, reduced, flow, focused]);
  const places = shaanxiCities.some(city => city.id === place.id) ? shaanxiCities : [...shaanxiCities, place];
  const [focusX, focusY] = project(place.longitude, place.latitude);
  const viewWidth = width / zoom;
  const viewHeight = height / zoom;
  const x = Math.max(0, Math.min(width - viewWidth, focusX - viewWidth / 2));
  const y = Math.max(0, Math.min(height - viewHeight, focusY - viewHeight / 2));

  return (
    <View style={styles.viewport}>
      <Svg width="100%" height={viewportHeight} viewBox={[x, y, viewWidth, viewHeight].join(' ')}>
        <Defs>
          <ClipPath id="shaanxi-weather-clip"><Path d={outline} fillRule="evenodd" /></ClipPath>
        </Defs>
        <Rect width={width} height={height} fill="#EDF4FA" />
        {grid.map(value => <G key={value}>
          <Line x1={value} x2={value} y1={0} y2={height} stroke="#D9E7F2" strokeWidth={0.9} />
          <Line x1={0} x2={width} y1={value} y2={value} stroke="#D9E7F2" strokeWidth={0.9} />
        </G>)}
        <Path d={outline} fill="#DFE9F4" stroke="#BDD1E3" strokeWidth={6} />
        <G clipPath="url(#shaanxi-weather-clip)">
          {fills.map(({ fill, d }) => <Path key={fill} d={d} fill={fill} stroke={fill} strokeWidth={0.3} />)}
          {!!wind && <Path d={wind} fill="none" stroke="#224968" opacity={0.45} strokeWidth={0.85} />}
          {!!wind && !reduced && <AnimatedPath d={wind} fill="none" stroke="#fff" opacity={0.86} strokeWidth={1.35}
            strokeDasharray={[6, 12]} strokeDashoffset={dash} />}
          {!!rain && <AnimatedPath d={rain} fill="none" stroke="#e3faff" strokeWidth={1.45} strokeLinecap="round"
            strokeDasharray={[4, 14]} strokeDashoffset={reduced ? 0 : dash} />}
        </G>
        <Path d={outline} fill="none" stroke="#476B8B" strokeWidth={1.35} />
        {places.map(city => {
          const [cx, cy] = project(city.longitude, city.latitude);
          const [dx, dy] = offsets[city.name] || [8, -6];
          const active = city.id === place.id;
          const select = () => onPlace(city);
          const event = Platform.OS === 'web' ? { onClick: select } : { onPress: select };
          return (
            <G key={city.id} {...event} accessibilityLabel={'View forecast for ' + city.name}>
              <Circle cx={cx} cy={cy} r={11} fill="transparent" />
              <Circle cx={cx} cy={cy} r={active ? 5.6 : 3.7} fill={active ? '#1D55E4' : '#224761'}
                stroke="#FFFFFF" strokeWidth={active ? 2.5 : 1.6} />
              <SvgText x={cx + dx} y={cy + dy} fill="#15354E" stroke="#FFFFFF" strokeWidth={3}
                fontFamily="sans-serif" fontSize={13} fontWeight={active ? '700' : '600'} textAnchor={dx < 0 ? 'end' : 'start'}>
                {city.name}
              </SvgText>
              <SvgText x={cx + dx} y={cy + dy} fill="#15354E"
                fontFamily="sans-serif" fontSize={13} fontWeight={active ? '700' : '600'} textAnchor={dx < 0 ? 'end' : 'start'}>
                {city.name}
              </SvgText>
            </G>
          );
        })}
        <SvgText x={x + 20 / zoom} y={y + 26 / zoom} fill="#395A7A" fontSize={12 / zoom} fontWeight="700">N</SvgText>
        <Path d={'M' + (x + 24 / zoom) + ',' + (y + 31 / zoom) + 'l' + (4 / zoom) + ',' + (10 / zoom) + 'h-' + (8 / zoom) + 'Z'} fill="#395A7A" />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({ viewport: { backgroundColor: '#EDF4FA', overflow: 'hidden' } });
