import GlassControl from '../components/GlassControl';
import GlassSurface from '../components/GlassSurface';
import DateField from '../components/DateField';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator, Linking, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput,
  View, useWindowDimensions,
} from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import WeatherMap from '../components/WeatherMap';
import { fetchWeather, layerValue, shaanxiCities, weatherLayers, weatherPlaces, windHeights } from '../api/weather';
import { appConfig } from '../theme';
const { colors, radius } = appConfig;

const empty = {};
const timeLabel = (time) => time.slice(11, 16);
const dayLabel = (date) => new Date(date + 'T12:00:00Z')
  .toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const shortNumber = (value) => value.toLocaleString('en-US', { maximumFractionDigits: 1 });
const formatReading = (value, field) => value === null ? '—' : shortNumber(value) + ' ' + field.unit;
const placeQuery = (text) => text.toLowerCase().replace(/[^a-z0-9]/g, '');
const cityIds = new Set(shaanxiCities.map(({ id }) => id));
const searchablePlaces = [...weatherPlaces].sort((a, b) => a.name.localeCompare(b.name));

function useForecast(places, revision) {
  const [result, setResult] = useState({});
  useEffect(() => {
    if (!places.length) return;
    const controller = new AbortController();
    let active = true;
    const fail = (error) => {
      if (active) setResult(previous => ({
        places, revision, error, data: previous.places === places ? previous.data : undefined,
      }));
    };
    const timeout = setTimeout(() => {
      controller.abort();
      fail('The forecast request timed out. Try refreshing.');
    }, 15000);
    fetchWeather(places, controller.signal)
      .then(data => { if (active) setResult({ places, revision, data }); })
      .catch(error => {
        if (!controller.signal.aborted) fail(error.message.startsWith('Open-Meteo') ? error.message
          : 'Could not reach Open-Meteo. Check your connection and refresh.');
      })
      .finally(() => clearTimeout(timeout));
    return () => { active = false; clearTimeout(timeout); controller.abort(); };
  }, [places, revision]);
  if (result.places !== places) return {};
  return result.revision === revision ? result : { data: result.data };
}

function Button({ label, onPress, active, disabled, accessibilityLabel = label }) {
  return (
    <GlassControl accessibilityRole="button" accessibilityLabel={accessibilityLabel}
      accessibilityState={{ selected: active, disabled }} disabled={disabled} onPress={onPress}
      style={[styles.button, active && styles.buttonActive, disabled && styles.disabled]}>
      <GlassSurface radius={18} tinted={active} />
      <Text style={[styles.buttonText, active && styles.buttonTextActive]}>{label}</Text>
    </GlassControl>
  );
}

function LocationPicker({ place, onSelect, onClose }) {
  const [query, setQuery] = useState('');
  const matches = searchablePlaces.filter(item => placeQuery(item.name + ' ' + item.city).includes(placeQuery(query)));
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.dialog} accessibilityViewIsModal>
          <View style={styles.between}>
            <Text style={styles.sectionTitle}>Find a city or county</Text>
            <Button label="Close" onPress={onClose} />
          </View>
          <TextInput accessibilityLabel="Search locations" placeholder="Search by English name"
            placeholderTextColor={colors.muted} style={styles.input} value={query} onChangeText={setQuery}
            autoCapitalize="none" autoCorrect={false} />
          <ScrollView keyboardShouldPersistTaps="handled" style={{ maxHeight: 350 }}>
            {matches.map(item => (
              <Pressable key={item.id} accessibilityRole="button" accessibilityLabel={'Select ' + item.name}
                accessibilityState={{ selected: item.id === place.id }} style={styles.locationRow}
                onPress={() => onSelect(item)}>
                <Text style={styles.label}>{item.name}</Text>
                <Text style={styles.muted}>{item.name === item.city ? 'City' : item.city}</Text>
              </Pressable>
            ))}
            {!matches.length && <Text style={styles.muted}>No locations match this search.</Text>}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

function Legend({ field }) {
  return (
    <View style={styles.legend}>
      <View style={styles.between}>
        <Text style={styles.label}>{field.label}</Text>
        <Text style={styles.muted}>{field.unit}</Text>
      </View>
      <Svg width="100%" height={8}>
        <Defs>
          <LinearGradient id="weather-legend" x1="0%" y1="0%" x2="100%" y2="0%">
            {field.colors.map((color, index) =>
              <Stop key={color} offset={index / (field.colors.length - 1)} stopColor={color} />)}
          </LinearGradient>
        </Defs>
        <Rect width="100%" height={8} rx={4} fill="url(#weather-legend)" />
      </Svg>
      <View style={styles.between}>
        {field.ticks.map(tick => <Text key={tick} style={styles.muted}>{shortNumber(tick)}</Text>)}
      </View>
    </View>
  );
}

