import React, { useMemo, useState } from 'react';
import { Modal, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import GlassControl from '../components/GlassControl';
import GlassSurface from '../components/GlassSurface';
import { cityName, mapColors as colors, mapRadius as radius, plantName, regionName, unitName } from './mapPresentation';
export const FIRST_DAY = '2020-01-01';
export const LAST_DAY = '2026-12-31';
export const TIMES = Array.from({ length: 96 }, (_, i) => {
  const minute = (i + 1) * 15;
  return [Math.floor(minute / 60), minute % 60].map((v) => String(v).padStart(2, '0')).join(':');
});
const sequence = (start, count) => Array.from({ length: count }, (_, i) => start + i);

export function MapButton({ label, active, onPress, accessibilityLabel = label, emphasis = false }) {
  return (
    <GlassControl accessibilityRole="button" accessibilityLabel={accessibilityLabel}
      accessibilityState={{ selected: !!active }} onPress={onPress}
      style={[styles.button, (active || emphasis) && styles.active]}>
      <GlassSurface radius={radius} tinted={active || emphasis} />
      <Text style={[styles.label, (active || emphasis) && styles.activeLabel]}>{label}</Text>
    </GlassControl>
  );
}

const [firstYear, firstMonth] = FIRST_DAY.split('-').map(Number);
const [lastYear, lastMonth] = LAST_DAY.split('-').map(Number);
const firstCalendarMonth = firstYear * 12 + firstMonth - 1;
const lastCalendarMonth = lastYear * 12 + lastMonth - 1;
const weekDays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August',
  'September', 'October', 'November', 'December'];
const timeBands = ['00–06', '06–12', '12–18', '18–24'];
const dateKey = (year, month, day) => [year, month, day]
  .map((value) => String(value).padStart(2, '0')).join('-');

function MonthCalendar({ date, maxDate, forecast, onForecast, onDate, onCancel }) {
  const [yearOfDate, monthOfDate] = date.split('-').map(Number);
  const [monthIndex, setMonthIndex] = useState(yearOfDate * 12 + monthOfDate - 1);
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');
  const year = Math.floor(monthIndex / 12);
  const month = monthIndex % 12 + 1;
  const firstWeekDay = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  const days = new Date(Date.UTC(year, month, 0)).getUTCDate();

  const search = () => {
    const value = query.trim();
    const parsed = new Date(value + 'T00:00:00Z');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(parsed.getTime())
        || parsed.toISOString().slice(0, 10) !== value) {
      setError('Enter a valid date in YYYY-MM-DD format.');
    } else if (value < FIRST_DAY || value > maxDate) {
      setError('Choose a date from ' + FIRST_DAY + ' to ' + maxDate + '.');
    } else {
      onDate(value);
    }
  };

  const monthArrow = (offset, label) => {
    const target = monthIndex + offset;
    const disabled = target < firstCalendarMonth || target > lastCalendarMonth;
    return (
      <TouchableOpacity accessibilityRole="button" accessibilityLabel={label}
        accessibilityState={{ disabled }} disabled={disabled} onPress={() => setMonthIndex(target)}
        style={[styles.calendarArrow, disabled && styles.disabled]}>
        <Text style={styles.arrowLabel}>{offset < 0 ? '‹' : '›'}</Text>
      </TouchableOpacity>
    );
  };

  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.calendar}>
      <View style={styles.monthHeader}>
        {monthArrow(-1, 'Previous month')}
        <Text style={styles.monthTitle}>{monthNames[month - 1]} {year}</Text>
        {monthArrow(1, 'Next month')}
      </View>
      <View style={styles.wrap}>
        <MapButton label="Up to now" active={!forecast} onPress={() => { onForecast(false); setError(''); }} />
        <MapButton label="Forecast" active={forecast} onPress={() => { onForecast(true); setError(''); }} />
      </View>
      <View style={styles.searchRow}>
        <TextInput style={styles.searchInput} accessibilityLabel="Search date"
          placeholder="Search date (YYYY-MM-DD)" placeholderTextColor={colors.muted}
          value={query} onChangeText={(text) => { setQuery(text); setError(''); }}
          onSubmitEditing={search} returnKeyType="search" autoCapitalize="none" autoCorrect={false}
          maxLength={10} />
        <MapButton label="Search" emphasis onPress={search} />
      </View>
      {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
      <View style={styles.calendarRow}>
        {weekDays.map((day, index) => <Text key={day} style={[styles.weekday,
          (index === 0 || index === 6) && { color: colors.accent }]}>{day}</Text>)}
      </View>
      {sequence(0, 6).map((week) => <View key={week} style={styles.calendarRow}>
        {weekDays.map((_, index) => {
          const day = week * 7 + index - firstWeekDay + 1;
          if (day < 1 || day > days) return <View key={index} style={styles.dayCell} />;
          const value = dateKey(year, month, day);
          const available = value >= FIRST_DAY && value <= maxDate;
          const selected = value === date;
          return (
            <View key={index} style={styles.dayCell}>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={value}
                accessibilityState={{ selected, disabled: !available }} disabled={!available}
                onPress={() => onDate(value)}
                style={[styles.dayButton, !available && styles.disabled]}>
                <View style={[styles.dayMarker, selected && styles.active]}>
                  <Text style={[styles.label, selected && styles.activeLabel]}>{day}</Text>
                </View>
              </TouchableOpacity>
            </View>
          );
        })}
      </View>)}
      <View style={styles.calendarFooter}>
        <Text style={[styles.muted, { flex: 1 }]}>Tap a date to load its map and unit data.</Text>
        <MapButton label="Cancel" onPress={onCancel} />
      </View>
    </ScrollView>
  );
}

