import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { DeviceEventEmitter } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { STORAGE_KEYS } from '@/constants';
import { apiGet } from '@/services/api';
import { getGuestCart } from '@/services/marketplace/cartService';
import {
  getRealtimeStatus,
  initializeRealtime,
  retainRealtimeLifecycle,
  subscribeConnectionStatus,
  subscribeRealtime,
  type SocketConnectionStatus,
} from '@/services/realtime';
import type { Membership } from '@/types';
import { PRE_SHIP_STATUS_SET } from '@/features/buyer/orders/orderService';

type SocketContextValue = {
  status: SocketConnectionStatus;
  isConnected: boolean;
  lastSyncedAt: number | null;
  reconnectNow: () => Promise<void>;
};

type BadgesContextValue = {
  unreadNotifications: number;
  pendingSamples: number;
  buyerCartCount: number;
  buyerOrderBadgeCount: number;
  supplierBadgeCount: number;
  memberships: Membership[];
  activeRole: 'BUYER' | 'SUPPLIER' | 'ADMIN' | null;
  organizationId: string;
  refreshBadges: (options?: { includeOrderCounts?: boolean; force?: boolean }) => Promise<void>;
};

const SocketContext = createContext<SocketContextValue>({
  status: 'idle',
  isConnected: false,
  lastSyncedAt: null,
  reconnectNow: async () => {},
});

const BadgesContext = createContext<BadgesContextValue>({
  unreadNotifications: 0,
  pendingSamples: 0,
  buyerCartCount: 0,
  buyerOrderBadgeCount: 0,
  supplierBadgeCount: 0,
  memberships: [],
  activeRole: null,
  organizationId: '',
  refreshBadges: async () => {},
});

type BadgeOrder = {
  id: string;
  poNumber?: string;
  buyerOrgId?: string;
  status: string;
  deliveryAddressStatus?: string;
  buyerReviewSubmitted?: boolean;
  samples?: { notes?: string | null; status?: string }[];
};

type BadgePaymentOrder = {
  id: string;
  buyerOrgId?: string;
  paymentPlan?: { milestones?: { status: string }[] } | null;
  paymentTransactions?: { refunds?: { status: string }[] }[];
};

type BadgeNotification = {
  id: string;
  title?: string;
  body?: string;
  readAt?: string | null;
};

