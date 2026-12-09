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
    throw new Error('Unable to connect to the history service. Check your Expo development server or Node-RED address.');
  }
  if (response.status === 404) throw new Error(date + ' has no readable history snapshot. Check cpd/map-history.');
  if (!response.ok) throw new Error('The history service returned an error (' + response.status + ').');
  const data = await response.json();
  if (data.date !== date || data.timeAxis?.length !== 96 ||
      !Array.isArray(data.nodes) || !Array.isArray(data.units)) {
    throw new Error('Invalid history snapshot for ' + date);
  }
  return data;
}
