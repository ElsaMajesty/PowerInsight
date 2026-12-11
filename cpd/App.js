// App entry and navigation.
import React, { useEffect, useRef, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import * as NavigationBar from 'expo-navigation-bar';
import { NavigationContainer, DefaultTheme, useIsFocused } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Animated, AppState, Easing, Platform, ScrollView } from 'react-native';
import useReducedMotion from './src/hooks/useReducedMotion';
import { PasswordForm } from './src/components/AccountSettings';
import GlassTabBar from './src/components/GlassTabBar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';
import AuroraBackground from './src/components/AuroraBackground';

import MapScreen from './src/screens/MapScreen';
import WeatherScreen from './src/screens/WeatherScreen';
import PriceScreen from './src/screens/PriceScreen';
import SupplyScreen from './src/screens/SupplyScreen';
import ForecastScreen from './src/screens/ForecastScreen';
import DeviceScreen from './src/screens/DeviceScreen';
import ErrorBoundary from './src/components/ErrorBoundary';
import LoginScreen from './src/screens/LoginScreen';
import { AppProvider } from './src/context/AppContext';
import { AuthProvider, useAuth } from './src/context/AuthContext';
import { loadServerHost } from './src/config';
import { appConfig } from './src/theme';

const Tab = createBottomTabNavigator();
const { colors } = appConfig;

const navigationIcons = {
  Map: { path: 'M3 5.8 9 3l6 2.8L21 3v15.2L15 21l-6-2.8L3 21V5.8ZM9 3v15.2m6-12.4V21' },
  Price: { path: 'M3.1 12.9 13 3h6.5A1.5 1.5 0 0 1 21 4.5V11l-9.9 9.9a1.5 1.5 0 0 1-2.1 0L3.1 15a1.5 1.5 0 0 1 0-2.1ZM16.3 6.9a1.15 1.15 0 1 0 2.3 0 1.15 1.15 0 0 0-2.3 0Z', solid: true },
  Supply: { path: 'M3.5 16 9 10.5l5 4 6.5-7', points: [[3.5, 16], [9, 10.5], [14, 14.5], [20.5, 7.5]] },
  Forecast: { path: 'M3 17.5 9.5 11l4.5 3.5L21 7m-5.5 0H21v5.5' },
  Devices: { path: 'M7 4.5h10A2.5 2.5 0 0 1 19.5 7v10a2.5 2.5 0 0 1-2.5 2.5H7A2.5 2.5 0 0 1 4.5 17V7A2.5 2.5 0 0 1 7 4.5ZM8 8h8v8H8ZM8 2.5v2m4-2v2m4-2v2m-8 15v2m4-2v2m4-2v2M2.5 8h2m-2 4h2m-2 4h2m15-8h2m-2 4h2m-2 4h2' },
};

function navigationIcon(name) {
  const { path, solid, points } = navigationIcons[name];
  return ({ color, size }) => (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d={path} fill={solid ? color : 'none'} fillRule="evenodd"
        stroke={solid ? 'none' : color} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" />
      {points?.map(([x, y]) => <Circle key={x} cx={x} cy={y} r={1.55} fill={color} />)}
    </Svg>
  );
}

const mapIcon = navigationIcon('Map');
const priceIcon = navigationIcon('Price');
const supplyIcon = navigationIcon('Supply');
const forecastIcon = navigationIcon('Forecast');
const devicesIcon = navigationIcon('Devices');

// Keep the navigation background in sync with the pages so tab switches do not flash white.
const navTheme = {
  ...DefaultTheme,
  dark: false,
  colors: {
    ...DefaultTheme.colors,
    primary: colors.primary,
    background: 'transparent',
    card: colors.card,
    text: colors.text,
    border: colors.border,
    notification: colors.accent,
  },
};

