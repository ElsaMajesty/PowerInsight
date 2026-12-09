// App 入口 + 导航
// Tabs: Map, Weather, Price, Supply, Forecast, Devices.
// 前四个对应四类数据板块，设备页是唯一发 POST 的页面。
import React, { useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import Svg, { Path } from 'react-native-svg';
import { NavigationContainer } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { SafeAreaProvider, SafeAreaView, initialWindowMetrics } from 'react-native-safe-area-context';

import MapScreen from './src/screens/MapScreen';
import WeatherScreen from './src/screens/WeatherScreen';
import PriceScreen from './src/screens/PriceScreen';
import SupplyScreen from './src/screens/SupplyScreen';
import ForecastScreen from './src/screens/ForecastScreen';
import DeviceScreen from './src/screens/DeviceScreen';
import { appConfig } from './src/theme';
import { mapColors } from './src/screens/mapPresentation';

const Tab = createBottomTabNavigator();
const { colors } = appConfig;

export default function App() {
  const [lightTab, setLightTab] = useState(true);
  const palette = lightTab ? mapColors : colors;
  return (
    <SafeAreaProvider initialMetrics={initialWindowMetrics}>
      <SafeAreaView edges={['top', 'left', 'right']} style={{ flex: 1, backgroundColor: palette.bg }}>
        <NavigationContainer onStateChange={(state) => setLightTab(['地图', 'Weather'].includes(state?.routes[state.index]?.name))}>
          <StatusBar style={lightTab ? 'dark' : 'light'} />
          <Tab.Navigator
            screenOptions={{
              headerShown: false,
              tabBarLabelPosition: 'below-icon',
              tabBarStyle: { backgroundColor: lightTab ? mapColors.bg : colors.card, borderTopColor: palette.border },
              tabBarActiveTintColor: palette.primary,
              tabBarInactiveTintColor: palette.muted,
            }}
          >
            <Tab.Screen name="地图" options={{ title: 'Map' }} component={MapScreen} />
            <Tab.Screen name="Weather" component={WeatherScreen} options={{
              tabBarIcon: ({ color, size }) => (
                <Svg width={size} height={size} viewBox="0 0 24 24">
                  <Path d="M6 18a4 4 0 0 1-.7-7.94 6 6 0 0 1 11.48 1.1A3.5 3.5 0 1 1 18 18H6Z"
                    fill="none" stroke={color} strokeWidth={1.7} strokeLinejoin="round" />
                </Svg>
              ),
            }} />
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
