# -*- coding: utf-8 -*-
"""生成 PowerInsight 的 Node-RED flows.json（8 个接口）。

设计原则：函数节点内不使用 require，快照读取全部交给原生 file in / json 节点，
保证在 Node-RED 4.1.15 默认沙箱下可直接运行。
"""
import json

TAB_DEV = "1111111111111111"
TAB_DATA = "2222222222222222"
SNAP = "env.get('PI_SNAPSHOT_DIR') || '/data/powerinsight'"

nodes, seq = [], [0]


def nid(prefix):
    seq[0] += 1
    return f"{prefix}{seq[0]:015d}"


def add(n):
    nodes.append(n)
    return n["id"]


def tab(tid, label, info=""):
    return add({"id": tid, "type": "tab", "label": label, "disabled": False, "info": info})


def comment(z, name, info, w=520, h=130):
    return add({"id": nid("c"), "type": "comment", "z": z, "name": name,
                "info": info, "w": w, "h": h, "wires": []})


def http_in(z, url, method, name):
    return add({"id": nid("i"), "type": "http in", "z": z, "name": name, "url": url,
                "method": method, "upload": False, "swaggerDoc": "", "wires": [[]]})


def fn(z, name, func, wires, outputs=1):
    return add({"id": nid("f"), "type": "function", "z": z, "name": name, "func": func,
                "outputs": outputs, "timeout": 0, "noerr": 0, "initialize": "",
                "finalize": "", "libs": [], "wires": wires})


def file_in(z, name, filename_expr):
    return add({"id": nid("d"), "type": "file in", "z": z, "name": name,
                "filename": "filename", "filenameType": "msg", "format": "utf8",
                "chunk": False, "sendError": True, "wires": [[]]})


def json_parse(z, name):
    return add({"id": nid("j"), "type": "json", "z": z, "name": name,
                "property": "payload", "action": "", "pretty": False, "wires": [[]]})


def http_resp(z, name=""):
    return add({"id": nid("r"), "type": "http response", "z": z, "name": name,
                "statusCode": "", "headers": {}, "wires": []})


def inject(z, name, every=None):
    return add({"id": nid("n"), "type": "inject", "z": z, "name": name,
                "props": [{"p": "payload"}], "repeat": str(every or ""), "crontab": "",
                "once": True, "onceDelay": "1", "topic": "", "payload": "",
                "payloadType": "date", "x": 0, "y": 0, "wires": [[]]})


def wire(node_id, targets):
    for n in nodes:
        if n["id"] == node_id:
            n["wires"] = [targets]


def catch(z, name, func):
    c = add({"id": nid("h"), "type": "catch", "z": z, "name": name, "scope": None,
             "uncaught": False, "wires": [[]]})
    f = fn(z, "异常兜底", func, [[None]])
    r = http_resp(z)
    wire(c, [f])
    wire(f, [r])


ERR_FN = r"""
const err = msg.error || {};
let detail = err.message || String(err);
if (err.source && err.source.name) { detail = '节点[' + err.source.name + '] ' + detail; }
msg.statusCode = 500;
msg.payload = { success: false, error: { code: 'INTERNAL', message: detail } };
return msg;
"""

# ================= tab 1：设备状态机 =================
tab(TAB_DEV, "设备状态机", "课程方案A：纯软件模拟储能设备，状态存 flow context")

comment(TAB_DEV, "设备状态机（软件模拟硬件，方案 A）",
        "设备状态全部存在 flow context 的 pi_device，不接开发板。\n"
        "GET /api/device/status 只读；POST /api/device/command 是整套系统唯一的写接口。\n"
        "每 10 秒 inject 触发一次演进：auto 模式按电价与阈值自动充放，SOC 随之变化。")

