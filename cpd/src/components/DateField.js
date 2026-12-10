// 日期选择器（纯 JS 实现，不依赖原生模块，Expo Go / 模拟器 / Web 都能跑）
//
// 设计前提：后端快照是"一天一份"，所以只有 availableDates 里的日期可选，
// 其余日期置灰并标注无数据。默认值由 App 从 /api/health 的 snapshotDate 注入。

import React, { useMemo, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { appConfig } from '../theme';
import { parseDateString, toDateString } from '../utils/format';

const { colors, radius, spacing, fontSize } = appConfig;
const WEEK = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

function monthMatrix(year, month) {
  // month: 0-11，返回 6*7 的日期格子（周一为第一列）
  const first = new Date(year, month, 1);
  const offset = (first.getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells = [];
  for (let i = 0; i < offset; i += 1) cells.push(null);
  for (let d = 1; d <= daysInMonth; d += 1) cells.push(new Date(year, month, d));
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

export default function DateField({ value, onChange, availableDates = [], label = 'Date' }) {
  const base = parseDateString(value) || new Date();
  const [open, setOpen] = useState(false);
  const [cursor, setCursor] = useState({ year: base.getFullYear(), month: base.getMonth() });

  const cells = useMemo(() => monthMatrix(cursor.year, cursor.month), [cursor]);
  const available = useMemo(() => new Set(availableDates.filter(Boolean)), [availableDates]);

  const openPicker = () => {
    const d = parseDateString(value) || new Date();
    setCursor({ year: d.getFullYear(), month: d.getMonth() });
    setOpen(true);
  };

  const shiftMonth = (delta) => {
    const m = cursor.month + delta;
    if (m < 0) setCursor({ year: cursor.year - 1, month: 11 });
    else if (m > 11) setCursor({ year: cursor.year + 1, month: 0 });
    else setCursor({ year: cursor.year, month: m });
  };

  const pick = (date) => {
    const str = toDateString(date);
    if (available.size && !available.has(str)) return;
    onChange(str);
    setOpen(false);
  };

  return (
    <>
      <TouchableOpacity style={styles.field} onPress={openPicker} activeOpacity={0.8}>
        <Ionicons name="calendar-outline" size={15} color={colors.muted} />
        <View style={{ marginLeft: 8 }}>
          <Text style={styles.fieldLabel}>{label}</Text>
          <Text style={styles.fieldValue}>{value || '—'}</Text>
        </View>
      </TouchableOpacity>

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setOpen(false)}>
          <Pressable style={styles.panel} onPress={() => {}}>
            <View style={styles.head}>
              <TouchableOpacity onPress={() => shiftMonth(-1)} hitSlop={10}>
                <Ionicons name="chevron-back" size={20} color={colors.text} />
              </TouchableOpacity>
              <Text style={styles.headTitle}>
                {cursor.year} / {String(cursor.month + 1).padStart(2, '0')}
              </Text>
              <TouchableOpacity onPress={() => shiftMonth(1)} hitSlop={10}>
                <Ionicons name="chevron-forward" size={20} color={colors.text} />
              </TouchableOpacity>
            </View>

            <View style={styles.weekRow}>
              {WEEK.map((w) => (
                <Text key={w} style={styles.week}>
                  {w}
                </Text>
              ))}
            </View>

            <View style={styles.grid}>
              {cells.map((date, idx) => {
                if (!date) return <View key={`blank-${idx}`} style={styles.cell} />;
                const str = toDateString(date);
                const isSelected = str === value;
                const enabled = !available.size || available.has(str);
                return (
                  <TouchableOpacity
                    key={str}
                    style={[styles.cell, isSelected && styles.cellSelected]}
                    onPress={() => pick(date)}
                    disabled={!enabled}
                  >
                    <Text
                      style={[
                        styles.cellText,
                        !enabled && styles.cellTextOff,
                        isSelected && styles.cellTextSelected,
                      ]}
                    >
                      {date.getDate()}
                    </Text>
                    {enabled && available.has(str) && !isSelected ? <View style={styles.dot} /> : null}
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={styles.footNote}>
              Dotted days have a snapshot in the backend; other days return NO_DATA
            </Text>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius,
    paddingVertical: 7,
    paddingHorizontal: spacing.md,
  },
  fieldLabel: { color: colors.muted, fontSize: 10 },
  fieldValue: { color: colors.text, fontSize: fontSize.body - 1, fontWeight: '600' },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(4, 8, 16, 0.72)',
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
  },
  panel: {
    backgroundColor: colors.card,
    borderRadius: radius + 4,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
  },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.md },
  headTitle: { color: colors.text, fontSize: fontSize.title, fontWeight: '600' },
  weekRow: { flexDirection: 'row', marginBottom: 4 },
  week: { flex: 1, textAlign: 'center', color: colors.muted, fontSize: fontSize.caption },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: {
    width: `${100 / 7}%`,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius,
  },
  cellSelected: { backgroundColor: colors.primary },
  cellText: { color: colors.text, fontSize: fontSize.body },
  cellTextOff: { color: colors.border, textDecorationLine: 'line-through' },
  cellTextSelected: { color: colors.onPrimary, fontWeight: '700' },
  dot: { width: 4, height: 4, borderRadius: 2, backgroundColor: colors.accent, marginTop: 2 },
  footNote: { color: colors.muted, fontSize: fontSize.caption, marginTop: spacing.md, lineHeight: 16 },
});
