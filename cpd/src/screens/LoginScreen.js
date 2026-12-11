// Sign-in screen.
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

import { appConfig } from '../theme';
import useReducedMotion from '../hooks/useReducedMotion';
import GlassSurface from '../components/GlassSurface';
import AuroraBackground from '../components/AuroraBackground';
import { useAuth } from '../context/AuthContext';
import { getServerHost, saveServerHost } from '../config';
import { describeError } from '../api/client';

const { colors, spacing, fontSize, radiusSm } = appConfig;

export default function LoginScreen() {
  const { signIn, signingIn, error } = useAuth();
  const [username, setUsername] = useState('张宝琦');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [focusField, setFocusField] = useState(null);

  const [showConnection, setShowConnection] = useState(false);
  const [server, setServer] = useState(getServerHost);
  const [connection, setConnection] = useState(null);
  const [checking, setChecking] = useState(false);

  async function connect() {
    if (checking) return;
    setChecking(true);
    setConnection(null);
    try {
      await saveServerHost(server);
      setServer(getServerHost());
      setConnection({ text: 'Data service and Node-RED connected.' });
    } catch (error) {
      setConnection({ text: error.message, failed: true });
    } finally {
      setChecking(false);
    }
  }

  const reduced = useReducedMotion();
  const progress = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (reduced) { progress.setValue(1); return undefined; }
    progress.setValue(0);
    const entrance = Animated.timing(progress, {
      toValue: 1, duration: 240, easing: Easing.out(Easing.cubic),
      useNativeDriver: Platform.OS !== 'web', isInteraction: false,
    });
    entrance.start();
    return () => entrance.stop();
  }, [progress, reduced]);

  const appearance = {
    opacity: progress.interpolate({ inputRange: [0, 1], outputRange: [0.82, 1] }),
    transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }],
  };

  const submit = () => {
    if (signingIn || checking) return;
    signIn(username.trim(), password);
  };

  return (
    <AuroraBackground>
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
              style={[styles.brand, appearance]}
            >
              <View style={styles.mark}>
                <Ionicons name="flash" size={25} color={colors.primary} />
              </View>
              <Text style={styles.brandName}>Power<Text style={styles.brandAccent}>Insight</Text></Text>
            </Animated.View>

            <Animated.View
              style={[styles.card, appearance]}
            >
              <Text accessibilityRole="header" style={styles.formTitle}>Sign in</Text>
              <Text style={styles.label}>Username</Text>
              <View style={[styles.inputWrap, focusField === 'username' && styles.inputWrapOn]}>
                <Ionicons name="person-outline" size={17} color={colors.muted} />
                <TextInput
                  style={styles.input}
                  value={username}
                  onChangeText={setUsername}
                  autoComplete="username"
                  autoCapitalize="none"
                  autoCorrect={false}
                  placeholder="Enter your username"
                  placeholderTextColor={colors.muted}
                  onFocus={() => setFocusField('username')}
                  onBlur={() => setFocusField(null)}
                />
              </View>

              <Text style={[styles.label, { marginTop: spacing.md }]}>
                Password
              </Text>
              <View style={[styles.inputWrap, focusField === 'password' && styles.inputWrapOn]}>
                <Ionicons name="lock-closed-outline" size={17} color={colors.muted} />
                <TextInput
                  style={styles.input}
                  value={password}
                  onChangeText={setPassword}
                  autoComplete="current-password"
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
                accessibilityRole="button"
                onPress={submit}
                disabled={signingIn || checking}
                style={({ pressed }) => [
                  styles.cta,
                  pressed && !reduced && styles.ctaPressed,
                  signingIn && styles.ctaBusy,
                ]}
              >
                <GlassSurface radius={radiusSm} tinted />
                <Text style={styles.ctaText}>
                  {signingIn ? 'Submitting…' : 'Sign in'}
                </Text>
                <Ionicons name="arrow-forward" size={17} color={colors.onPrimary} />
              </Pressable>

              {Platform.OS === 'android' && (
                <View style={styles.connection}>
                  <Pressable accessibilityRole="button" onPress={() => setShowConnection(value => !value)} style={styles.connectionButton}>
                    <Text style={styles.connectionLink}>Server connection</Text>
                  </Pressable>
                  {showConnection && (
                    <>
                      <Text style={styles.label}>Computer address</Text>
                      <View style={styles.inputWrap}>
                        <TextInput accessibilityLabel="Computer address" style={styles.input} value={server}
                          editable={!checking} onChangeText={value => { setServer(value); setConnection(null); }}
                          autoCapitalize="none" autoCorrect={false} keyboardType="url" onSubmitEditing={connect} />
                      </View>
                      <Pressable accessibilityRole="button" disabled={checking || signingIn} onPress={connect} style={styles.connectionButton}>
                        <Text style={styles.connectionLink}>{checking ? 'Checking…' : 'Check and save'}</Text>
                      </Pressable>
                      {connection && <Text accessibilityLiveRegion="polite" style={connection.failed ? styles.errorText : styles.connectionLink}>{connection.text}</Text>}
                    </>
                  )}
                </View>
              )}
            </Animated.View>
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
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.lg,
    paddingBottom: spacing.xl,
    justifyContent: 'center',
  },
  brand: { alignItems: 'center', marginBottom: spacing.lg },
  mark: {
    width: 46,
    height: 46,
    borderRadius: 15,
    backgroundColor: '#ffffffd6',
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
    fontSize: 36,
    fontWeight: '800',
    color: colors.text,
    letterSpacing: 0.4,
  },
  brandAccent: { color: colors.primary },
  formTitle: { fontSize: 26, fontWeight: '800', color: colors.text, marginBottom: 18 },
  card: {
    backgroundColor: 'rgba(237,247,255,0.40)', borderRadius: 30,
    padding: 24, borderWidth: 1, borderColor: '#ffffffeb',
    ...Platform.select({ web: { backdropFilter: 'blur(20px) saturate(145%)', boxShadow: '0 14px 38px #406aa32a' } }),
  },
  label: { fontSize: fontSize.small, color: colors.textDim, fontWeight: '600', marginBottom: 6 },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    backgroundColor: 'rgba(255,255,255,0.60)',
    borderWidth: 1,
    borderColor: "#ffffffcf",
    borderRadius: radiusSm,
    paddingHorizontal: spacing.md,
    height: 48,
  },
  inputWrapOn: {
    backgroundColor: colors.card,
    borderColor: colors.primary,
    shadowColor: colors.primary,
    shadowOpacity: 0,
    shadowRadius: 0,
    shadowOffset: { width: 0, height: 0 },
  },
  input: { flex: 1, fontSize: fontSize.body, color: colors.text, paddingVertical: 0, ...Platform.select({ web: { outlineStyle: 'none' } }) },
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
  connection: { marginTop: 8, gap: 4 },
  connectionButton: { alignSelf: 'center', justifyContent: 'center', minHeight: 44 },
  connectionLink: { color: colors.primary, fontWeight: '600', textAlign: 'center' },
  ctaPressed: { transform: [{ scale: 0.985 }], shadowOpacity: 0.2 },
  ctaBusy: { opacity: 0.7 },
  ctaText: { color: colors.onPrimary, fontSize: fontSize.title, fontWeight: '700' },
});
