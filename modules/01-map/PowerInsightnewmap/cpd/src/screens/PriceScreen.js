// 电价 96 点曲线（负责人：M2）
import React, { useEffect, useMemo, useState } from 'react';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { fetchPriceSeries, today } from '../api/endpoints';
import LineChart from '../components/LineChart';
import { appConfig } from '../theme';

const { colors, radius } = appConfig;

export default function PriceScreen() {
  const [priceType, setPriceType] = useState('da');
  const [series, setSeries] = useState([]);
  const [error, setError] = useState(null);

  useEffect(() => {
    setError(null);
    fetchPriceSeries(today(), priceType, 96)
      .then((r) => setSeries(r.series))
      .catch((e) => setError(e.message));
  }, [priceType]);

  const stats = useMemo(() => {
    if (!series.length) return null;
    const vals = series.map((s) => s.price);
    const max = Math.max(...vals);
    const min = Math.min(...vals);
    const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
    const peak = series.find((s) => s.price === max);
    const valley = series.find((s) => s.price === min);
    return { max, min, avg, peak, valley };
  }, [series]);

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ padding: 16 }}>
      <Text style={{ color: colors.text, fontSize: 22, fontWeight: '700', marginBottom: 12 }}>电价 96 点</Text>

      <View style={{ flexDirection: 'row', marginBottom: 16 }}>
        {['da', 'rt'].map((t) => (
          <TouchableOpacity
            key={t}
            onPress={() => setPriceType(t)}
            style={{
              paddingVertical: 8,
              paddingHorizontal: 18,
              borderRadius: radius,
              marginRight: 10,
              backgroundColor: priceType === t ? colors.primary : colors.card,
            }}
          >
            <Text style={{ color: priceType === t ? '#fff' : colors.muted }}>
              {t === 'da' ? '日前' : '实时'}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {error && <Text style={{ color: colors.bad }}>{error}</Text>}

      <View style={{ backgroundColor: colors.card, borderRadius: radius, padding: 12 }}>
        {series.length > 0 && (
          <LineChart data={series.map((s) => ({ x: s.point, y: s.price }))} height={180} />
        )}
      </View>

      {stats && (
        <View style={{ backgroundColor: colors.card, borderRadius: radius, padding: 16, marginTop: 12 }}>
          <Row label="均价" value={`${stats.avg.toFixed(1)} 元/MWh`} />
          <Row label="最高" value={`${stats.max.toFixed(1)} @ ${stats.peak.time}`} />
          <Row label="最低" value={`${stats.min.toFixed(1)} @ ${stats.valley.time}`} />
          <Row label="峰谷差" value={`${(stats.max - stats.min).toFixed(1)} 元/MWh`} />
        </View>
      )}
    </ScrollView>
  );
}

function Row({ label, value }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6 }}>
      <Text style={{ color: colors.muted, fontSize: 13 }}>{label}</Text>
      <Text style={{ color: colors.text, fontSize: 13, fontWeight: '600' }}>{value}</Text>
    </View>
  );
}
