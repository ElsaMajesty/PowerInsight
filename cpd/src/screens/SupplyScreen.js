// Supply page: load and renewables, clearing space, congestion ranking, weather, load deviation.
import React, { useMemo, useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import { fetchCongestion, fetchLoad, fetchSupply, fetchWeather } from '../api/data';
import useApi from '../hooks/useApi';
import { useApp } from '../context/AppContext';
import LineChart from '../components/LineChart';
import Segmented from '../components/Segmented';
import { useMarketWindow } from '../utils/marketClock';
import DateField from '../components/DateField';
import { Card, Row, Kpi, KpiRow } from '../components/Card';
import { Screen, PageHeader, Loading, ErrorState, Banner } from '../components/ScreenState';
import { appConfig, seriesColors } from '../theme';
import { sectionName, cityName, regionName, industryName, dataTypeName } from '../utils/enums';
import { num } from '../utils/format';

const { colors, spacing, fontSize } = appConfig;

const DATA_TYPE = [
  { key: 'Day-ahead', label: 'Day-ahead' },
  { key: 'Real-time', label: 'Real-time' },
];

const ELEMENTS = [
  { key: 'temperature', label: 'Air temp' },
  { key: 'windSpeed', label: 'Wind speed' },
  { key: 'irradiance', label: 'Irradiance' },
  { key: 'humidity', label: 'Humidity' },
  { key: 'precipitationProb', label: 'Rain prob.' },
];

const SERIES_META = {
  load: { label: 'Load', color: seriesColors.load },
  wind: { label: 'Wind', color: seriesColors.wind },
  solar: { label: 'Solar', color: seriesColors.solar },
  hydro: { label: 'Hydro', color: seriesColors.hydro },
  nonMarketFire: { label: 'Non-market thermal', color: seriesColors.nonMarketFire },
};

export default function SupplyScreen() {
  const { date: dashboardDate, availableDates } = useApp();
  const [selectedDate, setDate] = useState('');
  const window = useMarketWindow(availableDates);
  const requestedDate = selectedDate || dashboardDate;
  const date = window.includes(requestedDate) ? requestedDate : window.dates.at(-1) || requestedDate;
  const fullDay = window.complete(date);
  const [dataType, setDataType] = useState('Day-ahead');
  const [element, setElement] = useState('temperature');

  const supply = useApi(() => fetchSupply(date, dataType, 96), [date, dataType], { clearOnLoad: true });
  const congestion = useApi(() => fetchCongestion(date), [date], { clearOnLoad: true });
  const weather = useApi(() => fetchWeather(date), [date], { clearOnLoad: true });
  const load = useApi(() => fetchLoad(date), [date], { clearOnLoad: true });

  const shownPoints = window.count(date);
  const times = (supply.data?.times || []).slice(0, shownPoints);
  const series = (supply.data && supply.data.series) || {};
  const stats = (supply.data && supply.data.stats) || null;

  const mainSeries = useMemo(
    () =>
      ['load', 'wind', 'solar', 'hydro', 'nonMarketFire']
        .filter((k) => Array.isArray(series[k]))
        .map((k) => ({
          key: k,
          label: SERIES_META[k].label,
          color: SERIES_META[k].color,
          data: series[k].slice(0, shownPoints),
        })),
    [series, shownPoints],
  );

  const spaceSeries = useMemo(
    () =>
      Array.isArray(series.clearingSpace)
        ? [{ key: 'space', label: 'Clearing space', color: seriesColors.bidSpace, data: series.clearingSpace.slice(0, shownPoints) }]
        : [],
    [series, shownPoints],
  );

  const weatherRows = useMemo(() => {
    const list = (weather.data && weather.data.cities) || [];
    return list.filter((c) => c.element === element).sort((a, b) => b.avg_value - a.avg_value);
  }, [weather.data, element]);

  const loadDay = (load.data && load.data.day) || null;
  const industries = (load.data && load.data.industries) || [];

  return (
    <Screen onRefresh={supply.refresh} refreshing={supply.refreshing}>
      <PageHeader
        title="Supply and demand"
        subtitle={`${date} · ${dataType} · ${shownPoints} pts · MW`}
        right={<DateField value={date} onChange={setDate} availableDates={window.dates} window={window} />}
      />

      {!supply.data && (supply.error ? <ErrorState error={supply.error} onRetry={supply.reload} /> : <Loading text="Loading supply and demand…" />)}
      {supply.error && supply.data ? (
        <Banner tone="warn" title="Refresh failed, showing the previous data">
          {supply.error.message}
        </Banner>
      ) : null}

      <Segmented options={DATA_TYPE} value={dataType} onChange={setDataType} />

      <Card title="Load and renewable output" subtitle={`Unit MW · ${times.length} pts`}>
        <LineChart series={mainSeries} labels={times} height={210} digits={0} zeroBased yUnit="MW" />
        {fullDay && <>
        <Row label="Peak load" value={`${num(stats && stats.load_peak, 0)} MW`} valueColor={colors.bad} />
        <Row label="Min load" value={`${num(stats && stats.load_valley, 0)} MW`} valueColor={colors.good} />
        <Row label="Average load" value={`${num(stats && stats.load_avg, 0)} MW`} />
        <Row label="Load factor" value={`${num((stats && stats.load_rate) * 100, 1)} %`} />
        <Row label="Renewable share" value={`${num(stats && stats.renew_share, 1)} %`} valueColor={colors.good} />
        </>}
      </Card>

      <Card title="Clearing space" subtitle="Load − non-market output − renewables: the space market units can compete for">
        <LineChart series={spaceSeries} labels={times} height={160} digits={0} zeroBased yUnit="MW" />
        {fullDay && <Row label="Average clearing space" value={`${num(stats && stats.space_avg, 0)} MW`} />}
      </Card>

      {congestion.data ? (
        <Card
          title="Congestion ranking"
          subtitle={fullDay && congestion.data.day ? `${congestion.data.day.blocked_sections} sections blocked · blocked energy ${num(
            congestion.data.day.total_block_mwh,
            1,
          )} MWh` : undefined}
        >
          {fullDay && congestion.data.sections.map((s) => (
            <Row
              key={s.section}
              label={sectionName(s.section)}
              value={`${s.block_count} pts · ${num(s.block_mwh, 1)} MWh`}
              valueColor={colors.warn}
            />
          ))}
          <LineChart
            series={[
              {
                key: 'spread',
                label: 'Section spread',
                color: colors.bad,
                data: congestion.data.curve.slice(0, shownPoints).map((p) => p.spread),
              },
            ]}
            labels={congestion.data.curve.slice(0, shownPoints).map((p) => p.time)}
            height={140}
            digits={1}
            zeroBased
            yUnit="CNY/MWh"
          />
        </Card>
      ) : null}

      {fullDay && <Card title="Weather" subtitle="10 cities · daily mean, high to low">
        <Segmented options={ELEMENTS} value={element} onChange={setElement} />
        {weatherRows.map((c) => (
          <Row
            key={c.city}
            label={`${regionName(c.region)} · ${cityName(c.city)}`}
            value={`mean ${num(c.avg_value, 1)} · ${num(c.min_value, 1)}~${num(c.max_value, 1)}`}
          />
        ))}
        {!weatherRows.length ? <Text style={styles.empty}>No weather data for this date</Text> : null}
      </Card>}

      {fullDay && loadDay ? (
        <Card
          title="Load forecast deviation"
          subtitle={`${loadDay.account_count} accounts · deviation ${num(loadDay.deviation_rate, 2)}%`}
        >
          <KpiRow>
            <Kpi label="Forecast MWh" value={num(loadDay.pred_mwh, 1)} unit="MWh" />
            <Kpi label="Actual MWh" value={num(loadDay.act_mwh, 1)} unit="MWh" color={colors.accent} />
          </KpiRow>
          <Row label="Deviation" value={`${num(loadDay.deviation, 1)} MWh`} />
          {industries.map((i) => (
            <Row
              key={i.industry}
              label={industryName(i.industry)}
              value={`${num(i.pred_mwh, 1)} / ${num(i.act_mwh, 1)} MWh · dev ${num(i.deviation_rate, 2)}%`}
              valueColor={i.deviation_rate > 5 ? colors.bad : colors.text}
            />
          ))}
        </Card>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  empty: { color: colors.muted, fontSize: fontSize.small, paddingVertical: spacing.lg },
});