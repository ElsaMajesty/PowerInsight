// Read-only data layer for the 24 endpoints in server/app.py.
// Screens call these helpers only and never build URLs themselves.
import { dataGet, dataPost } from './dataClient';

export const fetchHealth = () => dataGet('/api/health');
export const fetchDates = (year) => dataGet('/api/meta/dates', { year });
export const fetchDay = (date) => dataGet('/api/meta/day', { date });
export const fetchCatalog = () => dataGet('/api/meta/catalog');

export const fetchMapOverview = (date) => dataGet('/api/map/overview', { date });
export const fetchMapNodes = (date) => dataGet('/api/map/nodes', { date });
export const fetchNodeCurve = (date, node) => dataGet('/api/map/node/curve', { date, node });

// The backend keys series by its Chinese category name; the UI uses English keys.
const CATEGORY_EN = { 全部类型: 'All', 新能源: 'Renewables', 火电: 'Thermal' };

export const fetchSpot = (date, points = 96) =>
  dataGet('/api/price/spot', { date, points }).then((res) => {
    const series = {};
    Object.entries(res.series || {}).forEach(([k, v]) => {
      series[CATEGORY_EN[k] || k] = v;
    });
    const summary = (res.summary || []).map((row) => ({
      ...row,
      category: CATEGORY_EN[row.category] || row.category,
    }));
    return { ...res, series, summary };
  });
export const fetchSpread = (date) => dataGet('/api/price/spread', { date });
export const fetchTrade = (month) => dataGet('/api/price/trade', { month });

// The overview endpoint takes the database value (日前 / 实时), not the UI label.
const DATA_TYPE_DB = { 'Day-ahead': '日前', 'Real-time': '实时' };

export const fetchSupply = (date, dataType = 'Day-ahead', points = 96) =>
  dataGet('/api/supply/overview', {
    date,
    dataType: DATA_TYPE_DB[dataType] || dataType,
    points,
  });
export const fetchCongestion = (date) => dataGet('/api/supply/congestion', { date });
export const fetchWeather = (date) => dataGet('/api/supply/weather', { date });
export const fetchLoad = (date) => dataGet('/api/supply/load', { date });

export const fetchForecastMulti = (runDate) => dataGet('/api/forecast/multi', { runDate });
export const fetchForecastTen = (runDate) => dataGet('/api/forecast/ten', { runDate });
export const fetchForecastMonth = (month) => dataGet('/api/forecast/month', { month });
export const fetchSimilar = (runDate) => dataGet('/api/forecast/similar', { runDate });

export const fetchSupplyMonths = () => dataGet('/api/month/supply');
export const fetchNodeMonths = (month) => dataGet('/api/month/node', { month });
export const fetchCoal = (month) => dataGet('/api/month/coal', { month });

export const login = (username, password) =>
  dataPost('/api/auth/login', { username, password });

export const register = (username, password, displayName) =>
  dataPost('/api/auth/register', { username, password, displayName });

export const logout = (token) => dataPost('/api/auth/logout', { token });

export const me = (token) => dataGet('/api/auth/me', {}, token);

export const changePassword = (token, oldPassword, newPassword) =>
  dataPost('/api/auth/change-password', { token, oldPassword, newPassword });