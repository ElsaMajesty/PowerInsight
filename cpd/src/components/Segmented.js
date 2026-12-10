// 分段选择器（文字胶囊），用于日前/实时、96/24 点、电压等级筛选
import React from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { appConfig } from '../theme';

const { colors, radius, spacing, fontSize } = appConfig;

export default function Segmented({ options, value, onChange, scrollable = false, style }) {
  const body = options.map((opt) => {
    const active = opt.key === value;
    const activeColor = opt.color || colors.primary;
    return (
      <TouchableOpacity
        key={opt.key}
        onPress={() => onChange(opt.key)}
        activeOpacity={0.8}
        style={[
          styles.chip,
          active ? { backgroundColor: activeColor, borderColor: activeColor } : null,
        ]}
      >
        <Text style={[styles.text, active && { color: colors.onPrimary }]}>{opt.label}</Text>
      </TouchableOpacity>
    );
  });

  if (scrollable) {
    return (
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={style} contentContainerStyle={styles.row}>
        {body}
      </ScrollView>
    );
  }
  return <View style={[styles.row, styles.wrap, style]}>{body}</View>;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  wrap: { flexWrap: 'wrap' },
  chip: {
    paddingVertical: 7,
    paddingHorizontal: 14,
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    marginRight: spacing.sm - 2,
    marginBottom: spacing.sm - 2,
  },
  text: { color: colors.textDim, fontSize: fontSize.small + 1 },
});