# 启动时读 price_series.json，把当日电价统计放进 global，供设备页参考
# （只用 4 个快照文件里的一个，不依赖 summary.json）
i_sum = inject(TAB_DEV, "启动：载入电价统计")
f_sum = fn(TAB_DEV, "指向 price_series.json", r"""
msg.filename = (""" + SNAP + r""") + '/price_series.json';
return msg;
""", [[None]])
d_sum = file_in(TAB_DEV, "读 price_series.json", "")
j_sum = json_parse(TAB_DEV, "解析 price_series")
fn_sum = fn(TAB_DEV, "写入 global.piPrice", r"""
const body = msg.payload || {};
const series = Array.isArray(body.series) ? body.series : [];
const prices = series.map(function (p) { return p.price; })
                     .filter(function (x) { return typeof x === 'number'; });
if (!prices.length) { global.set('piPrice', null); return null; }
const avg = prices.reduce(function (a, b) { return a + b; }, 0) / prices.length;
global.set('piPrice', {
    date: body.date || null,
    avg: Math.round(avg * 100) / 100,
    cur: prices[prices.length - 1],
    max: Math.max.apply(null, prices),
    min: Math.min.apply(null, prices)
});
return null;
""", [[]])
wire(i_sum, [f_sum]); wire(f_sum, [d_sum]); wire(d_sum, [j_sum]); wire(j_sum, [fn_sum])

DEVICE_COMMON = r"""
const KEY = 'pi_device';
const LOGK = 'pi_log';
const price = global.get('piPrice') || null;

function freshDevice() {
    return {
        deviceId: 'PI-STORAGE-001',
        powerEnabled: true,
        mode: 'auto',
        threshold: 200,
        lowPriceCharge: false,
        soc: 55,
        capacityKwh: 10.0,
        ratedPowerKw: 3.0,
        currentPowerKw: 0,
        gridPrice: 264.7,
        thresholds: { chargeBelowPrice: 200, dischargeAbovePrice: 500 },
        updatedAt: new Date().toISOString()
    };
}

function getDevice() {
    let d = flow.get(KEY);
    if (!d) { d = freshDevice(); flow.set(KEY, d); }
    return d;
}

function putDevice(d) {
    d.updatedAt = new Date().toISOString();
    flow.set(KEY, d);
    return d;
}

function refreshPrice(d) {
    if (price && typeof price.avg === 'number') { d.gridPrice = price.avg; }
    return d;
}

function pushLog(d, action, detail) {
    const logs = flow.get(LOGK) || [];
    logs.unshift({ time: new Date().toISOString(), action: action, detail: detail,
                   mode: d.mode, soc: d.soc });
    flow.set(LOGK, logs.slice(0, 50));
}
"""

# GET /api/device/status
a = http_in(TAB_DEV, "/api/device/status", "get", "GET /api/device/status")
b = fn(TAB_DEV, "读取设备状态", DEVICE_COMMON + r"""
const d = refreshPrice(getDevice());
msg.statusCode = 200;
msg.payload = { success: true, device: d };
return msg;
""", [[None]])
c = http_resp(TAB_DEV)
wire(a, [b]); wire(b, [c])

# GET /api/device/log
a = http_in(TAB_DEV, "/api/device/log", "get", "GET /api/device/log")
b = fn(TAB_DEV, "读取指令日志", r"""
const all = flow.get('pi_log') || [];
const raw = parseInt((msg.req.query.limit || '20'), 10);
const limit = Math.max(1, Math.min(50, isNaN(raw) ? 20 : raw));
msg.statusCode = 200;
msg.payload = { success: true, total: all.length, logs: all.slice(0, limit) };
return msg;
""", [[None]])
c = http_resp(TAB_DEV)
wire(a, [b]); wire(b, [c])

