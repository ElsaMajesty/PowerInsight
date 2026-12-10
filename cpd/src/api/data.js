// 数据接口（对应 server/app.py 的 21 个只读接口）
// 页面只调用这里的函数，不直接拼 URL。
import { dataGet, dataPost } from './dataClient';

export const fetchHealth = () => dataGet('/api/health');
export const fetchDates = (year) => dataGet('/api/meta/dates', { year });
export const fetchDay = (date) => dataGet('/api/meta/day', { date });
export const fetchCatalog = () => dataGet('/api/meta/catalog');

export const fetchMapOverview = (date) => dataGet('/api/map/overview', { date });
export const fetchMapNodes = (date) => dataGet('/api/map/nodes', { date });
export const fetchNodeCurve = (date, node) => dataGet('/api/map/node/curve', { date, node });

export const fetchSpot = (date, points = 96) => dataGet('/api/price/spot', { date, points });
export const fetchSpread = (date) => dataGet('/api/price/spread', { date });
export const fetchTrade = (month) => dataGet('/api/price/trade', { month });

export const fetchSupply = (date, dataType = '日前', points = 96) =>
  dataGet('/api/supply/overview', { date, dataType, points });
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