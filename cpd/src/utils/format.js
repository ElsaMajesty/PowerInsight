// 日期 / 数值格式化工具
// 全部按本地时区处理。之前用 toISOString().slice(0, 10) 会在凌晨 0–8 点取到前一天，
// 这里改成手动拼本地年月日。

export function toDateString(date = new Date()) {
  const y = date.getFullYear();
  const m = `${date.getMonth() + 1}`.padStart(2, '0');
  const d = `${date.getDate()}`.padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseDateString(str) {
  const [y, m, d] = String(str || '').split('-').map(Number);
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d);
}

// '2026-12-02' -> '12/02'
export function shortDate(str) {
  const s = String(str || '');
  return s.length === 10 ? `${s.slice(5, 7)}/${s.slice(8, 10)}` : s;
}

// ISO 时间 -> '12-03 09:58'
export function formatStamp(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  const mm = `${d.getMonth() + 1}`.padStart(2, '0');
  const dd = `${d.getDate()}`.padStart(2, '0');
  const hh = `${d.getHours()}`.padStart(2, '0');
  const mi = `${d.getMinutes()}`.padStart(2, '0');
  return `${mm}-${dd} ${hh}:${mi}`;
}

// 千分位 + 固定小数位，避免 43488.7 直接糊在屏幕上
export function num(value, digits = 0) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '—';
  const fixed = Number(value).toFixed(digits);
  const [int, dec] = fixed.split('.');
  const withSep = int.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return dec ? `${withSep}.${dec}` : withSep;
}

// 0.887 -> '88.7%'
export function percent(ratio, digits = 1) {
  if (ratio === null || ratio === undefined || Number.isNaN(Number(ratio))) return '—';
  return `${(Number(ratio) * 100).toFixed(digits)}%`;
}

export function clamp(v, min, max) {
  return Math.min(max, Math.max(min, v));
}