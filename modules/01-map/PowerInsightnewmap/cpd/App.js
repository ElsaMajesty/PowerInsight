// App 入口 + 导航
// Tabs: Map, Weather, Price, Supply, Forecast, Devices.
// 前四个对应四类数据板块，设备页是唯一发 POST 的页面。
import React, { useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import Svg, { Circle, Path } from 'react-native-svg';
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
            <Tab.Screen name="地图" options={{ title: 'Map', tabBarIcon: mapIcon }} component={MapScreen} />
            <Tab.Screen name="Weather" component={WeatherScreen} options={{
              tabBarIcon: ({ color, size }) => (
                <Svg width={size} height={size} viewBox="0 0 24 24">
                  <Path d="M6 18a4 4 0 0 1-.7-7.94 6 6 0 0 1 11.48 1.1A3.5 3.5 0 1 1 18 18H6Z"
                    fill="none" stroke={color} strokeWidth={1.7} strokeLinejoin="round" />
                </Svg>
              ),
            }} />
            <Tab.Screen name="电价" options={{ title: 'Price', tabBarIcon: priceIcon }} component={PriceScreen} />
            <Tab.Screen name="供需" options={{ title: 'Supply', tabBarIcon: supplyIcon }} component={SupplyScreen} />
            <Tab.Screen name="预测" options={{ title: 'Forecast', tabBarIcon: forecastIcon }} component={ForecastScreen} />
            <Tab.Screen name="设备" options={{ title: 'Devices', tabBarIcon: devicesIcon }} component={DeviceScreen} />
          </Tab.Navigator>
        </NavigationContainer>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
