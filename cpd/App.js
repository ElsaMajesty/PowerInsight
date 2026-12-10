// App entry and navigation.
// Signed out -> LoginScreen. Signed in -> four bottom tabs: Map / Prices / Supply / Forecast.
// The storage device screen sits behind the device button in the Map header, with a back button inside.
import React, { useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import { NavigationContainer, DefaultTheme } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import MapScreen from './src/screens/MapScreen';
import PriceScreen from './src/screens/PriceScreen';
import SupplyScreen from './src/screens/SupplyScreen';
import ForecastScreen from './src/screens/ForecastScreen';
import DeviceScreen from './src/screens/DeviceScreen';
import ErrorBoundary from './src/components/ErrorBoundary';
import LoginScreen from './src/screens/LoginScreen';
import { AppProvider } from './src/context/AppContext';
import { AuthProvider, useAuth } from './src/context/AuthContext';
import { appConfig } from './src/theme';

const Tab = createBottomTabNavigator();
const { colors } = appConfig;

const TAB_ICONS = {
  Map: ['map', 'map-outline'],
  Prices: ['flash', 'flash-outline'],
  Supply: ['speedometer', 'speedometer-outline'],
  Forecast: ['trending-up', 'trending-up-outline'],
};

// Keep the navigation background in sync with the pages so tab switches do not flash white.
const navTheme = {
  ...DefaultTheme,
  dark: false,
  colors: {
    ...DefaultTheme.colors,
    primary: colors.primary,
    background: colors.bg,
    card: colors.card,
    text: colors.text,
    border: colors.border,
    notification: colors.accent,
  },
};

function Tabs({ onOpenDevice }) {
  return (
    <NavigationContainer theme={navTheme}>
      <Tab.Navigator
        screenOptions={({ route }) => ({
          headerShown: false,
          tabBarActiveTintColor: colors.primary,
          tabBarInactiveTintColor: colors.muted,
          tabBarStyle: {
            backgroundColor: colors.card,
            borderTopColor: colors.border,
            borderTopWidth: 1,
            height: 58,
            paddingBottom: 6,
            paddingTop: 4,
          },
          tabBarLabelStyle: { fontSize: 11 },
          tabBarIcon: ({ focused, color, size }) => {
            const pair = TAB_ICONS[route.name] || ['ellipse', 'ellipse-outline'];
            return <Ionicons name={focused ? pair[0] : pair[1]} size={size - 2} color={color} />;
          },
        })}
      >
        <Tab.Screen name="Map">
          {(props) => <MapScreen {...props} onOpenDevice={onOpenDevice} />}
        </Tab.Screen>
        <Tab.Screen name="Prices" component={PriceScreen} />
        <Tab.Screen name="Supply" component={SupplyScreen} />
        <Tab.Screen name="Forecast" component={ForecastScreen} />
      </Tab.Navigator>
    </NavigationContainer>
  );
}

function Root() {
  const { user } = useAuth();
  const [deviceOpen, setDeviceOpen] = useState(false);

  if (!user) return <LoginScreen />;

  return (
    <AppProvider>
      <ErrorBoundary>
        {deviceOpen ? (
          <DeviceScreen onClose={() => setDeviceOpen(false)} />
        ) : (
          <Tabs onOpenDevice={() => setDeviceOpen(true)} />
        )}
      </ErrorBoundary>
    </AppProvider>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <ErrorBoundary>
          <StatusBar style="dark" />
          <Root />
        </ErrorBoundary>
      </AuthProvider>
    </SafeAreaProvider>
  );
}