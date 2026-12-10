// 兜底错误边界：单个页面render error时不至于整屏白掉
import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { appConfig } from '../theme';

const { colors, radius, spacing, fontSize } = appConfig;

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    // 答辩演示时可在这里把信息打到控制units，方便定位
    console.error('[PowerInsight] render error', error, info && info.componentStack);
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <View style={styles.wrap}>
        <Text style={styles.title}>Screen failed to render</Text>
        <Text style={styles.detail}>{String(error && error.message ? error.message : error)}</Text>
        <TouchableOpacity style={styles.btn} onPress={() => this.setState({ error: null })}>
          <Text style={styles.btnText}>Reload</Text>
        </TouchableOpacity>
      </View>
    );
  }
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.bg, alignItems: 'flex-start', justifyContent: 'center', padding: spacing.xl },
  title: { color: colors.bad, fontSize: fontSize.title, fontWeight: '700', marginBottom: spacing.sm },
  detail: { color: colors.muted, fontSize: fontSize.small, lineHeight: 18 },
  btn: { marginTop: spacing.xl, paddingVertical: 9, paddingHorizontal: spacing.xl, borderRadius: radius, borderWidth: 1, borderColor: colors.primary },
  btnText: { color: colors.primary, fontSize: fontSize.body, fontWeight: '600' },
});