export function MapClock({ date, point, maxDate, maxPoint, forecast, onForecast, onDate, onPoint }) {
  const [picker, setPicker] = useState(null);
  const [band, setBand] = useState(0);
  const close = () => setPicker(null);

  return (
    <View style={styles.clock}>
      <View style={{ flexShrink: 1 }}>
        <Text style={styles.heading}>{date}</Text>
        <Text style={styles.muted}>{FIRST_DAY} to {maxDate}</Text>
      </View>
      <View style={styles.wrap}>
        <MapButton label="Open calendar" emphasis onPress={() => setPicker('date')} />
        <MapButton label={TIMES[point]} accessibilityLabel={'Select time ' + TIMES[point]} onPress={() => {
          setBand(Math.floor(point / 24));
          setPicker('time');
        }} />
      </View>
      <Modal visible={!!picker} transparent animationType="fade" onRequestClose={close}>
        <View style={styles.backdrop}>
          <View style={styles.dialog} accessibilityViewIsModal>
            {picker === 'date' && <MonthCalendar date={date} maxDate={maxDate} forecast={forecast} onForecast={onForecast}
              onDate={(value) => { onDate(value); close(); }} onCancel={close} />}
            {picker === 'time' && <ScrollView>
              <View style={styles.monthHeader}>
                <Text style={styles.heading}>Select time</Text>
                <MapButton label="Cancel" onPress={close} />
              </View>
              <View style={styles.timeBandRow}>
                {timeBands.map((label, index) => <MapButton key={label} label={label}
                  active={band === index} onPress={() => setBand(index)} />)}
              </View>
              <View style={styles.timeGrid}>
                {sequence(band * 24, 24).filter(index => index <= maxPoint).map((index) => <View key={index} style={styles.timeCell}>
                  <MapButton label={TIMES[index]} active={index === point}
                    onPress={() => { onPoint(index); close(); }} />
                </View>)}
              </View>
            </ScrollView>}
          </View>
        </View>
      </Modal>
    </View>
  );
}

