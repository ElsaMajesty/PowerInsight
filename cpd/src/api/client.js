// 唯一网络出口（负责人：M1）
// 契约：docs/01-Data-Contract.md（V1.1）
//   成功：{ success: true, ... }
//   失败：{ success: false, error: { code, message } } + 对应 HTTP 状态码
// 页面只调用 endpoints.js，不直接 fetch。

import { API_BASE_URL, REQUEST_TIMEOUT, USE_MOCK } from '../config';

export class ApiError extends Error {
  constructor(code, message, status) {
    super(message);
    this.name = 'ApiError';
    this.code = code || 'UNKNOWN';
    this.status = status || 0;
  }
}

// Error code -> message plus the action that fixes it.
const ERROR_TEXT = {
  NO_DATA: { text: 'No snapshot for that date', hint: 'Pick another date, or re-export the snapshot.' },
  INVALID_COMMAND: { text: 'Unknown command', hint: 'Only setPower / setMode / setThresholds / chargeInLowPrice are supported.' },
  INVALID_PAYLOAD: { text: 'Illegal command parameter', hint: 'Check the value against the contract.' },
  INVALID_PARAM: { text: 'Illegal query parameter', hint: 'points accepts 24 or 96 only; date must be YYYY-MM-DD.' },
  DEVICE_OFFLINE: { text: 'Device is off', hint: 'Power on first (setPower on), then switch mode.' },
  SOC_LIMIT: { text: 'SOC limit reached', hint: 'Battery full or empty, cannot charge or discharge further.' },
  INTERNAL: { text: 'Backend error', hint: 'Snapshot missing or unparsable, check PI_SNAPSHOT_DIR.' },
  TIMEOUT: { text: 'Request timeout', hint: 'The backend may be down, or the phone and computer are on different Wi-Fi networks.' },
  NETWORK: { text: 'Cannot reach the backend', hint: 'Check that API_BASE_URL is the computer LAN IP and that port 1881 is open.' },
  HTTP_ERROR: { text: 'HTTP request failed', hint: 'Check the backend log for the status code.' },
  UNKNOWN: { text: 'Unknown error', hint: '' },
};

export function describeError(error) {
  const code = (error && error.code) || 'UNKNOWN';
  const preset = ERROR_TEXT[code] || ERROR_TEXT.UNKNOWN;
  return {
    code,
    text: preset.text,
    hint: preset.hint,
    detail: (error && error.message) || '',
    status: (error && error.status) || 0,
  };
}

function buildQuery(query) {
  if (!query) return '';
  const parts = Object.entries(query)
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`);
  return parts.length ? `?${parts.join('&')}` : '';
}

// 所有请求的唯一入口
export async function request(path, { method = 'GET', query, body, baseUrl = API_BASE_URL } = {}) {
  const url = `${baseUrl}${path}${buildQuery(query)}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT);

  let res;
  let raw;
  try {
    res = await fetch(url, {
      method,
      signal: controller.signal,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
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

export const get = (path, query) => request(path, { query });

export const post = (path, body) => request(path, { method: 'POST', body });

export { API_BASE_URL, USE_MOCK };
