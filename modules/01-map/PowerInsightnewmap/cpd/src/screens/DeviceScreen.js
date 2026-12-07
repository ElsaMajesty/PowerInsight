// 设备控制页（负责人：M3）—— 唯一发 POST 的页面，答辩重点
import React, { useEffect, useState } from 'react';
import { ScrollView, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { fetchCommandLog, fetchDeviceStatus, sendCommand } from '../api/endpoints';
import { appConfig } from '../theme';

const { colors, radius } = appConfig;
const MODES = [
  { key: 'charge', label: '充电' },
  { key: 'discharge', label: '放电' },
  { key: 'idle', label: '待机' },
  { key: 'auto', label: '自动' },
];

function Btn({ label, active, onPress, color = colors.primary }) {
  return (
    <TouchableOpacity
      onPress={onPress}
      style={{
        paddingVertical: 10,
        paddingHorizontal: 14,
        borderRadius: radius,
        marginRight: 8,
        marginBottom: 8,
        backgroundColor: active ? color : colors.card,
        borderWidth: 1,
        borderColor: colors.border,
      }}
    >
      <Text style={{ color: active ? '#fff' : colors.text, fontSize: 13 }}>{label}</Text>
    </TouchableOpacity>
  );
}

export default function DeviceScreen() {
  const [device, setDevice] = useState(null);
  const [logs, setLogs] = useState([]);
  const [msg, setMsg] = useState(null);
  const [loading, setLoading] = useState(false);
  const [low, setLow] = useState('200');
  const [high, setHigh] = useState('500');

  const refresh = () => {
    Promise.all([fetchDeviceStatus(), fetchCommandLog(10)])
      .then(([s, l]) => {
        setDevice(s.device);
        setLogs(l.logs);
      })
      .catch((e) => setMsg({ ok: false, text: e.message }));
  };

  useEffect(() => {
    refresh();
    const timer = setInterval(refresh, 5000);
    return () => clearInterval(timer);
  }, []);

  // 所有控制都走这里：POST → 后端改状态 → 返回新状态 → 直接刷新 UI
  const apply = (command, payload = {}) => {
    setLoading(true);
    setMsg(null);
    sendCommand(command, payload)
      .then((r) => {
        setDevice(r.device);
        setMsg({ ok: true, text: `指令 ${r.applied} 已生效` });
        return fetchCommandLog(10);
      })
      .then((l) => setLogs(l.logs))
      .catch((e) => setMsg({ ok: false, text: e.message }))
      .finally(() => setLoading(false));
  };

  if (!device) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', backgroundColor: colors.bg, padding: 20 }}>
        <Text style={{ color: colors.muted }}>正在读取设备状态…</Text>
      </View>
    );
  }

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ padding: 16 }}>
      <Text style={{ color: colors.text, fontSize: 22, fontWeight: '700' }}>设备控制</Text>
      <Text style={{ color: colors.muted, fontSize: 12, marginBottom: 14 }}>
        {device.name} · {device.hardwareType} · {device.deviceId}
      </Text>

      <View style={{ backgroundColor: colors.card, borderRadius: radius, padding: 16, marginBottom: 12 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 }}>
          <Info label="电源" value={device.power === 'on' ? '开' : '关'} />
          <Info label="模式" value={device.mode} />
          <Info label="SOC" value={`${device.soc.toFixed(1)}%`} />
        </View>
        <Text style={{ color: colors.muted, fontSize: 12 }}>
          当前功率 {device.currentPowerKw.toFixed(1)} kW（负=充电，正=放电）· 当前电价{' '}
          {device.gridPrice.toFixed(1)} 元/MWh
        </Text>
      </View>

      <Text style={{ color: colors.text, fontSize: 15, fontWeight: '600', marginBottom: 8 }}>1. 开关</Text>
      <View style={{ flexDirection: 'row', marginBottom: 4 }}>
        <Btn label="开机" active={device.power === 'on'} onPress={() => apply('setPower', { power: 'on' })} />
        <Btn label="关机" active={device.power === 'off'} color={colors.bad} onPress={() => apply('setPower', { power: 'off' })} />
      </View>

      <Text style={{ color: colors.text, fontSize: 15, fontWeight: '600', marginTop: 12, marginBottom: 8 }}>2. 模式</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {MODES.map((m) => (
          <Btn key={m.key} label={m.label} active={device.mode === m.key} onPress={() => apply('setMode', { mode: m.key })} />
        ))}
      </View>

      <Text style={{ color: colors.text, fontSize: 15, fontWeight: '600', marginTop: 12, marginBottom: 8 }}>3. 自动阈值</Text>
      <View style={{ flexDirection: 'row', marginBottom: 8 }}>
        <TextInput
          value={low}
          onChangeText={setLow}
          keyboardType="numeric"
          style={{ flex: 1, backgroundColor: colors.card, borderRadius: radius, padding: 10, color: colors.text, marginRight: 8 }}
        />
        <TextInput
          value={high}
          onChangeText={setHigh}
          keyboardType="numeric"
          style={{ flex: 1, backgroundColor: colors.card, borderRadius: radius, padding: 10, color: colors.text }}
        />
      </View>
      <Btn
        label="保存阈值（低于前者充电 / 高于后者放电）"
        onPress={() => apply('setThresholds', { chargeBelowPrice: Number(low), dischargeAbovePrice: Number(high) })}
      />

      <Text style={{ color: colors.text, fontSize: 15, fontWeight: '600', marginTop: 12, marginBottom: 8 }}>4. 快捷操作</Text>
      <Btn label="一键低价充电" color={colors.good} onPress={() => apply('chargeInLowPrice', {})} />

      {msg && (
        <Text style={{ color: msg.ok ? colors.good : colors.bad, marginTop: 8 }}>
          {loading ? '发送中…' : msg.text}
        </Text>
      )}

      <Text style={{ color: colors.text, fontSize: 15, fontWeight: '600', marginTop: 16, marginBottom: 8 }}>指令历史</Text>
      {logs.map((l) => (
        <View key={l.id} style={{ paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: colors.border }}>
          <Text style={{ color: colors.text, fontSize: 12 }}>
            #{l.id} {l.command} {JSON.stringify(l.payload)}
          </Text>
          <Text style={{ color: colors.muted, fontSize: 11 }}>{l.timestamp}</Text>
        </View>
      ))}
    </ScrollView>
  );
}

function Info({ label, value }) {
  return (
    <View>
      <Text style={{ color: colors.text, fontSize: 18, fontWeight: '600' }}>{value}</Text>
      <Text style={{ color: colors.muted, fontSize: 11 }}>{label}</Text>
    </View>
  );
}
