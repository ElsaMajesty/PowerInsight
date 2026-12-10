// App 入口 + 导航
// 五个 Tab：地图 / 电价 / 供需 / 预测 / 设备
// 前四个对应四类数据板块，设备页是唯一发 POST 的页面。
// 登录门：未登录先显示 LoginScreen，登录后进 Tab。
// 会话状态放在这里，通过 props 往下传（课程要求：数据往下、事件往上）。
import React, { useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import { NavigationContainer } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import MapScreen from './src/screens/MapScreen';
import PriceScreen from './src/screens/PriceScreen';
import SupplyScreen from './src/screens/SupplyScreen';
import ForecastScreen from './src/screens/ForecastScreen';
import DeviceScreen from './src/screens/DeviceScreen';
import LoginScreen from './src/screens/LoginScreen';
import { appConfig } from './src/theme';

const Tab = createBottomTabNavigator();
const { colors } = appConfig;

export default function App() {
  // session = null 表示未登录；登录页通过 onLogin 把会话抛上来
  const [session, setSession] = useState(null);

  if (!session) {
    return (
      <SafeAreaProvider>
        <StatusBar style="light" />
        <LoginScreen onLogin={setSession} />
      </SafeAreaProvider>
    );
  }

  return (
    <SafeAreaProvider>
      <NavigationContainer>
        <StatusBar style="light" />
        <Tab.Navigator
          screenOptions={{
            headerShown: false,
            tabBarStyle: { backgroundColor: colors.card, borderTopColor: colors.border },
            tabBarActiveTintColor: colors.primary,
            tabBarInactiveTintColor: colors.muted,
          }}
        >
          <Tab.Screen name="地图" component={MapScreen} />
          <Tab.Screen name="电价" component={PriceScreen} />
          <Tab.Screen name="供需" component={SupplyScreen} />
          <Tab.Screen name="预测" component={ForecastScreen} />
          <Tab.Screen name="设备" component={DeviceScreen} />
        </Tab.Navigator>
      </NavigationContainer>
    </SafeAreaProvider>
  );
}