function Scene({ children }) {
  const focused = useIsFocused();
  const reduced = useReducedMotion();
  const progress = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (!focused || reduced) { progress.setValue(1); return undefined; }
    progress.setValue(0);
    const animation = Animated.timing(progress, { toValue: 1, duration: 220, easing: Easing.out(Easing.cubic),
      useNativeDriver: Platform.OS !== 'web', isInteraction: false });
    animation.start();
    return () => animation.stop();
  }, [focused, reduced, progress]);
  return <Animated.View style={{ flex: 1, opacity: progress.interpolate({ inputRange: [0, 1], outputRange: [0.86, 1] }),
    transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [4, 0] }) }] }}>{children}</Animated.View>;
}

function Tabs() {
  return (
    <NavigationContainer theme={navTheme}>
      <Tab.Navigator
        tabBar={(props) => <GlassTabBar {...props} />}
        screenOptions={{ headerShown: false }}
      >
        <Tab.Screen name="Map" options={{ tabBarIcon: mapIcon }}>{props => <Scene><MapScreen {...props} /></Scene>}</Tab.Screen>
        <Tab.Screen name="Weather" options={{ tabBarIcon: ({ color, size }) => (
          <Svg width={size} height={size} viewBox="0 0 24 24">
            <Path d="M6 18a4 4 0 0 1-.7-7.94 6 6 0 0 1 11.48 1.1A3.5 3.5 0 1 1 18 18H6Z"
              fill="none" stroke={color} strokeWidth={1.7} strokeLinejoin="round" />
          </Svg>
        ) }}>
          {props => <Scene><SafeAreaView style={{ flex: 1 }} edges={['top', 'left', 'right']}><WeatherScreen {...props} /></SafeAreaView></Scene>}
        </Tab.Screen>
        <Tab.Screen name="Prices" options={{ tabBarIcon: priceIcon }}>{props => <Scene><PriceScreen {...props} /></Scene>}</Tab.Screen>
        <Tab.Screen name="Supply" options={{ tabBarIcon: supplyIcon }}>{props => <Scene><SupplyScreen {...props} /></Scene>}</Tab.Screen>
        <Tab.Screen name="Forecast" options={{ tabBarIcon: forecastIcon }}>{props => <Scene><ForecastScreen {...props} /></Scene>}</Tab.Screen>
        <Tab.Screen name="Devices" options={{ tabBarIcon: devicesIcon }}>{props => <Scene><DeviceScreen {...props} /></Scene>}</Tab.Screen>
      </Tab.Navigator>
    </NavigationContainer>
  );
}

function Root() {
  const { user } = useAuth();

  if (!user) return <LoginScreen />;
  if (user.mustChangePassword) return <AuroraBackground>
    <SafeAreaView style={{ flex: 1 }}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 20 }}>
        <PasswordForm required />
      </ScrollView>
    </SafeAreaView>
  </AuroraBackground>;

  return (
    <AppProvider>
      <ErrorBoundary>
        <AuroraBackground><Tabs /></AuroraBackground>
      </ErrorBoundary>
    </AppProvider>
  );
}

export default function App() {
  const [ready, setReady] = useState(Platform.OS !== 'android');
  useEffect(() => {
    if (Platform.OS === 'android') loadServerHost().finally(() => setReady(true));
  }, []);
  useEffect(() => {
    if (Platform.OS !== 'android') return undefined;
    async function applySystemBar() {
      try {
        await NavigationBar.setPositionAsync('absolute');
        await NavigationBar.setBackgroundColorAsync('#ffffff00');
        await NavigationBar.setButtonStyleAsync('dark');
      } catch {
        await NavigationBar.setBackgroundColorAsync(colors.bg).catch(() => {});
      }
    }
    applySystemBar();
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') applySystemBar();
    });
    return () => subscription.remove();
  }, []);

  return (
    <SafeAreaProvider style={{ backgroundColor: colors.bg }}>
      <AuthProvider>
        <ErrorBoundary>
          <StatusBar style="dark" />
          {ready ? <Root /> : null}
        </ErrorBoundary>
      </AuthProvider>
    </SafeAreaProvider>
  );
}