import React, { createContext, useContext, useEffect, useState } from 'react';
import { AccessibilityInfo, Platform, StyleSheet, View } from 'react-native';
import { BlurView } from 'expo-blur';
import { GlassView, isGlassEffectAPIAvailable, isLiquidGlassAvailable } from 'expo-glass-effect';
import { LinearGradient } from 'expo-linear-gradient';
import { palette } from './theme';

const ReduceTransparency = createContext(false);

function nativeGlassAvailable() {
  if (Platform.OS !== 'ios') return false;
  try { return isGlassEffectAPIAvailable() && isLiquidGlassAvailable(); }
  catch { return false; }
}
const nativeGlass = nativeGlassAvailable();

export function MaterialProvider({ children }: { children: React.ReactNode }) {
  const [reduceTransparency, setReduceTransparency] = useState(Platform.OS === 'ios');
  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    let active = true;
    void AccessibilityInfo.isReduceTransparencyEnabled().then(value => {
      if (active) setReduceTransparency(value);
    }).catch(() => {});
    const subscription = AccessibilityInfo.addEventListener('reduceTransparencyChanged', setReduceTransparency);
    return () => { active = false; subscription.remove(); };
  }, []);
  return <ReduceTransparency.Provider value={reduceTransparency}>{children}</ReduceTransparency.Provider>;
}

/** A non-interactive material behind controls; it never consumes their taps. */
export const GlassBackdrop = React.memo(function GlassBackdrop({ radius = 16, border = true }: { radius?: number; border?: boolean }) {
  const reduceTransparency = useContext(ReduceTransparency);
  return <View pointerEvents="none" accessible={false} style={[StyleSheet.absoluteFill, { borderRadius: radius, overflow: 'hidden', backgroundColor: reduceTransparency ? palette.surface : 'rgba(24,25,28,0.48)' }]}>
    {!reduceTransparency && (nativeGlass
      ? <GlassView pointerEvents="none" glassEffectStyle="regular" colorScheme="dark" tintColor="rgba(57,60,67,0.32)" isInteractive={false} style={[StyleSheet.absoluteFill, { borderRadius: radius }]} />
      : <BlurView pointerEvents="none" intensity={45} tint="dark" style={StyleSheet.absoluteFill} />)}
    {!reduceTransparency && <LinearGradient pointerEvents="none" colors={['rgba(235,239,247,0.12)', 'rgba(90,94,104,0.04)', 'rgba(0,0,0,0.22)']} locations={[0, 0.45, 1]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />}
    {border && <View style={[StyleSheet.absoluteFill, { borderRadius: radius, borderWidth: 1, borderColor: palette.edge }]} />}
  </View>;
});

export const SilverFill = React.memo(function SilverFill({ radius = 16 }: { radius?: number }) {
  return <LinearGradient pointerEvents="none" colors={['#F1F3F6', '#BBC1CB', '#DDE1E7']} locations={[0, 0.58, 1]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[StyleSheet.absoluteFill, { borderRadius: radius }]} />;
});

export const SceneBackdrop = React.memo(function SceneBackdrop() {
  return <View pointerEvents="none" accessible={false} style={StyleSheet.absoluteFill}>
    <LinearGradient colors={['#1A1B1E', '#0B0B0D', '#050506']} locations={[0, 0.42, 1]} start={{ x: 1, y: 0 }} end={{ x: 0, y: 1 }} style={StyleSheet.absoluteFill} />
  </View>;
});
