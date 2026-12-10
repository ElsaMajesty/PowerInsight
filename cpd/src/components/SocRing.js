// SOC 环形指示（纯 SVG，无第三方图表库）
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { appConfig } from '../theme';

const { colors, fontSize } = appConfig;

export default function SocRing({ value = 0, size = 132, stroke = 10, label = 'SOC' }) {
  const pct = Math.max(0, Math.min(100, Number(value) || 0));
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const color = pct >= 80 ? colors.good : pct <= 20 ? colors.bad : colors.primary;

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={colors.border} strokeWidth={stroke} fill="none" />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={color}
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${(c * pct) / 100} ${c}`}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      <Text style={styles.value}>
        {pct.toFixed(1)}
        <Text style={styles.unit}>%</Text>
      </Text>
      <Text style={styles.label}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  value: { color: colors.text, fontSize: fontSize.h2 + 2, fontWeight: '700' },
  unit: { fontSize: fontSize.small, color: colors.muted, fontWeight: '400' },
  label: { color: colors.muted, fontSize: fontSize.caption, marginTop: 2 },
});
