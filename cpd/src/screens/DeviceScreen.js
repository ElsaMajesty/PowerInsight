// 设备控制页（负责人：M3）—— 全系统唯一发 POST 的页面，答辩重点
//
// 契约要点（V1.1）：
//   status.device: deviceId / powerEnabled / mode / threshold / lowPriceCharge / soc /
//                  capacityKwh / ratedPowerKw / currentPowerKw / gridPrice / thresholds / updatedAt
//   log.logs[]:    time / action / detail / mode / soc
//   command 成功返回完整 device + message（没有 applied 字段）
import React, { useEffect, useState } from 'react';
import AccountSettings, { AccountButton } from '../components/AccountSettings';
import GlassSurface from '../components/GlassSurface';
import { StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { fetchCommandLog, fetchDeviceStatus, sendCommand } from '../api/endpoints';
import { describeError } from '../api/client';
import useApi from '../hooks/useApi';
import SocRing from '../components/SocRing';
import HealthBanner from '../components/HealthBanner';
import { Card, Row } from '../components/Card';
import { Screen, PageHeader, Loading, ErrorState, Banner } from '../components/ScreenState';
import { useAuth } from '../context/AuthContext';
import { appConfig } from '../theme';
import { formatStamp, num } from '../utils/format';

const { colors, radius, spacing, fontSize } = appConfig;

const MODES = [
  { key: 'auto', label: 'Auto', color: colors.primary, hint: 'Auto charge/discharge by threshold' },
  { key: 'charge', label: 'Charge', color: colors.good, hint: 'absorbing' },
  { key: 'discharge', label: 'Discharge', color: colors.accent, hint: 'discharging' },
  { key: 'idle', label: 'Idle', color: colors.muted, hint: 'power zero' },
];

const MODE_TEXT = { auto: 'Auto', charge: 'Charge', discharge: 'Discharge', idle: 'Idle', manual: 'Manual' };

const ACTION_TEXT = {
  setPower: 'Power',
  adjustPower: 'Adjust power',
  setMode: 'Switch mode',
  setThresholds: 'Update thresholds',
  chargeInLowPrice: 'Charge on low price',
};

function ActionBtn({ label, onPress, active, tone = colors.primary, disabled }) {
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled}
      activeOpacity={0.85}
      style={[
        styles.btn,
        active && { backgroundColor: tone, borderColor: tone },
        disabled && styles.btnDisabled,
      ]}
    >
      <GlassSurface radius={radius} tinted={active} />
      <Text style={[styles.btnText, active && { color: colors.onPrimary, fontWeight: '700' }]}>{label}</Text>
    </TouchableOpacity>
  );
}

