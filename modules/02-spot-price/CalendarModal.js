import React, { useEffect, useMemo, useState } from 'react';
import { Modal, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';

import { lightPageConfig } from '../theme';

const { colors, radius } = lightPageConfig;
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const CELL_WIDTH = '14.2857%';
const CELL_HEIGHT = 44;

const pad2 = (n) => String(n).padStart(2, '0');

function todayString() {
  const now = new Date();
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
}

function shiftMonth(month, delta) {
  const [year, mon] = month.split('-').map(Number);
  const d = new Date(Date.UTC(year, mon - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}`;
}

function normalizeDateInput(text) {
  let raw = String(text || '')
    .trim()
    .replace(/[./]/g, '-')
    .replace(/年|月/g, '-')
    .replace(/日/g, '')
    .replace(/\s+/g, '');
  if (/^\d{8}$/.test(raw)) {
    raw = `${raw.slice(0, 4)}-${raw.slice(4, 6)}-${raw.slice(6, 8)}`;
  }
  const match = raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  if (
    parsed.getUTCFullYear() !== year
    || parsed.getUTCMonth() !== month - 1
    || parsed.getUTCDate() !== day
  ) {
    return null;
  }
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

function cellsOf(month) {
  const [year, mon] = month.split('-').map(Number);
  const firstWeekday = new Date(Date.UTC(year, mon - 1, 1)).getUTCDay();
  const days = new Date(Date.UTC(year, mon, 0)).getUTCDate();
  const cells = [];
  for (let i = 0; i < firstWeekday; i += 1) cells.push(null);
  for (let day = 1; day <= days; day += 1) {
    cells.push({ date: `${month}-${pad2(day)}`, day });
  }
  while (cells.length < 42) cells.push(null);
  return cells;
}

const NAV_BUTTON = {
  width: 34,
  height: 34,
  borderRadius: radius,
  alignItems: 'center',
  justifyContent: 'center',
  backgroundColor: colors.bg,
  borderWidth: 1,
  borderColor: colors.border,
};

export default function CalendarModal({
  visible,
  value,
  markerDates = [],
  subject = 'price',
  onSelect,
  onClose,
}) {
  const [month, setMonth] = useState((value || todayString()).slice(0, 7));
  const [query, setQuery] = useState('');
  const [searchError, setSearchError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (visible) {
      setMonth((value || todayString()).slice(0, 7));
      setQuery('');
      setSearchError('');
      setNotice('');
    }
  }, [visible, value]);

  const markerSet = useMemo(() => new Set(markerDates), [markerDates]);
  const todayStr = todayString();
  const cells = useMemo(() => cellsOf(month), [month]);
  const hasMarkers = markerSet.size > 0;

  const hasData = (date) => !hasMarkers || markerSet.has(date);

  const pickDate = (date) => {
    setSearchError('');
    if (!hasData(date)) {
      setMonth(date.slice(0, 7));
      setNotice(`No ${subject} data for this date. Please choose another date.`);
      return;
    }
    setNotice('');
    onSelect(date);
  };

  const handleSearch = () => {
    const normalized = normalizeDateInput(query);
    if (!normalized) {
      setNotice('');
      setSearchError('Enter a valid date in YYYY-MM-DD format');
      return;
    }
    setSearchError('');
    setMonth(normalized.slice(0, 7));
    if (!hasData(normalized)) {
      setNotice(`No ${subject} data for this date. Please choose another date.`);
      return;
    }
    setNotice('');
    onSelect(normalized);
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={{ flex: 1, justifyContent: 'center', padding: 18 }}>
        <TouchableOpacity
          activeOpacity={1}
          onPress={onClose}
          style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.62)' }]}
        />
        <View style={{
          backgroundColor: colors.card,
          borderRadius: radius,
          padding: 14,
          borderWidth: 1,
          borderColor: colors.border,
        }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 10 }}>
            <TouchableOpacity
              onPress={() => setMonth(shiftMonth(month, -1))}
              style={NAV_BUTTON}
            >
              <Text style={{ color: colors.primary, fontSize: 20, lineHeight: 22 }}>‹</Text>
            </TouchableOpacity>
            <Text style={{ flex: 1, textAlign: 'center', color: colors.text, fontSize: 16, fontWeight: '700' }}>
              {MONTH_NAMES[Number(month.slice(5, 7)) - 1]} {month.slice(0, 4)}
            </Text>
            <TouchableOpacity
              onPress={() => setMonth(shiftMonth(month, 1))}
              style={NAV_BUTTON}
            >
              <Text style={{ color: colors.primary, fontSize: 20, lineHeight: 22 }}>›</Text>
            </TouchableOpacity>
          </View>

          <View style={{ marginBottom: 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <TextInput
                value={query}
                onChangeText={(text) => {
                  setQuery(text);
                  if (searchError) setSearchError('');
                  if (notice) setNotice('');
                }}
                onSubmitEditing={handleSearch}
                placeholder="Search date (YYYY-MM-DD)"
                placeholderTextColor={colors.muted}
                returnKeyType="search"
                autoCorrect={false}
                style={{
                  flex: 1,
                  height: 38,
                  borderRadius: radius,
                  borderWidth: 1,
                  borderColor: colors.border,
                  backgroundColor: colors.bg,
                  paddingHorizontal: 10,
                  color: colors.text,
                  fontSize: 13,
                }}
              />
              <TouchableOpacity
                onPress={handleSearch}
                style={{
                  marginLeft: 8,
                  height: 38,
                  paddingHorizontal: 14,
                  borderRadius: radius,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: colors.primary,
                }}
              >
                <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '600' }}>Search</Text>
              </TouchableOpacity>
            </View>
            {searchError ? (
              <Text style={{ color: colors.bad, fontSize: 10, marginTop: 5 }}>{searchError}</Text>
            ) : null}
            {notice ? (
              <View style={{
                marginTop: 6,
                paddingVertical: 6,
                paddingHorizontal: 8,
                borderRadius: radius - 4,
                backgroundColor: 'rgba(178,106,0,0.12)',
              }}>
                <Text style={{ color: colors.accent, fontSize: 10 }}>{notice}</Text>
              </View>
            ) : null}
          </View>

          <View style={{ flexDirection: 'row', marginBottom: 2 }}>
            {WEEKDAYS.map((weekday, index) => (
              <Text
                key={weekday}
                style={{
                  width: CELL_WIDTH,
                  textAlign: 'center',
                  color: index === 0 || index === 6 ? colors.accent : colors.muted,
                  fontSize: 11,
                }}
              >
                {weekday}
              </Text>
            ))}
          </View>

          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
            {cells.map((cell, index) => {
              if (!cell) {
                return <View key={`blank-${index}`} style={{ width: CELL_WIDTH, height: CELL_HEIGHT }} />;
              }
              const selected = cell.date === value;
              const isToday = cell.date === todayStr;
              return (
                <TouchableOpacity
                  key={cell.date}
                  onPress={() => pickDate(cell.date)}
                  style={{
                    width: CELL_WIDTH,
                    height: CELL_HEIGHT,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <View style={{
                    width: 32,
                    height: 32,
                    borderRadius: 16,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: selected ? colors.primary : 'transparent',
                    borderWidth: isToday && !selected ? 1 : 0,
                    borderColor: colors.accent,
                  }}>
                    <Text style={{
                      color: selected ? '#FFFFFF' : colors.text,
                      fontSize: 13,
                      fontWeight: selected ? '700' : '400',
                    }}>
                      {cell.day}
                    </Text>
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>

          <View style={{ marginTop: 8 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Text style={{ flex: 1, color: colors.muted, fontSize: 10, marginRight: 8 }}>
                {`Tap a date to load ${subject} data; dates without data will show a notice.`}
              </Text>
              <TouchableOpacity
                onPress={onClose}
                style={{ paddingVertical: 8, paddingHorizontal: 14 }}
              >
                <Text style={{ color: colors.muted, fontSize: 12 }}>Cancel</Text>
              </TouchableOpacity>
            </View>
          </View>

        </View>
      </View>
    </Modal>
  );
}
