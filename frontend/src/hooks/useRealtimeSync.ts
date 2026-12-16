"use client";

import { useEffect, useRef, useCallback } from "react";
import { realtime } from "@/services/realtime.service";

interface UseRealtimeSyncOptions {
  topics?: string[];
  onSync: () => void | Promise<void>;
  pollIntervalMs?: number;
  enabled?: boolean;
}

export function useRealtimeSync({
  topics = [],
  onSync,
  pollIntervalMs = 30000,
  enabled = true,
}: UseRealtimeSyncOptions) {
  const onSyncRef = useRef(onSync);
  onSyncRef.current = onSync;

  const topicsKey = topics.join("|");
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const triggerSync = useCallback(() => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }
    debounceTimerRef.current = setTimeout(() => {
      onSyncRef.current();
    }, 220);
  }, []);

  useEffect(() => {
    if (!enabled) return;

    const stableTopics = topicsKey ? topicsKey.split("|").filter(Boolean) : [];
    const unsubscribe = realtime.subscribe(stableTopics, () => {
      triggerSync();
    });

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        triggerSync();
      }
    };

    const handleOnlineOrReconnect = () => {
      triggerSync();
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("online", handleOnlineOrReconnect);
    window.addEventListener("stitchgrid:reconnected", handleOnlineOrReconnect);

    let pollInterval: ReturnType<typeof setInterval> | null = null;
    if (pollIntervalMs > 0) {
      const effectivePollMs = realtime.isConnected()
        ? Math.max(pollIntervalMs, 60000)
        : pollIntervalMs;
      pollInterval = setInterval(() => {
        if (document.visibilityState === "visible") {
          triggerSync();
        }
      }, effectivePollMs);
    }

    return () => {
      unsubscribe();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("online", handleOnlineOrReconnect);
      window.removeEventListener("stitchgrid:reconnected", handleOnlineOrReconnect);
      if (pollInterval) clearInterval(pollInterval);
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    };
  }, [enabled, topicsKey, pollIntervalMs, triggerSync]);
}

