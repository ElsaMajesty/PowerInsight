import React, { useEffect, useRef } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';
import { appConfig } from '../theme';

const { colors } = appConfig;

export default function AuroraBackground({ children }) {
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const timing = (toValue) => Animated.timing(progress, {
      toValue, duration: 11000, easing: Easing.inOut(Easing.sin),
      useNativeDriver: Platform.OS !== 'web', isInteraction: false,
    });
    const motion = Animated.loop(Animated.sequence([timing(1), timing(0)]));
    let active = true;
    const update = (reduced) => {
      motion.stop();
      progress.setValue(0);
      if (active && !reduced) motion.start();
    };
    const preference = Platform.OS === 'web' && typeof window !== 'undefined'
      ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    const onPreference = (event) => update(event.matches);
    let subscription;
    if (preference) {
      update(preference.matches);
      preference.addEventListener('change', onPreference);
    } else {
      AccessibilityInfo.isReduceMotionEnabled().then(reduced => { if (active) update(reduced); });
      subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', update);
    }
    return () => {
      active = false;
      motion.stop();
      subscription?.remove();
      preference?.removeEventListener('change', onPreference);
    };
  }, [progress]);

  const glow = (id, color, style, from, to) => (
    <Animated.View style={[styles.glow, style, { transform: [
      { translateX: progress.interpolate({ inputRange: [0, 1], outputRange: [from, to] }) },
      { translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [-20, 36] }) },
    ] }]}>
      <Svg width="100%" height="100%" viewBox="0 0 100 100">
        <Defs><RadialGradient id={id}>
          <Stop offset="0" stopColor={color} stopOpacity={0.35} />
          <Stop offset="1" stopColor={color} stopOpacity={0} />
        </RadialGradient></Defs>
        <Circle cx="50" cy="50" r="50" fill={'url(#' + id + ')'} />
      </Svg>
    </Animated.View>
  );

  return (
    <View style={styles.root}>
      <View pointerEvents="none" accessible={false} style={StyleSheet.absoluteFill}>
        {glow('aurora-blue', '#6B9BFF', { left: -155, top: -140 }, -10, 100)}
        {glow('aurora-teal', '#73CCD1', { right: -165, bottom: -115 }, 40, -90)}

      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, overflow: 'hidden' },
  glow: { position: 'absolute', width: 510, height: 510 },
});
