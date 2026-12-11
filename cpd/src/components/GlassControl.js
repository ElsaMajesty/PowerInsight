import React, { useEffect, useRef } from 'react';
import { Animated, Platform, Pressable } from 'react-native';
import useReducedMotion from '../hooks/useReducedMotion';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);
const native = Platform.OS !== 'web';

export default function GlassControl({ style, children, ...props }) {
  const reduced = useReducedMotion();
  const scale = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (reduced) scale.setValue(1);
    return () => scale.stopAnimation();
  }, [scale, reduced]);

  const pressIn = () => {
    if (reduced) return;
    Animated.timing(scale, { toValue: 0.966, duration: 95, useNativeDriver: native, isInteraction: false }).start();
  };
  const pressOut = () => {
    if (reduced) return;
    Animated.spring(scale, { toValue: 1, stiffness: 320, damping: 24, mass: 0.62,
      useNativeDriver: native, isInteraction: false }).start();
  };

  return <AnimatedPressable {...props} onPressIn={pressIn} onPressOut={pressOut}
    style={[style, { transform: [{ scale }] }]}>{children}</AnimatedPressable>;
}
