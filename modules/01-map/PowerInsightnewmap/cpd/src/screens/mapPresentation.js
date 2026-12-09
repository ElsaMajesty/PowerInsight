export const mapColors = {
  bg: '#FFFFFF',
  card: '#F4F6FA',
  border: '#DFE4ED',
  primary: '#2563EB',
  accent: '#956010',
  good: '#137649',
  bad: '#B4232D',
  text: '#182230',
  muted: '#566274',
  selected: '#E8F0FF',
};

export const mapRadius = 16;

const places = {
  丹江: 'Danjiang', 凤翔: 'Fengxiang', 咸阳: 'Xianyang', 商洛: 'Shangluo',
  大荔: 'Dali', 子长: 'Zichang', 安康: 'Ankang', 定边: 'Dingbian',
  宝鸡: 'Baoji', 富县: 'Fuxian', 府谷: 'Fugu', 延安: "Yan'an",
  彬长: 'Binchang', 旬阳: 'Xunyang', 榆林: 'Yulin', 横山: 'Hengshan',
  汉中: 'Hanzhong', 洛川: 'Luochuan', 渭南: 'Weinan', 灞桥: 'Baqiao',
  照金: 'Zhaojin', 甘泉: 'Ganquan', 略阳: 'Lueyang', 神木: 'Shenmu',
  米脂: 'Mizhi', 绥德: 'Suide', 蒲城: 'Pucheng', 蜀河: 'Shuhe',
  西安: "Xi'an", 西安北: "Xi'an North", 西安南: "Xi'an South",
  铜川: 'Tongchuan', 锦界: 'Jinjie', 长武: 'Changwu', 靖边: 'Jingbian',
  韩城: 'Hancheng', 麟游: 'Linyou', 黄陵: 'Huangling',
  乐天: 'Letian', 印池: 'Yinchi', 双河榆横: 'Shuanghe Yuheng',
  喜河: 'Xihe', 圣地: 'Shengdi', 塞北: 'Saibei', 太级城: 'Taijicheng',
  安塞: 'Ansai', 泾阳: 'Jingyang', 渭河: 'Weihe', 神华阳光: 'Shenhua Yangguang',
};

export const regionNames = {
  陕北: 'Northern Shaanxi',
  关中: 'Guanzhong',
  陕南: 'Southern Shaanxi',
};

const plantTypes = {
  二期电厂: 'Power Plant (Phase II)',
  三期电厂: 'Power Plant (Phase III)',
  水电厂: 'Hydropower Plant',
  热电厂: 'CHP Plant',
  热电: 'CHP Plant',
  二厂: 'No. 2 Power Plant',
  电厂: 'Power Plant',
};

export const cityName = (city) => places[city] ?? 'Unknown city';
export const regionName = (region) => regionNames[region] ?? 'Unknown region';
export const nodeName = (node) => {
  const place = places[node.replace(/变$/, '')];
  return place ? place + ' Substation' : 'Unknown substation';
};
export const plantName = (plant) => {
  const suffix = Object.keys(plantTypes).find((type) => plant.endsWith(type));
  const place = suffix && places[plant.slice(0, -suffix.length)];
  return place ? place + ' ' + plantTypes[suffix] : 'Unknown plant';
};
export const unitName = (unit) => {
  const match = unit.match(/^#(\d+)(发电机|机组|机)$/);
  return match ? (match[2] === '发电机' ? 'Generator ' : 'Unit ') + match[1] : 'Unknown unit';
};

export const mapDataNote = (note) => note === '仿真构造（用于系统联调，非真实交易数据）'
  ? 'Simulated data for system testing'
  : /[\u3400-\u9fff]/.test(note) ? 'Data source note unavailable in English' : note;
