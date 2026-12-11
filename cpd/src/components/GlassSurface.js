import React, { useId } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

export default function GlassSurface({ radius = 0, strong = false, tinted = false }) {
  const id = 'glass-' + useId().replace(/[^a-zA-Z0-9]/g, '');
  return (
    <View pointerEvents="none" accessible={false} style={[
      StyleSheet.absoluteFill, styles.surface, { borderRadius: radius },
      Platform.OS === 'web' && strong && { backdropFilter: 'blur(16px) saturate(150%)' },
    ]}>
      <Svg width="100%" height="100%">
        <Defs>
          <LinearGradient id={id} x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0" stopColor="#ffffff" stopOpacity={tinted ? 0.28 : strong ? 0.73 : 0.63} />
            <Stop offset="0.38" stopColor="#ffffff" stopOpacity={tinted ? 0.04 : strong ? 0.28 : 0.19} />
            <Stop offset="1" stopColor={tinted ? "#093a95" : "#bfd6fa"} stopOpacity={tinted ? 0.18 : 0.23} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill={'url(#' + id + ')'} />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  surface: { overflow: 'hidden', borderTopWidth: 1, borderColor: 'rgba(255,255,255,0.85)' },
});
