"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "@/services/api";
import { realtime } from "@/services/realtime.service";

export interface AppNotification {
  id: string;
  title: string;
  body: string;
  readAt: string | null;
  createdAt: string;
}

type StoreState = {
  notifications: AppNotification[];
  loading: boolean;
};

let storeState: StoreState = {
  notifications: [],
  loading: true,
};

const subscribers = new Set<(state: StoreState) => void>();
let inflightRefresh: Promise<void> | null = null;
let sharedUnsubRealtime: (() => void) | null = null;
let sharedInterval: ReturnType<typeof setInterval> | null = null;
let sharedListenersBound = false;

function emitStore() {
  subscribers.forEach((listener) => {
    try {
      listener(storeState);
    } catch {
      // ignore subscriber error
    }
  });
}

async function fetchSharedNotifications(): Promise<void> {
  if (typeof window !== "undefined" && !localStorage.getItem("sg_token")) {
    storeState = { notifications: [], loading: false };
    emitStore();
    return;
  }
  if (inflightRefresh) return inflightRefresh;

  inflightRefresh = (async () => {
    try {
      const data = await api.get<AppNotification[]>("/notifications");
      storeState = {
        notifications: Array.isArray(data) ? data : [],
        loading: false,
      };
      emitStore();
    } catch (error) {
      if (
        error instanceof Error &&
        /invalid.*token|expired.*token|authentication required/i.test(error.message)
      ) {
        return;
      }
      console.error("Failed to load notifications:", error);
      if (storeState.loading) {
        storeState = { ...storeState, loading: false };
        emitStore();
      }
    } finally {
      inflightRefresh = null;
    }
  })();

  return inflightRefresh;
}

const handleSharedVisibility = () => {
  if (document.visibilityState === "visible") {
    void fetchSharedNotifications();
  }
};

const handleSharedAuthReset = () => {
  storeState = { notifications: [], loading: true };
  emitStore();
  void fetchSharedNotifications();
};

function retainSharedNotifications() {
  if (typeof window === "undefined") return;
  if (!sharedListenersBound) {
    sharedListenersBound = true;
    sharedUnsubRealtime = realtime.subscribe(
      [
        "notification:new",
        "order:updated",
        "sample:created",
        "sample:updated",
        "quotation:created",
        "quotation:updated",
      ],
      () => {
        void fetchSharedNotifications();
      }
    );
    sharedInterval = setInterval(() => {
      if (document.visibilityState === "visible" && !realtime.isConnected()) {
        void fetchSharedNotifications();
      }
    }, 30000);
    document.addEventListener("visibilitychange", handleSharedVisibility);
    window.addEventListener("stitchgrid:reconnected", handleSharedAuthReset);
    window.addEventListener("sg_session_expired", handleSharedAuthReset);
    window.addEventListener("sg_workspace_changed", handleSharedAuthReset);
    void fetchSharedNotifications();
  }
}

function releaseSharedNotifications() {
  if (subscribers.size > 0 || !sharedListenersBound) return;
  sharedListenersBound = false;
  sharedUnsubRealtime?.();
  sharedUnsubRealtime = null;
  if (sharedInterval) {
    clearInterval(sharedInterval);
    sharedInterval = null;
  }
  if (typeof window !== "undefined") {
    document.removeEventListener("visibilitychange", handleSharedVisibility);
    window.removeEventListener("stitchgrid:reconnected", handleSharedAuthReset);
    window.removeEventListener("sg_session_expired", handleSharedAuthReset);
    window.removeEventListener("sg_workspace_changed", handleSharedAuthReset);
  }
}

export function useNotifications() {
  const [state, setState] = useState<StoreState>(() => storeState);

  useEffect(() => {
    subscribers.add(setState);
    setState(storeState);
    retainSharedNotifications();
    return () => {
      subscribers.delete(setState);
      releaseSharedNotifications();
    };
  }, []);

  const refresh = useCallback(() => fetchSharedNotifications(), []);

  const unreadCount = useMemo(
    () => state.notifications.filter((notification) => !notification.readAt).length,
    [state.notifications]
  );
  const unreadSampleCount = useMemo(
    () =>
      state.notifications.filter(
        (notification) => !notification.readAt && notification.title === "Sample received"
      ).length,
    [state.notifications]
  );

  const markRead = useCallback(async (id: string) => {
    await api.patch(`/notifications/${id}/read`, {});
    const nowIso = new Date().toISOString();
    storeState = {
      ...storeState,
      notifications: storeState.notifications.map((notification) =>
        notification.id === id
          ? { ...notification, readAt: notification.readAt || nowIso }
          : notification
      ),
    };
    emitStore();
  }, []);

  const clearAll = useCallback(async () => {
    await api.delete<{ deleted: number }>("/notifications");
    storeState = { ...storeState, notifications: [] };
    emitStore();
  }, []);

  return {
    notifications: state.notifications,
    unreadCount,
    unreadSampleCount,
    loading: state.loading,
    refresh,
    markRead,
    clearAll,
  };
}
