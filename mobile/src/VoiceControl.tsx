import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { AudioModule, AudioQuality, IOSOutputFormat, RecordingPresets, setAudioModeAsync, useAudioRecorder, useAudioRecorderState } from 'expo-audio';
import * as FileSystem from 'expo-file-system/legacy';
import { Button, Copy, ErrorBanner } from './ui';
import { useHome } from './store';
import { discardRecording } from './recordingCleanup';

export function VoiceControl({ deviceId, supported }: { deviceId: string; supported: boolean }) {
  if (Platform.OS === 'ios' && supported) return <ActiveVoiceControl key={deviceId} deviceId={deviceId} />;
  return <View style={{ gap: 12 }}>
    <Button title="Voice search" icon="mic" variant="secondary" disabled onPress={() => {}} />
    <Copy secondary style={{ fontSize: 14, lineHeight: 20 }}>{Platform.OS === 'web' ? 'Microphone control is available in the iPhone app. Safari over this local HTTP connection cannot record audio.' : 'Voice becomes available when a compatible stick is connected. Demo mode does not record audio.'}</Copy>
  </View>;
}

function ActiveVoiceControl({ deviceId }: { deviceId: string }) {
  const home = useHome();
  const recorder = useAudioRecorder({
    ...RecordingPresets.HIGH_QUALITY,
    extension: '.wav', sampleRate: 8000, numberOfChannels: 1, bitRate: 128000,
    ios: { extension: '.wav', outputFormat: IOSOutputFormat.LINEARPCM, audioQuality: AudioQuality.HIGH, sampleRate: 8000, linearPCMBitDepth: 16, linearPCMIsBigEndian: false, linearPCMIsFloat: false },
  });
  const state = useAudioRecorderState(recorder, 250);
  const [working, setWorking] = useState(false); const [error, setError] = useState('');
  const recording = useRef(false); const stopTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const active = useRef(true);
  const focused = useRef(true);
  const preparing = useRef(false);
  const generation = useRef(0);
  const cleanup = useRef<Promise<void>>(Promise.resolve());
  const mounted = useRef(true);
  const recordingUri = useRef<string | null>(null);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  const cancel = useCallback(async () => {
    generation.current++;
    const needsCleanup = recording.current || preparing.current || recordingUri.current !== null;
    recording.current = false;
    if (stopTimer.current) clearTimeout(stopTimer.current);
    if (!needsCleanup) return;
    const uri = recordingUri.current;
    recordingUri.current = null;
    // Do not defer native access into a .then(), or read recorder.uri after
    // awaiting stop: the hook can release its shared object in between.
    const currentCleanup = discardRecording(
      mounted.current ? recorder : null, uri,
      () => setAudioModeAsync({ allowsRecording: false }),
      path => FileSystem.deleteAsync(path, { idempotent: true }),
    );
    cleanup.current = Promise.all([cleanup.current, currentCleanup]).then(() => {});
    await cleanup.current;
  }, [recorder]);
  useFocusEffect(useCallback(() => {
    focused.current = true; active.current = AppState.currentState === 'active' || Platform.OS === 'web';
    if (!preparing.current) setWorking(false);
    return () => { focused.current = false; active.current = false; void cancel(); };
  }, [cancel]));
  useEffect(() => {
    const subscription = AppState.addEventListener('change', appState => {
      if (appState !== 'active') { active.current = false; if (!preparing.current) setWorking(false); void cancel(); }
      else { active.current = focused.current; if (!preparing.current) setWorking(false); }
    });
    return () => subscription.remove();
  }, [cancel]);
  const stop = async () => {
    if (!recording.current) return;
    recording.current = false; if (stopTimer.current) clearTimeout(stopTimer.current);
    setWorking(true);
    const version = generation.current;
    let uri = recordingUri.current;
    try {
      await recorder.stop();
      if (!mounted.current || !active.current || version !== generation.current) return;
      uri = recorder.uri || uri;
      recordingUri.current = uri;
      if (!uri) throw new Error('No speech was recorded. Try again.');
      const wav = await FileSystem.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.Base64 });
      if (active.current) await home.action(deviceId, 'voice', { wav });
    } catch (e) { if (mounted.current && active.current) setError((e as Error).message); }
    finally { await setAudioModeAsync({ allowsRecording: false }).catch(() => {}); if (uri) await FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => {}); recordingUri.current = null; if (mounted.current && active.current) setWorking(false); }
  };
  return <View style={{ gap: 12 }}>
    <Button title={state.isRecording ? `Send voice · ${(state.durationMillis / 1000).toFixed(0)}s` : 'Voice search'} icon={state.isRecording ? 'stop' : 'mic'} variant="secondary" disabled={home.busy} loading={working} onPress={async () => {
      if (recording.current) { await stop(); return; }
      const version = generation.current;
      preparing.current = true;
      setError(''); setWorking(true);
      try {
        await cleanup.current;
        if (!active.current || version !== generation.current) return;
        const permission = await AudioModule.requestRecordingPermissionsAsync();
        if (!active.current || version !== generation.current) return;
        if (!permission.granted) throw new Error('Allow microphone access in iPhone Settings to use voice search.');
        await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
        await recorder.prepareToRecordAsync();
        if (!active.current || version !== generation.current) { await cancel(); return; }
        recorder.record(); recording.current = true;
        recordingUri.current = recorder.uri;
        stopTimer.current = setTimeout(() => { void stop(); }, 14000);
      } catch (e) { if (mounted.current && active.current) setError((e as Error).message); await cancel(); }
      finally { preparing.current = false; if (mounted.current && active.current) setWorking(false); }
    }} />
    <Copy secondary style={{ fontSize: 14, lineHeight: 20 }}>Tap to record, then tap Send voice. Up to 14 seconds; audio goes to your TV stick’s assistant.</Copy>
    {error ? <ErrorBanner message={error} onDismiss={() => setError('')} /> : null}
  </View>;
}
