import React, { useLayoutEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import * as Haptics from 'expo-haptics';
import { useHome } from './store';
import { Button, Copy, ErrorBanner, Field, Heading, IconButton, Row, styles, usePalette, confirmAction, Screen, GlassBackdrop, SilverFill } from './ui';
import { RootStack } from './types';
import { VoiceControl } from './VoiceControl';
import { ShortcutIcon } from './ShortcutIcon';

export function RemoteScreen({ route, navigation }: NativeStackScreenProps<RootStack, 'Remote'>) {
  const home = useHome(); const p = usePalette();
  const device = home.devices.find(d => d.id === route.params.id);
  const [tab, setTab] = useState<'Remote' | 'Apps' | 'More'>('Remote');
  const [text, setText] = useState(''); const [code, setCode] = useState(''); const [pairing, setPairing] = useState(false);
  const [pairingPort, setPairingPort] = useState('');
  const [showKeyboard, setShowKeyboard] = useState(false);
  const [appName, setAppName] = useState(''); const [appTarget, setAppTarget] = useState(''); const [addingApp, setAddingApp] = useState(false); const [appError, setAppError] = useState(''); const [savingApp, setSavingApp] = useState(false);
  useLayoutEffect(() => {
    navigation.setOptions({
      title: device?.name || 'TV remote',
      // Explicitly clear both previous header controls during Fast Refresh.
      // Device details is now an ordinary button in the screen content.
      unstable_headerRightItems: undefined,
      headerRight: undefined,
    });
  }, [device?.name, navigation, route.params.id]);
  if (!device) return <View style={[styles.page, { backgroundColor: p.background }]}><Heading>Device unavailable</Heading><Copy secondary>Return home and select a device.</Copy><Button title="Back home" onPress={() => navigation.popToTop()} /></View>;
  const disabled = !device.connected || home.busy;
  const key = (key: string, hold_ms = 0) => { void home.action(device.id, 'key', { key, hold_ms }); };
  const control = (name: string, label: string, held = false) => <IconButton key={name} icon={name} label={label} disabled={disabled} large onPress={() => key(name)} onLongPress={held ? () => key(name, 900) : undefined} />;
  const currentApp = device.apps.find(app => app.target === device.current_app)?.name || (device.current_app === 'local.tv.home' ? 'TV Home' : device.current_app?.split('.').slice(-2).join('.') || 'Ready for your next watch');
  return <Screen><KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.page, { gap: 20 }]}>
    {home.demo && <Copy style={{ color: p.tint, fontWeight: '600', textAlign: 'center' }}>Demo remote · no real device is controlled</Copy>}
    <View style={[styles.row, { justifyContent: 'space-between' }]}><View style={{ flex: 1, gap: 4 }}><View style={[styles.row, { gap: 7 }]}><View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: device.connected ? p.success : p.secondary }} /><Copy secondary style={{ fontSize: 14 }}>{!device.paired ? 'Pairing needed' : !device.connected ? 'Offline' : device.is_on === false ? 'Standby' : 'Connected'} · {device.room}</Copy></View><Copy style={{ fontWeight: '600' }}>{currentApp}</Copy></View><View style={{ alignItems: 'center', gap: 4, minWidth: 76 }}><IconButton icon="power" label={device.is_on === false ? 'Turn on stick' : 'Turn off stick'} large disabled={disabled || !device.paired} onPress={() => key(device.is_on === false ? 'wake' : 'sleep')} /><Copy secondary style={{ fontSize: 12, lineHeight: 16 }}>{device.is_on === false ? 'Turn on' : 'Turn off'}</Copy></View></View>
    <Button title="Device details" icon="settings" variant="secondary" onPress={() => navigation.navigate('DeviceDetails', { id: device.id })} />
    {home.error && <ErrorBanner message={home.error} onDismiss={home.clearError} />}
    {home.notice && <Copy accessibilityLiveRegion="polite" style={{ color: p.tint, textAlign: 'center' }}>{home.notice}</Copy>}
    {!device.paired ? <View style={styles.section}>
      <Heading>Pair with your TV stick</Heading><Copy secondary>{device.controller_mode === 'tv' ? 'On the TV, open Settings → System → Developer options → Wireless debugging → Pair device with pairing code. Leave that six-digit code on the TV while you enter it here. This lets the TV controller work without your PC.' : 'Keep the TV on. Request a code, then enter all six letters and numbers from the TV screen.'}</Copy>
      <Button title={device.controller_mode === 'tv' ? 'I have the pairing code' : pairing ? 'Request a new code' : 'Show pairing code on TV'} loading={home.busy} onPress={async () => { if (await home.action(device.id, 'pair/start')) setPairing(true); }} />
      {pairing && <><Field label="Code on the TV" placeholder={device.controller_mode === 'tv' ? '123456' : 'A1B2C3'} autoCapitalize="characters" autoCorrect={false} maxLength={6} value={code} onChangeText={value => setCode(value.replace(device.controller_mode === 'tv' ? /[^0-9]/g : /[^0-9a-f]/gi, '').toUpperCase())} />{device.controller_mode === 'tv' && <Field label="Pairing port (optional if detected automatically)" value={pairingPort} onChangeText={value => setPairingPort(value.replace(/[^0-9]/g, ''))} keyboardType="number-pad" maxLength={5} placeholder="Port beside the TV's pairing code" />}<Button title="Pair stick" disabled={code.length !== 6 || (pairingPort !== '' && (Number(pairingPort) < 1 || Number(pairingPort) > 65535))} loading={home.busy} onPress={() => { void home.action(device.id, 'pair/finish', { code, ...(pairingPort ? { port: Number(pairingPort) } : {}) }); }} /></>}
    </View> : <>
      {!device.connected && <View style={styles.section}><Copy secondary>{device.controller_mode === 'tv' ? 'Check that Wireless debugging is enabled on the TV, then reconnect. If the TV forgot this controller, pair it again below.' : 'The stick is offline. Check its power and Wi-Fi, then reconnect. You can change its address in Device details.'}</Copy><Button title="Reconnect stick" icon="wifi" loading={home.busy} onPress={() => { void home.action(device.id, 'connect'); }} />{device.controller_mode === 'tv' && <Button title="Pair controller again" variant="secondary" disabled={home.busy} onPress={async () => { if (await home.action(device.id, 'pair/start')) setPairing(true); }} />}</View>}
      <View accessibilityRole="tablist" style={{ flexDirection: 'row', padding: 4, borderRadius: 16, overflow: 'hidden' }}>
        <GlassBackdrop />
        {(['Remote', 'Apps', 'More'] as const).map(item => <Pressable key={item} accessibilityRole="tab" accessibilityState={{ selected: item === tab }} onPress={() => { void Haptics.selectionAsync().catch(() => {}); setTab(item); }} style={{ flex: 1, minHeight: 44, padding: 10, borderRadius: 12, backgroundColor: item === tab ? p.tint : 'transparent', justifyContent: 'center', alignItems: 'center' }}><Copy style={{ fontSize: 15, fontWeight: item === tab ? '600' : '400', color: item === tab ? p.onTint : p.secondary }}>{item}</Copy></Pressable>)}
      </View>
      {tab === 'Remote' && <>
        <View style={{ alignItems: 'center', gap: 16 }}>
          <View style={{ flexDirection: 'row', gap: 36, justifyContent: 'center' }}>
            <View style={{ alignItems: 'center', gap: 6 }}>{control('volume_down', 'Volume down', true)}<Copy secondary style={{ fontSize: 14 }}>Volume down</Copy></View>
            <View style={{ alignItems: 'center', gap: 6 }}>{control('volume_up', 'Volume up', true)}<Copy secondary style={{ fontSize: 14 }}>Volume up</Copy></View>
          </View>
          <DirectionalPad disabled={disabled} onKey={key} />
          <Copy secondary style={{ fontSize: 13, textAlign: 'center' }}>Hold OK to move an app on your TV home screen.</Copy>
          <View style={{ flexDirection: 'row', gap: 16, justifyContent: 'center', flexWrap: 'wrap' }}>{control('back', 'Back')}{control('home', 'TV home', true)}{control('menu', 'Menu', true)}</View>
          <View style={{ flexDirection: 'row', gap: 16, justifyContent: 'center', flexWrap: 'wrap' }}>{control('rewind', 'Rewind', true)}{control('play_pause', 'Play or pause')}{control('fast_forward', 'Fast forward', true)}</View>
        </View>
        <View style={styles.section}><Button title={showKeyboard ? 'Hide keyboard controls' : 'Type on TV'} icon="keyboard" variant="secondary" disabled={!device.connected} onPress={() => setShowKeyboard(!showKeyboard)} />
          {showKeyboard && <><Field label="Text for the TV" placeholder="Search or enter text…" multiline value={text} onChangeText={setText} maxLength={2000} autoCorrect={false} /><Copy secondary style={{ fontSize: 14 }}>Select a text field on the TV first. Some apps handle keyboard input differently.</Copy><Button title="Send text" loading={home.busy} disabled={!text.trim() || !device.connected} onPress={async () => { if (await home.action(device.id, 'text', { text })) setText(''); }} /><View style={[styles.row, { flexWrap: 'wrap' }]}><Button title="Delete" icon="delete" variant="secondary" disabled={disabled} onPress={() => key('delete')} /><Button title="Enter" icon="enter" variant="secondary" disabled={disabled} onPress={() => key('enter')} /></View></>}
        </View>
        <VoiceControl deviceId={device.id} supported={device.connected && device.voice_supported && !home.demo} />
        <View style={styles.section}><Heading>Sound</Heading><View style={styles.row}>{control('mute', 'Mute')}</View><Copy secondary style={{ fontSize: 14 }}>Volume controls the stick’s audio output. Your TV’s own volume stays separate.</Copy></View>
        {device.cec ? <View style={styles.section}><Heading>TV controls</Heading><View style={styles.row}>{control('power', 'Toggle TV or stick power')}</View><Copy secondary style={{ fontSize: 14 }}>TV power and input depend on HDMI-CEC support. Power may only toggle the stick’s standby state.</Copy></View> : <Row icon="info" title="TV power & input" detail="Set up HDMI-CEC controls in Device details. Infrared needs a separate accessory." onPress={() => navigation.navigate('DeviceDetails', { id: device.id })} />}
      </>}
      {tab === 'Apps' && <View style={styles.section}>
        <Heading>Open an app</Heading><Copy secondary>Shortcuts from your stick’s saved app list. An app must still be installed and support launching from the remote.</Copy>
        {device.apps.map(app => <View key={app.id} style={styles.row}><View style={{ flex: 1 }}><Row icon="grid" leading={<ShortcutIcon target={app.target} />} title={app.name} onPress={!disabled ? () => { void home.action(device.id, 'launch', { app_id: app.id }); } : undefined} /></View><IconButton icon="trash" label={`Remove ${app.name} shortcut`} onPress={() => confirmAction('Remove shortcut?', 'This keeps the app installed on your TV.', 'Remove', () => { void home.removeApp(device.id, app.id).catch(e => setAppError(e.message)); })} /></View>)}
        <Button title={addingApp ? 'Cancel new shortcut' : 'Add app shortcut'} icon="plus" variant="secondary" onPress={() => setAddingApp(!addingApp)} />
        {addingApp && <><Field label="App name" value={appName} onChangeText={setAppName} maxLength={80} /><Field label="Package name or deep link" value={appTarget} onChangeText={setAppTarget} maxLength={500} placeholder="com.example.tv" autoCapitalize="none" autoCorrect={false} /><Button title="Save shortcut" loading={savingApp} disabled={!appName.trim() || !appTarget.trim()} onPress={async () => { setSavingApp(true); try { await home.addApp(device.id, appName, appTarget); setAddingApp(false); setAppName(''); setAppTarget(''); } catch (e) { setAppError((e as Error).message); } finally { setSavingApp(false); } }} /></>}
        {appError ? <ErrorBanner message={appError} onDismiss={() => setAppError('')} /> : null}
      </View>}
      {tab === 'More' && <View style={{ gap: 24 }}>
        <View style={styles.section}><Heading>System</Heading><View style={[styles.row, { flexWrap: 'wrap' }]}>{control('settings', 'TV settings')}{control('search', 'Search')}{control('info', 'Information')}{control('captions', 'Captions')}</View><Copy secondary>Buttons work when the current TV app or system screen handles them.</Copy></View>
        <View style={styles.section}><Heading>Playback</Heading><View style={[styles.row, { flexWrap: 'wrap' }]}>{control('play', 'Play')}{control('pause', 'Pause')}{control('stop', 'Stop')}{control('previous', 'Previous')}{control('next', 'Next')}</View></View>
        <View style={styles.section}><Heading>Live TV</Heading><View style={styles.row}>{control('channel_down', 'Previous channel')}{control('guide', 'TV guide')}{control('channel_up', 'Next channel')}</View><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>{['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'].map(n => <Pressable key={n} accessibilityRole="button" accessibilityLabel={`Number ${n}`} disabled={disabled} onPress={() => { void Haptics.selectionAsync().catch(() => {}); key(n); }} style={{ width: '29%', minHeight: 52, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: p.surface, opacity: disabled ? 0.4 : 1 }}><Copy style={{ fontSize: 22, fontWeight: '500' }}>{n}</Copy></Pressable>)}</View><Copy secondary>Channel, guide and number keys depend on the live-TV app.</Copy></View>
        <View style={styles.section}><Heading>Color buttons</Heading><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>{['red', 'green', 'yellow', 'blue'].map(color => <Button key={color} title={color[0].toUpperCase() + color.slice(1)} variant="secondary" disabled={disabled} onPress={() => key(color)} />)}</View></View>
        {device.cec && <Button title="Change TV input" icon="input" variant="secondary" disabled={disabled} onPress={() => key('input')} />}
      </View>}
    </>}
  </ScrollView></KeyboardAvoidingView></Screen>;
}

