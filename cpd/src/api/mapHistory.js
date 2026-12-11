import { DATA_API_BASE_URL } from '../config';

export async function fetchMapHistory(date, signal) {
  const response = await fetch(DATA_API_BASE_URL + '/api/map/history?date=' + encodeURIComponent(date), { signal });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error?.message || 'Unable to load map and unit-status data.');
  return data;
}
