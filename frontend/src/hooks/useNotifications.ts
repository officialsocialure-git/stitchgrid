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

export function useNotifications() {
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    if (typeof window !== "undefined" && !localStorage.getItem("sg_token")) {
      setNotifications([]);
      setLoading(false);
      return;
    }
    try {
      const data = await api.get<AppNotification[]>("/notifications");
      setNotifications(Array.isArray(data) ? data : []);
    } catch (error) {
      // Expired sessions are handled centrally by ApiClient (clear session + redirect).
      // Avoid noisy console errors while the browser navigates to sign-in.
      if (error instanceof Error && /invalid.*token|expired.*token|authentication required/i.test(error.message)) {
        return;
      }
      console.error("Failed to load notifications:", error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
    const unsubscribe = realtime.subscribe(
      ["notification:new", "order:updated", "sample:created", "sample:updated", "quotation:created"],
      refresh
    );
    const interval = window.setInterval(refresh, 25000);
    window.addEventListener("focus", refresh);
    return () => {
      unsubscribe();
      window.clearInterval(interval);
      window.removeEventListener("focus", refresh);
    };
  }, [refresh]);

  const unreadCount = useMemo(
    () => notifications.filter((notification) => !notification.readAt).length,
    [notifications]
  );
  const unreadSampleCount = useMemo(
    () => notifications.filter((notification) => !notification.readAt && notification.title === "Sample received").length,
    [notifications]
  );

  const markRead = useCallback(async (id: string) => {
    await api.patch(`/notifications/${id}/read`, {});
    setNotifications((current) =>
      current.map((notification) =>
        notification.id === id
          ? { ...notification, readAt: new Date().toISOString() }
          : notification
      )
    );
  }, []);

  const clearAll = useCallback(async () => {
    await api.delete<{ deleted: number }>("/notifications");
    setNotifications([]);
  }, []);

  return { notifications, unreadCount, unreadSampleCount, loading, refresh, markRead, clearAll };
}
