// Runtime config. This is the only file you normally edit for local testing.
//
// API_BASE_URL: auth and device endpoints. server/app.py (port 1881) implements
//   /api/auth/*, so the same host serves both auth and read-only data.
//   Phone on the same Wi-Fi: use the computer LAN IPv4. Android emulator: http://10.0.2.2:1881.
// DATA_API_BASE_URL: read-only data service on the same server.
// USE_MOCK: false -> hit the real local SQLite service, true -> pure offline demo data.
// USE_DEVICE_MOCK: the storage device is a software simulation with no Python backend,
//   so it always runs the on-device state machine.

export const API_BASE_URL = 'http://10.179.44.13:1881';

export const DATA_API_BASE_URL = 'http://10.179.44.13:1881';

export const USE_MOCK = false;

export const USE_DEVICE_MOCK = true;

// Request timeout in ms. Local responses are single-digit ms, 8 s leaves plenty of room.
export const REQUEST_TIMEOUT = 8000;

// Simulated network latency in mock mode (ms).
export const MOCK_LATENCY = 260;

// Fallback snapshot date; /api/health overrides it on start-up.
export const FALLBACK_SNAPSHOT_DATE = '2026-12-02';
