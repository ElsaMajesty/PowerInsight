// 通用卡片与指标（负责人：M4）
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import GlassSurface from './GlassSurface';
import { appConfig } from '../theme';

const { colors, radius, spacing, fontSize } = appConfig;

export function Card({ title, subtitle, right, children, style }) {
  return (
    <View style={[styles.card, style]}>
      <GlassSurface radius={radius} />
      {(title || right) && (
        <View style={styles.cardHead}>
          <View style={{ flex: 1 }}>
            {!!title && <Text style={styles.cardTitle}>{title}</Text>}
            {!!subtitle && <Text style={styles.cardSub}>{subtitle}</Text>}
          </View>
          {right}
        </View>
      )}
      {children}
    </View>
  );
}

export function Row({ label, value, valueColor, note }) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>
        {label}
        {note ? <Text style={styles.rowNote}> {note}</Text> : null}
      </Text>
      <Text style={[styles.rowValue, valueColor ? { color: valueColor } : null]}>{value}</Text>
    </View>
  );
}

export function Kpi({ label, value, unit, color, size = 'md' }) {
  return (
    <View style={styles.kpi}>
      <Text style={[styles.kpiValue, size === 'lg' && styles.kpiValueLg, color ? { color } : null]} numberOfLines={1}>
        {value}
        {!!unit && <Text style={styles.kpiUnit}> {unit}</Text>}
      </Text>
      <Text style={styles.kpiLabel} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

export function KpiRow({ children }) {
  return <View style={styles.kpiRow}>{children}</View>;
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: 'rgba(247,251,255,0.42)',
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg - 2,
    marginBottom: spacing.md,
  },
  cardHead: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: spacing.sm + 2,
  },
  cardTitle: { color: colors.text, fontSize: fontSize.title, fontWeight: '600' },
  cardSub: { color: colors.muted, fontSize: fontSize.caption, marginTop: 3 },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 6,
  },
  rowLabel: { color: colors.muted, fontSize: fontSize.small + 1 },
  rowNote: { color: colors.border, fontSize: fontSize.caption },
  rowValue: { color: colors.text, fontSize: fontSize.small + 1, fontWeight: '600' },
  kpiRow: { flexDirection: 'row', marginBottom: spacing.sm },
  kpi: { flex: 1 },
  kpiValue: { color: colors.text, fontSize: fontSize.h2 - 2, fontWeight: '700' },
  kpiValueLg: { fontSize: fontSize.hero },
  kpiUnit: { fontSize: fontSize.caption, color: colors.muted, fontWeight: '400' },
  kpiLabel: { color: colors.muted, fontSize: fontSize.caption, marginTop: 2 },
});

export default Card;