# POST /api/device/command
a = http_in(TAB_DEV, "/api/device/command", "post", "POST /api/device/command")
CMD_FN = DEVICE_COMMON + r"""
const body = (msg.payload && typeof msg.payload === 'object') ? msg.payload : {};
const command = body.command;
// 契约 V1.1：正式字段 value；兼容早期 payload 写法
const value = (body.value !== undefined) ? body.value : body.payload;
const d = refreshPrice(getDevice());

function fail(code, message, status) {
    msg.statusCode = status || 400;
    msg.payload = { success: false, error: { code: code, message: message } };
    return msg;
}

if (!command) { return fail('INVALID_COMMAND', 'command 必填'); }

if (command === 'setPower') {
    const v = (value && typeof value === 'object') ? value.power : value;
    if (v !== 'on' && v !== 'off') { return fail('INVALID_PAYLOAD', 'value 取 on 或 off'); }
    d.powerEnabled = (v === 'on');
    if (!d.powerEnabled) { d.mode = 'idle'; d.currentPowerKw = 0; d.lowPriceCharge = false; }
} else if (command === 'setMode') {
    const v = (value && typeof value === 'object') ? value.mode : value;
    if (['charge', 'discharge', 'idle', 'auto'].indexOf(v) < 0) {
        return fail('INVALID_PAYLOAD', 'mode 取 charge / discharge / idle / auto');
    }
    if (!d.powerEnabled) { return fail('DEVICE_OFFLINE', '设备已关机，先执行 setPower on'); }
    if (v === 'charge' && d.soc >= 100) { return fail('SOC_LIMIT', 'SOC 已满，无法充电', 409); }
    if (v === 'discharge' && d.soc <= 0) { return fail('SOC_LIMIT', 'SOC 已空，无法放电', 409); }
    d.mode = v;
    d.lowPriceCharge = (v === 'charge');
} else if (command === 'setThresholds') {
    if (value === undefined) { return fail('INVALID_PAYLOAD', 'value 必填'); }
    if (typeof value === 'number') {
        const t = Math.round(value);
        if (!(t > 0)) { return fail('INVALID_PAYLOAD', 'threshold 必须为正数'); }
        d.threshold = t;
        d.thresholds = { chargeBelowPrice: t, dischargeAbovePrice: d.thresholds.dischargeAbovePrice };
    } else {
        const lo = Math.round(value.chargeBelowPrice);
        const hi = Math.round(value.dischargeAbovePrice);
        if (!(lo > 0) || !(hi > lo)) {
            return fail('INVALID_PAYLOAD', 'chargeBelowPrice 必须大于 0 且小于 dischargeAbovePrice');
        }
        d.thresholds = { chargeBelowPrice: lo, dischargeAbovePrice: hi };
        d.threshold = lo;
    }
} else if (command === 'chargeInLowPrice') {
    d.powerEnabled = true;
    if (d.soc >= 100) { return fail('SOC_LIMIT', 'SOC 已满，无法充电', 409); }
    d.mode = 'charge';
    d.lowPriceCharge = true;
} else {
    return fail('INVALID_COMMAND', '未知指令 ' + command);
}

putDevice(d);
pushLog(d, command, value === undefined ? '' : JSON.stringify(value));
msg.statusCode = 200;
msg.payload = { success: true, device: d, message: command + ' 已执行' };
return msg;
"""
b = fn(TAB_DEV, "校验并执行指令", CMD_FN, [[None]])
c = http_resp(TAB_DEV)
wire(a, [b]); wire(b, [c])

# 每 10 秒状态演进
a = inject(TAB_DEV, "每 10 秒演进一次", every=10)
TICK_FN = DEVICE_COMMON + r"""
const d = refreshPrice(getDevice());

if (!d.powerEnabled) {
    d.mode = 'idle';
    d.currentPowerKw = 0;
    putDevice(d);
    return null;
}

const lo = d.thresholds.chargeBelowPrice;
const hi = d.thresholds.dischargeAbovePrice;

if (d.mode === 'auto') {
    if (d.gridPrice <= lo && d.soc < 100) { d.currentPowerKw = -d.ratedPowerKw; }
    else if (d.gridPrice >= hi && d.soc > 0) { d.currentPowerKw = d.ratedPowerKw; }
    else { d.currentPowerKw = 0; }
} else if (d.mode === 'charge') {
    d.currentPowerKw = d.soc < 100 ? -d.ratedPowerKw : 0;
} else if (d.mode === 'discharge') {
    d.currentPowerKw = d.soc > 0 ? d.ratedPowerKw : 0;
} else {
    d.currentPowerKw = 0;
}

if (d.currentPowerKw !== 0) {
    // 10 秒一步：|功率| kW × (10/3600) h ÷ 容量 kWh × 100 → SOC 百分点
    const delta = Math.abs(d.currentPowerKw) * (10 / 3600) / d.capacityKwh * 100;
    const next = d.soc + (d.currentPowerKw < 0 ? delta : -delta);
    d.soc = Math.round(Math.min(100, Math.max(0, next)) * 10) / 10;
}
putDevice(d);
return null;
"""
b = fn(TAB_DEV, "状态演进（SOC / 自动充放）", TICK_FN, [[]])
wire(a, [b])