function HourSlider({ times, index, onChange, onDrag }) {
  const [width, setWidth] = useState(1);
  const end = times.length - 1;
  const percent = index / Math.max(1, end) * 100;
  const update = (x) => onChange(Math.round(Math.max(0, Math.min(1, (x - 10) / Math.max(1, width - 20))) * end));

  if (Platform.OS === 'web') return React.createElement('input', {
    type: 'range', min: 0, max: end, step: 1, value: index, disabled: end < 1,
    'aria-label': 'Forecast hour', 'aria-valuetext': timeLabel(times[index]),
    onChange: event => onChange(Number(event.target.value)),
    style: { width: '100%', minHeight: 28, margin: 0, accentColor: colors.primary },
  });
  return (
    <View accessibilityRole="adjustable" accessibilityLabel="Forecast hour"
      accessibilityValue={{ min: 0, max: end, now: index, text: timeLabel(times[index]) }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={event => onChange(Math.max(0, Math.min(end, index +
        (event.nativeEvent.actionName === 'increment' ? 1 : -1))))}
      onLayout={event => setWidth(event.nativeEvent.layout.width)}
      onStartShouldSetResponder={() => end > 0} onResponderTerminationRequest={() => false}
      onResponderGrant={event => { onDrag(true); update(event.nativeEvent.locationX); }}
      onResponderMove={event => update(event.nativeEvent.locationX)}
      onResponderRelease={() => onDrag(false)} onResponderTerminate={() => onDrag(false)}
      style={styles.slider}>
      <View pointerEvents="none" style={styles.track}>
        <View style={[styles.trackFill, { width: percent + '%' }]} />
        <View style={[styles.thumb, { left: percent + '%' }]} />
      </View>
    </View>
  );
}

export default function WeatherScreen() {
  const [revision, setRevision] = useState(0);
  const [date, setDate] = useState('');
  const [hour, setHour] = useState('');
  const [field, setField] = useState(weatherLayers[0]);
  const [place, setPlace] = useState(shaanxiCities[0]);
  const [windHeight, setWindHeight] = useState(80);
  const [more, setMore] = useState(false);
  const [showLocations, setShowLocations] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [loop, setLoop] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [dragging, setDragging] = useState(false);
  const { width, height } = useWindowDimensions();
  const wide = width >= 820;
  const focused = useIsFocused();

  const region = useForecast(shaanxiCities, revision);
  const localPlaces = useMemo(() => cityIds.has(place.id) ? [] : [place], [place]);
  const local = useForecast(localPlaces, revision);
  const series = region.data || empty;
  const hours = series[shaanxiCities[0].id]?.hourly.time;
  const dates = useMemo(() => [...new Set(hours?.map(time => time.slice(0, 10)))], [hours]);
  const selectedDate = dates.includes(date) ? date : dates[0];
  const times = useMemo(() => hours?.filter(time => time.startsWith(selectedDate)) || [], [hours, selectedDate]);
  const match = times.findIndex(time => timeLabel(time) === hour);
  const index = match >= 0 ? match : 0;
  const time = times[index];

  const localSeries = series[place.id] || local.data?.[place.id];
  const value = layerValue(localSeries, field, time, windHeight);

  useEffect(() => {
    if (!playing || !focused || times.length < 2) return;
    const timer = setTimeout(() => {
      if (index < times.length - 1) setHour(timeLabel(times[index + 1]));
      else if (loop) setHour(timeLabel(times[0]));
      else setPlaying(false);
    }, 1000 / speed);
    return () => clearTimeout(timer);
  }, [playing, focused, times, index, loop, speed]);

  const goTo = (next) => {
    setPlaying(false);
    setHour(timeLabel(times[next]));
  };
  const choosePlace = (item) => { setPlace(item); setShowLocations(false); };
  const refresh = () => { setPlaying(false); setRevision(value => value + 1); };
  const changePlayback = () => {
    if (playing) setPlaying(false);
    else {
      if (index === times.length - 1) setHour(timeLabel(times[0]));
      setPlaying(true);
    }
  };
  const heightLabel = field.key === 'wind' ? ' · ' + windHeight + ' m above ground'
    : field.key === 'wind_gusts_10m' ? ' · 10 m above ground' : '';

  return (
    <View style={styles.screen}>
      <ScrollView scrollEnabled={!dragging} keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.content, wide && { paddingHorizontal: 24 }]}>
        <View style={styles.between}>
          <View>
            <Text accessibilityRole="header" style={styles.title}>Shaanxi Weather</Text>
          </View>
          <Button label="Refresh" onPress={refresh} disabled={!region.data && !region.error} />
        </View>

        <View style={styles.panel}>
          <View style={styles.between}>
            {dates.length > 0
              ? <DateField label="Forecast date" value={selectedDate} availableDates={dates}
                onChange={(value) => { setPlaying(false); setDate(value); }} />
              : <Text style={styles.sectionTitle}>Forecast date</Text>}
            <Button label={place.name + '  ·  Change location'} accessibilityLabel="Change location" onPress={() => setShowLocations(true)} />
          </View>
          {!!dates.length && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.flow}>
              {dates.map(value => <Button key={value} label={dayLabel(value)} accessibilityLabel={'Forecast date ' + value}
                active={value === selectedDate} onPress={() => { setPlaying(false); setDate(value); }} />)}
            </ScrollView>
          )}
          {!region.data && !region.error && <View style={styles.flow}>
            <ActivityIndicator color={colors.primary} /><Text style={styles.muted}>Loading forecast…</Text>
          </View>}
          {!!region.error && <Text accessibilityRole="alert" style={styles.error}>{region.error}</Text>}
        </View>

        <View style={[styles.workspace, wide && styles.wideWorkspace]}>
          <View style={[styles.panel, wide && styles.sidebar]}>
            <Text style={styles.sectionTitle}>Weather layers</Text>
            <View style={styles.flow}>
              {(more ? weatherLayers : weatherLayers.slice(0, 4)).map(item =>
                <Button key={item.key} label={item.label} active={field.key === item.key} onPress={() => setField(item)} />)}
              <Button label={more ? 'Fewer layers' : 'More layers'} onPress={() => {
                if (more && !weatherLayers.slice(0, 4).includes(field)) setField(weatherLayers[0]);
                setMore(!more);
              }} />
            </View>
            {field.key === 'wind' && <>
              <Text style={styles.label}>Wind height</Text>
              <View style={styles.flow}>{windHeights.map(value => <Button key={value} label={value + ' m'}
                active={windHeight === value} onPress={() => setWindHeight(value)} />)}</View>
            </>}
          </View>

          <View style={[styles.mapCard, wide && { flex: 1 }]}>
            <View style={[styles.between, styles.mapHeader]}>
              <View>
                <Text style={styles.sectionTitle}>{field.label}</Text>
                <Text style={styles.muted}>{time ? selectedDate + ' · ' + timeLabel(time) : 'Shaanxi Province'}{heightLabel}</Text>
              </View>
              <View style={styles.flow}>
                <Button label="−" accessibilityLabel="Zoom out" disabled={zoom <= 1} onPress={() => setZoom(value => value - 0.5)} />
                <Button label="+" accessibilityLabel="Zoom in" disabled={zoom >= 2.5} onPress={() => setZoom(value => value + 0.5)} />
                {zoom > 1 && <Button label="Reset" accessibilityLabel="Reset map zoom" onPress={() => setZoom(1)} />}
              </View>
            </View>
            {!!time && !shaanxiCities.some(city => layerValue(series[city.id], field, time, windHeight) !== null)
              && <Text style={[styles.muted, styles.mapHeader]}>No readings for this layer at the selected hour.</Text>}
            <WeatherMap series={series} field={field} time={time} windHeight={windHeight} place={place}
              onPlace={choosePlace} zoom={zoom} viewportHeight={wide ? Math.min(500, Math.max(320, height - 505)) : 345} />
            <Legend field={field} />
          </View>

          <View style={[styles.panel, wide && styles.readings]}>
            <Text style={styles.sectionTitle}>{place.name}</Text>
            <Text style={styles.muted}>{place.name === place.city ? 'City forecast' : place.city + ' · Local forecast'}</Text>
            <Text style={styles.value}>{formatReading(value, field)}</Text>
            <Text style={styles.muted}>{field.label}{heightLabel}</Text>
            {!!localPlaces.length && !localSeries && <Text style={local.error ? styles.error : styles.muted}>
              {local.error || 'Loading local forecast…'}
            </Text>}
            {weatherLayers.filter(item => item.key !== field.key).map(item => (
              <View key={item.key} style={styles.readingRow}>
                <Text style={styles.muted}>{item.label}</Text>
                <Text style={styles.label}>{formatReading(layerValue(localSeries, item, time, windHeight), item)}</Text>
              </View>
            ))}
          </View>
        </View>

        <View style={[styles.between, styles.footer]}>
          <Text style={[styles.muted, { flexShrink: 1 }]}>Map colors are estimated between 10 cities.</Text>
          <Pressable accessibilityRole="link" onPress={() => Linking.openURL('https://open-meteo.com/')}>
            <Text style={styles.link}>Weather data by Open-Meteo</Text>
          </Pressable>
        </View>
      </ScrollView>

      {!!time && <View style={styles.controls}>
        <View style={styles.between}>
          <View style={styles.flow}>
            <Button label="‹" accessibilityLabel="Previous forecast hour" disabled={index === 0} onPress={() => goTo(index - 1)} />
            <Button label={playing ? 'Pause' : 'Play'} active={playing} disabled={times.length < 2} onPress={changePlayback} />
            <Button label="›" accessibilityLabel="Next forecast hour" disabled={index === times.length - 1}
              onPress={() => goTo(index + 1)} />
            <Text style={styles.sectionTitle}>{timeLabel(time)}</Text>
          </View>
          <View style={styles.flow}>
            <Button label={speed + '×'} accessibilityLabel={'Playback speed ' + speed + 'x'}
              onPress={() => setSpeed(value => value === 1 ? 2 : value === 2 ? 4 : 1)} />
            <Button label="Loop" active={loop} onPress={() => setLoop(value => !value)} />
          </View>
        </View>
        <HourSlider index={index} times={times} onChange={goTo} onDrag={setDragging} />
        <View style={styles.between}>
          {[0, 6, 12, 18, times.length - 1].filter((n, i, list) => n < times.length && list.indexOf(n) === i)
            .map(n => <Text style={styles.muted} key={n}>{timeLabel(times[n])}</Text>)}
        </View>
      </View>}
      {showLocations && <LocationPicker place={place} onSelect={choosePlace} onClose={() => setShowLocations(false)} />}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: 14, gap: 14 },
  title: { color: colors.text, fontSize: 26, fontWeight: '800' },
  subtitle: { color: colors.muted, fontSize: 13, marginTop: 4 },
  sectionTitle: { color: colors.text, fontWeight: '700', fontSize: 16 },
  label: { color: colors.text, fontWeight: '600', fontSize: 13 },
  muted: { color: colors.muted, fontSize: 12 },
  error: { color: colors.bad, fontSize: 13 },
  link: { color: '#1D55C9', fontSize: 12, textDecorationLine: 'underline' },
  footer: { paddingHorizontal: 2, paddingVertical: 5 },
  panel: { backgroundColor: 'rgba(249,252,255,0.72)', borderRadius: radius, borderWidth: 1, borderColor: colors.border,
    padding: 12, gap: 10, minWidth: 0 },
  workspace: { gap: 12 },
  wideWorkspace: { flexDirection: 'row', alignItems: 'flex-start' },
  sidebar: { width: 174 },
  readings: { width: 178 },
  mapCard: { borderRadius: radius, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.bg,
    minWidth: 0, overflow: 'hidden' },
  mapHeader: { paddingHorizontal: 12, paddingVertical: 10 },
  flow: { flexDirection: 'row', gap: 6, alignItems: 'center', flexWrap: 'wrap' },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 },
  button: { paddingHorizontal: 10, minHeight: 36, borderRadius: 18, backgroundColor: colors.card,
    borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  buttonText: { color: colors.text, fontSize: 13 },
  buttonActive: { borderColor: colors.primary, backgroundColor: colors.primary },
  buttonTextActive: { color: '#FFFFFF', fontWeight: '700' },
  disabled: { opacity: 0.4 },
  legend: { paddingHorizontal: 12, paddingVertical: 10, gap: 6 },
  value: { color: '#1E55AE', fontSize: 24, fontWeight: '700' },
  readingRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    flexWrap: 'wrap', gap: 4, paddingTop: 8, borderTopWidth: 1, borderColor: colors.border },
  controls: { padding: 10, backgroundColor: colors.bg, borderTopWidth: 1, borderColor: colors.border },
  slider: { height: 30, justifyContent: 'center' },
  track: { height: 5, borderRadius: 3, marginHorizontal: 10, backgroundColor: colors.border },
  trackFill: { height: 5, borderRadius: 3, backgroundColor: colors.primary },
  thumb: { position: 'absolute', top: -5, marginLeft: -8, width: 16, height: 16,
    borderRadius: 8, backgroundColor: colors.primary },
  backdrop: { flex: 1, backgroundColor: '#18223099', padding: 16, alignItems: 'center', justifyContent: 'center' },
  dialog: { width: '100%', maxWidth: 430, maxHeight: '90%', gap: 12, padding: 15,
    borderRadius: radius, backgroundColor: colors.bg },
  input: { borderWidth: 1, borderColor: colors.border, borderRadius: 10, paddingHorizontal: 10,
    minHeight: 42, color: colors.text, backgroundColor: colors.card },
  locationRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: 8, minHeight: 42, borderBottomWidth: 1, borderColor: colors.border },
});
