import React, { createContext, useContext } from 'react';
import { ActivityIndicator, Alert, Platform, Pressable, StyleSheet, Text, TextInput, TextInputProps, View } from 'react-native';
import { Icon as PlatformIcon } from './icons';
import * as Haptics from 'expo-haptics';
import { palette, Palette } from './theme';
import { GlassBackdrop, MaterialProvider, SceneBackdrop, SilverFill } from './materials';

export { GlassBackdrop, SilverFill } from './materials';
export type { Palette } from './theme';
const Theme = createContext<Palette>(palette);
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  return <Theme.Provider value={palette}><MaterialProvider>{children}</MaterialProvider></Theme.Provider>;
}
export const usePalette = () => useContext(Theme);

export function Screen({ children }: { children: React.ReactNode }) {
  return <View style={{ flex: 1, backgroundColor: palette.background }}><SceneBackdrop />{children}</View>;
}
export function Icon({ name, size = 23, color }: { name: string; size?: number; color?: string }) {
  const p = usePalette();
  return <PlatformIcon name={name} size={size} color={color || p.text} />;
}
export function confirmAction(title: string, message: string, action: string, onConfirm: () => void) {
  if (Platform.OS === 'web') { if (globalThis.confirm(`${title}\n\n${message}`)) onConfirm(); }
  else Alert.alert(title, message, [{ text: 'Cancel', style: 'cancel' }, { text: action, style: 'destructive', onPress: onConfirm }]);
}
export function Copy({ children, secondary = false, style, ...props }: React.ComponentProps<typeof Text> & { secondary?: boolean }) {
  const p = usePalette();
  return <Text {...props} style={[{ color: secondary ? p.secondary : p.text, fontSize: 16, lineHeight: 23 }, style]}>{children}</Text>;
}
export function Heading({ children }: { children: React.ReactNode }) {
  return <Copy accessibilityRole="header" style={{ fontSize: 22, lineHeight: 29, fontWeight: '600', letterSpacing: -0.3 }}>{children}</Copy>;
}
export function Button({ title, icon, onPress, variant = 'primary', disabled = false, loading = false }: { title: string; icon?: string; onPress: () => void; variant?: 'primary' | 'secondary' | 'danger'; disabled?: boolean; loading?: boolean }) {
  const p = usePalette();
  const foreground = disabled ? p.muted : variant === 'primary' ? p.onTint : variant === 'danger' ? p.danger : p.tint;
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled: disabled || loading, busy: loading }} onPress={() => { void Haptics.selectionAsync().catch(() => {}); onPress(); }} disabled={disabled || loading} style={styles.button}>
    {variant === 'primary' ? disabled ? <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: p.inset }]} /> : <SilverFill /> : <GlassBackdrop />}
    {loading ? <ActivityIndicator color={foreground} /> : icon && <Icon name={icon} color={foreground} />}
    <Text style={{ color: foreground, fontSize: 17, fontWeight: '600', flexShrink: 1, textAlign: 'center' }}>{title}</Text>
  </Pressable>;
}
export function IconButton({ icon, label, onPress, onLongPress, disabled = false, large = false, plain = false }: { icon: string; label: string; onPress: () => void; onLongPress?: () => void; disabled?: boolean; large?: boolean; plain?: boolean }) {
  const p = usePalette();
  const held = React.useRef(false);
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityHint={onLongPress ? 'Touch and hold for a held button press.' : undefined} accessibilityState={{ disabled }} disabled={disabled}
    onPressIn={() => { held.current = false; }}
    onLongPress={onLongPress ? () => { held.current = true; void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {}); onLongPress(); } : undefined}
    delayLongPress={400} onPress={() => { if (!held.current) { void Haptics.selectionAsync().catch(() => {}); onPress(); } }}
    style={{ minWidth: large ? 64 : 48, minHeight: large ? 64 : 48, padding: 12, borderRadius: 20, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
    {!plain && <GlassBackdrop radius={20} />}
    <Icon name={icon} size={large ? 26 : 23} color={disabled ? p.muted : p.tint} />
  </Pressable>;
}
export function Field({ label, ...props }: TextInputProps & { label: string }) {
  const p = usePalette();
  return <View style={{ gap: 8 }}><Copy style={{ fontWeight: '500' }}>{label}</Copy><TextInput {...props} accessibilityLabel={label} placeholderTextColor={p.secondary} keyboardAppearance="dark" style={[{ color: p.text, backgroundColor: p.field, borderWidth: 1, borderColor: p.line, borderRadius: 16, padding: 15, minHeight: 52, fontSize: 17 }, props.style]} /></View>;
}
export function ErrorBanner({ message, onDismiss, tone = 'error' }: { message: string; onDismiss?: () => void; tone?: 'error' | 'neutral' }) {
  const p = usePalette(); const color = tone === 'neutral' ? p.secondary : p.danger;
  return <View accessibilityRole={tone === 'error' ? 'alert' : undefined} accessibilityLiveRegion="polite" style={{ padding: 14, gap: 12, backgroundColor: p.surface, borderRadius: 16, borderWidth: 1, borderColor: p.line, flexDirection: 'row', alignItems: 'center' }}><Icon name="info" color={color} /><Copy style={{ color, flex: 1 }}>{message}</Copy>{onDismiss && <IconButton icon="close" label="Dismiss message" onPress={onDismiss} />}</View>;
}
export function Row({ icon, leading, title, detail, onPress, destructive = false }: { icon: string; leading?: React.ReactNode; title: string; detail?: string; onPress?: () => void; destructive?: boolean }) {
  const p = usePalette();
  return <Pressable accessibilityRole={onPress ? 'button' : undefined} onPress={onPress ? () => { void Haptics.selectionAsync().catch(() => {}); onPress(); } : undefined} disabled={!onPress} style={{ minHeight: 72, flexDirection: 'row', alignItems: 'center', gap: 14, padding: 18, borderRadius: 16, overflow: 'hidden' }}><GlassBackdrop />{leading ?? <Icon name={icon} color={destructive ? p.danger : p.tint} />}<View style={{ flex: 1, gap: 3 }}><Copy style={{ fontWeight: '500', color: destructive ? p.danger : p.text }}>{title}</Copy>{detail && <Copy secondary style={{ fontSize: 14, lineHeight: 20 }}>{detail}</Copy>}</View>{onPress && <Icon name="right" size={17} color={p.secondary} />}</Pressable>;
}
export const styles = StyleSheet.create({
  page: { flexGrow: 1, padding: 20, paddingBottom: 40, gap: 24, width: '100%', maxWidth: 620, alignSelf: 'center' },
  button: { minHeight: 54, borderRadius: 16, overflow: 'hidden', paddingVertical: 15, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  section: { gap: 12 }, row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
});
