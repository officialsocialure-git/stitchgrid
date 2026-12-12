import { useCallback, useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { isRealtimeConnected, subscribeRealtime } from '@/services/realtime';

/**
 * Focus-aware real-time refresh hook.
 * - Matches only the declared event topics (never forces hidden stack screens to refetch).
 * - If an event arrives while unfocused, marks the screen dirty and performs a single quiet
 *   reconcile when the user returns to that screen.
 * - Keeps low-frequency polling ONLY when focused, active, and WebSocket is disconnected.
 */
export function useRealtimeRefresh(
  refresh: (quiet?: boolean) => void | Promise<void>,
  topics: string[],
  fallbackMs = 60000,
) {
  const refreshRef = useRef(refresh);
  refreshRef.current = refresh;
  const topicsKey = topics.join('|');
  const focusedRef = useRef(true);
  const dirtyWhileUnfocusedRef = useRef(false);
  const runRefreshRef = useRef<() => void>(() => {});

  useFocusEffect(
    useCallback(() => {
      focusedRef.current = true;
      if (dirtyWhileUnfocusedRef.current) {
        dirtyWhileUnfocusedRef.current = false;
        runRefreshRef.current();
      }
      return () => {
        focusedRef.current = false;
      };
    }, []),
  );

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let lastRefreshAt = 0;
    const allowedTopics = new Set(topicsKey.split('|'));
    const hasWildcard = allowedTopics.has('*');

    const matchesTopic = (topic: string) => {
      if (topic === 'connection:restored') return true;
      if (hasWildcard || allowedTopics.has(topic)) return true;
      for (const candidate of allowedTopics) {
        if (candidate.endsWith(':*')) {
          const prefix = candidate.slice(0, -1);
          if (topic.startsWith(prefix)) return true;
        }
      }
      return false;
    };

    const runRefresh = () => {
      const now = Date.now();
      if (now - lastRefreshAt < 1200) return;
      lastRefreshAt = now;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        void refreshRef.current(true);
      }, 250);
    };
    runRefreshRef.current = runRefresh;

    const unsubscribe = subscribeRealtime((payload) => {
      if (!matchesTopic(payload.topic)) return;
      if (!focusedRef.current || AppState.currentState !== 'active') {
        dirtyWhileUnfocusedRef.current = true;
        return;
      }
      runRefresh();
    });

    const fallback = setInterval(() => {
      if (focusedRef.current && AppState.currentState === 'active' && !isRealtimeConnected()) {
        runRefresh();
      }
    }, fallbackMs);

    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        // Reconcile if dirty or while offline/disconnected; avoid redundant bursts if socket stayed live.
        if (focusedRef.current && (dirtyWhileUnfocusedRef.current || !isRealtimeConnected())) {
          dirtyWhileUnfocusedRef.current = false;
          runRefresh();
        }
      }
    });

    return () => {
      unsubscribe();
      clearInterval(fallback);
      appState.remove();
      if (timer) clearTimeout(timer);
    };
  }, [topicsKey, fallbackMs]);
}
