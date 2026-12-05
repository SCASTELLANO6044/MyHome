import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { request, parseConnection } from './api';
import { Connection, demoDevices, Device } from './types';
import { readWebConnection, saveWebConnection } from './webConnection';

type HomeContextValue = {
  devices: Device[]; connection: Connection | null; demo: boolean; loading: boolean;
  busy: boolean; error: string | null; notice: string | null;
  clearError: () => void; refresh: () => Promise<void>; connect: (code: string) => Promise<void>;
  disconnect: () => Promise<void>; tryDemo: () => void;
  action: (id: string, operation: string, data?: unknown) => Promise<boolean>;
  add: (data: { name: string; room: string; host: string }) => Promise<Device>;
  update: (id: string, data: unknown) => Promise<void>; remove: (id: string) => Promise<void>;
  addApp: (id: string, name: string, target: string) => Promise<void>;
  removeApp: (id: string, appId: string) => Promise<void>;
  discover: () => Promise<{ host: string; name: string }[]>;
};
const Context = createContext<HomeContextValue | null>(null);
const STORAGE_KEY = 'myhome.connection.v1';

async function saveConnection(connection: Connection | null) {
  if (Platform.OS === 'web') {
    saveWebConnection(globalThis.localStorage, connection);
    if (!connection) globalThis.history.replaceState(null, '', globalThis.location.pathname + globalThis.location.search);
    return;
  }
  if (connection) await SecureStore.setItemAsync(STORAGE_KEY, JSON.stringify(connection));
  else await SecureStore.deleteItemAsync(STORAGE_KEY);
}