catch(TAB_DEV, "捕获异常", ERR_FN)

# ================= tab 2：数据接口 =================
tab(TAB_DATA, "数据接口", "5 个只读快照接口：file in + json 解析，函数节点只做校验与组装")

comment(TAB_DATA, "数据接口（只读快照）",
        "5 个 GET 接口读导出脚本产出的快照 JSON，不连数据库、不连采集平台。\n"
        "快照目录由环境变量 PI_SNAPSHOT_DIR 指定；文件缺失或日期不符时返回结构化错误。\n"
        "链路：http in → 指定文件 → file in → json → 校验组装 → http response。")

FAIL = r"""
function fail(msg, code, message, status) {
    msg.statusCode = status || 500;
    msg.payload = { success: false, error: { code: code, message: message } };
    return msg;
}
"""


def pick(name, file_name):
    return fn(TAB_DATA, f"指向 {file_name}", r"""
msg.filename = (""" + SNAP + r""") + '/""" + file_name + r"""';
return msg;
""", [[None]])


# ---- /api/health ----
a = http_in(TAB_DATA, "/api/health", "get", "GET /api/health")
b = pick("health", "price_series.json")
c = file_in(TAB_DATA, "读 price_series.json", "")
d = json_parse(TAB_DATA, "解析 price_series")
e = fn(TAB_DATA, "组装健康检查", r"""
const s = msg.payload || {};
msg.statusCode = 200;
msg.payload = {
    success: true,
    time: new Date().toISOString(),
    runtime: 'Node-RED 4.1.15',
    snapshotDate: s.date || null,
    snapshotReady: !!s.date
};
return msg;
""", [[None]])
r = http_resp(TAB_DATA)
wire(a, [b]); wire(b, [c]); wire(c, [d]); wire(d, [e]); wire(e, [r])

# ---- /api/map/nodes ----
a = http_in(TAB_DATA, "/api/map/nodes", "get", "GET /api/map/nodes")
b = pick("map", "map_nodes.json")
c = file_in(TAB_DATA, "读 map_nodes.json", "")
d = json_parse(TAB_DATA, "解析 map_nodes")
e = fn(TAB_DATA, "校验并返回节点数据", FAIL + r"""
const body = msg.payload || {};
const q = msg.req.query || {};
if (q.date && body.date !== q.date) {
    return fail(msg, 'NO_DATA', '没有 ' + q.date + ' 的快照，当前快照日期为 ' + body.date, 404);
}
const out = Object.assign({}, body, { success: true });
delete out.result;
if (q.priceType === 'da' || q.priceType === 'rt') { out.priceType = q.priceType; }
msg.statusCode = 200;
msg.payload = out;
return msg;
""", [[None]])
r = http_resp(TAB_DATA)
wire(a, [b]); wire(b, [c]); wire(c, [d]); wire(d, [e]); wire(e, [r])

