// 背景光晕 + 结构（液态玻璃需要“背后有东西可透”）
// 蓝白版：浅底 + 蓝/青柔光 + 细网格 + 一条电价曲线 + 一个巨大的半透明数字。
// 网格和曲线不是装饰：玻璃卡片压上去的时候，它们被折射/遮挡的方式决定了“像不像玻璃”。
import React from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Svg, {
  Defs,
  RadialGradient,
  Stop,
  Rect,
  Circle,
  Line,
  Path,
} from 'react-native-svg';
import { appConfig } from '../theme';

const { colors } = appConfig;

export default function AuroraBackground({ children }) {
  const { width, height } = useWindowDimensions();

  const cols = [];
  for (let i = 0; i <= 12; i++) {
    const x = (width / 12) * i;
    cols.push(<Line key={'v' + i} x1={x} y1={0} x2={x} y2={height} stroke="rgba(47,107,224,0.10)" strokeWidth={1} />);
  }
  const rows = [];
  for (let i = 0; i <= 20; i++) {
    const y = (height / 20) * i;
    rows.push(<Line key={'h' + i} x1={0} y1={y} x2={width} y2={y} stroke="rgba(47,107,224,0.10)" strokeWidth={1} />);
  }

  return (
    <View style={styles.root}>
      <Svg width="100%" height="100%" style={StyleSheet.absoluteFill}>
        <Defs>
          <RadialGradient id="glowBlue" cx="0.2" cy="0.14" r="0.8">
            <Stop offset="0" stopColor={colors.primary} stopOpacity="0.34" />
            <Stop offset="0.5" stopColor={colors.primary} stopOpacity="0.12" />
            <Stop offset="1" stopColor={colors.primary} stopOpacity="0" />
          </RadialGradient>
          <RadialGradient id="glowTeal" cx="0.88" cy="0.84" r="0.85">
            <Stop offset="0" stopColor={colors.accent} stopOpacity="0.24" />
            <Stop offset="0.55" stopColor={colors.accent} stopOpacity="0.07" />
            <Stop offset="1" stopColor={colors.accent} stopOpacity="0" />
          </RadialGradient>
          <RadialGradient id="glowSky" cx="0.6" cy="0.2" r="0.6">
            <Stop offset="0" stopColor="#7FA9F5" stopOpacity="0.26" />
            <Stop offset="0.6" stopColor="#7FA9F5" stopOpacity="0.05" />
            <Stop offset="1" stopColor="#7FA9F5" stopOpacity="0" />
          </RadialGradient>
        </Defs>

        <Rect width="100%" height="100%" fill={colors.bg} />
        <Circle cx={width * 0.16} cy={height * 0.12} r={width * 0.95} fill="url(#glowBlue)" />
        <Circle cx={width * 0.92} cy={height * 0.86} r={width * 0.8} fill="url(#glowTeal)" />
        <Circle cx={width * 0.62} cy={height * 0.24} r={width * 0.62} fill="url(#glowSky)" />

        {/* 细网格 */}
        {cols}
        {rows}

        {/* 电价曲线（两条，实线 + 虚线） */}
        <Path
          d="M-20 620 L40 600 L80 640 L120 560 L160 585 L200 505 L240 545 L280 455 L320 500 L360 420 L400 470 L450 410"
          fill="none"
          stroke="rgba(47,107,224,0.34)"
          strokeWidth={2.5}
          strokeLinejoin="round"
        />
        <Path
          d="M-20 690 L40 672 L80 706 L120 640 L160 664 L200 596 L240 632 L280 556 L320 596 L360 520 L400 566 L450 512"
          fill="none"
          stroke="rgba(15,163,177,0.28)"
          strokeWidth={2}
          strokeDasharray="6 6"
        />
      </Svg>

      {/* 巨大的半透明数字：大色块被玻璃压住时，边界最容易被读成“折射” */}
      <Text pointerEvents="none" style={[styles.ghost, { top: height * 0.55, fontSize: width * 0.36 }]}>
        0.41
      </Text>

      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  ghost: {
    position: 'absolute',
    left: -width0(),
    fontWeight: '800',
    letterSpacing: -8,
    color: 'rgba(47,107,224,0.14)',
  },
});

// StyleSheet 里不能用 useWindowDimensions，这里给一个安全默认值
function width0() {
  return 24;
}
