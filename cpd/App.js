import React from 'react';
import { StatusBar } from 'expo-status-bar';
import { NavigationContainer } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';

import MapScreen from './src/screens/MapScreen';
import PriceScreen from './src/screens/PriceScreen';
import SupplyScreen from './src/screens/SupplyScreen';
import ForecastScreen from './src/screens/ForecastScreen';
import DeviceScreen from './src/screens/DeviceScreen';
import { appConfig, lightPageConfig } from './src/theme';

const Tab = createBottomTabNavigator();
const { colors } = appConfig;

const TAB_ICONS = {
  地图: ['map', 'map-outline'],
  电价: ['pricetag', 'pricetag-outline'],
  供需: ['analytics', 'analytics-outline'],
  预测: ['trending-up', 'trending-up-outline'],
  设备: ['hardware-chip', 'hardware-chip-outline'],
};

export default function App() {
  return (
    <NavigationContainer>
      <StatusBar style="light" />
      <Tab.Navigator
        screenOptions={({ route }) => {
          const [activeIcon, inactiveIcon] = TAB_ICONS[route.name] || ['ellipse', 'ellipse-outline'];
          const lightPage = route.name === '电价' || route.name === '供需';
          const themeColors = lightPage ? lightPageConfig.colors : colors;
          return {
            headerShown: false,
            tabBarStyle: {
              backgroundColor: lightPage ? themeColors.bg : colors.card,
              borderTopColor: themeColors.border,
            },
            tabBarActiveTintColor: themeColors.primary,
            tabBarInactiveTintColor: themeColors.muted,
            tabBarIcon: ({ focused, color, size }) => (
              <Ionicons name={focused ? activeIcon : inactiveIcon} size={size} color={color} />
            ),
          };
        }}
      >
        <Tab.Screen name="地图" component={MapScreen} />
        <Tab.Screen name="电价" component={PriceScreen} options={{ tabBarLabel: 'Price' }} />
        <Tab.Screen name="供需" component={SupplyScreen} options={{ tabBarLabel: 'Supply' }} />
        <Tab.Screen name="预测" component={ForecastScreen} />
        <Tab.Screen name="设备" component={DeviceScreen} />
      </Tab.Navigator>
    </NavigationContainer>
  );
}