# ---- /api/price/series ----
a = http_in(TAB_DATA, "/api/price/series", "get", "GET /api/price/series")
b = pick("price", "price_series.json")
c = file_in(TAB_DATA, "读 price_series.json", "")
d = json_parse(TAB_DATA, "解析 price_series")
e = fn(TAB_DATA, "校验并返回电价序列", FAIL + r"""
const body = msg.payload || {};
const q = msg.req.query || {};
if (q.date && body.date !== q.date) {
    return fail(msg, 'NO_DATA', '没有 ' + q.date + ' 的快照，当前快照日期为 ' + body.date, 404);
}
if (q.priceType && q.priceType !== body.priceType) {
    return fail(msg, 'NO_DATA', '当前快照只有 ' + body.priceType + ' 电价，请重新导出', 404);
}
const raw = parseInt(q.points || String(body.points), 10);
if (isNaN(raw)) { return fail(msg, 'INVALID_PARAM', 'points 必须为 96 或 24', 400); }
const points = raw;
if ([24, 96].indexOf(points) < 0) { return fail(msg, 'INVALID_PARAM', 'points 只能取 96 或 24', 400); }

let series = body.series;
if (points !== body.points) {
    const step = body.points / points;
    series = [];
    for (let i = 0; i < points; i++) {
        const chunk = body.series.slice(i * step, (i + 1) * step);
        const sum = chunk.reduce(function (acc, p) { return acc + p.price; }, 0);
        series.push({ point: i + 1, time: chunk[chunk.length - 1].time,
                      price: Math.round(sum / chunk.length * 100) / 100 });
    }
}
const out = Object.assign({}, body, { success: true, points: points, series: series });
delete out.result;
msg.statusCode = 200;
msg.payload = out;
return msg;
""", [[None]])
r = http_resp(TAB_DATA)
wire(a, [b]); wire(b, [c]); wire(c, [d]); wire(d, [e]); wire(e, [r])

# ---- /api/supply/overview ----
a = http_in(TAB_DATA, "/api/supply/overview", "get", "GET /api/supply/overview")
b = pick("supply", "supply_overview.json")
c = file_in(TAB_DATA, "读 supply_overview.json", "")
d = json_parse(TAB_DATA, "解析 supply_overview")
e = fn(TAB_DATA, "校验并返回供需数据", FAIL + r"""
const body = msg.payload || {};
const q = msg.req.query || {};
if (q.date && body.date !== q.date) {
    return fail(msg, 'NO_DATA', '没有 ' + q.date + ' 的快照，当前快照日期为 ' + body.date, 404);
}
const raw = parseInt(q.points || String(body.points), 10);
if (isNaN(raw)) { return fail(msg, 'INVALID_PARAM', 'points 必须为 96 或 24', 400); }
const points = raw;
if ([24, 96].indexOf(points) < 0) { return fail(msg, 'INVALID_PARAM', 'points 只能取 96 或 24', 400); }

const series = {};
Object.keys(body.series).forEach(function (k) {
    const arr = body.series[k];
    if (points === body.points) { series[k] = arr.slice(); return; }
    const step = body.points / points;
    const out = [];
    for (let i = 0; i < points; i++) {
        const chunk = arr.slice(i * step, (i + 1) * step);
        const sum = chunk.reduce(function (acc, v) { return acc + v; }, 0);
        out.push(Math.round(sum / chunk.length * 10) / 10);
    }
    series[k] = out;
});
const out = Object.assign({}, body, { success: true, points: points, series: series });
delete out.result;
msg.statusCode = 200;
msg.payload = out;
return msg;
""", [[None]])
r = http_resp(TAB_DATA)
wire(a, [b]); wire(b, [c]); wire(c, [d]); wire(d, [e]); wire(e, [r])

# ---- /api/price/forecast ----
a = http_in(TAB_DATA, "/api/price/forecast", "get", "GET /api/price/forecast")
b = pick("forecast", "price_forecast.json")
c = file_in(TAB_DATA, "读 price_forecast.json", "")
d = json_parse(TAB_DATA, "解析 price_forecast")
e = fn(TAB_DATA, "校验并返回预测结果", FAIL + r"""
const body = msg.payload || {};
const q = msg.req.query || {};
const raw = parseInt(q.horizonDays || String(body.horizonDays), 10);
if (isNaN(raw)) { return fail(msg, 'INVALID_PARAM', 'horizonDays 必须为 1-7 的整数', 400); }
const horizonDays = Math.max(1, Math.min(7, raw));
const series = body.series.filter(function (r) { return r.horizon < horizonDays; });
const out = Object.assign({}, body, { success: true, horizonDays: horizonDays, series: series });
delete out.result;
msg.statusCode = 200;
msg.payload = out;
return msg;
""", [[None]])
r = http_resp(TAB_DATA)
wire(a, [b]); wire(b, [c]); wire(c, [d]); wire(d, [e]); wire(e, [r])