export function MapTimeline({ point, maxPoint, onPoint, onDragging }) {
  const [width, setWidth] = useState(1);
  const update = (x) => onPoint(Math.round(Math.max(0, Math.min(1, (x - 8) / Math.max(1, width - 16))) * maxPoint));
  return (
    <View style={styles.timeline}>
      <View style={[styles.wrap, { justifyContent: 'space-between' }]}>
        <MapButton label="Previous" onPress={() => onPoint(Math.max(0, point - 1))} />
        <Text style={styles.label}>{TIMES[point]} · {point + 1}/{maxPoint + 1}</Text>
        <MapButton label="Next" onPress={() => onPoint(Math.min(maxPoint, point + 1))} />
      </View>
      {Platform.OS === 'web' ? React.createElement('input', {
        type: 'range', min: 0, max: maxPoint, step: 1, value: point,
        'aria-label': '15-minute timeline', 'aria-valuetext': TIMES[point],
        onChange: (event) => onPoint(Number(event.target.value)),
        style: { width: '100%', minHeight: 26, margin: 0, accentColor: colors.primary },
      }) : (
        <View onLayout={(event) => setWidth(event.nativeEvent.layout.width)} accessibilityRole="adjustable"
          accessibilityLabel="15-minute timeline" accessibilityValue={{ min: 1, max: maxPoint + 1, now: point + 1, text: TIMES[point] }}
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
          onAccessibilityAction={(event) => onPoint(Math.min(maxPoint, Math.max(0, point +
            (event.nativeEvent.actionName === 'increment' ? 1 : -1))))}
          onStartShouldSetResponder={() => true} onResponderTerminationRequest={() => false}
          onResponderGrant={(event) => { onDragging(true); update(event.nativeEvent.locationX); }}
          onResponderMove={(event) => update(event.nativeEvent.locationX)}
          onResponderRelease={() => onDragging(false)} onResponderTerminate={() => onDragging(false)}
          style={{ height: 32, justifyContent: 'center' }}>
          <View pointerEvents="none" style={{ marginHorizontal: 8, height: 4, backgroundColor: colors.border }}>
            <View style={{ height: 4, width: (point / Math.max(1, maxPoint) * 100) + '%', backgroundColor: colors.primary }} />
            <View style={{ position: 'absolute', left: (point / Math.max(1, maxPoint) * 100) + '%', top: -6, marginLeft: -8,
              width: 16, height: 16, borderRadius: 8, backgroundColor: colors.primary }} />
          </View>
        </View>
      )}
      <View style={[styles.wrap, { justifyContent: 'space-between' }]}>
        {[...new Set(['00:15', '06:00', '12:00', '18:00'].filter(time => time <= TIMES[maxPoint]).concat(TIMES[maxPoint]))].map((time) =>
          <Text key={time} style={styles.muted}>{time}</Text>)}
      </View>
    </View>
  );
}

export function unitTotals(units, point) {
  const totals = { on: 0, off: 0, mw: 0, runningMw: 0, mustRun: 0 };
  for (const unit of units) {
    totals.mw += unit.capacity;
    if (unit.status[point] === '开机') {
      totals.on += 1;
      totals.runningMw += unit.capacity;
    } else if (unit.status[point] === '停机') {
      totals.off += 1;
    }
    if (unit.mustRun) totals.mustRun += 1;
  }
  return totals;
}

const regions = ['陕北', '关中', '陕南'];
const formatNumber = (value) => value.toLocaleString('en-US');
const statusLabels = { 开机: 'Running', 停机: 'Offline' };

export function UnitOverview({ units, point, onDetails }) {
  const totals = unitTotals(units, point);
  const rowLabel = (row) => row.on + ' running · ' + row.off + ' offline · ' + formatNumber(row.runningMw) + ' MW online';
  return (
    <View style={styles.panel}>
      <View style={[styles.wrap, { justifyContent: 'space-between' }]}>
        <Text style={styles.heading}>Unit status overview</Text>
        <MapButton label="View unit status" onPress={onDetails} />
      </View>
      <Text style={styles.muted}>{TIMES[point]} · {units.length} units · {formatNumber(totals.mw)} MW installed</Text>
      <Text style={styles.label}>{rowLabel(totals)}</Text>
      {regions.map((region) => (
        <View key={region} style={styles.region}>
          <Text style={styles.label}>{regionName(region)}</Text>
          <Text style={styles.muted}>{rowLabel(unitTotals(units.filter((unit) => unit.region === region), point))}</Text>
        </View>
      ))}
    </View>
  );
}

const columns = [
  ['Power plant', 176], ['Region', 138], ['City', 90], ['Unit', 98], ['Installed (MW)', 116],
];
const timeWidth = 86;

