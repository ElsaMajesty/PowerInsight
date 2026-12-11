import { NativeModules, Platform } from 'react-native';
import * as FileSystem from 'expo-file-system';

const devHost = NativeModules.SourceCode?.scriptURL?.match(/^https?:\/\/([^/:]+)/)?.[1];
const browserHost = typeof window === 'undefined' ? '127.0.0.1' : window.location?.hostname;
const isLoopback = !devHost || ['127.0.0.1', 'localhost'].includes(devHost);
const nativeHost = Platform.OS === 'android' && isLoopback ? '10.0.2.2' : devHost || '127.0.0.1';
const host = Platform.OS === 'web' ? browserHost || '127.0.0.1' : nativeHost;

const standaloneHost = Platform.OS === 'android' && !__DEV__ ? process.env.EXPO_PUBLIC_LAN_HOST : null;
const connectionFile = FileSystem.documentDirectory ? FileSystem.documentDirectory + 'server-host.txt' : null;
let selectedHost = standaloneHost || host;

// Set EXPO_PUBLIC_API_BASE_URL when the data service runs on another host or port.
export let API_BASE_URL = process.env.EXPO_PUBLIC_API_BASE_URL || 'http://' + (standaloneHost || host) + ':1881';
export { API_BASE_URL as DATA_API_BASE_URL };

export const USE_MOCK = false;

export let DEVICE_API_BASE_URL = process.env.EXPO_PUBLIC_DEVICE_API_BASE_URL ||
  'http://' + (standaloneHost || host) + ':1880';
export const USE_DEVICE_MOCK = process.env.EXPO_PUBLIC_DEVICE_MOCK === '1';

export function getServerHost() {
  return selectedHost;
}

function applyServerHost(value) {
  selectedHost = value;
  API_BASE_URL = 'http://' + value + ':1881';
  DEVICE_API_BASE_URL = 'http://' + value + ':1880';
}

export async function loadServerHost() {
  if (Platform.OS !== 'android' || !connectionFile) return;
  try {
    const value = (await FileSystem.readAsStringAsync(connectionFile)).trim();
    if (validServerHost(value)) applyServerHost(value);
  } catch {
    // The first run uses the bundled server address.
  }
}

function validServerHost(value) {
  const labels = value.split('.');
  if (labels.length === 4 && labels.every(label => /^\d+$/.test(label))) {
    return labels.every(label => /^(0|[1-9]\d{0,2})$/.test(label) && Number(label) <= 255);
  }
  return value.length <= 253 && labels.every(label => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(label));
}

export async function saveServerHost(input) {
  const value = input.trim().toLowerCase();
  if (!validServerHost(value)) throw new Error('Enter the computer IPv4 address or hostname.');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const services = await Promise.allSettled([1881, 1880].map(async port => {
      const res = await fetch('http://' + value + ':' + port + '/api/health', { signal: controller.signal });
      if (!res.ok) throw new Error();
      const health = await res.json();
      if (health.ok === false) throw new Error();
    }));
    const unavailable = ['Data service (1881)', 'Node-RED (1880)'].filter((_, index) => services[index].status === 'rejected');
    if (unavailable.length) throw new Error('Cannot reach ' + unavailable.join(' or ') + '. Check Wi-Fi and the computer address.');
    await FileSystem.writeAsStringAsync(connectionFile, value);
    applyServerHost(value);
  } finally {
    clearTimeout(timer);
  }
}

// Request timeout in ms. Local responses are single-digit ms, 8 s leaves plenty of room.
export const REQUEST_TIMEOUT = 8000;

// Simulated network latency in mock mode (ms).
export const MOCK_LATENCY = 260;

// Fallback snapshot date; /api/health overrides it on start-up.
export const FALLBACK_SNAPSHOT_DATE = '2026-12-02';