catch(TAB_DATA, "捕获异常", ERR_FN)

# 只用 tab() 创建的 tab 节点，避免重复（早期版本在这里又追加了一份，导出会有 4 个 tab）
_seen, flows = set(), []
for _n in nodes:
    if _n["id"] in _seen:
        continue
    _seen.add(_n["id"])
    flows.append(_n)

# ---------------- 命名与画布排布 ----------------

def decorate(flows):
    """给 http response 节点补名字，并给所有节点算画布坐标。

    排布规则：同一 tab 内按"链路"分行——每条链路占一行，列位 = 链路深度。
    这样导入编辑器后就是一条条横排的链路，不会全堆在左上角。
    """
    by_id = {n["id"]: n for n in flows}

    # 1) http response 节点名字：回溯到上游 http in，用它的 url
    for n in flows:
        if n.get("type") != "http response" or n.get("name"):
            continue
        seen, stack, url = set(), [n["id"]], None
        has_catch = False
        while stack:
            cur = stack.pop()
            for cand in flows:
                for outs in cand.get("wires") or []:
                    if cur in outs and cand["id"] not in seen:
                        seen.add(cand["id"])
                        if cand.get("type") == "http in":
                            url = cand["url"]
                        elif cand.get("type") == "catch":
                            has_catch = True
                        else:
                            stack.append(cand["id"])
        if url:
            n["name"] = "响应 " + url
        elif has_catch:
            n["name"] = "500 兜底"

    # 2) 坐标
    for tab_node in [n for n in flows if n.get("type") == "tab"]:
        tid = tab_node["id"]
        tab_nodes = [n for n in flows if n.get("z") == tid and n["type"] != "comment"]
        inside = {n["id"]: n for n in tab_nodes}
        incoming = {n["id"]: 0 for n in tab_nodes}
        for n in tab_nodes:
            for outs in n.get("wires") or []:
                for t in outs:
                    if t in incoming:
                        incoming[t] += 1

        # 链路深度：从入度为 0 的节点 BFS
        depth, queue = {}, [(n["id"], 0) for n in tab_nodes if incoming[n["id"]] == 0]
        while queue:
            cur, d = queue.pop(0)
            if cur in depth and depth[cur] <= d:
                continue
            depth[cur] = d
            for outs in inside[cur].get("wires") or []:
                for t in outs:
                    if t in inside:
                        queue.append((t, d + 1))

        # 分行：每条链路一行，行号按根节点出现顺序
        row_of, row = {}, 0
        roots = [n["id"] for n in tab_nodes if incoming[n["id"]] == 0]
        for root in roots:
            if root in row_of:
                continue
            stack = [root]
            while stack:
                cur = stack.pop()
                if cur in row_of:
                    continue
                row_of[cur] = row
                for outs in inside[cur].get("wires") or []:
                    for t in outs:
                        if t in inside and t not in row_of:
                            stack.append(t)
            row += 1

        for n in tab_nodes:
            n["x"] = 180 + 240 * depth.get(n["id"], 0)
            n["y"] = 190 + 130 * row_of.get(n["id"], row)

        # 说明框放在链路上方
        for n in flows:
            if n.get("z") == tid and n["type"] == "comment":
                n["x"], n["y"], n["w"] = 180, 40, 560
    return flows


flows = decorate(flows)

out_path = "/Users/elsamajesty/pi-ctcp/flows.json"
with open(out_path, "w", encoding="utf-8") as f:
    json.dump(flows, f, ensure_ascii=False, indent=2)
print(f"{len(flows)} 个节点 -> {out_path}")
