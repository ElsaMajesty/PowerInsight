// 页面骨架与三态（加载 / 错误 / 空）+ 顶部提示条
// 五个页面统一用这里的组件，避免每个页面各写一套。
import React from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { appConfig } from '../theme';
import { describeError } from '../api/client';

const { colors, radius, spacing, fontSize } = appConfig;

export function PageHeader({ title, subtitle, right }) {
  return (
    <View style={styles.header}>
      <View style={{ flex: 1, paddingRight: spacing.sm }}>
        <Text style={styles.h1}>{title}</Text>
        {!!subtitle && <Text style={styles.sub}>{subtitle}</Text>}
      </View>
      {right}
    </View>
  );
}

// 内容页统一外壳：安全区 + 下拉刷新
export function Screen({ children, onRefresh, refreshing = false }) {
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingTop: insets.top + spacing.md, paddingBottom: spacing.xl }}
      refreshControl={
        onRefresh ? (
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.muted} />
        ) : undefined
      }
      keyboardShouldPersistTaps="handled"
    >
      {children}
    </ScrollView>
  );
}

export function Loading({ text = 'Loading data…' }) {
  return (
    <View style={styles.center}>
      <ActivityIndicator color={colors.primary} />
      <Text style={styles.centerText}>{text}</Text>
    </View>
  );
}

export function ErrorState({ error, onRetry }) {
  const info = describeError(error);
  return (
    <View style={styles.center}>
      <Text style={styles.errTitle}>{info.text}</Text>
      {!!info.detail && <Text style={styles.errDetail}>{info.detail}</Text>}
      {!!info.hint && <Text style={styles.errHint}>{info.hint}</Text>}
      <Text style={styles.errCode}>Error code {info.code}</Text>
      {onRetry && (
        <TouchableOpacity style={styles.retry} onPress={onRetry}>
          <Text style={styles.retryText}>Retry</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

export function EmptyState({ text = 'No data', hint }) {
  return (
    <View style={styles.center}>
      <Text style={styles.centerText}>{text}</Text>
      {!!hint && <Text style={styles.errHint}>{hint}</Text>}
    </View>
  );
}

export function Banner({ tone = 'info', title, children }) {
  const toneColor = tone === 'bad' ? colors.bad : tone === 'warn' ? colors.warn : colors.primary;
  return (
    <View style={[styles.banner, { borderLeftColor: toneColor }]}>
      {!!title && <Text style={[styles.bannerTitle, { color: toneColor }]}>{title}</Text>}
      <Text style={styles.bannerBody}>{children}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  header: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: spacing.md },
  h1: { color: colors.text, fontSize: fontSize.h1, fontWeight: '700', letterSpacing: 0.3 },
  sub: { color: colors.muted, fontSize: fontSize.caption + 1, marginTop: 4, lineHeight: 16 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'flex-start', backgroundColor: colors.bg, paddingHorizontal: spacing.xl, paddingVertical: spacing.xl },
  centerText: { color: colors.muted, fontSize: fontSize.body, marginTop: spacing.sm + 2 },
  errTitle: { color: colors.bad, fontSize: fontSize.title, fontWeight: '600', marginBottom: spacing.sm },
  errDetail: { color: colors.textDim, fontSize: fontSize.small, marginBottom: spacing.xs },
  errHint: { color: colors.muted, fontSize: fontSize.small, lineHeight: 18 },
  errCode: { color: colors.border, fontSize: fontSize.caption, marginTop: spacing.sm },
  retry: {
    marginTop: spacing.lg,
    paddingVertical: 9,
    paddingHorizontal: spacing.xl,
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colors.primary,
  },
  retryText: { color: colors.primary, fontSize: fontSize.body, fontWeight: '600' },
  banner: {
    backgroundColor: colors.cardAlt,
    borderRadius: radius,
    borderLeftWidth: 3,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  bannerTitle: { fontSize: fontSize.small, fontWeight: '700', marginBottom: 3 },
  bannerBody: { color: colors.textDim, fontSize: fontSize.small, lineHeight: 18 },
});
