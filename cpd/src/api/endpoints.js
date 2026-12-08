import { get, post, USE_MOCK } from './client';

import mockHealth from '../mock/health.json';
import mockStatus from '../mock/device_status.json';
import mockCommand from '../mock/device_command.json';
import mockSeries from '../mock/price_series.json';
import mockSeriesIndex from '../mock/price_series_index.json';
import mockForecast from '../mock/price_forecast.json';
import mockSummary from '../mock/summary.json';
import mockLog from '../mock/device_log.json';
import mockMap from '../mock/map_nodes.json';
import mockSupply from '../mock/supply_overview.json';
import mockSupplyIndex from '../mock/supply_overview_index.json';

const delay = (ms = 200) => new Promise((r) => setTimeout(r, ms));

const MOCK_PRICE_INDEX = mockSeriesIndex && mockSeriesIndex.data ? mockSeriesIndex.data : {};
const MOCK_PRICE_DATES = Object.keys(MOCK_PRICE_INDEX).sort();
const PRICE_CATEGORIES = ['all', 're', 'thermal'];
const PRICE_CATEGORY_LABELS = { all: '全部类型', re: '新能源', thermal: '火电' };
const round2 = (v) => Math.round(v * 100) / 100;

const MOCK_SUPPLY_INDEX = mockSupplyIndex && mockSupplyIndex.data ? mockSupplyIndex.data : {};
const MOCK_SUPPLY_DATES = Object.keys(MOCK_SUPPLY_INDEX).sort();

function downsampleSupplySeries(values, size) {
  if (!Array.isArray(values) || size >= values.length) return values || [];
  const step = values.length / size;
  const out = [];
  for (let i = 0; i < size; i += 1) {
    const chunk = values.slice(Math.round(i * step), Math.round((i + 1) * step));
    if (!chunk.length) break;
    const avg = chunk.reduce((sum, v) => sum + Number(v), 0) / chunk.length;
    out.push(Math.round(avg * 10) / 10);
  }
  return out;
}

function supplyStatsOf(series) {
  const load = series.load || [];
  if (!load.length) return { loadPeak: 0, loadValley: 0, loadRate: 0, renewShare: 0 };
  const peak = Math.max(...load);
  const valley = Math.min(...load);
  const loadEnergy = load.reduce((sum, v) => sum + v, 0) || 1;
  const renewEnergy = (series.wind || []).reduce((sum, v) => sum + v, 0)
    + (series.solar || []).reduce((sum, v) => sum + v, 0);
  return {
    loadPeak: Math.round(peak * 10) / 10,
    loadValley: Math.round(valley * 10) / 10,
    loadRate: Math.round(((loadEnergy / load.length) / peak) * 1000) / 1000,
    renewShare: Math.round(((100 * renewEnergy) / loadEnergy) * 10) / 10,
  };
}

function resolveMockSupply(date, points) {
  let day = date;
  if (!MOCK_SUPPLY_INDEX[day]) {
    const earlier = MOCK_SUPPLY_DATES.filter((d) => d <= date);
    day = earlier.length ? earlier[earlier.length - 1] : (MOCK_SUPPLY_DATES[0] || date);
  }
  const base = MOCK_SUPPLY_INDEX[day];
  if (!base || !base.series) return mockSupply;

  const size = Number(points) === 24 ? 24 : 96;
  if (size === 96) return { ...base, date: day, points: 96 };

  const series = {};
  Object.keys(base.series).forEach((key) => {
    series[key] = downsampleSupplySeries(base.series[key], size);
  });
  return {
    ...base,
    date: day,
    points: size,
    series,
    stats: supplyStatsOf(series),
  };
}

