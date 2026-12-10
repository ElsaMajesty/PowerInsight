// Sign-in / register screen.
// Light theme, layered visuals: drifting light orbs, a price sparkline drawn from the
// 96-point day shape, a breathing status badge and three stat cards.
import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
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
import Svg, { Circle, Defs, LinearGradient, Path, Stop } from 'react-native-svg';

import { appConfig } from '../theme';
import { useAuth } from '../context/AuthContext';
import { DATA_API_BASE_URL } from '../config';
import { describeError } from '../api/client';

const { colors, spacing, radius, fontSize, radiusSm } = appConfig;

// 96-point day shape, normalised to 0..1, mapped into the sparkline viewport.
const SHAPE = [
  0.28, 0.24, 0.22, 0.21, 0.2, 0.21, 0.25, 0.33, 0.46, 0.6, 0.68, 0.64, 0.52,
  0.4, 0.34, 0.31, 0.3, 0.32, 0.38, 0.5, 0.62, 0.71, 0.76, 0.72, 0.6, 0.46,
  0.36, 0.3, 0.27, 0.26, 0.27, 0.3, 0.38, 0.5, 0.58, 0.62, 0.6, 0.54, 0.46,
  0.4, 0.36, 0.34, 0.35, 0.4, 0.5, 0.63, 0.74, 0.82, 0.86, 0.8, 0.68, 0.54,
  0.42, 0.34, 0.3, 0.29, 0.3, 0.34, 0.42, 0.52, 0.6, 0.64, 0.62, 0.56, 0.5,
  0.44, 0.4, 0.37, 0.36, 0.37, 0.4, 0.45, 0.5, 0.54, 0.56, 0.55, 0.52, 0.48,
  0.42, 0.36, 0.32, 0.3, 0.29, 0.3, 0.34, 0.4, 0.46, 0.5, 0.52, 0.5, 0.46,
  0.42, 0.38, 0.36, 0.35, 0.36, 0.38,
];

const CHART_W = 264;
const CHART_H = 68;

function buildPath() {
  const step = CHART_W / (SHAPE.length - 1);
  let line = '';
  SHAPE.forEach((v, i) => {
    const x = i * step;
    const y = CHART_H - 10 - v * (CHART_H - 20);
    line += `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)} `;
  });
  return line.trim();
}

const LINE = buildPath();
const AREA = `${LINE} L${CHART_W},${CHART_H} L0,${CHART_H} Z`;

