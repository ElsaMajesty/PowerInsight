/* PowerInsight Web app (Release v1.1)
 * Same-origin calls to the 24 data endpoints + 4 auth endpoints of server/app.py.
 * Charts are hand-drawn on canvas; no third-party libraries.
 * The four views mirror the four modules/ blocks: map / price / supply / forecast,
 * following the original analytics/ pages (supply-demand, weather & units, spot & node prices,
 * congestion, price forecast & similar days, load deviation, daily report).
 */
(() => {
  'use strict';

  const APP_VERSION = '1.1.0';

  const C = {
    bg: '#f4f7fc', card: '#ffffff', cardAlt: '#f3f6fb', border: '#e2e8f2',
    primary: '#2563eb', accent: '#f59e0b', good: '#10a37f', bad: '#e0453f',
    warn: '#e08a15', text: '#0f1b2e', dim: '#44506a', muted: '#7c879c',
    wind: '#0ea5e9', solar: '#f59e0b', hydro: '#0d9488', thermal: '#94a3b8', tie: '#c026d3',
  };

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const NAME_EN = {
    '榆林': 'Yulin', '延安': "Yan'an", '咸阳': 'Xianyang', '渭南': 'Weinan', '安康': 'Ankang',
    '宝鸡': 'Baoji', '汉中': 'Hanzhong', '商洛': 'Shangluo', '西安': "Xi'an", '铜川': 'Tongchuan',
    '陕北': 'Northern Shaanxi', '关中': 'Guanzhong', '陕南': 'Southern Shaanxi',
    '燃煤': 'Coal', '热电联产': 'CHP', '循环流化床': 'CFB', '燃气': 'Gas', '生物质': 'Biomass',
    '水电': 'Hydro', '风电': 'Wind', '光伏': 'Solar', '未到日': 'Not yet due', '缺数据': 'No actuals'
  };
  const PLACE_EN = {
    '丹江': "Danjiang",
    '凤翔': "Fengxiang",
    '咸阳': "Xianyang",
    '商洛': "Shangluo",
    '大荔': "Dali",
    '子长': "Zichang",
    '安康': "Ankang",
    '定边': "Dingbian",
    '宝鸡': "Baoji",
    '富县': "Fuxian",
    '府谷': "Fugu",
    '延安': "Yan'an",
    '彬长': "Binchang",
    '旬阳': "Xunyang",
    '榆林': "Yulin",
    '横山': "Hengshan",
    '汉中': "Hanzhong",
    '洛川': "Luochuan",
    '渭南': "Weinan",
    '灞桥': "Baqiao",
    '照金': "Zhaojin",
    '甘泉': "Ganquan",
    '略阳': "Lueyang",
    '神木': "Shenmu",
    '米脂': "Mizhi",
    '绥德': "Suide",
    '蒲城': "Pucheng",
    '蜀河': "Shuhe",
    '西安北': "Xi'an North",
    '西安南': "Xi'an South",
    '铜川': "Tongchuan",
    '锦界': "Jinjie",
    '长武': "Changwu",
    '靖边': "Jingbian",
    '韩城': "Hancheng",
    '麟游': "Linyou",
    '黄陵': "Huangling",
    '华电': "Huadian",
    '华能': "Huaneng",
    '国源': "Guoyuan", '国能': "Guoneng",
    '大唐': "Datang",
    '山东信发': "Shandong Xinfa",
    '陕投': "Shaanxi Inv.",
    '京能': "Beijing Energy",
    '有色': "Nonferrous"
  };
  const TR = {
    ...NAME_EN, ...PLACE_EN,
    '乾县': 'Qianxian', '云谷': 'Yungu', '沙当': 'Shadang', '营盘': 'Yingpan', '方城': 'Fangcheng',
    '断面': ' section', '双回': ' double-circuit', '下网': ' draw-down', '上网': ' injection',
    '主变': ' main transformer', '主网': ' main grid', '线': ' line',
    '素当': 'Sudang', '万泉': 'Wanquan', '西庄': 'Xizhuang', '倒送': ' reverse flow',
    '工业': 'Industrial', '冶炼': 'Smelting', '商业': 'Commercial', '酒店': 'Hotel', '光伏': 'PV', '水务': 'Water utility',
  };
  const TR_KEYS = Object.keys(TR).sort((a, b) => b.length - a.length);
  const en = (v) => {
    if (!v) return '';
    const str = String(v);
    if (NAME_EN[str]) return NAME_EN[str];
    if (!/[\u4e00-\u9fa5]/.test(str)) return str;
    const bare = str.replace(/市$/, '');
    if (NAME_EN[bare]) return NAME_EN[bare];
    let out = str;
    TR_KEYS.forEach((k) => { out = out.split(k).join(TR[k]); });
    return out.replace(/变/g, '').replace(/\s+/g, ' ').trim();
  };

  const CAT_LABEL = { '全部类型': 'All', '新能源': 'Renewables', '火电': 'Thermal' };

  const state = {
    token: localStorage.getItem('pi_token') || '',
    user: null, date: '', dates: [], health: null, view: 'map', mapNode: null,
    price: { category: '全部类型', points: 96 },
    supply: { dataType: '日前', element: 'temperature' },
    forecast: { horizon: 'multi', idx: 0, runDate: '' },
  };

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));

  const num = (v, d = 0) => {
    const n = Number(v);
    if (!Number.isFinite(n)) return '—';
    return n.toLocaleString('zh-CN', { minimumFractionDigits: d, maximumFractionDigits: d });
  };

  const timeLabels = (n) => Array.from({ length: n }, (_, k) => {
    const total = Math.round((1440 / n) * (k + 1));
    return total >= 1440 ? '24:00' : `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
  });

  const ERROR_TEXT = {
    NO_DATA: 'No data for this date', AUTH_FAILED: 'Incorrect username or password', AUTH_REQUIRED: 'Not signed in, or the session has expired',
    USER_EXISTS: 'This username is already taken', ACCOUNT_DISABLED: 'This account has been disabled', REGISTER_CLOSED: 'Registration is disabled on this host',
    INVALID_PARAM: 'Invalid parameters', NETWORK: 'Cannot reach the data service', TIMEOUT: 'Request timed out',
  };

  class ApiErr extends Error {
    constructor(payload) {
      const err = (payload && payload.error) || {};
      super(err.message || 'Request failed');
      this.code = err.code || 'UNKNOWN';
      this.status = (payload && payload.status) || 0;
    }
  }

  const dataCache = new Map();
  function cachedData(path, params) {
    const key = path + JSON.stringify(params);
    const previous = dataCache.get(key);
    if (previous && Date.now() - previous.time < 120000) return previous.request;
    if (dataCache.size >= 48) dataCache.delete(dataCache.keys().next().value);
    const entry = { time: Date.now(), request: api(path, params) };
    dataCache.set(key, entry);
    entry.request.catch(() => { if (dataCache.get(key) === entry) dataCache.delete(key); });
    return entry.request;
  }

  async function api(path, params) {
    const qs = params
      ? '?' + Object.entries(params)
        .filter(([, v]) => v !== undefined && v !== null && v !== '')
        .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&')
      : '';
    let res;
    const previousToken = state.token;
    try {
      res = await fetch(path + qs, { headers: previousToken ? { Authorization: 'Bearer ' + previousToken } : {} });
    } catch (e) {
      throw new ApiErr({ error: { code: 'NETWORK', message: 'Cannot reach the data service - check that python3 server/app.py is running' } });
    }
    let json = null;
    try {
      json = await res.json();
    } catch (e) {
      throw new ApiErr({ error: { code: 'BAD_JSON', message: `Response is not JSON (HTTP ${res.status})` }, status: res.status });
    }
    if (!res.ok || json.success === false) {
      const err = new ApiErr(json);
      err.status = res.status;
      if (previousToken === state.token && (err.code === 'AUTH_REQUIRED' || res.status === 401) && err.code !== 'AUTH_FAILED') forceLogout();
      throw err;
    }
    return json;
  }

  async function apiPost(path, body) {
    let res;
    try {
      res = await fetch(path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(state.token ? { Authorization: `Bearer ${state.token}` } : {}) },
        body: JSON.stringify(body || {}),
      });
    } catch (e) {
      throw new ApiErr({ error: { code: 'NETWORK', message: 'Cannot reach the data service' } });
    }
    const json = await res.json().catch(() => ({}));
    if (!res.ok || json.success === false) {
      const err = new ApiErr(json);
      err.status = res.status;
      throw err;
    }
    return json;
  }

  // ------------------------------------------------------------ shared helpers
  const notice = (text, isErr) => `<div class="notice${isErr ? ' err' : ''}">${esc(text)}</div>`;

  const kpi = (label, value, unit, tone) => `<div class="kpi"><div class="kpi-label">${esc(label)}</div>
    <div class="kpi-value"${tone ? ` style="color:${tone}"` : ''}>${value}${unit ? `<span class="kpi-unit">${esc(unit)}</span>` : ''}</div></div>`;

  const card = (title, sub, body, extra) => `<section class="card">
    <div class="card-head"><div><div class="card-title">${esc(title)}</div>
    ${sub ? `<div class="card-sub">${esc(sub)}</div>` : ''}</div>${extra || ''}</div>${body}</section>`;

  const table = (headers, rows, opts) => {
    const o = opts || {};
    return `<div class="table-wrap"${o.max ? ` style="max-height:${o.max}px"` : ''}>
      <table class="table"><thead><tr>${headers.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead>
      <tbody>${rows.map((r) => `<tr>${r.map((c, i) => (i === 0 ? `<td>${c}</td>` : `<td class="num">${c}</td>`)).join('')}</tr>`).join('')}</tbody></table></div>`;
  };

  const seg = (key, items, current) => `<div class="seg" data-seg="${key}">${items.map((it) => `<button data-val="${esc(it.key)}"
    class="${String(it.key) === String(current) ? 'is-on' : ''}">${esc(it.label)}</button>`).join('')}</div>`;

  function barList(items, opts) {
    const o = opts || {};
    const max = Math.max(...items.map((it) => Math.abs(Number(it.value) || 0)), 1e-6);
    return `<div class="bars">${items.map((it) => {
      const w = Math.round((Math.abs(Number(it.value) || 0) / max) * 100);
      return `<div class="bar-row"><span class="bar-label" title="${esc(it.label)}">${esc(it.label)}</span>
        <span class="bar-track"><i style="width:${w}%;background:${it.color || o.color || C.primary}"></i></span>
        <b class="bar-val">${num(it.value, o.decimals || 0)}${o.unit || ''}</b></div>`;
    }).join('')}</div>`;
  }

  // ------------------------------------------------------------ charts
  function setupCanvas(canvas, height) {
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.parentElement.clientWidth || 600;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${height}px`;
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx, w, h: height };
  }

  function chart(canvas, opts) {
    canvas._opts = opts;
    const draw = () => {
      const o = canvas._opts;
      if (!o) return;
      const height = o.height || 180;
      const { ctx, w, h } = setupCanvas(canvas, height);
      ctx.clearRect(0, 0, w, h);
      const padL = 54; const padR = 14; const padT = 14; const padB = 24;
      const series = (o.series || []).filter((s) => s && !s.hidden && Array.isArray(s.data) && s.data.length);
      const count = (o.labels && o.labels.length) || series.reduce((m, s) => Math.max(m, s.data.length), 0);
      if (!count || !series.length) {
        ctx.fillStyle = C.muted; ctx.font = '12px -apple-system, sans-serif'; ctx.textAlign = 'center';
        ctx.fillText(o.emptyText || 'No data', w / 2, h / 2);
        canvas._scale = null;
        return;
      }
      const values = [];
      if (o.stack) {
        const acc = new Array(count).fill(0);
        series.forEach((s) => s.data.forEach((v, i) => { acc[i] += Number(v) || 0; }));
        acc.forEach((v) => values.push(v));
      } else {
        series.forEach((s) => s.data.forEach((v) => Number.isFinite(v) && values.push(v)));
      }
      let min = o.stack ? 0 : Math.min(...values);
      let max = Math.max(...values);
      if (o.zeroBased) min = Math.min(0, min);
      if (min === max) { min -= 1; max += 1; }
      const span = max - min;
      min -= span * 0.06; max += span * 0.06;

      const X = (i) => padL + (count === 1 ? 0 : (i / (count - 1)) * (w - padL - padR));
      const Y = (v) => padT + (1 - (v - min) / (max - min)) * (h - padT - padB);

      ctx.strokeStyle = C.border; ctx.lineWidth = 1;
      ctx.fillStyle = C.muted; ctx.font = '10px -apple-system, sans-serif';
      ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
      for (let i = 0; i <= 4; i += 1) {
        const y = Y(min + ((max - min) * i) / 4);
        ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(w - padR, y); ctx.stroke();
        ctx.fillText(num(min + ((max - min) * i) / 4, Math.abs(max - min) < 10 ? 1 : 0), padL - 8, y);
      }

      if (!o.stack && min < 0 && max > 0) {
        ctx.beginPath(); ctx.strokeStyle = 'rgba(148,163,184,0.85)'; ctx.setLineDash([3, 3]);
        ctx.moveTo(padL, Y(0)); ctx.lineTo(w - padR, Y(0)); ctx.stroke(); ctx.setLineDash([]);
      }

      if (o.stack) {
        const base = new Array(count).fill(0);
        series.forEach((s) => {
          ctx.beginPath();
          s.data.forEach((v, i) => {
            const y = Y(base[i] + (Number(v) || 0));
            if (i === 0) ctx.moveTo(X(i), y); else ctx.lineTo(X(i), y);
          });
          for (let i = count - 1; i >= 0; i -= 1) ctx.lineTo(X(i), Y(base[i]));
          ctx.closePath();
          ctx.fillStyle = s.color; ctx.globalAlpha = 0.85; ctx.fill(); ctx.globalAlpha = 1;
          for (let i = 0; i < count; i += 1) base[i] += Number(s.data[i]) || 0;
        });
      } else if (o.bars) {
        const slot = (w - padL - padR) / Math.max(1, count);
        const bw = Math.max(2, slot * 0.62);
        const zeroY = Y(Math.max(min, Math.min(max, 0)));
        series.forEach((s, si) => {
          s.data.forEach((v, i) => {
            if (!Number.isFinite(v)) return;
            const x = X(i) - bw / 2 + (si ? (bw / (series.length + 1)) * si : 0);
            const y = Y(v);
            ctx.fillStyle = s.color || C.primary;
            const top = Math.min(y, zeroY); const hh = Math.max(1, Math.abs(zeroY - y));
            ctx.fillRect(x, top, series.length > 1 ? bw / series.length : bw, hh);
          });
        });
      } else {
        series.forEach((s) => {
          ctx.beginPath();
          s.data.forEach((v, i) => {
            if (!Number.isFinite(v)) return;
            if (i === 0) ctx.moveTo(X(i), Y(v)); else ctx.lineTo(X(i), Y(v));
          });
          ctx.strokeStyle = s.color || C.primary;
          ctx.lineWidth = s.width || 1.8;
          ctx.lineJoin = 'round';
          if (s.dashed) ctx.setLineDash([4, 3]);
          ctx.stroke();
          ctx.setLineDash([]);
          if (series.length === 1 && o.fill !== false) {
            ctx.lineTo(X(s.data.length - 1), Y(Math.max(min, 0)));
            ctx.lineTo(X(0), Y(Math.max(min, 0)));
            ctx.closePath();
            const grad = ctx.createLinearGradient(0, padT, 0, h - padB);
            grad.addColorStop(0, `${(s.color || C.primary)}44`);
            grad.addColorStop(1, 'rgba(0,0,0,0)');
            ctx.fillStyle = grad; ctx.fill();
          }
        });
      }

      const labels = (o.labels && o.labels.length) ? o.labels : timeLabels(count);
      const ticks = Math.min(7, labels.length);
      ctx.fillStyle = C.muted; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      for (let i = 0; i < ticks; i += 1) {
        const idx = Math.round((i / (ticks - 1 || 1)) * (labels.length - 1));
        ctx.fillText(labels[idx], Math.min(Math.max(X(idx), padL + 12), w - padR - 12), h - padB + 6);
      }

      canvas._scale = { X, Y, count, series, labels, padL, padR, padT, padB, w, h, stack: !!o.stack };
    };
    draw();
    if (canvas._ro) canvas._ro.disconnect();
    canvas._ro = new ResizeObserver(() => draw());
    canvas._ro.observe(canvas.parentElement);
    return draw;
  }

  const tip = $('#tooltip');

  function bindTip(canvas) {
    function updateTip(e) {
      const sc = canvas._scale;
      if (!sc) return;
      const rect = canvas.getBoundingClientRect();
      const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left - sc.padL) / (sc.w - sc.padL - sc.padR)));
      const idx = Math.round(ratio * (sc.count - 1));
      const label = (sc.labels && sc.labels[idx]) || `#${idx + 1}`;
      const rows = sc.series.map((s) => (Number.isFinite(s.data[idx])
        ? `<div class="t-row"><span><i style="background:${s.color || C.primary}"></i>${esc(s.label || '')}</span><b>${num(s.data[idx], 1)}</b></div>`
        : '')).join('');
      if (!rows) { tip.hidden = true; return; }
      const content = '<strong>' + esc(label) + '</strong>' + rows;
      if (tip._content !== content) { tip.innerHTML = content; tip._content = content; }
      tip.hidden = false;
      const left = e.clientX + (e.clientX > innerWidth * 0.63 ? -tip.offsetWidth - 14 : 14);
      const top = e.clientY - 18;
      tip.style.left = Math.max(5, Math.min(innerWidth - tip.offsetWidth - 5, left)) + 'px';
      tip.style.top = Math.max(5, Math.min(innerHeight - tip.offsetHeight - 5, top)) + 'px';
    }
    canvas.addEventListener('pointermove', updateTip);
    canvas.addEventListener('pointerdown', updateTip);
    canvas.addEventListener('pointerleave', () => { tip.hidden = true; });
  }

  function legendHTML(series) {
    return `<div class="legend">${series.filter((s) => s.label).map((s) => `<button data-i="${series.indexOf(s)}"
      class="${s.hidden ? 'off' : ''}"><i style="background:${s.color || C.primary}"></i>${esc(s.label)}</button>`).join('')}</div>`;
  }

  function bindLegend(el, canvas) {
    if (!el) return;
    el.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-i]');
      if (!b) return;
      const s = canvas._opts.series[Number(b.dataset.i)];
      s.hidden = !s.hidden;
      b.classList.toggle('off', s.hidden);
      chart(canvas, canvas._opts);
    });
  }

  function donut(canvas, items, opts) {
    const o = opts || {};
    const height = o.height || 200;
    const draw = () => {
      const { ctx, w, h } = setupCanvas(canvas, height);
      ctx.clearRect(0, 0, w, h);
      const total = items.reduce((s, it) => s + (Number(it.value) || 0), 0);
      if (!total) {
        ctx.fillStyle = C.muted; ctx.font = '12px -apple-system, sans-serif'; ctx.textAlign = 'center';
        ctx.fillText('No data', w / 2, h / 2);
        return;
      }
      const cx = h / 2 + 6; const cy = h / 2;
      const rOut = Math.min(h / 2 - 10, 78); const rIn = rOut - 14;
      let a = -Math.PI / 2;
      items.forEach((it) => {
        const v = Number(it.value) || 0;
        const sweep = (v / total) * Math.PI * 2;
        if (v > 0 && sweep > 0.001) {
          ctx.beginPath();
          ctx.arc(cx, cy, rOut, a, a + sweep, false);
          ctx.arc(cx, cy, rIn, a + sweep, a, true);
          ctx.closePath();
          ctx.fillStyle = it.color || C.primary;
          ctx.fill();
        }
        a += sweep;
      });
      ctx.fillStyle = C.text; ctx.font = '600 15px -apple-system, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(o.centerLabel || '', cx, cy - 6);
      ctx.fillStyle = C.muted; ctx.font = '10px -apple-system, sans-serif';
      ctx.fillText(o.centerSub || '', cx, cy + 12);

      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      let ly = 22;
      items.forEach((it) => {
        ctx.fillStyle = it.color || C.primary; ctx.fillRect(cx + rOut + 16, ly - 4, 8, 8);
        ctx.fillStyle = C.dim; ctx.font = '11px -apple-system, sans-serif';
        const share = ((Number(it.value) || 0) / total) * 100;
        ctx.fillText(`${it.label} ${num(share, 1)}%`, cx + rOut + 30, ly);
        ly += 19;
      });
    };
    draw();
    if (canvas._ro) canvas._ro.disconnect();
    canvas._ro = new ResizeObserver(() => draw());
    canvas._ro.observe(canvas.parentElement);
  }

  function heatColor(t) {
    const stops = [[219, 234, 254], [96, 165, 250], [251, 191, 36], [239, 68, 68]];
    const p = Math.max(0, Math.min(1, t)) * (stops.length - 1);
    const i = Math.min(stops.length - 2, Math.floor(p));
    const f = p - i;
    const mix = stops[i].map((v, k) => Math.round(v + (stops[i + 1][k] - v) * f));
    return `rgb(${mix[0]},${mix[1]},${mix[2]})`;
  }

  function heat(canvas, opts) {
    const o = opts;
    const draw = () => {
      const height = o.height || 300;
      const { ctx, w, h } = setupCanvas(canvas, height);
      ctx.clearRect(0, 0, w, h);
      const rows = o.rowLabels;
      const cols = o.colCount;
      if (!rows.length || !cols) {
        ctx.fillStyle = C.muted; ctx.font = '12px -apple-system, sans-serif'; ctx.textAlign = 'center';
        ctx.fillText('No data', w / 2, h / 2);
        return;
      }
      const padL = 66; const padT = 6; const padB = 18; const padR = 8;
      const cw = (w - padL - padR) / cols;
      const ch = (h - padT - padB) / rows.length;
      const flat = [];
      o.values.forEach((row) => row.forEach((v) => { if (Number.isFinite(v)) flat.push(v); }));
      flat.sort((a, b) => a - b);
      const lo = flat.length ? flat[Math.floor(flat.length * 0.02)] : 0;
      const hi = flat.length ? flat[Math.floor(flat.length * 0.98)] : 1;
      o.values.forEach((row, r) => {
        row.forEach((v, c) => {
          ctx.fillStyle = Number.isFinite(v) ? heatColor((v - lo) / (hi - lo || 1)) : '#f3f6fb';
          ctx.fillRect(padL + c * cw, padT + r * ch, Math.ceil(cw), Math.max(1, Math.ceil(ch) - 0.6));
        });
      });
      ctx.fillStyle = C.muted; ctx.font = '10px -apple-system, sans-serif';
      ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
      const step = Math.max(1, Math.ceil(rows.length / 14));
      rows.forEach((name, r) => {
        if (r % step) return;
        ctx.fillText(name, padL - 6, padT + r * ch + ch / 2);
      });
      ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      const tick = Math.max(1, Math.floor(cols / 8));
      for (let c = 0; c < cols; c += tick) {
        const label = (o.colLabels && o.colLabels[c]) || String(c + 1);
        ctx.fillText(label, padL + c * cw + cw / 2, h - padB + 4);
      }
      canvas._heat = { padL, padT, cw, ch, rows, cols, values: o.values };
    };
    draw();
    if (canvas._ro) canvas._ro.disconnect();
    canvas._ro = new ResizeObserver(() => draw());
    canvas._ro.observe(canvas.parentElement);

    canvas.onmousemove = (e) => {
      const g = canvas._heat;
      if (!g) return;
      const rect = canvas.getBoundingClientRect();
      const c = Math.floor((e.clientX - rect.left - g.padL) / g.cw);
      const r = Math.floor((e.clientY - rect.top - g.padT) / g.ch);
      if (c < 0 || r < 0 || c >= g.cols || r >= g.rows.length) { tip.hidden = true; return; }
      const v = g.values[r] ? g.values[r][c] : null;
      tip.innerHTML = `<div style="color:${C.muted};margin-bottom:3px">${esc(g.rows[r])} · point ${c + 1}</div>
        <div class="t-row"><span>Value</span><b>${num(v, 1)}${o.unit || ''}</b></div>`;
      tip.hidden = false;
      tip.style.left = `${e.clientX}px`;
      tip.style.top = `${e.clientY - 8}px`;
    };
    canvas.onmouseleave = () => { tip.hidden = true; };
  }

  let boundaryRequest;
  function loadBoundary() {
    if (!boundaryRequest) boundaryRequest = fetch('shaanxi.json').then(response => {
      if (!response.ok) throw new Error('Shaanxi boundary could not be loaded.');
      return response.json();
    }).catch(error => { boundaryRequest = null; throw error; });
    return boundaryRequest;
  }

  function provinceProjection(w, h) {
    const scale = Math.min((w - 24) / 6.1, (h - 28) / 8.2);
    return {
      X: lng => w / 2 + (lng - 108.5) * scale * 0.85,
      Y: lat => h / 2 - (lat - 35.45) * scale,
    };
  }

  function provincePath(ctx, shape, X, Y) {
    ctx.beginPath();
    for (const polygon of shape.coordinates) for (const ring of polygon) {
      ring.forEach(([lng, lat], i) => i ? ctx.lineTo(X(lng), Y(lat)) : ctx.moveTo(X(lng), Y(lat)));
      ctx.closePath();
    }
  }

  const mapBands = [
    { latitude: 40, color: '#d5eafa', label: 'Northern Shaanxi' },
    { latitude: 35.6, color: '#f9eac9', label: 'Guanzhong' },
    { latitude: 34.05, color: '#d5efdf', label: 'Southern Shaanxi' },
  ];

  function drawMap(canvas, shape, nodes, selectedName, onPick) {
    const height = 320;
    const draw = () => {
      const { ctx, w, h } = setupCanvas(canvas, height);
      ctx.clearRect(0, 0, w, h);
      const { X, Y } = provinceProjection(w, h);
      ctx.fillStyle = '#f1f7fd'; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#dce9f4'; ctx.lineWidth = 0.75;
      ctx.beginPath();
      for (let x = 0; x < w; x += 24) { ctx.moveTo(x, 0); ctx.lineTo(x, h); }
      for (let y = 0; y < h; y += 24) { ctx.moveTo(0, y); ctx.lineTo(w, y); }
      ctx.stroke();
      ctx.save();
      provincePath(ctx, shape, X, Y);
      ctx.clip('evenodd');
      mapBands.forEach(({ latitude, color }, index) => {
        const top = Math.max(0, Y(latitude));
        const bottom = mapBands[index + 1] ? Y(mapBands[index + 1].latitude) : h;
        ctx.fillStyle = color; ctx.fillRect(0, top, w, bottom - top);
      });
      ctx.restore();
      ctx.strokeStyle = '#5277AD'; ctx.lineWidth = 1.3; ctx.stroke();
      const boxes = [];
      const topNames = new Set(nodes.slice().sort((a, b) => (Number(b.avg_price) || 0) - (Number(a.avg_price) || 0)).slice(0, 5).map((n) => n.name));
      nodes.forEach((n) => {
        const avg = Number(n.avg_price) || 0;
        const color = avg >= 400 ? C.bad : avg >= 280 ? C.accent : C.primary;
        const on = n.name === selectedName;
        ctx.beginPath(); ctx.arc(X(n.lng), Y(n.lat), on ? 6.5 : 4, 0, Math.PI * 2);
        ctx.fillStyle = color; ctx.fill();
        if (n.congested) {
          ctx.beginPath(); ctx.arc(X(n.lng), Y(n.lat), on ? 11 : 8.5, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(224,69,63,.7)'; ctx.lineWidth = 1.4; ctx.stroke();
        }
        if (!on && topNames.has(n.name)) {
          const text = en(n.name);
          ctx.font = `${on ? '600 ' : ''}11px -apple-system, sans-serif`;
          const tw = ctx.measureText(text).width;
          let lx = X(n.lng) + 9;
          let ly = Y(n.lat) + 4;
          const hits = (bx, by) => boxes.some((b) => bx < b.x + b.w + 3 && bx + tw > b.x - 3 && by - 10 < b.y + 3 && by > b.y - 12);
          let guard = 0;
          while (hits(lx, ly) && guard < 6) { ly -= 13; guard += 1; }
          lx = Math.min(lx, w - tw - 4);
          ly = Math.max(ly, 12);
          boxes.push({ x: lx, y: ly, w: tw });
          ctx.fillStyle = on ? C.text : C.dim;
          ctx.fillText(text, lx, ly);
        }
      });
      const selected = nodes.find(node => node.name === selectedName);
      if (selected) {
        const x = X(selected.lng), y = Y(selected.lat);
        const left = Math.max(5, Math.min(w - 155, x > w / 2 ? x - 157 : x + 12));
        const top = Math.max(5, Math.min(h - 41, y - 40));
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(left + 74, top + 34);
        ctx.strokeStyle = '#6388aa'; ctx.stroke();
        ctx.beginPath(); ctx.roundRect(left, top, 149, 35, 8);
        ctx.fillStyle = '#fafdffee'; ctx.fill();
        ctx.strokeStyle = '#adc5df'; ctx.stroke();
        ctx.fillStyle = '#173456'; ctx.font = 'bold 10px system-ui';
        ctx.fillText(en(selected.name), left + 7, top + 13, 136);
        ctx.fillStyle = '#466587'; ctx.font = '10px system-ui';
        ctx.fillText([en(selected.city), en(selected.region)].filter(Boolean).join(' · '), left + 7, top + 27, 136);
      }
      canvas._map = { X, Y, nodes };
    };
    draw();
    if (canvas._ro) canvas._ro.disconnect();
    canvas._ro = new ResizeObserver(draw);
    canvas._ro.observe(canvas.parentElement);
    canvas.onclick = (e) => {
      const g = canvas._map;
      if (!g || !onPick) return;
      const rect = canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left; const my = e.clientY - rect.top;
      let best = null; let bestD = 1e9;
      g.nodes.forEach((n) => {
        const d = Math.hypot(g.X(n.lng) - mx, g.Y(n.lat) - my);
        if (d < bestD) { bestD = d; best = n; }
      });
      if (best && bestD < 22) onPick(best.name);
    };
  }

  // ------------------------------------------------------------ map view
  const shanghaiStamp = () => new Date(Date.now() + 8 * 3600000).toISOString().slice(0,16);
  const latestCompletedDay = () => {
    const stamp = shanghaiStamp();
    if (stamp.slice(11) >= '00:15') return stamp.slice(0,10);
    return new Date(Date.parse(stamp.slice(0,10)) - 86400000).toISOString().slice(0,10);
  };
  const dashboardDates = () => state.dates.filter(date => state.showFuture || date <= latestCompletedDay());

  const completeDay = (date) => state.showFuture || date < shanghaiStamp().slice(0,10);
  const timeCount = (date, points = 96) => {
    const stamp = shanghaiStamp();
    if (state.showFuture || date < stamp.slice(0, 10)) return points;
    if (date > stamp.slice(0, 10)) return 0;
    return Math.floor((Number(stamp.slice(11,13)) * 60 + Number(stamp.slice(14))) * points / 1440);
  };

  async function viewMap(root) {
    const date = state.date;
    const stamp = shanghaiStamp();
    const today = stamp.slice(0, 10);
    const maxPoint = state.showFuture || date < today ? 95 :
      Math.max(0, Math.floor((Number(stamp.slice(11,13))*60 + Number(stamp.slice(14))) / 15) - 1);
    const visibleCount = maxPoint + 1;
    const [ov, nd, heatData, shape, history] = await Promise.all([

      cachedData('/api/map/overview', { date }),
      cachedData('/api/map/nodes', { date }),
      cachedData('/api/node/heat', { date }),
      loadBoundary(),
      cachedData('/api/map/history', { date }),
    ]);
    if (!root.isConnected) return;
    const mode = state.mapMode || 'prices';
    const market = history.hasRealTime === false ? 'da' : state.mapMarket || 'da';
    const point = Math.min(state.mapPoint ?? maxPoint, maxPoint);
    const controls = seg('mapMode', [{ key: 'prices', label: 'Node prices' }, { key: 'units', label: 'Unit status' }], mode);
    const clock = '<label class="map-clock">' + esc(history.timeAxis[point]) +
      '<input id="mapTime" aria-label="Map time" type="range" min="0" max="' + maxPoint + '" value="' + point + '" /></label>';
    const onControls = (event) => {
      const control = event.target.closest('.seg button');
      if (control?.parentElement.dataset.seg === 'mapMode') state.mapMode = control.dataset.val;
      else if (control?.parentElement.dataset.seg === 'mapMarket') state.mapMarket = control.dataset.val;
      else if (event.target.id === 'mapCongestion') state.mapCongestion = !state.mapCongestion;
      else return;
      render();
    };
    root.addEventListener('click', onControls);
    const bindClock = () => $('#mapTime', root).addEventListener('change', (event) => {
      state.mapPoint = Number(event.target.value);
      render();
    });
    if (mode === 'units') {
      const units = history.units || [];
      const running = units.filter(unit => unit.status[point] === '开机').length;
      root.innerHTML = controls + clock + card('Unit status', history.units ? running + ' online · ' + units.length + ' units' : 'Unit snapshots are unavailable for this date.',
        table(['Plant', 'Unit', 'City', 'Capacity (MW)', 'Current status'],
          units.map(unit => [esc(en(unit.plant)), esc(en(unit.unitName)), esc(en(unit.city)), num(unit.capacity, 0),
            esc(({ '开机': 'Online', '停机': 'Offline' })[unit.status[point]] || unit.status[point] || '—')])));
      bindClock();
      return;
    }
    const prices = new Map(history.nodes.map(node => [node.name, node]));
    const nodes = (nd.nodes || []).filter(node => !state.mapCongestion || prices.get(node.name)?.congested).map(node => {
      const values = (prices.get(node.name)?.[market] || []).slice(0, visibleCount).filter(Number.isFinite);
      return { ...node, avg_price: values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null,
        max_price: values.length ? Math.max(...values) : null, min_price: values.length ? Math.min(...values) : null };
    });
    const mapNodes = nodes.map(node => ({ ...node, congested: prices.get(node.name)?.congested,
      avg_price: prices.get(node.name)?.[market][point] }));
    const marketOptions = [{ key: 'da', label: 'Day-ahead' }];
    if (history.hasRealTime !== false) marketOptions.push({ key: 'rt', label: 'Real-time' });
    const mapControls = controls + '<div class="seg-row">' + seg('mapMarket', marketOptions, market) +
      '<button id="mapCongestion" class="ghost" aria-pressed="' + Boolean(state.mapCongestion) + '">Congested only</button></div>' + clock;
    if (!state.mapNode || !nodes.some((n) => n.name === state.mapNode)) {
      state.mapNode = nodes.length ? nodes[0].name : null;
    }
    const values = (prices.get(state.mapNode)?.[market] || []).slice(0, visibleCount);
    const o = ov.overview || {};
    const cur = nodes.find((n) => n.name === state.mapNode) || {};
    const blocked = nodes.filter((n) => n.congested).length;

    root.innerHTML = mapControls + `
      <div class="kpis">
        ${kpi('Units', num(o.totalUnits), ' units')}
        ${kpi('Installed capacity', num(o.totalCapacityMw), 'MW')}
        ${kpi('Units online', history.units?.length ? num(history.units.filter(unit => unit.status[point] === '开机').length / history.units.length * 100, 1) : '—', '%', C.good)}
        ${kpi('Avg node price', num(cur.avg_price || o.avgPrice, 1), 'CNY/MWh')}
        ${kpi('Congested nodes', `${num(blocked)} / ${nodes.length}`, '', C.accent)}
      </div>

      <div class="split">
        ${card('Node map', 'Shaanxi substations · select a node to see its price curve', `
          <div class="chart-box"><canvas id="mapCanvas"></canvas></div>
          <div class="map-legend">${mapBands.map(band => '<span><i style="background:' + band.color + '"></i>' + band.label + '</span>').join('')}</div>
          <div class="map-legend"><span><i style="background:${C.primary}"></i>&lt; 280</span>
            <span><i style="background:${C.accent}"></i>280–400</span>
            <span><i style="background:${C.bad}"></i>≥ 400</span>
            <span><i class="ring"></i>red ring = congested</span></div><p class="hint">Regional shading is approximate.</p>`)}
        ${card(en(state.mapNode) || 'Node curve', `${esc(en(cur.city))} · ${esc(en(cur.region))} · ${esc(cur.voltage || '')}`, `
          <div class="chart-box"><canvas id="nodeCanvas"></canvas></div>
          <div class="rows">
            <div class="row"><span class="row-label">High through selected range</span><span class="row-value">${num(cur.max_price, 1)} CNY/MWh</span></div>
            <div class="row"><span class="row-label">Low through selected range</span><span class="row-value">${num(cur.min_price, 1)} CNY/MWh</span></div>
            <div class="row"><span class="row-label">Average through selected range</span><span class="row-value">${num(cur.avg_price, 1)} CNY/MWh</span></div>
            <div class="row"><span class="row-label">Congestion</span><span class="row-value">${cur.congested ? 'Congested' : 'Normal'}</span></div>
          </div>`)}
      </div>

      ${card('Node price heatmap · node × time', '37 nodes sorted by average price; warmer means more expensive', `
        <div class="chart-box"><canvas id="heatCanvas"></canvas></div>`)}

      <div class="split">
        ${card('Units by city', 'Unit count', `
          ${barList((ov.cities || []).map((c) => ({ label: en(c.city), value: c.units })), { unit: '' })}
          <div class="card-sub" style="margin-top:8px" ${visibleCount < 96 ? 'hidden' : ''}>Online rate: ${(ov.cities || []).map((c) => `${esc(en(c.city))} ${num(c.open_rate, 1)}%`).join(' · ')}</div>`)}
        ${card('Capacity by unit type', 'Share of installed capacity', `<div class="chart-box"><canvas id="typeDonut"></canvas></div>`)}
      </div>

      ${card('Capacity and online units by group', 'Sorted by installed capacity, MW', `
        ${barList((ov.groups || []).map((g) => ({ label: en(g.grp), value: g.capacity_mw, color: C.good })), { unit: ' MW' })}`)}

      ${card('Node list', 'Sorted by daily average; click a row to switch the chart', `
        ${table(['Node', 'Region', 'Voltage', 'Average', 'High', 'Low', 'Status'],
    nodes.map((n) => [
      `<button class="link" data-node="${esc(n.name)}">${esc(en(n.name))}</button>`,
      `${esc(en(n.city))} ${esc(en(n.region))}`, esc(n.voltage || ''),
      num(n.avg_price, 1), num(n.max_price, 1), num(n.min_price, 1),
      n.congested ? '<span class="badge">Congested</span>' : '—',
    ]), { max: 420 })}`)}
    `;

    drawMap($('#mapCanvas', root), shape, mapNodes, state.mapNode, (name) => {
      state.mapNode = name;
      render();
    });

    const nodeCanvas = $('#nodeCanvas', root);
    chart(nodeCanvas, {
      series: [{ label: en(state.mapNode) || '', color: C.primary, data: values }],
      labels: history.timeAxis.slice(0, visibleCount),
      height: 208,
      zeroBased: true,
    });
    bindTip(nodeCanvas);
    bindClock();

    heat($('#heatCanvas', root), {
      rowLabels: (heatData.nodes || []).map(en),
      colCount: Math.min(visibleCount, heatData.times?.length || 0),
      colLabels: heatData.times?.slice(0, visibleCount),
      values: (heatData.grid || []).map(row => row.slice(0, visibleCount)),
      height: 340,
      unit: ' CNY/MWh',
    });

    donut($('#typeDonut', root), (ov.types || []).map((t, i) => ({
      label: en(t.unit_type || t.typ || t.type || t.name) || 'Other',
      value: t.capacity_mw || t.capacityMw || 0,
      color: [C.primary, C.accent, C.good, C.tie, C.wind][i % 5],
    })), { height: 190, centerLabel: num(o.totalCapacityMw), centerSub: 'MW' });

    root.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-node]');
      if (b) {
        state.mapNode = b.dataset.node;
        render();
      }
    });
  }

  // ------------------------------------------------------------ price view
  async function viewPrice(root) {
    const date = state.date;
    const month = date.slice(0, 7);
    const [sp, spread, heatData, trade, coal] = await Promise.all([
      api('/api/price/spot', { date, points: state.price.points }),
      api('/api/price/spread', { date }),
      api('/api/node/heat', { date }),
      api('/api/price/trade', { month }),
      api('/api/month/coal', { month }),
    ]);
    if (!root.isConnected) return;
    const fullDay = completeDay(date);
    const fullMonth = state.showFuture || month < shanghaiStamp().slice(0,7);
    const n = timeCount(date, sp.points);
    const quarterCount = timeCount(date);
    spread.series = (spread.series || []).slice(0, quarterCount);
    trade.fused = (trade.fused || []).filter(row => completeDay(row.date));
    coal.daily = (coal.daily || []).filter(row => completeDay(row.date));
    coal.port = (coal.port || []).filter(row => completeDay(row.date));
    const cat = sp.series[state.price.category] || {};
    const da = cat.da || {};
    const rt = cat.rt || {};
    const sum = (sp.summary || []).find((s) => s.category === state.price.category)
      || (sp.summary || []).find((s) => s.category === '全部类型') || (sp.summary || [])[0] || {};
    const shownSpread = spread.series.map(row => row.spread).filter(Number.isFinite);
    const st = fullDay ? spread.stats || {} : {
      positive: shownSpread.filter(n => n > 0).length, negative: shownSpread.filter(n => n < 0).length,
      zero: shownSpread.filter(n => n === 0).length, max: shownSpread.length ? Math.max(...shownSpread) : null,
      min: shownSpread.length ? Math.min(...shownSpread) : null,
    };

    root.innerHTML = `
      <div class="card-head" style="margin-bottom:10px">
        <div class="seg-row">${seg('cat', [
    { key: '全部类型', label: 'All' }, { key: '新能源', label: 'Renewables' }, { key: '火电', label: 'Thermal' },
  ], state.price.category)}
        ${seg('pts', [{ key: 96, label: '96 pts' }, { key: 24, label: '24 pts' }], state.price.points)}</div>
        <span class="badge">${esc(sp.date)} · ${n} pts</span>
      </div>

      <div class="kpis" ${fullDay ? "" : "hidden"}>
        ${kpi('DA average', num(sum.da_price, 1), 'CNY/MWh', C.primary)}
        ${kpi('RT average', num(sum.rt_price, 1), 'CNY/MWh', C.good)}
        ${kpi('DA volume', num(sum.da_energy, 0), 'MWh')}
        ${kpi('RT volume', num(sum.rt_energy, 0), 'MWh')}
        ${kpi('Morning peak', num(sum.morning_price, 1), 'CNY/MWh')}
        ${kpi('Midday', num(sum.noon_price, 1), 'CNY/MWh', C.accent)}
        ${kpi('Evening peak', num(sum.evening_price, 1), 'CNY/MWh', C.bad)}
      </div>

      ${card('Clearing price · day-ahead vs real-time', `${CAT_LABEL[state.price.category] || state.price.category} · ${n} pts`, `
        <div class="chart-box"><canvas id="spotCanvas"></canvas></div>
        <div id="spotLegend"></div>`)}

      <div class="split">
        ${card('Day-ahead − real-time spread', `positive ${num(st.positive, 0)} · negative ${num(st.negative, 0)} · zero ${num(st.zero, 0)}`, `
          <div class="chart-box"><canvas id="spreadCanvas"></canvas></div>
          <div class="rows">
            <div class="row"><span class="row-label">Max spread</span><span class="row-value">${num(st.max, 1)}</span></div>
            <div class="row"><span class="row-label">Min spread</span><span class="row-value">${num(st.min, 1)}</span></div>
          </div>`)}
        ${card('Spread composition', 'Share of settlement points', `<div class="chart-box"><canvas id="spreadDonut"></canvas></div>`)}
      </div>

      ${card('Node price heatmap · node × time', '96 points per day; nodes sorted by daily average', `
        <div class="chart-box"><canvas id="priceHeat"></canvas></div>`)}

      <div class="split">
        ${fullMonth ? card(`Mid-term trade by period · ${month}`, 'Volume and average price for 24 periods', `
          <div class="chart-box"><canvas id="tradeBar"></canvas></div>
          <div class="rows">
            <div class="row"><span class="row-label">Traded volume</span><span class="row-value">${num(trade.summary && trade.summary.volume, 0)} MWh</span></div>
            <div class="row"><span class="row-label">Weighted average</span><span class="row-value">${num(trade.summary && trade.summary.price, 1)} CNY/MWh</span></div>
          </div>`) : ''}
        ${card('Daily blended trade', 'Weighted average (CNY/MWh)', `
          <div class="chart-box"><canvas id="fusedCanvas"></canvas></div>`)}
      </div>

      ${card(`Coal price and stock · ${month}`, 'Spot price by calorific value + port stock (scaled, dashed)', `
        <div class="chart-box"><canvas id="coalCanvas"></canvas></div>
        <div id="coalLegend"></div>`)}
    `;

    const spotCanvas = $('#spotCanvas', root);
    chart(spotCanvas, {
      series: [
        { label: 'Day-ahead', color: C.primary, data: (da.values || []).slice(0, n), width: 2 },
        { label: 'Real-time', color: C.good, data: (rt.values || []).slice(0, n), width: 1.6 },
      ],
      labels: (sp.points === 24 ? timeLabels(24) : da.times || timeLabels(96)).slice(0, n),
      height: 250,
      zeroBased: true,
      fill: false,
    });
    bindTip(spotCanvas);
    $('#spotLegend', root).innerHTML = legendHTML(spotCanvas._opts.series);
    bindLegend($('#spotLegend', root), spotCanvas);

    const spCanvas = $('#spreadCanvas', root);
    chart(spCanvas, {
      series: [{ label: 'Spread', color: C.accent, data: (spread.series || []).map((p) => p.spread) }],
      labels: (spread.series || []).map((p) => p.time),
      height: 190,
      zeroBased: true,
    });
    bindTip(spCanvas);

    donut($('#spreadDonut', root), [
      { label: 'Positive spread', value: st.positive || 0, color: C.bad },
      { label: 'Negative spread', value: st.negative || 0, color: C.good },
      { label: 'Zero spread', value: st.zero || 0, color: C.muted },
    ], {
      height: 190,
      centerLabel: num((st.positive || 0) + (st.negative || 0) + (st.zero || 0)),
      centerSub: 'points',
    });

    heat($('#priceHeat', root), {
      rowLabels: (heatData.nodes || []).map(en),
      colCount: Math.min(quarterCount, heatData.times.length),
      colLabels: heatData.times.slice(0, quarterCount),
      values: heatData.grid.map(row => row.slice(0, quarterCount)),
      height: 300,
      unit: ' CNY/MWh',
    });

    const periods = (trade.periods || []).filter((p) => p.trade_type === '汇总数据');
    if (fullMonth) chart($('#tradeBar', root), {
      bars: true,
      series: [{ label: 'Volume', color: C.primary, data: periods.map((p) => p.volume) }],
      labels: periods.map((p) => (p.period || '').slice(0, 5)),
      height: 190,
      zeroBased: true,
    });

    const fusedCanvas = $('#fusedCanvas', root);
    chart(fusedCanvas, {
      series: [{ label: 'Weighted average', color: C.accent, data: (trade.fused || []).map((f) => f.weighted_avg) }],
      labels: (trade.fused || []).map((f) => (f.date || '').slice(5)),
      height: 190,
    });
    bindTip(fusedCanvas);

    const coalSeries = [];
    const byGrade = {};
    (coal.daily || []).forEach((r) => { (byGrade[r.grade] = byGrade[r.grade] || []).push(r.price); });
    Object.keys(byGrade).forEach((g, i) => coalSeries.push({
      label: g, color: [C.accent, C.primary, C.good][i % 3], data: byGrade[g],
    }));
    const stock = (coal.port || []).map((p) => p.stock);
    if (stock.length && coalSeries.length) {
      const maxStock = Math.max(...stock);
      const scale = Math.max(...coalSeries[0].data) / (maxStock || 1);
      coalSeries.push({ label: 'Port stock (scaled)', color: C.muted, data: stock.map((v) => v * scale), dashed: true });
    }
    const coalCanvas = $('#coalCanvas', root);
    chart(coalCanvas, {
      series: coalSeries,
      labels: (coal.daily || []).map((r) => (r.date || '').slice(5)),
      height: 220,
      fill: false,
    });
    bindTip(coalCanvas);
    $('#coalLegend', root).innerHTML = legendHTML(coalCanvas._opts.series);
    bindLegend($('#coalLegend', root), coalCanvas);

    root.addEventListener('click', (e) => {
      const b = e.target.closest('.seg button');
      if (!b) return;
      const key = b.parentElement.dataset.seg;
      if (key === 'cat') state.price.category = b.dataset.val;
      if (key === 'pts') state.price.points = Number(b.dataset.val);
      if (key === 'cat' || key === 'pts') render();
    });
  }

  // ------------------------------------------------------------ supply view
  async function viewSupply(root) {
    const date = state.date;
    const [so, cg, wx, ld, ms] = await Promise.all([
      api('/api/supply/overview', { date, dataType: state.supply.dataType }),
      api('/api/supply/congestion', { date }),
      api('/api/supply/weather', { date }),
      api('/api/supply/load', { date }),
      api('/api/month/supply'),
    ]);
    if (!root.isConnected) return;
    const fullDay = completeDay(date);
    const n = timeCount(date);
    so.times = (so.times || []).slice(0,n);
    cg.curve = (cg.curve || []).slice(0,n);
    const s = Object.fromEntries(Object.entries(so.series || {}).map(([key, values]) => [key, values.slice(0,n)]));
    const st = (fullDay && so.stats) || {};
    const el = state.supply.element;
    const cities = wx.cities || [];
    const picked = cities.filter((c) => c.element === el).sort((a, b) => b.avg_value - a.avg_value);
    const elements = Array.from(new Set(cities.map((c) => c.element)));
    const elLabel = {
      temperature: 'Air temp °C', windSpeed: 'Wind speed m/s', irradiance: 'Irradiance W/m²', humidity: 'Humidity %',
      precipitationProb: 'Precip. prob. %', pressure: 'Pressure hPa', cloudCover: 'Cloud cover %',
      rainfall: 'Rainfall mm', windDirection: 'Wind dir. °', dewPoint: 'Dew point °C', feelsLike: 'Feels like °C',
    };
    const months = (ms.months || []).filter(row => state.showFuture || row.month < shanghaiStamp().slice(0,7)).slice(-12);

    root.innerHTML = `
      <div class="card-head" style="margin-bottom:10px"><div>${seg('dtype', [
    { key: '日前', label: 'Day-ahead' }, { key: '实时', label: 'Real-time' },
  ], state.supply.dataType)}</div><span class="badge">${esc(so.date)} · ${num((so.times || []).length)} pts</span></div>

      <div class="kpis" ${fullDay ? "" : "hidden"}>
        ${kpi('Peak load', num(st.load_peak, 0), 'MW', C.bad)}
        ${kpi('Min load', num(st.load_valley, 0), 'MW', C.good)}
        ${kpi('Avg load', num(st.load_avg, 0), 'MW')}
        ${kpi('Load factor', num(Number(st.load_rate) <= 1.5 ? Number(st.load_rate) * 100 : st.load_rate, 1), '%')}
        ${kpi('Renewable share', num(st.renew_share, 1), '%', C.good)}
        ${kpi('Avg clearing space', num(st.space_avg, 0), 'MW', C.accent)}
      </div>

      ${card('Load and renewable output', 'Click a legend item to hide or show a series, MW', `
        <div class="chart-box"><canvas id="supCanvas"></canvas></div>
        <div id="supLegend"></div>`)}

      <div class="split">
        ${card('Generation mix (stacked)', 'Wind / Solar / Hydro / Non-market thermal', `
          <div class="chart-box"><canvas id="stackCanvas"></canvas></div>
          <div class="legend"><span><i style="background:${C.wind}"></i>Wind</span><span><i style="background:${C.solar}"></i>Solar</span>
            <span><i style="background:${C.hydro}"></i>Hydro</span><span><i style="background:${C.thermal}"></i>Non-market thermal</span></div>`)}
        ${card('Clearing space', 'Load − non-market thermal output − renewables', `
          <div class="chart-box"><canvas id="spaceCanvas"></canvas></div>
          <div class="rows" ${fullDay ? "" : "hidden"}>
            <div class="row"><span class="row-label">Avg clearing space</span><span class="row-value">${num(st.space_avg, 0)} MW</span></div>
            <div class="row"><span class="row-label">Blocked sections</span><span class="row-value">${num((cg.day || {}).blocked_sections, 0)}</span></div>
            <div class="row"><span class="row-label">Blocked energy</span><span class="row-value">${num((cg.day || {}).total_block_mwh || (cg.day || {}).block_mwh, 0)} MWh</span></div>
          </div>`)}
      </div>

      ${card('Congestion ranking', fullDay ? `${num((cg.day || {}).blocked_sections, 0)} sections blocked today` : '', `
        ${fullDay ? barList((cg.sections || []).map((x) => ({ label: en(x.section), value: x.block_mwh, color: C.bad })), { unit: ' MWh' }) : ''}
        <div class="chart-box" style="margin-top:10px"><canvas id="cgCanvas"></canvas></div>
        ${fullDay ? table(['Section', 'Blocked points', 'Blocked hours', 'Blocked MWh', 'Max spread'],
    (cg.sections || []).map((x) => [esc(en(x.section)), num(x.block_count, 0), num(x.block_hours, 1), num(x.block_mwh, 0), num(x.max_spread, 1)]),
    { max: 220 }) : ''}`)}

      <div class="split" ${fullDay ? "" : "hidden"}>
        ${card('Weather · 10 cities', 'Daily mean; switch element', `
          ${seg('we', elements.map((k) => ({ key: k, label: (elLabel[k] || k).split(' ')[0] })), el)}
          ${barList(picked.map((c) => ({ label: en(c.city), value: c.avg_value, color: C.wind })), { decimals: 1 })}
          <div class="card-sub" style="margin-top:8px">${esc(elLabel[el] || el)} · high ${num(Math.max(...picked.map((c) => c.max_value)), 1)} / low ${num(Math.min(...picked.map((c) => c.min_value)), 1)}</div>`)}
        ${card('Load forecast deviation', `Accounts ${num((ld.day || {}).account_count, 0)} · deviation ${num((ld.day || {}).deviation_rate, 2)}%`, `
          ${barList((ld.industries || []).map((x) => ({
    label: en(x.industry), value: x.deviation_rate,
    color: Number(x.deviation_rate) >= 0 ? C.bad : C.good,
  })), { decimals: 2, unit: ' %' })}
          ${table(['Industry', 'Forecast MWh', 'Actual MWh', 'Dev.'],
    (ld.industries || []).map((x) => [esc(en(x.industry)), num(x.pred_mwh, 1), num(x.act_mwh, 1), `${num(x.deviation_rate, 2)}%`]),
    { max: 200 })}`)}
      </div>

      ${card('Monthly supply-demand (last 12 months)', 'Average and peak monthly load', `
        <div class="chart-box"><canvas id="monthCanvas"></canvas></div>
        ${table(['Month', 'Days', 'Peak MW', 'Min MW', 'Avg MW', 'Renewable %'],
    months.map((m) => [esc(m.month), num(m.days, 0), num(m.peak_load_mw, 0), num(m.valley_load_mw, 0),
      num(m.avg_load_mw, 0), `${num(Number(m.renew_share) * (Number(m.renew_share) <= 1.5 ? 100 : 1), 1)}%`]))}`)}
    `;

    const supCanvas = $('#supCanvas', root);
    const supSeries = [
      { label: 'Load', color: C.primary, data: s.load || [], width: 2 },
      { label: 'Wind', color: C.wind, data: s.wind || [] },
      { label: 'Solar', color: C.solar, data: s.solar || [] },
      { label: 'Hydro', color: C.hydro, data: s.hydro || [] },
      { label: 'Non-market thermal', color: C.thermal, data: s.nonMarketFire || [] },
      { label: 'Clearing space', color: C.tie, data: s.clearingSpace || [] },
    ];
    chart(supCanvas, { series: supSeries, labels: so.times || timeLabels(96), height: 260, fill: false, zeroBased: true });
    bindTip(supCanvas);
    $('#supLegend', root).innerHTML = legendHTML(supCanvas._opts.series);
    bindLegend($('#supLegend', root), supCanvas);

    chart($('#stackCanvas', root), {
      series: [
        { label: 'Wind', color: C.wind, data: s.wind || [] },
        { label: 'Solar', color: C.solar, data: s.solar || [] },
        { label: 'Hydro', color: C.hydro, data: s.hydro || [] },
        { label: 'Non-market thermal', color: C.thermal, data: s.nonMarketFire || [] },
      ],
      labels: so.times || timeLabels(96),
      height: 200,
      stack: true,
    });

    const spaceCanvas = $('#spaceCanvas', root);
    chart(spaceCanvas, {
      series: [{ label: 'Clearing space', color: C.accent, data: s.clearingSpace || [] }],
      labels: so.times || timeLabels(96),
      height: 200,
      zeroBased: true,
    });
    bindTip(spaceCanvas);

    const cgCanvas = $('#cgCanvas', root);
    chart(cgCanvas, {
      series: [{ label: 'Section spread', color: C.bad, data: (cg.curve || []).map((p) => p.spread) }],
      labels: (cg.curve || []).map((p) => p.time),
      height: 220,
      zeroBased: true,
    });
    bindTip(cgCanvas);

    const monthCanvas = $('#monthCanvas', root);
    chart(monthCanvas, {
      series: [
        { label: 'Avg load', color: C.primary, data: months.map((m) => m.avg_load_mw) },
        { label: 'Peak load', color: C.accent, data: months.map((m) => m.peak_load_mw), dashed: true },
      ],
      labels: months.map((m) => (m.month || '').slice(2)),
      height: 220,
    });
    bindTip(monthCanvas);

    root.addEventListener('click', (e) => {
      const b = e.target.closest('.seg button');
      if (!b) return;
      const key = b.parentElement.dataset.seg;
      if (key === 'dtype') state.supply.dataType = b.dataset.val;
      if (key === 'we') state.supply.element = b.dataset.val;
      render();
    });
  }

  // ------------------------------------------------------------ forecast view
  const shiftDate = (d, days) => {
    const t = new Date(`${d}T00:00:00`);
    t.setDate(t.getDate() + days);
    return t.toISOString().slice(0, 10);
  };

  async function viewForecastAnalysis(root, categories, category) {
    const date = state.date;
    const entries = [];
    let labels;
    let title;
    let controls = '';
    if (category === 'load') {
      const [forecast, actual] = await Promise.all([
        api('/api/supply/overview', { date, dataType: '日前' }),
        api('/api/supply/overview', { date, dataType: '实时' }),
      ]);
      title = 'Provincial load · MW';
      labels = forecast.times;
      entries.push({ label: 'Day-ahead load', data: forecast.series.load, color: C.primary },
        { label: 'Real-time load', data: actual.series.load, color: C.accent });
    } else if (category === 'coal') {
      const report = await api('/api/month/coal', { month: date.slice(0, 7) });
      const grades = ['5500K', '5000K', '4500K'];
      const grade = state.forecast.grade || grades[0];
      const days = report.daily.filter(row => row.grade === grade && completeDay(row.date));
      title = 'Coal reference prices · CNY/ton';
      labels = days.map(row => row.date);
      entries.push({ label: grade, data: days.map(row => row.price), color: C.accent });
      controls = seg('forecastGrade', grades.map(value => ({ key: value, label: value })), grade);
    } else {
      const report = await api('/api/price/spot', { date });
      const categories = [{ key: '全部类型', label: 'All' }, { key: '新能源', label: 'Renewables' },
        { key: '火电', label: 'Thermal' }];
      const market = state.forecast.market || categories[0].key;
      const series = report.series[market] || {};
      title = 'Spot clearing prices · CNY/MWh';
      labels = series.da?.times || series.rt?.times || [];
      entries.push({ label: 'Day-ahead clearing', data: series.da?.values || [], color: C.primary },
        { label: 'Real-time clearing', data: series.rt?.values || [], color: C.accent });
      controls = seg('forecastMarket', categories, market);
    }
    if (!root.isConnected) return;
    const n = category === 'coal' ? labels.length : timeCount(date);
    labels = labels.slice(0,n);
    entries.forEach(item => { item.data = item.data.slice(0,n); });
    root.innerHTML = categories + card(title, date, controls + legendHTML(entries) +
      '<div class="chart-box"><canvas id="forecastAnalysis"></canvas></div>');
    const canvas = $('#forecastAnalysis', root);
    chart(canvas, { series: entries, labels, height: 240 });
    bindTip(canvas);
    bindLegend($('.legend', root), canvas);
    root.addEventListener('click', (event) => {
      const button = event.target.closest('[data-seg="forecastGrade"] button, [data-seg="forecastMarket"] button');
      if (!button) return;
      const key = button.parentElement.dataset.seg === 'forecastGrade' ? 'grade' : 'market';
      state.forecast[key] = button.dataset.val;
      render();
    });
  }

  async function viewForecast(root) {
    const category = state.forecast.category || 'electricity';
    const categories = seg('forecastCategory', [
      { key: 'electricity', label: 'Electricity price' }, { key: 'load', label: 'Load analysis' },
      { key: 'coal', label: 'Coal price' }, { key: 'spot', label: 'Spot clearing' },
    ], category);
    root.addEventListener('click', (event) => {
      const button = event.target.closest('[data-seg="forecastCategory"] button');
      if (!button) return;
      state.forecast.category = button.dataset.val;
      render();
    });
    if (category !== 'electricity') {
      await viewForecastAnalysis(root, categories, category);
      return;
    }
    const horizon = state.forecast.horizon;
    const month = state.date.slice(0, 7);
    const backDate = shiftDate(state.date, -5);
    const requestedRun = !state.showFuture && state.date >= shanghaiStamp().slice(0,10) && ['multi','single'].includes(horizon)
      ? state.dates.filter(date => completeDay(date)).at(-1) || state.date : state.date;
    const calls = [api('/api/forecast/similar', { runDate: state.forecast.runDate || backDate })];
    if (horizon === 'multi' || horizon === 'single') calls.push(api('/api/forecast/multi', { runDate: requestedRun }));
    if (horizon === 'ten') calls.push(api('/api/forecast/ten', { runDate: state.date }));
    if (horizon === 'month') calls.push(api('/api/forecast/month', { month }));
    const acc = await api('/api/forecast/accuracy', { runDate: state.forecast.runDate || backDate });
    const [sim, fc] = await Promise.all(calls);
    const pointSize = fc.pointSize || 96;
    const allowed = fc.series.filter(item => timeCount(item.date, pointSize) > 0);
    const series = horizon === 'single' ? allowed.slice(0,1) : allowed;
    const days = series.map(item => (fc.days.find(day => day.target_date === item.date) || {}));
    const idx = Math.min(state.forecast.idx, Math.max(0, series.length - 1));
    const active = series[idx] || { values: [] };
    const priceField = ['multi', 'single'].includes(horizon) ? ['early_avg', 'noon_avg', 'evening_avg'] : ['early', 'noon', 'evening'];
    const backtest = (acc.days || []).filter(day => completeDay(day.date));
    const evaluated = backtest.filter(d => d.mape != null);
    const n = active.date ? timeCount(active.date, pointSize) : 0;
    const summary = completeDay(active.date || shanghaiStamp().slice(0,10)) ? days[idx] : null;

    root.innerHTML = categories + `
      <div class="card-head" style="margin-bottom:10px">
        <div>${seg('horizon', [
    { key: 'single', label: 'Single day' }, { key: 'multi', label: 'Next 4 days' }, { key: 'ten', label: '10-day' }, { key: 'month', label: '31-day' },
  ], horizon)}</div>
        <button id="forecastDate" class="ghost" type="button" ${series.length < 2 ? 'disabled' : ''}>Target ${esc(active.date || '—')}</button>
        ${!n ? '<span>No target times up to now. Open the date calendar to enable Forecast.</span>' : ''}
        <span class="badge">${esc(fc.runDate || '')} run · ${esc(fc.month || month)}</span>
      </div>

      <div class="kpis">
        ${kpi('Target date', active.date || '—', '')}
        ${kpi('Morning peak', num(summary && summary[priceField[0]], 1), 'CNY/MWh')}
        ${kpi('Midday', num(summary && summary[priceField[1]], 1), 'CNY/MWh', C.accent)}
        ${kpi('Evening peak', num(summary && summary[priceField[2]], 1), 'CNY/MWh', C.bad)}
        ${kpi('Daily avg', num(summary && (summary.arith_mean || summary.mean), 1), 'CNY/MWh')}
        ${kpi('Backtest MAPE', evaluated.length ? `${num(evaluated[evaluated.length - 1].mape, 2)}%` : '—', '', C.accent)}
      </div>

      <div class="split">
        ${card('Forecast curve', `${esc(active.date || '')} · ${num(pointSize)} pts`, `
          <div class="chart-box"><canvas id="fcChart"></canvas></div>`)}
        ${card('Daily summary', 'Click a row to switch the curve', `
          ${table(['Target', 'Morning peak', 'Midday', 'Evening peak', 'Average'],
    days.map((d, i) => [
      `<button class="link" data-day="${i}" style="${i === idx ? `color:${C.accent}` : ''}">${esc(d.target_date || d.date)}</button>`,
      ...(completeDay(series[i].date) ? [num(d[priceField[0]], 1), num(d[priceField[1]], 1), num(d[priceField[2]], 1), num(d.arith_mean || d.mean, 1)] : ['—','—','—','—']),
    ]), { max: 320 })}`)}
      </div>

      <div class="split">
        ${card('Forecast accuracy backtest', `Run ${esc(acc.runDate || '')} · point-by-point vs actual day-ahead price`, `
          ${table(['Target', 'Status', 'MAPE', 'Bias', 'Forecast avg', 'Actual avg'],
    backtest.map((d) => [esc(d.date), esc(en(d.status)), d.mape == null ? '—' : `${num(d.mape, 2)}%`,
      d.bias == null ? '—' : num(d.bias, 1), num(d.predAvg, 1), num(d.actAvg, 1)]))}`)}
        ${card('Similar days · top 10', `Run ${esc(sim.runDate || '')}`, `
          ${table(['Rank', 'Date', 'Overall', 'Load', 'Renewables', 'Clearing space'],
    (sim.ranking || []).slice(0, 10).map((r) => [
      `No.${r.rank}`, esc(r.date), `${num(r.total_rate * 100, 1)}%`, `${num(r.load_rate * 100, 0)}%`,
      `${num(r.renew_rate * 100, 0)}%`, `${num(r.space_rate * 100, 0)}%`,
    ]))}`)}
      </div>

      <p class="hint">Forecasts come from offline Python models stored in the local database (multi-day / 10-day / monthly / similar-day). The web app only reads them; nothing is recomputed in the browser.</p>
    `;

    const fcChart = $('#fcChart', root);
    chart(fcChart, {
      series: [{ label: 'Forecast price', color: C.primary, data: (active.values || []).slice(0,n) }],
      labels: timeLabels(pointSize).slice(0,n),
      height: 240,
    });
    bindTip(fcChart);
    $('#forecastDate', root).addEventListener('click', () => {
      openCalendar(active.date, series.map(item => item.date), (date) => {
        state.forecast.idx = series.findIndex(item => item.date === date);
        render();
      });
    });

    root.addEventListener('click', (e) => {
      const segBtn = e.target.closest('.seg button');
      if (segBtn) {
        if (segBtn.parentElement.dataset.seg === 'horizon') {
          state.forecast.horizon = segBtn.dataset.val;
          state.forecast.idx = 0;
          render();
        }
        return;
      }
      const row = e.target.closest('button[data-day]');
      if (row) {
        state.forecast.idx = Number(row.dataset.day);
        render();
      }
    });
  }

  // ------------------------------------------------------------ daily report export
  async function exportReport() {
    try {
      const rep = await api('/api/report/daily', { date: state.date });
      const sp = rep.spot || {};
      const su = rep.supply || {};
      const cg = rep.congestion || {};
      const ld = rep.load || {};
      const md = `# ${state.date} Shaanxi Power Market Daily Report

## 1. Price
- Day-ahead average: ${num(sp.da_price, 1)} CNY/MWh (volume ${num(sp.da_energy, 0)} MWh)
- Real-time average: ${num(sp.rt_price, 1)} CNY/MWh (volume ${num(sp.rt_energy, 0)} MWh)
- Morning / midday / evening: ${num(sp.morning_price, 1)} / ${num(sp.noon_price, 1)} / ${num(sp.evening_price, 1)} CNY/MWh

## 2. Supply and demand
- Peak load: ${num(su.load_peak, 0)} MW, minimum: ${num(su.load_valley, 0)} MW
- Average load: ${num(su.load_avg, 0)} MW, load factor: ${num(Number(su.load_rate) <= 1.5 ? Number(su.load_rate) * 100 : su.load_rate, 1)}%
- Renewable share: ${num(su.renew_share, 1)}%, average clearing space: ${num(su.space_avg, 0)} MW

## 3. Congestion
- Blocked sections: ${num(cg.blocked_sections, 0)}, blocked energy: ${num(cg.block_mwh, 0)} MWh

## 4. Nodes
- Highest-price node: ${esc(en((rep.nodeHigh || {}).node) || '—')} ${num((rep.nodeHigh || {}).avg_price, 1)} CNY/MWh
- Lowest-price node: ${esc(en((rep.nodeLow || {}).node) || '—')} ${num((rep.nodeLow || {}).avg_price, 1)} CNY/MWh

## 5. Demand
- Accounts: ${num(ld.account_count, 0)}, forecast ${num(ld.pred_mwh, 0)} MWh, actual ${num(ld.act_mwh, 0)} MWh
- Deviation: ${num(ld.deviation_rate, 2)}%

> Source: local database ${state.health ? `${state.health.dateFrom} ~ ${state.health.dateTo}` : ''}; the web app is read-only.
`;
      const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `PowerInsight-${state.date}.md`;
      a.click();
      URL.revokeObjectURL(a.href);
    } catch (e) {
      alert(`Export failed: ${ERROR_TEXT[e.code] || e.message}`);
    }
  }

  let weatherRequest;
  let weatherRequestedAt = 0;
  let lastWeather;
  async function viewWeather(root) {
    const wx = await import('./weather-data.js');
    function forecast(refresh = false) {
      if (!weatherRequest || refresh || Date.now() - weatherRequestedAt > 300000) {
        weatherRequestedAt = Date.now();
        const request = wx.fetchWeather(wx.shaanxiCities, AbortSignal.timeout(15000));
        weatherRequest = request;
        request.then(data => { if (weatherRequest === request) lastWeather = data; },
          () => { if (weatherRequest === request) weatherRequest = null; });
      }
      return weatherRequest;
    }

    const shape = await loadBoundary();
    let series;
    let initialError = '';
    try { series = await forecast(); } catch {
      if (!root.isConnected) return;
      if (lastWeather) {
        series = lastWeather;
        initialError = 'Refresh failed. Showing the last available forecast.';
      } else {
        root.innerHTML = card('Shaanxi Weather', '', '<p role="alert">Could not load the Open-Meteo forecast.</p>' +
          '<button class="ghost">Retry</button><div class="chart-box"><canvas aria-label="Shaanxi outline"></canvas></div>');
        $('button', root).onclick = () => render();
        drawMap($('canvas', root), shape, [], '', null);
        return;
      }
    }
    if (!root.isConnected) return;

    root.innerHTML = card('Shaanxi Weather', '', `
      <div class="weather-controls">
        <label>Date <select data-wx="day"></select></label>
        <label>Location <select data-wx="city"></select></label>
        <label>Layer <select data-wx="field"></select></label>
        <label data-wx="height-group">Wind height <select data-wx="height"></select></label>
        <button class="ghost" data-wx="refresh">Refresh</button>
      </div>
      <div class="chart-box"><canvas data-wx="map" aria-label="Shaanxi weather map"></canvas><canvas data-wx="flow" class="weather-flow" aria-hidden="true"></canvas></div>
      <div data-wx="legend" class="weather-scale"></div>
      <div data-wx="reading" class="weather-reading" aria-live="polite"></div>
      <div class="weather-controls">
        <button class="ghost" data-wx="play">Play</button>
        <label class="weather-hour">Forecast hour <input data-wx="hour" type="range" min="0" step="1" value="0"></label>
        <output data-wx="clock"></output>
      </div>
      <p data-wx="error" role="alert" hidden></p>
      <small>Map colors are estimated between 10 cities. <a href="https://open-meteo.com/">Weather data by Open-Meteo</a></small>`);
    const control = (key) => $('[data-wx="' + key + '"]', root);
    const [day, city, field, windHeight, hour, canvas, play, clock] =
      ['day', 'city', 'field', 'height', 'hour', 'map', 'play', 'clock'].map(control);
    const appendOptions = (element, values) => element.replaceChildren(
      ...values.map(([value, label]) => new Option(label, value)));
    if (initialError) {
      control('error').hidden = false;
      control('error').textContent = initialError;
    }
    const places = [...wx.weatherPlaces].sort((a,b) => a.name.localeCompare(b.name));
    const format = (value) => value == null ? '—' : Number(value.toFixed(1)).toLocaleString('en-US');
    const regionalIds = new Set(wx.shaanxiCities.map(item => item.id));
    let local = {};
    let localError = '';
    let localRequest;
    let timer;
    let markers = [];
    let flowFrame = 0;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)');
    function animateFlow(layer, time, height, w, h, X, Y) {
      cancelAnimationFrame(flowFrame);
      const overlay = control('flow');
      if (reduce.matches || !['wind', 'wind_gusts_10m', 'precipitation'].includes(layer.key)) {
        overlay.hidden = true;
        return;
      }
      const rain = layer.key === 'precipitation';
      const anchors = wx.shaanxiCities.map(item => ({
        x: X(item.longitude), y: Y(item.latitude),
        speed: wx.layerValue(series[item.id], layer, time, height),
        bearing: wx.weatherValue(series[item.id], 'wind_direction_' + (layer.key === 'wind' ? height : 10) + 'm', time),
      })).filter(point => point.speed !== null && (rain ? point.speed > 0.05 : point.bearing !== null && point.speed > 0.35));
      overlay.hidden = anchors.length === 0;
      if (!anchors.length) return;
      const { ctx } = setupCanvas(overlay, h);
      const particles = [];
      anchors.forEach((anchor, i) => {
        const rad = anchor.bearing * Math.PI / 180;
        const dx = rain ? 0.15 : -Math.sin(rad), dy = rain ? 1 : Math.cos(rad);
        for (let j = 0; j < 17; j++) particles.push({
          x: anchor.x + Math.sin(j * 7.17 + i) * 34, y: anchor.y + Math.cos(j * 8.63 + i) * 40,
          dx, dy, offset: ((j * 29 + i * 17) % 100) / 100,
          speed: Math.max(0.30, Math.min(1.6, 0.45 + anchor.speed / (rain ? 3 : 35))),
        });
      });
      const clip = new Path2D();
      for (const polygon of shape.coordinates) for (const ring of polygon) {
        ring.forEach(([lng, lat], i) => i ? clip.lineTo(X(lng), Y(lat)) : clip.moveTo(X(lng), Y(lat)));
        clip.closePath();
      }
      let last = -Infinity;
      function frame(now) {
        if (!root.isConnected || reduce.matches) { overlay.hidden = true; return; }
        flowFrame = requestAnimationFrame(frame);
        if (now - last < 32) return;
        last = now;
        ctx.clearRect(0, 0, w, h);
        ctx.save(); ctx.clip(clip, 'evenodd'); ctx.lineCap = 'round';
        ctx.strokeStyle = rain ? '#effcff' : '#faffff'; ctx.lineWidth = rain ? 1.75 : 1.35;
        for (const particle of particles) {
          const t = (particle.offset + now * 0.0009 * particle.speed) % 1;
          const x = particle.x + particle.dx * 38 * t;
          const y = particle.y + particle.dy * 38 * t;
          ctx.globalAlpha = Math.sin(t * Math.PI) * 0.85;
          ctx.beginPath(); ctx.moveTo(x, y);
          ctx.lineTo(x + particle.dx * (rain ? 9 : 13), y + particle.dy * (rain ? 9 : 13)); ctx.stroke();
        }
        ctx.restore();
      }
      flowFrame = requestAnimationFrame(frame);
    }
    appendOptions(city, places.map(item => [item.id, item.name]));
    city.value = wx.shaanxiCities[0].id;
    appendOptions(field, wx.weatherLayers.map(item => [item.key, item.label]));
    appendOptions(windHeight, wx.windHeights.map(value => [value, value + ' m']));
    windHeight.value = '80';
    function timestamps() { return series[wx.shaanxiCities[0].id].hourly.time; }
    function applyDates() {
      const previous = day.value;
      const dates = [...new Set(timestamps().map(time => time.slice(0, 10)))];
      appendOptions(day, dates.map(value => [value,value]));
      if (dates.includes(previous)) day.value = previous;
    }

    function draw() {
      if (!root.isConnected) return;
      const selected = places.find(item => item.id === city.value);
      const layer = wx.weatherLayers.find(item => item.key === field.value);
      const height = Number(windHeight.value);
      const times = timestamps().filter(time => time.startsWith(day.value));
      hour.max = times.length - 1;
      const time = times[Number(hour.value)];
      if (!time) {
        clock.textContent = '';
        control('reading').textContent = 'No weather hours in this time range.';
        canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height);
        control('flow').hidden = true;
        cancelAnimationFrame(flowFrame);
        return;
      }
      clock.textContent = time.slice(11);
      control('height-group').hidden = layer.key !== 'wind';
      control('legend').style.background = 'linear-gradient(90deg,' + layer.colors.join(',') + ')';
      control('legend').textContent = layer.ticks.join('  ·  ') + ' ' + layer.unit;
      const reading = wx.layerValue(series[selected.id] || local[selected.id], layer, time, height);
      control('reading').textContent = selected.name + ' · ' + layer.label + ' · ' +
        (reading === null ? localError || 'Unavailable' : format(reading) + ' ' + layer.unit);
      const { ctx, w, h } = setupCanvas(canvas, 390);
      const { X, Y } = provinceProjection(w, h);
      ctx.fillStyle = '#F2F7FD'; ctx.fillRect(0,0,w,h);
      markers = wx.shaanxiCities.map(item => ({ item, x: X(item.longitude), y: Y(item.latitude),
        value: wx.layerValue(series[item.id], layer, time, height) }));
      if (!regionalIds.has(selected.id)) markers.push({ item: selected, x: X(selected.longitude), y: Y(selected.latitude), value: null });
      const anchors = markers.filter(item => item.value !== null);
      ctx.save();
      provincePath(ctx, shape, X, Y);
      ctx.clip('evenodd');
      ctx.fillStyle = '#E2EDFD'; ctx.fillRect(0,0,w,h);
      const step = 6;
      for (let x = Math.max(0, Math.floor(X(105.2) / step) * step); x < X(111.5); x += step) {
        for (let y = Math.max(0, Math.floor(Y(39.5) / step) * step); y < Y(31.4); y += step) {
          if (!anchors.length) break;
          let weighted = 0, sum = 0;
          for (const point of anchors) {
            const weight = 1 / Math.max(1,(x - point.x) ** 2 + (y - point.y) ** 2);
            weighted += point.value * weight; sum += weight;
          }
          const value = weighted / sum;
          const top = layer.ticks.findIndex(tick => value < tick);
          const i = top === -1 ? layer.colors.length - 1 : Math.max(0, top - 1);
          const mix = top < 1 ? 0 : (value - layer.ticks[i]) / (layer.ticks[top] - layer.ticks[i]);
          const low = parseInt(layer.colors[i].slice(1),16);
          const high = parseInt((layer.colors[i+1] || layer.colors[i]).slice(1),16);
          ctx.fillStyle = 'rgb(' + [16,8,0].map(shift => {
            const a = (low >> shift) & 255;
            return Math.round(a + (((high >> shift) & 255) - a) * mix);
          }).join(',') + ')';
          ctx.fillRect(x,y,step,step);
        }
      }
      ctx.restore();
      provincePath(ctx, shape, X, Y);
      ctx.strokeStyle = '#5277AD'; ctx.lineWidth = 1.4; ctx.stroke();
      for (const point of markers) {
        const active = point.item.id === selected.id;
        ctx.beginPath(); ctx.arc(point.x,point.y,active ? 5 : 3.2,0,Math.PI*2);
        ctx.fillStyle = active ? '#1D55E4' : '#254869'; ctx.fill();
        ctx.lineWidth = 1.5; ctx.strokeStyle = '#fff'; ctx.stroke();
        ctx.font = '600 11px system-ui';
        const left = point.item.name === 'Xianyang' || point.item.name === 'Baoji';
        ctx.textAlign = left ? 'right' : 'left';
        ctx.lineWidth = 3;
        const tx = point.x + (left ? -6 : 6);
        const ty = point.y + (point.item.name === "Xi'an" ? 13 : -5);
        ctx.strokeText(point.item.name,tx,ty);
        ctx.fillStyle = '#213D61'; ctx.fillText(point.item.name,tx,ty);
      }
      animateFlow(layer, time, height, w, h, X, Y);
    }

    async function changeCity() {
      const selected = places.find(item => item.id === city.value);
      local = {};
      localError = regionalIds.has(selected.id) ? '' : 'Loading local forecast…';
      localRequest?.abort();
      draw();
      if (regionalIds.has(selected.id)) return;
      const request = new AbortController();
      localRequest = request;
      const timeout = setTimeout(() => request.abort(), 15000);
      try {
        const result = await wx.fetchWeather([selected], request.signal);
        if (localRequest === request) { local = result; localError = ''; }
      } catch {
        if (localRequest === request) localError = 'Local forecast unavailable';
      } finally { clearTimeout(timeout); }
      if (localRequest === request) draw();
    }
    function pause() { clearInterval(timer); timer = null; play.textContent = 'Play'; }
    play.onclick = () => {
      if (timer) { pause(); return; }
      if (Number(hour.value) >= Number(hour.max)) { hour.value = 0; draw(); }
      play.textContent = 'Pause';
      timer = setInterval(() => {
        if (!root.isConnected || Number(hour.value) >= Number(hour.max)) { pause(); return; }
        hour.value = Number(hour.value) + 1; draw();
      }, 850);
    };
    day.onchange = () => { pause(); hour.value = 0; draw(); };
    city.onchange = changeCity;
    field.onchange = draw;
    windHeight.onchange = draw;
    hour.oninput = () => { pause(); draw(); };
    canvas.onclick = (event) => {
      const box = canvas.getBoundingClientRect();
      const marker = markers.find(point => Math.hypot(event.clientX - box.left - point.x,
        event.clientY - box.top - point.y) < 8);
      if (marker) { city.value = marker.item.id; changeCity(); }
    };
    control('refresh').onclick = async (event) => {
      const button = event.currentTarget;
      button.disabled = true; pause();
      control('error').hidden = true;
      try { series = await forecast(true); applyDates(); changeCity(); }
      catch { control('error').hidden = false; control('error').textContent = 'Refresh failed. Previous forecast retained.'; }
      finally { button.disabled = false; }
    };
    root.dispose = () => { pause(); cancelAnimationFrame(flowFrame); localRequest?.abort(); observer.disconnect(); };
    const observer = new ResizeObserver(draw);
    observer.observe(canvas.parentElement);
    applyDates(); draw();
  }

  // ------------------------------------------------------------ skeleton
  async function viewDevices(root) {
    const host = location.hostname || '127.0.0.1';
    const deviceBase = 'http://' + host + ':1880';
    root.innerHTML = card('Storage device', 'Node-RED · 1880', '<div id="deviceStatus"></div>' +
      '<form id="deviceCommand" class="device-command"><button type="button" class="ghost" data-power="on">Turn on</button>' +
      '<button type="button" class="ghost" data-power="off">Turn off</button>' +
      '<label>Target power (kW) <input required id="deviceKw" type="number" step="0.1" min="-3" max="3" placeholder="-3 to 3"></label>' +
      '<button type="submit" class="ghost">Apply power</button></form>' +
      '<p class="hint">Negative power charges. Positive power discharges.</p><p id="deviceNotice" role="status"></p>' +
      '<a class="link" target="_blank" rel="noopener" id="deviceDashboard">Open Node-RED dashboard</a>') +
      card('Command log', '', '<div id="deviceLog"></div>');
    $('#deviceDashboard', root).href = deviceBase + '/device-dashboard';
    const form = $('#deviceCommand', root);
    const notice = $('#deviceNotice', root);
    const abort = new AbortController();
    let running = false;
    let pending = false;
    async function call(path, body) {
      const res = await fetch(deviceBase + path, {
        signal: AbortSignal.any([abort.signal, AbortSignal.timeout(5000)]),
        ...(body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}),
      });
      const result = await res.json();
      if (!res.ok || !result.success) throw new Error(result.error?.message || 'Node-RED HTTP ' + res.status);
      return result;
    }
    async function refresh() {
      if (running) return;
      running = true;
      try {
        const [result, log] = await Promise.all([call('/api/device'), call('/api/device/log?limit=12')]);
        if (!root.isConnected) return;
        const d = result.device;
        $('#deviceStatus', root).innerHTML = '<div class="kpis">' +
          kpi('Power', d.powerEnabled ? 'On' : 'Off', '') + kpi('SOC', num(d.soc, 3), '%') +
          kpi('Output', num(d.currentPowerKw, 1), 'kW') + kpi('Mode', esc(d.mode), '') + '</div>';
        $('#deviceLog', root).innerHTML = table(['Time', 'Actor', 'Command', 'Value'], log.logs.map(entry =>
          [esc(entry.time), esc(entry.actor), esc(entry.action), esc(entry.detail)]));
      } catch (error) {
        if (root.isConnected && !pending) notice.textContent = error.message === 'Failed to fetch'
          ? 'Cannot reach Node-RED on port 1880.' : error.message;
      } finally { running = false; }
    }
    async function send(command, value) {
      if (pending) return;
      pending = true;
      const buttons = [...form.querySelectorAll('button')];
      buttons.forEach(button => { button.disabled = true; });
      try {
        const result = await call('/api/device/command', { command, value, actor: state.user?.username || 'web' });
        notice.textContent = result.message;
      } catch (error) { notice.textContent = error.message; }
      finally {
        pending = false;
        buttons.forEach(button => { button.disabled = false; });
        await refresh();
      }
    }
    form.addEventListener('click', event => {
      if (event.target.dataset.power) send('setPower', event.target.dataset.power);
    });
    form.addEventListener('submit', event => {
      event.preventDefault();
      send('adjustPower', Number($('#deviceKw', root).value));
    });
    const timer = setInterval(refresh, 2500);
    root.dispose = () => { clearInterval(timer); abort.abort(); };
    await refresh();
  }

  const VIEWS = { map: viewMap, weather: viewWeather, price: viewPrice, supply: viewSupply, forecast: viewForecast, devices: viewDevices };

  function disposeView() {
    $('#view').firstElementChild?.dispose?.();
    $$('#view canvas').forEach(canvas => canvas._ro?.disconnect());
  }

  async function render() {
    disposeView();
    tip.hidden = true;
    const root = document.createElement('div');
    root.className = 'view-content';
    $('#view').replaceChildren(root);
    $('#btnExport').disabled = !completeDay(state.date);
    const fn = VIEWS[state.view];
    root.innerHTML = '<div class="card"><div class="empty">Loading…</div></div>';
    try {
      await fn(root);
    } catch (e) {
      root.innerHTML = `${notice(`Failed to load: ${ERROR_TEXT[e.code] || e.message}`, true)}
        ${e.code === 'NO_DATA' ? notice('No data in the database for this date - try another day.') : ''}`;
    }
  }

  function switchView(view) {
    state.view = view;
    $('#tabs').style.setProperty('--tab-index', [...$$('#tabs .tab')].findIndex(button => button.dataset.view === view));
    if (location.hash.slice(1) !== view) history.replaceState(null, '', `#${view}`);
    $$('#tabs .tab').forEach((button) => {
      const selected = button.dataset.view === view;
      button.classList.toggle('is-on', selected);
      if (selected) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    });
    render();
  }

  // ------------------------------------------------------------ auth
  function showAuthError(text) {
    const el = $('#authError');
    el.textContent = text;
    el.hidden = false;
  }

  function forceLogout() {
    disposeView();
    $('#view').replaceChildren();
    state.token = '';
    state.user = null;
    localStorage.removeItem('pi_token');
    $('#app').hidden = true;
    $('#pwdModal').hidden = true;
    if ($('#userManager').open) $('#userManager').close();
    dataCache.clear();
    $('#authScreen').hidden = false;
  }

  async function enterApp(user) {
    state.user = user;
    if (user.mustChangePassword) {
      showPasswordModal(true);
      return;
    }
    await loadMeta();
    $('#btnUsers').hidden = user.role !== 'admin';
    $('#authScreen').hidden = true;
    $('#app').hidden = false;
    $('#userName').textContent = user.displayName || user.username;
    switchView(state.view);
  }

  async function loadMeta() {
    const [health, dates] = await Promise.all([api('/api/health'), api('/api/meta/dates')]);
    state.health = health;
    state.dates = dates.dates || [];
    const today = latestCompletedDay();
    const within = state.dates.filter((d) => d <= today);
    state.date = within.length ? within[within.length - 1] : state.dates[state.dates.length - 1] || health.dateTo;
    $('#dateInput').textContent = state.date;
    $('#dbInfo').textContent = `${health.days} days · db ${num(health.sizeMb, 0)} MB · ${health.dateFrom} ~ ${health.dateTo}`;
    const ver = document.getElementById('ver');
    if (ver) ver.textContent = 'Release v' + APP_VERSION;
  }

  $('#authForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = $('#authSubmit');
    btn.disabled = true;
    $('#authError').hidden = true;
    try {
      const payload = { username: $('#username').value.trim(), password: $('#password').value };
      const res = await apiPost('/api/auth/login', payload);
      state.token = res.token;
      localStorage.setItem('pi_token', res.token);
      $('#password').value = '';
      await enterApp(res.user);
    } catch (err) {
      forceLogout();
      showAuthError(ERROR_TEXT[err.code] || err.message);
    } finally {
      btn.disabled = false;
    }
  });


  $$('#tabs .tab').forEach((b) => b.addEventListener('click', () => switchView(b.dataset.view)));
  const calendar = $('#dateCalendar');
  let calendarMonth = 0;
  let calendarValues = [];
  let calendarDate = '';
  let onCalendarPick;
  function calendarIndex(value) {
    const [year, month] = value.split('-').map(Number);
    return year * 12 + month - 1;
  }
  function openCalendar(value, values, onPick) {
    if (!value || !values.length) return;
    calendarValues = values;
    calendarDate = value;
    calendarMonth = calendarIndex(value);
    onCalendarPick = onPick;
    $('#calendarScope').hidden = onPick !== setDashboardDate;
    $$('#calendarScope button').forEach(button => button.classList.toggle('is-on', button.dataset.future === String(!!state.showFuture)));
    $('#dateSearch').value = '';
    showCalendarMonth();
    calendar.showModal();
  }
  function showCalendarMonth() {
    const year = Math.floor(calendarMonth / 12);
    const month = calendarMonth % 12;
    const first = new Date(year, month, 1);
    const monthKey = year + '-' + String(month + 1).padStart(2, '0');
    $('#calendarMonth').textContent = first.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
    $('#calendarError').hidden = true;
    const headings = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(day => '<span>' + day + '</span>').join('');
    const blanks = '<span></span>'.repeat(first.getDay());
    const days = Array.from({ length: new Date(year, month + 1, 0).getDate() }, (_, index) => {
      const value = monthKey + '-' + String(index + 1).padStart(2, '0');
      return '<button type="button" data-date="' + value + '" aria-pressed="' + (value === calendarDate) + '"' +
        (calendarValues.includes(value) ? '' : ' disabled') + '>' + (index + 1) + '</button>';
    }).join('');
    $('#calendarDays').innerHTML = headings + blanks + days;
    calendar.querySelector('[data-step="-1"]').disabled = calendarMonth <= calendarIndex(calendarValues[0]);
    calendar.querySelector('[data-step="1"]').disabled = calendarMonth >= calendarIndex(calendarValues[calendarValues.length - 1]);
  }
  function pickCalendarDate(value) {
    calendar.close();
    onCalendarPick(value);
  }
  function setDashboardDate(value) {
    if (!value) return;
    state.date = value;
    $('#dateInput').textContent = value;
    state.mapNode = null;
    state.mapPoint = null;
    state.forecast.idx = 0;
    render();
  }
  $('#dateInput').addEventListener('click', () => openCalendar(state.date, dashboardDates(), setDashboardDate));
  calendar.addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (button?.dataset.future !== undefined) {
      state.showFuture = button.dataset.future === 'true';
      calendarValues = dashboardDates();
      if (!calendarValues.includes(state.date)) setDashboardDate(calendarValues.at(-1));
      else { state.mapPoint = null; render(); }
      $$('#calendarScope button').forEach(item => item.classList.toggle('is-on', item === button));
      showCalendarMonth();
    }
    if (button?.dataset.step) {
      calendarMonth += Number(button.dataset.step);
      showCalendarMonth();
    }
    if (button?.dataset.date) pickCalendarDate(button.dataset.date);
  });
  $('#calendarSearch').addEventListener('submit', (event) => {
    event.preventDefault();
    const value = $('#dateSearch').value.trim();
    if (calendarValues.includes(value)) return pickCalendarDate(value);
    $('#calendarError').textContent = 'Enter an available date in YYYY-MM-DD format.';
    $('#calendarError').hidden = false;
  });
  $('#calendarCancel').addEventListener('click', () => calendar.close());
  $('#btnLatest').addEventListener('click', () => setDashboardDate(dashboardDates().at(-1)));
  $('#btnExport').addEventListener('click', exportReport);
  $('#userBtn').addEventListener('click', (e) => {
    e.stopPropagation();
    $('#userPop').hidden = !$('#userPop').hidden;
  });
  document.addEventListener('click', () => { $('#userPop').hidden = true; });

  $('#btnLogout').addEventListener('click', async () => {
    try { await apiPost('/api/auth/logout', {}); } catch (e) { /* ignore */ }
    forceLogout();
  });

  function showPasswordModal(required = false) {
    $('#pwdTitle').textContent = required ? 'Set a permanent password' : 'Change password';
    $('#pwdModal').hidden = false;
    $('#pwdError').hidden = true;
    $('#pwdCancel').textContent = required ? 'Sign out' : 'Cancel';
    ['oldPwd', 'newPwd', 'confirmPwd'].forEach(id => { document.getElementById(id).value = ''; });
    $('#oldPwd').focus();
  }
  $('#btnChangePwd').addEventListener('click', () => showPasswordModal());
  $('#pwdCancel').addEventListener('click', async () => {
    if (state.user?.mustChangePassword) {
      try { await apiPost('/api/auth/logout', {}); } finally { forceLogout(); }
    } else $('#pwdModal').hidden = true;
  });
  $('#pwdSave').addEventListener('click', async () => {
    const el = $('#pwdError');
    const password = $('#newPwd').value;
    if (password.length < 8 || password !== $('#confirmPwd').value) {
      el.textContent = 'Enter matching new passwords of at least 8 characters.';
      el.hidden = false;
      return;
    }
    const button = $('#pwdSave');
    button.disabled = true;
    try {
      const res = await apiPost('/api/auth/change-password', { oldPassword: $('#oldPwd').value, newPassword: password });
      const required = state.user.mustChangePassword;
      state.token = res.token;
      state.user = res.user;
      localStorage.setItem('pi_token', res.token);
      $('#pwdModal').hidden = true;
      ['oldPwd', 'newPwd', 'confirmPwd'].forEach(id => { document.getElementById(id).value = ''; });
      if (required) await enterApp(res.user);
    } catch (e) {
      el.textContent = ERROR_TEXT[e.code] || e.message;
      el.hidden = false;
    } finally { button.disabled = false; }
  });

  const manager = $('#userManager');
  function setUserAction() {
    const reset = $('#userAction').value === 'reset';
    $('#userNewRow').hidden = reset;
    $('#userTargetRow').hidden = !reset;
    $('#userSave').textContent = reset ? 'Reset password' : 'Create account';
    $('#tempPassword').value = '';
  }
  async function loadUsers() {
    const { users } = await api('/api/admin/users');
    const target = $('#userTarget');
    const previous = target.value;
    target.replaceChildren(...users.filter(user => user.role !== 'admin').map(user => new Option(user.username, user.username)));
    if ([...target.options].some(option => option.value === previous)) target.value = previous;
    $('#userList').replaceChildren(...users.map(user => {
      const li = document.createElement('li');
      li.textContent = user.username + ' · ' + (user.role === 'admin' ? 'Administrator' : user.mustChangePassword ? 'Temporary password' : 'Viewer');
      return li;
    }));
  }
  $('#btnUsers').addEventListener('click', async () => {
    $('#userFeedback').textContent = '';
    $('#userAction').value = 'create';
    setUserAction();
    manager.showModal();
    try { await loadUsers(); } catch (e) { $('#userFeedback').textContent = e.message; }
  });
  $('#userCancel').addEventListener('click', () => manager.close());
  $('#userAction').addEventListener('change', setUserAction);
  manager.addEventListener('close', () => { $('#tempPassword').value = ''; });
  $('#userForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    const reset = $('#userAction').value === 'reset';
    const button = $('#userSave');
    button.disabled = true;
    try {
      await apiPost(reset ? '/api/admin/users/reset-password' : '/api/admin/users', {
        username: reset ? $('#userTarget').value : $('#newUser').value.trim(),
        password: $('#tempPassword').value,
      });
      $('#tempPassword').value = '';
      $('#userFeedback').textContent = reset ? 'Password reset. Previous sessions were signed out.' : 'Account created.';
      await loadUsers();
    } catch (e) { $('#userFeedback').textContent = e.message; }
    finally { button.disabled = false; }
  });

  function verifySession() {
    if (state.token) api('/api/auth/me').catch(() => {});
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) verifySession(); });
  setInterval(() => { if (!document.hidden) verifySession(); }, 60000);

  // ------------------------------------------------------------ bootstrap
  const hashView = location.hash.slice(1);
  if (VIEWS[hashView]) state.view = hashView;
  if (state.token) {
    api('/api/auth/me').then((res) => enterApp(res.user)).catch(() => forceLogout());
  }
})();