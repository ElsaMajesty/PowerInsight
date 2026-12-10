// 本地 mock 服务（README 里的「无后端演示模式」）
//
// 与早期的静态 json 不同，这里是一units**有状态的模拟设备**：
// 开机 / 关机 / 切模式 / 改阈值 / 一键充电都会真的改变后续返回的 device，
// 所以 USE_MOCK=true 时设备页的交互和真实后端表现一致，答辩现场断网也能演。

import { MOCK_LATENCY } from '../config';
import healthMock from '../mock/health.json';
import statusMock from '../mock/device_status.json';
import logMock from '../mock/device_log.json';
import mapMock from '../mock/map_nodes.json';
import seriesMock from '../mock/price_series.json';
import supplyMock from '../mock/supply_overview.json';
import forecastMock from '../mock/price_forecast.json';
import { ApiError } from './client';

const clone = (value) => JSON.parse(JSON.stringify(value));
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// 演示用开关：界面或控制units都可以改，用来演示失败态
export const mockOptions = {
  latency: MOCK_LATENCY,
  offline: false, // true = 所有请求抛 NETWORK，用来演示错误提示
  failNext: false, // true = 下一次写指令失败（演示 SOC_LIMIT / DEVICE_OFFLINE）
};

let device = clone(statusMock.device);
let logs = clone(logMock.logs);

async function reply(payload) {
  await sleep(mockOptions.latency);
  if (mockOptions.offline) throw new ApiError('NETWORK', 'mock: simulated network failure', 0);
  return clone(payload);
}

function assertDate(date) {
  if (date && date !== healthMock.snapshotDate) {
    throw new ApiError(
      'NO_DATA',
      `No snapshot for ${date}, current snapshot date is ${healthMock.snapshotDate}`,
      404,
    );
  }
}

function currentPowerFor(mode) {
  const rated = device.ratedPowerKw || 3;
  if (!device.powerEnabled || mode === 'idle') return 0;
  if (mode === 'charge') return -rated;
  if (mode === 'discharge') return rated;
  // auto：低于充电阈值充、高于放电阈值放，中间待机
  if (device.gridPrice <= device.thresholds.chargeBelowPrice) return -rated;
  if (device.gridPrice >= device.thresholds.dischargeAbovePrice) return rated;
  return 0;
}

function pushLog(action, detail) {
  logs.unshift({
    time: new Date().toISOString(),
    action,
    detail: detail || '',
    mode: device.mode,
    soc: Number(device.soc.toFixed(1)),
  });
  logs = logs.slice(0, 50);
}

function fail(payload) {
  return new ApiError(payload.code, payload.message, payload.status || 400);
}

function applyCommand(command, value) {
  if (mockOptions.failNext) {
    mockOptions.failNext = false;
    throw fail({ code: 'INTERNAL', message: 'mock: injected one-off failure', status: 500 });
  }

  switch (command) {
    case 'setPower': {
      if (value !== 'on' && value !== 'off') throw fail({ code: 'INVALID_PAYLOAD', message: 'value must be on or off' });
      device.powerEnabled = value === 'on';
      if (!device.powerEnabled) {
        device.mode = 'idle';
        device.currentPowerKw = 0;
      } else {
        device.mode = 'auto';
        device.currentPowerKw = currentPowerFor('auto');
      }
      pushLog('setPower', value);
      break;
    }
    case 'setMode': {
      const allowed = ['auto', 'charge', 'discharge', 'idle'];
      if (!allowed.includes(value)) throw fail({ code: 'INVALID_PAYLOAD', message: 'illegal value' });
      if (!device.powerEnabled) throw fail({ code: 'DEVICE_OFFLINE', message: 'Device is off, run setPower on first' });
      if (value === 'charge' && device.soc >= 100) throw fail({ code: 'SOC_LIMIT', message: 'SOC full, cannot charge', status: 409 });
      if (value === 'discharge' && device.soc <= 0) throw fail({ code: 'SOC_LIMIT', message: 'SOC empty, cannot discharge', status: 409 });
      device.mode = value;
      device.currentPowerKw = currentPowerFor(value);
      pushLog('setMode', value);
      break;
    }
    case 'setThresholds': {
      if (typeof value === 'number') {
        device.thresholds.chargeBelowPrice = value;
      } else if (value && typeof value === 'object') {
        if (value.chargeBelowPrice !== undefined) device.thresholds.chargeBelowPrice = Number(value.chargeBelowPrice);
        if (value.dischargeAbovePrice !== undefined) device.thresholds.dischargeAbovePrice = Number(value.dischargeAbovePrice);
      } else {
        throw fail({ code: 'INVALID_PAYLOAD', message: 'value must be a number or an object' });
      }
      device.threshold = device.thresholds.chargeBelowPrice;
      if (device.mode === 'auto') device.currentPowerKw = currentPowerFor('auto');
      pushLog('setThresholds', `chargeBelowPrice=${device.thresholds.chargeBelowPrice}, dischargeAbovePrice=${device.thresholds.dischargeAbovePrice}`);
      break;
    }
    case 'chargeInLowPrice': {
      if (device.soc >= 100) throw fail({ code: 'SOC_LIMIT', message: 'SOC full, cannot charge', status: 409 });
      device.powerEnabled = true;
      device.mode = 'charge';
      device.lowPriceCharge = true;
      device.currentPowerKw = currentPowerFor('charge');
      device.soc = Math.min(100, Number((device.soc + 2.5).toFixed(1)));
      pushLog('chargeInLowPrice', '');
      break;
    }
    default:
      throw fail({ code: 'INVALID_COMMAND', message: `unsupported command ${command}` });
  }

  device.updatedAt = new Date().toISOString();
  return { success: true, device, message: `${command} applied` };
}

export const mockApi = {
  health: () => reply(healthMock),
  deviceStatus: () => reply({ success: true, device }),
  deviceLog: (limit = 20) => reply({ success: true, total: logs.length, logs: logs.slice(0, limit) }),
  command: async (command, value) => {
    await sleep(mockOptions.latency);
    if (mockOptions.offline) throw new ApiError('NETWORK', 'mock: simulated network failure', 0);
    return clone(applyCommand(command, value));
  },
  mapNodes: (date) => {
    assertDate(date);
    return reply(mapMock);
  },
  priceSeries: (date, priceType = 'da', points = 96) => {
    assertDate(date);
    const data = clone(seriesMock);
    data.priceType = priceType;
    if (points === 24) {
      const picked = [];
      for (let i = 0; i < data.series.length; i += 4) {
        const block = data.series.slice(i, i + 4);
        const avg = block.reduce((sum, s) => sum + s.price, 0) / block.length;
        picked.push({ point: picked.length + 1, time: block[block.length - 1].time, price: Number(avg.toFixed(2)) });
      }
      data.series = picked;
      data.points = 24;
    }
    return reply(data);
  },
  supplyOverview: (date, points = 96) => {
    assertDate(date);
    const data = clone(supplyMock);
    if (points === 24) {
      const keys = Object.keys(data.series);
      keys.forEach((key) => {
        const src = data.series[key];
        const picked = [];
        for (let i = 0; i < src.length; i += 4) {
          const block = src.slice(i, i + 4);
          picked.push(Number((block.reduce((a, b) => a + b, 0) / block.length).toFixed(1)));
        }
        data.series[key] = picked;
      });
      data.points = 24;
    }
    return reply(data);
  },
  forecast: () => reply(forecastMock),
};
