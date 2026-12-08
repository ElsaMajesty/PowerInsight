// 液态玻璃按钮：竖向渐变 + 顶部高光 + 按压回弹
// primary = 蓝色染色玻璃；ghost = 纯玻璃
import React, { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Defs, LinearGradient, Stop, Rect } from 'react-native-svg';
import { appConfig, glass } from '../theme';

const { colors, type, space } = appConfig;

export default function GlassButton({
  title,
  onPress,
  variant = 'primary',
  loading = false,
  disabled = false,
  accessibilityLabel,
  style,
}) {
  const [pressed, setPressed] = useState(false);
  const isPrimary = variant === 'primary';
  const off = disabled || loading;

  return (
    <Pressable
      onPress={off ? undefined : onPress}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || title}
      accessibilityState={{ disabled: off, busy: loading }}
      style={[
        styles.btn,
        {
          backgroundColor: isPrimary ? glass.tintStrong : glass.surface,
          borderColor: isPrimary ? 'rgba(255,255,255,0.35)' : glass.stroke,
          opacity: off ? 0.55 : pressed ? 0.88 : 1,
          transform: [{ scale: pressed ? 0.985 : 1 }],
        },
        style,
      ]}
    >
      {/* 竖向渐变：上亮下暗，玻璃按钮的厚度感 */}
      <Svg pointerEvents="none" width="100%" height="100%" style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id={isPrimary ? 'btnGradP' : 'btnGradG'} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#FFFFFF" stopOpacity={isPrimary ? '0.30' : '0.14'} />
            <Stop offset="0.5" stopColor="#FFFFFF" stopOpacity="0.04" />
            <Stop offset="1" stopColor="#000000" stopOpacity="0.12" />
          </LinearGradient>
        </Defs>
        <Rect
          x="0"
          y="0"
          width="100%"
          height="100%"
          fill={`url(#${isPrimary ? 'btnGradP' : 'btnGradG'})`}
        />
      </Svg>

      {/* 顶部高光线 */}
      <View pointerEvents="none" style={styles.gloss} />

      {loading ? (
        <ActivityIndicator color={isPrimary ? '#FFFFFF' : colors.text} />
      ) : (
        <Text style={[styles.txt, !isPrimary && { color: appConfig.colors.text }]}>{title}</Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: {
    height: 52,
    borderRadius: glass.radiusMd,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    shadowColor: glass.shadowColor,
    shadowOpacity: 0.35,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 10 },
    elevation: 8,
  },
  gloss: {
    position: 'absolute',
    top: 0,
    left: '10%',
    right: '10%',
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.55)',
  },
  txt: {
    color: '#FFFFFF',
    fontSize: type.body + 1,
    fontWeight: '700',
    letterSpacing: 0.4,
    paddingHorizontal: space.md,
  },
});