function DirectionalPad({ disabled, onKey }: { disabled: boolean; onKey: (key: string, hold?: number) => void }) {
  const p = usePalette(); const held = useRef(false);
  const direction = (name: string, label: string, position: object) => <View style={[{ position: 'absolute' }, position]}><IconButton icon={name} label={label} large plain disabled={disabled} onPress={() => onKey(name)} onLongPress={() => onKey(name, 900)} /></View>;
  return <View accessibilityLabel="TV directional controls" style={{ width: 264, height: 264, borderRadius: 132, marginVertical: 5 }}>
    <GlassBackdrop radius={132} />
    {direction('up', 'Move up', { top: 4, left: 100 })}{direction('down', 'Move down', { bottom: 4, left: 100 })}{direction('left', 'Move left', { left: 4, top: 100 })}{direction('right', 'Move right', { right: 4, top: 100 })}
    <Pressable accessibilityRole="button" accessibilityLabel="OK, select" accessibilityHint="Touch and hold to move an app on the TV home screen." accessibilityState={{ disabled }} disabled={disabled} delayLongPress={400} onPressIn={() => { held.current = false; }} onLongPress={() => { held.current = true; void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {}); onKey('select', 900); }} onPress={() => { if (!held.current) { void Haptics.selectionAsync().catch(() => {}); onKey('select'); } }} style={{ position: 'absolute', top: 86, left: 86, width: 92, height: 92, borderRadius: 46, justifyContent: 'center', alignItems: 'center', overflow: 'hidden', backgroundColor: p.tint }}><SilverFill radius={46} /><Text style={{ color: disabled ? '#5F636B' : p.onTint, fontSize: 20, fontWeight: '600' }}>OK</Text></Pressable>
  </View>;
}
