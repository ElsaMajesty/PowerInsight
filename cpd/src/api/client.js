export const BASE_URL = 'http://192.168.1.12:1880';

export const USE_MOCK = true;

const TIMEOUT = 8000;

async function request(path, options = {}) {
  const url = `${BASE_URL}${path}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT);
  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    const json = await res.json();
    if (!res.ok || json.result === 'error') {
      const err = new Error(json.message || `HTTP ${res.status}`);
      err.code = json.code || 'HTTP_ERROR';
      throw err;
    }
    return json;
  } finally {
    clearTimeout(timer);
  }
}

export function get(path, query) {
  const qs = query
    ? `?${Object.entries(query)
        .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
        .join('&')}`
    : '';
  return request(`${path}${qs}`);
}

export function post(path, body) {
  return request(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}