function downsampleTo24(series) {
  const out = [];
  for (let i = 0; i < series.length; i += 4) {
    const chunk = series.slice(i, i + 4);
    if (!chunk.length) break;
    const price = chunk.reduce((sum, p) => sum + p.price, 0) / chunk.length;
    const volumes = chunk.filter((p) => Number.isFinite(Number(p.volume)));
    const point = {
      point: out.length + 1,
      time: chunk[chunk.length - 1].time,
      price: round2(price),
    };
    if (volumes.length) {
      point.volume = round2(volumes.reduce((sum, p) => sum + Number(p.volume), 0) / volumes.length);
    }
    out.push(point);
  }
  return out;
}

function statsOf(series) {
  const values = series.map((p) => p.price);
  const max = Math.max(...values);
  const min = Math.min(...values);
  const peak = series.find((p) => p.price === max) || series[0];
  const valley = series.find((p) => p.price === min) || series[0];
  return {
    avg: round2(values.reduce((a, b) => a + b, 0) / values.length),
    max,
    maxTime: peak.time,
    min,
    minTime: valley.time,
    spread: round2(max - min),
  };
}

function resolveMockPriceSeries(date, priceType, points, category) {
  const type = priceType === 'rt' ? 'rt' : 'da';
  const cat = PRICE_CATEGORIES.indexOf(category) >= 0 ? category : 'all';
  let day = date;
  if (!MOCK_PRICE_INDEX[day]) {
    const earlier = MOCK_PRICE_DATES.filter((d) => d <= date);
    day = earlier.length ? earlier[earlier.length - 1] : (MOCK_PRICE_DATES[0] || date);
  }
  const bucket = MOCK_PRICE_INDEX[day] || {};
  const categoryBucket = bucket[cat] || bucket.all || {};
  const base = categoryBucket[type] || categoryBucket.da || bucket[type] || bucket.da;
  if (!base || !Array.isArray(base.series) || !base.series.length) {
    return mockSeries;
  }
  const series = Number(points) === 24 ? downsampleTo24(base.series) : base.series;
  return {
    ...base,
    date: day,
    priceType: type,
    category: cat,
    categoryLabel: PRICE_CATEGORY_LABELS[cat],
    points: series.length,
    stats: statsOf(series),
    series,
  };
}

export function fetchHealth() {
  if (USE_MOCK) return delay().then(() => mockHealth);
  return get('/api/health');
}

export function fetchDeviceStatus() {
  if (USE_MOCK) return delay().then(() => mockStatus);
  return get('/api/device/status');
}

export function sendCommand(command, payload = {}) {
  if (USE_MOCK) return delay(300).then(() => mockCommand);
  return post('/api/device/command', { command, payload });
}

export function fetchPriceSeries(date, priceType = 'da', points = 96, category = 'all') {
  if (USE_MOCK) {
    return delay().then(() => resolveMockPriceSeries(date, priceType, points, category));
  }
  return get('/api/price/series', { date, priceType, points, category });
}

export function priceAvailableDates() {
  return USE_MOCK ? MOCK_PRICE_DATES.slice() : [];
}

export function fetchForecast(horizonDays = 3, points = 96) {
  if (USE_MOCK) return delay().then(() => mockForecast);
  return get('/api/price/forecast', { horizonDays, points });
}

export function fetchSummary(date) {
  if (USE_MOCK) return delay().then(() => mockSummary);
  return get('/api/summary', { date });
}

export function fetchCommandLog(limit = 20) {
  if (USE_MOCK) return delay().then(() => mockLog);
  return get('/api/device/log', { limit });
}

export function fetchMapNodes(date, priceType = 'da') {
  if (USE_MOCK) return delay().then(() => mockMap);
  return get('/api/map/nodes', { date, type: priceType });
}

export function fetchSupplyOverview(date, points = 96) {
  if (USE_MOCK) return delay().then(() => resolveMockSupply(date, points));
  return get('/api/supply/overview', { date, points });
}

export function supplyAvailableDates() {
  return USE_MOCK ? MOCK_SUPPLY_DATES.slice() : [];
}

export const today = () => {
  const now = new Date();
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
};
