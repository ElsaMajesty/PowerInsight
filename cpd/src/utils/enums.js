// Display names for the Chinese enum values stored in the database.
// Data stays untouched; only the labels shown on screen are translated.

const NODES = {
  丹江: 'Danjiang', 凤翔: 'Fengxiang', 咸阳: 'Xianyang', 商洛: 'Shangluo', 大荔: 'Dali',
  子长: 'Zichang', 安康: 'Ankang', 定边: 'Dingbian', 宝鸡: 'Baoji', 富县: 'Fuxian',
  府谷: 'Fugu', 延安: "Yan'an", 彬长: 'Binchang', 旬阳: 'Xunyang', 榆林: 'Yulin',
  横山: 'Hengshan', 汉中: 'Hanzhong', 洛川: 'Luochuan', 渭南: 'Weinan', 灞桥: 'Baqiao',
  照金: 'Zhaojin', 甘泉: 'Ganquan', 略阳: 'Lueyang', 神木: 'Shenmu', 米脂: 'Mizhi',
  绥德: 'Suide', 蒲城: 'Pucheng', 蜀河: 'Shuhe', 西安北: "Xi'an North", 西安南: "Xi'an South",
  铜川: 'Tongchuan', 锦界: 'Jinjie', 长武: 'Changwu', 靖边: 'Jingbian', 韩城: 'Hancheng',
  麟游: 'Linyou', 黄陵: 'Huangling',
};

const CITIES = {
  西安市: "Xi'an", 榆林市: 'Yulin', 延安市: "Yan'an", 咸阳市: 'Xianyang', 渭南市: 'Weinan',
  宝鸡市: 'Baoji', 汉中市: 'Hanzhong', 安康市: 'Ankang', 商洛市: 'Shangluo', 铜川市: 'Tongchuan',
};

const REGIONS = { 陕北: 'North Shaanxi', 关中: 'Guanzhong', 陕南: 'South Shaanxi' };

const GROUPS = {
  华电: 'Huadian', 华能: 'Huaneng', 国源: 'Guoyuan', 国能: 'Guoneng', 大唐: 'Datang',
  山东信发: 'Shandong Xinfa', 陕投: 'Shaanxi Investment', 京能: 'Jingneng', 有色: 'Nonferrous',
};

const SECTIONS = {
  '榆林—关中双回': 'Yulin–Guanzhong double circuit',
  '神木—府谷断面': 'Shenmu–Fugu section',
  '彬长—乾县断面': 'Binchang–Qianxian section',
  '渭南—西安断面': "Weinan–Xi'an section",
  '宝鸡—咸阳断面': 'Baoji–Xianyang section',
  云谷变下网: 'Yungu off-take',
  沙当双回: 'Shadang double circuit',
  素当线: 'Sudang line',
  '汉中—安康断面': 'Hanzhong–Ankang section',
  定边主变上网: 'Dingbian transformer injection',
  万泉变上网: 'Wanquan injection',
  西庄主变倒送: 'Xizhuang reverse flow',
};

const INDUSTRIES = {
  工业: 'Industry', 冶炼: 'Smelting', 商业: 'Commercial', 酒店: 'Hotel', 光伏: 'PV', 水务: 'Water',
};

const UNIT_TYPES = {
  燃煤: 'Coal', 热电联产: 'CHP', 煤矸石: 'Coal gangue', 燃气: 'Gas', 生物质: 'Biomass',
};

const ELEMENTS = {
  temperature: 'Air temp',
  humidity: 'Humidity',
  windSpeed: 'Wind speed',
  windDirection: 'Wind dir.',
  irradiance: 'Irradiance',
  precipitationProb: 'Rain prob.',
  rainfall: 'Rainfall',
  cloudCover: 'Cloud cover',
  dewPoint: 'Dew point',
  feelsLike: 'Feels like',
  pressure: 'Pressure',
};

const DATA_TYPES = { 日前: 'Day-ahead', 实时: 'Real-time' };

const SPREAD_CLASS = { 正价差: 'Positive', 负价差: 'Negative', 零价差: 'Zero' };

// Node names carry a 变 (substation) suffix in the database; strip it before lookup.
export const nodeName = (value) => {
  if (!value) return '';
  const bare = String(value).replace(/变$/, '');
  return NODES[bare] || bare;
};

export const cityName = (value) => {
  const raw = String(value || '');
  return CITIES[raw] || CITIES[`${raw}市`] || raw.replace(/市$/, '');
};
export const regionName = (value) => REGIONS[value] || value || '';
export const groupName = (value) => GROUPS[value] || value || '';
export const sectionName = (value) => SECTIONS[value] || value || '';
export const industryName = (value) => INDUSTRIES[value] || value || '';
export const unitTypeName = (value) => UNIT_TYPES[value] || value || '';
export const elementName = (value) => ELEMENTS[value] || value || '';
export const dataTypeName = (value) => DATA_TYPES[value] || value || '';
export const spreadClassName = (value) => SPREAD_CLASS[value] || value || '';

export const nodeList = Object.values(NODES);