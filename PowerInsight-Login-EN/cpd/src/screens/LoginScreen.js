// 登录页（负责人：前端 UI · 宋绍雯）
// 液态玻璃 · 蓝白版：光晕底 → 玻璃卡片 → 玻璃输入框 → 玻璃主按钮。
// 说明：数据契约里没有账号体系，所以这是一个“本地校验 + 模拟登录”的门：
// 校验邮箱/密码格式 → 700ms 模拟请求 → onLogin() 把会话交给 App.js。
import React, { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import AuroraBackground from '../components/AuroraBackground';
import GlassSurface from '../components/GlassSurface';
import GlassField from '../components/GlassField';
import GlassButton from '../components/GlassButton';
import { appConfig, glass } from '../theme';

const { colors, type, space } = appConfig;

// 演示用的“上次登录邮箱”。接 AsyncStorage 之后换成读取本地缓存。
const REMEMBERED_EMAIL = 'demo@xjtu.edu.cn';

// 品牌标记：一颗蓝玻璃球 + 闪电
function LogoMark() {
  return (
    <View style={styles.logoWrap}>
      <View style={styles.logoBall}>
        <Svg width={26} height={26} viewBox="0 0 24 24">
          <Path d="M13.5 2 5 13.2h5.4L9.8 22 19 10.4h-5.6L13.5 2z" fill={colors.primary} />
        </Svg>
      </View>
    </View>
  );
}

export default function LoginScreen({ onLogin }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // useEffect 带 []：页面第一次出现时跑一次（W5S2 的用法）
  useEffect(() => {
    setEmail(REMEMBERED_EMAIL);
  }, []);

  const validate = () => {
    const e = email.trim();
    if (!e) return 'Enter your email first';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) return 'That email looks wrong — check the @ and the domain';
    if (password.length < 6) return 'Password needs at least 6 characters';
    return null;
  };

  const submit = () => {
    const msg = validate();
    setError(msg);
    if (msg) return;

    setLoading(true);
    // 契约里没有 /api/login，这里模拟一次网络往返；接上后端后换成 endpoints.login()
    setTimeout(() => {
      setLoading(false);
      onLogin({ email: email.trim(), remember });
    }, 700);
  };

  return (
    <AuroraBackground>
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView
            contentContainerStyle={styles.scroll}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {/* 品牌区 */}
            <View style={styles.brand}>
              <LogoMark />
              <Text style={styles.brandName}>PowerInsight</Text>
            </View>

            {/* 玻璃卡片 */}
            <GlassSurface radius={glass.radiusLg} padded={false} style={styles.card}>
              <View style={styles.cardInner}>
                <Text style={styles.title}>Sign in</Text>

                <GlassField
                  label="Email"
                  value={email}
                  onChangeText={(t) => {
                    setEmail(t);
                    if (error) setError(null);
                  }}
                  placeholder="name@xjtu.edu.cn"
                  keyboardType="email-address"
                  accessibilityLabel="Email field"
                />

                <GlassField
                  label="Password"
                  value={password}
                  onChangeText={(t) => {
                    setPassword(t);
                    if (error) setError(null);
                  }}
                  placeholder="At least 6 characters"
                  secure
                  accessibilityLabel="Password field"
                />

                {/* 记住我：本地布尔状态，点一下翻转 */}
                <View style={styles.row}>
                  <Pressable
                    onPress={() => setRemember((v) => !v)}
                    style={styles.remember}
                    accessibilityRole="checkbox"
                    accessibilityLabel="Remember me"
                    accessibilityState={{ checked: remember }}
                    hitSlop={8}
                  >
                    <View style={[styles.box, remember && styles.boxOn]}>
                      {remember && <View style={styles.tick} />}
                    </View>
                    <Text style={styles.rememberTxt}>Remember me</Text>
                  </Pressable>

                  <Pressable
                    onPress={() => setError('Password reset is not available in the demo')}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel="Forgot password"
                  >
                    <Text style={styles.link}>Forgot password?</Text>
                  </Pressable>
                </View>

                {/* 错误提示（课程要求：不允许只有白屏） */}
                {!!error && (
                  <View style={styles.errBox}>
                    <Text style={styles.errTxt}>{error}</Text>
                  </View>
                )}

                <GlassButton
                  title="Sign in"
                  onPress={submit}
                  loading={loading}
                  accessibilityLabel="Sign in button"
                />
              </View>
            </GlassSurface>

            <Text style={styles.foot}>CPD · CTCP · Politecnico di Milano × XJTU</Text>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </AuroraBackground>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  scroll: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: space.lg,
    paddingTop: space.xl,
    paddingBottom: space.lg,
  },

  brand: { alignItems: 'center', marginBottom: space.lg },
  logoWrap: {
    width: 60,
    height: 60,
    borderRadius: 30,
    marginBottom: space.sm,
    shadowColor: glass.shadowColor,
    shadowOpacity: 0.22,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 10 },
    elevation: 8,
  },
  logoBall: {
    flex: 1,
    borderRadius: 30,
    backgroundColor: 'rgba(255,255,255,0.85)',
    borderWidth: 1,
    borderColor: glass.stroke,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandName: {
    color: colors.text,
    fontSize: type.display - 2,
    fontWeight: '800',
    letterSpacing: -0.6,
  },

  card: { marginBottom: space.lg },
  cardInner: { padding: space.lg },
  title: {
    color: colors.text,
    fontSize: type.title,
    fontWeight: '700',
    marginBottom: space.lg,
  },

  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: space.md,
  },
  remember: { flexDirection: 'row', alignItems: 'center' },
  box: {
    width: 18,
    height: 18,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: glass.strokeDark,
    backgroundColor: 'rgba(255,255,255,0.8)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: space.xs,
  },
  boxOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  tick: { width: 8, height: 8, borderRadius: 2, backgroundColor: '#FFFFFF' },
  rememberTxt: { color: colors.muted, fontSize: type.label },
  link: { color: colors.primary, fontSize: type.label },

  errBox: {
    backgroundColor: 'rgba(214,69,69,0.08)',
    borderColor: 'rgba(214,69,69,0.35)',
    borderWidth: 1,
    borderRadius: glass.radiusSm,
    paddingVertical: space.xs,
    paddingHorizontal: space.sm,
    marginBottom: space.md,
  },
  errTxt: { color: colors.bad, fontSize: type.caption + 1 },

  foot: {
    color: colors.muted,
    fontSize: type.caption,
    textAlign: 'center',
    marginTop: space.md,
    opacity: 0.75,
  },
});
