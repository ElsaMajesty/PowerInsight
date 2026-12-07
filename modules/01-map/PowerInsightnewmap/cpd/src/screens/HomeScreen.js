// 首页：供需概览 + 设备卡（负责人：M1）
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { fetchDeviceStatus, fetchSummary } from '../api/endpoints';
import { appConfig } from '../theme';

const { colors, radius } = appConfig;

function Card({ title, children }) {
  return (
    <View style={{ backgroundColor: colors.card, borderRadius: radius, padding: 16, marginBottom: 12 }}>
      <Text style={{ color: colors.muted, fontSize: 12, marginBottom: 8 }}>{title}</Text>
      {children}
    </View>
  );
}

function Metric({ label, value, unit }) {
  return (
    <View style={{ flex: 1 }}>
      <Text style={{ color: colors.text, fontSize: 20, fontWeight: '600' }}>
        {value}
        <Text style={{ fontSize: 12, color: colors.muted }}> {unit}</Text>
      </Text>
      <Text style={{ color: colors.muted, fontSize: 11, marginTop: 2 }}>{label}</Text>
    </View>
  );
}

export default function HomeScreen() {
  const [summary, setSummary] = useState(null);
  const [device, setDevice] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    Promise.all([fetchSummary(), fetchDeviceStatus()])
      .then(([s, d]) => {
        setSummary(s);
        setDevice(d.device);
      })
      .catch((e) => setError(e.message));
  }, []);

  if (error) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', padding: 24, backgroundColor: colors.bg }}>
        <Text style={{ color: colors.bad }}>后端连接失败：{error}</Text>
        <Text style={{ color: colors.muted, marginTop: 8 }}>
          检查手机与电脑是否同一 Wi-Fi，以及 client.js 里的 BASE_URL。
        </Text>
      </View>
    );
  }

  if (!summary || !device) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', backgroundColor: colors.bg }}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, padding: 16 }}>
      <Text style={{ color: colors.text, fontSize: 22, fontWeight: '700' }}>PowerInsight</Text>
      <Text style={{ color: colors.muted, fontSize: 12, marginBottom: 16 }}>
        {summary.date} 陕西电力现货 · 储能智控
      </Text>

      <Card title="日前均价 (元/MWh)">
        <Text style={{ color: colors.text, fontSize: 32, fontWeight: '700' }}>
          {summary.priceAvg.toFixed(1)}
        </Text>
        <Text style={{ color: colors.muted, fontSize: 12, marginTop: 4 }}>
          最高 {summary.priceMax.toFixed(0)} / 最低 {summary.priceMin.toFixed(0)}
        </Text>
      </Card>

      <Card title="供需概览">
        <View style={{ flexDirection: 'row' }}>
          <Metric label="负荷峰值" value={summary.loadPeakMw.toFixed(0)} unit="MW" />
          <Metric label="风电" value={summary.windMw.toFixed(0)} unit="MW" />
          <Metric label="光伏" value={summary.solarMw.toFixed(0)} unit="MW" />
        </View>
      </Card>

      <Card title="设备状态">
        <View style={{ flexDirection: 'row' }}>
          <Metric label="电源" value={device.power === 'on' ? '开' : '关'} unit="" />
          <Metric label="模式" value={device.mode} unit="" />
          <Metric label="SOC" value={device.soc.toFixed(1)} unit="%" />
        </View>
        <Text style={{ color: colors.muted, fontSize: 11, marginTop: 10 }}>
          当前功率 {device.currentPowerKw.toFixed(1)} kW（负为充电）
        </Text>
      </Card>
    </View>
  );
}
