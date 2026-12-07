// 供需页（负责人：M2）—— 六条曲线 + 峰谷 / 负荷率 / 新能源占比
import React, { useEffect, useState } from 'react';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';
import LineChart from '../components/LineChart';
import { fetchSupplyOverview, today } from '../api/endpoints';
import { appConfig } from '../theme';

const { colors, radius } = appConfig;

const SERIES = [
  { key: 'load', label: '负荷+联络线', color: colors.primary },
  { key: 'wind', label: '风电', color: colors.good },
  { key: 'solar', label: '光伏', color: '#E8B04B' },
  { key: 'hydro', label: '水电', color: '#4B9BE8' },
  { key: 'nonMarketFire', label: '非市场化火电', color: colors.bad },
  { key: 'bidSpace', label: '竞价空间', color: '#9B7BE8' },
];

export default function SupplyScreen() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [active, setActive] = useState(SERIES[0].key);

  useEffect(() => {
    fetchSupplyOverview(today())
      .then(setData)
      .catch((e) => setError(e.message));
  }, []);

  if (error) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', backgroundColor: colors.bg, padding: 20 }}>
        <Text style={{ color: colors.bad, marginBottom: 6 }}>读取失败</Text>
        <Text style={{ color: colors.muted, fontSize: 12 }}>{error}</Text>
      </View>
    );
  }
  if (!data) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', backgroundColor: colors.bg, padding: 20 }}>
        <Text style={{ color: colors.muted }}>正在读取供需曲线…</Text>
      </View>
    );
  }

  const current = SERIES.find((s) => s.key === active);

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ padding: 16 }}>
      <Text style={{ color: colors.text, fontSize: 22, fontWeight: '700' }}>供需平衡</Text>
      <Text style={{ color: colors.muted, fontSize: 12, marginBottom: 12 }}>
        {data.date} · {data.points} 点 · 单位 {data.unit}
      </Text>

      <View style={{ backgroundColor: colors.card, borderRadius: radius, padding: 14, marginBottom: 12 }}>
        <Text style={{ color: colors.text, fontSize: 15, fontWeight: '600', marginBottom: 6 }}>
          {current.label} · 峰 {Math.max(...data.series[active]).toFixed(0)} MW
        </Text>
        <LineChart
          data={data.series[active].map((y, i) => ({ x: i + 1, y }))}
          height={170}
          color={current.color}
        />
      </View>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginBottom: 8 }}>
        {SERIES.map((s) => (
          <TouchableOpacity
            key={s.key}
            onPress={() => setActive(s.key)}
            style={{ paddingVertical: 6, paddingHorizontal: 10, borderRadius: radius, marginRight: 6,
                     marginBottom: 6, borderWidth: 1, borderColor: colors.border,
                     backgroundColor: active === s.key ? s.color : colors.card }}
          >
            <Text style={{ color: active === s.key ? '#fff' : colors.text, fontSize: 12 }}>{s.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <View style={{ flexDirection: 'row', marginBottom: 14 }}>
        <Stat label="峰负荷 MW" value={data.stats.loadPeak.toFixed(0)} />
        <Stat label="谷负荷 MW" value={data.stats.loadValley.toFixed(0)} />
        <Stat label="负荷率" value={data.stats.loadRate.toFixed(2)} />
        <Stat label="新能源占比" value={`${data.stats.renewShare}%`} />
      </View>

      {data.monthly && data.monthly.peakLoadMW ? (
        <View style={{ backgroundColor: colors.card, borderRadius: radius, padding: 14 }}>
          <Text style={{ color: colors.text, fontSize: 14, fontWeight: '600', marginBottom: 6 }}>当月统计</Text>
          <Row label="月度峰负荷" value={`${data.monthly.peakLoadMW} MW`} />
          <Row label="月度谷负荷" value={`${data.monthly.valleyLoadMW} MW`} />
          <Row label="新能源电量占比" value={`${data.monthly.renewShare} %`} />
          <Row label="平均竞价空间" value={`${data.monthly.avgSpaceMW} MW`} />
        </View>
      ) : null}
    </ScrollView>
  );
}

function Stat({ label, value }) {
  return (
    <View style={{ flex: 1 }}>
      <Text style={{ color: colors.text, fontSize: 15, fontWeight: '600' }}>{value}</Text>
      <Text style={{ color: colors.muted, fontSize: 10 }}>{label}</Text>
    </View>
  );
}

function Row({ label, value }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 }}>
      <Text style={{ color: colors.muted, fontSize: 12 }}>{label}</Text>
      <Text style={{ color: colors.text, fontSize: 12 }}>{value}</Text>
    </View>
  );
}
