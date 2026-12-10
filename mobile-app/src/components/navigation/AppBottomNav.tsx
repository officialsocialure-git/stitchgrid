import React, { useCallback, useState } from 'react';
import { LayoutChangeEvent, Pressable, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as SecureStore from 'expo-secure-store';
import { apiGet } from '@/services/api';
import { useRealtimeRefresh } from '@/hooks/useRealtimeRefresh';
import { PRE_SHIP_STATUS_SET } from '@/features/buyer/orders/orderService';
import { ui } from '@/theme/ui';

type IconName = React.ComponentProps<typeof MaterialCommunityIcons>['name'];
type Tab = { section: string; label: string; icon: IconName; selectedIcon: IconName };

const BUYER_TABS: Tab[] = [
  { section: 'home', label: 'Home', icon: 'home-outline', selectedIcon: 'home' },
  { section: 'categories', label: 'Categories', icon: 'view-grid-outline', selectedIcon: 'view-grid' },
  { section: 'orders', label: 'Orders', icon: 'package-variant-closed', selectedIcon: 'package-variant' },
  { section: 'chat', label: 'Chats', icon: 'message-text-outline', selectedIcon: 'message-text' },
  { section: 'profile', label: 'Profile', icon: 'account-outline', selectedIcon: 'account' },
];

const SUPPLIER_TABS: Tab[] = [
  { section: 'home', label: 'Home', icon: 'home-outline', selectedIcon: 'home' },
  { section: 'offers', label: 'My Offers', icon: 'tag-outline', selectedIcon: 'tag' },
  { section: 'orders', label: 'Orders', icon: 'package-variant-closed', selectedIcon: 'package-variant' },
  { section: 'chat', label: 'Chats', icon: 'message-text-outline', selectedIcon: 'message-text' },
  { section: 'business-profile', label: 'Profile', icon: 'account-outline', selectedIcon: 'account' },
];

type Props = {
  role: 'BUYER' | 'SUPPLIER';
  activeSection: string;
  onNavigate: (section: string) => void;
  onLayout?: (event: LayoutChangeEvent) => void;
  guestMode?: boolean;
};

type BadgeOrder = {
  id: string;
  poNumber?: string;
  buyerOrgId?: string;
  status: string;
  buyerReviewSubmitted?: boolean;
  samples?: { notes?: string | null; status?: string }[];
};
type BadgePaymentOrder = {
  id: string;
  buyerOrgId?: string;
  paymentPlan?: { milestones?: { status: string }[] } | null;
  paymentTransactions?: { refunds?: { status: string }[] }[];
};
type BadgeNotification = { id: string; title?: string; body?: string; readAt?: string | null };

export function AppBottomNav({ role, activeSection, onNavigate, onLayout, guestMode = false }: Props) {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [profileBadgeCount, setProfileBadgeCount] = useState(0);
  const refreshProfileBadge = useCallback(async () => {
    if (guestMode) {
      setProfileBadgeCount(0);
      return;
    }
    try {
      const raw = await SecureStore.getItemAsync('sg_membership');
      const membership = raw ? JSON.parse(raw) : null;
      if (membership?.role !== role) {
        setProfileBadgeCount(0);
        return;
      }

      const notificationsPromise = apiGet<BadgeNotification[]>('/notifications').catch(() => []);
      if (role === 'SUPPLIER') {
        const notifications = await notificationsPromise;
        setProfileBadgeCount(Array.isArray(notifications) ? notifications.filter(item => !item.readAt).length : 0);
        return;
      }

      const orgId = String(membership?.organizationId || membership?.organization?.id || '');
      if (!orgId) {
        const notifications = await notificationsPromise;
        setProfileBadgeCount(Array.isArray(notifications) ? notifications.filter(item => !item.readAt).length : 0);
        return;
      }

      const [ordersData, paymentDashboard, notificationsData] = await Promise.all([
        apiGet<BadgeOrder[]>('/purchase-orders').catch(() => []),
        apiGet<{ orders?: BadgePaymentOrder[] }>('/payments/dashboard').catch(() => ({ orders: [] })),
        notificationsPromise,
      ]);
      const orders = (Array.isArray(ordersData) ? ordersData : []).filter(order => order.buyerOrgId === orgId);
      const paymentOrders = (Array.isArray(paymentDashboard?.orders) ? paymentDashboard.orders : []).filter(order => order.buyerOrgId === orgId);
      const duePaymentOrderIds = new Set<string>();

      orders.forEach(order => {
        const sampleRecords = (order.samples || []).map(sample => {
          try {
            const meta = JSON.parse(sample.notes || '{}');
            return {
              amount: Number(meta.samplePrice || 0),
              status: String(meta.samplePaymentStatus || sample.status || '').toUpperCase(),
            };
          } catch {
            return { amount: 0, status: String(sample.status || '').toUpperCase() };
          }
        }).filter(sample => sample.amount > 0);
        const unpaidSample = sampleRecords.find(sample => !['PAID', 'COMPLETED'].includes(sample.status));
        const sampleEligible = !['PO_CREATED', 'PENDING_ACCEPTANCE', 'CANCELLED'].includes(order.status);
        const sampleApproved = ['SAMPLE_APPROVED', 'PRODUCTION_STARTED', 'IN_PRODUCTION', 'QC_PENDING', 'QC', 'READY_TO_DISPATCH', 'DISPATCHED', 'DELIVERED', 'COMPLETED'].includes(order.status);
        const paymentOrder = paymentOrders.find(payment => payment.id === order.id);
        const hasDueMilestone = (paymentOrder?.paymentPlan?.milestones || []).some(milestone => milestone.status === 'DUE');
        if (unpaidSample && sampleEligible) duePaymentOrderIds.add(order.id);
        else if (!unpaidSample && hasDueMilestone && (!sampleRecords.length || sampleApproved)) duePaymentOrderIds.add(order.id);
      });

      const toPay = duePaymentOrderIds.size;
      const toShipOrders = orders.filter(order => PRE_SHIP_STATUS_SET.has(order.status));
      const toReceiveOrders = orders.filter(order => order.status === 'DISPATCHED');
      const toReviewOrders = orders.filter(order => ['DELIVERED', 'COMPLETED'].includes(order.status) && !order.buyerReviewSubmitted);
      const refundOrders = paymentOrders.filter(order => (order.paymentTransactions || []).some(transaction => (transaction.refunds || []).length > 0));
      const pendingTileCount = toPay + toShipOrders.length + toReceiveOrders.length + toReviewOrders.length + refundOrders.length;

      // Notifications mentioning an order already represented by an actionable order tile
      // are not added a second time to the aggregate Profile badge.
      const pendingOrderIds = new Set<string>([
        ...duePaymentOrderIds,
        ...toShipOrders.map(order => order.id),
        ...toReceiveOrders.map(order => order.id),
        ...toReviewOrders.map(order => order.id),
        ...refundOrders.map(order => order.id),
      ]);
      const pendingPoNumbers = new Set(
        orders.filter(order => pendingOrderIds.has(order.id) && order.poNumber).map(order => String(order.poNumber).toUpperCase()),
      );
      const unreadNotifications = (Array.isArray(notificationsData) ? notificationsData : []).filter(item => !item.readAt);
      const representedPoNumbers = new Set<string>();
      unreadNotifications.forEach(item => {
        const content = `${item.title || ''} ${item.body || ''}`.toUpperCase();
        pendingPoNumbers.forEach(poNumber => {
          if (content.includes(poNumber)) representedPoNumbers.add(poNumber);
        });
      });
      const uniqueUnreadNotifications = Math.max(0, unreadNotifications.length - representedPoNumbers.size);
      setProfileBadgeCount(pendingTileCount + uniqueUnreadNotifications);
    } catch {
      // Keep the last known badge if a background refresh fails.
    }
  }, [guestMode, role]);

  useFocusEffect(useCallback(() => {
    void refreshProfileBadge();
  }, [refreshProfileBadge]));
  useRealtimeRefresh(refreshProfileBadge, ['notification:new', '*']);

  const tabs = role === 'SUPPLIER' ? SUPPLIER_TABS : BUYER_TABS;
  const active = role === 'BUYER'
    ? activeSection === 'tracking' || activeSection === 'samples' || activeSection === 'payments' ? 'orders'
      : activeSection === 'profile' || activeSection === 'account-settings' || activeSection === 'organization-settings' ? 'profile'
        : activeSection === 'offers' || activeSection === 'requests' || activeSection === 'rfq' || activeSection === 'cart' ? 'home'
          : activeSection
    : activeSection === 'offers' ? 'offers'
      : activeSection === 'tracking' || activeSection === 'samples' || activeSection === 'payments' ? 'orders'
        : activeSection === 'profile' || activeSection === 'account-settings' || activeSection === 'organization-settings' ? 'business-profile'
          : activeSection;

  const handleTabPress = (section: string) => {
    if (role === 'BUYER' && section === 'categories') {
      if (activeSection !== 'categories') {
        router.push((guestMode ? '/buyer/categories?guest=1' : '/buyer/categories') as any);
      }
      return;
    }
    if (guestMode && section !== 'home') {
      router.push('/login' as any);
      return;
    }
    if (role === 'BUYER' && section === 'profile') {
      router.push('/buyer/profile' as any);
      return;
    }
    onNavigate(section);
  };

  return (
    <View onLayout={onLayout} style={[styles.shell, { paddingBottom: Math.max(insets.bottom, 8) }]}>
      <View style={styles.bar} accessibilityRole="tablist">
        {tabs.map(tab => {
          const selected = tab.section === active;
          return (
            <Pressable
              key={tab.section}
              onPress={() => handleTabPress(tab.section)}
              accessibilityRole="tab"
              accessibilityLabel={
                (tab.section === 'profile' || tab.section === 'business-profile') && profileBadgeCount > 0
                  ? `${tab.label}, ${profileBadgeCount > 99 ? '99 plus' : profileBadgeCount} pending updates`
                  : tab.label
              }
              accessibilityState={{ selected }}
              style={({ pressed }) => [
                styles.tab,
                pressed && styles.pressed,
              ]}
            >
              <>
                <View style={styles.iconWrap}>
                  <MaterialCommunityIcons
                    name={selected ? tab.selectedIcon : tab.icon}
                    size={25}
                    color={selected ? ui.accent : '#252B36'}
                    accessible={false}
                  />
                  {(tab.section === 'profile' || tab.section === 'business-profile') && profileBadgeCount > 0 ? (
                    <View style={styles.profileBadge}>
                      <Text style={styles.profileBadgeText}>{profileBadgeCount > 99 ? '99+' : profileBadgeCount}</Text>
                    </View>
                  ) : null}
                </View>
                <Text numberOfLines={1} style={[styles.label, selected && styles.selectedLabel]}>
                  {tab.label}
                </Text>
              </>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  shell: {
    backgroundColor: '#FFFFFF',
    borderTopColor: '#E8E8EE',
    borderTopWidth: 1,
    width: '100%',
    shadowColor: '#111827',
    shadowOffset: { width: 0, height: -3 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 10,
  },
  bar: {
    flexDirection: 'row',
    paddingTop: 9,
    paddingHorizontal: 5,
    minHeight: 82,
    maxWidth: 900,
    width: '100%',
    alignSelf: 'center',
  },
  tab: {
    flex: 1,
    minWidth: 0,
    minHeight: 58,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingHorizontal: 2,
  },
  rfqTab: { marginTop: -23, justifyContent: 'flex-start', gap: 3, zIndex: 2 },
  rfqButton: {
    width: 66,
    height: 66,
    borderRadius: 33,
    backgroundColor: ui.accent,
    borderWidth: 5,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: ui.accent,
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.24,
    shadowRadius: 9,
    elevation: 8,
  },
  rfqLabel: { color: ui.accent, fontSize: 12, lineHeight: 16, fontWeight: '800', textAlign: 'center' },
  iconWrap: { position: 'relative', width: 32, height: 29, alignItems: 'center', justifyContent: 'center' },
  profileBadge: { position: 'absolute', top: -5, right: -10, minWidth: 17, height: 17, paddingHorizontal: 4, borderRadius: 9, backgroundColor: ui.accent, borderWidth: 1.5, borderColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  profileBadgeText: { color: '#FFFFFF', fontSize: 9, lineHeight: 12, fontWeight: '800', textAlign: 'center' },
  label: { color: '#303746', fontSize: 12, lineHeight: 16, fontWeight: '500', textAlign: 'center' },
  selectedLabel: { color: ui.accent, fontWeight: '700' },
  pressed: { opacity: 0.62 },
});
