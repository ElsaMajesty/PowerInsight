// 设备控制页（负责人：M3）—— 全系统唯一发 POST 的页面，答辩重点
//
// 契约要点（V1.1）：
//   status.device: deviceId / powerEnabled / mode / threshold / lowPriceCharge / soc /
//                  capacityKwh / ratedPowerKw / currentPowerKw / gridPrice / thresholds / updatedAt
//   log.logs[]:    time / action / detail / mode / soc
//   command 成功返回完整 device + message（没有 applied 字段）
import React, { useEffect, useState } from 'react';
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
  { key: 'auto', label: '自动', color: colors.primary, hint: '按阈值自动充放' },
  { key: 'charge', label: '充电', color: colors.good, hint: '持续吸电' },
  { key: 'discharge', label: '放电', color: colors.accent, hint: '持续放量' },
  { key: 'idle', label: '待机', color: colors.muted, hint: '功率归零' },
];

const MODE_TEXT = { auto: '自动', charge: '充电', discharge: '放电', idle: '待机' };

const ACTION_TEXT = {
  setPower: '开关机',
  setMode: '切换模式',
  setThresholds: '修改阈值',
  chargeInLowPrice: '一键低价充电',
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
      <Text style={[styles.btnText, active && { color: colors.onPrimary, fontWeight: '700' }]}>{label}</Text>
    </TouchableOpacity>
  );
}

