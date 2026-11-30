// App 入口 + 导航（负责人：M1 / M4）
// 四个 Tab：首页 / 电价 / 预测 / 设备
import React from 'react';
import { StatusBar } from 'expo-status-bar';
import { NavigationContainer } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';

import HomeScreen from './src/screens/HomeScreen';
import PriceScreen from './src/screens/PriceScreen';
import ForecastScreen from './src/screens/ForecastScreen';
import DeviceScreen from './src/screens/DeviceScreen';
import { appConfig } from './src/theme';

const Tab = createBottomTabNavigator();
const { colors } = appConfig;

export default function App() {
  return (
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
        <Tab.Screen name="首页" component={HomeScreen} />
        <Tab.Screen name="电价" component={PriceScreen} />
        <Tab.Screen name="预测" component={ForecastScreen} />
        <Tab.Screen name="设备" component={DeviceScreen} />
      </Tab.Navigator>
    </NavigationContainer>
  );
}
