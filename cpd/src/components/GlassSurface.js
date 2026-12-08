// 液态玻璃面板 · 蓝白版
// 七层里能用 View/SVG 做到的都做了：背景（页面级）、形状、染色、高光、色散、阴影；
// 「折射」需要 GPU shader，原生 RN 没有（除非上 native 库/dev client），这里用斜向光泽带近似。
// 网页端额外叠 backdropFilter 真模糊；如果装了 expo-blur，手机上也有真模糊。
import React from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, Stop, Rect } from 'react-native-svg';
import { appConfig, glass } from '../theme';

const { colors } = appConfig;

// 有 expo-blur 就用，没有就退化成半透明面（不报错）
let BlurView = null;
try {
  // eslint-disable-next-line global-require
  BlurView = require('expo-blur').BlurView;
} catch (e) {
  BlurView = null;
}

const webBlur = Platform.select({
  web: {
    backdropFilter: `blur(${glass.blur}px) saturate(150%)`,
    WebkitBackdropFilter: `blur(${glass.blur}px) saturate(150%)`,
  },
  default: {},
});

export default function GlassSurface({
  children,
  style,
  radius = glass.radiusMd,
  variant = 'raised',
  tint = null,
  padded = true,
}) {
  const bg =
    tint ||
    (variant === 'raised'
      ? glass.surfaceRaised
      : variant === 'sunken'
      ? glass.surfaceSunken
      : glass.surface);

  return (
    <View style={[styles.shadow, { borderRadius: radius }, style]}>
      {/* 背景模糊：手机用 BlurView，网页用 backdrop-filter */}
      {BlurView && Platform.OS !== 'web' && (
        <BlurView
          intensity={36}
          tint="light"
          style={[StyleSheet.absoluteFill, { borderRadius: radius }]}
        />
      )}

      <View
        style={[
          styles.inner,
          webBlur,
          {
            borderRadius: radius,
            backgroundColor: bg,
            borderColor: glass.stroke,
            padding: padded ? appConfig.space.md : 0,
          },
        ]}
      >
        {/* 顶部内发光 */}
        <Svg pointerEvents="none" style={styles.topGlow} width="100%" height={110}>
          <Defs>
            <LinearGradient id="glassTopGlow" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor="#FFFFFF" stopOpacity="0.34" />
              <Stop offset="0.5" stopColor="#FFFFFF" stopOpacity="0.08" />
              <Stop offset="1" stopColor="#FFFFFF" stopOpacity="0" />
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width="100%" height="100%" fill="url(#glassTopGlow)" />
        </Svg>

        {/* 斜向光泽带：近似折射带来的明暗流动 */}
        <View pointerEvents="none" style={styles.sheen} />
        {/* 上沿高光（亮） */}
        <View pointerEvents="none" style={styles.topLine} />
        {/* 下沿暗边（厚度） */}
        <View pointerEvents="none" style={styles.bottomLine} />
        {/* 左右边缘色散：青 / 洋红两条极淡的光谱边 */}
        <View pointerEvents="none" style={[styles.dispersion, styles.dispL]} />
        <View pointerEvents="none" style={[styles.dispersion, styles.dispR]} />

        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  shadow: {
    shadowColor: glass.shadowColor,
    shadowOpacity: glass.shadowOpacity,
    shadowRadius: glass.shadowRadius,
    shadowOffset: glass.shadowOffset,
    elevation: glass.elevation,
  },
  inner: { borderWidth: 1, overflow: 'hidden' },
  topGlow: { position: 'absolute', top: 0, left: 0, right: 0 },
  sheen: {
    position: 'absolute',
    top: -40,
    left: '-30%',
    width: '160%',
    height: 96,
    backgroundColor: glass.sheenSoft,
    transform: [{ rotate: '-12deg' }],
  },
  topLine: {
    position: 'absolute',
    top: 0,
    left: '8%',
    right: '8%',
    height: 1,
    backgroundColor: glass.sheen,
  },
  bottomLine: {
    position: 'absolute',
    bottom: 0,
    left: '12%',
    right: '12%',
    height: 1,
    backgroundColor: 'rgba(18,32,58,0.10)',
  },
  dispersion: { position: 'absolute', top: '18%', bottom: '18%', width: 1.5, opacity: 0.5 },
  dispL: { left: 0.5, backgroundColor: 'rgba(70,190,255,0.55)' },
  dispR: { right: 0.5, backgroundColor: 'rgba(255,110,190,0.35)' },
});
