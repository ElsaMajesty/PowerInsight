import '@expo/metro-runtime';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator, Modal, SafeAreaView, ScrollView, StatusBar,
  StyleSheet, Text, TouchableOpacity, Pressable, View, TextInput,
} from 'react-native';
import multiData from './src/data/forecast_multi_all.json';
import scopeData from './src/data/forecast_scopes.json';
import coalData from './src/data/coal_daily_all.json';
import PriceLineChart from './src/components/PriceLineChart';
import spotIndex from './src/data/spotIndex';
import spreadIndex from './src/data/spreadIndex';
import loadSummary from './src/data/loadSummary.json';
import loadProfiles96 from './src/data/loadProfiles96.json';
import Svg, { Path, Line, Circle, Text as SvgText } from 'react-native-svg';

const C = {
  ink: '#17243A', muted: '#7B8799', blue: '#3478F6', blueSoft: '#EAF2FF',
  page: '#F3F6FB', border: '#E8EDF5', card: '#FFFFFF', green: '#159B73', orange: '#E88A35',
};
const pad2 = (n) => String(n).padStart(2, '0');
const dateKey = (y, m, d) => `${y}-${pad2(m + 1)}-${pad2(d)}`;
const monthKey = (y, m) => `${y}-${pad2(m + 1)}`;
const money = (v, isCoal = false) => (Number(v) / (isCoal ? 1 : 1000)).toFixed(2);
const coalGradeOptions = ['5500K', '5000K', '4500K'];
const coalIndexOptions = coalData.indices;
const coalDefaultDate = coalData.days.some((d) => d.date === '2026-11-25') ? '2026-11-25' : coalData.days[0].date;
const coalDefaultMonth = coalDefaultDate.slice(0, 7);
const coalDateList = coalData.days.map((d) => d.date);
const coalDateSet = new Set(coalDateList);
const multiDays = multiData.days;
const dayMap = Object.fromEntries(multiDays.map((d) => [d.date, d]));
const dateList = multiDays.map((d) => d.date);
const dateSet = new Set(dateList);
const monthKeys = Object.keys(scopeData.months).sort();
const multiTimeAxis = multiData.timeAxis;
const defaultDate = dayMap['2026-11-25'] ? '2026-11-25' : dateList[0];
const defaultMonth = scopeData.months['2026-11'] ? '2026-11' : monthKeys[monthKeys.length - 1];
const tenMonthKeys = [...new Set(dateList.map((d) => d.slice(0, 7)))].filter((key) => {
  const [year, month] = key.split('-').map(Number);
  const lastDay = new Date(year, month, 0).getDate();
  return Array.from({ length: lastDay }, (_, i) => `${key}-${pad2(i + 1)}`).every((date) => dateSet.has(date));
}).sort();
const defaultTen = tenMonthKeys.includes('2026-11') ? '2026-11' : tenMonthKeys[tenMonthKeys.length - 1];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const EN_LABELS = {
  '仿真构造（用于系统联调，非真实交易数据）': 'Simulated for system integration; not real market transaction data',
  '仿真构造（用于系统联调，非真实业务计量数据）': 'Simulated for system integration; not real business metering data',
  '陕西省': 'Shaanxi', '全省': 'Province-wide',
  '榆林6000坑口': 'Yulin 6000 kcal Mine-mouth',
  '鄂尔多斯5500坑口': 'Ordos 5500 kcal Mine-mouth',
  '大同5500坑口': 'Datong 5500 kcal Mine-mouth',
  '秦皇岛5500平仓价': 'Qinhuangdao 5500 kcal FOB',
  '商业': 'Commercial', '工业': 'Industrial', '酒店': 'Hotels',
  '光伏': 'Solar PV', '冶炼': 'Smelting', '水务': 'Water Utilities',
  '西安市': 'Xi’an', '宝鸡市': 'Baoji', '榆林市': 'Yulin', '商洛市': 'Shangluo',
  '咸阳市': 'Xianyang', '渭南市': 'Weinan', '铜川市': 'Tongchuan',
  '安康市': 'Ankang', '延安市': 'Yan’an', '汉中市': 'Hanzhong',
  '宝鸡德昌有色冶炼有限公司': 'Baoji Dechang Nonferrous Smelting Co., Ltd.',
  '商洛永盛钢铁有限公司': 'Shangluo Yongsheng Steel Co., Ltd.',
  '安康嘉华镁业集团有限公司': 'Ankang Jiahua Magnesium Industry Group Co., Ltd.',
  '安康天成镁业集团有限公司': 'Ankang Tiancheng Magnesium Industry Group Co., Ltd.',
  '铜川兴业镁业集团有限公司': 'Tongchuan Xingye Magnesium Industry Group Co., Ltd.',
  '榆林裕丰铝业有限公司': 'Yulin Yufeng Aluminum Co., Ltd.',
  '延安嘉华铝业有限公司': 'Yan’an Jiahua Aluminum Co., Ltd.',
  '全部类型': 'All Types', '新能源': 'Renewables', '火电': 'Thermal Power',
};
function englishLabel(value) { return EN_LABELS[value] || value; }


function getStats(values) {
  let min = Infinity, max = -Infinity, minIndex = 0, maxIndex = 0, sum = 0;
  values.forEach((raw, i) => {
    const v = Number(raw);
    sum += v;
    if (v < min) { min = v; minIndex = i; }
    if (v > max) { max = v; maxIndex = i; }
  });
  return { min, max, minIndex, maxIndex, average: sum / Math.max(1, values.length), spread: max - min };
}
function daysAround(date, dates = dateList) {
  const index = dates.indexOf(date);
  return dates.slice(Math.max(0, index - 1), Math.min(dates.length, index + 3));
}
function periodLabel(date) { return `${date.slice(5, 7)}-${date.slice(8, 10)}`; }
function dateRangeLabel(a, b) { return `${a} – ${b}`; }
function getTenBounds(year, month, segment) {
  const lastDay = new Date(year, month, 0).getDate();
  if (segment === 'early') return { start: 1, end: 10 };
  if (segment === 'middle') return { start: 11, end: 20 };
  return { start: 21, end: lastDay };
}
function tenRangeDisplay(start, end) {
  const fmt = (date) => `${MONTHS[Number(date.slice(5, 7)) - 1]} ${Number(date.slice(8, 10))}`;
  return `${fmt(start)} - ${fmt(end)}`;
}
function quarterHourLabel(index) {
  const totalMinutes = index * 15;
  return `${pad2(Math.floor(totalMinutes / 60))}:${pad2(totalMinutes % 60)}`;
}




// React Native Web does not consistently populate locationX for mouse events.
// Read the first finite coordinate available and reject invalid values before indexing data.
function getChartPointerX(event, containerPageX = null) {
  const native = event?.nativeEvent || {};
  const pageX = native.pageX ?? native.touches?.[0]?.pageX ?? native.changedTouches?.[0]?.pageX;
  const candidates = [
    Number.isFinite(containerPageX) && pageX != null ? Number(pageX) - containerPageX : null,
    native.locationX,
    native.offsetX,
    native.touches?.[0]?.locationX,
    native.changedTouches?.[0]?.locationX,
  ];
  for (const value of candidates) {
    const number = Number(value);
    if (value !== undefined && value !== null && Number.isFinite(number)) return number;
  }
  return null;
}

function LoadCompareChart({ records }) {
  const chartRef = useRef(null);
  const [containerPageX, setContainerPageX] = useState(null);
  const [containerWidth, setContainerWidth] = useState(0);
  const [activeIndex, setActiveIndex] = useState(null);
  const [touchActive, setTouchActive] = useState(false);
  const touchTimer = useRef(null);
  const touchX = useRef(0);
  useEffect(() => () => { if (touchTimer.current) clearTimeout(touchTimer.current); }, []);
  const width = Math.max(280, containerWidth || 320), height = 166, left = 42, right = 28, top = 12, bottom = 32;
  const values = records.flatMap((r) => [Number(r.predTotalMWh || 0), Number(r.actTotalMWh || 0)]);
  const min = Math.min(...values, 0), max = Math.max(...values, 1);
  const range = Math.max(1, max - min);
  const plotWidth = Math.max(1, width-left-right);
  const x = (i) => left + (records.length <= 1 ? 0 : i * plotWidth / (records.length-1));
  const y = (v) => top + (max-v) * (height-top-bottom) / range;
  const path = (key) => records.map((r,i) => `${i===0?'M':'L'} ${x(i)} ${y(Number(r[key]||0))}`).join(' ');
  const labelIndices = records.length <= 7 ? records.map((_,i)=>i) : [0, Math.round((records.length-1)/3), Math.round(2*(records.length-1)/3), records.length-1];
  const choose = (localX) => {
    if (!records.length || !containerWidth || !Number.isFinite(localX)) return;
    const px = Math.max(left, Math.min(width-right, localX));
    const nextIndex = records.length <= 1 ? 0 : Math.round((px-left)/plotWidth*(records.length-1));
    if (Number.isFinite(nextIndex)) setActiveIndex(Math.max(0, Math.min(records.length-1, nextIndex)));
  };
  const clear = () => setActiveIndex(null);
  const beginTouch = (e) => {
    touchX.current = getChartPointerX(e, containerPageX) ?? touchX.current;
    if (touchTimer.current) clearTimeout(touchTimer.current);
    touchTimer.current = setTimeout(() => {
      setTouchActive(true);
      choose(touchX.current);
    }, 450);
  };
  const moveTouch = (e) => {
    touchX.current = getChartPointerX(e, containerPageX) ?? touchX.current;
    if (touchActive) choose(touchX.current);
  };
  const endTouch = () => {
    if (touchTimer.current) clearTimeout(touchTimer.current);
    touchTimer.current = null;
    setTouchActive(false);
    clear();
  };
  const active = Number.isInteger(activeIndex) && activeIndex >= 0 && activeIndex < records.length ? records[activeIndex] : null;
  const tipWidth = Math.min(168, Math.max(120, width-8));
  const tipLeft = activeIndex == null ? 0 : Math.max(4, Math.min(width-tipWidth-4, x(activeIndex)-tipWidth/2));
  return <View ref={chartRef} style={{ width: '100%', alignSelf: 'stretch', position: 'relative' }} onLayout={(e) => {
    chartRef.current?.measureInWindow?.((pageX) => { if (Number.isFinite(pageX)) setContainerPageX(pageX); });
    const next = Math.round(e.nativeEvent.layout.width);
    if (next > 0 && next !== containerWidth) setContainerWidth(next);
  }}
    onTouchStart={beginTouch} onTouchMove={moveTouch} onTouchEnd={endTouch} onTouchCancel={endTouch}
    onMouseMove={(e) => { const pointerX = getChartPointerX(e, containerPageX); if (pointerX !== null) choose(pointerX); }} onMouseLeave={clear}>
    <Svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none">
      {[0,0.5,1].map((t,i) => <Line key={i} x1={left} x2={width-right} y1={top+t*(height-top-bottom)} y2={top+t*(height-top-bottom)} stroke="#E8EDF5" strokeWidth="1" />)}
      <Path d={path('predTotalMWh')} fill="none" stroke="#3478F6" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
      <Path d={path('actTotalMWh')} fill="none" stroke="#E88A35" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
      {labelIndices.map((i) => <SvgText key={records[i].date} x={x(i)} y={height-8} fontSize="9" fill="#7B8799" textAnchor={i===0?'start':i===records.length-1?'end':'middle'}>{records[i].date.slice(5)}</SvgText>)}
      <Path d={active != null ? `M ${x(activeIndex)} ${top} L ${x(activeIndex)} ${height-bottom}` : ''} fill="none" stroke="#8291A8" strokeWidth="1" strokeDasharray="4 3" />
      <Path d={active != null ? `M ${x(activeIndex)-5} ${y(Number(active.predTotalMWh||0))} a 5 5 0 1 0 10 0 a 5 5 0 1 0 -10 0` : ''} fill="#3478F6" stroke="#FFFFFF" strokeWidth="2" />
      <Path d={active != null ? `M ${x(activeIndex)-5} ${y(Number(active.actTotalMWh||0))} a 5 5 0 1 0 10 0 a 5 5 0 1 0 -10 0` : ''} fill="#E88A35" stroke="#FFFFFF" strokeWidth="2" />
    </Svg>
    {active ? <View pointerEvents="none" style={{ position:'absolute', top:4, left:tipLeft, width:tipWidth, backgroundColor:'#17243A', borderRadius:8, paddingHorizontal:9, paddingVertical:8, zIndex:5, elevation:5 }}>
      <Text style={{color:'#FFFFFF',fontSize:11,fontWeight:'700',marginBottom:5}}>{active.date}</Text>
      <View style={{flexDirection:'row',alignItems:'center',marginBottom:3}}><View style={{width:7,height:7,borderRadius:4,backgroundColor:'#3478F6',marginRight:6}}/><Text style={{color:'#FFFFFF',fontSize:10,flexShrink:1}}>Forecast Load：{Number(active.predTotalMWh||0).toLocaleString('en-US',{maximumFractionDigits:2})} MWh</Text></View>
      <View style={{flexDirection:'row',alignItems:'center'}}><View style={{width:7,height:7,borderRadius:4,backgroundColor:'#E88A35',marginRight:6}}/><Text style={{color:'#FFFFFF',fontSize:10,flexShrink:1}}>Actual Load：{Number(active.actTotalMWh||0).toLocaleString('en-US',{maximumFractionDigits:2})} MWh</Text></View>
    </View> : null}
  </View>;
}

