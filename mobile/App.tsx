import React from 'react';
import { NavigationContainer, DarkTheme } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { HomeProvider } from './src/store';
import { GlassBackdrop, Icon, ThemeProvider, usePalette } from './src/ui';
import { AddDeviceScreen, ConnectHomeScreen, HomeScreen, SettingsScreen } from './src/HomeScreens';
import { RemoteScreen } from './src/RemoteScreen';
import { DeviceDetailsScreen } from './src/DeviceDetailsScreen';
import { RootStack } from './src/types';

const Stack = createNativeStackNavigator<RootStack>();
const Tabs = createBottomTabNavigator();
function HomeTabs() {
  const p = usePalette();
  return <Tabs.Navigator screenOptions={({ route }) => ({ headerLargeTitle: true, headerShadowVisible: false, headerStyle: { backgroundColor: p.background }, headerTitleStyle: { color: p.text }, tabBarStyle: { backgroundColor: 'transparent', borderTopWidth: 0, elevation: 0 }, tabBarBackground: () => <GlassBackdrop radius={0} />, tabBarActiveTintColor: p.tint, tabBarInactiveTintColor: p.secondary, tabBarIcon: ({ color, size }) => <Icon name={route.name === 'Home' ? 'home' : 'settings'} color={color} size={size} /> })}><Tabs.Screen name="Home" component={HomeScreen} options={{ title: 'My home', tabBarLabel: 'Home' }} /><Tabs.Screen name="Settings" component={SettingsScreen} /></Tabs.Navigator>;
}
function Navigation() {
  const p = usePalette();
  return <NavigationContainer theme={{ ...DarkTheme, colors: { ...DarkTheme.colors, primary: p.tint, background: p.background, card: p.background, text: p.text, border: p.line } }}>
    <StatusBar style="light" />
    <Stack.Navigator screenOptions={{ contentStyle: { backgroundColor: p.background }, headerShadowVisible: false, headerBackButtonDisplayMode: 'minimal', headerTintColor: p.tint }}>
      <Stack.Screen name="HomeTabs" component={HomeTabs} options={{ headerShown: false }} />
      <Stack.Screen name="Remote" component={RemoteScreen} options={{ title: 'TV remote' }} />
      <Stack.Screen name="ConnectHome" component={ConnectHomeScreen} options={{ title: 'Connect home' }} />
      <Stack.Screen name="AddDevice" component={AddDeviceScreen} options={{ title: 'Add a device' }} />
      <Stack.Screen name="DeviceDetails" component={DeviceDetailsScreen} options={{ title: 'Device details' }} />
    </Stack.Navigator>
  </NavigationContainer>;
}
export default function App() { return <SafeAreaProvider><ThemeProvider><HomeProvider><Navigation /></HomeProvider></ThemeProvider></SafeAreaProvider>; }
