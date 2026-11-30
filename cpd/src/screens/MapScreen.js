// 地图页（负责人：M1）—— 节点电价 + 机组开机概况
import React, { useEffect, useState } from 'react';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';
import LineChart from '../components/LineChart';
import { fetchMapNodes, today } from '../api/endpoints';
import { appConfig } from '../theme';

const { colors, radius } = appConfig;

const priceColor = (p) => {
  if (p >= 400) return colors.bad;
  if (p >= 280) return colors.primary;
  return colors.good;
};

export default function MapScreen() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [selected, setSelected] = useState(null);
  const [onlyCongested, setOnlyCongested] = useState(false);

  useEffect(() => {
    fetchMapNodes(today())
      .then(setData)
      .catch((e) => setError(e.message));
  }, []);

  if (error) return <ErrorBlock text={error} />;
  if (!data) return <Loading text="正在读取节点电价…" />;

  const nodes = onlyCongested ? data.nodes.filter((n) => n.congested) : data.nodes;
  const shown = selected || nodes[0];

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ padding: 16 }}>
      <Text style={{ color: colors.text, fontSize: 22, fontWeight: '700' }}>节点电价分布</Text>
      <Text style={{ color: colors.muted, fontSize: 12, marginBottom: 12 }}>
        {data.date} · {data.area} · 共 {data.nodes.length} 个节点 · 单位 元/MWh
      </Text>

      <View style={{ flexDirection: 'row', marginBottom: 12 }}>
        <Stat label="统调机组" value={`${data.summary.unitCount ?? '-'} 台`} />
        <Stat label="装机容量" value={`${data.summary.capacityMw ?? '-'} MW`} />
        <Stat label="开机占比" value={`${data.summary.openRatio ?? '-'} %`} />
      </View>

      {shown && (
        <View style={{ backgroundColor: colors.card, borderRadius: radius, padding: 14, marginBottom: 12 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 }}>
            <Text style={{ color: colors.text, fontSize: 16, fontWeight: '600' }}>
              {shown.name} · {shown.voltage} kV
            </Text>
            <Text style={{ color: priceColor(shown.avgDa), fontSize: 16, fontWeight: '700' }}>
              {shown.avgDa}
            </Text>
          </View>
          <Text style={{ color: colors.muted, fontSize: 11, marginBottom: 8 }}>
            {shown.region} {shown.city} · 峰 {shown.maxPrice} / 谷 {shown.minPrice}
            {shown.congested ? ' · 阻塞' : ''}
          </Text>
          <LineChart data={shown.curve.map((y, i) => ({ x: i + 1, y }))} color={priceColor(shown.avgDa)} />
        </View>
      )}

      <TouchableOpacity
        onPress={() => setOnlyCongested((v) => !v)}
        style={{ alignSelf: 'flex-start', paddingVertical: 6, paddingHorizontal: 12, borderRadius: radius,
                 borderWidth: 1, borderColor: colors.border, marginBottom: 8 }}
      >
        <Text style={{ color: colors.text, fontSize: 12 }}>
          {onlyCongested ? '显示全部节点' : '只看阻塞节点'}
        </Text>
      </TouchableOpacity>

      {nodes.map((n) => (
        <TouchableOpacity
          key={n.name}
          onPress={() => setSelected(n)}
          style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
                   paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.border }}
        >
          <View>
            <Text style={{ color: colors.text, fontSize: 14 }}>{n.name}</Text>
            <Text style={{ color: colors.muted, fontSize: 11 }}>
              {n.region} · {n.voltage} kV{n.congested ? ' · 阻塞' : ''}
            </Text>
          </View>
          <Text style={{ color: priceColor(n.avgDa), fontSize: 14, fontWeight: '600' }}>{n.avgDa}</Text>
        </TouchableOpacity>
      ))}
    </ScrollView>
  );
}

function Stat({ label, value }) {
  return (
    <View style={{ flex: 1 }}>
      <Text style={{ color: colors.text, fontSize: 16, fontWeight: '600' }}>{value}</Text>
      <Text style={{ color: colors.muted, fontSize: 11 }}>{label}</Text>
    </View>
  );
}

function Loading({ text }) {
  return (
    <View style={{ flex: 1, justifyContent: 'center', backgroundColor: colors.bg, padding: 20 }}>
      <Text style={{ color: colors.muted }}>{text}</Text>
    </View>
  );
}

function ErrorBlock({ text }) {
  return (
    <View style={{ flex: 1, justifyContent: 'center', backgroundColor: colors.bg, padding: 20 }}>
      <Text style={{ color: colors.bad, marginBottom: 6 }}>读取失败</Text>
      <Text style={{ color: colors.muted, fontSize: 12 }}>{text}</Text>
    </View>
  );
}
