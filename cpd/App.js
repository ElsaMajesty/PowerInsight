// App 入口 + 导航
// 鉴权门：未登录 → LoginScreen；登录后 → 五个 Tab：地图 / 电价 / 供需 / 预测 / 设备
// 前四个读本地 SQLite 数据服务（1881），设备页读 Node-RED（1880）并可下发指令。
import React from 'react';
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
  地图: ['map', 'map-outline'],
  电价: ['flash', 'flash-outline'],
  供需: ['speedometer', 'speedometer-outline'],
  预测: ['trending-up', 'trending-up-outline'],
  设备: ['battery-charging', 'battery-charging-outline'],
};

// 让导航容器的底色与页面一致，避免切 Tab 时闪白
const navTheme = {
  ...DefaultTheme,
  dark: true,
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

function Root() {
  const { user } = useAuth();
  return user ? (
    <AppProvider>
      <ErrorBoundary>
          <NavigationContainer theme={navTheme}>
            <StatusBar style="light" />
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
              <Tab.Screen name="地图" component={MapScreen} />
              <Tab.Screen name="电价" component={PriceScreen} />
              <Tab.Screen name="供需" component={SupplyScreen} />
              <Tab.Screen name="预测" component={ForecastScreen} />
              <Tab.Screen name="设备" component={DeviceScreen} />
            </Tab.Navigator>
          </NavigationContainer>
      </ErrorBoundary>
    </AppProvider>
  ) : (
    <LoginScreen />
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <ErrorBoundary>
          <Root />
        </ErrorBoundary>
      </AuthProvider>
    </SafeAreaProvider>
  );
}
