/* PowerInsight Web 版（Release v1.1）
 * 同源调用 server/app.py 的 24 个数据接口 + 4 个认证接口，自绘 canvas 图表，零第三方依赖。
 * 四个界面与 modules/ 的四个板块对应：地图 / 电价 / 供需 / 预测。
 * 口径与图表类型对齐 analytics/ 原页面（供需态势、气象与机组、现货与节点电价、
 * 断面阻塞、电价预测与相似日、用户用电偏差、自动报告）。
 */
(() => {
  'use strict';

  const APP_VERSION = '1.1.0';

  const C = {
    bg: '#0b1220', card: '#141c2f', cardAlt: '#1a2440', border: '#232d45',
    primary: '#4c8dff', accent: '#ffb703', good: '#2a9d8f', bad: '#d62828',
    warn: '#e9a13b', text: '#e9edf5', dim: '#c3cbda', muted: '#8b97ad',
    wind: '#4cc9f0', solar: '#ffb703', hydro: '#06a77d', thermal: '#8d99ae', tie: '#b5179e',
  };

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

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
    NO_DATA: '该日期没有数据', AUTH_FAILED: '账号或密码不正确', AUTH_REQUIRED: '未登录或登录已过期',
    USER_EXISTS: '这个账号已被注册', ACCOUNT_DISABLED: '账号已被停用', REGISTER_CLOSED: '本机已关闭注册',
    INVALID_PARAM: '参数不合法', NETWORK: '连不上数据服务', TIMEOUT: '请求超时',
  };

  class ApiErr extends Error {
    constructor(payload) {
      const err = (payload && payload.error) || {};
      super(err.message || '请求失败');
      this.code = err.code || 'UNKNOWN';
      this.status = (payload && payload.status) || 0;
    }
  }

  async function api(path, params) {
    const qs = params
      ? '?' + Object.entries(params)
        .filter(([, v]) => v !== undefined && v !== null && v !== '')
        .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&')
      : '';
    let res;
    try {
      res = await fetch(path + qs, { headers: state.token ? { Authorization: `Bearer ${state.token}` } : {} });
    } catch (e) {
      throw new ApiErr({ error: { code: 'NETWORK', message: '连不上数据服务，确认 python3 server/app.py 在跑' } });
    }
    let json = null;
    try {
      json = await res.json();
    } catch (e) {
      throw new ApiErr({ error: { code: 'BAD_JSON', message: `响应不是 JSON（HTTP ${res.status}）` }, status: res.status });
    }
    if (!res.ok || json.success === false) {
      const err = new ApiErr(json);
      err.status = res.status;
      if ((err.code === 'AUTH_REQUIRED' || res.status === 401) && err.code !== 'AUTH_FAILED') forceLogout();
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
      throw new ApiErr({ error: { code: 'NETWORK', message: '连不上数据服务' } });
    }
    const json = await res.json().catch(() => ({}));
    if (!res.ok || json.success === false) {
      const err = new ApiErr(json);
      err.status = res.status;
      throw err;
    }
    return json;
  }

  // ------------------------------------------------------------ 通用件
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

  // ------------------------------------------------------------ 图表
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
        ctx.fillText(o.emptyText || '暂无数据', w / 2, h / 2);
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
        ctx.beginPath(); ctx.strokeStyle = 'rgba(139,151,173,0.65)'; ctx.setLineDash([3, 3]);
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
    canvas.addEventListener('mousemove', (e) => {
      const sc = canvas._scale;
      if (!sc) return;
      const rect = canvas.getBoundingClientRect();
      const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left - sc.padL) / (sc.w - sc.padL - sc.padR)));
      const idx = Math.round(ratio * (sc.count - 1));
      const label = (sc.labels && sc.labels[idx]) || `#${idx + 1}`;
      const rows = sc.series.map((s) => (Number.isFinite(s.data[idx])
        ? `<div class="t-row"><span><i style="background:${s.color || C.primary}"></i>${esc(s.label || '')}</span><b>${num(s.data[idx], 1)}</b></div>`
        : '')).join('');
      if (!rows) return;
      tip.innerHTML = `<div style="color:${C.muted};margin-bottom:3px">${esc(label)}</div>${rows}`;
      tip.hidden = false;
      tip.style.left = `${e.clientX}px`;
      tip.style.top = `${e.clientY - 6}px`;
    });
    canvas.addEventListener('mouseleave', () => { tip.hidden = true; });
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
        ctx.fillText('暂无数据', w / 2, h / 2);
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
    const stops = [[26, 48, 92], [76, 141, 255], [255, 183, 3], [214, 40, 40]];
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
        ctx.fillText('暂无数据', w / 2, h / 2);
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
          ctx.fillStyle = Number.isFinite(v) ? heatColor((v - lo) / (hi - lo || 1)) : '#161f33';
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
      tip.innerHTML = `<div style="color:${C.muted};margin-bottom:3px">${esc(g.rows[r])} · 第 ${c + 1} 点</div>
        <div class="t-row"><span>数值</span><b>${num(v, 1)}${o.unit || ''}</b></div>`;
      tip.hidden = false;
      tip.style.left = `${e.clientX}px`;
      tip.style.top = `${e.clientY - 8}px`;
    };
    canvas.onmouseleave = () => { tip.hidden = true; };
  }

  function drawMap(canvas, nodes, selectedName, onPick) {
    const height = 320;
    const draw = () => {
      const { ctx, w, h } = setupCanvas(canvas, height);
      ctx.clearRect(0, 0, w, h);
      if (!nodes.length) return;
      const pad = 26;
      const lngs = nodes.map((n) => n.lng);
      const lats = nodes.map((n) => n.lat);
      const minLng = Math.min(...lngs); const maxLng = Math.max(...lngs);
      const minLat = Math.min(...lats); const maxLat = Math.max(...lats);
      const X = (v) => pad + ((v - minLng) / (maxLng - minLng || 1)) * (w - pad * 2);
      const Y = (v) => h - pad - ((v - minLat) / (maxLat - minLat || 1)) * (h - pad * 2);
      const topNames = new Set(nodes.slice().sort((a, b) => (Number(b.avg_price) || 0) - (Number(a.avg_price) || 0)).slice(0, 5).map((n) => n.name));
      nodes.forEach((n) => {
        const avg = Number(n.avg_price) || 0;
        const color = avg >= 400 ? C.bad : avg >= 280 ? C.accent : C.primary;
        const on = n.name === selectedName;
        ctx.beginPath(); ctx.arc(X(n.lng), Y(n.lat), on ? 6.5 : 4, 0, Math.PI * 2);
        ctx.fillStyle = color; ctx.fill();
        if (n.congested) {
          ctx.beginPath(); ctx.arc(X(n.lng), Y(n.lat), on ? 11 : 8.5, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(214,40,40,.75)'; ctx.lineWidth = 1.4; ctx.stroke();
        }
        if (on || topNames.has(n.name)) {
          ctx.fillStyle = on ? C.text : C.dim;
          ctx.font = `${on ? '600 ' : ''}11px -apple-system, sans-serif`;
          ctx.fillText(n.name, X(n.lng) + 9, Y(n.lat) + 4);
        }
      });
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

  // ------------------------------------------------------------ 地图页
  async function viewMap(root) {
    const date = state.date;
    const [ov, nd, heatData] = await Promise.all([
      api('/api/map/overview', { date }),
      api('/api/map/nodes', { date }),
      api('/api/node/heat', { date }),
    ]);
    const nodes = nd.nodes || [];
    if (!state.mapNode || !nodes.some((n) => n.name === state.mapNode)) {
      state.mapNode = nodes.length ? nodes[0].name : null;
    }
    const curve = state.mapNode ? await api('/api/map/node/curve', { date, node: state.mapNode }) : { series: [] };
    const o = ov.overview || {};
    const cur = nodes.find((n) => n.name === state.mapNode) || {};
    const blocked = nodes.filter((n) => n.congested).length;

    root.innerHTML = `
      <div class="kpis">
        ${kpi('统调机组', num(o.totalUnits), '台')}
        ${kpi('装机容量', num(o.totalCapacityMw), 'MW')}
        ${kpi('开机占比', num(o.openRatio, 1), '%', C.good)}
        ${kpi('节点均价', num(cur.avg_price || o.avgPrice, 1), '元/MWh')}
        ${kpi('阻塞节点', `${num(blocked)} / ${nodes.length}`, '', C.accent)}
      </div>

      <div class="split">
        ${card('节点分布', '真实经纬度归一化，颜色=当日均价；点击圆点查看曲线', `
          <div class="chart-box"><canvas id="mapCanvas"></canvas></div>
          <div class="map-legend"><span><i style="background:${C.primary}"></i>&lt; 280</span>
            <span><i style="background:${C.accent}"></i>280–400</span>
            <span><i style="background:${C.bad}"></i>≥ 400</span>
            <span><i class="ring"></i>红圈=阻塞</span></div>`)}
        ${card(state.mapNode || '单节点曲线', `${esc(cur.city || '')} · ${esc(cur.region || '')} · ${esc(cur.voltage || '')}`, `
          <div class="chart-box"><canvas id="nodeCanvas"></canvas></div>
          <div class="rows">
            <div class="row"><span class="row-label">当日最高</span><span class="row-value">${num(cur.max_price, 1)} 元/MWh</span></div>
            <div class="row"><span class="row-label">当日最低</span><span class="row-value">${num(cur.min_price, 1)} 元/MWh</span></div>
            <div class="row"><span class="row-label">当日均价</span><span class="row-value">${num(cur.avg_price, 1)} 元/MWh</span></div>
            <div class="row"><span class="row-label">阻塞标记</span><span class="row-value">${cur.congested ? '阻塞' : '正常'}</span></div>
          </div>`)}
      </div>

      ${card('节点电价热力图 · 节点 × 时点', '纵轴 37 个节点（按均价排序），横轴 96 点；越暖越贵', `
        <div class="chart-box"><canvas id="heatCanvas"></canvas></div>`)}

      <div class="split">
        ${card('分地市机组', '机组数（台）', `
          ${barList((ov.cities || []).map((c) => ({ label: c.city, value: c.units })), { unit: ' 台' })}
          <div class="card-sub" style="margin-top:8px">开机率：${(ov.cities || []).map((c) => `${esc(c.city)} ${num(c.open_rate, 1)}%`).join(' · ')}</div>`)}
        ${card('机组类型结构', '按装机容量占比', `<div class="chart-box"><canvas id="typeDonut"></canvas></div>`)}
      </div>

      ${card('分集团装机与开机', '按装机容量排序，单位 MW', `
        ${barList((ov.groups || []).map((g) => ({ label: g.grp, value: g.capacity_mw, color: C.good })), { unit: ' MW' })}`)}

      ${card('节点列表', '按当日均价排序，点击切换上方曲线', `
        ${table(['节点', '区域', '电压', '均价', '最高', '最低', '状态'],
    nodes.map((n) => [
      `<button class="link" data-node="${esc(n.name)}">${esc(n.name)}</button>`,
      `${esc(n.city || '')} ${esc(n.region || '')}`, esc(n.voltage || ''),
      num(n.avg_price, 1), num(n.max_price, 1), num(n.min_price, 1),
      n.congested ? '<span class="badge">阻塞</span>' : '—',
    ]), { max: 420 })}`)}
    `;

    drawMap($('#mapCanvas', root), nodes, state.mapNode, (name) => {
      state.mapNode = name;
      render();
    });

    const nodeCanvas = $('#nodeCanvas', root);
    chart(nodeCanvas, {
      series: [{ label: state.mapNode || '', color: C.primary, data: (curve.series || []).map((p) => p.price) }],
      labels: timeLabels((curve.series || []).length || 96),
      height: 208,
      zeroBased: true,
    });
    bindTip(nodeCanvas);

    heat($('#heatCanvas', root), {
      rowLabels: heatData.nodes,
      colCount: (heatData.times || []).length,
      colLabels: heatData.times,
      values: heatData.grid,
      height: 340,
      unit: ' 元/MWh',
    });

    donut($('#typeDonut', root), (ov.types || []).map((t, i) => ({
      label: t.unit_type || t.typ || t.type || t.name || '其他',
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

  // ------------------------------------------------------------ 电价页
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
    const cat = sp.series[state.price.category] || {};
    const da = cat.da || {};
    const rt = cat.rt || {};
    const sum = (sp.summary || []).find((s) => s.category === state.price.category)
      || (sp.summary || []).find((s) => s.category === '全部类型') || (sp.summary || [])[0] || {};
    const st = spread.stats || {};

    root.innerHTML = `
      <div class="card-head" style="margin-bottom:10px">
        <div class="seg-row">${seg('cat', [
    { key: '全部类型', label: '全部' }, { key: '新能源', label: '新能源' }, { key: '火电', label: '火电' },
  ], state.price.category)}
        ${seg('pts', [{ key: 96, label: '96 点' }, { key: 24, label: '24 点' }], state.price.points)}</div>
        <span class="badge">${esc(sp.date)} · ${num(sp.points)} 点</span>
      </div>

      <div class="kpis">
        ${kpi('日前均价', num(sum.da_price, 1), '元/MWh', C.primary)}
        ${kpi('实时均价', num(sum.rt_price, 1), '元/MWh', C.good)}
        ${kpi('日前电量', num(sum.da_energy, 0), 'MWh')}
        ${kpi('实时电量', num(sum.rt_energy, 0), 'MWh')}
        ${kpi('早高峰', num(sum.morning_price, 1), '元/MWh')}
        ${kpi('午间', num(sum.noon_price, 1), '元/MWh', C.accent)}
        ${kpi('晚高峰', num(sum.evening_price, 1), '元/MWh', C.bad)}
      </div>

      ${card('出清价格曲线 · 日前 vs 实时', `${state.price.category} · ${num(sp.points)} 点`, `
        <div class="chart-box"><canvas id="spotCanvas"></canvas></div>
        <div id="spotLegend"></div>`)}

      <div class="split">
        ${card('日前 − 实时价差', `正 ${num(st.positive, 0)} 点 · 负 ${num(st.negative, 0)} 点 · 零 ${num(st.zero, 0)} 点`, `
          <div class="chart-box"><canvas id="spreadCanvas"></canvas></div>
          <div class="rows">
            <div class="row"><span class="row-label">最大价差</span><span class="row-value">${num(st.max, 1)}</span></div>
            <div class="row"><span class="row-label">最小价差</span><span class="row-value">${num(st.min, 1)}</span></div>
          </div>`)}
        ${card('价差结构', '按点数占比', `<div class="chart-box"><canvas id="spreadDonut"></canvas></div>`)}
      </div>

      ${card('节点电价热力图 · 节点 × 时点', '横轴 96 点，纵轴按当日均价排序', `
        <div class="chart-box"><canvas id="priceHeat"></canvas></div>`)}

      <div class="split">
        ${card(`中长期分时段成交 · ${month}`, '24 个时段电量与均价', `
          <div class="chart-box"><canvas id="tradeBar"></canvas></div>
          <div class="rows">
            <div class="row"><span class="row-label">成交电量</span><span class="row-value">${num(trade.summary && trade.summary.volume, 0)} MWh</span></div>
            <div class="row"><span class="row-label">加权均价</span><span class="row-value">${num(trade.summary && trade.summary.price, 1)} 元/MWh</span></div>
          </div>`)}
        ${card('逐日融合成交', '加权均价（元/MWh）', `
          <div class="chart-box"><canvas id="fusedCanvas"></canvas></div>`)}
      </div>

      ${card(`煤价与库存 · ${month}`, '各热值现货价 + 港口库存（右轴缩放为虚线）', `
        <div class="chart-box"><canvas id="coalCanvas"></canvas></div>
        <div id="coalLegend"></div>`)}
    `;

    const spotCanvas = $('#spotCanvas', root);
    chart(spotCanvas, {
      series: [
        { label: '日前', color: C.primary, data: da.values || [], width: 2 },
        { label: '实时', color: C.good, data: rt.values || [], width: 1.6 },
      ],
      labels: da.times || timeLabels(sp.points),
      height: 250,
      zeroBased: true,
      fill: false,
    });
    bindTip(spotCanvas);
    $('#spotLegend', root).innerHTML = legendHTML(spotCanvas._opts.series);
    bindLegend($('#spotLegend', root), spotCanvas);

    const spCanvas = $('#spreadCanvas', root);
    chart(spCanvas, {
      series: [{ label: '价差', color: C.accent, data: (spread.series || []).map((p) => p.spread) }],
      labels: (spread.series || []).map((p) => p.time),
      height: 190,
      zeroBased: true,
    });
    bindTip(spCanvas);

    donut($('#spreadDonut', root), [
      { label: '正价差', value: st.positive || 0, color: C.bad },
      { label: '负价差', value: st.negative || 0, color: C.good },
      { label: '零价差', value: st.zero || 0, color: C.muted },
    ], {
      height: 190,
      centerLabel: num((st.positive || 0) + (st.negative || 0) + (st.zero || 0)),
      centerSub: '点数',
    });

    heat($('#priceHeat', root), {
      rowLabels: heatData.nodes,
      colCount: (heatData.times || []).length,
      colLabels: heatData.times,
      values: heatData.grid,
      height: 300,
      unit: ' 元/MWh',
    });

    const periods = (trade.periods || []).filter((p) => p.trade_type === '汇总数据');
    chart($('#tradeBar', root), {
      bars: true,
      series: [{ label: '电量', color: C.primary, data: periods.map((p) => p.volume) }],
      labels: periods.map((p) => (p.period || '').slice(0, 5)),
      height: 190,
      zeroBased: true,
    });

    const fusedCanvas = $('#fusedCanvas', root);
    chart(fusedCanvas, {
      series: [{ label: '加权均价', color: C.accent, data: (trade.fused || []).map((f) => f.weighted_avg) }],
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
      coalSeries.push({ label: '港口库存(缩放)', color: C.muted, data: stock.map((v) => v * scale), dashed: true });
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

  // ------------------------------------------------------------ 供需页
  async function viewSupply(root) {
    const date = state.date;
    const [so, cg, wx, ld, ms] = await Promise.all([
      api('/api/supply/overview', { date, dataType: state.supply.dataType }),
      api('/api/supply/congestion', { date }),
      api('/api/supply/weather', { date }),
      api('/api/supply/load', { date }),
      api('/api/month/supply'),
    ]);
    const s = so.series || {};
    const st = so.stats || {};
    const el = state.supply.element;
    const cities = wx.cities || [];
    const picked = cities.filter((c) => c.element === el).sort((a, b) => b.avg_value - a.avg_value);
    const elements = Array.from(new Set(cities.map((c) => c.element)));
    const elLabel = {
      temperature: '气温 ℃', windSpeed: '风速 m/s', irradiance: '辐照 W/m²', humidity: '湿度 %',
      precipitationProb: '降水概率 %', pressure: '气压 hPa', cloudCover: '云量 %',
      rainfall: '降水量 mm', windDirection: '风向 °', dewPoint: '露点 ℃', feelsLike: '体感 ℃',
    };
    const months = (ms.months || []).slice(-12);

    root.innerHTML = `
      <div class="card-head" style="margin-bottom:10px"><div>${seg('dtype', [
    { key: '日前', label: '日前' }, { key: '实时', label: '实时' },
  ], state.supply.dataType)}</div><span class="badge">${esc(so.date)} · ${num((so.times || []).length)} 点</span></div>

      <div class="kpis">
        ${kpi('统调负荷峰值', num(st.load_peak, 0), 'MW', C.bad)}
        ${kpi('负荷谷值', num(st.load_valley, 0), 'MW', C.good)}
        ${kpi('日均负荷', num(st.load_avg, 0), 'MW')}
        ${kpi('负荷率', num(Number(st.load_rate) <= 1.5 ? Number(st.load_rate) * 100 : st.load_rate, 1), '%')}
        ${kpi('新能源占比', num(st.renew_share, 1), '%', C.good)}
        ${kpi('出清空间均值', num(st.space_avg, 0), 'MW', C.accent)}
      </div>

      ${card('负荷与新能源出力', '点击图例可隐藏/显示曲线，单位 MW', `
        <div class="chart-box"><canvas id="supCanvas"></canvas></div>
        <div id="supLegend"></div>`)}

      <div class="split">
        ${card('电源结构（堆叠）', '风电 / 光伏 / 水电 / 非市场化火电', `
          <div class="chart-box"><canvas id="stackCanvas"></canvas></div>
          <div class="legend"><span><i style="background:${C.wind}"></i>风电</span><span><i style="background:${C.solar}"></i>光伏</span>
            <span><i style="background:${C.hydro}"></i>水电</span><span><i style="background:${C.thermal}"></i>非市场化火电</span></div>`)}
        ${card('出清空间', '负荷 − 非市场化机组出力 − 新能源', `
          <div class="chart-box"><canvas id="spaceCanvas"></canvas></div>
          <div class="rows">
            <div class="row"><span class="row-label">日均出清空间</span><span class="row-value">${num(st.space_avg, 0)} MW</span></div>
            <div class="row"><span class="row-label">受阻断面</span><span class="row-value">${num((cg.day || {}).blocked_sections, 0)} 个</span></div>
            <div class="row"><span class="row-label">受阻电量</span><span class="row-value">${num((cg.day || {}).total_block_mwh || (cg.day || {}).block_mwh, 0)} MWh</span></div>
          </div>`)}
      </div>

      ${card('断面阻塞排行', `当日 ${num((cg.day || {}).blocked_sections, 0)} 个断面受阻`, `
        ${barList((cg.sections || []).map((x) => ({ label: x.section, value: x.block_mwh, color: C.bad })), { unit: ' MWh' })}
        <div class="chart-box" style="margin-top:10px"><canvas id="cgCanvas"></canvas></div>
        ${table(['断面', '受阻点数', '受阻小时', '受阻电量 MWh', '最大价差'],
    (cg.sections || []).map((x) => [esc(x.section), num(x.block_count, 0), num(x.block_hours, 1), num(x.block_mwh, 0), num(x.max_spread, 1)]),
    { max: 220 })}`)}

      <div class="split">
        ${card('气象要素 · 10 城', '当日均值，可切换要素', `
          ${seg('we', elements.map((k) => ({ key: k, label: (elLabel[k] || k).split(' ')[0] })), el)}
          ${barList(picked.map((c) => ({ label: c.city, value: c.avg_value, color: C.wind })), { decimals: 1 })}
          <div class="card-sub" style="margin-top:8px">${esc(elLabel[el] || el)} · 最高 ${num(Math.max(...picked.map((c) => c.max_value)), 1)} / 最低 ${num(Math.min(...picked.map((c) => c.min_value)), 1)}</div>`)}
        ${card('用电预测偏差', `户数 ${num((ld.day || {}).account_count, 0)} · 偏差率 ${num((ld.day || {}).deviation_rate, 2)}%`, `
          ${barList((ld.industries || []).map((x) => ({
    label: x.industry, value: x.deviation_rate,
    color: Number(x.deviation_rate) >= 0 ? C.bad : C.good,
  })), { decimals: 2, unit: ' %' })}
          ${table(['行业', '预测 MWh', '实际 MWh', '偏差'],
    (ld.industries || []).map((x) => [esc(x.industry), num(x.pred_mwh, 1), num(x.act_mwh, 1), `${num(x.deviation_rate, 2)}%`]),
    { max: 200 })}`)}
      </div>

      ${card('月度供需（近 12 个月）', '月均负荷与月峰荷', `
        <div class="chart-box"><canvas id="monthCanvas"></canvas></div>
        ${table(['月份', '天数', '峰荷 MW', '谷荷 MW', '均荷 MW', '新能源占比'],
    months.map((m) => [esc(m.month), num(m.days, 0), num(m.peak_load_mw, 0), num(m.valley_load_mw, 0),
      num(m.avg_load_mw, 0), `${num(Number(m.renew_share) * (Number(m.renew_share) <= 1.5 ? 100 : 1), 1)}%`]))}`)}
    `;

    const supCanvas = $('#supCanvas', root);
    const supSeries = [
      { label: '负荷', color: C.primary, data: s.load || [], width: 2 },
      { label: '风电', color: C.wind, data: s.wind || [] },
      { label: '光伏', color: C.solar, data: s.solar || [] },
      { label: '水电', color: C.hydro, data: s.hydro || [] },
      { label: '非市场化火电', color: C.thermal, data: s.nonMarketFire || [] },
      { label: '出清空间', color: C.tie, data: s.clearingSpace || [] },
    ];
    chart(supCanvas, { series: supSeries, labels: so.times || timeLabels(96), height: 260, fill: false, zeroBased: true });
    bindTip(supCanvas);
    $('#supLegend', root).innerHTML = legendHTML(supCanvas._opts.series);
    bindLegend($('#supLegend', root), supCanvas);

    chart($('#stackCanvas', root), {
      series: [
        { label: '风电', color: C.wind, data: s.wind || [] },
        { label: '光伏', color: C.solar, data: s.solar || [] },
        { label: '水电', color: C.hydro, data: s.hydro || [] },
        { label: '非市场化火电', color: C.thermal, data: s.nonMarketFire || [] },
      ],
      labels: so.times || timeLabels(96),
      height: 200,
      stack: true,
    });

    const spaceCanvas = $('#spaceCanvas', root);
    chart(spaceCanvas, {
      series: [{ label: '出清空间', color: C.accent, data: s.clearingSpace || [] }],
      labels: so.times || timeLabels(96),
      height: 200,
      zeroBased: true,
    });
    bindTip(spaceCanvas);

    const cgCanvas = $('#cgCanvas', root);
    chart(cgCanvas, {
      series: [{ label: '断面价差', color: C.bad, data: (cg.curve || []).map((p) => p.spread) }],
      labels: (cg.curve || []).map((p) => p.time),
      height: 220,
      zeroBased: true,
    });
    bindTip(cgCanvas);

    const monthCanvas = $('#monthCanvas', root);
    chart(monthCanvas, {
      series: [
        { label: '月均负荷', color: C.primary, data: months.map((m) => m.avg_load_mw) },
        { label: '月峰荷', color: C.accent, data: months.map((m) => m.peak_load_mw), dashed: true },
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

  // ------------------------------------------------------------ 预测页
  const shiftDate = (d, days) => {
    const t = new Date(`${d}T00:00:00`);
    t.setDate(t.getDate() + days);
    return t.toISOString().slice(0, 10);
  };

  async function viewForecast(root) {
    const horizon = state.forecast.horizon;
    const month = state.date.slice(0, 7);
    const backDate = shiftDate(state.date, -5);
    const calls = [api('/api/forecast/similar', { runDate: state.forecast.runDate || backDate })];
    if (horizon === 'multi') calls.push(api('/api/forecast/multi', { runDate: state.date }));
    if (horizon === 'ten') calls.push(api('/api/forecast/ten', {}));
    if (horizon === 'month') calls.push(api('/api/forecast/month', { month }));
    const acc = await api('/api/forecast/accuracy', { runDate: state.forecast.runDate || backDate });
    const [sim, fc] = await Promise.all(calls);
    const days = (fc && fc.days) || [];
    const series = (fc && fc.series) || [];
    const pointSize = (fc && fc.pointSize) || 96;
    const idx = Math.min(state.forecast.idx, Math.max(0, series.length - 1));
    const active = series[idx] || { values: [] };
    const priceField = horizon === 'multi' ? ['early_avg', 'noon_avg', 'evening_avg'] : ['early', 'noon', 'evening'];
    const evaluated = (acc.days || []).filter((d) => d.mape != null);

    root.innerHTML = `
      <div class="card-head" style="margin-bottom:10px">
        <div>${seg('horizon', [
    { key: 'multi', label: '多日 4 天' }, { key: 'ten', label: '旬度 10 天' }, { key: 'month', label: '月度 31 天' },
  ], horizon)}</div>
        <span class="badge">${esc(fc.runDate || '')} 运行 · ${esc(fc.month || month)}</span>
      </div>

      <div class="kpis">
        ${kpi('预测目标日', active.date || '—', '')}
        ${kpi('早高峰', num(days[idx] && days[idx][priceField[0]], 1), '元/MWh')}
        ${kpi('午间', num(days[idx] && days[idx][priceField[1]], 1), '元/MWh', C.accent)}
        ${kpi('晚高峰', num(days[idx] && days[idx][priceField[2]], 1), '元/MWh', C.bad)}
        ${kpi('日均', num(days[idx] && (days[idx].arith_mean || days[idx].mean), 1), '元/MWh')}
        ${kpi('回测 MAPE', evaluated.length ? `${num(evaluated[evaluated.length - 1].mape, 2)}%` : '—', '', C.accent)}
      </div>

      <div class="split">
        ${card('预测曲线', `${esc(active.date || '')} · ${num(pointSize)} 点`, `
          <div class="chart-box"><canvas id="fcChart"></canvas></div>`)}
        ${card('逐日汇总', '点击行切换上方曲线', `
          ${table(['目标日', '早高峰', '午间', '晚高峰', '均价'],
    days.map((d, i) => [
      `<button class="link" data-day="${i}" style="${i === idx ? `color:${C.accent}` : ''}">${esc(d.target_date || d.date)}</button>`,
      num(d[priceField[0]], 1), num(d[priceField[1]], 1), num(d[priceField[2]], 1),
      num(d.arith_mean || d.mean, 1),
    ]), { max: 320 })}`)}
      </div>

      <div class="split">
        ${card('预测精度回测', `运行日 ${esc(acc.runDate || '')} · 与真实日前电价逐点对比`, `
          ${table(['目标日', '状态', 'MAPE', '偏差', '预测均价', '实际均价'],
    (acc.days || []).map((d) => [esc(d.date), d.status, d.mape == null ? '—' : `${num(d.mape, 2)}%`,
      d.bias == null ? '—' : num(d.bias, 1), num(d.predAvg, 1), num(d.actAvg, 1)]))}`)}
        ${card('相似日 Top10', `运行日 ${esc(sim.runDate || '')}`, `
          ${table(['排名', '日期', '综合', '负荷', '新能源', '出清空间'],
    (sim.ranking || []).slice(0, 10).map((r) => [
      `No.${r.rank}`, esc(r.date), `${num(r.total_rate * 100, 1)}%`, `${num(r.load_rate * 100, 0)}%`,
      `${num(r.renew_rate * 100, 0)}%`, `${num(r.space_rate * 100, 0)}%`,
    ]))}`)}
      </div>

      <p class="hint">预测结果来自离线 Python 模型落库（多日 / 旬度 / 月度 / 相似日），Web 端只读展示，不在浏览器重算。</p>
    `;

    const fcChart = $('#fcChart', root);
    chart(fcChart, {
      series: [{ label: '预测电价', color: C.primary, data: active.values || [] }],
      labels: timeLabels(pointSize),
      height: 240,
    });
    bindTip(fcChart);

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

  // ------------------------------------------------------------ 日报导出
  async function exportReport() {
    try {
      const rep = await api('/api/report/daily', { date: state.date });
      const sp = rep.spot || {};
      const su = rep.supply || {};
      const cg = rep.congestion || {};
      const ld = rep.load || {};
      const md = `# ${state.date} 陕西电力市场日报

## 一、价格
- 日前均价：${num(sp.da_price, 1)} 元/MWh（电量 ${num(sp.da_energy, 0)} MWh）
- 实时均价：${num(sp.rt_price, 1)} 元/MWh（电量 ${num(sp.rt_energy, 0)} MWh）
- 早 / 午 / 晚：${num(sp.morning_price, 1)} / ${num(sp.noon_price, 1)} / ${num(sp.evening_price, 1)} 元/MWh

## 二、供需
- 负荷峰值：${num(su.load_peak, 0)} MW，谷值：${num(su.load_valley, 0)} MW
- 日均负荷：${num(su.load_avg, 0)} MW，负荷率：${num(Number(su.load_rate) <= 1.5 ? Number(su.load_rate) * 100 : su.load_rate, 1)}%
- 新能源占比：${num(su.renew_share, 1)}%，出清空间均值：${num(su.space_avg, 0)} MW

## 三、阻塞
- 受阻断面：${num(cg.blocked_sections, 0)} 个，受阻电量：${num(cg.block_mwh, 0)} MWh

## 四、节点
- 最高价节点：${esc((rep.nodeHigh || {}).node || '—')} ${num((rep.nodeHigh || {}).avg_price, 1)} 元/MWh
- 最低价节点：${esc((rep.nodeLow || {}).node || '—')} ${num((rep.nodeLow || {}).avg_price, 1)} 元/MWh

## 五、用电
- 户数：${num(ld.account_count, 0)}，预测 ${num(ld.pred_mwh, 0)} MWh，实际 ${num(ld.act_mwh, 0)} MWh
- 偏差率：${num(ld.deviation_rate, 2)}%

> 数据口径：本地库 ${state.health ? `${state.health.dateFrom} ~ ${state.health.dateTo}` : ''}，Web 端只读展示。
`;
      const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `PowerInsight-${state.date}.md`;
      a.click();
      URL.revokeObjectURL(a.href);
    } catch (e) {
      alert(`导出失败：${ERROR_TEXT[e.code] || e.message}`);
    }
  }

  // ------------------------------------------------------------ 骨架
  const VIEWS = { map: viewMap, price: viewPrice, supply: viewSupply, forecast: viewForecast };

  async function render() {
    const root = $('#view');
    const fn = VIEWS[state.view];
    root.innerHTML = '<div class="card"><div class="empty">正在读取…</div></div>';
    try {
      await fn(root);
    } catch (e) {
      root.innerHTML = `${notice(`读取失败：${ERROR_TEXT[e.code] || e.message}`, true)}
        ${e.code === 'NO_DATA' ? notice('该日期库里没有数据，换一天再试。') : ''}`;
    }
  }

  function switchView(view) {
    state.view = view;
    if (location.hash.slice(1) !== view) history.replaceState(null, '', `#${view}`);
    $$('#tabs .tab').forEach((b) => b.classList.toggle('is-on', b.dataset.view === view));
    render();
  }

  // ------------------------------------------------------------ 登录
  let authMode = 'login';

  function setAuthMode(mode) {
    authMode = mode;
    $$('.auth-tab').forEach((b) => b.classList.toggle('is-on', b.dataset.mode === mode));
    $('#displayRow').hidden = mode !== 'register';
    $('#authSubmit').textContent = mode === 'login' ? '登 录' : '注 册';
    $('#authError').hidden = true;
  }

  function showAuthError(text) {
    const el = $('#authError');
    el.textContent = text;
    el.hidden = false;
  }

  function forceLogout() {
    state.token = '';
    state.user = null;
    localStorage.removeItem('pi_token');
    $('#app').hidden = true;
    $('#authScreen').hidden = false;
  }

  async function enterApp(user) {
    state.user = user;
    $('#authScreen').hidden = true;
    $('#app').hidden = false;
    $('#userName').textContent = user.displayName || user.username;
    await loadMeta();
    switchView(state.view);
  }

  async function loadMeta() {
    const [health, dates] = await Promise.all([api('/api/health'), api('/api/meta/dates')]);
    state.health = health;
    state.dates = dates.dates || [];
    const today = new Date().toISOString().slice(0, 10);
    const within = state.dates.filter((d) => d <= today);
    state.date = within.length ? within[within.length - 1] : state.dates[state.dates.length - 1] || health.dateTo;
    const input = $('#dateInput');
    input.min = health.dateFrom;
    input.max = health.dateTo;
    input.value = state.date;
    $('#dbInfo').textContent = `${health.days} 天 · 库 ${num(health.sizeMb, 0)} MB · ${health.dateFrom} ~ ${health.dateTo}`;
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
      if (authMode === 'register') payload.displayName = $('#displayName').value.trim();
      const res = await apiPost(authMode === 'login' ? '/api/auth/login' : '/api/auth/register', payload);
      state.token = res.token;
      localStorage.setItem('pi_token', res.token);
      $('#password').value = '';
      await enterApp(res.user);
    } catch (err) {
      showAuthError(ERROR_TEXT[err.code] || err.message);
    } finally {
      btn.disabled = false;
    }
  });

  $$('.auth-tab').forEach((b) => b.addEventListener('click', () => setAuthMode(b.dataset.mode)));

  $$('#tabs .tab').forEach((b) => b.addEventListener('click', () => switchView(b.dataset.view)));
  $('#dateInput').addEventListener('change', (e) => {
    state.date = e.target.value;
    state.mapNode = null;
    render();
  });
  $('#btnLatest').addEventListener('click', () => {
    state.date = state.dates[state.dates.length - 1];
    $('#dateInput').value = state.date;
    state.mapNode = null;
    render();
  });
  $('#btnExport').addEventListener('click', exportReport);
  $('#userBtn').addEventListener('click', (e) => {
    e.stopPropagation();
    $('#userPop').hidden = !$('#userPop').hidden;
  });
  document.addEventListener('click', () => { $('#userPop').hidden = true; });

  $('#btnLogout').addEventListener('click', async () => {
    try { await apiPost('/api/auth/logout', {}); } catch (e) { /* 忽略 */ }
    forceLogout();
  });

  $('#btnChangePwd').addEventListener('click', () => {
    $('#pwdModal').hidden = false;
    $('#pwdError').hidden = true;
    $('#oldPwd').value = '';
    $('#newPwd').value = '';
  });
  $('#pwdCancel').addEventListener('click', () => { $('#pwdModal').hidden = true; });
  $('#pwdSave').addEventListener('click', async () => {
    try {
      const res = await apiPost('/api/auth/change-password', {
        oldPassword: $('#oldPwd').value,
        newPassword: $('#newPwd').value,
      });
      state.token = res.token;
      localStorage.setItem('pi_token', res.token);
      $('#pwdModal').hidden = true;
      alert('密码已更新');
    } catch (e) {
      const el = $('#pwdError');
      el.textContent = ERROR_TEXT[e.code] || e.message;
      el.hidden = false;
    }
  });

  // ------------------------------------------------------------ 启动
  $('#hostHint').textContent = location.host;
  const hashView = location.hash.slice(1);
  if (VIEWS[hashView]) state.view = hashView;
  if (state.token) {
    api('/api/auth/me').then((res) => enterApp(res.user)).catch(() => forceLogout());
  }
})();