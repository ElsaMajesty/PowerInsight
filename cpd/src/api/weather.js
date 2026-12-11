const source = 'https://api.open-meteo.com/v1/forecast';
export const windHeights = [10, 80, 120, 180];

const layer = (key, label, unit, ticks, colors, factor = 1) => ({ key, label, unit, ticks, colors, factor });
const windColors = ['#DFE9FF', '#759DE1', '#3978BE', '#188C8E', '#D49140'];

export const weatherLayers = [
  layer('wind', 'Wind speed', 'm/s', [0, 5, 10, 20, 40], windColors),
  layer('shortwave_radiation', 'Solar irradiance', 'W/m²', [0, 250, 500, 750, 1000], ['#DCE4F2', '#EEDCA7', '#F2B95A', '#E47C42', '#A84146']),
  layer('temperature_2m', 'Temperature', '°C', [-20, -5, 10, 25, 40], ['#786BBD', '#78AFE3', '#B4DCC2', '#F6CE78', '#C9504F']),
  layer('precipitation', 'Precipitation', 'mm', [0, 1, 5, 15, 50], ['#EDF2F8', '#AED8ED', '#61BCD1', '#4382BE', '#504187']),
  layer('relative_humidity_2m', 'Humidity', '%', [0, 25, 50, 75, 100], ['#EBD394', '#DCE6C3', '#A7E0D2', '#60BEBD', '#216991']),
  layer('cloud_cover', 'Cloud cover', '%', [0, 25, 50, 75, 100], ['#E2F3FC', '#C6DAEC', '#A8BDD0', '#8298B0', '#50677E']),
  layer('visibility', 'Visibility', 'km', [0, 5, 10, 20, 40], ['#927EB3', '#A2A1CC', '#8CB8CF', '#6ABFBF', '#B6E0C4'], 0.001),
  layer('pressure_msl', 'Sea-level pressure', 'hPa', [960, 990, 1010, 1030, 1060], ['#C3B5E6', '#92ACDF', '#75C6BE', '#F0CB83', '#C45368']),
  layer('wind_gusts_10m', 'Wind gusts', 'm/s', [0, 5, 10, 20, 40], windColors),
];

const variables = [
  ...weatherLayers.filter(({ key }) => key !== 'wind').map(({ key }) => key),
  ...windHeights.flatMap(height => ['wind_speed_' + height + 'm', 'wind_direction_' + height + 'm']),
];
const place = (name, latitude, longitude, city = name) => ({ name, latitude, longitude, city, id: city + '/' + name });

export const shaanxiCities = [
  place("Xi'an", 34.34, 108.94), place('Baoji', 34.36, 107.24),
  place('Xianyang', 34.33, 108.71), place('Tongchuan', 34.90, 108.95),
  place('Weinan', 34.50, 109.51), place("Yan'an", 36.59, 109.49),
  place('Yulin', 38.29, 109.73), place('Hanzhong', 33.07, 107.02),
  place('Ankang', 32.69, 109.03), place('Shangluo', 33.87, 109.94),
];

export const weatherPlaces = [
  ...shaanxiCities,
  place('Lintong', 34.37, 109.21, "Xi'an"), place('Lantian', 34.15, 109.32, "Xi'an"),
  place('Zhouzhi', 34.16, 108.22, "Xi'an"), place('Fengxiang', 34.52, 107.40, 'Baoji'),
  place('Long County', 34.89, 106.86, 'Baoji'), place('Taibai', 34.06, 107.32, 'Baoji'),
  place('Jingyang', 34.53, 108.84, 'Xianyang'), place('Changwu', 35.20, 107.80, 'Xianyang'),
  place('Yijun', 35.40, 109.12, 'Tongchuan'), place('Dali', 34.80, 109.94, 'Weinan'),
  place('Pucheng', 34.96, 109.59, 'Weinan'), place('Hancheng', 35.48, 110.44, 'Weinan'),
  place('Luochuan', 35.76, 109.43, "Yan'an"), place('Fuxian', 35.99, 109.38, "Yan'an"),
  place('Huangling', 35.58, 109.26, "Yan'an"), place('Dingbian', 37.59, 107.60, 'Yulin'),
  place('Jingbian', 37.60, 108.80, 'Yulin'), place('Shenmu', 38.84, 110.50, 'Yulin'),
  place('Fugu', 39.03, 111.07, 'Yulin'), place('Suide', 37.50, 110.26, 'Yulin'),
  place('Lueyang', 33.33, 106.16, 'Hanzhong'), place('Ningqiang', 32.83, 106.26, 'Hanzhong'),
  place('Yang County', 33.22, 107.55, 'Hanzhong'), place('Ziyang', 32.52, 108.54, 'Ankang'),
  place('Xunyang', 32.83, 109.36, 'Ankang'), place('Shiquan', 33.04, 108.25, 'Ankang'),
  place('Luonan', 34.09, 110.15, 'Shangluo'), place('Danfeng', 33.70, 110.33, 'Shangluo'),
  place('Shangnan', 33.53, 110.88, 'Shangluo'), place("Zhen'an", 33.42, 109.15, 'Shangluo'),
];

export async function fetchWeather(places, signal) {
  const params = [
    'latitude=' + places.map(item => item.latitude).join(','),
    'longitude=' + places.map(item => item.longitude).join(','),
    'hourly=' + variables.join(','),
    'timezone=Asia%2FShanghai',
    'wind_speed_unit=ms',
    'forecast_days=7',
  ];
  const response = await fetch(source + '?' + params.join('&'), { signal });
  if (!response.ok) throw new Error('Open-Meteo returned HTTP ' + response.status + '.');
  const payload = await response.json();
  const results = Array.isArray(payload) ? payload : [payload];
  if (results.length !== places.length || results.some(item => !item?.hourly?.time?.length)) {
    throw new Error('Open-Meteo returned an incomplete forecast.');
  }
  return Object.fromEntries(results.map(({ hourly }, index) => [
    places[index].id,
    { hourly, indices: new Map(hourly.time.map((time, i) => [time, i])) },
  ]));
}

export function weatherValue(series, key, time) {
  const value = series?.hourly[key]?.[series.indices.get(time)];
  return Number.isFinite(value) ? value : null;
}

export function layerValue(series, field, time, height) {
  const key = field.key === 'wind' ? 'wind_speed_' + height + 'm' : field.key;
  const value = weatherValue(series, key, time);
  return value === null ? null : value * field.factor;
}
