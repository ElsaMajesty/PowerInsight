import { useEffect, useState } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';

export default function useReducedMotion() {
  const [reduced, setReduced] = useState(true);
  useEffect(() => {
    if (Platform.OS === 'web' && typeof window.matchMedia === 'function') {
      const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
      const change = () => setReduced(preference.matches);
      change();
      preference.addEventListener('change', change);
      return () => preference.removeEventListener('change', change);
    }
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled().then(value => { if (active) setReduced(value); });
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
    return () => { active = false; subscription.remove(); };
  }, []);
  return reduced;
}
