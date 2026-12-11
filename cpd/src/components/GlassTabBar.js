import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import useReducedMotion from '../hooks/useReducedMotion';
import GlassSurface from './GlassSurface';
import { appConfig } from '../theme';

const { colors } = appConfig;
const nativeDriver = Platform.OS !== 'web';

export default function GlassTabBar({ state, descriptors, navigation }) {
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const [width, setWidth] = useState(0);
  const position = useRef(new Animated.Value(state.index)).current;
  const stretch = useRef(new Animated.Value(1)).current;
  const itemWidth = Math.max(0, width - 8) / state.routes.length;

  useEffect(() => {
    position.stopAnimation();
    if (reduced) return position.setValue(state.index);
    const transition = Animated.spring(position, {
      toValue: state.index, useNativeDriver: nativeDriver, stiffness: 292, damping: 26, mass: 0.78,
    });
    transition.start();
    return () => transition.stop();
  }, [state.index, position, reduced]);

  const press = (value) => {
    if (reduced) return;
    if (value === 1) {
      Animated.spring(stretch, { toValue: 1, stiffness: 330, damping: 24, mass: 0.65,
        useNativeDriver: nativeDriver, isInteraction: false }).start();
      return;
    }
    Animated.timing(stretch, { toValue: value, duration: 105, easing: Easing.out(Easing.quad),
      useNativeDriver: nativeDriver, isInteraction: false }).start();
  };

  return (
    <View style={[styles.area, { paddingBottom: Math.max(6, insets.bottom), paddingLeft: Math.max(8, insets.left),
      paddingRight: Math.max(8, insets.right) }]}>
      <View style={styles.dock} onLayout={event => setWidth(event.nativeEvent.layout.width)}>
        <GlassSurface radius={29} strong />
        {itemWidth > 0 && <Animated.View pointerEvents="none" style={[styles.lens, {
          width: Math.max(0, itemWidth - 2),
          transform: [{ translateX: Animated.multiply(position, itemWidth) }, { scaleX: stretch }],
        }]}><GlassSurface radius={25} /></Animated.View>}
        {state.routes.map((route, index) => {
          const active = state.index === index;
          const { options } = descriptors[route.key];
          const color = active ? colors.primary : colors.textDim;
          return <Pressable key={route.key} accessibilityRole="tab" accessibilityLabel={options.tabBarAccessibilityLabel || route.name}
            accessibilityState={{ selected: active }} onPressIn={() => press(1.08)} onPressOut={() => press(1)}
            onLongPress={() => navigation.emit({ type: 'tabLongPress', target: route.key })}
            onPress={() => {
              const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
              if (!active && !event.defaultPrevented) navigation.navigate(route.name, route.params);
            }} style={({ pressed }) => [styles.item, pressed && !reduced && styles.pressed]}>
            {options.tabBarIcon?.({ focused: active, color, size: 22 })}
            <Text allowFontScaling={false} style={[styles.label, { color }, active && styles.active]}>{options.tabBarLabel || route.name}</Text>
          </Pressable>;
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  area: { paddingTop: 4, backgroundColor: 'transparent' },
  dock: { alignSelf: 'center', width: '100%', maxWidth: 670, flexDirection: 'row', minHeight: 57, padding: 4,
    borderRadius: 29, borderWidth: 1, borderColor: '#ffffffdd', backgroundColor: 'rgba(228,240,255,0.28)',
    shadowColor: '#42669c', shadowOpacity: 0.23, shadowOffset: { width: 0, height: 4 }, shadowRadius: 13, elevation: 3 },
  lens: { position: 'absolute', left: 4, top: 3, bottom: 3, borderRadius: 25, borderWidth: 1, borderColor: '#fff',
    backgroundColor: 'rgba(165,205,255,0.42)', shadowColor: '#5987d4', shadowOpacity: 0.33, shadowRadius: 5,
    shadowOffset: { width: 0, height: 2 } },
  item: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2, minHeight: 48, borderRadius: 26 },
  pressed: { transform: [{ scale: 0.97 }] },
  label: { fontSize: 10, fontWeight: '500' },
  active: { fontWeight: '700' },
});