export function HomeProvider({ children }: { children: React.ReactNode }) {
  const [devices, setDevices] = useState<Device[]>([]);
  const [connection, setConnection] = useState<Connection | null>(null);
  const [demo, setDemo] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const active = useRef<Connection | null>(null);
  const mutation = useRef(false);
  const generation = useRef(0);
  const refreshRunning = useRef(false);

  useEffect(() => {
    let disposed = false;
    (async () => {
      try {
        const fromQR = Platform.OS === 'web' ? new URLSearchParams(globalThis.location.hash.slice(1)).get('setup') : null;
        const saved = Platform.OS === 'web' ? fromQR || readWebConnection(globalThis.localStorage) : await SecureStore.getItemAsync(STORAGE_KEY);
        if (saved && !disposed) {
          const parsed = parseConnection(saved);
          if (Platform.OS === 'web') {
            // TV setup URLs retain their private fragment for Home Screen installation.
            if (fromQR && parsed.mode !== 'tv') globalThis.history.replaceState(null, '', globalThis.location.pathname + globalThis.location.search);
            await saveConnection(parsed);
          }
          // Restore identity before network I/O; refresh retries after Wi-Fi settles.
          if (disposed) return;
          active.current = parsed;
          setConnection(parsed);
        }
      } catch (e) { if (!disposed) setError(Platform.OS === 'web' ? message(e) : 'Your saved home connection could not be opened. Connect your home again.'); }
      finally { if (!disposed) setLoading(false); }
    })();
    return () => { disposed = true; };
  }, []);

  const refresh = useCallback(async () => {
    const current = active.current;
    if (!current || refreshRunning.current || mutation.current) return;
    const version = generation.current;
    refreshRunning.current = true;
    try {
      const result = await request<Device[]>(current, '/devices');
      if (active.current === current && generation.current === version && !mutation.current) {
        setDevices(result); setError(null);
      }
    } catch (e) {
      if (active.current === current && generation.current === version) {
        setError(message(e));
        setDevices(previous => previous.map(device => ({ ...device, connected: false })));
      }
    } finally { refreshRunning.current = false; }
  }, []);

  useEffect(() => {
    if (!connection) return;
    void refresh();
    const timer = setInterval(() => { if (AppState.currentState === 'active' || Platform.OS === 'web') void refresh(); }, 5000);
    const listener = AppState.addEventListener('change', state => { if (state === 'active') void refresh(); });
    return () => { clearInterval(timer); listener.remove(); };
  }, [connection, refresh]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 3000);
    return () => clearTimeout(timer);
  }, [notice]);

  const connect = async (code: string) => {
    const parsed = parseConnection(code);
    const result = await request<Device[]>(parsed, '/devices');
    await saveConnection(parsed);
    generation.current++;
    active.current = parsed; setConnection(parsed); setDemo(false);
    setDevices(result); setError(null);
  };
  const disconnect = async () => {
    await saveConnection(null);
    generation.current++;
    active.current = null; setConnection(null); setDemo(false); setDevices([]); setError(null);
  };
  const tryDemo = () => {
    generation.current++;
    active.current = null; setConnection(null); setDemo(true);
    setDevices(structuredClone(demoDevices)); setError(null);
  };
  const requireConnection = () => {
    if (!active.current) throw new Error('Connect your home before adding or changing devices.');
    return active.current;
  };
  const action = async (id: string, operation: string, data: any = {}) => {
    if (mutation.current) return false;
    // Keep rapid remote commands visually steady. The in-flight guard still
    // prevents overlapping requests; only setup/voice needs a loading state.
    const showProgress = !['key', 'text', 'launch'].includes(operation);
    mutation.current = true; generation.current++;
    if (showProgress) setBusy(true);
    setError(null);
    const current = active.current;
    try {
      if (demo) {
        if (operation === 'voice') throw new Error('Voice is available after connecting a real stick.');
        setDevices(previous => previous.map(device => device.id !== id ? device : {
          ...device,
          connected: operation === 'connect' ? true : device.connected,
          is_on: data.key === 'sleep' ? false : data.key === 'wake' ? true : device.is_on,
          current_app: operation === 'launch' ? (device.apps.find(a => a.id === data.app_id)?.target ?? device.current_app) : data.key === 'home' ? 'local.tv.home' : device.current_app,
        }));
        if (showProgress) setNotice('Demo · Connected');
        return true;
      }
      const result = await request<Device>(requireConnection(), `/devices/${id}/${operation}`, 'POST', data, operation === 'voice' ? 35000 : 15000);
      if (active.current === current) setDevices(previous => previous.map(d => d.id === id ? result : d));
      return true;
    } catch (e) { setError(message(e)); return false; }
    finally { mutation.current = false; if (showProgress) setBusy(false); }
  };
  const add = async (data: { name: string; room: string; host: string }) => {
    const device = await request<Device>(requireConnection(), '/devices', 'POST', data);
    generation.current++; setDevices(previous => [...previous, device]); return device;
  };
  const update = async (id: string, data: unknown) => {
    if (demo) { setDevices(previous => previous.map(d => d.id === id ? { ...d, ...(data as object) } : d)); return; }
    const device = await request<Device>(requireConnection(), `/devices/${id}`, 'PATCH', data);
    generation.current++; setDevices(previous => previous.map(d => d.id === id ? device : d));
  };
  const remove = async (id: string) => {
    if (!demo) await request(requireConnection(), `/devices/${id}`, 'DELETE');
    generation.current++; setDevices(previous => previous.filter(d => d.id !== id));
  };
  const addApp = async (id: string, name: string, target: string) => {
    const app = demo ? { id: String(Date.now()), name, target } : await request<any>(requireConnection(), `/devices/${id}/apps`, 'POST', { name, target });
    generation.current++; setDevices(previous => previous.map(d => d.id === id ? { ...d, apps: [...d.apps, app] } : d));
  };
  const removeApp = async (id: string, appId: string) => {
    if (!demo) await request(requireConnection(), `/devices/${id}/apps/${appId}`, 'DELETE');
    generation.current++; setDevices(previous => previous.map(d => d.id === id ? { ...d, apps: d.apps.filter(a => a.id !== appId) } : d));
  };
  return <Context.Provider value={{ devices, connection, demo, loading, busy, error, notice, clearError: () => setError(null), refresh, connect, disconnect, tryDemo, action, add, update, remove, addApp, removeApp, discover: () => request(requireConnection(), '/discover') }}>{children}</Context.Provider>;
}
function message(error: unknown) { return error instanceof Error ? error.message : 'Something went wrong. Please try again.'; }
export function useHome() { const value = useContext(Context); if (!value) throw new Error('HomeProvider is missing'); return value; }
