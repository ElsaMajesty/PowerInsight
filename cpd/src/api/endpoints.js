// 接口层：与 docs/01-Data-Contract.md（V1.1）的 8 个接口一一对应
// 页面只调用这里的函数，不自己拼 URL、不自己解析字段。
//
// 注意：/api/summary 不在 8 接口清单里，前端不得依赖，因此这里没有对应函数。

import { get, post } from './client';
import { USE_MOCK } from '../config';
import { mockApi } from './mockServer';
import { clamp } from '../utils/format';

// 1. GET /api/health —— 健康检测
export function fetchHealth() {
  if (USE_MOCK) return mockApi.health();
  return get('/api/health');
}

// 2. GET /api/device/status —— 读取设备状态
export function fetchDeviceStatus() {
  if (USE_MOCK) return mockApi.deviceStatus();
  return get('/api/device/status');
}

// 3. GET /api/device/log?limit=1..50 —— 指令日志（时间倒序）
export function fetchCommandLog(limit = 20) {
  const n = clamp(Number(limit) || 20, 1, 50);
  if (USE_MOCK) return mockApi.deviceLog(n);
  return get('/api/device/log', { limit: n });
}

// 4. POST /api/device/command —— 全系统唯一写接口
//    契约字段是 { command, value }；chargeInLowPrice 省略 value。
export function sendCommand(command, value) {
  if (USE_MOCK) return mockApi.command(command, value);
  const body = command === 'chargeInLowPrice' ? { command } : { command, value };
  return post('/api/device/command', body);
}

// 5. GET /api/map/nodes?date=&priceType= —— 节点电价
export function fetchMapNodes(date, priceType = 'da') {
  if (USE_MOCK) return mockApi.mapNodes(date);
  return get('/api/map/nodes', { date, priceType });
}

// 6. GET /api/price/series?date=&priceType=&points= —— 电价时序（96 / 24）
export function fetchPriceSeries(date, priceType = 'da', points = 96) {
  if (USE_MOCK) return mockApi.priceSeries(date, priceType, points);
  return get('/api/price/series', { date, priceType, points });
}

// 7. GET /api/supply/overview?date=&points= —— 供需概览
export function fetchSupplyOverview(date, points = 96) {
  if (USE_MOCK) return mockApi.supplyOverview(date, points);
  return get('/api/supply/overview', { date, points });
}

// 8. GET /api/price/forecast?horizonDays=1..7 —— 电价预测（24 点/天）
export function fetchForecast(horizonDays = 4) {
  const n = clamp(Number(horizonDays) || 4, 1, 7);
  if (USE_MOCK) return mockApi.forecast();
  return get('/api/price/forecast', { horizonDays: n });
}

export { USE_MOCK };
