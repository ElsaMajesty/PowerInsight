// 全局样式与配色（负责人：M4）
// 所有页面只取这里的颜色、间距、圆角，不写魔法数字。

export const appConfig = {
  appName: 'PowerInsight',
  colors: {
    bg: '#0B1220',
    card: '#141C2F',
    cardAlt: '#1A2440',
    border: '#232D45',
    primary: '#4C8DFF',
    primarySoft: 'rgba(76, 141, 255, 0.16)',
    accent: '#FFB703',
    good: '#2A9D8F',
    bad: '#D62828',
    warn: '#E9A13B',
    text: '#E9EDF5',
    textDim: '#C3CBDA',
    muted: '#8B97AD',
    onPrimary: '#FFFFFF',
  },
  radius: 14,
  radiusSm: 10,
  spacing: { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 },
  fontSize: { caption: 11, small: 12, body: 14, title: 16, h2: 20, h1: 24, hero: 32 },
};

// 曲线配色：6 条序列固定取色，避免同一张图里撞色
export const seriesColors = {
  load: appConfig.colors.primary,
  wind: appConfig.colors.good,
  solar: '#E8B04B',
  hydro: '#4B9BE8',
  nonMarketFire: appConfig.colors.bad,
  bidSpace: '#9B7BE8',
};

export default appConfig;
