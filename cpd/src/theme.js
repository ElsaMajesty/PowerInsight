// 全局样式与配色（负责人：M4）
// 所有页面只取这里的颜色与圆角，不写魔法数字。

export const appConfig = {
  appName: 'PowerInsight',
  colors: {
    bg: '#EFF4FB', // 蓝白底
    card: '#FFFFFF',
    border: '#DCE5F2',
    primary: '#2F6BE0',
    accent: '#0FA3B1',
    good: '#1F9E7A',
    bad: '#D64545',
    text: '#12203A', // 墨蓝，不是纯黑
    muted: '#64758F',
  },
  radius: 14,
  // 字号阶梯：五个页面共用，保证不像五个 App
  type: {
    display: 30,
    title: 22,
    heading: 17,
    body: 14,
    label: 12,
    caption: 11,
  },
  // 间距阶梯：4 的倍数
  space: {
    xs: 6,
    sm: 10,
    md: 16,
    lg: 22,
    xl: 30,
  },
};

// 液态玻璃（Liquid Glass）设计令牌 · 蓝白版
// 做法：白色半透明面 + 上沿高光 + 斜向光泽带 + 柔和大阴影。
// 浅色底上的玻璃是“白雾”，描边要暗一点才立得住，不能用纯白描边。
// 全部用 View / react-native-svg 实现，不引入 expo-blur，课程 APK 也能跑。
export const glass = {
  surface: 'rgba(255,255,255,0.26)',
  surfaceRaised: 'rgba(255,255,255,0.30)',
  surfaceSunken: 'rgba(255,255,255,0.38)',
  // 描边：浅色底上用墨蓝的低透明度，而不是白色
  stroke: 'rgba(18,32,58,0.10)',
  strokeSoft: 'rgba(18,32,58,0.06)',
  strokeDark: 'rgba(18,32,58,0.12)',
  // 高光
  sheen: 'rgba(255,255,255,0.95)',
  sheenSoft: 'rgba(255,255,255,0.42)',
  // 品牌玻璃
  tint: 'rgba(47,107,224,0.12)',
  tintStrong: 'rgba(47,107,224,0.92)',
  // 圆角
  radiusLg: 30,
  radiusMd: 20,
  radiusSm: 14,
  // 阴影：浅色底要“大而淡”，否则显脏
  shadowColor: '#1B3A6B',
  shadowOpacity: 0.14,
  shadowRadius: 26,
  shadowOffset: { width: 0, height: 14 },
  elevation: 10,
  // 网页端真实模糊
  blur: 22,
};

export default appConfig;
