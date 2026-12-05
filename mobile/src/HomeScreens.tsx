import React, { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, RefreshControl, ScrollView, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp, NativeStackScreenProps } from '@react-navigation/native-stack';
import { useHome } from './store';
import { Button, Copy, ErrorBanner, Field, Heading, Icon, Row, styles, usePalette, confirmAction, Screen, GlassBackdrop } from './ui';
import { RootStack } from './types';
import { CameraView, useCameraPermissions } from 'expo-camera';

type Navigation = NativeStackNavigationProp<RootStack>;

export function HomeScreen() {
  const home = useHome(); const p = usePalette(); const navigation = useNavigation<Navigation>();
  const [refreshing, setRefreshing] = useState(false);
  const rooms = [...new Set(home.devices.map(d => d.room))];
  return <Screen><ScrollView style={{ flex: 1 }} contentContainerStyle={styles.page} refreshControl={<RefreshControl refreshing={refreshing} tintColor={p.tint} onRefresh={async () => { setRefreshing(true); await home.refresh(); setRefreshing(false); }} />}>
    {home.loading ? <ActivityIndicator size="large" accessibilityLabel="Opening your home" /> : <>
      {home.demo && <ErrorBanner message="Demo home · controls here do not affect your devices." tone="neutral" />}
      {home.error && <ErrorBanner message={home.error} onDismiss={home.clearError} />}
      {!home.connection && !home.demo ? <View style={{ flex: 1, justifyContent: 'center', gap: 24, paddingVertical: 52 }}>
        <View style={{ alignSelf: 'flex-start', padding: 22, borderRadius: 24, overflow: 'hidden' }}><GlassBackdrop radius={24} /><Icon name="home" size={48} color={p.tint} /></View>
        <Text accessibilityRole="header" style={{ color: p.text, fontSize: 34, lineHeight: 40, fontWeight: '500', letterSpacing: -0.6, maxWidth: 330 }}>Your home,{ '\n' }within reach.</Text>
        <Copy secondary>One place for your home devices. Start with the Google TV stick, then open its remote with a tap.</Copy>
        <View style={{ gap: 12, marginTop: 16 }}><Button title="Connect your home" icon="link" onPress={() => navigation.navigate('ConnectHome')} /><Button title="Explore a demo home" variant="secondary" onPress={home.tryDemo} /></View>
        <Copy secondary style={{ fontSize: 14, lineHeight: 21 }}>Keep your iPhone and TV controller on the same home Wi-Fi.</Copy>
      </View> : <>
        <View style={[styles.row, { justifyContent: 'space-between' }]}><View style={{ flex: 1, gap: 5 }}><Heading>{home.demo ? 'A look around' : 'At home'}</Heading><Copy secondary>{home.devices.length} {home.devices.length === 1 ? 'device' : 'devices'} · {home.demo ? 'Demo home' : 'Your private network'}</Copy></View><Icon name="home" size={34} color={p.tint} /></View>
        {home.devices.length === 0 && <View style={{ gap: 20, paddingVertical: 32 }}><Icon name="tv" size={52} color={p.secondary} /><Heading>Add your first device</Heading><Copy secondary>Find your Google TV stick on the network, then pair it using the code on the TV.</Copy></View>}
        {rooms.map(room => <View key={room} style={styles.section}><Heading>{room}</Heading>{home.devices.filter(d => d.room === room).map(device => <Row key={device.id} icon="tv" title={device.name} detail={`${!device.paired ? 'Pairing needed' : device.connected ? 'Connected' : 'Offline'} · Google TV`} onPress={() => navigation.navigate('Remote', { id: device.id })} />)}</View>)}
        {!home.demo && home.connection?.mode !== 'tv' && <Button title="Add a device" icon="plus" variant="secondary" onPress={() => navigation.navigate('AddDevice')} />}
        {home.demo && <Button title="Connect my home" icon="link" onPress={() => navigation.navigate('ConnectHome')} />}
      </>}
    </>}
  </ScrollView></Screen>;
}

export function SettingsScreen() {
  const home = useHome(); const navigation = useNavigation<Navigation>();
  const tvController = home.connection?.mode === 'tv';
  const [error, setError] = useState('');
  return <Screen><ScrollView style={{ flex: 1 }} contentContainerStyle={styles.page}>
    <View style={styles.section}><Heading>Your home connection</Heading><Row icon="wifi" title={home.demo ? 'Demo home' : home.connection ? tvController ? 'TV controller' : 'Home computer' : 'Not connected'} detail={home.connection?.url || 'Connect a TV controller or home computer to reach your devices.'} /><Row icon="link" title={home.connection ? 'Change home connection' : 'Connect your home'} onPress={() => navigation.navigate('ConnectHome')} />
    {(home.connection || home.demo) && <Row icon="close" title="Disconnect this iPhone" detail={tvController ? 'Keeps your controller and pairing on the TV stick.' : 'Keeps your devices and TV pairing on the computer.'} destructive onPress={() => confirmAction('Disconnect your home?', 'You can reconnect later with the code from your controller.', 'Disconnect', () => { void home.disconnect().catch(e => setError(e.message)); })} />}</View>
    {error ? <ErrorBanner message={error} onDismiss={() => setError('')} /> : null}
    <View style={styles.section}><Heading>About MyHome</Heading><Copy secondary>{tvController ? 'Your controller runs on the TV stick, so your PC can be off. Keep the stick powered and connected to home Wi-Fi. Your private home connection is saved on this iPhone for Home Screen use.' : 'Your devices stay on your home network. Keep the home computer on while using this connection.'}</Copy>{tvController && <Copy secondary>To install MyHome on this iPhone, open it in Safari, tap Share → Add to Home Screen, then open its new icon.</Copy>}<Copy secondary>Volume buttons control the stick’s audio output. TV power and source switching depend on HDMI-CEC. Infrared buttons need a separate IR accessory.</Copy><Row icon="lock" title="Local connection" detail="Use on trusted home Wi-Fi. MyHome uses authenticated HTTP within your network." /></View>
    <Copy secondary style={{ fontSize: 14 }}>MyHome 1.0 · Google TV module</Copy>
  </ScrollView></Screen>;
}

