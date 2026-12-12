import { AppState, AppStateStatus } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { io, Socket } from 'socket.io-client';
import { REALTIME_URL, STORAGE_KEYS } from '@/constants';
import type {
  ConnectionStatusListener,
  RealtimeListener,
  RealtimeSyncPayload,
  SocketConnectionStatus,
} from '@/types';

export type { RealtimeSyncPayload, SocketConnectionStatus };

const MAX_SEEN_EVENT_IDS = 500;
const BACKGROUND_DISCONNECT_DELAY_MS = 20000;

const listeners = new Set<RealtimeListener>();
const statusListeners = new Set<ConnectionStatusListener>();
const seenEventIds: string[] = [];
const seenEventIdSet = new Set<string>();

let socket: Socket | null = null;
let activeToken: string | null = null;
let connectionStatus: SocketConnectionStatus = 'idle';
let appStateSubscription: { remove: () => void } | null = null;
let backgroundDisconnectTimer: ReturnType<typeof setTimeout> | undefined;
let wasDisconnectedSinceConnect = false;
let isNetworkOnline = true;
let lifecycleRefCount = 0;

function setConnectionStatus(next: SocketConnectionStatus) {
  if (connectionStatus === next) return;
  connectionStatus = next;
  statusListeners.forEach((listener) => {
    try {
      listener(next);
    } catch (error) {
      console.warn('[REALTIME] Status listener failed', error);
    }
  });
}

function recordEventId(eventId?: string): boolean {
  if (!eventId) return true;
  if (seenEventIdSet.has(eventId)) return false;
  seenEventIdSet.add(eventId);
  seenEventIds.push(eventId);
  if (seenEventIds.length > MAX_SEEN_EVENT_IDS) {
    const oldest = seenEventIds.shift();
    if (oldest) seenEventIdSet.delete(oldest);
  }
  return true;
}

function notify(payload: RealtimeSyncPayload) {
  if (!recordEventId(payload.eventId)) return;
  listeners.forEach((listener) => {
    try {
      listener(payload);
    } catch (error) {
      console.warn('[REALTIME] Listener failed', error);
    }
  });
}

function attachSocketHandlers(instance: Socket) {
  instance.on('connect', () => {
    isNetworkOnline = true;
    const shouldEmitRestored = wasDisconnectedSinceConnect;
    wasDisconnectedSinceConnect = false;
    setConnectionStatus('connected');
    console.info('[REALTIME] Connected');
    if (shouldEmitRestored) {
      notify({ topic: 'connection:restored', action: 'refresh', timestamp: new Date().toISOString() });
    }
  });

  instance.on('disconnect', (reason) => {
    wasDisconnectedSinceConnect = true;
    if (connectionStatus !== 'auth_expired') {
      setConnectionStatus(isNetworkOnline ? 'reconnecting' : 'offline');
    }
    console.info('[REALTIME] Disconnected', reason);
  });

  instance.on('connect_error', (error: Error & { data?: { code?: string } }) => {
    wasDisconnectedSinceConnect = true;
    const code = error?.data?.code || error?.message || '';
    if (/AUTH_EXPIRED|INVALID_TOKEN|ACCOUNT_INACTIVE|401/i.test(code)) {
      console.warn('[REALTIME] Authentication rejected:', code);
      setConnectionStatus('auth_expired');
      // Stop infinite reconnect loop with an invalid/expired token.
      instance.disconnect();
      notify({ topic: 'auth:expired', action: 'refresh', data: { code }, timestamp: new Date().toISOString() });
      return;
    }

    const msg = error?.message || 'Connection failed';
    setConnectionStatus(/network|timeout|xhr poll error|websocket error/i.test(msg) && !isNetworkOnline ? 'offline' : 'reconnecting');
    console.warn('[REALTIME] Connection error', msg, {
      url: REALTIME_URL,
      transport: instance.io.engine?.transport?.name || 'handshake',
    });
  });

  instance.io.on('reconnect_attempt', () => {
    if (connectionStatus !== 'auth_expired') {
      setConnectionStatus('reconnecting');
    }
  });

  // Primary unified channel used by STITCHGRID backend. All events carry eventId for deduplication.
  instance.on('sync', (payload: RealtimeSyncPayload) => {
    if (payload && typeof payload.topic === 'string') notify(payload);
  });
}