export default function LoginScreen() {
  const { signIn, signUp, signingIn, error } = useAuth();
  const [mode, setMode] = useState('login');
  const [username, setUsername] = useState('张宝琦');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [focusField, setFocusField] = useState(null);

  const fade = useRef(new Animated.Value(0)).current;
  const rise = useRef(new Animated.Value(26)).current;
  const orbA = useRef(new Animated.Value(0)).current;
  const orbB = useRef(new Animated.Value(0)).current;
  const pulse = useRef(new Animated.Value(0)).current;
  const draw = useRef(new Animated.Value(0)).current;

  const isRegister = mode === 'register';

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fade, { toValue: 1, duration: 620, useNativeDriver: true }),
      Animated.timing(rise, {
        toValue: 0,
        duration: 620,
        delay: 90,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(draw, { toValue: 1, duration: 1100, delay: 220, useNativeDriver: true }),
    ]).start();

    const loop = (value, duration) =>
      Animated.loop(
        Animated.sequence([
          Animated.timing(value, {
            toValue: 1,
            duration,
            easing: Easing.inOut(Easing.quad),
            useNativeDriver: true,
          }),
          Animated.timing(value, {
            toValue: 0,
            duration,
            easing: Easing.inOut(Easing.quad),
            useNativeDriver: true,
          }),
        ])
      );
    loop(orbA, 5200).start();
    loop(orbB, 6800).start();
    loop(pulse, 1600).start();
  }, [fade, rise, draw, orbA, orbB, pulse]);

  const submit = () => {
    if (signingIn) return;
    if (isRegister) signUp(username.trim(), password, displayName.trim());
    else signIn(username.trim(), password);
  };

  const orbATransform = {
    transform: [
      { translateY: orbA.interpolate({ inputRange: [0, 1], outputRange: [-18, 22] }) },
      { translateX: orbA.interpolate({ inputRange: [0, 1], outputRange: [-10, 14] }) },
    ],
  };
  const orbBTransform = {
    transform: [
      { translateY: orbB.interpolate({ inputRange: [0, 1], outputRange: [16, -20] }) },
      { translateX: orbB.interpolate({ inputRange: [0, 1], outputRange: [12, -16] }) },
    ],
  };

  return (
    <View style={styles.root}>
      <View style={styles.bgTop} />

      <Animated.View style={[styles.orb, styles.orbA, orbATransform]} />
      <Animated.View style={[styles.orb, styles.orbB, orbBTransform]} />
      <View style={[styles.orb, styles.orbC]} />

      <SafeAreaView style={styles.safe}>
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView
            contentContainerStyle={styles.scroll}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <Animated.View
              style={[styles.brand, { opacity: fade, transform: [{ translateY: rise }] }]}
            >
              <View style={styles.mark}>
                <Ionicons name="flash" size={22} color={colors.onPrimary} />
              </View>
              <Text style={styles.brandName}>PowerInsight</Text>
              <Text style={styles.brandSub}>
                Shaanxi power market · monitoring and price forecast
              </Text>
            </Animated.View>

            <Animated.View
              style={[styles.card, { opacity: fade, transform: [{ translateY: rise }] }]}
            >
              <View style={styles.badgeRow}>
                <Animated.View
                  style={[
                    styles.dot,
                    {
                      opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.35, 1] }),
                      transform: [
                        {
                          scale: pulse.interpolate({
                            inputRange: [0, 1],
                            outputRange: [0.85, 1.15],
                          }),
                        },
                      ],
                    },
                  ]}
                />
                <Text style={styles.badgeText}>Local snapshot · 37 nodes · 2,557 days</Text>
              </View>

              <Svg width={CHART_W} height={CHART_H} style={styles.chart}>
                <Defs>
                  <LinearGradient id="fill" x1="0" y1="0" x2="0" y2="1">
                    <Stop offset="0" stopColor={colors.primary} stopOpacity="0.22" />
                    <Stop offset="1" stopColor={colors.primary} stopOpacity="0" />
                  </LinearGradient>
                </Defs>
                <Path d={AREA} fill="url(#fill)" />
                <Path
                  d={LINE}
                  fill="none"
                  stroke={colors.primary}
                  strokeWidth={2}
                  strokeLinecap="round"
                  strokeDasharray={900}
                  strokeDashoffset={draw.interpolate({
                    inputRange: [0, 1],
                    outputRange: [900, 0],
                  })}
                />
                <Circle
                  cx={CHART_W - 46}
                  cy={CHART_H - 30}
                  r={3.6}
                  fill={colors.card}
                  stroke={colors.accent}
                  strokeWidth={2}
                />
              </Svg>

              <View style={styles.tabs}>
                {[
                  { key: 'login', label: 'Sign in' },
                  { key: 'register', label: 'Register' },
                ].map((t) => (
                  <Pressable
                    key={t.key}
                    onPress={() => setMode(t.key)}
                    style={[styles.tab, mode === t.key && styles.tabOn]}
                  >
                    <Text style={[styles.tabText, mode === t.key && styles.tabTextOn]}>
                      {t.label}
                    </Text>
                  </Pressable>
                ))}
              </View>

              <Text style={styles.label}>Username</Text>
              <View style={[styles.inputWrap, focusField === 'username' && styles.inputWrapOn]}>
                <Ionicons name="person-outline" size={17} color={colors.muted} />
                <TextInput
                  style={styles.input}
                  value={username}
                  onChangeText={setUsername}
                  autoCapitalize="none"
                  autoCorrect={false}
                  placeholder="Enter your username"
                  placeholderTextColor={colors.muted}
                  onFocus={() => setFocusField('username')}
                  onBlur={() => setFocusField(null)}
                />
              </View>

              {isRegister ? (
                <>
                  <Text style={[styles.label, { marginTop: spacing.md }]}>Display name</Text>
                  <View style={[styles.inputWrap, focusField === 'display' && styles.inputWrapOn]}>
                    <Ionicons name="id-card-outline" size={17} color={colors.muted} />
                    <TextInput
                      style={styles.input}
                      value={displayName}
                      onChangeText={setDisplayName}
                      placeholder="Name shown during the demo (optional)"
                      placeholderTextColor={colors.muted}
                      onFocus={() => setFocusField('display')}
                      onBlur={() => setFocusField(null)}
                    />
                  </View>
                </>
              ) : null}

              <Text style={[styles.label, { marginTop: spacing.md }]}>
                Password{isRegister ? ' (min 8 characters)' : ''}
              </Text>
              <View style={[styles.inputWrap, focusField === 'password' && styles.inputWrapOn]}>
                <Ionicons name="lock-closed-outline" size={17} color={colors.muted} />
                <TextInput
                  style={styles.input}
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry={!showPassword}
                  placeholder="Enter your password"
                  placeholderTextColor={colors.muted}
                  onSubmitEditing={submit}
                  onFocus={() => setFocusField('password')}
                  onBlur={() => setFocusField(null)}
                />
                <Pressable onPress={() => setShowPassword((v) => !v)} hitSlop={8}>
                  <Ionicons
                    name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                    size={17}
                    color={colors.muted}
                  />
                </Pressable>
              </View>

              {error ? (
                <View style={styles.errorBox}>
                  <Ionicons name="alert-circle" size={15} color={colors.bad} />
                  <Text style={styles.errorText}>{describeError(error).text}</Text>
                </View>
              ) : null}

              <Pressable
                onPress={submit}
                disabled={signingIn}
                style={({ pressed }) => [
                  styles.cta,
                  pressed && styles.ctaPressed,
                  signingIn && styles.ctaBusy,
                ]}
              >
                <Text style={styles.ctaText}>
                  {signingIn ? 'Submitting…' : isRegister ? 'Create account' : 'Sign in'}
                </Text>
                <Ionicons name="arrow-forward" size={17} color={colors.onPrimary} />
              </Pressable>

              <Text style={styles.hint}>
                {isRegister
                  ? 'New accounts work immediately; sign in as the admin account for admin rights'
                  : `Data service ${DATA_API_BASE_URL}`}
              </Text>
            </Animated.View>

            <Animated.View
              style={[styles.stats, { opacity: fade, transform: [{ translateY: rise }] }]}
            >
              {[
                { k: '37', v: 'Nodes' },
                { k: '2,557', v: 'Days' },
                { k: '24', v: 'APIs' },
              ].map((s) => (
                <View key={s.v} style={styles.stat}>
                  <Text style={styles.statValue}>{s.k}</Text>
                  <Text style={styles.statLabel}>{s.v}</Text>
                </View>
              ))}
            </Animated.View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  bgTop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 320,
    backgroundColor: colors.bgTop,
  },
  safe: { flex: 1 },
  flex: { flex: 1 },
  orb: { position: 'absolute', borderRadius: 999 },
  orbA: {
    width: 260,
    height: 260,
    top: -70,
    right: -60,
    backgroundColor: 'rgba(37, 99, 235, 0.16)',
  },
  orbB: {
    width: 220,
    height: 220,
    top: 180,
    left: -80,
    backgroundColor: 'rgba(245, 158, 11, 0.14)',
  },
  orbC: {
    width: 160,
    height: 160,
    bottom: -50,
    right: -30,
    backgroundColor: 'rgba(13, 148, 136, 0.1)',
  },
  scroll: {
    flexGrow: 1,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.lg,
    paddingBottom: spacing.xl,
    justifyContent: 'center',
  },
  brand: { alignItems: 'center', marginBottom: spacing.xl },
  mark: {
    width: 46,
    height: 46,
    borderRadius: 15,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: colors.shadow,
    shadowOpacity: 0.28,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 8 },
    elevation: 6,
  },
  brandName: {
    marginTop: spacing.md,
    fontSize: fontSize.h1,
    fontWeight: '800',
    color: colors.text,
    letterSpacing: 0.4,
  },
  brandSub: {
    marginTop: 6,
    fontSize: fontSize.small,
    color: colors.muted,
    textAlign: 'center',
  },
  card: {
    backgroundColor: colors.card,
    borderRadius: radius,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
    shadowColor: colors.shadow,
    shadowOpacity: 0.1,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 14 },
    elevation: 5,
  },
  badgeRow: { flexDirection: 'row', alignItems: 'center' },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.good, marginRight: 7 },
  badgeText: { fontSize: fontSize.caption, color: colors.muted, letterSpacing: 0.2 },
  chart: { alignSelf: 'center', marginTop: spacing.md, marginBottom: spacing.sm },
  tabs: {
    flexDirection: 'row',
    backgroundColor: colors.cardAlt,
    borderRadius: radiusSm,
    padding: 4,
    marginBottom: spacing.lg,
  },
  tab: { flex: 1, paddingVertical: 9, borderRadius: radiusSm - 2, alignItems: 'center' },
  tabOn: {
    backgroundColor: colors.card,
    shadowColor: colors.shadow,
    shadowOpacity: 0.12,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  tabText: { fontSize: fontSize.body, color: colors.muted, fontWeight: '600' },
  tabTextOn: { color: colors.primary },
  label: { fontSize: fontSize.small, color: colors.textDim, fontWeight: '600', marginBottom: 6 },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    backgroundColor: colors.cardAlt,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radiusSm,
    paddingHorizontal: spacing.md,
    height: 48,
  },
  inputWrapOn: {
    backgroundColor: colors.card,
    borderColor: colors.primary,
    shadowColor: colors.primary,
    shadowOpacity: 0.18,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 0 },
  },
  input: { flex: 1, fontSize: fontSize.body, color: colors.text, paddingVertical: 0 },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: 'rgba(224, 69, 63, 0.08)',
    borderRadius: radiusSm,
    paddingHorizontal: spacing.md,
    paddingVertical: 9,
    marginTop: spacing.md,
  },
  errorText: { flex: 1, fontSize: fontSize.small, color: colors.bad },
  cta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.primary,
    borderRadius: radiusSm,
    height: 50,
    marginTop: spacing.lg,
    shadowColor: colors.primary,
    shadowOpacity: 0.32,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 8 },
    elevation: 4,
  },
  ctaPressed: { transform: [{ scale: 0.985 }], shadowOpacity: 0.2 },
  ctaBusy: { opacity: 0.7 },
  ctaText: { color: colors.onPrimary, fontSize: fontSize.title, fontWeight: '700' },
  hint: {
    marginTop: spacing.md,
    fontSize: fontSize.caption,
    color: colors.muted,
    textAlign: 'center',
  },
  stats: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.lg },
  stat: {
    flex: 1,
    backgroundColor: colors.card,
    borderRadius: radiusSm,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: spacing.md,
    alignItems: 'center',
  },
  statValue: { fontSize: fontSize.title, fontWeight: '800', color: colors.primary },
  statLabel: { marginTop: 2, fontSize: fontSize.caption, color: colors.muted },
});