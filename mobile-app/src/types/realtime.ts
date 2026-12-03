export type RealtimeSyncPayload = {
  topic: string;
  action?: string;
  id?: string;
  data?: unknown;
  timestamp?: string;
};

export type RealtimeListener = (payload: RealtimeSyncPayload) => void;