export function connectRealtime(token: string) {
  if (!token) return;
  if (backgroundDisconnectTimer) {
    clearTimeout(backgroundDisconnectTimer);
    backgroundDisconnectTimer = undefined;
  }

  if (socket && activeToken === token) {
    if (connectionStatus === 'auth_expired') return;
    if (!socket.connected && !socket.active) {
      setConnectionStatus('connecting');
      socket.connect();
    }
    return;
  }

  if (socket) {
    socket.removeAllListeners();
    socket.disconnect();
    socket = null;
  }

  activeToken = token;
  wasDisconnectedSinceConnect = false;
  setConnectionStatus('connecting');

  socket = io(REALTIME_URL, {
    auth: (cb) => {
      cb({ token: activeToken || '' });
    },
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 30000,
    randomizationFactor: 0.5,
    // Fail hung sockets cleanly in 25s so jittered exponential backoff retries promptly.
    timeout: 25000,
  });

  attachSocketHandlers(socket);
}

export async function initializeRealtime(forceTokenCheck = false) {
  try {
    const token = await SecureStore.getItemAsync(STORAGE_KEYS.TOKEN);
    if (!token) {
      disconnectRealtime();
      return;
    }
    if (forceTokenCheck && connectionStatus === 'auth_expired' && token !== activeToken) {
      setConnectionStatus('idle');
    }
    connectRealtime(token);
  } catch (error) {
    console.warn('[REALTIME] Unable to restore socket session', error);
  }
}

export function disconnectRealtime() {
  if (backgroundDisconnectTimer) {
    clearTimeout(backgroundDisconnectTimer);
    backgroundDisconnectTimer = undefined;
  }
  if (socket) {
    socket.removeAllListeners();
    socket.disconnect();
    socket = null;
  }
  activeToken = null;
  wasDisconnectedSinceConnect = false;
  setConnectionStatus('idle');
}

export function isRealtimeConnected() {
  return Boolean(socket?.connected);
}

export function getRealtimeStatus(): SocketConnectionStatus {
  return connectionStatus;
}

export function subscribeRealtime(listener: RealtimeListener) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function subscribeConnectionStatus(listener: ConnectionStatusListener) {
  statusListeners.add(listener);
  listener(connectionStatus);
  return () => {
    statusListeners.delete(listener);
  };
}

export function markRealtimeAuthExpired() {
  if (connectionStatus === 'auth_expired') return;
  if (socket) {
    socket.disconnect();
  }
  setConnectionStatus('auth_expired');
  notify({ topic: 'auth:expired', action: 'refresh', timestamp: new Date().toISOString() });
}

export function markRealtimeNetworkReachable(reachable: boolean) {
  isNetworkOnline = reachable;
  if (!reachable && !socket?.connected && connectionStatus !== 'idle' && connectionStatus !== 'auth_expired') {
    setConnectionStatus('offline');
  } else if (reachable && activeToken && !socket?.connected && connectionStatus === 'offline') {
    setConnectionStatus('reconnecting');
    if (socket && !socket.active) socket.connect();
  }
}

export function verifyRealtimeConnection(timeoutMs = 4000): Promise<boolean> {
  return new Promise((resolve) => {
    if (!socket?.connected) {
      resolve(false);
      return;
    }
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(false);
      }
    }, timeoutMs);
    try {
      socket.emit('realtime:ping', (res?: { ok?: boolean }) => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve(Boolean(res?.ok));
        }
      });
    } catch {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        resolve(false);
      }
    }
  });
}

export function onRealtimeAppStateChange(callback: (state: AppStateStatus) => void) {
  const subscription = AppState.addEventListener('change', callback);
  return () => subscription.remove();
}

function handleAppStateChange(nextState: AppStateStatus) {
  if (nextState === 'background' || nextState === 'inactive') {
    if (!backgroundDisconnectTimer && socket?.connected) {
      backgroundDisconnectTimer = setTimeout(() => {
        backgroundDisconnectTimer = undefined;
        if (socket?.connected) {
          wasDisconnectedSinceConnect = true;
          socket.disconnect();
          setConnectionStatus('idle');
          console.info('[REALTIME] Paused socket while app is backgrounded');
        }
      }, BACKGROUND_DISCONNECT_DELAY_MS);
    }
    return;
  }

  if (nextState === 'active') {
    if (backgroundDisconnectTimer) {
      clearTimeout(backgroundDisconnectTimer);
      backgroundDisconnectTimer = undefined;
    }
    if (activeToken && !socket?.connected && connectionStatus !== 'auth_expired') {
      void initializeRealtime();
    }
  }
}

export function retainRealtimeLifecycle() {
  lifecycleRefCount += 1;
  if (!appStateSubscription) {
    appStateSubscription = AppState.addEventListener('change', handleAppStateChange);
  }
  return () => {
    lifecycleRefCount = Math.max(0, lifecycleRefCount - 1);
    if (lifecycleRefCount === 0 && appStateSubscription) {
      appStateSubscription.remove();
      appStateSubscription = null;
      if (backgroundDisconnectTimer) {
        clearTimeout(backgroundDisconnectTimer);
        backgroundDisconnectTimer = undefined;
      }
    }
  };
}
