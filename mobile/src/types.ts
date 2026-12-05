export type AppShortcut = { id: string; name: string; target: string };
export type Device = {
  controller_mode?: 'tv';
  id: string; kind: 'android_tv'; name: string; room: string; host: string;
  paired: boolean; connected: boolean; cec: boolean; voice_supported: boolean;
  is_on: boolean | null; current_app: string | null;
  volume: { level: number; max: number; muted: boolean } | null;
  info: { manufacturer: string; model: string; sw_version: string } | null;
  apps: AppShortcut[];
};
export type Connection = { url: string; token: string; mode?: 'tv' };
export type RootStack = {
  HomeTabs: undefined; Remote: { id: string }; ConnectHome: undefined;
  AddDevice: undefined; DeviceDetails: { id: string };
};
export const TV_KEYS = new Set(['power', 'volume_up', 'volume_down', 'mute', 'input']);
export const demoDevices: Device[] = [{
  id: 'demo-living', kind: 'android_tv', name: 'Living room TV', room: 'Living room', host: '10.0.1.10',
  paired: true, connected: true, cec: false, voice_supported: false, is_on: true,
  current_app: 'org.smarttube.stable', volume: { level: 8, max: 25, muted: false },
  info: { manufacturer: 'realme', model: '4K Google TV Stick', sw_version: 'Demo' },
  apps: [
    { id: 'smarttube', name: 'SmartTube', target: 'org.smarttube.stable' },
    { id: 'netflix', name: 'Netflix', target: 'com.netflix.ninja' },
    { id: 'nordvpn', name: 'NordVPN', target: 'com.nordvpn.android' },
    { id: 'tdt', name: 'TDTChannels', target: 'com.tdtchannels.player' },
    { id: 'rbtv', name: 'RBTV+ (TV)', target: 'com.rblive.tv' },
    { id: 'sportzx', name: 'SportzX', target: 'com.sportzx.live' },
  ],
}, {
  id: 'demo-bedroom', kind: 'android_tv', name: 'Bedroom TV', room: 'Bedroom', host: '10.0.1.11',
  paired: true, connected: false, cec: false, voice_supported: false, is_on: null,
  current_app: null, volume: null, info: null, apps: [],
}];