export function RealtimeProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<SocketConnectionStatus>(() => getRealtimeStatus());
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);

  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [pendingSamples, setPendingSamples] = useState(0);
  const [buyerCartCount, setBuyerCartCount] = useState(0);
  const [buyerOrderBadgeCount, setBuyerOrderBadgeCount] = useState(0);
  const [supplierBadgeCount, setSupplierBadgeCount] = useState(0);
  const [memberships, setMemberships] = useState<Membership[]>([]);
  const [activeRole, setActiveRole] = useState<'BUYER' | 'SUPPLIER' | 'ADMIN' | null>(null);
  const [organizationId, setOrganizationId] = useState('');

  const inflightBadgesRef = useRef<Promise<void> | null>(null);
  const lastBadgesFetchAtRef = useRef(0);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const membershipsLoadedForUserRef = useRef<string>('');

  useEffect(() => {
    const releaseLifecycle = retainRealtimeLifecycle();
    const unsubStatus = subscribeConnectionStatus((next) => {
      setStatus(next);
      if (next === 'connected') setLastSyncedAt(Date.now());
    });
    return () => {
      releaseLifecycle();
      unsubStatus();
    };
  }, []);

  const refreshCartOnly = useCallback(async (roleOverride?: string | null, orgIdOverride?: string) => {
    const token = await SecureStore.getItemAsync(STORAGE_KEYS.TOKEN).catch(() => null);
    if (!token) {
      const guestItems = await getGuestCart().catch(() => []);
      setBuyerCartCount(guestItems.length);
      return;
    }
    const resolvedRole = roleOverride ?? activeRole;
    const resolvedOrg = orgIdOverride ?? organizationId;
    if (resolvedRole !== 'BUYER' || !resolvedOrg) {
      setBuyerCartCount(0);
      return;
    }
    try {
      const cart = await apiGet<{ itemCount?: number; items?: unknown[] }>(
        `/cart?organizationId=${encodeURIComponent(resolvedOrg)}`,
      );
      setBuyerCartCount(
        Number.isFinite(Number(cart?.itemCount))
          ? Math.max(0, Number(cart.itemCount))
          : Array.isArray(cart?.items) ? cart.items.length : 0,
      );
    } catch {
      // Preserve last known badge on transient network failure.
    }
  }, [activeRole, organizationId]);

  const refreshBadges = useCallback(async (options?: { includeOrderCounts?: boolean; force?: boolean }) => {
    const includeOrders = options?.includeOrderCounts ?? true;
    const force = options?.force ?? false;
    const now = Date.now();
    if (!force && inflightBadgesRef.current) {
      return inflightBadgesRef.current;
    }
    if (!force && now - lastBadgesFetchAtRef.current < 2500) {
      return;
    }

    const work = (async () => {
      try {
        lastBadgesFetchAtRef.current = Date.now();
        const [token, membershipRaw, userRaw] = await Promise.all([
          SecureStore.getItemAsync(STORAGE_KEYS.TOKEN).catch(() => null),
          SecureStore.getItemAsync(STORAGE_KEYS.MEMBERSHIP).catch(() => null),
          SecureStore.getItemAsync(STORAGE_KEYS.USER).catch(() => null),
        ]);

        if (!token) {
          setUnreadNotifications(0);
          setPendingSamples(0);
          setBuyerOrderBadgeCount(0);
          setSupplierBadgeCount(0);
          setMemberships([]);
          setActiveRole(null);
          setOrganizationId('');
          membershipsLoadedForUserRef.current = '';
          const guestItems = await getGuestCart().catch(() => []);
          setBuyerCartCount(guestItems.length);
          return;
        }

        const membership = membershipRaw ? (JSON.parse(membershipRaw) as Membership) : null;
        const userObj = userRaw ? (JSON.parse(userRaw) as { id?: string }) : null;
        const role = (membership?.role as 'BUYER' | 'SUPPLIER' | 'ADMIN' | undefined) || null;
        const orgId = String(membership?.organizationId || (membership as any)?.organization?.id || '');
        setActiveRole(role);
        setOrganizationId(orgId);

        const userCacheKey = `${userObj?.id || ''}:${role || ''}:${orgId}`;
        const shouldFetchMe = force || membershipsLoadedForUserRef.current !== userCacheKey;

        const notificationsPromise = apiGet<BadgeNotification[]>('/notifications').catch(() => null);
        const mePromise = shouldFetchMe
          ? apiGet<{ memberships?: Membership[] }>('/auth/me').catch(() => null)
          : Promise.resolve(null);

        if (role === 'SUPPLIER') {
          const [notifications, me] = await Promise.all([notificationsPromise, mePromise]);
          if (me && Array.isArray(me.memberships)) {
            setMemberships(me.memberships);
            membershipsLoadedForUserRef.current = userCacheKey;
          }
          if (Array.isArray(notifications)) {
            const unread = notifications.filter((item) => !item.readAt).length;
            setUnreadNotifications(unread);
            setSupplierBadgeCount(unread);
          }
          setPendingSamples(0);
          setBuyerCartCount(0);
          setBuyerOrderBadgeCount(0);
          setLastSyncedAt(Date.now());
          return;
        }

        if (role !== 'BUYER' || !orgId) {
          const [notifications, me] = await Promise.all([notificationsPromise, mePromise]);
          if (me && Array.isArray(me.memberships)) {
            setMemberships(me.memberships);
            membershipsLoadedForUserRef.current = userCacheKey;
          }
          if (Array.isArray(notifications)) {
            setUnreadNotifications(notifications.filter((item) => !item.readAt).length);
          }
          setLastSyncedAt(Date.now());
          return;
        }

        const [notifications, me, samples, cart, ordersData, paymentDashboard] = await Promise.all([
          notificationsPromise,
          mePromise,
          apiGet<any[]>('/samples').catch(() => null),
          apiGet<{ itemCount?: number; items?: unknown[] }>(`/cart?organizationId=${encodeURIComponent(orgId)}`).catch(() => null),
          includeOrders ? apiGet<BadgeOrder[]>('/purchase-orders').catch(() => null) : Promise.resolve(null),
          includeOrders ? apiGet<{ orders?: BadgePaymentOrder[] }>('/payments/dashboard').catch(() => null) : Promise.resolve(null),
        ]);

        if (me && Array.isArray(me.memberships)) {
          setMemberships(me.memberships);
          membershipsLoadedForUserRef.current = userCacheKey;
        }
        if (Array.isArray(notifications)) {
          setUnreadNotifications(notifications.filter((item) => !item.readAt).length);
        }
        if (Array.isArray(samples)) {
          setPendingSamples(samples.filter((s) => String(s.status).toUpperCase() === 'DISPATCHED').length);
        }
        if (cart) {
          setBuyerCartCount(
            Number.isFinite(Number(cart.itemCount))
              ? Math.max(0, Number(cart.itemCount))
              : Array.isArray(cart.items) ? cart.items.length : 0,
          );
        }

        if (includeOrders && Array.isArray(ordersData)) {
          const orders = ordersData.filter((order) => order.buyerOrgId === orgId);
          const paymentOrders = (Array.isArray(paymentDashboard?.orders) ? paymentDashboard.orders : []).filter(
            (order) => order.buyerOrgId === orgId,
          );
          const duePaymentOrderIds = new Set<string>();

          orders.forEach((order) => {
            const sampleRecords = (order.samples || [])
              .map((sample) => {
                try {
                  const meta = JSON.parse(sample.notes || '{}');
                  return {
                    amount: Number(meta.samplePrice || 0),
                    status: String(meta.samplePaymentStatus || sample.status || '').toUpperCase(),
                  };
                } catch {
                  return { amount: 0, status: String(sample.status || '').toUpperCase() };
                }
              })
              .filter((sample) => sample.amount > 0);
            const unpaidSample = sampleRecords.find((sample) => !['PAID', 'COMPLETED'].includes(sample.status));
            const sampleEligible = !['PO_CREATED', 'PENDING_ACCEPTANCE', 'CANCELLED'].includes(order.status);
            const sampleApproved = [
              'SAMPLE_APPROVED', 'PRODUCTION_STARTED', 'IN_PRODUCTION',
              'QC_PENDING', 'QC', 'READY_TO_DISPATCH', 'DISPATCHED', 'DELIVERED', 'COMPLETED',
            ].includes(order.status);
            const paymentOrder = paymentOrders.find((payment) => payment.id === order.id);
            const hasDueMilestone = (paymentOrder?.paymentPlan?.milestones || []).some((m) => m.status === 'DUE');
            if (unpaidSample && sampleEligible) duePaymentOrderIds.add(order.id);
            else if (!unpaidSample && hasDueMilestone && (!sampleRecords.length || sampleApproved)) duePaymentOrderIds.add(order.id);
          });

          const toPay = duePaymentOrderIds.size;
          const toShipOrders = orders.filter((order) => PRE_SHIP_STATUS_SET.has(order.status));
          const toReceiveOrders = orders.filter((order) => order.status === 'DISPATCHED');
          const toReviewOrders = orders.filter(
            (order) => ['DELIVERED', 'COMPLETED'].includes(order.status) && !order.buyerReviewSubmitted,
          );
          const refundOrders = paymentOrders.filter((order) =>
            (order.paymentTransactions || []).some((tx) => (tx.refunds || []).length > 0),
          );
          const pendingTileCount =
            toPay + toShipOrders.length + toReceiveOrders.length + toReviewOrders.length + refundOrders.length;

          const pendingOrderIds = new Set<string>([
            ...duePaymentOrderIds,
            ...toShipOrders.map((o) => o.id),
            ...toReceiveOrders.map((o) => o.id),
            ...toReviewOrders.map((o) => o.id),
            ...refundOrders.map((o) => o.id),
          ]);
          const pendingPoNumbers = new Set(
            orders
              .filter((o) => pendingOrderIds.has(o.id) && o.poNumber)
              .map((o) => String(o.poNumber).toUpperCase()),
          );
          const unreadList = (Array.isArray(notifications) ? notifications : []).filter((n) => !n.readAt);
          const representedPoNumbers = new Set<string>();
          unreadList.forEach((item) => {
            const content = `${item.title || ''} ${item.body || ''}`.toUpperCase();
            pendingPoNumbers.forEach((poNumber) => {
              if (content.includes(poNumber)) representedPoNumbers.add(poNumber);
            });
          });
          const uniqueUnreadNotifications = Math.max(0, unreadList.length - representedPoNumbers.size);
          setBuyerOrderBadgeCount(pendingTileCount + uniqueUnreadNotifications);
        }
        setLastSyncedAt(Date.now());
      } catch {
        // Keep existing badge counts if a sync fails.
      } finally {
        inflightBadgesRef.current = null;
      }
    })();

    inflightBadgesRef.current = work;
    return work;
  }, []);

  const scheduleBadgesRefresh = useCallback((includeOrders = false, delayMs = 900) => {
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    debounceTimerRef.current = setTimeout(() => {
      void refreshBadges({ includeOrderCounts: includeOrders, force: true });
    }, delayMs);
  }, [refreshBadges]);

  useEffect(() => {
    void refreshBadges({ includeOrderCounts: true, force: true });

    const unsubSocket = subscribeRealtime((payload) => {
      const topic = payload.topic;
      if (topic === 'connection:restored') {
        scheduleBadgesRefresh(true, 500);
        return;
      }
      if (topic === 'buyer:cart-updated') {
        const count = Number((payload.data as { itemCount?: number } | undefined)?.itemCount);
        if (Number.isFinite(count)) {
          setBuyerCartCount(Math.max(0, count));
        } else {
          void refreshCartOnly();
        }
        return;
      }
      if (topic === 'notification:new') {
        setUnreadNotifications((n) => n + 1);
        setSupplierBadgeCount((n) => (activeRole === 'SUPPLIER' ? n + 1 : n));
        scheduleBadgesRefresh(false, 1200);
        return;
      }
      if (/^(order|payment|sample|qc|milestone):/.test(topic)) {
        scheduleBadgesRefresh(true, 1000);
      }
    });

    const notifSub = DeviceEventEmitter.addListener('stitchgrid:notifications-updated', () => {
      scheduleBadgesRefresh(true, 200);
    });
    const cartSub = DeviceEventEmitter.addListener('stitchgrid:cart-updated', () => {
      void refreshCartOnly();
    });
    const sessionSub = DeviceEventEmitter.addListener('stitchgrid:session-updated', () => {
      membershipsLoadedForUserRef.current = '';
      void refreshBadges({ includeOrderCounts: true, force: true });
    });

    return () => {
      unsubSocket();
      notifSub.remove();
      cartSub.remove();
      sessionSub.remove();
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    };
  }, [activeRole, refreshBadges, refreshCartOnly, scheduleBadgesRefresh]);

  const reconnectNow = useCallback(async () => {
    await initializeRealtime(true);
  }, []);

  const socketValue = useMemo<SocketContextValue>(
    () => ({
      status,
      isConnected: status === 'connected',
      lastSyncedAt,
      reconnectNow,
    }),
    [status, lastSyncedAt, reconnectNow],
  );

  const badgesValue = useMemo<BadgesContextValue>(
    () => ({
      unreadNotifications,
      pendingSamples,
      buyerCartCount,
      buyerOrderBadgeCount,
      supplierBadgeCount,
      memberships,
      activeRole,
      organizationId,
      refreshBadges,
    }),
    [
      unreadNotifications,
      pendingSamples,
      buyerCartCount,
      buyerOrderBadgeCount,
      supplierBadgeCount,
      memberships,
      activeRole,
      organizationId,
      refreshBadges,
    ],
  );

  return (
    <SocketContext.Provider value={socketValue}>
      <BadgesContext.Provider value={badgesValue}>{children}</BadgesContext.Provider>
    </SocketContext.Provider>
  );
}

export function useSocketStatus() {
  return useContext(SocketContext);
}

export function useAppBadges() {
  return useContext(BadgesContext);
}
