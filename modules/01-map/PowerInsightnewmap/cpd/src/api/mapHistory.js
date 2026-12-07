import { NativeModules, Platform } from 'react-native';
import { BASE_URL, USE_MOCK } from './client';

function historyBaseUrl() {
  if (!USE_MOCK) return BASE_URL;
  if (Platform.OS === 'web') return '';
  const origin = NativeModules.SourceCode?.scriptURL?.match(/^https?:\/\/[^/]+/)?.[0];
  return origin || BASE_URL;
}

export async function fetchMapHistory(date, signal) {
  let response;
  try {
    response = await fetch(historyBaseUrl() + '/api/map/history?date=' + encodeURIComponent(date), { signal });
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    throw new Error('无法连接历史数据。请检查 Expo 开发服务器或 Node-RED 地址。');
  }
  if (response.status === 404) throw new Error(date + ' 的历史快照无法读取，请检查 cpd/map-history。');
  if (!response.ok) throw new Error('历史数据服务返回错误（' + response.status + '）。');
  const data = await response.json();
  if (data.date !== date || data.timeAxis?.length !== 96 ||
      !Array.isArray(data.nodes) || !Array.isArray(data.units)) {
    throw new Error('历史快照格式不正确：' + date);
  }
  return data;
}