export function ConnectHomeScreen({ navigation }: NativeStackScreenProps<RootStack, 'ConnectHome'>) {
  const home = useHome();
  const [code, setCode] = useState(''); const [working, setWorking] = useState(false); const [error, setError] = useState('');
  const [scanning, setScanning] = useState(false); const [permission, askPermission] = useCameraPermissions();
  return <Screen><KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.page}>
    <Heading>Bring your home together</Heading><Copy secondary>For PC-free use, open MyHome Controller on the TV and scan its QR with your iPhone camera. You can also paste a connection code from the TV controller or the Windows launcher below.</Copy>
    {Platform.OS !== 'web' && <Button title={scanning ? 'Close scanner' : 'Scan home connection QR'} icon="search" variant="secondary" onPress={async () => { if (scanning) { setScanning(false); return; } const result = permission?.granted ? permission : await askPermission(); if (result.granted) setScanning(true); else setError('Allow camera access to scan, or paste your connection code below.'); }} />}
    {scanning && <View style={{ height: 260, overflow: 'hidden', borderRadius: 16 }}><CameraView style={{ flex: 1 }} facing="back" barcodeScannerSettings={{ barcodeTypes: ['qr'] }} onBarcodeScanned={({ data }) => { setScanning(false); setCode(data); }} /></View>}
    <Field label="Connection code" placeholder="Paste your code here" value={code} onChangeText={setCode} multiline autoCapitalize="none" autoCorrect={false} style={{ minHeight: 150, textAlignVertical: 'top' }} />
    {error ? <ErrorBanner message={error} onDismiss={() => setError('')} /> : null}
    <Button title="Connect home" icon="link" disabled={!code.trim()} loading={working} onPress={async () => { setWorking(true); setError(''); try { await home.connect(code); navigation.popToTop(); } catch (e) { setError((e as Error).message); } finally { setWorking(false); } }} />
    <View style={styles.section}><Heading>Keep these nearby</Heading><Copy secondary>Use the same home Wi-Fi on your iPhone and TV stick. A TV-hosted controller works with the PC off; Windows-hosted connections still need that computer running.</Copy><Copy secondary>The connection code contains your private home key. Share it only with people who should control your devices.</Copy></View>
  </ScrollView></KeyboardAvoidingView></Screen>;
}

export function AddDeviceScreen({ navigation }: NativeStackScreenProps<RootStack, 'AddDevice'>) {
  const home = useHome();
  const [name, setName] = useState('Living room TV'); const [room, setRoom] = useState('Living room'); const [host, setHost] = useState('10.0.1.10');
  const [found, setFound] = useState<{ host: string; name: string }[]>([]); const [searched, setSearched] = useState(false);
  const [working, setWorking] = useState(false); const [scanning, setScanning] = useState(false); const [error, setError] = useState('');
  return <Screen><KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.page}>
    <Row icon="tv" title="Google TV / Android TV" detail="The first MyHome device module" />
    <View style={styles.section}><Button title="Find sticks on my network" icon="search" variant="secondary" loading={scanning} onPress={async () => { setScanning(true); setError(''); try { setFound(await home.discover()); setSearched(true); } catch (e) { setError((e as Error).message); } finally { setScanning(false); } }} />
    {found.map(item => <Row key={item.host} icon="tv" title={item.name} detail={item.host} onPress={() => setHost(item.host)} />)}
    {searched && found.length === 0 && <Copy secondary>No sticks found. You can enter the address from the stick’s network settings below.</Copy>}</View>
    <Field label="Device name" value={name} onChangeText={setName} maxLength={80} /><Field label="Room" value={room} onChangeText={setRoom} maxLength={80} /><Field label="Stick’s IP address" value={host} onChangeText={setHost} placeholder="10.0.1.10" keyboardType="numbers-and-punctuation" autoCapitalize="none" autoCorrect={false} />
    <Copy secondary>The saved address for your realme 4K stick is shown above. Check it if your router has assigned a new address.</Copy>
    {error ? <ErrorBanner message={error} /> : null}
    <Button title="Add and pair stick" loading={working} disabled={!name.trim() || !room.trim() || !host.trim()} onPress={async () => { setWorking(true); setError(''); try { const device = await home.add({ name, room, host }); navigation.replace('Remote', { id: device.id }); } catch (e) { setError((e as Error).message); } finally { setWorking(false); } }} />
    <Copy secondary>More device types can be added as new modules. Only Google TV and Android TV are supported in this version.</Copy>
  </ScrollView></KeyboardAvoidingView></Screen>;
}
