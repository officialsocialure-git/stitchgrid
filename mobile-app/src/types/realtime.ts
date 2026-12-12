export type SocketConnectionStatus =
  | 'idle'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'offline'
  | 'auth_expired';

export type RealtimeSyncPayload = {
  eventId?: string;
  topic: string;
  action?: string;
  id?: string;
  data?: unknown;
  timestamp?: string;
};

export type RealtimeListener = (payload: RealtimeSyncPayload) => void;
export type ConnectionStatusListener = (status: SocketConnectionStatus) => void;
