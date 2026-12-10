// 登录页：登录 / 注册 两种模式，账号密码走后端 pbkdf2 校验，错误原因由服务端返回。
import React, { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { appConfig } from '../theme';
import { useAuth } from '../context/AuthContext';
import { DATA_API_BASE_URL } from '../config';
import { describeError } from '../api/client';

const { colors, fontSize, spacing, radius } = appConfig;

const ERROR_HINT = {
  USER_EXISTS: '换一个账号名再试',
  INVALID_PARAM: '账号 3~20 位字母/数字/下划线，密码至少 8 位',
  REGISTER_CLOSED: '本机关闭了注册（PI_ALLOW_REGISTER=0）',
  AUTH_FAILED: '检查账号密码，或确认数据服务已启动',
  NETWORK: '先启动 python3 server/app.py，并确认手机与电脑同一 Wi-Fi',
};

export default function LoginScreen() {
  const { signIn, signUp, signingIn, error } = useAuth();
  const [mode, setMode] = useState('login');
  const [username, setUsername] = useState('admin');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [touched, setTouched] = useState(false);

  const isRegister = mode === 'register';

  const switchMode = (next) => {
    setMode(next);
    setTouched(false);
  };

  const submit = async () => {
    setTouched(true);
    if (!username.trim() || !password) return;
    if (isRegister && password.length < 8) return;
    if (isRegister) await signUp(username, password, displayName);
    else await signIn(username, password);
  };

  const err = touched && error ? describeError(error) : null;
  const hint = err ? ERROR_HINT[err.code] : '';

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.body}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.logo}>
            <Ionicons name="flash" size={30} color={colors.onPrimary} />
          </View>
          <Text style={styles.title}>PowerInsight</Text>
          <Text style={styles.subtitle}>陕西电力市场 · 监测与价格预测</Text>

          <View style={styles.form}>
            <View style={styles.modeRow}>
              {[
                { key: 'login', label: '登录' },
                { key: 'register', label: '注册' },
              ].map((m) => (
                <Pressable
                  key={m.key}
                  onPress={() => switchMode(m.key)}
                  style={[styles.modeBtn, mode === m.key && styles.modeBtnOn]}
                >
                  <Text style={[styles.modeText, mode === m.key && styles.modeTextOn]}>{m.label}</Text>
                </Pressable>
              ))}
            </View>

            <Text style={styles.label}>账号</Text>
            <View style={styles.inputRow}>
              <Ionicons name="person-outline" size={16} color={colors.muted} />
              <TextInput
                value={username}
                onChangeText={setUsername}
                placeholder="请输入账号"
                placeholderTextColor={colors.muted}
                autoCapitalize="none"
                autoCorrect={false}
                style={styles.input}
              />
            </View>

            {isRegister ? (
              <>
                <Text style={[styles.label, { marginTop: spacing.md }]}>显示名</Text>
                <View style={styles.inputRow}>
                  <Ionicons name="person-circle-outline" size={16} color={colors.muted} />
                  <TextInput
                    value={displayName}
                    onChangeText={setDisplayName}
                    placeholder="答辩时显示的名字（可不填）"
                    placeholderTextColor={colors.muted}
                    maxLength={20}
                    style={styles.input}
                  />
                </View>
              </>
            ) : null}

            <Text style={[styles.label, { marginTop: spacing.md }]}>
              密码{isRegister ? '（至少 8 位）' : ''}
            </Text>
            <View style={styles.inputRow}>
              <Ionicons name="lock-closed-outline" size={16} color={colors.muted} />
              <TextInput
                value={password}
                onChangeText={setPassword}
                placeholder="请输入密码"
                placeholderTextColor={colors.muted}
                secureTextEntry={!showPwd}
                autoCapitalize="none"
                autoCorrect={false}
                onSubmitEditing={submit}
                returnKeyType="go"
                style={styles.input}
              />
              <Pressable onPress={() => setShowPwd((v) => !v)} hitSlop={8}>
                <Ionicons name={showPwd ? 'eye-off-outline' : 'eye-outline'} size={17} color={colors.muted} />
              </Pressable>
            </View>

            {err ? (
              <View style={styles.errorBox}>
                <Ionicons name="alert-circle" size={15} color={colors.bad} />
                <Text style={styles.errorText}>
                  {err.text}
                  {hint ? `（${hint}）` : ''}
                </Text>
              </View>
            ) : null}

            <Pressable
              onPress={submit}
              disabled={signingIn}
              style={({ pressed }) => [styles.btn, (pressed || signingIn) && { opacity: 0.75 }]}
            >
              {signingIn ? (
                <ActivityIndicator color={colors.onPrimary} />
              ) : (
                <Text style={styles.btnText}>{isRegister ? '注 册' : '登 录'}</Text>
              )}
            </Pressable>

            <Text style={styles.hint}>
              {isRegister
                ? '注册后可直接使用；如需管理员权限请用 admin 登录'
                : '数据服务 ' + DATA_API_BASE_URL.replace('http://', '') + ' · 本地库 2020-01-01 ~ 2026-12-31'}
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  flex: { flex: 1 },
  body: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: spacing.xl, paddingVertical: spacing.xl },
  logo: {
    width: 62,
    height: 62,
    borderRadius: 18,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
  },
  title: {
    color: colors.text,
    fontSize: fontSize.h1,
    fontWeight: '700',
    textAlign: 'center',
    marginTop: spacing.md,
    letterSpacing: 0.5,
  },
  subtitle: {
    color: colors.muted,
    fontSize: fontSize.small + 1,
    textAlign: 'center',
    marginTop: spacing.xs,
    marginBottom: spacing.xl,
  },
  form: {
    backgroundColor: colors.card,
    borderRadius: radius,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    padding: spacing.lg,
  },
  modeRow: {
    flexDirection: 'row',
    backgroundColor: colors.cardAlt,
    borderRadius: radius - 4,
    padding: 3,
    marginBottom: spacing.md,
  },
  modeBtn: { flex: 1, paddingVertical: 8, alignItems: 'center', borderRadius: radius - 6 },
  modeBtnOn: { backgroundColor: colors.primary },
  modeText: { color: colors.muted, fontSize: fontSize.small + 1 },
  modeTextOn: { color: colors.onPrimary, fontWeight: '600' },
  label: { color: colors.muted, fontSize: fontSize.small, marginBottom: 6 },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.cardAlt,
    borderRadius: radiusSm,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    height: 44,
  },
  input: { flex: 1, color: colors.text, fontSize: fontSize.body, padding: 0 },
  errorBox: { flexDirection: 'row', alignItems: 'flex-start', gap: 6, marginTop: spacing.md },
  errorText: { color: colors.bad, fontSize: fontSize.small, flex: 1, lineHeight: 17 },
  btn: {
    height: 46,
    borderRadius: radiusSm,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: spacing.lg,
  },
  btnText: { color: colors.onPrimary, fontSize: fontSize.title, fontWeight: '600', letterSpacing: 2 },
  hint: { color: colors.muted, fontSize: fontSize.caption, textAlign: 'center', marginTop: spacing.md, lineHeight: 16 },
});