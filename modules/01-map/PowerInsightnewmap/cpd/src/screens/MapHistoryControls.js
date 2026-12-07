import React, { useMemo, useState } from 'react';
import { Modal, Platform, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { appConfig } from '../theme';

const { colors, radius } = appConfig;
export const FIRST_DAY = '2020-01-01';
export const LAST_DAY = '2026-11-30';
export const TIMES = Array.from({ length: 96 }, (_, i) => {
  const minute = (i + 1) * 15;
  return [Math.floor(minute / 60), minute % 60].map((v) => String(v).padStart(2, '0')).join(':');
});
const sequence = (start, count) => Array.from({ length: count }, (_, i) => start + i);

export function MapButton({ label, active, onPress, accessibilityLabel = label }) {
  return (
    <TouchableOpacity accessibilityRole="button" accessibilityLabel={accessibilityLabel}
      accessibilityState={{ selected: !!active }} onPress={onPress}
      style={[styles.button, active && styles.active]}>
      <Text style={styles.label}>{label}</Text>
    </TouchableOpacity>
  );
}

const [firstYear, firstMonth] = FIRST_DAY.split('-').map(Number);
const [lastYear, lastMonth] = LAST_DAY.split('-').map(Number);
const firstCalendarMonth = firstYear * 12 + firstMonth - 1;
const lastCalendarMonth = lastYear * 12 + lastMonth - 1;
const weekDays = ['日', '一', '二', '三', '四', '五', '六'];
const timeBands = ['00–06 时', '06–12 时', '12–18 时', '18–24 时'];
const dateKey = (year, month, day) => [year, month, day]
  .map((value) => String(value).padStart(2, '0')).join('-');

function MonthCalendar({ date, monthIndex, onMonth, onDate }) {
  const [jump, setJump] = useState(false);
  const year = Math.floor(monthIndex / 12);
  const month = monthIndex % 12 + 1;
  const firstWeekDay = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  const days = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const monthChoices = sequence(1, year === lastYear ? lastMonth : 12);
  const weeks = sequence(0, Math.ceil((firstWeekDay + days) / 7));

  const monthArrow = (offset, label) => {
    const target = monthIndex + offset;
    const disabled = target < firstCalendarMonth || target > lastCalendarMonth;
    return (
      <TouchableOpacity accessibilityRole="button" accessibilityLabel={label}
        accessibilityState={{ disabled }} disabled={disabled} onPress={() => onMonth(target)}
        style={[styles.calendarArrow, disabled && styles.disabled]}>
        <Text style={styles.arrowLabel}>{offset < 0 ? '‹' : '›'}</Text>
      </TouchableOpacity>
    );
  };

  return (
    <View>
      <View style={styles.monthHeader}>
        {monthArrow(-1, '上个月')}
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="快速跳转年月"
          accessibilityState={{ expanded: jump }} onPress={() => setJump((value) => !value)}
          style={styles.monthJump}>
          <Text style={styles.monthTitle}>{year} 年 {month} 月</Text>
          <Text style={styles.muted}>{jump ? '返回月历' : '切换年月'}</Text>
        </TouchableOpacity>
        {monthArrow(1, '下个月')}
      </View>

      {jump ? <View style={{ gap: 12 }}>
        <View style={styles.wrap}>
          {sequence(firstYear, lastYear - firstYear + 1).map((value) => (
            <MapButton key={value} label={value + '年'} active={year === value}
              onPress={() => onMonth(Math.min(lastCalendarMonth, value * 12 + month - 1))} />
          ))}
        </View>
        <View style={styles.wrap}>
          {monthChoices.map((value) => <MapButton key={value} label={value + '月'} active={month === value}
            onPress={() => { onMonth(year * 12 + value - 1); setJump(false); }} />)}
        </View>
      </View> : <>
        <View style={styles.calendarRow}>
          {weekDays.map((day, index) => <Text key={day} style={[styles.weekday,
            (index === 0 || index === 6) && { color: colors.accent }]}>{day}</Text>)}
        </View>
        {weeks.map((week) => <View key={week} style={styles.calendarRow}>
          {weekDays.map((_, index) => {
            const day = week * 7 + index - firstWeekDay + 1;
            if (day < 1 || day > days) return <View key={index} style={styles.dayCell} />;
            const value = dateKey(year, month, day);
            const available = value >= FIRST_DAY && value <= LAST_DAY;
            const selected = value === date;
            return (
              <View key={index} style={styles.dayCell}>
                <TouchableOpacity accessibilityRole="button" accessibilityLabel={value}
                  accessibilityState={{ selected, disabled: !available }} disabled={!available}
                  onPress={() => onDate(value)}
                  style={[styles.dayButton, selected && styles.daySelected, !available && styles.disabled]}>
                  <Text style={[styles.dayLabel, selected && styles.dayLabelSelected]}>{day}</Text>
                  {available && <View style={[styles.dayDot, selected && { backgroundColor: colors.text }]} />}
                </TouchableOpacity>
              </View>
            );
          })}
        </View>)}
        <View style={styles.calendarLegend}>
          <View style={styles.dayDot} />
          <Text style={styles.muted}>有历史数据</Text>
        </View>
      </>}
    </View>
  );
}

export function MapClock({ date, point, onDate, onPoint }) {
  const [picker, setPicker] = useState(null);
  const [monthIndex, setMonthIndex] = useState(lastCalendarMonth);
  const [band, setBand] = useState(0);
  const close = () => setPicker(null);

  return (
    <View style={styles.wrap}>
      <MapButton label={date} accessibilityLabel={'选择日期 ' + date} onPress={() => {
        const [year, month] = date.split('-').map(Number);
        setMonthIndex(year * 12 + month - 1);
        setPicker('date');
      }} />
      <MapButton label={TIMES[point]} accessibilityLabel={'选择时段 ' + TIMES[point]} onPress={() => {
        setBand(Math.floor(point / 24));
        setPicker('time');
      }} />
      <Modal visible={!!picker} transparent animationType="fade" onRequestClose={close}>
        <View style={styles.backdrop}>
          <View style={styles.dialog}>
            <View style={styles.pickerHeader}>
              <Text style={styles.heading}>{picker === 'date' ? '选择日期' : '选择时段'}</Text>
              <MapButton label="关闭" onPress={close} />
            </View>
            <ScrollView contentContainerStyle={{ gap: 12 }} style={{ maxHeight: 435 }}>
              {picker === 'date' && <MonthCalendar date={date} monthIndex={monthIndex}
                onMonth={setMonthIndex} onDate={(value) => { onDate(value); close(); }} />}
              {picker === 'time' && <>
                <View style={styles.timeBandRow}>
                  {timeBands.map((label, index) => <MapButton key={label} label={label}
                    active={band === index} onPress={() => setBand(index)} />)}
                </View>
                <View style={styles.timeGrid}>
                  {sequence(band * 24, 24).map((index) => <View key={index} style={styles.timeCell}>
                    <MapButton label={TIMES[index]} active={index === point}
                      onPress={() => { onPoint(index); close(); }} />
                  </View>)}
                </View>
              </>}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

export function MapTimeline({ point, onPoint, onDragging }) {
  const [width, setWidth] = useState(1);
  const update = (x) => onPoint(Math.round(Math.max(0, Math.min(1, (x - 8) / Math.max(1, width - 16))) * 95));
  return (
    <View style={styles.timeline}>
      <View style={[styles.wrap, { justifyContent: 'space-between' }]}>
        <MapButton label="上一刻" onPress={() => onPoint(Math.max(0, point - 1))} />
        <Text style={styles.label}>{TIMES[point]} · {point + 1}/96</Text>
        <MapButton label="下一刻" onPress={() => onPoint(Math.min(95, point + 1))} />
      </View>
      {Platform.OS === 'web' ? React.createElement('input', {
        type: 'range', min: 0, max: 95, step: 1, value: point,
        'aria-label': '15 分钟时间轴', 'aria-valuetext': TIMES[point],
        onChange: (event) => onPoint(Number(event.target.value)),
        style: { width: '100%', minHeight: 26, margin: 0, accentColor: colors.primary },
      }) : (
        <View onLayout={(event) => setWidth(event.nativeEvent.layout.width)} accessibilityRole="adjustable"
          accessibilityLabel="15 分钟时间轴" accessibilityValue={{ min: 1, max: 96, now: point + 1, text: TIMES[point] }}
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
          onAccessibilityAction={(event) => onPoint(Math.min(95, Math.max(0, point +
            (event.nativeEvent.actionName === 'increment' ? 1 : -1))))}
          onStartShouldSetResponder={() => true} onResponderTerminationRequest={() => false}
          onResponderGrant={(event) => { onDragging(true); update(event.nativeEvent.locationX); }}
          onResponderMove={(event) => update(event.nativeEvent.locationX)}
          onResponderRelease={() => onDragging(false)} onResponderTerminate={() => onDragging(false)}
          style={{ height: 32, justifyContent: 'center' }}>
          <View pointerEvents="none" style={{ marginHorizontal: 8, height: 4, backgroundColor: colors.border }}>
            <View style={{ height: 4, width: (point / 95 * 100) + '%', backgroundColor: colors.primary }} />
            <View style={{ position: 'absolute', left: (point / 95 * 100) + '%', top: -6, marginLeft: -8,
              width: 16, height: 16, borderRadius: 8, backgroundColor: colors.primary }} />
          </View>
        </View>
      )}
      <View style={[styles.wrap, { justifyContent: 'space-between' }]}>
        {['00:15', '06:00', '12:00', '18:00', '24:00'].map((time) =>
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

export function UnitOverview({ units, point, onDetails }) {
  const totals = unitTotals(units, point);
  const rowLabel = (row) => row.on + ' 台开机 · ' + row.off + ' 台停机 · ' + row.runningMw.toLocaleString() + ' MW 在运';
  return (
    <View style={styles.panel}>
      <View style={[styles.wrap, { justifyContent: 'space-between' }]}>
        <Text style={styles.heading}>机组状态概览</Text>
        <MapButton label="查看机组状态" onPress={onDetails} />
      </View>
      <Text style={styles.muted}>{TIMES[point]} · {units.length} 台 · 装机 {totals.mw.toLocaleString()} MW</Text>
      <Text style={styles.label}>{rowLabel(totals)}</Text>
      {['陕北', '关中', '陕南'].map((region) => (
        <View key={region} style={styles.region}>
          <Text style={styles.label}>{region}</Text>
          <Text style={styles.muted}>{rowLabel(unitTotals(units.filter((unit) => unit.region === region), point))}</Text>
        </View>
      ))}
    </View>
  );
}

export function UnitStatus({ units, point, onPoint }) {
  const [region, setRegion] = useState('全部');
  const [status, setStatus] = useState('全部');
  const [city, setCity] = useState('全部');
  const cities = useMemo(() => [...new Set(units.filter((unit) => region === '全部' || region === unit.region)
    .map((unit) => unit.city))].sort(), [units, region]);
  const totals = unitTotals(units, point);
  const start = Math.min(89, Math.max(0, point - 3));
  const points = sequence(start, 7);
  const visible = units.filter((unit) => (region === '全部' || unit.region === region)
    && (city === '全部' || unit.city === city) && (status === '全部' || unit.status[point] === status));

  const cell = (label, width, key, index) => (
    <Text key={key} style={[styles.cell, { width }, index === point && styles.activeCell,
      label === '开机' && { color: colors.good }]}>{label}</Text>
  );

  return (
    <View style={styles.panel}>
      <Text style={styles.heading}>机组状态明细</Text>
      <Text style={styles.label}>{TIMES[point]} · 开机 {totals.on} 台 · 停机 {totals.off} 台 · 必开 {totals.mustRun} 台</Text>
      <Text style={styles.muted}>开机容量 {totals.runningMw.toLocaleString()} / {totals.mw.toLocaleString()} MW
        {totals.mw > 0 ? ' · ' + (100 * totals.runningMw / totals.mw).toFixed(1) + '%' : ''}</Text>
      <Text style={styles.muted}>地区</Text>
      <View style={styles.wrap}>{['全部', '陕北', '关中', '陕南'].map((value) =>
        <MapButton key={value} label={value} active={region === value} onPress={() => { setRegion(value); setCity('全部'); }} />)}</View>
      <Text style={styles.muted}>地市</Text>
      <View style={styles.wrap}>{['全部', ...cities].map((value) =>
        <MapButton key={value} label={value} active={city === value} onPress={() => setCity(value)} />)}</View>
      <Text style={styles.muted}>所选时段 · {visible.length} 台</Text>
      <View style={styles.wrap}>{['全部', '开机', '停机'].map((value) =>
        <MapButton key={value} label={value} active={status === value} onPress={() => setStatus(value)} />)}</View>
      <ScrollView horizontal>
        <View>
          <View style={styles.tableRow}>
            {cell('电厂 / 机组', 190)}{cell('地区 / 地市', 110)}{cell('装机 MW', 86)}
            {points.map((i) => <TouchableOpacity key={i} accessibilityRole="button" onPress={() => onPoint(i)}>
              {cell(TIMES[i], 70, i, i)}
            </TouchableOpacity>)}
          </View>
          {visible.map((unit, i) => <View key={unit.plant + unit.unitName + i} style={styles.tableRow}>
            {cell(unit.plant + ' · ' + unit.unitName + (unit.mustRun ? ' · 必开' : ''), 190)}
            {cell(unit.region + ' / ' + unit.city, 110)}{cell(unit.capacity, 86)}
            {points.map((index) => cell(unit.status[index] || '—', 70, index, index))}
          </View>)}
          <View style={styles.tableRow}>
            {cell('开机容量（筛选结果）', 190)}{cell('MW', 110)}
            {cell(visible.reduce((sum, unit) => sum + unit.capacity, 0), 86)}
            {points.map((i) => cell(unitTotals(visible, i).runningMw, 70, i, i))}
          </View>
        </View>
      </ScrollView>
      {!visible.length && <Text style={styles.muted}>没有符合筛选条件的机组。</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  pickerHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  monthHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  monthJump: { flex: 1, alignItems: 'center', padding: 4, gap: 2 },
  monthTitle: { color: colors.text, fontSize: 20, fontWeight: '700' },
  calendarArrow: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center',
    borderRadius: 12, backgroundColor: colors.bg, borderColor: colors.border, borderWidth: 1 },
  arrowLabel: { fontSize: 26, lineHeight: 30, color: colors.primary },
  disabled: { opacity: 0.35 },
  calendarRow: { flexDirection: 'row' },
  weekday: { flex: 1, textAlign: 'center', paddingVertical: 6, color: colors.muted, fontSize: 13, fontWeight: '600' },
  dayCell: { flex: 1, paddingHorizontal: 1, paddingVertical: 1 },
  dayButton: { height: 44, justifyContent: 'center', alignItems: 'center', gap: 3,
    borderRadius: 9, borderWidth: 1, borderColor: 'transparent' },
  daySelected: { backgroundColor: colors.border, borderColor: colors.primary },
  dayLabel: { color: colors.text, fontSize: 15, fontWeight: '600' },
  dayLabelSelected: { color: colors.primary },
  dayDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: colors.good },
  calendarLegend: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 10 },
  timeBandRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 5, paddingBottom: 7,
    borderBottomWidth: 1, borderBottomColor: colors.border },
  timeGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  timeCell: { width: '25%', padding: 3 },

  wrap: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  button: { paddingHorizontal: 10, minHeight: 36, justifyContent: 'center', borderWidth: 1,
    borderColor: colors.border, borderRadius: 8, backgroundColor: colors.bg },
  active: { borderColor: colors.primary, backgroundColor: colors.border },
  label: { color: colors.text, fontSize: 13 },
  muted: { color: colors.muted, fontSize: 12 },
  heading: { color: colors.text, fontSize: 16, fontWeight: '700' },
  backdrop: { flex: 1, padding: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: '#0009' },
  dialog: { width: '100%', maxWidth: 510, padding: 16, borderRadius: radius, backgroundColor: colors.card },
  panel: { padding: 13, borderRadius: radius, backgroundColor: colors.card, gap: 10 },
  region: { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 8, gap: 3 },
  timeline: { padding: 10, backgroundColor: colors.card, borderTopWidth: 1, borderTopColor: colors.border },
  tableRow: { flexDirection: 'row', borderBottomWidth: 1, borderColor: colors.border },
  cell: { padding: 8, minHeight: 36, color: colors.text, fontSize: 12 },
  activeCell: { backgroundColor: colors.border, fontWeight: '700' },
});
