// Global palette and spacing. Screens take every colour from here, no magic values.
export const appConfig = {
  appName: 'PowerInsight',
  colors: {
    bg: '#F4F7FC',
    bgTop: '#EEF4FF',
    card: '#FFFFFF',
    cardAlt: '#F3F6FB',
    border: '#E2E8F2',
    borderStrong: '#CFD8E8',
    primary: '#2563EB',
    primary2: '#4F8DFF',
    primarySoft: 'rgba(37, 99, 235, 0.09)',
    accent: '#F59E0B',
    good: '#10A37F',
    bad: '#E0453F',
    warn: '#E08A15',
    text: '#0F1B2E',
    textDim: '#44506A',
    muted: '#7C879C',
    onPrimary: '#FFFFFF',
    shadow: '#183164',
  },
  radius: 18,
  radiusSm: 12,
  spacing: { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 },
  fontSize: { caption: 11, small: 12, body: 14, title: 16, h2: 20, h1: 24, hero: 30 },
};

export const seriesColors = {
  load: appConfig.colors.primary,
  wind: '#0EA5E9',
  solar: '#F59E0B',
  hydro: '#0D9488',
  nonMarketFire: '#94A3B8',
  bidSpace: '#8B5CF6',
};

export default appConfig;
