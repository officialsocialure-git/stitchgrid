import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Linking,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as SecureStore from 'expo-secure-store';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppHeader } from '@/components/layout/AppHeader';
import { AppBottomNav } from '@/components/navigation/AppBottomNav';
import { ListSkeleton } from '@/components/Skeleton';
import { useRealtimeRefresh } from '@/hooks/useRealtimeRefresh';
import { apiGet, apiRequest, API_BASE_URL } from '@/services/api';
import { clearSession } from '@/services/auth/sessionService';
import { getWishlistIds } from '@/services/wishlist/wishlistService';
import { PRE_SHIP_STATUS_SET } from '@/features/buyer/orders/orderService';

const PURPLE = '#5B13EC';
const LIGHT_PURPLE = '#F3EEFC';

type BusinessMediaItem = {
  id?: string;
  mediaType: string;
  url: string;
};

type OrgProfile = {
  id: string;
  name: string;
  legalName?: string | null;
  taxId?: string | null;
  city?: string | null;
  country?: string | null;
  address?: string | null;
  verificationStatus?: 'APPROVED' | 'PENDING' | 'REJECTED' | string;
  businessMedia?: BusinessMediaItem[];
};

type PurchaseOrderSummary = {
  id: string;
  buyerOrgId: string;
  status: string;
  deliveryAddressStatus?: string;
  buyerReviewSubmitted?: boolean;
  samples?: { notes?: string | null; status?: string }[];
};

type PaymentOrderSummary = {
  id: string;
  buyerOrgId: string;
  paymentPlan?: {
    milestones?: { status: string }[];
  } | null;
  paymentTransactions?: {
    status: string;
    refunds?: { status: string }[];
  }[];
};

type BuyerNotificationRow = {
  id: string;
  title?: string;
  body?: string;
  type?: string;
  category?: string;
  readAt?: string | null;
};

type InfoModalType = 'help' | 'terms' | 'privacy' | null;

function resolveMediaUri(uri?: string | null): string {
  if (!uri) return '';
  if (uri.startsWith('http://') || uri.startsWith('https://')) return uri;
  const host = API_BASE_URL.replace(/\/api\/?$/, '');
  return `${host}${uri.startsWith('/') ? '' : '/'}${uri}`;
}

const SHORTCUT_ITEMS: {
  key: string;
  label: string;
  icon: React.ComponentProps<typeof MaterialCommunityIcons>['name'];
  route: string;
}[] = [
  { key: 'rfqs', label: 'RFQs', icon: 'file-document-multiple-outline', route: '/buyer/post-rfq' },
  { key: 'requests', label: 'My Requests', icon: 'file-document-outline', route: '/buyer/requests' },
  { key: 'offers', label: 'My Offers', icon: 'swap-horizontal', route: '/buyer/offers' },
  { key: 'samples', label: 'Samples', icon: 'hanger', route: '/buyer/samples' },
  { key: 'favorites', label: 'Favorites', icon: 'heart-outline', route: '/buyer/wishlist' },
  { key: 'notifications', label: 'Notifications', icon: 'bell-outline', route: '/buyer/notifications' },
];

const TERMS_SECTIONS = [
  {
    title: '1. B2B Platform Scope',
    body: 'STITCHGRID connects verified garment buyers, brands, and manufacturing suppliers for quotation requests (RFQs), sampling, production tracking, and purchase orders.',
  },
  {
    title: '2. RFQs, Quotations & Purchase Orders',
    body: 'Submitting an RFQ or cart quotation request invites suppliers to provide pricing, lead times, and terms. Formal commercial obligations take effect upon quotation acceptance and Purchase Order generation.',
  },
  {
    title: '3. Milestone Payments & Quality Checks',
    body: 'Purchase order payments follow the agreed production and final milestone schedule facilitated by supported payment partners. Buyers are responsible for reviewing sample and QC reports prior to approving final dispatch releases.',
  },
  {
    title: '4. Account Verification & Accurate Data',
    body: 'Organizations must maintain accurate company, GST/tax, and delivery address records. STITCHGRID may restrict unverified or inaccurate accounts to protect marketplace integrity.',
  },
];

const PRIVACY_SECTIONS = [
  {
    title: '1. Information We Collect',
    body: 'Account credentials, organization/company profile, GST/tax IDs, RFQs, quotations, purchase orders, delivery addresses, payment/refund references, messages, and essential session security logs.',
  },
  {
    title: '2. How We Use Information',
    body: 'To authenticate accounts, facilitate B2B sourcing workflows between buyers and suppliers, verify businesses, process milestone payments via Razorpay, and deliver order notifications.',
  },
  {
    title: '3. How Information Is Shared',
    body: 'Shared only with involved sourcing counterparties (buyers/suppliers) and essential infrastructure partners (Razorpay, Cloudinary, Google Auth) as required to operate STITCHGRID.',
  },
  {
    title: '4. Security & Privacy Requests',
    body: 'Contact officialsocialure@gmail.com to request data review, corrections, or privacy support.',
  },
];

