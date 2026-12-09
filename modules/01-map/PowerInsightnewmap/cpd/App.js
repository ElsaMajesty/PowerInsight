// App 入口 + 导航
// 五个 Tab：地图 / 电价 / 供需 / 预测 / 设备
// 前四个对应四类数据板块，设备页是唯一发 POST 的页面。
import React, { useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import { NavigationContainer } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { SafeAreaProvider, SafeAreaView, initialWindowMetrics } from 'react-native-safe-area-context';

import MapScreen from './src/screens/MapScreen';
import PriceScreen from './src/screens/PriceScreen';
import SupplyScreen from './src/screens/SupplyScreen';
import ForecastScreen from './src/screens/ForecastScreen';
import DeviceScreen from './src/screens/DeviceScreen';
import { appConfig } from './src/theme';
import { mapColors } from './src/screens/mapPresentation';

const Tab = createBottomTabNavigator();
const { colors } = appConfig;

export default function App() {
  const [onMap, setOnMap] = useState(true);
  const palette = onMap ? mapColors : colors;
  return (
    <SafeAreaProvider initialMetrics={initialWindowMetrics}>
      <SafeAreaView edges={['top', 'left', 'right']} style={{ flex: 1, backgroundColor: palette.bg }}>
        <NavigationContainer onStateChange={(state) => setOnMap(state?.routes[state.index]?.name === '地图')}>
          <StatusBar style={onMap ? 'dark' : 'light'} />
          <Tab.Navigator
            screenOptions={{
              headerShown: false,
              tabBarStyle: { backgroundColor: onMap ? mapColors.bg : colors.card, borderTopColor: palette.border },
              tabBarActiveTintColor: palette.primary,
              tabBarInactiveTintColor: palette.muted,
            }}
          >
            <Tab.Screen name="地图" options={{ title: 'Map' }} component={MapScreen} />
            <Tab.Screen name="电价" options={{ title: 'Price' }} component={PriceScreen} />
            <Tab.Screen name="供需" options={{ title: 'Supply' }} component={SupplyScreen} />
            <Tab.Screen name="预测" options={{ title: 'Forecast' }} component={ForecastScreen} />
            <Tab.Screen name="设备" options={{ title: 'Devices' }} component={DeviceScreen} />
          </Tab.Navigator>
        </NavigationContainer>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