export default function DeviceScreen({ onClose }) {
  const { user, signOut } = useAuth();
  const status = useApi(() => fetchDeviceStatus(), [], { pollMs: 5000 });
  const logs = useApi(() => fetchCommandLog(20), []);

  const [manualPower, setManualPower] = useState('');
  const [low, setLow] = useState('');
  const [high, setHigh] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState(null);

  const device = status.data && status.data.device ? status.data.device : null;

  const chargeThreshold = device?.thresholds?.chargeBelowPrice;
  const dischargeThreshold = device?.thresholds?.dischargeAbovePrice;
  useEffect(() => {
    if (chargeThreshold != null) setLow(String(chargeThreshold));
    if (dischargeThreshold != null) setHigh(String(dischargeThreshold));
  }, [chargeThreshold, dischargeThreshold]);

  const apply = (command, value) => {
    if (busy) return;
    setBusy(true);
    setFeedback(null);
    sendCommand(command, value, user?.username)
      .then((res) => {
        if (res && res.device) status.setData(res);
        setFeedback({ ok: true, text: res.message || `${command} applied` });
        return Promise.all([status.reload(), logs.reload()]);
      })
      .catch((error) => setFeedback({ ok: false, error }))
      .finally(() => setBusy(false));
  };

  if (!device) {
    return <Screen>
      <PageHeader title="Storage device" right={<AccountButton label="Sign out" onPress={signOut} />} />
      {status.error ? <ErrorState error={status.error} onRetry={status.reload} /> : <Loading text="Loading device state…" />}
      <AccountSettings />
    </Screen>;
  }

  const power = Number(device.currentPowerKw) || 0;
  const powerText = power < 0 ? `charge ${Math.abs(power).toFixed(1)} kW` : power > 0 ? `discharge ${power.toFixed(1)} kW` : 'idle 0 kW';
  const powerColor = power < 0 ? colors.good : power > 0 ? colors.accent : colors.muted;
  const modeMeta = MODES.find((m) => m.key === device.mode) || MODES[3];

  return (
    <Screen onRefresh={status.refresh} refreshing={status.refreshing}>
      <PageHeader
        title="Storage device"
        subtitle={`${device.deviceId} · software-simulated unit · Node-RED :1880`}
        right={
          <View style={styles.headRight}>
            {onClose ? (
              <Text onPress={onClose} style={styles.logout}>
                Back
              </Text>
            ) : null}
            <AccountButton label="Sign out" onPress={signOut} />
          </View>
        }
      />
      <HealthBanner />

      {status.error ? (
        <Banner tone="warn" title="State refresh failed">
          {describeError(status.error).text}，the screen shows the previous state.
        </Banner>
      ) : null}

      <Card>
        <View style={styles.statusTop}>
          <SocRing value={device.soc} />
          <View style={{ flex: 1, marginLeft: spacing.lg }}>
            <Row label="Source" value={device.powerEnabled ? 'On' : 'Off'} valueColor={device.powerEnabled ? colors.good : colors.bad} />
            <Row label="Mode" value={MODE_TEXT[device.mode] || device.mode} valueColor={modeMeta.color} />
            <Row label="Current power" value={powerText} valueColor={powerColor} />
            <Row label="Grid price" value={`${num(device.gridPrice, 1)} CNY/MWh`} />
          </View>
        </View>

        <View style={styles.rule} />
        <Row label="Capacity / rated power" value={`${num(device.capacityKwh, 1)} kWh / ${num(device.ratedPowerKw, 1)} kW`} />
        <Row label="Charge threshold" value={`≤ ${num(device.thresholds.chargeBelowPrice, 0)} CNY/MWh`} />
        <Row label="Discharge threshold" value={`≥ ${num(device.thresholds.dischargeAbovePrice, 0)} CNY/MWh`} />
        {device.lowPriceCharge ? <Row label="Low-price charge" value="active" valueColor={colors.good} /> : null}
        <Text style={styles.updated}>Updated at {formatStamp(device.updatedAt)}</Text>
      </Card>

      {feedback ? (
        feedback.ok ? (
          <Banner tone="info" title="Command applied">
            {feedback.text}
          </Banner>
        ) : (
          <Banner tone="bad" title={`Command rejected · ${feedback.error.code || 'ERROR'}`}>
            {describeError(feedback.error).text}
            {describeError(feedback.error).detail ? ` · ${describeError(feedback.error).detail}` : ''}
          </Banner>
        )
      ) : null}

      <Text style={styles.section}>1 · Power</Text>
      <View style={styles.row}>
        <ActionBtn label="On" active={device.powerEnabled} disabled={busy} onPress={() => apply('setPower', 'on')} />
        <ActionBtn
          label="Off"
          active={!device.powerEnabled}
          tone={colors.bad}
          disabled={busy}
          onPress={() => apply('setPower', 'off')}
        />
      </View>

      <Text style={styles.section}>2 · Mode</Text>
      <View style={styles.row}>
        {MODES.map((m) => (
          <ActionBtn
            key={m.key}
            label={m.label}
            tone={m.color}
            active={device.mode === m.key}
            disabled={busy || !device.powerEnabled}
            onPress={() => apply('setMode', m.key)}
          />
        ))}
      </View>
      {!device.powerEnabled ? <Text style={styles.tip}>While powered off, switching mode returns DEVICE_OFFLINE; power on first.</Text> : null}

      <Text style={styles.section}>3 · Auto thresholds</Text>
      <View style={styles.inputRow}>
        <View style={{ flex: 1, marginRight: spacing.sm }}>
          <Text style={styles.inputLabel}>Charge below</Text>
          <TextInput
            value={low}
            onChangeText={setLow}
            keyboardType="numeric"
            placeholder="200"
            placeholderTextColor={colors.muted}
            style={styles.input}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.inputLabel}>Discharge above</Text>
          <TextInput
            value={high}
            onChangeText={setHigh}
            keyboardType="numeric"
            placeholder="500"
            placeholderTextColor={colors.muted}
            style={styles.input}
          />
        </View>
      </View>
      <ActionBtn
        label={busy ? 'Sending…' : 'Save thresholds'}
        disabled={busy}
        onPress={() =>
          apply('setThresholds', {
            chargeBelowPrice: Number(low),
            dischargeAbovePrice: Number(high),
          })
        }
      />

      <Text style={styles.section}>4 · Manual power</Text>
      <TextInput accessibilityLabel="Target power (kW)" placeholder="-3 to 3 kW" placeholderTextColor={colors.muted}
        keyboardType="numbers-and-punctuation" value={manualPower} onChangeText={setManualPower} style={styles.input} />
      <ActionBtn label="Apply power" disabled={busy || !manualPower.trim() || !device.powerEnabled}
        onPress={() => apply('adjustPower', Number(manualPower))} />
      <Text style={styles.tip}>Negative values charge the battery. Positive values discharge it.</Text>

      <Text style={styles.section}>5 · Quick actions</Text>
      <ActionBtn
        label="Charge on low price"
        tone={colors.good}
        disabled={busy}
        onPress={() => apply('chargeInLowPrice')}
      />

      <Text style={styles.section}>Command log (latest {logs.data ? logs.data.total : 0})</Text>
      {logs.data && logs.data.logs.length ? (
        logs.data.logs.map((log, idx) => (
          <View key={`${log.time}-${idx}`} style={styles.logItem}>
            <View style={styles.logHead}>
              <Text style={styles.logAction}>{ACTION_TEXT[log.action] || log.action}</Text>
              <Text style={styles.logTime}>{formatStamp(log.time)}</Text>
            </View>
            <Text style={styles.logDetail}>
              {log.actor || "anonymous"} · {MODE_TEXT[log.mode] || log.mode} · SOC {num(log.soc, 1)}%
              {log.detail ? ` · ${log.detail}` : ''}
            </Text>
          </View>
        ))
      ) : (
        <Text style={styles.tip}>No commands yet, send one.</Text>
      )}

      <AccountSettings />

      <Text style={styles.foot}>
        Device commands use Node-RED · 1880.
        The backend returns the full device object, so the screen refreshes from it without waiting for the next poll.
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  headRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  logout: {
    color: colors.muted,
    fontSize: fontSize.small,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  statusTop: { flexDirection: 'row', alignItems: 'center' },
  rule: { height: 1, backgroundColor: colors.border, marginVertical: spacing.md },
  updated: { color: colors.border, fontSize: fontSize.caption, marginTop: spacing.sm },
  section: { color: colors.text, fontSize: fontSize.small + 1, fontWeight: '700', marginTop: spacing.lg, marginBottom: spacing.sm },
  row: { flexDirection: 'row', flexWrap: 'wrap' },
  btn: {
    paddingVertical: 10,
    paddingHorizontal: spacing.lg,
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    marginRight: spacing.sm,
    marginBottom: spacing.sm,
  },
  btnDisabled: { opacity: 0.45 },
  btnText: { color: colors.textDim, fontSize: fontSize.small + 1 },
  tip: { color: colors.muted, fontSize: fontSize.caption, lineHeight: 17 },
  inputRow: { flexDirection: 'row', marginBottom: spacing.sm },
  inputLabel: { color: colors.muted, fontSize: fontSize.caption, marginBottom: 4 },
  input: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius,
    paddingHorizontal: spacing.md,
    paddingVertical: 9,
    color: colors.text,
    fontSize: fontSize.body,
  },
  logItem: { paddingVertical: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.border },
  logHead: { flexDirection: 'row', justifyContent: 'space-between' },
  logAction: { color: colors.text, fontSize: fontSize.small + 1, fontWeight: '600' },
  logTime: { color: colors.muted, fontSize: fontSize.caption },
  logDetail: { color: colors.muted, fontSize: fontSize.caption, marginTop: 2 },
  foot: { color: colors.border, fontSize: fontSize.caption, lineHeight: 16, marginTop: spacing.lg },
});
