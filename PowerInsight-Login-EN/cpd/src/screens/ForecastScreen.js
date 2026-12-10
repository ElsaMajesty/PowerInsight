// 电价预测页（负责人：M4）
import React, { useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { fetchForecast } from '../api/endpoints';
import LineChart from '../components/LineChart';
import { appConfig } from '../theme';

const { colors, radius } = appConfig;

export default function ForecastScreen() {
  const [rows, setRows] = useState([]);
  const [error, setError] = useState(null);

  useEffect(() => {
    fetchForecast(1, 96)
      .then((r) => setRows(r.series))
      .catch((e) => setError(e.message));
  }, []);

  const yhat = rows.map((r) => ({ x: r.point, y: r.yhat }));
  const lower = rows.map((r) => ({ x: r.point, y: r.lower }));
  const upper = rows.map((r) => ({ x: r.point, y: r.upper }));

  const cheapSlots = rows.filter((r) => r.yhat < 300).slice(0, 8);

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ padding: 16 }}>
      <Text style={{ color: colors.text, fontSize: 22, fontWeight: '700' }}>电价预测</Text>
      <Text style={{ color: colors.muted, fontSize: 12, marginBottom: 16 }}>
        LightGBM · 96 点 · 含 90%~110% 置信区间
      </Text>

      {error && <Text style={{ color: colors.bad }}>{error}</Text>}

      <View style={{ backgroundColor: colors.card, borderRadius: radius, padding: 12 }}>
        {rows.length > 0 && (
          <View>
            <LineChart data={upper} height={170} color={colors.border} />
            <LineChart data={yhat} height={170} color={colors.primary} />
            <LineChart data={lower} height={70} color={colors.muted} />
          </View>
        )}
      </View>

      <View style={{ backgroundColor: colors.card, borderRadius: radius, padding: 16, marginTop: 12 }}>
        <Text style={{ color: colors.muted, fontSize: 12, marginBottom: 6 }}>低价时段（预测 &lt; 300 元/MWh）</Text>
        <Text style={{ color: colors.text, fontSize: 14, lineHeight: 22 }}>
          {cheapSlots.map((r) => r.time).join('  ') || '—'}
        </Text>
        <Text style={{ color: colors.muted, fontSize: 11, marginTop: 8 }}>
          建议在这些时段开启充电模式
        </Text>
      </View>
    </ScrollView>
  );
}