function LoadProfileChart({ record, timeAxis }) {
  const chartRef = useRef(null);
  const [containerPageX, setContainerPageX] = useState(null);
  const [containerWidth, setContainerWidth] = useState(0);
  const [activeIndex, setActiveIndex] = useState(null);
  const [touchActive, setTouchActive] = useState(false);
  const touchTimer = useRef(null);
  const touchX = useRef(0);
  useEffect(() => () => { if (touchTimer.current) clearTimeout(touchTimer.current); }, []);
  if (!record) return null;
  const width = Math.max(280, containerWidth || 320), height = 178, left = 42, right = 28, top = 12, bottom = 32;
  const pred = record.predLoad || [], act = record.actLoad || [];
  const all = [...pred, ...act].map(Number).filter(Number.isFinite);
  const min = Math.min(...all), max = Math.max(...all);
  const range = Math.max(0.01, max - min), plotWidth = Math.max(1,width-left-right);
  const x = (i) => left + i * plotWidth / 95;
  const y = (v) => top + (max-v) * (height-top-bottom) / range;
  const path = (values) => values.map((v,i) => `${i===0?'M':'L'} ${x(i).toFixed(2)} ${y(Number(v)).toFixed(2)}`).join(' ');
  const ticks = [0,16,32,48,64,80,95];
  const choose = (localX) => {
    if (!containerWidth || !Number.isFinite(localX) || !pred.length || !act.length) return;
    const px = Math.max(left, Math.min(width-right, localX));
    const maxIndex = Math.min(pred.length, act.length, 96) - 1;
    const nextIndex = Math.round((px-left)/plotWidth*maxIndex);
    if (maxIndex >= 0 && Number.isFinite(nextIndex)) setActiveIndex(Math.max(0, Math.min(maxIndex, nextIndex)));
  };
  const clear = () => setActiveIndex(null);
  const beginTouch = (e) => {
    touchX.current = getChartPointerX(e, containerPageX) ?? touchX.current;
    if (touchTimer.current) clearTimeout(touchTimer.current);
    touchTimer.current = setTimeout(() => {
      setTouchActive(true);
      choose(touchX.current);
    }, 450);
  };
  const moveTouch = (e) => {
    touchX.current = getChartPointerX(e, containerPageX) ?? touchX.current;
    if (touchActive) choose(touchX.current);
  };
  const endTouch = () => {
    if (touchTimer.current) clearTimeout(touchTimer.current);
    touchTimer.current = null;
    setTouchActive(false);
    clear();
  };
  const timeLabel = (i) => timeAxis?.[i] || quarterHourLabel(i + 1);
  const predValue = Number.isInteger(activeIndex) && activeIndex >= 0 && activeIndex < pred.length ? Number(pred[activeIndex] ?? 0) : 0;
  const actValue = Number.isInteger(activeIndex) && activeIndex >= 0 && activeIndex < act.length ? Number(act[activeIndex] ?? 0) : 0;
  const tipWidth = Math.min(168, Math.max(120, width-8));
  const tipLeft = activeIndex == null ? 0 : Math.max(4,Math.min(width-tipWidth-4,x(activeIndex)-tipWidth/2));
  return <View ref={chartRef} style={{ width: '100%', alignSelf: 'stretch', position:'relative' }} onLayout={(e) => {
    chartRef.current?.measureInWindow?.((pageX) => { if (Number.isFinite(pageX)) setContainerPageX(pageX); });
    const next = Math.round(e.nativeEvent.layout.width);
    if (next > 0 && next !== containerWidth) setContainerWidth(next);
  }}
    onTouchStart={beginTouch} onTouchMove={moveTouch} onTouchEnd={endTouch} onTouchCancel={endTouch}
    onMouseMove={(e) => { const pointerX = getChartPointerX(e, containerPageX); if (pointerX !== null) choose(pointerX); }} onMouseLeave={clear}>
    <Svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none">
      {[0,0.5,1].map((t,i) => <Line key={i} x1={left} x2={width-right} y1={top+t*(height-top-bottom)} y2={top+t*(height-top-bottom)} stroke="#E8EDF5" strokeWidth="1" />)}
      <Path d={path(pred)} fill="none" stroke="#3478F6" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      <Path d={path(act)} fill="none" stroke="#E88A35" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      {ticks.map((i) => <SvgText key={i} x={x(i)} y={height-8} fontSize="9" fill="#7B8799" textAnchor={i===0?'start':i===95?'end':'middle'}>{timeLabel(i)}</SvgText>)}
      <Path d={activeIndex != null ? `M ${x(activeIndex)} ${top} L ${x(activeIndex)} ${height-bottom}` : ''} fill="none" stroke="#8291A8" strokeWidth="1" strokeDasharray="4 3" />
      <Path d={activeIndex != null ? `M ${x(activeIndex)-5} ${y(predValue)} a 5 5 0 1 0 10 0 a 5 5 0 1 0 -10 0` : ''} fill="#3478F6" stroke="#FFFFFF" strokeWidth="2" />
      <Path d={activeIndex != null ? `M ${x(activeIndex)-5} ${y(actValue)} a 5 5 0 1 0 10 0 a 5 5 0 1 0 -10 0` : ''} fill="#E88A35" stroke="#FFFFFF" strokeWidth="2" />
    </Svg>
    {activeIndex != null ? <View pointerEvents="none" style={{ position:'absolute', top:4, left:tipLeft, width:tipWidth, backgroundColor:'#17243A', borderRadius:8, paddingHorizontal:9, paddingVertical:8, zIndex:5, elevation:5 }}>
      <Text style={{color:'#FFFFFF',fontSize:11,fontWeight:'700',marginBottom:5}}>{timeLabel(activeIndex)}</Text>
      <View style={{flexDirection:'row',alignItems:'center',marginBottom:3}}><View style={{width:7,height:7,borderRadius:4,backgroundColor:'#3478F6',marginRight:6}}/><Text style={{color:'#FFFFFF',fontSize:10,flexShrink:1}}>Forecast Load：{predValue.toLocaleString('en-US',{maximumFractionDigits:2})} MWh</Text></View>
      <View style={{flexDirection:'row',alignItems:'center'}}><View style={{width:7,height:7,borderRadius:4,backgroundColor:'#E88A35',marginRight:6}}/><Text style={{color:'#FFFFFF',fontSize:10,flexShrink:1}}>Actual Load：{actValue.toLocaleString('en-US',{maximumFractionDigits:2})} MWh</Text></View>
    </View> : null}
  </View>;
}

function SectionTitle({ title, subtitle, right }) {
  return <View style={styles.sectionHeadingRowCompact}>
    <View><Text style={styles.sectionTitle}>{title}</Text>{subtitle ? <Text style={styles.sectionSubtitle}>{subtitle}</Text> : null}</View>
    {right ? <Text style={styles.sectionSubtitle}>{right}</Text> : null}
  </View>;
}
function MetricCard({ label, value, detail, accent }) {
  return <View style={styles.metricCard}>
    <View style={[styles.metricDot, { backgroundColor: accent }]} />
    <Text style={styles.metricLabel}>{label}</Text>
    <Text style={styles.metricValue}>{value}</Text>
    <Text style={styles.metricDetail}>{detail}</Text>
  </View>;
}
function NavItem({ glyph, label, active = false }) {
  return <View style={styles.navItem}><Text style={[styles.navGlyph, active && styles.navGlyphActive]}>{glyph}</Text><Text style={[styles.navLabel, active && styles.navLabelActive]}>{label}</Text></View>;
}

