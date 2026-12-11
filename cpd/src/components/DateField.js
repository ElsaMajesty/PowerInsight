// 日期选择器（纯 JS 实现，不依赖原生模块，Expo Go / 模拟器 / Web 都能跑）
//
// 设计前提：后端快照是"一天一份"，所以只有 availableDates 里的日期可选，
// 其余日期置灰并标注无数据。默认值由 App 从 /api/health 的 snapshotDate 注入。

import React, { useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Segmented from './Segmented';
import GlassSurface from './GlassSurface';
import { appConfig } from '../theme';
import { parseDateString, toDateString } from '../utils/format';

const { colors, radius, spacing, fontSize } = appConfig;
const WEEK = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function monthMatrix(year, month) {
  // month: 0-11，返回 6*7 的日期格子（以星期日为第一列）
  const first = new Date(year, month, 1);
  const offset = first.getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells = [];
  for (let i = 0; i < offset; i += 1) cells.push(null);
  for (let d = 1; d <= daysInMonth; d += 1) cells.push(new Date(year, month, d));
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

export default function DateField({ value, onChange, availableDates = [], label = 'Date', window }) {
  const base = parseDateString(value) || new Date();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');
  const [cursor, setCursor] = useState({ year: base.getFullYear(), month: base.getMonth() });

  const cells = useMemo(() => monthMatrix(cursor.year, cursor.month), [cursor]);
  const available = useMemo(() => new Set(availableDates.filter(Boolean)), [availableDates]);

  const restricted = !!window || available.size > 0;

  const openPicker = () => {
    const d = parseDateString(value) || new Date();
    setCursor({ year: d.getFullYear(), month: d.getMonth() });
    setQuery('');
    setError('');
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
    if (restricted && !available.has(str)) return;
    onChange(str);
    setOpen(false);
  };

  const search = () => {
    const raw = query.trim();
    const date = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? parseDateString(raw) : null;
    if (!date || toDateString(date) !== raw) {
      setError('Enter a valid date in YYYY-MM-DD format.');
      return;
    }
    if (restricted && !available.has(raw)) {
      setError('No data is available for this date.');
      return;
    }
    pick(date);
  };

  return (
    <>
      <TouchableOpacity accessibilityRole="button" accessibilityLabel={'Open calendar: ' + label} style={styles.field} onPress={openPicker} activeOpacity={0.8}>
        <GlassSurface radius={radius} />
        <Ionicons name="calendar-outline" size={15} color={colors.muted} />
        <View style={{ marginLeft: 8 }}>
          <Text style={styles.fieldLabel}>{label}</Text>
          <Text style={styles.fieldValue}>{value || '—'}</Text>
        </View>
      </TouchableOpacity>

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <View style={styles.backdrop}>
          <ScrollView style={styles.panel} keyboardShouldPersistTaps="handled">
            <View style={styles.head}>
              <TouchableOpacity onPress={() => shiftMonth(-1)} hitSlop={10}>
                <Ionicons name="chevron-back" size={20} color={colors.text} />
              </TouchableOpacity>
              <Text style={styles.headTitle}>
                {new Date(cursor.year, cursor.month, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
              </Text>
              <TouchableOpacity onPress={() => shiftMonth(1)} hitSlop={10}>
                <Ionicons name="chevron-forward" size={20} color={colors.text} />
              </TouchableOpacity>
            </View>

            {window && <Segmented options={[{ key: false, label: 'Up to now' }, { key: true, label: 'Forecast' }]}
              value={window.forecast} onChange={value => { setError(''); window.setForecast(value); }} />}
            {window && !window.forecast && <Text style={styles.footNote}>Through {window.cutoff} (China time)</Text>}
            <View style={styles.searchRow}>
              <TextInput accessibilityLabel="Search date" style={styles.searchInput}
                placeholder="Search date (YYYY-MM-DD)" placeholderTextColor={colors.muted}
                value={query} onChangeText={(value) => { setQuery(value); setError(''); }}
                onSubmitEditing={search} returnKeyType="search" maxLength={10} autoCorrect={false} />
              <TouchableOpacity accessibilityRole="button" style={styles.searchButton} onPress={search}>
                <Text style={styles.cellTextSelected}>Search</Text>
              </TouchableOpacity>
            </View>
            {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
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
                const enabled = !restricted || available.has(str);
                return (
                  <TouchableOpacity
                    key={str}
                    accessibilityRole="button" accessibilityLabel={str}
                    accessibilityState={{ selected: isSelected, disabled: !enabled }}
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

            <View style={styles.footer}>
              <Text style={styles.footNote}>Select a date with available data.</Text>
              <TouchableOpacity accessibilityRole="button" onPress={() => setOpen(false)}>
                <Text style={styles.cellText}>Cancel</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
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
    flexGrow: 0, width: '100%', alignSelf: 'center', maxWidth: 440, maxHeight: '90%',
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
  searchRow: { flexDirection: 'row', gap: 8, marginBottom: 10, alignItems: 'center' },
  searchInput: { flex: 1, minWidth: 0, color: colors.text, borderColor: colors.border,
    borderWidth: 1, borderRadius: 12, minHeight: 42, paddingHorizontal: 10, backgroundColor: '#FFFFFF' },
  searchButton: { padding: 12, borderRadius: 12, backgroundColor: colors.primary },
  error: { color: colors.bad, marginBottom: 8 },
  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 12 },
  footNote: { flex: 1, color: colors.muted, fontSize: fontSize.caption, marginTop: spacing.md, lineHeight: 16 },
});
