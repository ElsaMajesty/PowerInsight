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

// 错误码 -> 中文提示 + 处理建议（答辩时能直接讲清楚每种失败）
const ERROR_TEXT = {
  NO_DATA: { text: '该日期没有快照数据', hint: '换一个日期，或让后端重新导出快照。' },
  INVALID_COMMAND: { text: '指令名不合法', hint: '只支持 setPower / setMode / setThresholds / chargeInLowPrice。' },
  INVALID_PAYLOAD: { text: '指令参数不合法', hint: '检查 value 的取值是否在契约允许范围内。' },
  INVALID_PARAM: { text: '查询参数不合法', hint: 'points 只允许 24 或 96，date 需为 YYYY-MM-DD。' },
  DEVICE_OFFLINE: { text: '设备已关机', hint: '先执行开机（setPower on）再切换模式。' },
  SOC_LIMIT: { text: 'SOC 已达边界', hint: '电量已满无法继续充电，或已空无法继续放电。' },
  INTERNAL: { text: '后端内部异常', hint: '快照文件缺失或解析失败，检查 PI_SNAPSHOT_DIR。' },
  TIMEOUT: { text: '请求超时', hint: '后端可能没启动，或手机与电脑不在同一 Wi-Fi。' },
  NETWORK: { text: '连不上后端', hint: '检查 API_BASE_URL 是否为电脑当前局域网 IP，以及 1880 端口是否放通。' },
  HTTP_ERROR: { text: 'HTTP 请求失败', hint: '看后端日志确认状态码。' },
  UNKNOWN: { text: '未知错误', hint: '' },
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
export async function request(path, { method = 'GET', query, body } = {}) {
  const url = `${API_BASE_URL}${path}${buildQuery(query)}`;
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
    if (e && e.name === 'AbortError') throw new ApiError('TIMEOUT', `请求超时（${REQUEST_TIMEOUT}ms）`, 0);
    throw new ApiError('NETWORK', (e && e.message) || '网络不可达', 0);
  } finally {
    clearTimeout(timer);
  }

  let json = null;
  try {
    json = raw ? JSON.parse(raw) : null;
  } catch (e) {
    throw new ApiError('HTTP_ERROR', `响应不是合法 JSON（HTTP ${res.status}）`, res.status);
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