export default function DeviceScreen({ onClose }) {
  const { signOut, user, changePassword } = useAuth();
  const [oldPwd, setOldPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [pwdMsg, setPwdMsg] = useState('');
  const [pwdBusy, setPwdBusy] = useState(false);

  const submitPwd = async () => {
    if (!oldPwd || newPwd.length < 8) {
      setPwdMsg('新密码至少 8 位');
      return;
    }
    setPwdBusy(true);
    setPwdMsg('');
    try {
      await changePassword(oldPwd, newPwd);
      setOldPwd('');
      setNewPwd('');
      setPwdMsg('密码已更新，其他设备已失效');
    } catch (e) {
      setPwdMsg(describeError(e).text);
    } finally {
      setPwdBusy(false);
    }
  };
  const status = useApi(() => fetchDeviceStatus(), [], { pollMs: 5000 });
  const logs = useApi(() => fetchCommandLog(20), []);

  const [low, setLow] = useState('');
  const [high, setHigh] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState(null);

  const device = status.data && status.data.device ? status.data.device : null;

  // 状态刷新后同步阈值输入框（用户正在输入时也会被刷新覆盖，这里以设备状态为准更安全）
  useEffect(() => {
    if (!device || !device.thresholds) return;
    setLow(String(device.thresholds.chargeBelowPrice));
    setHigh(String(device.thresholds.dischargeAbovePrice));
  }, [device && device.updatedAt]);

  const apply = (command, value) => {
    if (busy) return;
    setBusy(true);
    setFeedback(null);
    sendCommand(command, value)
      .then((res) => {
        if (res && res.device) status.setData(res);
        setFeedback({ ok: true, text: res.message || `${command} 已执行` });
        return logs.reload();
      })
      .catch((error) => setFeedback({ ok: false, error }))
      .finally(() => setBusy(false));
  };

  if (!device) {
    return status.error ? (
      <ErrorState error={status.error} onRetry={status.reload} />
    ) : (
      <Loading text="正在读取设备状态…" />
    );
  }

  const power = Number(device.currentPowerKw) || 0;
  const powerText = power < 0 ? `充电 ${Math.abs(power).toFixed(1)} kW` : power > 0 ? `放电 ${power.toFixed(1)} kW` : '待机 0 kW';
  const powerColor = power < 0 ? colors.good : power > 0 ? colors.accent : colors.muted;
  const modeMeta = MODES.find((m) => m.key === device.mode) || MODES[3];

  return (
    <Screen onRefresh={status.refresh} refreshing={status.refreshing}>
      <PageHeader
        title="储能设备"
        subtitle={`${device.deviceId} · 软件模拟单元 · 状态每 10 秒演进`}
        right={
          <View style={styles.headRight}>
            {onClose ? (
              <Text onPress={onClose} style={styles.logout}>
                返回
              </Text>
            ) : null}
            <Text onPress={signOut} style={styles.logout}>
              退出登录
            </Text>
          </View>
        }
      />
      <HealthBanner />

      {status.error ? (
        <Banner tone="warn" title="状态刷新失败">
          {describeError(status.error).text}，界面显示的是上一次状态。
        </Banner>
      ) : null}

      <Card>
        <View style={styles.statusTop}>
          <SocRing value={device.soc} />
          <View style={{ flex: 1, marginLeft: spacing.lg }}>
            <Row label="电源" value={device.powerEnabled ? '已开机' : '已关机'} valueColor={device.powerEnabled ? colors.good : colors.bad} />
            <Row label="运行模式" value={MODE_TEXT[device.mode] || device.mode} valueColor={modeMeta.color} />
            <Row label="当前功率" value={powerText} valueColor={powerColor} />
            <Row label="电网电价" value={`${num(device.gridPrice, 1)} 元/MWh`} />
          </View>
        </View>

        <View style={styles.rule} />
        <Row label="容量 / 额定功率" value={`${num(device.capacityKwh, 1)} kWh / ${num(device.ratedPowerKw, 1)} kW`} />
        <Row label="充电阈值" value={`≤ ${num(device.thresholds.chargeBelowPrice, 0)} 元/MWh`} />
        <Row label="放电阈值" value={`≥ ${num(device.thresholds.dischargeAbovePrice, 0)} 元/MWh`} />
        {device.lowPriceCharge ? <Row label="低价充电标记" value="生效中" valueColor={colors.good} /> : null}
        <Text style={styles.updated}>状态更新于 {formatStamp(device.updatedAt)}</Text>
      </Card>

      {feedback ? (
        feedback.ok ? (
          <Banner tone="info" title="指令已生效">
            {feedback.text}
          </Banner>
        ) : (
          <Banner tone="bad" title={`指令被拒绝 · ${feedback.error.code || 'ERROR'}`}>
            {describeError(feedback.error).text}
            {describeError(feedback.error).detail ? ` · ${describeError(feedback.error).detail}` : ''}
          </Banner>
        )
      ) : null}

      <Text style={styles.section}>1 · 开关机</Text>
      <View style={styles.row}>
        <ActionBtn label="开机" active={device.powerEnabled} disabled={busy} onPress={() => apply('setPower', 'on')} />
        <ActionBtn
          label="关机"
          active={!device.powerEnabled}
          tone={colors.bad}
          disabled={busy}
          onPress={() => apply('setPower', 'off')}
        />
      </View>

      <Text style={styles.section}>2 · 运行模式</Text>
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
      {!device.powerEnabled ? <Text style={styles.tip}>设备关机时切换模式会返回 DEVICE_OFFLINE，先开机。</Text> : null}

      <Text style={styles.section}>3 · 自动充放阈值</Text>
      <View style={styles.inputRow}>
        <View style={{ flex: 1, marginRight: spacing.sm }}>
          <Text style={styles.inputLabel}>低于此价充电</Text>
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
          <Text style={styles.inputLabel}>高于此价放电</Text>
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
        label={busy ? '发送中…' : '保存阈值'}
        disabled={busy}
        onPress={() =>
          apply('setThresholds', {
            chargeBelowPrice: Number(low),
            dischargeAbovePrice: Number(high),
          })
        }
      />

      <Text style={styles.section}>4 · 快捷操作</Text>
      <ActionBtn
        label="一键低价充电"
        tone={colors.good}
        disabled={busy}
        onPress={() => apply('chargeInLowPrice')}
      />

      <Text style={styles.section}>指令历史（最近 {logs.data ? logs.data.total : 0} 条）</Text>
      {logs.data && logs.data.logs.length ? (
        logs.data.logs.map((log, idx) => (
          <View key={`${log.time}-${idx}`} style={styles.logItem}>
            <View style={styles.logHead}>
              <Text style={styles.logAction}>{ACTION_TEXT[log.action] || log.action}</Text>
              <Text style={styles.logTime}>{formatStamp(log.time)}</Text>
            </View>
            <Text style={styles.logDetail}>
              {MODE_TEXT[log.mode] || log.mode} · SOC {num(log.soc, 1)}%
              {log.detail ? ` · ${log.detail}` : ''}
            </Text>
          </View>
        ))
      ) : (
        <Text style={styles.tip}>还没有指令记录，下发一条试试。</Text>
      )}

      <Text style={styles.section}>账户与安全</Text>
      <Card>
        <Row label="账号" value={user ? user.username : '—'} />
        <Row label="显示名" value={(user && user.displayName) || '—'} />
        <Row
          label="角色"
          value={user && user.role === 'admin' ? '管理员' : '普通用户'}
          valueColor={user && user.role === 'admin' ? colors.accent : colors.text}
        />
        <View style={styles.rule} />
        <Text style={styles.inputLabel}>修改密码</Text>
        <View style={styles.row}>
          <View style={{ flex: 1 }}>
            <Text style={styles.inputLabel}>原密码</Text>
            <TextInput
              value={oldPwd}
              onChangeText={setOldPwd}
              secureTextEntry
              placeholder="原密码"
              placeholderTextColor={colors.muted}
              style={styles.input}
            />
          </View>
          <View style={{ flex: 1, marginLeft: spacing.sm }}>
            <Text style={styles.inputLabel}>新密码（≥8 位）</Text>
            <TextInput
              value={newPwd}
              onChangeText={setNewPwd}
              secureTextEntry
              placeholder="新密码"
              placeholderTextColor={colors.muted}
              style={styles.input}
            />
          </View>
        </View>
        <ActionBtn
          label={pwdBusy ? '提交中…' : '更新密码'}
          disabled={pwdBusy}
          onPress={submitPwd}
        />
        {pwdMsg ? (
          <Text style={[styles.tip, { color: pwdMsg.includes('已更新') ? colors.good : colors.bad }]}>
            {pwdMsg}
          </Text>
        ) : null}
      </Card>

      <Text style={styles.foot}>
        全部控制走 POST /api/device/command，请求体 {`{ command, value }`}；
        成功后后端返回完整 device 对象，页面直接用它刷新，不等下一次轮询。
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