function DateCalendarModal({ visible, selectedDate, availableDates, dateRange, onClose, onSelect, rangeStart, rangeEnd }) {
  const selected = new Date(`${selectedDate}T12:00:00`);
  const [viewYear, setViewYear] = useState(selected.getFullYear());
  const [viewMonth, setViewMonth] = useState(selected.getMonth());
  const [hoveredUnavailable, setHoveredUnavailable] = useState(null);
  const [dateSearchText, setDateSearchText] = useState('');
  const [dateSearchMessage, setDateSearchMessage] = useState('');
  const today = new Date();
  const todayKey = dateKey(today.getFullYear(), today.getMonth(), today.getDate());
  useEffect(() => {
    if (visible) { setViewYear(selected.getFullYear()); setViewMonth(selected.getMonth()); setHoveredUnavailable(null); setDateSearchText(''); setDateSearchMessage(''); }
  }, [visible, selectedDate]);
  const cells = useMemo(() => {
    // Monday-first calendar; adjacent-month dates are shown for alignment but remain non-selectable.
    const first = new Date(viewYear, viewMonth, 1).getDay();
    const count = new Date(viewYear, viewMonth + 1, 0).getDate();
    const total = Math.ceil((first + count) / 7) * 7;
    return Array.from({ length: total }, (_, i) => {
      const n = i - first + 1;
      const d = new Date(viewYear, viewMonth, n);
      const key = dateKey(d.getFullYear(), d.getMonth(), d.getDate());
      return { key, day: d.getDate(), inMonth: n >= 1 && n <= count, enabled: n >= 1 && n <= count && availableDates.has(key) };
    });
  }, [viewYear, viewMonth, availableDates]);
  const moveMonth = (delta) => {
    const d = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(d.getFullYear()); setViewMonth(d.getMonth());
  };
  const moveYear = (delta) => setViewYear((year) => year + delta);
  const searchDate = () => {
    const raw = dateSearchText.trim();
    if (!raw) { setDateSearchMessage('Enter a year, month, or date'); return; }
    const normalized = raw.replace(/[年/.]/g, '-').replace(/月/g, '-').replace(/日/g, '').replace(/\s+/g, '');
    const full = normalized.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    const month = normalized.match(/^(\d{4})-(\d{1,2})$/);
    const year = normalized.match(/^(\d{4})$/);
    if (full) {
      const y = Number(full[1]), m = Number(full[2]), d = Number(full[3]);
      const candidate = new Date(y, m - 1, d);
      if (m < 1 || m > 12 || d < 1 || candidate.getFullYear() !== y || candidate.getMonth() !== m - 1 || candidate.getDate() !== d) {
        setDateSearchMessage('Invalid date. Please check your input.'); return;
      }
      const key = dateKey(y, m - 1, d);
      setViewYear(y); setViewMonth(m - 1);
      if (availableDates.has(key)) { setDateSearchMessage(''); onSelect(key); }
      else setDateSearchMessage(`${key} has no available forecast data`);
      return;
    }
    if (month) {
      const y = Number(month[1]), m = Number(month[2]);
      if (m < 1 || m > 12) { setDateSearchMessage('Invalid month. Enter 1–12.'); return; }
      setViewYear(y); setViewMonth(m - 1); setDateSearchMessage('');
      return;
    }
    if (year) {
      setViewYear(Number(year[1])); setDateSearchMessage('');
      return;
    }
    setDateSearchMessage('Enter YYYY, YYYY-MM, or YYYY-MM-DD');
  };
  return <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
    <View style={styles.modalRoot}>
      <Pressable style={styles.modalBackdrop} onPress={onClose} />
      <View style={styles.calendarCard}>
        <View style={styles.calendarHeader}>
          <View style={styles.calendarNavGroup}>
            <TouchableOpacity onPress={() => moveYear(-1)} style={styles.calendarNavButton} accessibilityLabel="Previous year"><Text style={styles.calendarNavText}>«</Text></TouchableOpacity>
            <TouchableOpacity onPress={() => moveMonth(-1)} style={styles.calendarNavButton} accessibilityLabel="Previous month"><Text style={styles.calendarNavText}>‹</Text></TouchableOpacity>
          </View>
          <Text style={styles.monthTitle}>{MONTHS[viewMonth]} {viewYear}</Text>
          <View style={styles.calendarNavGroup}>
            <TouchableOpacity onPress={() => moveMonth(1)} style={styles.calendarNavButton} accessibilityLabel="Next month"><Text style={styles.calendarNavText}>›</Text></TouchableOpacity>
            <TouchableOpacity onPress={() => moveYear(1)} style={styles.calendarNavButton} accessibilityLabel="Next year"><Text style={styles.calendarNavText}>»</Text></TouchableOpacity>
          </View>
        </View>
        <View style={styles.calendarSearchRow}>
          <TextInput
            value={dateSearchText}
            onChangeText={(value) => { setDateSearchText(value); setDateSearchMessage(''); }}
            onSubmitEditing={searchDate}
            placeholder="Enter date (YYYY, YYYY-MM, or YYYY-MM-DD)"
            placeholderTextColor="#9AA6B2"
            keyboardType="numbers-and-punctuation"
            returnKeyType="search"
            style={styles.calendarSearchInput}
          />
          <TouchableOpacity style={styles.calendarSearchButton} onPress={searchDate} activeOpacity={0.8}>
            <Text style={styles.calendarSearchButtonText}>Search</Text>
          </TouchableOpacity>
        </View>
        {dateSearchMessage ? <Text style={styles.calendarSearchMessage}>{dateSearchMessage}</Text> : null}
        <View style={styles.weekdayRow}>
          {WEEKDAYS.map((w) => <Text key={w} style={styles.weekdayText}>{w}</Text>)}
        </View>
        <View style={styles.calendarGrid}>
          {cells.map((cell, i) => {
            const active = cell.key === selectedDate;
            const inRange = rangeStart && rangeEnd && cell.key >= rangeStart && cell.key <= rangeEnd && cell.inMonth;
            return <TouchableOpacity key={`${cell.key}-${i}`} style={styles.calendarCell} activeOpacity={cell.enabled ? 0.75 : 1}
              onMouseEnter={() => { if (!cell.enabled && cell.inMonth) setHoveredUnavailable(cell.key); }}
              onMouseLeave={() => setHoveredUnavailable(null)}
              onPress={() => { if (cell.enabled) onSelect(cell.key); else if (cell.inMonth) setHoveredUnavailable(cell.key); }}>
              <View style={[styles.calendarDayBubble, inRange && styles.calendarDayInRange, active && styles.calendarDaySelected]}>
                <Text style={[styles.calendarDayText, !cell.inMonth && styles.calendarOutsideText, cell.inMonth && !cell.enabled && styles.calendarDisabledText, cell.key === todayKey && !active && cell.enabled && styles.calendarTodayText, active && styles.calendarDaySelectedText]}>{cell.day}</Text>
              </View>
            </TouchableOpacity>;
          })}
        </View>
        {hoveredUnavailable ? <Text style={styles.unavailableTooltip}>{hoveredUnavailable}: No data available</Text> : null}
      </View>
    </View>
  </Modal>;
}
function MonthPickerModal({ visible, selectedMonth, availableMonths, onClose, onSelect, title = 'Select month' }) {
  const [year, setYear] = useState(Number(selectedMonth.slice(0, 4)));
  useEffect(() => { if (visible) setYear(Number(selectedMonth.slice(0, 4))); }, [visible, selectedMonth]);
  const available = new Set(availableMonths);
  return <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
    <View style={styles.modalRoot}><Pressable style={styles.modalBackdrop} onPress={onClose} />
      <View style={styles.calendarCard}>
        <View style={styles.calendarHeader}>
          <TouchableOpacity onPress={() => setYear((v) => v - 1)} style={styles.monthArrow}><Text style={styles.monthArrowText}>‹</Text></TouchableOpacity>
          <Text style={styles.monthTitle}>{year} · {title}</Text>
          <TouchableOpacity onPress={() => setYear((v) => v + 1)} style={styles.monthArrow}><Text style={styles.monthArrowText}>›</Text></TouchableOpacity>
        </View>
        <View style={styles.monthGrid}>{Array.from({ length: 12 }, (_, i) => {
          const key = `${year}-${pad2(i + 1)}`;
          const enabled = available.has(key);
          const active = selectedMonth === key;
          return <TouchableOpacity key={key} disabled={!enabled} onPress={() => onSelect(key)} style={[styles.monthCell, active && styles.dateTabActive, !enabled && styles.monthCellDisabled]}>
            <Text style={[styles.monthCellText, active && styles.dateTabTextActive, !enabled && styles.monthCellTextDisabled]}>{MONTHS[i]}</Text>
          </TouchableOpacity>;
        })}</View>
      </View>
    </View>
  </Modal>;
}