export default function BuyerProfileScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [profile, setProfile] = useState<OrgProfile | null>(null);
  const [fallbackOrgName, setFallbackOrgName] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [orders, setOrders] = useState<PurchaseOrderSummary[]>([]);
  const [paymentOrders, setPaymentOrders] = useState<PaymentOrderSummary[]>([]);
  const [wishlistCount, setWishlistCount] = useState(0);
  const [unreadNotificationCount, setUnreadNotificationCount] = useState(0);
  const [notificationRows, setNotificationRows] = useState<BuyerNotificationRow[]>([]);
  const [seenBadgeItems, setSeenBadgeItems] = useState<Record<string, string[]>>({});
  const [editingOrganizationField, setEditingOrganizationField] = useState<keyof Pick<OrgProfile, 'name' | 'legalName' | 'taxId' | 'city' | 'country' | 'address'> | null>(null);
  const [organizationFieldDraft, setOrganizationFieldDraft] = useState('');
  const [savingOrganizationField, setSavingOrganizationField] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [infoModal, setInfoModal] = useState<InfoModalType>(null);

  const loadProfileData = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    setError('');
    try {
      const raw = await SecureStore.getItemAsync('sg_membership');
      const member = raw ? JSON.parse(raw) : null;
      const orgId = String(member?.organizationId || member?.organization?.id || '');
      if (member?.organization?.name) {
        setFallbackOrgName(String(member.organization.name));
      }
      if (!orgId) {
        throw new Error('Buyer organization session not found. Please sign in again.');
      }
      const seenRaw = await SecureStore.getItemAsync(`sg_buyer_badges_seen_${orgId}`);
      const parsedSeen = seenRaw ? JSON.parse(seenRaw) : {};
      setSeenBadgeItems(parsedSeen && typeof parsedSeen === 'object' ? parsedSeen : {});


      const [orgData, galleryData, ordersData, payDash, wishlistIds, notificationsData] = await Promise.all([
        apiGet<OrgProfile>(`/organization-profile?organizationId=${encodeURIComponent(orgId)}`),
        apiGet<BusinessMediaItem[]>(`/business-gallery?organizationId=${encodeURIComponent(orgId)}`).catch(() => []),
        apiGet<PurchaseOrderSummary[]>('/purchase-orders').catch(() => []),
        apiGet<{ orders?: PaymentOrderSummary[] }>('/payments/dashboard').catch(() => ({ orders: [] })),
        getWishlistIds(false).catch(() => []),
        apiGet<BuyerNotificationRow[]>('/notifications').catch(() => []),
      ]);

      setProfile(orgData);
      const logoMedia =
        (Array.isArray(galleryData) ? galleryData : []).find(m => m.mediaType === 'COMPANY_LOGO') ||
        (orgData?.businessMedia || []).find(m => m.mediaType === 'COMPANY_LOGO');
      setLogoUrl(resolveMediaUri(logoMedia?.url));

      const buyerPos = (Array.isArray(ordersData) ? ordersData : []).filter(
        o => o.buyerOrgId === orgId,
      );
      setOrders(buyerPos);

      const buyerPayOrders = (Array.isArray(payDash?.orders) ? payDash.orders : []).filter(
        o => o.buyerOrgId === orgId,
      );
      setPaymentOrders(buyerPayOrders);
      setWishlistCount(Array.isArray(wishlistIds) ? wishlistIds.length : 0);
      const notificationList = Array.isArray(notificationsData) ? notificationsData : [];
      setNotificationRows(notificationList);
      setUnreadNotificationCount(notificationList.filter(item => !item.readAt).length);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load buyer profile.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadProfileData(false);
  }, [loadProfileData]);

  useFocusEffect(
    useCallback(() => {
      void loadProfileData(true);
    }, [loadProfileData]),
  );

  useRealtimeRefresh(() => loadProfileData(true), ['order:created', 'order:updated', 'payment:updated', 'payment:refund_updated', 'sample:created', 'sample:updated', 'notification:new', 'rfq:updated', 'quotation:created', 'quotation:updated', 'admin:verification_updated']);

  const orderCounts = useMemo(() => {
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
    const toPay = Array.from(duePaymentOrderIds).filter(id => !(seenBadgeItems.TO_PAY || []).includes(id)).length;
    const toShip = orders.filter(o => PRE_SHIP_STATUS_SET.has(o.status) && !(seenBadgeItems.TO_SHIP || []).includes(o.id)).length;
    const toReceive = orders.filter(o => o.status === 'DISPATCHED' && !(seenBadgeItems.TO_RECEIVE || []).includes(o.id)).length;
    const toReview = orders.filter(o => ['DELIVERED', 'COMPLETED'].includes(o.status) && !o.buyerReviewSubmitted && !(seenBadgeItems.TO_REVIEW || []).includes(o.id)).length;
    const refund = paymentOrders.filter(o => (o.paymentTransactions || []).some(tx => (tx.refunds || []).length > 0) && !(seenBadgeItems.REFUND || []).includes(o.id)).length;
    return { toPay, toShip, toReceive, toReview, refund };
  }, [orders, paymentOrders, seenBadgeItems]);

  const shortcutNotificationCounts = useMemo(() => {
    const counts: Record<string, number> = {
      rfqs: 0, requests: 0, offers: 0, samples: 0,
    };
    notificationRows.filter(item => !item.readAt).forEach(item => {
      const text = `${item.type || ''} ${item.category || ''} ${item.title || ''} ${item.body || ''}`.toLowerCase();
      const isSeen = (key: string) => (seenBadgeItems[key] || []).includes(item.id);
      if (/sample/.test(text) && !isSeen('samples')) counts.samples += 1;
      else if (/quotation|quote|offer/.test(text) && !isSeen('offers')) counts.offers += 1;
      else if (/rfq created|new rfq|rfq invitation|rfq request/.test(text) && !isSeen('rfqs')) counts.rfqs += 1;
      else if (/request|rfq/.test(text) && !isSeen('requests')) counts.requests += 1;
    });
    return counts;
  }, [notificationRows, seenBadgeItems]);

  const verificationState = useMemo(() => {
    const status = String(profile?.verificationStatus || 'PENDING').toUpperCase();
    if (status === 'APPROVED') {
      return {
        pillBg: '#DCFCE7',
        pillText: '#166534',
        pillLabel: 'Verified',
        cardBg: '#ECFDF5',
        iconColor: '#059669',
        title: 'Account Verified',
        subtitle: 'Your business buyer account is verified for sourcing and orders.',
      };
    }
    if (status === 'REJECTED') {
      return {
        pillBg: '#FEE2E2',
        pillText: '#991B1B',
        pillLabel: 'Action required',
        cardBg: '#FEF2F2',
        iconColor: '#DC2626',
        title: 'Verification requires attention',
        subtitle: 'Open Organization Settings to review and update your business details.',
      };
    }
    return {
      pillBg: '#FEF3C7',
      pillText: '#92400E',
      pillLabel: 'Pending verification',
      cardBg: '#F1ECFE',
      iconColor: PURPLE,
      title: 'Verification in progress',
      subtitle: "We'll notify you as soon as your business account is verified.",
    };
  }, [profile?.verificationStatus]);

  const markBadgeItemsSeen = async (key: string, ids: string[]) => {
    if (!ids.length) return;
    try {
      const raw = await SecureStore.getItemAsync('sg_membership');
      const member = raw ? JSON.parse(raw) : null;
      const orgId = String(member?.organizationId || member?.organization?.id || '');
      if (!orgId) return;
      const storageKey = `sg_buyer_badges_seen_${orgId}`;
      const stored = await SecureStore.getItemAsync(storageKey);
      const current = stored ? JSON.parse(stored) : {};
      const next = { ...(current && typeof current === 'object' ? current : {}), [key]: Array.from(new Set([...(current?.[key] || []), ...ids])) };
      await SecureStore.setItemAsync(storageKey, JSON.stringify(next));
      setSeenBadgeItems(next);
    } catch {
      // Badge dismissal is best-effort; source records remain unchanged.
    }
  };

  const confirmLogout = () => {
    Alert.alert('Log out', 'Are you sure you want to log out from STITCHGRID?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Log out',
        style: 'destructive',
        onPress: async () => {
          try {
            await clearSession();
            router.replace('/' as any);
          } catch {
            Alert.alert('Logout failed', 'Please try again.');
          }
        },
      },
    ]);
  };

  const openOrganizationSettings = () => {
    router.push({
      pathname: '/buyer/[section]',
      params: { section: 'organization-settings' },
    } as any);
  };

  const saveOrganizationField = async () => {
    if (!profile?.id || !editingOrganizationField) return;
    const field = editingOrganizationField;
    const nextValue = organizationFieldDraft.trim();
    if (field === 'name' && nextValue.length < 2) {
      Alert.alert('Check company name', 'Company name must contain at least 2 characters.');
      return;
    }
    setSavingOrganizationField(true);
    try {
      const updated = await apiRequest<OrgProfile>('/organization-profile', {
        method: 'PUT',
        body: {
          organizationId: profile.id,
          name: field === 'name' ? nextValue : profile.name,
          legalName: field === 'legalName' ? nextValue : profile.legalName || '',
          taxId: field === 'taxId' ? nextValue : profile.taxId || '',
          city: field === 'city' ? nextValue : profile.city || '',
          country: field === 'country' ? nextValue : profile.country || '',
          address: field === 'address' ? nextValue : profile.address || '',
        },
      });
      setProfile(previous => previous ? { ...previous, ...updated } : updated);
      setFallbackOrgName(updated.name || nextValue);
      setEditingOrganizationField(null);
      Alert.alert('Saved', 'Organization details updated successfully.');
    } catch (saveError) {
      Alert.alert('Save failed', saveError instanceof Error ? saveError.message : 'Unable to update organization details.');
    } finally {
      setSavingOrganizationField(false);
    }
  };

  const openOrdersFilter = (
    filterKey: 'ALL' | 'TO_PAY' | 'TO_SHIP' | 'TO_RECEIVE' | 'TO_REVIEW' | 'REFUND',
  ) => {
    const dedicatedRouteMap: Record<
      Exclude<typeof filterKey, 'ALL'>,
      '/buyer/to-pay' | '/buyer/to-ship' | '/buyer/to-receive' | '/buyer/to-review' | '/buyer/refunds'
    > = {
      TO_PAY: '/buyer/to-pay',
      TO_SHIP: '/buyer/to-ship',
      TO_RECEIVE: '/buyer/to-receive',
      TO_REVIEW: '/buyer/to-review',
      REFUND: '/buyer/refunds',
    };
    if (filterKey !== 'ALL') {
      router.push(dedicatedRouteMap[filterKey] as any);
      return;
    }
    router.push({
      pathname: '/buyer/[section]',
      params: { section: 'orders' },
    } as any);
  };

  const orderActions: {
    key: 'TO_PAY' | 'TO_SHIP' | 'TO_RECEIVE' | 'TO_REVIEW' | 'REFUND';
    label: string;
    icon: React.ComponentProps<typeof MaterialCommunityIcons>['name'];
    count: number;
  }[] = [
    { key: 'TO_PAY', label: 'To Pay', icon: 'credit-card-outline', count: orderCounts.toPay },
    { key: 'TO_SHIP', label: 'To Ship', icon: 'cube-outline', count: orderCounts.toShip },
    { key: 'TO_RECEIVE', label: 'To Receive', icon: 'truck-outline', count: orderCounts.toReceive },
    { key: 'TO_REVIEW', label: 'To Review', icon: 'check-circle-outline', count: orderCounts.toReview },
    { key: 'REFUND', label: 'Refund', icon: 'cached', count: orderCounts.refund },
  ];

  const handleBottomNav = (section: string) => {
    if (section === 'profile') return;
    if (section === 'home') {
      router.replace('/workspace?role=BUYER' as any);
      return;
    }
    router.push({ pathname: '/buyer/[section]', params: { section } } as any);
  };

  return (
    <View style={styles.screen}>
      <AppHeader
        role="BUYER"
        activeSection="profile"
        buyerHomeHeader
        showLogo
        showCart
      />

      {loading && !profile ? (
        <ScrollView contentContainerStyle={styles.scrollContent}>
          <ListSkeleton count={4} variant="stacked" />
        </ScrollView>
      ) : error && !profile ? (
        <View style={styles.errorStateBox}>
          <MaterialCommunityIcons name="alert-circle-outline" size={40} color="#DC2626" />
          <Text style={styles.errorTitle}>Unable to load profile</Text>
          <Text style={styles.errorMsg}>{error}</Text>
          <Pressable onPress={() => void loadProfileData(false)} style={styles.retryBtn}>
            <Text style={styles.retryBtnText}>Try Again</Text>
          </Pressable>
          <Pressable onPress={confirmLogout} style={styles.logoutRow}>
            <MaterialCommunityIcons name="logout" size={18} color="#DC2626" />
            <Text style={styles.logoutText}>Log out</Text>
          </Pressable>
        </View>
      ) : (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                void loadProfileData(true);
              }}
              tintColor={PURPLE}
              colors={[PURPLE]}
            />
          }
          showsVerticalScrollIndicator={false}
        >
          {/* Non-blocking error notice if refresh fails */}
          {error ? (
            <View style={styles.inlineError}>
              <Text style={styles.inlineErrorText} numberOfLines={1}>
                {error}
              </Text>
              <Pressable onPress={() => void loadProfileData(false)}>
                <Text style={styles.inlineRetryText}>Retry</Text>
              </Pressable>
            </View>
          ) : null}

          {/* B. Company Profile Card */}
          <Pressable
            onPress={openOrganizationSettings}
            style={({ pressed }) => [styles.companyCard, pressed && styles.pressedCard]}
            accessibilityRole="button"
            accessibilityLabel="Open Buyer Organization Profile"
          >
            <View style={styles.companyAvatar}>
              {logoUrl ? (
                <Image
                  source={{ uri: logoUrl }}
                  style={styles.companyLogoImg}
                  resizeMode="contain"
                  onError={() => setLogoUrl('')}
                />
              ) : (
                <MaterialCommunityIcons name="storefront-outline" size={26} color={PURPLE} />
              )}
            </View>

            <View style={styles.companyInfoCol}>
              <View style={styles.companyNameRow}>
                <Text numberOfLines={1} style={styles.companyName}>
                  {profile?.name || fallbackOrgName || 'Your Company'}
                </Text>
                <View style={styles.rolePill}>
                  <Text style={styles.rolePillText}>Buyer</Text>
                </View>
              </View>

              <Text style={styles.accountSubtitle}>Enterprise Buyer Account</Text>

              <View
                style={[
                  styles.verificationBadge,
                  { backgroundColor: verificationState.pillBg },
                ]}
              >
                <Text
                  style={[
                    styles.verificationBadgeText,
                    { color: verificationState.pillText },
                  ]}
                >
                  {verificationState.pillLabel}
                </Text>
              </View>
            </View>

            <Pressable
              onPress={openOrganizationSettings}
              hitSlop={10}
              style={styles.settingsBtn}
              accessibilityRole="button"
              accessibilityLabel="Organization settings"
            >
              <MaterialCommunityIcons name="cog-outline" size={22} color={PURPLE} />
            </Pressable>
          </Pressable>

          {/* C. My Orders Card */}
          <View style={styles.sectionCard}>
            <View style={styles.ordersHeaderRow}>
              <Text style={styles.sectionHeading}>My Orders</Text>
            </View>

            <View style={styles.ordersActionRow}>
              {orderActions.map(item => (
                <Pressable
                  key={item.key}
                  onPress={() => { void markBadgeItemsSeen(item.key, orders.filter(order => item.key === 'TO_PAY' ? true : item.key === 'TO_SHIP' ? PRE_SHIP_STATUS_SET.has(order.status) : item.key === 'TO_RECEIVE' ? order.status === 'DISPATCHED' : item.key === 'TO_REVIEW' ? ['DELIVERED', 'COMPLETED'].includes(order.status) && !order.buyerReviewSubmitted : item.key === 'REFUND' ? (paymentOrders.find(payment => payment.id === order.id)?.paymentTransactions || []).some(tx => (tx.refunds || []).length > 0) : false).map(order => order.id)); openOrdersFilter(item.key); }}
                  style={({ pressed }) => [styles.orderActionItem, pressed && styles.pressedCard]}
                  accessibilityRole="button"
                  accessibilityLabel={item.label}
                >
                  <View style={styles.orderIconWrap}>
                    <MaterialCommunityIcons name={item.icon} size={22} color={PURPLE} />
                    {item.count > 0 ? (
                      <View style={styles.miniCountBadge}>
                        <Text style={styles.miniCountText}>
                          {item.count > 99 ? '99+' : item.count}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                  <Text style={styles.orderActionLabel} numberOfLines={1}>
                    {item.label}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>

          {/* D. Buyer Account Shortcuts (3x2 Grid) */}
          <View style={styles.shortcutsCard}>
            <View style={styles.shortcutsGrid}>
              {SHORTCUT_ITEMS.map(item => {
                const countBadge =
                  item.key === 'favorites'
                    ? wishlistCount
                    : item.key === 'notifications'
                      ? unreadNotificationCount
                      : shortcutNotificationCounts[item.key] || 0;
                return (
                  <Pressable
                    key={item.key}
                    onPress={() => { const key = item.key; if (key !== 'favorites' && key !== 'notifications') { const matches = notificationRows.filter(row => { const value = `${row.type || ''} ${row.category || ''} ${row.title || ''} ${row.body || ''}`.toLowerCase(); return key === 'samples' ? /sample/.test(value) : key === 'offers' ? /quotation|quote|offer/.test(value) : key === 'rfqs' ? /rfq created|new rfq|rfq invitation|rfq request/.test(value) : key === 'requests' ? /request|rfq/.test(value) : false; }).map(row => row.id); void markBadgeItemsSeen(key, matches); } if (key === 'notifications') router.push({ pathname: '/buyer/[section]', params: { section: 'notifications' } } as any); else router.push(item.route as any); }}
                    style={({ pressed }) => [
                      styles.shortcutTile,
                      pressed && styles.pressedCard,
                    ]}
                    accessibilityRole="button"
                    accessibilityLabel={item.label}
                  >
                    <View style={styles.shortcutIconBox}>
                      <MaterialCommunityIcons name={item.icon} size={21} color={PURPLE} />
                      {countBadge > 0 ? (
                        <View style={styles.miniCountBadge}>
                          <Text style={styles.miniCountText}>
                            {countBadge > 99 ? '99+' : countBadge}
                          </Text>
                        </View>
                      ) : null}
                    </View>
                    <Text style={styles.shortcutLabel} numberOfLines={1}>
                      {item.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {/* E. Verification Status Card */}
          <Pressable
            onPress={openOrganizationSettings}
            style={({ pressed }) => [
              styles.verificationStatusCard,
              { backgroundColor: verificationState.cardBg },
              pressed && styles.pressedCard,
            ]}
            accessibilityRole="button"
            accessibilityLabel={verificationState.title}
          >
            <MaterialCommunityIcons
              name="shield-check-outline"
              size={24}
              color={verificationState.iconColor}
            />
            <View style={styles.verificationCopy}>
              <Text style={styles.verificationTitle}>{verificationState.title}</Text>
              <Text style={styles.verificationSub}>{verificationState.subtitle}</Text>
            </View>
          </Pressable>

          {/* Organization Profile & Compliance — plain rows, matching the profile's typography */}
          <View style={styles.organizationDetailsSection}>
            <Text style={styles.organizationDetailsHeading}>Organization Profile & Compliance</Text>
            <Text style={styles.organizationDetailsSubtitle}>Manage your enterprise details, verification and locations.</Text>
            <Pressable onPress={openOrganizationSettings} style={styles.organizationVerificationRow} accessibilityRole="button">
              <MaterialCommunityIcons name="shield-check-outline" size={21} color={verificationState.iconColor} />
              <View style={styles.organizationDetailsCopy}>
                <Text style={styles.organizationDetailsLabel}>Verification Status</Text>
                <Text style={styles.organizationDetailsValue}>{verificationState.pillLabel}</Text>
              </View>
              <MaterialCommunityIcons name="chevron-right" size={19} color="#9298A5" />
            </Pressable>
            {([
              { field: 'name', label: 'Organization / Company Name', value: profile?.name || fallbackOrgName || '', icon: 'domain', placeholder: 'Enter company name' },
              { field: 'legalName', label: 'Legal Name', value: profile?.legalName || '', icon: 'card-account-details-outline', placeholder: 'Registered legal name (optional)' },
              { field: 'taxId', label: 'GSTIN / Tax Identification', value: profile?.taxId || '', icon: 'file-document-outline', placeholder: 'e.g. 29AAAAA0000A1Z5' },
              { field: 'city', label: 'Primary Operating City', value: profile?.city || '', icon: 'map-marker-outline', placeholder: 'e.g. Mumbai, Tirupur, Noida' },
              { field: 'country', label: 'Country', value: profile?.country || '', icon: 'earth', placeholder: 'Enter country' },
              { field: 'address', label: 'Registered Address / Factory Location', value: profile?.address || '', icon: 'factory', placeholder: 'Enter registered or factory address' },
            ] as const).map(item => (
              <View key={item.field} style={styles.organizationDetailsRow}>
                <MaterialCommunityIcons name={item.icon as any} size={21} color={PURPLE} />
                <View style={styles.organizationDetailsCopy}>
                  <Text style={styles.organizationDetailsLabel}>{item.label}</Text>
                  {editingOrganizationField === item.field ? (
                    <>
                      <TextInput
                        value={organizationFieldDraft}
                        onChangeText={setOrganizationFieldDraft}
                        placeholder={item.placeholder}
                        placeholderTextColor="#9298A5"
                        multiline={item.field === 'address'}
                        style={styles.organizationDetailsInput}
                        editable={!savingOrganizationField}
                        autoFocus
                      />
                      <View style={styles.organizationEditActions}>
                        <Pressable onPress={() => setEditingOrganizationField(null)} disabled={savingOrganizationField} hitSlop={8}>
                          <Text style={styles.organizationCancelText}>Cancel</Text>
                        </Pressable>
                        <Pressable onPress={() => void saveOrganizationField()} disabled={savingOrganizationField} style={styles.organizationSaveAction}>
                          {savingOrganizationField ? <ActivityIndicator size="small" color="#FFFFFF" /> : <Text style={styles.organizationSaveText}>Save</Text>}
                        </Pressable>
                      </View>
                    </>
                  ) : (
                    <Pressable onPress={() => { setEditingOrganizationField(item.field); setOrganizationFieldDraft(item.value); }} accessibilityRole="button" accessibilityLabel={`Edit ${item.label}`}>
                      <Text numberOfLines={2} style={[styles.organizationDetailsValue, !item.value && styles.organizationDetailsEmpty]}>{item.value || item.placeholder}</Text>
                    </Pressable>
                  )}
                </View>
                {editingOrganizationField !== item.field && <Pressable onPress={() => { setEditingOrganizationField(item.field); setOrganizationFieldDraft(item.value); }} hitSlop={10} accessibilityRole="button" accessibilityLabel={`Edit ${item.label}`}><MaterialCommunityIcons name="chevron-right" size={19} color="#9298A5" /></Pressable>}
              </View>
            ))}
          </View>

          {/* F. Support and Legal Section */}
          <View style={styles.legalCard}>
            <Pressable
              onPress={() => setInfoModal('help')}
              style={({ pressed }) => [styles.legalRow, pressed && styles.pressedRow]}
              accessibilityRole="button"
              accessibilityLabel="Help Center"
            >
              <MaterialCommunityIcons name="headphones" size={20} color={PURPLE} />
              <Text style={styles.legalLabel}>Help Center</Text>
              <MaterialCommunityIcons name="chevron-right" size={20} color="#6B7280" />
            </Pressable>

            <View style={styles.legalDivider} />

            <Pressable
              onPress={() => setInfoModal('terms')}
              style={({ pressed }) => [styles.legalRow, pressed && styles.pressedRow]}
              accessibilityRole="button"
              accessibilityLabel="Terms & Conditions"
            >
              <MaterialCommunityIcons name="file-document-outline" size={20} color={PURPLE} />
              <Text style={styles.legalLabel}>Terms &amp; Conditions</Text>
              <MaterialCommunityIcons name="chevron-right" size={20} color="#6B7280" />
            </Pressable>

            <View style={styles.legalDivider} />

            <Pressable
              onPress={() => setInfoModal('privacy')}
              style={({ pressed }) => [styles.legalRow, pressed && styles.pressedRow]}
              accessibilityRole="button"
              accessibilityLabel="Privacy Policy"
            >
              <MaterialCommunityIcons name="lock-outline" size={20} color={PURPLE} />
              <Text style={styles.legalLabel}>Privacy Policy</Text>
              <MaterialCommunityIcons name="chevron-right" size={20} color="#6B7280" />
            </Pressable>
          </View>

          {/* G. Log out */}
          <Pressable
            onPress={confirmLogout}
            style={({ pressed }) => [styles.logoutRow, pressed && styles.pressedCard]}
            accessibilityRole="button"
            accessibilityLabel="Log out"
          >
            <MaterialCommunityIcons name="logout" size={19} color="#DC2626" />
            <Text style={styles.logoutText}>Log out</Text>
          </Pressable>
        </ScrollView>
      )}

      {/* Support & Legal Reader Modal */}
      <Modal
        visible={infoModal !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setInfoModal(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalSheet, { paddingBottom: Math.max(insets.bottom, 16) }]}>
            <View style={styles.modalHandle} />
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {infoModal === 'help'
                  ? 'Help Center'
                  : infoModal === 'terms'
                    ? 'Terms & Conditions'
                    : 'Privacy Policy'}
              </Text>
              <Pressable onPress={() => setInfoModal(null)} hitSlop={10}>
                <MaterialCommunityIcons name="close" size={22} color="#374151" />
              </Pressable>
            </View>

            <ScrollView
              style={styles.modalBody}
              contentContainerStyle={{ gap: 12, paddingBottom: 14 }}
              showsVerticalScrollIndicator={false}
            >
              {infoModal === 'help' ? (
                <>
                  <View style={styles.helpGuideCard}>
                    <Text style={styles.helpGuideTitle}>Buyer Sourcing Support</Text>
                    <Text style={styles.helpGuideDesc}>
                      Need help with RFQs, quotations, samples, order tracking, or milestone payments? Reach our team or manage active requests directly:
                    </Text>
                  </View>

                  <Pressable
                    onPress={() => {
                      setInfoModal(null);
                      router.push({ pathname: '/buyer/[section]', params: { section: 'chat' } } as any);
                    }}
                    style={styles.helpActionTile}
                  >
                    <MaterialCommunityIcons name="message-text-outline" size={20} color={PURPLE} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.helpActionTitle}>Message Suppliers in Chats</Text>
                      <Text style={styles.helpActionSub}>Continue conversations regarding RFQs or orders</Text>
                    </View>
                    <MaterialCommunityIcons name="chevron-right" size={18} color="#6B7280" />
                  </Pressable>

                  <Pressable
                    onPress={() => {
                      setInfoModal(null);
                      router.push({ pathname: '/buyer/[section]', params: { section: 'notifications' } } as any);
                    }}
                    style={styles.helpActionTile}
                  >
                    <MaterialCommunityIcons name="bell-outline" size={20} color={PURPLE} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.helpActionTitle}>Order &amp; Verification Updates</Text>
                      <Text style={styles.helpActionSub}>View your recent STITCHGRID notifications</Text>
                    </View>
                    <MaterialCommunityIcons name="chevron-right" size={18} color="#6B7280" />
                  </Pressable>

                  <Pressable
                    onPress={() => void Linking.openURL('mailto:officialsocialure@gmail.com?subject=STITCHGRID%20Buyer%20Support')}
                    style={styles.helpEmailBtn}
                  >
                    <MaterialCommunityIcons name="email-outline" size={18} color="#FFFFFF" />
                    <Text style={styles.helpEmailBtnText}>Email Support (officialsocialure@gmail.com)</Text>
                  </Pressable>
                </>
              ) : (
                (infoModal === 'terms' ? TERMS_SECTIONS : PRIVACY_SECTIONS).map(sec => (
                  <View key={sec.title} style={styles.legalDocSection}>
                    <Text style={styles.legalDocTitle}>{sec.title}</Text>
                    <Text style={styles.legalDocBody}>{sec.body}</Text>
                  </View>
                ))
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>

      <AppBottomNav role="BUYER" activeSection="profile" onNavigate={handleBottomNav} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#FAFAFC',
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 24,
    gap: 12,
  },
  errorStateBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 10,
  },
  errorTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#111827',
  },
  errorMsg: {
    fontSize: 13,
    color: '#6B7280',
    textAlign: 'center',
  },
  retryBtn: {
    marginTop: 4,
    backgroundColor: PURPLE,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 10,
  },
  retryBtnText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '700',
  },
  inlineError: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  inlineErrorText: {
    flex: 1,
    fontSize: 12,
    color: '#B91C1C',
    marginRight: 8,
  },
  inlineRetryText: {
    fontSize: 12,
    fontWeight: '700',
    color: PURPLE,
  },
  companyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#ECE9F5',
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    shadowColor: '#111827',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 1,
  },
  companyAvatar: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: LIGHT_PURPLE,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  companyLogoImg: {
    width: '82%',
    height: '82%',
  },
  companyInfoCol: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  companyNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  companyName: {
    fontSize: 16,
    fontWeight: '800',
    color: '#111827',
    flexShrink: 1,
  },
  rolePill: {
    backgroundColor: '#F1EAFE',
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 2.5,
  },
  rolePillText: {
    fontSize: 11,
    fontWeight: '700',
    color: PURPLE,
  },
  accountSubtitle: {
    fontSize: 12,
    color: '#4B5563',
    fontWeight: '500',
  },
  verificationBadge: {
    alignSelf: 'flex-start',
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 3,
    marginTop: 2,
  },
  verificationBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  settingsBtn: {
    padding: 4,
    alignSelf: 'flex-start',
  },
  sectionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#ECE9F5',
    paddingHorizontal: 14,
    paddingVertical: 14,
    gap: 14,
    shadowColor: '#111827',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 1,
  },
  ordersHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionHeading: {
    fontSize: 15,
    fontWeight: '800',
    color: '#111827',
  },
  viewAllLink: {
    fontSize: 12.5,
    fontWeight: '700',
    color: PURPLE,
  },
  ordersActionRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  orderActionItem: {
    flex: 1,
    alignItems: 'center',
    gap: 6,
  },
  orderIconWrap: {
    position: 'relative',
    width: 34,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  orderActionLabel: {
    fontSize: 10.5,
    fontWeight: '500',
    color: '#374151',
    textAlign: 'center',
  },
  miniCountBadge: {
    position: 'absolute',
    top: -3,
    right: -6,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: PURPLE,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  miniCountText: {
    fontSize: 9,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  shortcutsCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#ECE9F5',
    paddingVertical: 16,
    paddingHorizontal: 10,
    shadowColor: '#111827',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 1,
  },
  shortcutsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    rowGap: 16,
  },
  shortcutTile: {
    width: '33.33%',
    alignItems: 'center',
    gap: 7,
  },
  shortcutIconBox: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: LIGHT_PURPLE,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  shortcutLabel: {
    fontSize: 11.5,
    fontWeight: '500',
    color: '#374151',
    textAlign: 'center',
  },
  verificationStatusCard: {
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  verificationCopy: {
    flex: 1,
    gap: 2,
  },
  verificationTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#111827',
  },
  verificationSub: {
    fontSize: 11.5,
    lineHeight: 16,
    color: '#4B5563',
  },
  organizationDetailsSection: {
    paddingHorizontal: 2,
    paddingTop: 2,
    paddingBottom: 4,
  },
  organizationDetailsHeading: {
    fontSize: 14,
    lineHeight: 19,
    fontWeight: '700',
    color: '#202033',
  },
  organizationDetailsSubtitle: {
    fontSize: 11.5,
    lineHeight: 16,
    color: '#737B89',
    marginTop: 2,
    marginBottom: 5,
  },
  organizationVerificationRow: {
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingVertical: 7,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E9EAF0',
  },
  organizationDetailsRow: {
    minHeight: 58,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E9EAF0',
  },
  organizationDetailsCopy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  organizationDetailsLabel: {
    fontSize: 12.5,
    lineHeight: 17,
    fontWeight: '700',
    color: '#202033',
  },
  organizationDetailsValue: {
    fontSize: 11.5,
    lineHeight: 16,
    color: '#737B89',
  },
  organizationDetailsEmpty: {
    color: '#9298A5',
  },
  organizationDetailsInput: {
    minHeight: 38,
    borderBottomWidth: 1,
    borderBottomColor: '#D8D0E8',
    paddingVertical: 5,
    paddingHorizontal: 0,
    fontSize: 12,
    lineHeight: 17,
    color: '#202033',
  },
  organizationEditActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 16,
    marginTop: 8,
  },
  organizationCancelText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#737B89',
  },
  organizationSaveAction: {
    minWidth: 58,
    minHeight: 30,
    borderRadius: 7,
    backgroundColor: PURPLE,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  organizationSaveText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  legalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#ECE9F5',
    overflow: 'hidden',
    shadowColor: '#111827',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 1,
  },
  legalRow: {
    height: 50,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  legalLabel: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: '600',
    color: '#111827',
  },
  legalDivider: {
    height: 1,
    backgroundColor: '#F3F4F6',
    marginLeft: 46,
  },
  logoutRow: {
    marginTop: 4,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  logoutText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#DC2626',
  },
  pressedCard: {
    opacity: 0.78,
  },
  pressedRow: {
    backgroundColor: '#F9F7FD',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(17, 24, 39, 0.45)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingHorizontal: 16,
    paddingTop: 10,
    maxHeight: '80%',
  },
  modalHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#D1D5DB',
    alignSelf: 'center',
    marginBottom: 12,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#111827',
  },
  modalBody: {
    marginTop: 12,
  },
  helpGuideCard: {
    backgroundColor: LIGHT_PURPLE,
    borderRadius: 12,
    padding: 13,
    gap: 4,
  },
  helpGuideTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#111827',
  },
  helpGuideDesc: {
    fontSize: 12.5,
    lineHeight: 18,
    color: '#4B5563',
  },
  helpActionTile: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
  },
  helpActionTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#111827',
  },
  helpActionSub: {
    marginTop: 1,
    fontSize: 11.5,
    color: '#6B7280',
  },
  helpEmailBtn: {
    marginTop: 4,
    height: 44,
    borderRadius: 10,
    backgroundColor: PURPLE,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  helpEmailBtnText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '700',
  },
  legalDocSection: {
    gap: 4,
    paddingBottom: 6,
  },
  legalDocTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#111827',
  },
  legalDocBody: {
    fontSize: 12.5,
    lineHeight: 19,
    color: '#4B5563',
  },
});
