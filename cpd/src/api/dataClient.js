// 数据服务客户端（server/app.py → 本地 SQLite）
// 与设备接口（Node-RED，端口 1880）分开：数据服务是只读查询，设备是状态机。
import { DATA_API_BASE_URL, REQUEST_TIMEOUT } from '../config';
import { ApiError } from './client';

function buildQuery(query) {
  if (!query) return '';
  const parts = Object.entries(query)
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`);
  return parts.length ? `?${parts.join('&')}` : '';
}

async function request(path, { method = 'GET', query, body, token } = {}) {
  const url = `${DATA_API_BASE_URL}${path}${buildQuery(query)}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT);
  let res;
  let raw;
  try {
    res = await fetch(url, {
      method,
      signal: controller.signal,
      headers: {
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    raw = await res.text();
  } catch (e) {
    if (e && e.name === 'AbortError') throw new ApiError('TIMEOUT', `Request timed out (${REQUEST_TIMEOUT}ms)`, 0);
    throw new ApiError('NETWORK', (e && e.message) || 'Network unreachable', 0);
  } finally {
    clearTimeout(timer);
  }

  let json = null;
  try {
    json = raw ? JSON.parse(raw) : null;
  } catch (e) {
    throw new ApiError('HTTP_ERROR', `Response is not valid JSON (HTTP ${res.status})`, res.status);
  }
  if (!res.ok || (json && json.success === false)) {
    const err = (json && json.error) || {};
    throw new ApiError(err.code || 'HTTP_ERROR', err.message || `HTTP ${res.status}`, res.status);
  }
  return json;
}

export const dataGet = (path, query, token) => request(path, { query, token });
export const dataPost = (path, body, token) => request(path, { method: 'POST', body, token });