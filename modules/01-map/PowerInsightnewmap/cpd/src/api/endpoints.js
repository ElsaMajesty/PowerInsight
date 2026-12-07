// 接口层：与 docs/01-数据契约.md 一一对应
// 页面只调用这里的函数，不要自己拼 URL、不要自己解析字段。

import { get, post, USE_MOCK } from './client';

import mockHealth from '../mock/health.json';
import mockStatus from '../mock/device_status.json';
import mockCommand from '../mock/device_command.json';
import mockSeries from '../mock/price_series.json';
import mockForecast from '../mock/price_forecast.json';
import mockSummary from '../mock/summary.json';
import mockLog from '../mock/device_log.json';
import mockMap from '../mock/map_nodes.json';
import mockSupply from '../mock/supply_overview.json';

const delay = (ms = 200) => new Promise((r) => setTimeout(r, ms));

// 1. 健康检查
export function fetchHealth() {
  if (USE_MOCK) return delay().then(() => mockHealth);
  return get('/api/health');
}

// 2. 设备状态
export function fetchDeviceStatus() {
  if (USE_MOCK) return delay().then(() => mockStatus);
  return get('/api/device/status');
}

// 3. 下发指令（唯一写操作）
export function sendCommand(command, payload = {}) {
  if (USE_MOCK) return delay(300).then(() => mockCommand);
  return post('/api/device/command', { command, payload });
}

// 4. 电价曲线
export function fetchPriceSeries(date, priceType = 'da', points = 96) {
  if (USE_MOCK) return delay().then(() => mockSeries);
  return get('/api/price/series', { date, priceType, points });
}

// 5. 电价预测
export function fetchForecast(horizonDays = 3, points = 96) {
  if (USE_MOCK) return delay().then(() => mockForecast);
  return get('/api/price/forecast', { horizonDays, points });
}

// 6. 当日概览
export function fetchSummary(date) {
  if (USE_MOCK) return delay().then(() => mockSummary);
  return get('/api/summary', { date });
}

// 7. 指令历史
export function fetchCommandLog(limit = 20) {
  if (USE_MOCK) return delay().then(() => mockLog);
  return get('/api/device/log', { limit });
}

// 8. 节点电价（地图页）
export function fetchMapNodes(date, priceType = 'da') {
  if (USE_MOCK) return delay().then(() => mockMap);
  const query = date ? { date, type: priceType } : { type: priceType };
  return get('/api/map/nodes', query);
}

// 9. 供需概览（供需页）
export function fetchSupplyOverview(date, points = 96) {
  if (USE_MOCK) return delay().then(() => mockSupply);
  return get('/api/supply/overview', { date, points });
}

export const today = () => new Date().toISOString().slice(0, 10);
