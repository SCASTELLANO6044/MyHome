import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Switch, View } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useHome } from './store';
import { Button, Copy, ErrorBanner, Field, Heading, Row, styles, usePalette, confirmAction, Screen } from './ui';
import { RootStack } from './types';

export function DeviceDetailsScreen({ navigation, route }: NativeStackScreenProps<RootStack, 'DeviceDetails'>) {
  const home = useHome(); const p = usePalette();
  const device = home.devices.find(d => d.id === route.params.id);
  const [name, setName] = useState(device?.name || ''); const [room, setRoom] = useState(device?.room || ''); const [host, setHost] = useState(device?.host || ''); const [cec, setCec] = useState(device?.cec || false);
  const [working, setWorking] = useState(false); const [error, setError] = useState('');
  if (!device) return <View style={styles.page}><Copy>This device has been removed.</Copy></View>;
  const save = async () => { setWorking(true); setError(''); try { await home.update(device.id, { name, room, host, cec }); navigation.goBack(); } catch (e) { setError((e as Error).message); } finally { setWorking(false); } };
  return <Screen><KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.page}>
    <Field label="Device name" value={name} onChangeText={setName} maxLength={80} /><Field label="Room" value={room} onChangeText={setRoom} maxLength={80} /><Field label="Stick’s IP address" value={host} onChangeText={setHost} autoCapitalize="none" autoCorrect={false} keyboardType="numbers-and-punctuation" />
    <View style={styles.section}><Heading>HDMI-CEC controls</Heading><View style={styles.row}><Copy style={{ flex: 1 }}>Show TV power, volume & input</Copy><Switch accessibilityLabel="Show HDMI-CEC television controls" value={cec} onValueChange={setCec} thumbColor={cec ? p.onTint : p.secondary} trackColor={{ true: p.tint, false: p.inset }} /></View><Copy secondary>Enable HDMI-CEC on both the TV and stick first. Button behavior depends on your hardware. If the stock remote uses infrared, an iPhone cannot replace those buttons without an IR accessory.</Copy><Copy secondary>Power can toggle the stick’s standby state; reported volume can be the stick’s internal level. Test each button with your television.</Copy></View>
    {error ? <ErrorBanner message={error} onDismiss={() => setError('')} /> : null}
    <Button title="Save device" loading={working} disabled={!name.trim() || !room.trim() || !host.trim()} onPress={save} />
    <View style={styles.section}><Heading>Device information</Heading><Row icon="tv" title={device.info?.model || 'Google TV / Android TV'} detail={device.info ? `${device.info.manufacturer} · Remote Service ${device.info.sw_version}` : 'Device details appear when connected.'} /><Row icon="mic" title="Voice search" detail={device.voice_supported ? 'Supported by this stick’s Remote Service' : 'Unavailable while offline, in demo, or on unsupported firmware'} /></View>
    {device.controller_mode !== 'tv' && <Button title="Remove device from home" icon="trash" variant="danger" onPress={() => confirmAction('Remove this device?', 'This removes it from MyHome. Your TV apps, launcher and data stay on the stick.', 'Remove device', () => { void home.remove(device.id).then(() => navigation.popToTop()).catch(e => setError(e.message)); })} />}
  </ScrollView></KeyboardAvoidingView></Screen>;
}