export default function App() {
  const [scope, setScope] = useState('single');
  const [productType, setProductType] = useState('electricity');
  const [coalCategory, setCoalCategory] = useState('cctd');
  const [coalIndicator, setCoalIndicator] = useState('5500K');
  const [spotExpanded, setSpotExpanded] = useState(false);
  const [spreadExpanded, setSpreadExpanded] = useState(false);
  const [loadExpanded, setLoadExpanded] = useState(false);
  const [loadTab, setLoadTab] = useState('overall');
  const [spotCategory, setSpotCategory] = useState('全部类型');
  const isCoal = productType === 'coal';
  const unit = isCoal ? 'RMB/ton' : 'RMB/kWh';
  const chartColor = isCoal ? '#8A5A3B' : C.blue;
  const activeDays = useMemo(() => isCoal ? coalData.days.map((d) => ({
    date: d.date,
    values: [coalCategory === 'cctd' ? d.cctd[coalIndicator] : d.indices[coalIndicator]],
    runDate: d.date,
  })) : multiDays, [isCoal, coalCategory, coalIndicator]);
  const activeDateList = useMemo(() => activeDays.map((d) => d.date), [activeDays]);
  const activeDateSet = useMemo(() => new Set(activeDateList), [activeDateList]);
  const activeDayMap = useMemo(() => Object.fromEntries(activeDays.map((d) => [d.date, d])), [activeDays]);
  const activeMonthKeys = useMemo(() => [...new Set(activeDateList.map((d) => d.slice(0, 7)))].sort(), [activeDateList]);
  const activeTenMonthKeys = useMemo(() => activeMonthKeys.filter((key) => {
    const [year, month] = key.split('-').map(Number);
    const lastDay = new Date(year, month, 0).getDate();
    return Array.from({ length: lastDay }, (_, i) => `${key}-${pad2(i + 1)}`).every((date) => activeDateSet.has(date));
  }), [activeMonthKeys, activeDateSet]);
  const [selectedDate, setSelectedDate] = useState(defaultDate);
  const [rangeStart, setRangeStart] = useState('2026-11-24');
  const [rangeEnd, setRangeEnd] = useState('2026-11-27');
  const [rangeTarget, setRangeTarget] = useState('start');
  const [selectedTen, setSelectedTen] = useState(defaultTen);
  const [selectedTenSegment, setSelectedTenSegment] = useState('early');
  const [selectedMonth, setSelectedMonth] = useState(defaultMonth);
  const [dateModal, setDateModal] = useState(false);
  const [monthModal, setMonthModal] = useState(false);
  const [loading, setLoading] = useState(false);

  const currentDay = activeDayMap[selectedDate] || activeDays[0];
  const [tenYear, tenMonth] = selectedTen.split('-').map(Number);
  const tenBounds = getTenBounds(tenYear, tenMonth, selectedTenSegment);
  const tenStartDate = `${selectedTen}-${pad2(tenBounds.start)}`;
  const tenEndDate = `${selectedTen}-${pad2(tenBounds.end)}`;
  const tenDates = Array.from({ length: tenBounds.end - tenBounds.start + 1 }, (_, i) => `${selectedTen}-${pad2(tenBounds.start + i)}`);
  const tenDays = tenDates.map((date) => activeDayMap[date]).filter(Boolean);
  const tenPeriod = { series: tenDays, rows: tenDays, runDate: tenDays.length ? `${tenDays[0].runDate} – ${tenDays[tenDays.length - 1].runDate}` : 'No data' };
  const monthPeriod = isCoal ? (() => { const series = activeDays.filter((d) => d.date.startsWith(selectedMonth)); return { series, rows: series.map((d) => ({ date: d.date, arithMean: d.values[0] })), timeAxis: ['每日'], runDate: selectedMonth }; })() : scopeData.months[selectedMonth];
  const analysisDate = scope === 'single' ? selectedDate : scope === 'multi' ? rangeEnd : scope === 'ten' ? tenEndDate : (monthPeriod?.series?.[monthPeriod.series.length - 1]?.date || selectedDate);
  const spotRecord = spotIndex[analysisDate]?.data;
  const spreadRecord = spreadIndex[analysisDate]?.data;
  const spotRows = spotRecord?.detail96 || [];
  const spreadRows = spreadRecord?.rows || [];
  const spotSummary = spotRecord?.summary?.[spotCategory];
  const spotDayAhead = spotRows.map((r) => r[spotCategory]?.['日前电价']).filter((v) => Number.isFinite(Number(v)));
  const spotRealtime = spotRows.map((r) => r[spotCategory]?.['实时电价']).filter((v) => Number.isFinite(Number(v)));
  const spreadValues = spreadRows.map((r) => Number(r.spread));
  const spreadSummary = spreadRecord?.summary;
  const loadRecord = loadSummary.daily[analysisDate];
  const loadProfile = loadProfiles96.daily[analysisDate];
  const loadWindow = useMemo(() => {
    if (!loadRecord) return [];
    const dates = Object.keys(loadSummary.daily).sort();
    const index = dates.indexOf(analysisDate);
    return dates.slice(Math.max(0,index-3), Math.min(dates.length,index+4)).map((d) => loadSummary.daily[d]);
  }, [analysisDate, loadRecord]);

  const view = useMemo(() => {
    const priceName = isCoal ? 'Coal Price' : 'Electricity Price';
    if (scope === 'single') {
      const values = currentDay.values;
      const labels = isCoal ? [selectedDate] : values.map((_, i) => `${selectedDate} ${multiTimeAxis[i]}`);
      const stats = getStats(values);
      return {
        values, labels, stats, title: isCoal ? 'Daily Coal Price Trend' : 'Daily Electricity Price Trend',
        subtitle: isCoal ? `${selectedDate} · Daily price record` : `${selectedDate} · ${multiTimeAxis[0]}–${multiTimeAxis[95]}`,
        heroLabel: isCoal ? 'Single-Day Forecast Price' : 'Single-Day Forecast Avg.', pointText: isCoal ? '1 forecast point · one price per day' : '96 forecast points · 15-minute intervals', statsTitle: 'Daily Price Statistics',
        comparisons: daysAround(selectedDate, activeDateList).map((d) => ({ date: d, label: periodLabel(d), average: getStats(activeDayMap[d].values).average })),
        comparisonTitle: isCoal ? 'Multi-Day Price Comparison' : 'Multi-Day Average Price Comparison', chartLabels: isCoal ? [{ label: selectedDate.slice(5), index: 0 }] : [
          { label: multiTimeAxis[0], index: 0 }, { label: '06:00', index: 23 }, { label: '12:00', index: 47 }, { label: '18:00', index: 71 }, { label: multiTimeAxis[95], index: 95 },
        ], minDetail: labels[stats.minIndex], maxDetail: labels[stats.maxIndex],
      };
    }
    if (scope === 'multi') {
      const selectedDays = activeDays.filter((d) => d.date >= rangeStart && d.date <= rangeEnd);
      const values = selectedDays.flatMap((d) => d.values);
      const labelAt = (index) => isCoal ? (selectedDays[index]?.date || '') : `${selectedDays[Math.floor(index / 96)]?.date || ''} ${multiTimeAxis[index % 96] || ''}`;
      const stats = getStats(values);
      const mid = selectedDays[Math.floor((selectedDays.length - 1) / 2)]?.date;
      const lastIndex = values.length - 1;
      return {
        values, labels: labelAt, stats, title: `${priceName} Trend for Selected Period`, subtitle: isCoal ? `${rangeStart} – ${rangeEnd} · ${selectedDays.length} days · 1 price point per day` : `${rangeStart} – ${rangeEnd} · ${selectedDays.length} days · 96 points per day`,
        heroLabel: 'Period Forecast Avg. Price', pointText: isCoal ? `${values.length} forecast points · ${selectedDays.length} days` : `${values.length.toLocaleString('en-US')} forecast points · ${selectedDays.length} days`, statsTitle: 'Multi-Day Price Statistics',
        comparisons: selectedDays.map((d) => ({ date: d.date, label: periodLabel(d.date), average: getStats(d.values).average })),
        comparisonTitle: 'Daily Avg. Price Comparison (Selected Period)', chartLabels: [
          { label: rangeStart.slice(5), index: 0 }, { label: mid ? mid.slice(5) : '', index: Math.floor(lastIndex / 2) }, { label: rangeEnd.slice(5), index: lastIndex },
        ], minDetail: labelAt(stats.minIndex), maxDetail: labelAt(stats.maxIndex),
      };
    }
    if (scope === 'ten') {
      const series = tenPeriod.series;
      const values = series.flatMap((d) => d.values);
      const labels = isCoal ? series.map((d) => d.date) : series.flatMap((d) => d.values.map((_, i) => `${d.date} ${quarterHourLabel(i)}`));
      const stats = getStats(values);
      const start = tenStartDate, end = tenEndDate;
      const midIndex = Math.floor((values.length - 1) / 2);
      return {
        values, labels, stats, title: `${isCoal ? '10-Day' : '10-Day'} ${priceName} Trend`, subtitle: isCoal ? `${start} – ${end} · ${series.length} days · 1 price point per day` : `${start} 00:00 – ${end} 23:45 · ${series.length} days · 96 points per day (15-minute intervals)`,
        heroLabel: '10-Day Forecast Avg. Price', pointText: isCoal ? `${values.length} forecast points · ${series.length} days` : `${values.length.toLocaleString('en-US')} forecast points · ${series.length} days · 15-minute intervals`, statsTitle: 'Multi-Day Price Statistics',
        comparisons: tenPeriod.rows.map((r) => ({ date: r.date, label: periodLabel(r.date), average: getStats(activeDayMap[r.date].values).average })),
        comparisonTitle: 'Daily Avg. Price Comparison (10-Day Period)', chartLabels: [
          { label: periodLabel(start), index: 0 }, { label: periodLabel(labels[midIndex].slice(0, 10)), index: midIndex }, { label: periodLabel(end), index: values.length - 1 },
        ], minDetail: labels[stats.minIndex], maxDetail: labels[stats.maxIndex],
      };
    }
    const series = monthPeriod.series;
    const values = series.flatMap((d) => d.values);
    const labels = isCoal ? series.map((d) => d.date) : series.flatMap((d) => d.values.map((_, i) => `${d.date} ${monthPeriod.timeAxis[i]}`));
    const stats = getStats(values);
    const start = series[0].date, end = series[series.length - 1].date;
    return {
      values, labels, stats, title: `Monthly ${priceName} Trend`, subtitle: isCoal ? `${selectedMonth} · ${series.length} days · 1 price point per day` : `${selectedMonth} · ${series.length} days · 24 points per day (hourly)`,
      heroLabel: 'Monthly Forecast Avg. Price', pointText: `${values.length} forecast points · ${series.length} days`, statsTitle: 'Monthly Price Statistics',
      comparisons: monthPeriod.rows.map((r) => ({ date: r.date, label: `${Number(r.date.slice(-2))}`, average: Number(r.arithMean) })),
      comparisonTitle: 'Daily Avg. Price Comparison (Month)', chartLabels: [
        { label: '1日', index: 0 }, { label: `${Math.ceil(series.length / 2)}`, index: Math.floor(values.length / 2) }, { label: `${series.length}`, index: values.length - 1 },
      ], minDetail: labels[stats.minIndex], maxDetail: labels[stats.maxIndex],
    };
  }, [scope, isCoal, currentDay, selectedDate, rangeStart, rangeEnd, tenPeriod, tenStartDate, tenEndDate, monthPeriod, selectedMonth, activeDays, activeDateList, activeDayMap]);

  useEffect(() => {
    if (!loading) return undefined;
    const t = setTimeout(() => setLoading(false), 260);
    return () => clearTimeout(t);
  }, [loading, scope, selectedDate, rangeStart, rangeEnd, selectedTen, selectedTenSegment, selectedMonth, productType, coalCategory, coalIndicator]);
  const beginLoading = () => setLoading(true);
  const selectScope = (key) => { if (key !== scope) { setScope(key); setDateModal(false); setMonthModal(false); beginLoading(); } };
  const chooseDate = (date) => {
    setDateModal(false);
    if (scope === 'single') { setSelectedDate(date); }
    else if (scope === 'multi') {
      if (rangeTarget === 'start') { setRangeStart(date); if (date > rangeEnd) setRangeEnd(date); }
      else { setRangeEnd(date); if (date < rangeStart) setRangeStart(date); }
    }
    beginLoading();
  };
  const openDatePicker = (target = 'start') => { setRangeTarget(target); setDateModal(true); };
  const chooseMonth = (key) => { setMonthModal(false); if (scope === 'ten') setSelectedTen(key); else setSelectedMonth(key); beginLoading(); };
  const availableMonths = scope === 'ten' ? activeTenMonthKeys : activeMonthKeys;
  const monthPickerSelected = scope === 'ten' ? `${MONTHS[Number(selectedTen.slice(5,7))-1]} ${selectedTen.slice(0,4)}` : `${MONTHS[Number(selectedMonth.slice(5,7))-1]} ${selectedMonth.slice(0,4)}`;
  const setSingleDate = (date) => { if (date !== selectedDate) { setSelectedDate(date); beginLoading(); } };
  const shiftMonth = (delta) => {
    const current = new Date(`${monthPickerSelected}-01T12:00:00`);
    current.setMonth(current.getMonth() + delta);
    const key = `${current.getFullYear()}-${pad2(current.getMonth() + 1)}`;
    if (availableMonths.includes(key)) chooseMonth(key);
  };
  const activeRunDate = isCoal ? (scope === 'single' ? selectedDate : scope === 'multi' ? `${rangeStart} – ${rangeEnd}` : scope === 'ten' ? `${tenStartDate} – ${tenEndDate}` : selectedMonth) : scope === 'single' ? currentDay.runDate : scope === 'ten' ? tenPeriod.runDate : scope === 'month' ? monthPeriod.runDate : 'Latest forecast available for target date';
  const maxComparisonAverage = view.comparisons.reduce((max, item) => Math.max(max, Number(item.average)), 1);
  const switchProduct = (nextType) => {
    if (nextType === productType) return;
    setProductType(nextType);
    const nextDates = nextType === 'coal' ? coalDateList : dateList;
    const preferred = nextType === 'coal' ? coalDefaultDate : defaultDate;
    const nextDate = nextDates.includes(preferred) ? preferred : nextDates[0];
    setSelectedDate(nextDate);
    setRangeStart(nextDates.includes('2026-11-24') ? '2026-11-24' : nextDate);
    setRangeEnd(nextDates.includes('2026-11-27') ? '2026-11-27' : nextDate);
    setSelectedTen(nextType === 'coal' ? coalDefaultMonth : defaultTen);
    setSelectedMonth(nextType === 'coal' ? coalDefaultMonth : defaultMonth);
    setDateModal(false); setMonthModal(false); setLoading(true);
  };
  const selectCoalCategory = (category) => {
    if (category === coalCategory) return;
    setCoalCategory(category);
    setCoalIndicator(category === 'cctd' ? '5500K' : coalIndexOptions[0]);
    setLoading(true);
  };
  const selectCoalIndicator = (indicator) => { if (indicator !== coalIndicator) { setCoalIndicator(indicator); setLoading(true); } };

  return <SafeAreaView style={styles.safeArea}>
    <StatusBar barStyle="dark-content" backgroundColor={C.page} />
    <View style={styles.appShell}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <View><Text style={styles.pageTitle}>Forecast</Text><Text style={styles.headerSubtitle}>Price Trends & Interval Analysis</Text></View>
          <View style={styles.headerActions}><Text style={styles.headerDate}>{scope === 'single' ? selectedDate : scope === 'multi' ? `${rangeStart.slice(5)}–${rangeEnd.slice(5)}` : scope === 'ten' ? `${MONTHS[Number(selectedTen.slice(5,7))-1]} ${selectedTen.slice(0,4)}` : `${MONTHS[Number(selectedMonth.slice(5,7))-1]} ${selectedMonth.slice(0,4)}`}</Text><TouchableOpacity style={styles.settingsButton}><Text style={styles.settingsGlyph}>⚙</Text></TouchableOpacity></View>
        </View>

        {(() => {
          const scopeSelector = <>
            <Text style={styles.selectorLabel}>Forecast Dimension</Text>
            <View style={styles.scopeTabs}>
              {[['single', 'Single-Day Forecast'], ['multi', 'Multi-Day Forecast'], ['ten', '10-Day Forecast'], ['month', 'Monthly Forecast']].map(([key, label]) => <TouchableOpacity key={key} onPress={() => selectScope(key)} style={[styles.scopeTab, scope === key && styles.scopeTabActive]}><Text style={[styles.scopeTabText, scope === key && styles.scopeTabTextActive]}>{label}</Text></TouchableOpacity>)}
            </View>
          </>;
          const productSelector = <View style={styles.productSelectorBlock}>
            <View style={styles.selectorLabelRow}><Text style={styles.selectorLabel}>Category</Text></View>
            <View style={styles.scopeTabs}>
              {[['electricity', 'Electricity Price'], ['coal', 'Coal Price']].map(([key, label]) => <TouchableOpacity key={key} onPress={() => switchProduct(key)} style={[styles.scopeTab, productType === key && styles.scopeTabActive]}><Text style={[styles.scopeTabText, productType === key && styles.scopeTabTextActive]}>{label}</Text></TouchableOpacity>)}
            </View>
          </View>;
          const dateSelection = <>
            {scope === 'single' ? <View style={styles.dateTabs}>
              {daysAround(selectedDate, activeDateList).map((date) => <TouchableOpacity key={date} onPress={() => setSingleDate(date)} style={[styles.dateTab, date === selectedDate && styles.dateTabActive]}><Text style={[styles.dateTabText, date === selectedDate && styles.dateTabTextActive]}>{periodLabel(date)}</Text></TouchableOpacity>)}
              <TouchableOpacity style={styles.calendarButton} onPress={() => openDatePicker()}><Text style={styles.calendarGlyph}>▦</Text></TouchableOpacity>
            </View> : null}
            {scope === 'multi' ? <View style={styles.rangePickerRow}>
              <TouchableOpacity style={styles.rangeDateButton} onPress={() => openDatePicker('start')}><Text style={styles.rangeDateLabel}>Start Date</Text><Text style={styles.rangeDateValue}>{rangeStart}</Text></TouchableOpacity>
              <Text style={styles.rangeArrow}>to</Text>
              <TouchableOpacity style={styles.rangeDateButton} onPress={() => openDatePicker('end')}><Text style={styles.rangeDateLabel}>End Date</Text><Text style={styles.rangeDateValue}>{rangeEnd}</Text></TouchableOpacity>
              <TouchableOpacity style={styles.calendarButton} onPress={() => openDatePicker('start')}><Text style={styles.calendarGlyph}>▦</Text></TouchableOpacity>
            </View> : null}
            {scope === 'ten' ? <>
              <View style={styles.periodPickerRow}>
                <TouchableOpacity style={styles.periodArrow} onPress={() => shiftMonth(-1)}><Text style={styles.monthArrowText}>‹</Text></TouchableOpacity>
                <TouchableOpacity style={styles.periodCurrent} onPress={() => setMonthModal(true)}><Text style={styles.periodCurrentTitle}>{MONTHS[Number(selectedTen.slice(5,7))-1]} {selectedTen.slice(0,4)} · 10-Day Forecast</Text><Text style={styles.periodCurrentSub}>{tenRangeDisplay(tenStartDate, tenEndDate)}</Text></TouchableOpacity>
                <TouchableOpacity style={styles.periodArrow} onPress={() => shiftMonth(1)}><Text style={styles.monthArrowText}>›</Text></TouchableOpacity>
              </View>
              <View style={styles.tenSegmentRow}>{[['early', 'Early 10 Days'], ['middle', 'Mid 10 Days'], ['late', 'Late 10 Days']].map(([key, label]) => <TouchableOpacity key={key} onPress={() => { setSelectedTenSegment(key); beginLoading(); }} style={[styles.tenSegmentButton, selectedTenSegment === key && styles.tenSegmentButtonActive]}><Text style={[styles.tenSegmentText, selectedTenSegment === key && styles.tenSegmentTextActive]}>{label}</Text></TouchableOpacity>)}</View>
            </> : null}
            {scope === 'month' ? <View style={styles.periodPickerRow}>
              <TouchableOpacity style={styles.periodArrow} onPress={() => shiftMonth(-1)}><Text style={styles.monthArrowText}>‹</Text></TouchableOpacity>
              <TouchableOpacity style={styles.periodCurrent} onPress={() => setMonthModal(true)}><Text style={styles.periodCurrentTitle}>{MONTHS[Number(selectedMonth.slice(5,7))-1]} {selectedMonth.slice(0,4)} · Monthly Forecast</Text><Text style={styles.periodCurrentSub}>{monthPeriod.series.length} days · {isCoal ? '1 price point per day' : '24 hourly points per day'}</Text></TouchableOpacity>
              <TouchableOpacity style={styles.periodArrow} onPress={() => shiftMonth(1)}><Text style={styles.monthArrowText}>›</Text></TouchableOpacity>
              <TouchableOpacity style={styles.calendarButton} onPress={() => setMonthModal(true)}><Text style={styles.calendarGlyph}>▦</Text></TouchableOpacity>
            </View> : null}
          </>;
          const coalDetails = <>
            <Text style={styles.selectorLabel}>Price Type</Text>
            <View style={styles.scopeTabs}>
              {[['cctd', 'CCTD Reference Price'], ['index', 'Coal Price Index']].map(([key, label]) => <TouchableOpacity key={key} onPress={() => selectCoalCategory(key)} style={[styles.scopeTab, coalCategory === key && styles.scopeTabActive]}><Text style={[styles.scopeTabText, coalCategory === key && styles.scopeTabTextActive]}>{label}</Text></TouchableOpacity>)}
            </View>
            <Text style={styles.selectorLabel}>Specific Indicator</Text>
            <View style={styles.indicatorOptions}>
              {(coalCategory === 'cctd' ? coalGradeOptions : coalIndexOptions).map((name) => <TouchableOpacity key={name} onPress={() => selectCoalIndicator(name)} style={[styles.indicatorOption, coalIndicator === name && styles.indicatorOptionActive, coalCategory === 'index' && styles.indicatorOptionWide]}><Text style={[styles.indicatorOptionText, coalIndicator === name && styles.indicatorOptionTextActive]}>{englishLabel(name)}</Text></TouchableOpacity>)}
            </View>
          </>;
          return isCoal ? <>{productSelector}{scopeSelector}{dateSelection}{coalDetails}</> : <>{productSelector}{scopeSelector}{dateSelection}</>;
        })()}

        {loading ? <View style={styles.loadingPanel}><ActivityIndicator size="large" color={C.blue} /><Text style={styles.loadingText}>Loading forecast data…</Text><View style={styles.skeletonWide} /><View style={styles.skeletonRow}><View style={styles.skeletonSmall} /><View style={styles.skeletonSmall} /><View style={styles.skeletonSmall} /></View></View> : <>
          <View style={styles.heroCard}>
            <Text style={styles.heroEyebrow}>{view.heroLabel}</Text>
            <View style={styles.heroValueRow}><Text style={styles.heroValue}>{money(view.stats.average, isCoal)}</Text><Text style={styles.heroUnit}>{unit}</Text></View>
            <View style={styles.heroMetaRow}><View style={styles.metaPill}><Text style={styles.metaPillText}>{view.pointText.split(' · ')[0]}</Text></View><Text style={styles.heroMeta}>{view.pointText.split(' · ').slice(1).join(' · ')}</Text></View>
          </View>

          {!(isCoal && scope === 'single') ? <>
            <View style={styles.sectionHeadingRow}>
              <View><Text style={styles.sectionTitle}>{view.title}</Text><Text style={styles.sectionSubtitle}>{view.subtitle}</Text></View>
              <View style={styles.legendPill}><View style={[styles.legendLine, { backgroundColor: chartColor }]} /><Text style={styles.legendText}>{isCoal ? 'Forecast Coal Price' : 'Forecast Electricity Price'}</Text></View>
            </View>
            <View style={styles.chartCard}>
              <PriceLineChart key={`${productType}-${coalCategory}-${coalIndicator}-${scope}-${scope === 'single' ? selectedDate : scope === 'multi' ? `${rangeStart}-${rangeEnd}` : scope === 'ten' ? `${selectedTen}-${selectedTenSegment}` : selectedMonth}`} values={view.values} tooltipLabels={view.labels} xAxisLabels={view.chartLabels} valueDivisor={isCoal ? 1 : 1000} unit={unit} seriesLabel={isCoal ? 'Forecast Coal Price' : 'Forecast Electricity Price'} lineColor={chartColor} yAxisMin={isCoal ? 650 : undefined} yAxisMax={isCoal ? 1050 : undefined} yAxisStep={isCoal ? 100 : undefined} />
              <View style={styles.chartHintRow}><Text style={styles.chartHint}>PC: Hover to view</Text><Text style={styles.chartHintDivider}>·</Text><Text style={styles.chartHint}>Mobile: Tap or drag to view</Text></View>
            </View>
          </> : null}

          {!(isCoal && scope === 'single') ? <>
            <SectionTitle title={view.statsTitle} subtitle={unit} />
            <View style={styles.metricsGrid}>
              <MetricCard label="Lowest Price" value={money(view.stats.min, isCoal)} detail={view.minDetail} accent={C.green} />
              <MetricCard label="Highest Price" value={money(view.stats.max, isCoal)} detail={view.maxDetail} accent={C.orange} />
              <MetricCard label="Price Spread" value={money(view.stats.spread, isCoal)} detail="Highest Price − Lowest Price" accent={C.blue} />
            </View>
          </> : null}

          <SectionTitle title={view.comparisonTitle} subtitle={`${view.comparisons.length} days · ${unit}`} />
          <View style={styles.dailyCard}>
            <ScrollView style={view.comparisons.length >= 10 ? styles.comparisonScroll : undefined} nestedScrollEnabled showsVerticalScrollIndicator={view.comparisons.length >= 10}>
              {view.comparisons.map((item) => {
                const active = scope === 'single' ? item.date === selectedDate : false;
                const avg = Number(item.average) / (isCoal ? 1 : 1000);
                return <View key={item.date} style={styles.dailyItem}>
                  <View style={styles.dailyTopRow}><Text style={[styles.dailyDate, active && styles.dailyDateActive]}>{item.label}</Text><Text style={[styles.dailyPrice, active && styles.dailyPriceActive]}>{avg.toFixed(2)}</Text></View>
                  <View style={styles.dailyTrack}><View style={[styles.dailyBar, { width: `${Math.max(3, (Number(item.average) / maxComparisonAverage) * 100)}%` }, active && styles.dailyBarActive]} /></View>
                </View>;
              })}
            </ScrollView>
          </View>

          {!isCoal ? <>
            <View style={styles.analysisPanel}>
              <TouchableOpacity style={styles.analysisPanelHeader} activeOpacity={0.75} onPress={() => setLoadExpanded((v) => !v)}>
                <View style={styles.analysisHeaderText}>
                  <Text style={styles.analysisTitle}>Electricity Load Analysis</Text>
                  <Text style={styles.analysisSubtitle}>{analysisDate} · Shaanxi · 150 electricity accounts</Text>
                </View>
                <Text style={styles.analysisChevron}>{loadExpanded ? '⌃' : '⌄'}</Text>
              </TouchableOpacity>
              {loadExpanded ? (loadRecord ? <View style={styles.analysisPanelBody}>
                <View style={styles.analysisCategoryRow}>
                  {[['overall','Overall'],['industry','By Industry'],['city','By City'],['account','By Account']].map(([key,label]) => <TouchableOpacity key={key} onPress={() => setLoadTab(key)} style={[styles.analysisCategory, loadTab === key && styles.analysisCategoryActive]}><Text style={[styles.analysisCategoryText, loadTab === key && styles.analysisCategoryTextActive]}>{label}</Text></TouchableOpacity>)}
                </View>
                {loadTab === 'overall' ? <>
                  <Text style={styles.analysisChartTitle}>Provincial Load Curve · 96 Points (15 min)</Text>
                  <View style={styles.analysisLegendRow}>
                    <Text style={[styles.analysisLegendText,{color:C.blue}]}>● Forecast Load</Text>
                    <Text style={[styles.analysisLegendText,{color:C.orange}]}>● Actual Load</Text>
                  </View>
                  <View style={styles.chartCard}><LoadProfileChart record={loadProfile} timeAxis={loadProfiles96.timeAxis} /></View>
                  <Text style={styles.analysisChartTitle}>Daily Electricity Consumption · Last 7 Days</Text>
                  <View style={styles.chartCard}><LoadCompareChart records={loadWindow} /></View>
                  <View style={styles.analysisMetricRow}>
                    <View style={styles.analysisMetric}><Text style={styles.analysisMetricLabel}>Forecast Total</Text><Text style={styles.analysisMetricValue}>{Number(loadRecord.predTotalMWh).toLocaleString('en-US',{maximumFractionDigits:2})}</Text><Text style={styles.analysisMetricUnit}>MWh</Text></View>
                    <View style={styles.analysisMetric}><Text style={styles.analysisMetricLabel}>Actual Total</Text><Text style={styles.analysisMetricValue}>{Number(loadRecord.actTotalMWh).toLocaleString('en-US',{maximumFractionDigits:2})}</Text><Text style={styles.analysisMetricUnit}>MWh</Text></View>
                    <View style={styles.analysisMetric}><Text style={styles.analysisMetricLabel}>Deviation Rate</Text><Text style={[styles.analysisMetricValue,{color:Number(loadRecord.deviationRate)<0?C.green:C.orange}]}>{Number(loadRecord.deviationRate).toFixed(2)}%</Text><Text style={styles.analysisMetricUnit}>Actual vs. Forecast</Text></View>
                  </View>
                </> : null}
                {loadTab === 'industry' ? (loadRecord.byIndustry || []).map((item) => <View key={englishLabel(item.industry)} style={styles.loadDataRow}><Text style={styles.loadDataName}>{englishLabel(item.industry)}</Text><Text style={styles.loadDataValue}>{Number(item.actMWh).toLocaleString('en-US',{maximumFractionDigits:1})} MWh</Text><Text style={styles.loadDataDelta}>{Number(item.deviationRate).toFixed(2)}%</Text></View>) : null}
                {loadTab === 'city' ? (loadRecord.byCity || []).map((item) => <View key={englishLabel(item.city)} style={styles.loadDataRow}><Text style={styles.loadDataName}>{englishLabel(item.city)}</Text><Text style={styles.loadDataValue}>{Number(item.actMWh).toLocaleString('en-US',{maximumFractionDigits:1})} MWh</Text><Text style={styles.loadDataDelta}>{Number(item.deviationRate).toFixed(2)}%</Text></View>) : null}
                {loadTab === 'account' ? (loadRecord.top3 || []).map((item,i) => <View key={`${englishLabel(item.accountName)}-${i}`} style={styles.loadDataRow}><Text style={styles.loadDataName}>{i+1}. {englishLabel(item.accountName)}</Text><Text style={styles.loadDataValue}>{Number(item.actMWh).toLocaleString('en-US',{maximumFractionDigits:1})} MWh</Text><Text style={styles.loadDataDelta}>{englishLabel(item.industry)} · {englishLabel(item.city)}</Text></View>) : null}
              </View> : <Text style={styles.analysisEmpty}>No load summary available for the selected date.</Text>) : null}
            </View>

            <View style={styles.analysisPanel}>
              <TouchableOpacity style={styles.analysisPanelHeader} activeOpacity={0.75} onPress={() => setSpotExpanded((v) => !v)}>
                <View style={styles.analysisHeaderText}><Text style={styles.analysisTitle}>Spot Market Clearing Analysis</Text><Text style={styles.analysisSubtitle}>{analysisDate} · Shaanxi · Day-Ahead / Real-Time Clearing</Text></View>
                <Text style={styles.analysisChevron}>{spotExpanded ? '⌃' : '⌄'}</Text>
              </TouchableOpacity>
              {spotExpanded ? (spotRecord ? <View style={styles.analysisPanelBody}>
                <View style={styles.analysisCategoryRow}>{[['全部类型','All Types'],['新能源','Renewables'],['火电','Thermal Power']].map(([key,label]) => <TouchableOpacity key={key} onPress={() => setSpotCategory(key)} style={[styles.analysisCategory, spotCategory === key && styles.analysisCategoryActive]}><Text style={[styles.analysisCategoryText, spotCategory === key && styles.analysisCategoryTextActive]}>{label}</Text></TouchableOpacity>)}</View>
                <View style={styles.analysisMetricRow}>
                  <View style={styles.analysisMetric}><Text style={styles.analysisMetricLabel}>Day-Ahead Weighted Avg. Price</Text><Text style={styles.analysisMetricValue}>{Number(spotSummary?.['日前加权均价'] || 0).toFixed(2)}</Text><Text style={styles.analysisMetricUnit}>RMB/MWh</Text></View>
                  <View style={styles.analysisMetric}><Text style={styles.analysisMetricLabel}>Real-Time Weighted Avg. Price</Text><Text style={styles.analysisMetricValue}>{Number(spotSummary?.['实时加权均价'] || 0).toFixed(2)}</Text><Text style={styles.analysisMetricUnit}>RMB/MWh</Text></View>
                </View>
                <Text style={styles.analysisChartTitle}>Day-Ahead Clearing Price Trend</Text>
                <View style={styles.chartCard}><PriceLineChart key={`spot-da-${analysisDate}-${spotCategory}`} values={spotDayAhead} tooltipLabels={spotRecord.timeAxis96} unit="RMB/MWh" valueDivisor={1} seriesLabel="Day-Ahead Clearing Price" lineColor="#3478F6" xAxisLabels={[{label:"00:15",index:0},{label:"06:00",index:23},{label:"12:00",index:47},{label:"18:00",index:71},{label:"24:00",index:95}]} /></View>
                <Text style={styles.analysisChartTitle}>Real-Time Clearing Price Trend</Text>
                <View style={styles.chartCard}><PriceLineChart key={`spot-rt-${analysisDate}-${spotCategory}`} values={spotRealtime} tooltipLabels={spotRecord.timeAxis96} unit="RMB/MWh" valueDivisor={1} seriesLabel="Real-Time Clearing Price" lineColor="#E88A35" xAxisLabels={[{label:"00:15",index:0},{label:"06:00",index:23},{label:"12:00",index:47},{label:"18:00",index:71},{label:"24:00",index:95}]} /></View>
              </View> : <Text style={styles.analysisEmpty}>No spot clearing data for the selected date.</Text>) : null}
            </View>

            <View style={styles.analysisPanel}>
              <TouchableOpacity style={styles.analysisPanelHeader} activeOpacity={0.75} onPress={() => setSpreadExpanded((v) => !v)}>
                <View style={styles.analysisHeaderText}><Text style={styles.analysisTitle}>Spot Price Spread Analysis</Text><Text style={styles.analysisSubtitle}>{analysisDate} · Day-Ahead Avg. − Real-Time Avg.</Text></View>
                <Text style={styles.analysisChevron}>{spreadExpanded ? '⌃' : '⌄'}</Text>
              </TouchableOpacity>
              {spreadExpanded ? (spreadRecord ? <View style={styles.analysisPanelBody}>
                <View style={styles.analysisMetricRow}>
                  <View style={styles.analysisMetric}><Text style={styles.analysisMetricLabel}>Average Price Spread</Text><Text style={styles.analysisMetricValue}>{Number(spreadSummary?.['平均价差'] || 0).toFixed(2)}</Text><Text style={styles.analysisMetricUnit}>RMB/MWh</Text></View>
                  <View style={styles.analysisMetric}><Text style={styles.analysisMetricLabel}>Day-Ahead / Real-Time Avg. Price</Text><Text style={styles.analysisMetricValue}>{Number(spreadSummary?.['日前均价'] || 0).toFixed(2)} / {Number(spreadSummary?.['实时均价'] || 0).toFixed(2)}</Text><Text style={styles.analysisMetricUnit}>RMB/MWh</Text></View>
                </View>
                <View style={styles.spreadRatioRow}><Text style={styles.spreadRatioText}>Positive Spread {Number(spreadSummary?.['正价差比例'] || 0).toFixed(1)}%</Text><Text style={styles.spreadRatioText}>Zero Spread {Number(spreadSummary?.['0价差比例'] || 0).toFixed(1)}%</Text><Text style={styles.spreadRatioText}>Negative Spread {Number(spreadSummary?.['负价差比例'] || 0).toFixed(1)}%</Text></View>
                <Text style={styles.analysisChartTitle}>Spot Price Spread · 96 Points</Text>
                <View style={styles.chartCard}><PriceLineChart key={`spread-${analysisDate}`} values={spreadValues} tooltipLabels={spreadRecord.timeAxis} unit="RMB/MWh" valueDivisor={1} seriesLabel="Day-Ahead − Real-Time Spread" lineColor="#159B73" allowNegative xAxisLabels={[{label:"00:15",index:0},{label:"06:00",index:23},{label:"12:00",index:47},{label:"18:00",index:71},{label:"24:00",index:95}]} /></View>
              </View> : <Text style={styles.analysisEmpty}>No spot price spread data for the selected date.</Text>) : null}
            </View>
          </> : null}
        </>}

        <View style={styles.footerNote}><View style={styles.footerDot} /><Text style={styles.footerText}>{isCoal ? 'Coal Price Forecast' : 'Shaanxi · Province-wide · Day-Ahead Electricity Price Forecast'}</Text></View>
        <Text style={styles.demoNote}>{isCoal ? 'Forecast Data Date: ' : 'Forecast Generated: '}{activeRunDate}</Text>
        <Text style={styles.demoNote}>{englishLabel(isCoal ? coalData.dataNature : multiData.dataNature)}</Text>
        <Text style={styles.demoNote}>Local preview data · Not a live forecast</Text>
      </ScrollView>
      <View style={styles.bottomNav}><NavItem glyph="⌖" label="Map" /><NavItem glyph="▤" label="Electricity Price" /><NavItem glyph="⇄" label="Supply & Demand" /><NavItem glyph="⌁" label="Forecast" active /></View>
    </View>
    <DateCalendarModal visible={dateModal} selectedDate={scope === 'single' ? selectedDate : rangeTarget === 'start' ? rangeStart : rangeEnd} availableDates={activeDateSet} dateRange={{ start: activeDateList[0], end: activeDateList[activeDateList.length - 1] }} rangeStart={rangeStart} rangeEnd={rangeEnd} onClose={() => setDateModal(false)} onSelect={chooseDate} />
    <MonthPickerModal visible={monthModal} selectedMonth={monthPickerSelected} availableMonths={availableMonths} onClose={() => setMonthModal(false)} onSelect={chooseMonth} title={scope === 'ten' ? '10-Day Forecast Month' : 'Monthly Forecast Month'} />
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: C.page }, appShell: { flex: 1, width: '100%', maxWidth: 760, alignSelf: 'center', backgroundColor: C.page },
  scrollContent: { paddingHorizontal: 18, paddingTop: 12, paddingBottom: 22 }, header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  pageTitle: { color: C.ink, fontSize: 24, fontWeight: '800', letterSpacing: 0.2 }, headerSubtitle: { color: C.muted, fontSize: 12, marginTop: 4 }, headerActions: { flexDirection: 'row', alignItems: 'center', gap: 9 }, headerDate: { color: '#58677D', fontSize: 12, fontWeight: '600' },
  settingsButton: { width: 34, height: 34, borderRadius: 12, backgroundColor: C.card, borderWidth: 1, borderColor: C.border, alignItems: 'center', justifyContent: 'center' }, settingsGlyph: { color: '#66758B', fontSize: 19 },
  productSelectorBlock: { marginBottom: 2 }, selectorLabelRow: { marginBottom: 7 }, selectorLabel: { color: C.ink, fontSize: 11, fontWeight: '800', marginBottom: 7 }, indicatorOptions: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginBottom: 13 }, indicatorOption: { flex: 1, minWidth: '28%', paddingVertical: 10, paddingHorizontal: 9, borderRadius: 10, alignItems: 'center', backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: C.border }, indicatorOptionWide: { flexBasis: '47%', flexGrow: 1 }, indicatorOptionActive: { backgroundColor: '#F8EEE7', borderColor: '#8A5A3B' }, indicatorOptionText: { color: C.muted, fontSize: 11, fontWeight: '700', textAlign: 'center' }, indicatorOptionTextActive: { color: '#8A5A3B', fontWeight: '800' },
  scopeTabs: { flexDirection: 'row', backgroundColor: '#E9EEF6', borderRadius: 13, padding: 4, gap: 3, marginBottom: 14 }, scopeTab: { flex: 1, paddingVertical: 10, borderRadius: 10, alignItems: 'center', justifyContent: 'center' }, scopeTabActive: { backgroundColor: '#FFFFFF', shadowColor: '#263B59', shadowOpacity: 0.08, shadowRadius: 5, shadowOffset: { width: 0, height: 2 }, elevation: 1 }, scopeTabText: { color: '#7B8799', fontSize: 10, lineHeight: 13, fontWeight: '700', textAlign: 'center', flexWrap: 'wrap' }, scopeTabTextActive: { color: C.blue, fontWeight: '800' },
  dateTabs: { flexDirection: 'row', gap: 7, marginBottom: 16, alignItems: 'center' }, dateTab: { flex: 1, borderRadius: 11, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: C.border, paddingVertical: 11, alignItems: 'center' }, dateTabActive: { backgroundColor: C.blue, borderColor: C.blue }, dateTabText: { fontSize: 12, fontWeight: '700', color: '#728096' }, dateTabTextActive: { color: '#FFFFFF' },
  calendarButton: { width: 42, height: 40, borderRadius: 11, backgroundColor: C.card, borderWidth: 1, borderColor: C.border, alignItems: 'center', justifyContent: 'center' }, calendarGlyph: { color: C.blue, fontSize: 22, fontWeight: '700' },
  rangePickerRow: { flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 16 }, rangeDateButton: { flex: 1, backgroundColor: C.card, borderWidth: 1, borderColor: C.border, borderRadius: 12, paddingVertical: 8, paddingHorizontal: 10 }, rangeDateLabel: { color: '#97A2B1', fontSize: 10 }, rangeDateValue: { color: C.ink, fontSize: 12, fontWeight: '800', marginTop: 4 }, rangeArrow: { color: C.muted, fontSize: 12 },
  periodPickerRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 16 }, tenSegmentRow: { flexDirection: 'row', gap: 8, marginTop: -5, marginBottom: 14 }, tenSegmentButton: { flex: 1, paddingVertical: 10, borderRadius: 11, alignItems: 'center', backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: C.border }, tenSegmentButtonActive: { backgroundColor: C.blueSoft, borderColor: C.blue }, tenSegmentText: { color: C.muted, fontSize: 12, fontWeight: '700' }, tenSegmentTextActive: { color: C.blue, fontWeight: '800' }, periodArrow: { width: 38, height: 40, backgroundColor: C.card, borderWidth: 1, borderColor: C.border, borderRadius: 11, alignItems: 'center', justifyContent: 'center' }, periodCurrent: { flex: 1, backgroundColor: C.card, borderWidth: 1, borderColor: C.border, borderRadius: 12, paddingVertical: 7, alignItems: 'center' }, periodCurrentTitle: { color: C.ink, fontSize: 12, fontWeight: '800' }, periodCurrentSub: { color: C.muted, fontSize: 10, marginTop: 3 },
  heroCard: { backgroundColor: C.card, borderRadius: 20, paddingHorizontal: 20, paddingVertical: 18, borderWidth: 1, borderColor: C.border, shadowColor: '#253B5B', shadowOpacity: 0.045, shadowRadius: 12, shadowOffset: { width: 0, height: 5 }, elevation: 1 }, heroEyebrow: { color: C.muted, fontSize: 13, fontWeight: '600' }, heroValueRow: { flexDirection: 'row', alignItems: 'baseline', marginTop: 4 }, heroValue: { color: C.ink, fontSize: 43, fontWeight: '800', letterSpacing: -1.2, fontVariant: ['tabular-nums'] }, heroUnit: { color: '#6F7E91', fontSize: 14, fontWeight: '600', marginLeft: 8 }, heroMetaRow: { flexDirection: 'row', alignItems: 'center', marginTop: 9 }, metaPill: { backgroundColor: C.blueSoft, borderRadius: 20, paddingHorizontal: 10, paddingVertical: 5 }, metaPillText: { color: C.blue, fontSize: 11, fontWeight: '700' }, heroMeta: { color: '#929EAE', fontSize: 11, marginLeft: 9, flexShrink: 1 },
  sectionHeadingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 20, marginBottom: 10 }, sectionHeadingRowCompact: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 20, marginBottom: 10 }, sectionTitle: { color: C.ink, fontSize: 15, fontWeight: '800' }, sectionSubtitle: { color: '#99A4B3', fontSize: 11, marginTop: 4 }, legendPill: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: C.border, borderRadius: 14, paddingHorizontal: 9, paddingVertical: 6 }, legendLine: { width: 14, height: 3, borderRadius: 2, backgroundColor: C.blue, marginRight: 6 }, legendText: { color: '#718096', fontSize: 10, fontWeight: '600' },
  chartCard: { backgroundColor: C.card, borderRadius: 18, paddingTop: 12, paddingHorizontal: 8, paddingBottom: 10, borderWidth: 1, borderColor: C.border, shadowColor: '#253B5B', shadowOpacity: 0.035, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 1 }, chartHintRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center', paddingTop: 2, paddingBottom: 1 }, chartHint: { color: '#9AA5B4', fontSize: 10 }, chartHintDivider: { color: '#B6C0CC', marginHorizontal: 7, fontSize: 10 },
  metricsGrid: { flexDirection: 'row', gap: 9 }, metricCard: { flex: 1, backgroundColor: C.card, borderRadius: 15, borderWidth: 1, borderColor: C.border, paddingHorizontal: 11, paddingVertical: 13, minWidth: 0 }, metricDot: { width: 6, height: 6, borderRadius: 4, marginBottom: 8 }, metricLabel: { color: '#8A97A9', fontSize: 10, lineHeight: 13, fontWeight: '600', flexWrap: 'wrap' }, metricValue: { color: C.ink, fontSize: 20, fontWeight: '800', marginTop: 5, fontVariant: ['tabular-nums'] }, metricDetail: { color: '#99A4B2', fontSize: 9, marginTop: 5 },
  dailyCard: { backgroundColor: C.card, borderRadius: 16, borderWidth: 1, borderColor: C.border, paddingHorizontal: 14, paddingVertical: 6 }, comparisonScroll: { maxHeight: 310 }, dailyItem: { paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: '#F0F3F7' }, dailyTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }, dailyDate: { color: '#728096', fontSize: 11, fontWeight: '600' }, dailyDateActive: { color: C.blue, fontWeight: '800' }, dailyPrice: { color: '#526177', fontSize: 12, fontWeight: '800', fontVariant: ['tabular-nums'] }, dailyPriceActive: { color: C.blue }, dailyTrack: { height: 5, borderRadius: 6, backgroundColor: '#F0F3F8', overflow: 'hidden' }, dailyBar: { height: 5, borderRadius: 6, backgroundColor: '#AFC8FA' }, dailyBarActive: { backgroundColor: C.blue },
  analysisPanel: { backgroundColor: C.card, borderRadius: 16, borderWidth: 1, borderColor: C.border, marginTop: 14, overflow: 'hidden' }, analysisPanelHeader: { minHeight: 68, paddingHorizontal: 15, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, analysisHeaderText: { flex: 1 }, analysisTitle: { color: C.ink, fontSize: 13, lineHeight: 17, fontWeight: '800', flexShrink: 1 }, analysisSubtitle: { color: C.muted, fontSize: 10, marginTop: 4 }, analysisChevron: { color: C.muted, fontSize: 22, paddingHorizontal: 6 }, analysisPanelBody: { paddingHorizontal: 13, paddingBottom: 14, borderTopWidth: 1, borderTopColor: C.border }, analysisCategoryRow: { flexDirection: 'row', gap: 7, marginTop: 12, marginBottom: 12 }, analysisCategory: { flex: 1, paddingVertical: 8, borderRadius: 9, backgroundColor: '#F3F6FB', alignItems: 'center' }, analysisCategoryActive: { backgroundColor: C.blueSoft, borderWidth: 1, borderColor: C.blue }, analysisCategoryText: { color: C.muted, fontSize: 9, lineHeight: 12, fontWeight: '700', textAlign: 'center', flexWrap: 'wrap' }, analysisCategoryTextActive: { color: C.blue }, analysisMetricRow: { flexDirection: 'row', gap: 9, marginBottom: 12 }, analysisMetric: { flex: 1, backgroundColor: '#F7F9FC', borderRadius: 12, padding: 11 }, analysisMetricLabel: { color: C.muted, fontSize: 9, lineHeight: 12, flexWrap: 'wrap' }, analysisMetricValue: { color: C.ink, fontSize: 18, fontWeight: '800', marginTop: 5 }, analysisMetricUnit: { color: '#99A4B3', fontSize: 9, marginTop: 2 }, analysisChartTitle: { color: C.ink, fontSize: 12, fontWeight: '800', marginTop: 12, marginBottom: 7 }, analysisEmpty: { color: C.muted, fontSize: 11, paddingHorizontal: 15, paddingBottom: 14 }, spreadRatioRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 5, marginBottom: 4 }, spreadRatioText: { color: C.muted, fontSize: 9, fontWeight: '700' },
  footerNote: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: 18 }, footerDot: { width: 5, height: 5, borderRadius: 4, backgroundColor: '#A8B4C3', marginRight: 7 }, footerText: { color: '#7D899B', fontSize: 10 }, demoNote: { color: '#ADB6C2', fontSize: 9, textAlign: 'center', marginTop: 7 }, bottomNav: { height: 62, backgroundColor: '#FFFFFF', borderTopWidth: 1, borderTopColor: C.border, flexDirection: 'row', justifyContent: 'space-around', alignItems: 'center', paddingBottom: 3 }, navItem: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2 }, navGlyph: { color: '#9CA8B7', fontSize: 20, lineHeight: 22 }, navGlyphActive: { color: C.blue }, navLabel: { color: '#9CA8B7', fontSize: 9, fontWeight: '600', textAlign: 'center', flexShrink: 1 }, navLabelActive: { color: C.blue, fontWeight: '800' },
  modalRoot: { flex: 1, justifyContent: 'flex-start', alignItems: 'center', paddingTop: 155 }, modalBackdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(18, 32, 52, 0.22)' }, calendarCard: { width: '90%', maxWidth: 390, backgroundColor: '#FFFFFF', borderRadius: 20, padding: 17, borderWidth: 1, borderColor: '#E5E9ED', shadowColor: '#17243A', shadowOpacity: 0.16, shadowRadius: 22, shadowOffset: { width: 0, height: 10 }, elevation: 12 }, calendarHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }, calendarNavGroup: { flexDirection: 'row', alignItems: 'center', gap: 8 }, calendarNavButton: { width: 26, height: 30, alignItems: 'center', justifyContent: 'center', borderRadius: 8 }, calendarNavText: { fontSize: 22, color: '#526775', lineHeight: 26, fontWeight: '400' }, monthTitle: { fontSize: 16, fontWeight: '700', color: '#435B69', letterSpacing: 0.5 }, calendarSearchRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 }, calendarSearchInput: { flex: 1, height: 40, borderWidth: 1, borderColor: '#E1E7ED', borderRadius: 10, paddingHorizontal: 11, color: C.ink, fontSize: 12, backgroundColor: '#FFFFFF' }, calendarSearchButton: { height: 40, minWidth: 62, paddingHorizontal: 13, borderRadius: 10, backgroundColor: '#0865CF', alignItems: 'center', justifyContent: 'center' }, calendarSearchButtonText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' }, calendarSearchMessage: { color: '#718096', fontSize: 10, marginTop: -4, marginBottom: 8, paddingHorizontal: 3 }, weekdayRow: { flexDirection: 'row', marginBottom: 7, borderBottomWidth: 1, borderBottomColor: '#D9E0E3', paddingBottom: 7 }, weekdayText: { width: '14.2857%', textAlign: 'center', color: '#526775', fontSize: 12, fontWeight: '600', paddingVertical: 5 }, calendarGrid: { flexDirection: 'row', flexWrap: 'wrap' }, calendarCell: { width: '14.2857%', height: 43, alignItems: 'center', justifyContent: 'center' }, calendarDayBubble: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' }, calendarDayText: { color: '#435B69', fontSize: 13, fontWeight: '500' }, calendarOutsideText: { color: '#AAB7BE' }, calendarDisabledText: { color: '#AAB7BE' }, calendarDaySelected: { backgroundColor: '#0865CF' }, calendarDaySelectedText: { color: '#FFFFFF', fontWeight: '500' }, calendarDayInRange: { backgroundColor: '#EAF2FF' }, calendarTodayText: { color: '#0865CF', fontWeight: '600' }, unavailableTooltip: { color: '#718096', fontSize: 11, textAlign: 'center', marginTop: 7, backgroundColor: '#F3F6FB', paddingVertical: 6, borderRadius: 8 }, monthGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8 }, monthCell: { width: '30%', paddingVertical: 13, borderRadius: 11, backgroundColor: '#F3F6FB', alignItems: 'center' }, monthCellDisabled: { backgroundColor: '#F7F8FA' }, monthCellText: { color: C.ink, fontSize: 13, fontWeight: '700' }, monthCellTextDisabled: { color: '#C8CFD9' },
  analysisLegendRow: { flexDirection: 'row', justifyContent: 'flex-end', gap: 14, marginBottom: 8 }, analysisLegendText: { fontSize: 11, fontWeight: '700' }, loadDataRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#EEF1F5', gap: 8 }, loadDataName: { color: C.ink, fontSize: 12, fontWeight: '700', flex: 1, flexShrink: 1, minWidth: 0 }, loadDataValue: { color: C.ink, fontSize: 11, fontWeight: '700' }, loadDataDelta: { color: C.muted, fontSize: 10, minWidth: 64, textAlign: 'right' },
  loadingPanel: { minHeight: 380, backgroundColor: '#FFFFFF', borderRadius: 18, borderWidth: 1, borderColor: C.border, alignItems: 'center', justifyContent: 'center', padding: 22, gap: 14 }, loadingText: { color: C.muted, fontSize: 12, fontWeight: '600' }, skeletonWide: { width: '82%', height: 78, borderRadius: 14, backgroundColor: '#EEF2F7', marginTop: 12 }, skeletonRow: { flexDirection: 'row', width: '100%', gap: 8 }, skeletonSmall: { flex: 1, height: 68, borderRadius: 12, backgroundColor: '#F1F4F8' },
});