function TableCell({ value, width, header, active, color, onPress }) {
  const style = [styles.cell, { width }, active && styles.activeCell];
  const label = <Text style={[styles.cellText, (header || active) && styles.bold, color && { color }]}>
    {value}
  </Text>;
  return onPress ? (
    <TouchableOpacity style={style} accessibilityRole="button" accessibilityState={{ selected: active }}
      onPress={onPress}>{label}</TouchableOpacity>
  ) : <View style={style}>{label}</View>;
}

export function UnitStatus({ units, point, maxPoint, onPoint }) {
  const [region, setRegion] = useState('');
  const [status, setStatus] = useState('');
  const [city, setCity] = useState('');
  const cities = useMemo(() => [...new Set(units.filter((unit) => !region || region === unit.region)
    .map((unit) => unit.city))].sort((a, b) => cityName(a).localeCompare(cityName(b))), [units, region]);
  const totals = unitTotals(units, point);
  const start = Math.max(0, Math.min(maxPoint - 6, point - 3));
  const points = sequence(start, Math.min(7, maxPoint + 1));
  const visible = units.filter((unit) => (!region || region === unit.region)
    && (!city || unit.city === city) && (!status || unit.status[point] === status));

  return (
    <View style={styles.panel}>
      <Text style={styles.heading}>Unit status details</Text>
      <Text style={styles.label}>{TIMES[point]} · {totals.on} running · {totals.off} offline · {totals.mustRun} must-run</Text>
      <Text style={styles.muted}>{formatNumber(totals.runningMw)} / {formatNumber(totals.mw)} MW online
        {totals.mw > 0 ? ' · ' + (100 * totals.runningMw / totals.mw).toFixed(1) + '%' : ''}</Text>
      <Text style={styles.muted}>Region</Text>
      <View style={styles.wrap}>{['', ...regions].map((value) =>
        <MapButton key={value} label={value ? regionName(value) : 'All'} active={region === value}
          onPress={() => { setRegion(value); setCity(''); }} />)}</View>
      <Text style={styles.muted}>City</Text>
      <View style={styles.wrap}>{['', ...cities].map((value) =>
        <MapButton key={value} label={value ? cityName(value) : 'All'} active={city === value} onPress={() => setCity(value)} />)}</View>
      <Text style={styles.muted}>Status at {TIMES[point]} · {visible.length} units</Text>
      <View style={styles.wrap}>{['', ...Object.keys(statusLabels)].map((value) =>
        <MapButton key={value} label={statusLabels[value] || 'All'} active={status === value} onPress={() => setStatus(value)} />)}</View>
      <Text style={styles.muted}>Scroll horizontally to see the time columns.</Text>
      <ScrollView horizontal style={styles.tableScroll}>
        <View style={styles.table}>
          <View style={[styles.tableRow, styles.tableHeader]}>
            <TableCell value="Unit details" width={columns.reduce((sum, [, width]) => sum + width, 0)} header />
            <TableCell value="Operating status · 15-minute intervals" width={points.length * timeWidth} header />
          </View>
          <View style={[styles.tableRow, styles.tableHeader]}>
            {columns.map(([label, width]) => <TableCell key={label} value={label} width={width} header />)}
            {points.map((i) => <TableCell key={i} value={TIMES[i]} width={timeWidth} header active={i === point} onPress={() => onPoint(i)} />)}
          </View>
          {visible.map((unit, i) => <View key={unit.plant + unit.unitName + i}
            style={[styles.tableRow, i % 2 === 1 && styles.tableStripe]}>
            {[plantName(unit.plant), regionName(unit.region), cityName(unit.city),
              unitName(unit.unitName) + (unit.mustRun ? '\nMust-run' : ''), formatNumber(unit.capacity)]
              .map((value, index) => <TableCell key={columns[index][0]} value={value} width={columns[index][1]} />)}
            {points.map((index) => {
              const label = statusLabels[unit.status[index]];
              const color = label && (unit.status[index] === '开机' ? colors.good : colors.bad);
              return <TableCell key={index} value={label || 'Unknown'} width={timeWidth} color={color} active={index === point} />;
            })}
          </View>)}
          <View style={[styles.tableRow, styles.tableHeader]}>
            <TableCell value="Online capacity (MW)" width={columns[0][1]} header />
            <TableCell value="Filtered units" width={columns.slice(1, 4).reduce((sum, [, width]) => sum + width, 0)} header />
            <TableCell value={formatNumber(visible.reduce((sum, unit) => sum + unit.capacity, 0))} width={columns[4][1]} header />
            {points.map((i) => <TableCell key={i} value={formatNumber(unitTotals(visible, i).runningMw)}
              width={timeWidth} header active={i === point} />)}
          </View>
        </View>
      </ScrollView>
      {!visible.length && <Text style={styles.muted}>No units match these filters.</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  clock: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center',
    gap: 10, padding: 12, borderWidth: 1, borderColor: colors.border, borderRadius: radius, backgroundColor: colors.card },
  calendar: { flexGrow: 1 },
  monthHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  monthTitle: { color: colors.text, fontSize: 16, fontWeight: '700' },
  calendarArrow: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center',
    borderRadius: 14, backgroundColor: colors.bg, borderColor: colors.border, borderWidth: 1 },
  arrowLabel: { fontSize: 24, lineHeight: 28, color: colors.primary },
  disabled: { opacity: 0.35 },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  searchInput: { flex: 1, minWidth: 0, borderRadius: 14, borderWidth: 1, borderColor: colors.border,
    paddingHorizontal: 10, minHeight: 38, color: colors.text, backgroundColor: colors.bg, fontSize: 13 },
  error: { color: colors.bad, fontSize: 12, marginTop: 6 },
  calendarRow: { flexDirection: 'row' },
  weekday: { flex: 1, textAlign: 'center', paddingVertical: 9, color: colors.muted, fontSize: 11 },
  dayCell: { flex: 1 },
  dayButton: { height: 42, justifyContent: 'center', alignItems: 'center' },
  dayMarker: { width: 32, height: 32, borderRadius: 16, justifyContent: 'center', alignItems: 'center' },
  calendarFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginTop: 10 },
  timeBandRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 5, paddingBottom: 7,
    borderBottomWidth: 1, borderBottomColor: colors.border },
  timeGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  timeCell: { width: '25%', padding: 3, alignItems: 'stretch' },

  wrap: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  button: { paddingHorizontal: 10, minHeight: 36, justifyContent: 'center', borderWidth: 1,
    borderColor: colors.border, borderRadius: 18, backgroundColor: colors.bg },
  active: { borderColor: colors.primary, backgroundColor: colors.primary },
  activeLabel: { color: '#FFFFFF', fontWeight: '700' },
  label: { color: colors.text, fontSize: 13 },
  muted: { color: colors.muted, fontSize: 12 },
  heading: { color: colors.text, fontSize: 16, fontWeight: '700' },
  backdrop: { flex: 1, padding: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: '#121826A3' },
  dialog: { width: '100%', maxWidth: 420, maxHeight: '100%', padding: 16, borderRadius: radius, backgroundColor: colors.card },
  panel: { padding: 13, borderRadius: radius, backgroundColor: colors.card, gap: 10 },
  region: { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 8, gap: 3 },
  timeline: { padding: 10, backgroundColor: colors.card, borderTopWidth: 1, borderTopColor: colors.border },
  tableScroll: { backgroundColor: colors.bg },
  table: { borderTopWidth: 1, borderLeftWidth: 1, borderColor: colors.border },
  tableRow: { flexDirection: 'row', borderBottomWidth: 1, borderColor: colors.border, backgroundColor: colors.bg },
  tableStripe: { backgroundColor: '#F8F9FC' },
  tableHeader: { backgroundColor: '#EDF0F5' },
  cell: { minHeight: 42, paddingHorizontal: 9, paddingVertical: 6, justifyContent: 'center',
    borderRightWidth: 1, borderColor: colors.border },Cell: { borderRightWidth: 1 },
  cellText: { fontSize: 12, color: colors.text },
  bold: { fontWeight: '700' },
  activeCell: { backgroundColor: colors.selected },
});
