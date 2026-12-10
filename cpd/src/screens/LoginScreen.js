// 登录页：账号 → POST /api/auth/login（服务端 pbkdf2-sha256 校验 app_user 表）
// 校验失败显示服务端返回的中文原因，不暴露是否是「账号不存在」。
import React, { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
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

export default function LoginScreen() {
  const { signIn, signingIn, error } = useAuth();
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [touched, setTouched] = useState(false);

  const submit = async () => {
    setTouched(true);
    if (!username.trim() || !password) return;
    await signIn(username, password);
  };

  const err = touched && error ? describeError(error) : null;


  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.body}>
          <View style={styles.logo}>
            <Ionicons name="flash" size={30} color={colors.onPrimary} />
          </View>
          <Text style={styles.title}>PowerInsight</Text>
          <Text style={styles.subtitle}>陕西电力市场 · 监测与价格预测</Text>

          <View style={styles.form}>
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

            <Text style={[styles.label, { marginTop: spacing.md }]}>密码</Text>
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
                <Ionicons
                  name={showPwd ? 'eye-off-outline' : 'eye-outline'}
                  size={17}
                  color={colors.muted}
                />
              </Pressable>
            </View>

            {err ? (
              <View style={styles.errorBox}>
                <Ionicons name="alert-circle" size={15} color={colors.bad} />
                <Text style={styles.errorText}>
                  {err.text}
                  {err.hint ? `（${err.hint}）` : ''}
                </Text>
              </View>
            ) : null}

            <Pressable
              onPress={submit}
              disabled={signingIn}
              style={({ pressed }) => [
                styles.btn,
                (pressed || signingIn) && { opacity: 0.75 },
              ]}
            >
              {signingIn ? (
                <ActivityIndicator color={colors.onPrimary} />
              ) : (
                <Text style={styles.btnText}>登 录</Text>
              )}
            </Pressable>

            <Text style={styles.hint}>
              数据服务 {DATA_API_BASE_URL.replace('http://', '')} · 本地库 2020-01-01 ~ 2026-12-31
            </Text>
          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  flex: { flex: 1 },
  body: { flex: 1, justifyContent: 'center', paddingHorizontal: spacing.xl },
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
  hint: { color: colors.muted, fontSize: fontSize.caption, textAlign: 'center', marginTop: spacing.md },
});