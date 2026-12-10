/* PowerInsight Web 版（Release）
 * 同源调用 server/app.py 的 21 个数据接口 + 4 个认证接口，自绘 canvas 图表，零第三方依赖。
 * 四个界面与 App 一一对应：地图 / 电价 / 供需 / 预测。
 */
(() => {
  'use strict';

  const APP_VERSION = '1.0.0';

  const C = {
    bg: '#0b1220',
    card: '#141c2f',
    cardAlt: '#1a2440',
    border: '#232d45',
    primary: '#4c8dff',
    accent: '#ffb703',
    good: '#2a9d8f',
    bad: '#d62828',
    warn: '#e9a13b',
    text: '#e9edf5',
    dim: '#c3cbda',
    muted: '#8b97ad',
    series: {
      load: '#4c8dff',
      wind: '#2a9d8f',
      solar: '#e8b04b',
      hydro: '#4b9be8',
      nonMarketFire: '#d62828',
      clearingSpace: '#9b7be8',
    },
  };

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const state = {
    token: localStorage.getItem('pi_token') || '',
    user: null,
    date: '',
    dates: [],
    health: null,
    view: 'map',
    mapNode: null,
    price: { category: '全部类型', type: 'da', points: 96 },
    supply: { dataType: '日前', element: 'temperature' },
    forecast: { horizon: 'multi', idx: 0 },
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
    NO_DATA: '该日期没有数据',
    AUTH_FAILED: '账号或密码不正确',
    AUTH_REQUIRED: '未登录或登录已过期',
    USER_EXISTS: '这个账号已被注册',
    ACCOUNT_DISABLED: '账号已被停用',
    REGISTER_CLOSED: '本机已关闭注册',
    INVALID_PARAM: '参数不合法',
    NETWORK: '连不上数据服务',
    TIMEOUT: '请求超时',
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
          .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
          .join('&')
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
      if (err.code === 'AUTH_REQUIRED' || res.status === 401) {
        if (err.code !== 'AUTH_FAILED') forceLogout();
      }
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

  // ---------------------------------------------------------------- 图表
  function setupCanvas(canvas, height) {
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.parentElement.clientWidth || 600;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(height * dpr);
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
      const padL = 52;
      const padR = 12;
      const padT = 12;
      const padB = 22;
      const series = (o.series || []).filter((s) => Array.isArray(s.data) && s.data.length);
      const count = series.reduce((m, s) => Math.max(m, s.data.length), 0);
      if (!count) {
        ctx.fillStyle = C.muted;
        ctx.font = '12px -apple-system, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(o.emptyText || '暂无数据', w / 2, h / 2);
        canvas._scale = null;
        return;
      }
      const values = [];
      series.forEach((s) => s.data.forEach((v) => Number.isFinite(v) && values.push(v)));
      let min = Math.min(...values);
      let max = Math.max(...values);
      if (o.zeroBased) min = Math.min(0, min);
      if (min === max) { min -= 1; max += 1; }
      const span = max - min;
      min -= span * 0.06;
      max += span * 0.06;

      const X = (i) => padL + (count === 1 ? 0 : (i / (count - 1)) * (w - padL - padR));
      const Y = (v) => padT + (1 - (v - min) / (max - min)) * (h - padT - padB);

      // 网格 + 纵轴
      ctx.strokeStyle = C.border;
      ctx.lineWidth = 1;
      ctx.fillStyle = C.muted;
      ctx.font = '10px -apple-system, sans-serif';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      for (let i = 0; i <= 4; i += 1) {
        const v = min + ((max - min) * i) / 4;
        const y = Y(v);
        ctx.beginPath();
        ctx.moveTo(padL, y);
        ctx.lineTo(w - padR, y);
        ctx.stroke();
        ctx.fillText(num(v, Math.abs(max - min) < 10 ? 1 : 0), padL - 8, y);
      }

      if (o.zeroBased && min < 0 && max > 0) {
        ctx.beginPath();
        ctx.strokeStyle = 'rgba(139,151,173,0.6)';
        ctx.setLineDash([3, 3]);
        ctx.moveTo(padL, Y(0));
        ctx.lineTo(w - padR, Y(0));
        ctx.stroke();
        ctx.setLineDash([]);
      }

      if (o.band) {
        const up = o.band.upper || [];
        const lo = o.band.lower || [];
        ctx.beginPath();
        up.forEach((v, i) => (i ? ctx.lineTo(X(i), Y(v)) : ctx.moveTo(X(i), Y(v))));
        for (let i = lo.length - 1; i >= 0; i -= 1) ctx.lineTo(X(i), Y(lo[i]));
        ctx.closePath();
        ctx.fillStyle = 'rgba(76,141,255,0.14)';
        ctx.fill();
      }

      series.forEach((s) => {
        ctx.beginPath();
        s.data.forEach((v, i) => {
          if (!Number.isFinite(v)) return;
          if (i === 0) ctx.moveTo(X(i), Y(v));
          else ctx.lineTo(X(i), Y(v));
        });
        ctx.strokeStyle = s.color || C.primary;
        ctx.lineWidth = s.width || 1.8;
        ctx.lineJoin = 'round';
        ctx.stroke();

        if (series.length === 1 && o.fill !== false) {
          const grad = ctx.createLinearGradient(0, padT, 0, h - padB);
          grad.addColorStop(0, `${s.color || C.primary}44`);
          grad.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.lineTo(X(s.data.length - 1), h - padB);
          ctx.lineTo(X(0), h - padB);
          ctx.closePath();
          ctx.fillStyle = grad;
          ctx.fill();
        }
      });

      // 横轴标签
      const labels = o.labels || [];
      if (labels.length) {
        const ticks = Math.min(6, labels.length);
        ctx.fillStyle = C.muted;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        for (let i = 0; i < ticks; i += 1) {
          const idx = Math.round((i / (ticks - 1 || 1)) * (labels.length - 1));
          ctx.fillText(labels[idx], Math.min(Math.max(X(idx), padL + 10), w - padR - 10), h - padB + 6);
        }
      }

      canvas._scale = { X, Y, count, series, labels, padL, padR, padT, padB, w, h };
    };
    draw();
    if (canvas._ro) canvas._ro.disconnect();
    canvas._ro = new ResizeObserver(() => draw());
    canvas._ro.observe(canvas.parentElement);
    return draw;
  }

  // 悬停读数
  const tip = $('#tooltip');
  function bindTip(canvas) {
    canvas.addEventListener('mousemove', (e) => {
      const sc = canvas._scale;
      if (!sc) return;
      const rect = canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const ratio = Math.min(1, Math.max(0, (x - sc.padL) / (sc.w - sc.padL - sc.padR)));
      const idx = Math.round(ratio * (sc.count - 1));
      const label = (sc.labels && sc.labels[idx]) || `#${idx + 1}`;
      const rows = sc.series
        .map((s) => (Number.isFinite(s.data[idx])
          ? `<div class="t-row"><span><i style="background:${s.color || C.primary}"></i>${esc(s.label || '')}</span><b>${num(s.data[idx], 1)}</b></div>`
          : ''))
        .join('');
      tip.innerHTML = `<div style="color:${C.muted};margin-bottom:3px">${esc(label)}</div>${rows}`;
      tip.hidden = false;
      tip.style.left = `${e.clientX}px`;
      tip.style.top = `${e.clientY - 6}px`;
    });
    canvas.addEventListener('mouseleave', () => { tip.hidden = true; });
  }

  // 经纬度散点（无底图）
  function drawMap(canvas, nodes, selectedName) {
    const height = 300;
    const { ctx, w, h } = setupCanvas(canvas, height);
    ctx.clearRect(0, 0, w, h);
    if (!nodes.length) return;
    const pad = 24;
    const lngs = nodes.map((n) => n.lng);
    const lats = nodes.map((n) => n.lat);
    const minLng = Math.min(...lngs);
    const maxLng = Math.max(...lngs);
    const minLat = Math.min(...lats);
    const maxLat = Math.max(...lats);
    const spanLng = maxLng - minLng || 1;
    const spanLat = maxLat - minLat || 1;
    const pts = nodes.map((n) => ({
      ...n,
      x: pad + ((n.lng - minLng) / spanLng) * (w - pad * 2),
      y: pad + ((maxLat - n.lat) / spanLat) * (h - pad * 2),
    }));

    ctx.strokeStyle = 'rgba(35,45,69,0.9)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 4; i += 1) {
      ctx.beginPath();
      ctx.moveTo(pad, pad + ((h - pad * 2) * i) / 4);
      ctx.lineTo(w - pad, pad + ((h - pad * 2) * i) / 4);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(pad + ((w - pad * 2) * i) / 4, pad);
      ctx.lineTo(pad + ((w - pad * 2) * i) / 4, h - pad);
      ctx.stroke();
    }

    const color = (p) => (p >= 400 ? C.bad : p >= 280 ? C.primary : C.good);
    pts.forEach((p) => {
      const on = p.name === selectedName;
      if (on) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, 11, 0, Math.PI * 2);
        ctx.strokeStyle = C.text;
        ctx.setLineDash([2, 3]);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.beginPath();
      ctx.arc(p.x, p.y, on ? 6 : 4.5, 0, Math.PI * 2);
      ctx.fillStyle = color(p.avg_price);
      ctx.fill();
      ctx.strokeStyle = C.bg;
      ctx.lineWidth = 1;
      ctx.stroke();
    });
    const sel = pts.find((p) => p.name === selectedName);
    if (sel) {
      ctx.fillStyle = C.text;
      ctx.font = '11px -apple-system, sans-serif';
      ctx.textAlign = sel.x > w - 90 ? 'right' : 'left';
      ctx.textBaseline = 'bottom';
      ctx.fillText(sel.name, sel.x + (sel.x > w - 90 ? -10 : 10), Math.max(sel.y - 8, 12));
    }
    canvas._pts = pts;
  }

  // ---------------------------------------------------------------- 组件片段
  const kpi = (label, value, unit, color) => `
    <div class="kpi">
      <div class="kpi-label">${esc(label)}</div>
      <div class="kpi-value"${color ? ` style="color:${color}"` : ''}>${value}<span class="kpi-unit">${esc(unit || '')}</span></div>
    </div>`;

  const row = (label, value, color) => `
    <div class="row"><span class="row-label">${esc(label)}</span>
      <span class="row-value"${color ? ` style="color:${color}"` : ''}>${value}</span></div>`;

  const card = (title, sub, body, right) => `
    <section class="card">
      ${title ? `<div class="card-head"><div><div class="card-title">${esc(title)}</div>
        ${sub ? `<div class="card-sub">${sub}</div>` : ''}</div>${right || ''}</div>` : ''}
      ${body}
    </section>`;

  const notice = (msg, isErr) => `<div class="notice${isErr ? ' err' : ''}">${esc(msg)}</div>`;

  function seg(items, current, attr) {
    return `<div class="seg" data-seg="${attr}">${items
      .map((it) => `<button data-val="${esc(it.key)}" class="${String(it.key) === String(current) ? 'is-on' : ''}">${esc(it.label)}</button>`)
      .join('')}</div>`;
  }

  // ---------------------------------------------------------------- 视图：地图
  async function viewMap(root) {
    const [ov, nd] = await Promise.all([
      api('/api/map/overview', { date: state.date }),
      api('/api/map/nodes', { date: state.date }),
    ]);
    const nodes = nd.nodes || [];
    const o = ov.overview || {};
    const sel = nodes.find((n) => n.name === state.mapNode) || nodes[0] || null;
    state.mapNode = sel ? sel.name : null;

    root.innerHTML = `
      ${card('', '', `
        <div class="kpis">
          ${kpi('统调机组', num(o.totalUnits), '台')}
          ${kpi('装机容量', num(o.totalCapacityMW || o.totalCapacityMw), 'MW')}
          ${kpi('开机占比', num(o.openRatio, 1), '%', C.good)}
          ${kpi('节点均价', sel ? num(sel.avg_price, 1) : '—', '元/MWh')}
        </div>
        <div class="rows">
          ${row('节点均价区间', `${num(Math.min(...nodes.map((n) => n.avg_price)), 1)} ~ ${num(Math.max(...nodes.map((n) => n.avg_price)), 1)} 元/MWh`)}
          ${row('阻塞节点', `${nodes.filter((n) => n.congested).length} / ${nodes.length}`, C.warn)}
        </div>`)}
      <div class="split">
        <section class="card">
          <div class="card-head"><div><div class="card-title">节点分布</div>
            <div class="card-sub">真实经纬度归一化，颜色=当日均价；点击圆点查看曲线</div></div></div>
          <div class="map-wrap"><canvas id="mapCanvas"></canvas></div>
          <div class="map-legend"><span><i style="background:${C.good};display:inline-block;width:8px;height:8px;border-radius:4px;margin-right:4px"></i>&lt; 280</span>
            <span><i style="background:${C.primary};display:inline-block;width:8px;height:8px;border-radius:4px;margin-right:4px"></i>280–400</span>
            <span><i style="background:${C.bad};display:inline-block;width:8px;height:8px;border-radius:4px;margin-right:4px"></i>≥ 400</span></div>
        </section>
        <section class="card">
          <div class="card-head"><div><div class="card-title" id="nodeTitle">${esc(sel ? sel.name : '选择节点')}</div>
            <div class="card-sub" id="nodeSub">${sel ? `${esc(sel.region)} ${esc(sel.city)} · ${sel.voltage} kV${sel.congested ? ' · 阻塞' : ''}` : ''}</div></div>
            <span class="badge" id="nodeAvg">${sel ? `${num(sel.avg_price, 2)} 元/MWh` : ''}</span></div>
          <div class="chart-box"><canvas id="nodeChart"></canvas></div>
          <div class="rows" id="nodeRows">${sel ? `
            ${row('当日最高', `${num(sel.max_price, 2)} 元/MWh`, C.bad)}
            ${row('当日最低', `${num(sel.min_price, 2)} 元/MWh`, C.good)}
            ${row('电压等级', `${sel.voltage} kV`)}` : ''}</div>
        </section>
      </div>
      ${card('节点列表', '按均价排序，点击切换', `<div class="list" id="nodeList">${nodes
        .slice()
        .sort((a, b) => b.avg_price - a.avg_price)
        .map((n) => `<div class="list-item${n.name === state.mapNode ? ' is-on' : ''}" data-node="${esc(n.name)}">
            <div><div class="list-name">${esc(n.name)}${n.congested ? ` <span style="color:${C.warn};font-size:11px">阻塞</span>` : ''}</div>
            <div class="list-sub">${esc(n.region)} · ${n.voltage} kV</div></div>
            <div class="list-val" style="color:${n.avg_price >= 400 ? C.bad : n.avg_price >= 280 ? C.primary : C.good}">${num(n.avg_price, 2)}</div>
          </div>`).join('')}</div>`)}`;

    const mapCanvas = $('#mapCanvas', root);
    drawMap(mapCanvas, nodes, state.mapNode);
    new ResizeObserver(() => drawMap(mapCanvas, nodes, state.mapNode)).observe(mapCanvas.parentElement);
    mapCanvas.addEventListener('click', (e) => {
      const rect = mapCanvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      let best = null;
      let bestD = 14;
      (mapCanvas._pts || []).forEach((p) => {
        const d = Math.hypot(p.x - x, p.y - y);
        if (d < bestD) { bestD = d; best = p; }
      });
      if (best) {
        state.mapNode = best.name;
        render();
      }
    });

    const nodeChart = $('#nodeChart', root);
    if (sel) {
      const curve = await api('/api/map/node/curve', { date: state.date, node: sel.name });
      chart(nodeChart, {
        series: [{ label: '日前电价', color: sel.avg_price >= 400 ? C.bad : sel.avg_price >= 280 ? C.primary : C.good, data: curve.series.map((p) => p.price) }],
        labels: curve.series.map((p) => p.time || timeLabels(curve.series.length)[p.point - 1]),
        height: 200,
        yUnit: '元/MWh',
      });
      bindTip(nodeChart);
    } else {
      chart(nodeChart, { series: [], height: 200 });
    }

    $('#nodeList', root).addEventListener('click', (e) => {
      const it = e.target.closest('[data-node]');
      if (!it) return;
      state.mapNode = it.dataset.node;
      render();
    });
  }

  // ---------------------------------------------------------------- 视图：电价
  async function viewPrice(root) {
    const { category, type, points } = state.price;
    const month = state.date.slice(0, 7);
    const [spot, spread, trade] = await Promise.all([
      api('/api/price/spot', { date: state.date, points }),
      api('/api/price/spread', { date: state.date }),
      api('/api/price/trade', { month }).catch((e) => ({ __err: e })),
    ]);
    const block = (spot.series && spot.series[category] && spot.series[category][type]) || { times: [], values: [] };
    const summary = (spot.summary || []).find((s) => s.category === category) || spot.summary[0] || null;
    const st = spread.stats || {};

    root.innerHTML = `
      ${seg([{ key: '全部类型', label: '全部' }, { key: '新能源', label: '新能源' }, { key: '火电', label: '火电' }], category, 'category')}
      ${seg([{ key: 'da', label: '日前' }, { key: 'rt', label: '实时' }], type, 'type')}
      ${seg([{ key: 96, label: '96 点' }, { key: 24, label: '24 点' }], points, 'points')}
      ${card('出清价格曲线', `${category} · ${type === 'da' ? '日前' : '实时'} · 元/MWh`, `
        <div class="chart-box"><canvas id="spotChart"></canvas></div>`,
        `<span class="badge">早 ${num(summary && summary.morning_price)} / 晚 ${num(summary && summary.evening_price)}</span>`)}
      ${summary ? card('当日成交概览', `${category} · 电量 MWh / 电价 元/MWh`, `
        <div class="kpis">
          ${kpi('日前均价', num(summary.da_price, 1), '元/MWh')}
          ${kpi('实时均价', num(summary.rt_price, 1), '元/MWh', C.accent)}
        </div>
        <div class="rows">
          ${row('日前电量', `${num(summary.da_energy)} MWh`)}
          ${row('实时电量', `${num(summary.rt_energy)} MWh`)}
          ${row('早高峰均价', `${num(summary.morning_price, 1)} 元/MWh`, C.warn)}
          ${row('午间均价', `${num(summary.noon_price, 1)} 元/MWh`, C.good)}
          ${row('晚高峰均价', `${num(summary.evening_price, 1)} 元/MWh`, C.bad)}
        </div>`) : ''}
      ${card('日前 - 实时价差', `正价差 ${num(st.positive)} 点 · 负价差 ${num(st.negative)} 点`, `
        <div class="chart-box"><canvas id="spreadChart"></canvas></div>
        ${row('价差区间', `${num(st.min, 1)} ~ ${num(st.max, 1)} 元/MWh`)}`, `<span class="badge">零基线</span>`)}
      ${trade.__err ? notice(`中长期月报（${month}）暂无数据：${trade.__err.message}`) : (trade.summary ? card('中长期成交（月）', `${trade.month} · 汇总数据`, `
        <div class="kpis">
          ${kpi('月成交电量', num(trade.summary.volume / 10000, 1), '万 MWh')}
          ${kpi('加权均价', num(trade.summary.price, 1), '元/MWh', C.accent)}
        </div>
        <div class="rows">
          ${row('早高峰', `${num(trade.summary.morning_volume / 10000, 1)} 万MWh · ${num(trade.summary.morning_price, 1)} 元/MWh`)}
          ${row('午间', `${num(trade.summary.noon_volume / 10000, 1)} 万MWh · ${num(trade.summary.noon_price, 1)} 元/MWh`)}
          ${row('晚高峰', `${num(trade.summary.evening_volume / 10000, 1)} 万MWh · ${num(trade.summary.evening_price, 1)} 元/MWh`)}
        </div>
        <div class="chart-box" style="margin-top:10px"><canvas id="fusedChart"></canvas></div>`) : '')}`;

    const spotChart = $('#spotChart', root);
    chart(spotChart, {
      series: [{ label: type === 'da' ? '日前电价' : '实时电价', color: type === 'da' ? C.primary : C.accent, data: block.values }],
      labels: block.times,
      height: 240,
      yUnit: '元/MWh',
    });
    bindTip(spotChart);

    const spreadChart = $('#spreadChart', root);
    chart(spreadChart, {
      series: [{ label: '价差', color: C.accent, data: spread.series.map((p) => p.spread) }],
      labels: spread.series.map((p) => p.time),
      height: 170,
      zeroBased: true,
      yUnit: '元/MWh',
    });
    bindTip(spreadChart);

    const fused = trade.fused || [];
    if (fused.length) {
      const fusedChart = $('#fusedChart', root);
      chart(fusedChart, {
        series: [{ label: '日成交量', color: C.primary, data: fused.map((f) => f.volume) }],
        labels: fused.map((f) => f.date.slice(5)),
        height: 160,
        yUnit: 'MWh',
      });
      bindTip(fusedChart);
    }

    root.addEventListener('click', (e) => {
      const b = e.target.closest('.seg button');
      if (!b) return;
      const key = b.parentElement.dataset.seg;
      const val = b.dataset.val;
      if (key === 'category') state.price.category = val;
      if (key === 'type') state.price.type = val;
      if (key === 'points') state.price.points = Number(val);
      render();
    });
  }

  // ---------------------------------------------------------------- 视图：供需
  async function viewSupply(root) {
    const { dataType, element } = state.supply;
    const [sup, cong, wea, load] = await Promise.all([
      api('/api/supply/overview', { date: state.date, dataType, points: 96 }),
      api('/api/supply/congestion', { date: state.date }),
      api('/api/supply/weather', { date: state.date }),
      api('/api/supply/load', { date: state.date }),
    ]);
    const s = sup.series || {};
    const stats = sup.stats || {};
    const meta = [
      ['load', '统调负荷', C.series.load],
      ['wind', '风电', C.series.wind],
      ['solar', '光伏', C.series.solar],
      ['hydro', '水电', C.series.hydro],
      ['nonMarketFire', '非市场化火电', C.series.nonMarketFire],
    ];
    const weatherRows = (wea.cities || []).filter((c) => c.element === element).sort((a, b) => b.avg_value - a.avg_value);
    const industries = load.industries || [];
    const day = load.day || {};

    root.innerHTML = `
      ${seg([{ key: '日前', label: '日前' }, { key: '实时', label: '实时' }], dataType, 'dataType')}
      ${card('负荷与新能源出力', '单位 MW · 96 点', `
        <div class="chart-box"><canvas id="supChart"></canvas></div>
        <div class="legend">${meta.map(([, label, color]) => `<span><i style="background:${color}"></i>${label}</span>`).join('')}</div>
        <div class="rows">
          ${row('统调负荷峰值', `${num(stats.load_peak)} MW`, C.bad)}
          ${row('统调负荷谷值', `${num(stats.load_valley)} MW`, C.good)}
          ${row('日均负荷', `${num(stats.load_avg)} MW`)}
          ${row('负荷率', `${num(stats.load_rate * 100, 1)} %`)}
          ${row('新能源占比', `${num(stats.renew_share, 1)} %`, C.good)}
        </div>`)}
      ${card('出清空间', '负荷 − 非市场化机组出力 − 新能源', `
        <div class="chart-box"><canvas id="spaceChart"></canvas></div>
        ${row('日均出清空间', `${num(stats.space_avg)} MW`)}`)}
      ${card('断面阻塞', `${cong.day.blocked_sections} 个断面受阻 · ${num(cong.day.total_block_mwh, 1)} MWh`, `
        <table class="table"><thead><tr><th>断面</th><th>受阻点数</th><th>受阻小时</th><th>受阻电量 MWh</th><th>最大价差</th></tr></thead>
        <tbody>${(cong.sections || []).map((x) => `<tr><td>${esc(x.section)}</td><td class="num">${num(x.block_count)}</td>
          <td class="num">${num(x.block_hours, 1)}</td><td class="num">${num(x.block_mwh, 1)}</td>
          <td class="num" style="color:${C.warn}">${num(x.max_spread, 1)}</td></tr>`).join('')}</tbody></table>
        <div class="chart-box" style="margin-top:10px"><canvas id="congChart"></canvas></div>`)}
      <div class="split">
        <section class="card">
          <div class="card-head"><div><div class="card-title">气象</div><div class="card-sub">10 个地市 · 日均值从高到低</div></div></div>
          ${seg([{ key: 'temperature', label: '气温' }, { key: 'windSpeed', label: '风速' }, { key: 'irradiance', label: '辐照' },
                 { key: 'humidity', label: '湿度' }, { key: 'precipitationProb', label: '降水概率' }], element, 'element')}
          <table class="table" style="margin-top:8px"><thead><tr><th>地市</th><th>均值</th><th>最低</th><th>最高</th></tr></thead>
          <tbody>${weatherRows.map((c) => `<tr><td>${esc(c.region)} · ${esc(c.city)}</td>
            <td class="num">${num(c.avg_value, 1)}</td><td class="num">${num(c.min_value, 1)}</td>
            <td class="num">${num(c.max_value, 1)}</td></tr>`).join('')}</tbody></table>
        </section>
        <section class="card">
          <div class="card-head"><div><div class="card-title">用电负荷预测偏差</div>
            <div class="card-sub">${num(day.account_count)} 个账户 · 偏差率 ${num(day.deviation_rate, 2)}%</div></div></div>
          <div class="kpis">
            ${kpi('预测电量', num(day.pred_mwh, 1), 'MWh')}
            ${kpi('实际电量', num(day.act_mwh, 1), 'MWh', C.accent)}
          </div>
          <table class="table" style="margin-top:10px"><thead><tr><th>行业</th><th>预测</th><th>实际</th><th>偏差率</th></tr></thead>
          <tbody>${industries.map((i) => `<tr><td>${esc(i.industry)}</td><td class="num">${num(i.pred_mwh, 1)}</td>
            <td class="num">${num(i.act_mwh, 1)}</td>
            <td class="num" style="color:${i.deviation_rate > 5 ? C.bad : C.text}">${num(i.deviation_rate, 2)}%</td></tr>`).join('')}</tbody></table>
        </section>
      </div>`;

    const supChart = $('#supChart', root);
    chart(supChart, {
      series: meta.filter(([k]) => Array.isArray(s[k])).map(([k, label, color]) => ({ label, color, data: s[k] })),
      labels: sup.times,
      height: 260,
      yUnit: 'MW',
    });
    bindTip(supChart);

    const spaceChart = $('#spaceChart', root);
    chart(spaceChart, {
      series: [{ label: '出清空间', color: C.series.clearingSpace, data: s.clearingSpace || [] }],
      labels: sup.times,
      height: 170,
      yUnit: 'MW',
    });
    bindTip(spaceChart);

    const congChart = $('#congChart', root);
    chart(congChart, {
      series: [{ label: '断面价差', color: C.bad, data: (cong.curve || []).map((p) => p.spread) }],
      labels: (cong.curve || []).map((p) => p.time),
      height: 150,
      zeroBased: true,
      yUnit: '元/MWh',
    });
    bindTip(congChart);

    root.addEventListener('click', (e) => {
      const b = e.target.closest('.seg button');
      if (!b) return;
      const key = b.parentElement.dataset.seg;
      if (key === 'dataType') state.supply.dataType = b.dataset.val;
      if (key === 'element') state.supply.element = b.dataset.val;
      render();
    });
  }

  // ---------------------------------------------------------------- 视图：预测
  async function viewForecast(root) {
    const { horizon, idx } = state.forecast;
    const [multi, ten, month, similar] = await Promise.all([
      api('/api/forecast/multi'),
      api('/api/forecast/ten'),
      api('/api/forecast/month'),
      api('/api/forecast/similar').catch(() => ({ ranking: [] })),
    ]);
    const active = horizon === 'multi' ? multi : horizon === 'ten' ? ten : month;
    const days = active.days || [];
    const series = active.series || [];
    const i = Math.min(idx, Math.max(days.length - 1, 0));
    const day = days[i] || null;
    const daySeries = series[i] || { values: [] };
    const pick = (d, a, b) => (d[a] != null ? d[a] : d[b]);

    root.innerHTML = `
      ${seg([{ key: 'multi', label: '多日 4 天' }, { key: 'ten', label: '旬度 10 天' }, { key: 'month', label: '月度 31 天' }], horizon, 'horizon')}
      ${card(day ? `${day.target_date} 预测曲线` : '预测曲线',
        day ? `早 ${num(pick(day, 'early_avg', 'early'))} · 午 ${num(pick(day, 'noon_avg', 'noon'))} · 晚 ${num(pick(day, 'evening_avg', 'evening'))} 元/MWh` : '',
        `<div class="chart-box"><canvas id="fcChart"></canvas></div>
         ${day ? `<div class="kpis" style="margin-top:10px">
            ${kpi('均值', num(day.arith_mean, 1), '元/MWh')}
            ${kpi('区间', `${num(day.min_price)} ~ ${num(day.max_price)}`, '元/MWh', C.accent)}
         </div>` : ''}`)}
      ${card('逐日汇总', `共 ${days.length} 天 · 点击行切换曲线`, `
        <div class="list"><table class="table"><thead><tr><th>目标日</th><th>早高峰</th><th>午间</th><th>晚高峰</th><th>均值</th></tr></thead>
        <tbody>${days.map((d, k) => `<tr data-day="${k}" class="${k === i ? 'is-on' : ''}" style="cursor:pointer">
          <td>${esc(d.target_date)}</td><td class="num">${num(pick(d, 'early_avg', 'early'))}</td>
          <td class="num">${num(pick(d, 'noon_avg', 'noon'))}</td><td class="num">${num(pick(d, 'evening_avg', 'evening'))}</td>
          <td class="num">${num(d.arith_mean)}</td></tr>`).join('')}</tbody></table></div>`)}
      ${(similar.ranking || []).length ? card('相似日匹配', `运行日期 ${similar.runDate} · 按综合相似度排序`, `
        <table class="table"><thead><tr><th>排名</th><th>日期</th><th>综合</th><th>负荷</th><th>新能源</th><th>出清空间</th></tr></thead>
        <tbody>${similar.ranking.slice(0, 10).map((r) => `<tr><td>No.${r.rank}</td><td>${esc(r.date)}</td>
          <td class="num" style="color:${r.rank === 1 ? C.accent : C.text}">${num(r.total_rate * 100, 1)}%</td>
          <td class="num">${num(r.load_rate * 100, 0)}%</td><td class="num">${num(r.renew_rate * 100, 0)}%</td>
          <td class="num">${num(r.space_rate * 100, 0)}%</td></tr>`).join('')}</tbody></table>`) : ''}
      <p style="color:${C.muted};font-size:11.5px;margin:0">
        预测结果来自离线 Python 模型（LightGBM / 相似日 / 旬度与月度分解）的落库结果，Web 端只读展示，不在浏览器重算。</p>`;

    const fcChart = $('#fcChart', root);
    chart(fcChart, {
      series: [{ label: '预测电价', color: C.primary, data: daySeries.values }],
      labels: timeLabels(active.pointSize || 96),
      height: 240,
      yUnit: '元/MWh',
    });
    bindTip(fcChart);

    root.addEventListener('click', (e) => {
      const segBtn = e.target.closest('.seg button');
      if (segBtn) {
        const key = segBtn.parentElement.dataset.seg;
        if (key === 'horizon') {
          state.forecast.horizon = segBtn.dataset.val;
          state.forecast.idx = 0;
          render();
        }
        return;
      }
      const tr = e.target.closest('tr[data-day]');
      if (tr) {
        state.forecast.idx = Number(tr.dataset.day);
        render();
      }
    });
  }

  // ---------------------------------------------------------------- 渲染骨架
  const VIEWS = { map: viewMap, price: viewPrice, supply: viewSupply, forecast: viewForecast };

  async function render() {
    const root = $('#view');
    const fn = VIEWS[state.view];
    root.innerHTML = `<div class="card"><div class="empty">正在读取…</div></div>`;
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

  // ---------------------------------------------------------------- 登录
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
      const payload = {
        username: $('#username').value.trim(),
        password: $('#password').value,
      };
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

  // 顶栏交互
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

  // ---------------------------------------------------------------- 启动
  $('#hostHint').textContent = location.host;
  const hashView = location.hash.slice(1);
  if (VIEWS[hashView]) state.view = hashView;
  if (state.token) {
    api('/api/auth/me')
      .then((res) => enterApp(res.user))
      .catch(() => forceLogout());
  } else {
    $('#authScreen').hidden = false;
  }
})();