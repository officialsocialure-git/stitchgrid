import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Dimensions,
  Image,
  Linking,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as SecureStore from 'expo-secure-store';
import { useFocusEffect, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DetailSkeleton } from '@/components/Skeleton';
import { AppBottomNav } from '@/components/navigation/AppBottomNav';
import { getSupplierProfileCompletion } from '@/features/supplier/profile/utils/supplierProfileCompletion';
import { useRealtimeRefresh } from '@/hooks/useRealtimeRefresh';
import { apiGet, API_BASE_URL } from '@/services/api';
import { clearSession } from '@/services/auth/sessionService';
import { ui } from '@/theme/ui';

const PURPLE = ui.accent;
const LIGHT_PURPLE = '#F4EFFC';

type SupplierProfile = {
  id: string;
  name: string;
  legalName?: string | null;
  businessType?: string | null;
  taxId?: string | null;
  city?: string | null;
  country?: string | null;
  address?: string | null;
  website?: string | null;
  verificationStatus?: string;
  supplierProfile?: {
    description?: string | null;
    yearsInBusiness?: number | null;
    productionCapacity?: number | null;
    minimumOrderQuantity?: number | null;
    fabricMinimumOrderQuantity?: number | null;
    sampleDevelopment?: boolean;
    workforceResources?: {
      id: string;
      resource: string;
      availability: 'IN_HOUSE' | 'OUTSOURCED' | 'NOT_AVAILABLE';
      headcount?: number | null;
    }[];
    capabilities?: { id: string; capabilityGroup: string; value: string }[];
    businessCategories?: { id: string; category: string }[];
    categories?: { id: string; category: string; imageUrl?: string | null }[];
    catalogItems?: CatalogItem[];
    certifications?: Certificate[];
  } | null;
  businessMedia?: { id: string; mediaType: string; url: string; sortOrder: number }[];
  publicRating?: { average: number | null; count: number; breakdown?: { rating: number; count: number }[] };
  publicReviews?: { id: string; rating: number; comment?: string | null; createdAt: string; reviewerName: string }[];
  supplierTestimonials?: { id: string; customerName: string; rating: number; comment: string; createdAt: string }[];
};

type CatalogItem = {
  id: string;
  name: string;
  itemType: string;
  imageUrl?: string | null;
  images?: { id: string; imageUrl: string; sortOrder: number }[];
  moderationStatus?: string;
};

type Certificate = {
  id: string;
  name: string;
  issuer?: string | null;
  category?: string | null;
  documentUrl?: string | null;
  status: string;
};

type SupplierOrderSummary = {
  id: string;
  supplierOrgId: string;
  status: string;
};

type SupplierPaymentOrderSummary = {
  id: string;
  supplierOrgId: string;
  paymentTransactions?: {
    id: string;
    refunds?: { id: string; status: string }[];
  }[];
};

type NotificationRow = {
  id: string;
  title?: string;
  body?: string;
  type?: string;
  category?: string;
  readAt?: string | null;
};

type PreviewTab = 'Overview' | 'Products' | 'Capabilities' | 'Factory' | 'Reviews';
type InfoModalType = 'help' | 'terms' | 'privacy' | null;

const PREVIEW_TABS: PreviewTab[] = ['Overview', 'Products', 'Capabilities', 'Factory', 'Reviews'];

const TERMS_SECTIONS = [
  {
    title: '1. Supplier Marketplace Scope',
    body: 'STITCHGRID enables garment manufacturers, fabric mills, sampling studios, and trim suppliers to showcase verified factory profiles, respond to buyer RFQs, submit quotations, manage production milestones, and fulfill purchase orders.',
  },
  {
    title: '2. Quotations, Sampling & Purchase Orders',
    body: 'Submitted quotations represent commercial offers on unit pricing, MOQ, and lead time. Once accepted by a buyer and converted into a Purchase Order, both parties follow the agreed sample approval, QC inspection, and dispatch schedule.',
  },
  {
    title: '3. Milestone Payments & Payouts',
    body: 'Production and final settlement milestones are processed through supported payment partners. Suppliers must submit accurate bank/payout details under Payments & Accounts and upload authentic completion proof where requested.',
  },
  {
    title: '4. Authentic Profile, Media & Compliance',
    body: 'Suppliers must provide accurate legal entity details, tax/GST registration, certifications, and genuine factory/product media. Misleading or unverified records may result in moderation or account suspension.',
  },
];

const PRIVACY_SECTIONS = [
  {
    title: '1. Business & Account Information',
    body: 'We store organization profile details, legal/tax identifiers, factory gallery photos, certifications, product catalogs, Reels, Trendy Collections, RFQs, quotations, purchase orders, and support messages.',
  },
  {
    title: '2. How Your Data Is Used',
    body: 'Public business profile data, approved products, capabilities, and verified reviews are displayed to sourcing buyers. Private contact details, bank setup information, and session credentials remain protected.',
  },
  {
    title: '3. Third-Party Infrastructure',
    body: 'Essential infrastructure partners including Razorpay (payments/settlements), Cloudinary (media storage), and Google Sign-In are used strictly to operate STITCHGRID services.',
  },
  {
    title: '4. Privacy Support',
    body: 'Contact officialsocialure@gmail.com to request account updates, verification assistance, or data privacy support.',
  },
];

function absoluteMediaUrl(url?: string | null) {
  if (!url) return '';
  if (/^https?:\/\//i.test(url) || url.startsWith('data:')) return url;
  const base = API_BASE_URL.replace(/\/api\/?$/, '');
  return `${base}${url.startsWith('/') ? '' : '/'}${url}`;
}

type WorkspaceShortcut = {
  key: string;
  label: string;
  section: string;
  iconType:
    | 'requests'
    | 'offers'
    | 'payments'
    | 'samples'
    | 'chats'
    | 'settings'
    | 'photos'
    | 'reels'
    | 'certification'
    | 'trendy'
    | 'viral';
};

const WORKSPACE_SHORTCUTS: WorkspaceShortcut[] = [
  { key: 'requests', label: 'Buyer\nRequests', section: 'requests', iconType: 'requests' },
  { key: 'offers', label: 'My Offers', section: 'offers', iconType: 'offers' },
  { key: 'payments', label: 'Payments &\nAccounts', section: 'payments', iconType: 'payments' },
  { key: 'samples', label: 'Samples', section: 'samples', iconType: 'samples' },
  { key: 'chats', label: 'Chats', section: 'chat', iconType: 'chats' },
  { key: 'settings', label: 'Factory\nSettings', section: 'organization-settings', iconType: 'settings' },
  { key: 'photos', label: 'Photos', section: 'business-gallery', iconType: 'photos' },
  { key: 'reels', label: 'Reels', section: 'supplier-reels', iconType: 'reels' },
  { key: 'certification', label: 'Certification', section: 'business-certifications', iconType: 'certification' },
  { key: 'trendy', label: 'Trendy\nCollection', section: 'trendy-collection', iconType: 'trendy' },
  { key: 'viral', label: 'Viral Trends', section: 'viral-trends', iconType: 'viral' },
];

function WorkspaceIcon({ type }: { type: WorkspaceShortcut['iconType'] }) {
  switch (type) {
    case 'requests':
      return (
        <View style={s.wsIconBox}>
          <MaterialCommunityIcons name="clipboard-text-outline" size={30} color={PURPLE} />
        </View>
      );
    case 'offers':
      return (
        <View style={s.wsIconBox}>
          <MaterialCommunityIcons name="brightness-percent" size={30} color={PURPLE} />
        </View>
      );
    case 'payments':
      return (
        <View style={s.wsIconBox}>
          <MaterialCommunityIcons name="wallet" size={30} color={PURPLE} />
        </View>
      );
    case 'samples':
      return (
        <View style={s.wsIconBox}>
          <MaterialCommunityIcons name="hanger" size={31} color="#7C3AED" />
          <MaterialCommunityIcons
            name="star"
            size={11}
            color="#F59E0B"
            style={{ position: 'absolute', bottom: 8 }}
          />
        </View>
      );
    case 'chats':
      return (
        <View style={s.wsIconBox}>
          <MaterialCommunityIcons name="forum" size={30} color={PURPLE} />
        </View>
      );
    case 'settings':
      return (
        <View style={s.wsIconBox}>
          <MaterialCommunityIcons name="cog" size={31} color={PURPLE} />
        </View>
      );
    case 'photos':
      return (
        <View style={s.wsIconBox}>
          <MaterialCommunityIcons name="image-multiple" size={29} color={PURPLE} />
        </View>
      );
    case 'reels':
      return (
        <View style={s.wsIconBox}>
          <MaterialCommunityIcons name="cellphone-play" size={30} color={PURPLE} />
          <MaterialCommunityIcons
            name="star-four-points"
            size={12}
            color="#F59E0B"
            style={{ position: 'absolute', top: 3, right: 3 }}
          />
        </View>
      );
    case 'certification':
      return (
        <View style={s.wsIconBox}>
          <MaterialCommunityIcons name="certificate-outline" size={31} color={PURPLE} />
          <MaterialCommunityIcons
            name="check-decagram"
            size={12}
            color="#F59E0B"
            style={{ position: 'absolute', bottom: 3, right: 4 }}
          />
        </View>
      );
    case 'trendy':
      return (
        <View style={s.wsIconBox}>
          <MaterialCommunityIcons name="crown" size={32} color="#F59E0B" />
        </View>
      );
    case 'viral':
      return (
        <View style={s.wsIconBox}>
          <MaterialCommunityIcons name="trending-up" size={31} color={PURPLE} />
          <MaterialCommunityIcons
            name="fire"
            size={15}
            color="#F59E0B"
            style={{ position: 'absolute', bottom: 3, left: 8 }}
          />
        </View>
      );
  }
}

export default function SupplierBusinessProfileScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [profile, setProfile] = useState<SupplierProfile | null>(null);
  const [fallbackOrgName, setFallbackOrgName] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [orders, setOrders] = useState<SupplierOrderSummary[]>([]);
  const [paymentOrders, setPaymentOrders] = useState<SupplierPaymentOrderSummary[]>([]);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [notificationRows, setNotificationRows] = useState<NotificationRow[]>([]);
  const [seenBadgeItems, setSeenBadgeItems] = useState<Record<string, string[]>>({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewTab, setPreviewTab] = useState<PreviewTab>('Overview');
  const [selectedProductImages, setSelectedProductImages] = useState<string[]>([]);
  const [infoModal, setInfoModal] = useState<InfoModalType>(null);
  const previewContentRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const hasLoadedRef = useRef(false);

  const selectPreviewTab = (tab: PreviewTab) => {
    setPreviewTab(tab);
    requestAnimationFrame(() => previewContentRef.current?.scrollTo({ y: 0, animated: false }));
  };

  const load = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    setError('');
    try {
      const raw = await SecureStore.getItemAsync('sg_membership');
      if (!raw) throw new Error('Your supplier session was not found. Please sign in again.');
      const membership = JSON.parse(raw);
      const id = String(membership?.organizationId || membership?.organization?.id || '');
      if (!id) throw new Error('Your supplier organization could not be identified.');
      if (membership?.role !== 'SUPPLIER') {
        throw new Error('This profile is available to supplier accounts only.');
      }
      setFallbackOrgName(String(membership?.organization?.name || ''));
      const seenRaw = await SecureStore.getItemAsync(`sg_supplier_badges_seen_${id}`);
      const parsedSeen = seenRaw ? JSON.parse(seenRaw) : {};
      setSeenBadgeItems(parsedSeen && typeof parsedSeen === 'object' ? parsedSeen : {});

      const [org, items, ordersData, paymentData, notificationsData] = await Promise.all([
        apiGet<SupplierProfile>(`/organization-profile?organizationId=${encodeURIComponent(id)}`),
        apiGet<CatalogItem[]>(`/catalog-items?organizationId=${encodeURIComponent(id)}`).catch(() => []),
        apiGet<SupplierOrderSummary[]>('/purchase-orders').catch(() => []),
        apiGet<{ orders?: SupplierPaymentOrderSummary[] }>('/payments/dashboard').catch(() => ({ orders: [] })),
        apiGet<NotificationRow[]>('/notifications').catch(() => []),
      ]);

      setProfile(org);
      hasLoadedRef.current = true;
      const logo = (org?.businessMedia || []).find(m => m.mediaType === 'COMPANY_LOGO');
      setLogoUrl(logo?.url ? absoluteMediaUrl(logo.url) : '');
      setCatalog(Array.isArray(items) ? items : []);
      setOrders(
        (Array.isArray(ordersData) ? ordersData : []).filter(o => o.supplierOrgId === id),
      );
      setPaymentOrders(
        (Array.isArray(paymentData?.orders) ? paymentData.orders : []).filter(
          o => o.supplierOrgId === id,
        ),
      );
      const notificationList = Array.isArray(notificationsData) ? notificationsData : [];
      setNotificationRows(notificationList);
      setUnreadNotifications(notificationList.filter(n => !n.readAt).length);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load your business profile.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load(hasLoadedRef.current);
    }, [load]),
  );

  useRealtimeRefresh(() => load(true), [
    'order:created',
    'order:updated',
    'payment:updated',
    'notification:new',
    'catalog:updated',
    'catalog-item:created',
    'catalog-item:updated',
    'catalog-item:deleted',
  ]);

  const completion = useMemo(
    () => getSupplierProfileCompletion(profile, catalog.length),
    [profile, catalog.length],
  );

  const orderCounts = useMemo(() => {
    const newOrders = orders.filter(o =>
      ['PO_CREATED', 'PENDING_ACCEPTANCE'].includes(o.status) && !(seenBadgeItems.new || []).includes(o.id),
    ).length;
    const inProduction = orders.filter(o =>
      [
        'ACCEPTED',
        'SAMPLE_PENDING',
        'SAMPLE_APPROVED',
        'PRODUCTION_STARTED',
        'IN_PRODUCTION',
        'QC_PENDING',
        'QC',
      ].includes(o.status) && !(seenBadgeItems['in-production'] || []).includes(o.id),
    ).length;
    const toShip = orders.filter(o => o.status === 'READY_TO_DISPATCH' && !(seenBadgeItems['to-ship'] || []).includes(o.id)).length;
    const shipped = orders.filter(o =>
      ['DISPATCHED', 'DELIVERED', 'COMPLETED'].includes(o.status) && !(seenBadgeItems.shipped || []).includes(o.id),
    ).length;

    const refundOrderIds = new Set(
      paymentOrders
        .filter(o => (o.paymentTransactions || []).some(tx => (tx.refunds || []).length > 0))
        .map(o => o.id),
    );
    orders.forEach(o => {
      if (o.status === 'CANCELLED') refundOrderIds.add(o.id);
    });

    return {
      newOrders,
      inProduction,
      toShip,
      shipped,
      returns: refundOrderIds.size,
    };
  }, [orders, paymentOrders, seenBadgeItems]);

  const workspaceNotificationCounts = useMemo(() => {
    const counts: Record<string, number> = {
      requests: 0, offers: 0, payments: 0, samples: 0, chats: 0,
      settings: 0, photos: 0, reels: 0, certification: 0, trendy: 0, viral: 0,
    };
    const seen = (key: string, id: string) => (seenBadgeItems[key] || []).includes(id);
    notificationRows.filter(item => !item.readAt).forEach(item => {
      const text = `${item.type || ''} ${item.category || ''} ${item.title || ''} ${item.body || ''}`.toLowerCase();
      if (/rfq|buyer request|request/.test(text) && !seen('requests', item.id)) counts.requests += 1;
      else if (/quotation|quote|offer/.test(text) && !seen('offers', item.id)) counts.offers += 1;
      else if (/payment|milestone|payout|refund|transaction/.test(text) && !seen('payments', item.id)) counts.payments += 1;
      else if (/sample/.test(text) && !seen('samples', item.id)) counts.samples += 1;
      else if (/chat|message/.test(text) && !seen('chats', item.id)) counts.chats += 1;
      else if (/factory|organization settings|business settings|verification/.test(text) && !seen('settings', item.id)) counts.settings += 1;
      else if (/photo|gallery|media|image/.test(text) && !seen('photos', item.id)) counts.photos += 1;
      else if (/reel|video/.test(text) && !seen('reels', item.id)) counts.reels += 1;
      else if (/certification|certificate/.test(text) && !seen('certification', item.id)) counts.certification += 1;
      else if (/trendy collection|featured collection/.test(text) && !seen('trendy', item.id)) counts.trendy += 1;
      else if (/viral trend|trend/.test(text) && !seen('viral', item.id)) counts.viral += 1;
    });
    return counts;
  }, [notificationRows, seenBadgeItems]);

  const markBadgeItemsSeen = async (key: string, ids: string[]) => {
    if (!ids.length) return;
    try {
      const raw = await SecureStore.getItemAsync('sg_membership');
      const membership = raw ? JSON.parse(raw) : null;
      const orgId = String(membership?.organizationId || membership?.organization?.id || '');
      if (!orgId) return;
      const storageKey = `sg_supplier_badges_seen_${orgId}`;
      const stored = await SecureStore.getItemAsync(storageKey);
      const current = stored ? JSON.parse(stored) : {};
      const next = { ...(current && typeof current === 'object' ? current : {}), [key]: Array.from(new Set([...(current?.[key] || []), ...ids])) };
      await SecureStore.setItemAsync(storageKey, JSON.stringify(next));
      setSeenBadgeItems(next);
    } catch {
      // Badge dismissal is best-effort; underlying records remain untouched.
    }
  };

  const navigate = (section: string, extraParams?: Record<string, string>) => {
    if (section === 'business-profile') return;
    if (section === 'home') {
      router.replace('/workspace?role=SUPPLIER' as any);
      return;
    }
    router.push({
      pathname: '/supplier/[section]',
      params: { section, ...(extraParams || {}) },
    } as any);
  };

  const executeLogout = async () => {
    try {
      await clearSession();
      router.replace('/' as any);
    } catch {
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        window.alert('Logout failed. Please try again.');
      } else {
        Alert.alert('Logout failed', 'Please try again.');
      }
    }
  };

  const confirmLogout = () => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      if (window.confirm('Are you sure you want to log out from STITCHGRID?')) {
        void executeLogout();
      }
      return;
    }
    Alert.alert('Log out', 'Are you sure you want to log out from STITCHGRID?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Log out',
        style: 'destructive',
        onPress: () => void executeLogout(),
      },
    ]);
  };

  const status = String(profile?.verificationStatus || 'PENDING').toUpperCase();
  const statusBadge =
    status === 'APPROVED'
      ? { bg: '#DCFCE7', fg: '#15803D', label: 'Verified' }
      : status === 'REJECTED'
        ? { bg: '#FEE2E2', fg: '#B91C1C', label: 'Action Required' }
        : { bg: '#FEF3C7', fg: '#92400E', label: 'Under Review' };

  const categorySummary =
    profile?.supplierProfile?.businessCategories?.map(item => item.category).join(', ') ||
    profile?.businessType ||
    'Supplier';
  const locationSummary = [profile?.city, profile?.country].filter(Boolean).join(', ');
  const companyMetaLine = locationSummary
    ? `${categorySummary} · ${locationSummary}`
    : categorySummary;

  const approvedProducts = catalog.length
    ? catalog
    : profile?.supplierProfile?.catalogItems || [];

  const orderShortcutItems: {
    key: string;
    label: string;
    icon: React.ComponentProps<typeof MaterialCommunityIcons>['name'];
    route: string;
    count: number;
  }[] = [
    { key: 'new', label: 'New', icon: 'tray-arrow-down', route: '/supplier/new-orders', count: orderCounts.newOrders },
    {
      key: 'in-production',
      label: 'In\nProduction',
      icon: 'factory',
      route: '/supplier/in-production',
      count: orderCounts.inProduction,
    },
    { key: 'to-ship', label: 'To Ship', icon: 'cube-outline', route: '/supplier/to-ship', count: orderCounts.toShip },
    { key: 'shipped', label: 'Shipped', icon: 'truck-outline', route: '/supplier/shipped', count: orderCounts.shipped },
    { key: 'returns', label: 'Returns', icon: 'cached', route: '/supplier/returns', count: orderCounts.returns },
  ];

  return (
    <View style={s.screen}>
      {/* Custom Top Header matching reference screenshot */}
      <View
        style={[
          s.headerBar,
          {
            paddingTop: Math.max(insets.top, 8) + 6,
            minHeight: Math.max(insets.top, 8) + 54,
          },
        ]}
      >
        <View style={s.headerInner}>
          <Text style={s.brandText} accessibilityRole="header">
            <Text style={s.brandDark}>STITCH</Text>
            <Text style={s.brandPurple}>GRID</Text>
          </Text>

          <Pressable
            onPress={() => navigate('notifications')}
            hitSlop={10}
            style={({ pressed }) => [s.bellButton, pressed && s.pressed]}
            accessibilityRole="button"
            accessibilityLabel={
              unreadNotifications > 0
                ? `Notifications, ${unreadNotifications} unread`
                : 'Notifications'
            }
          >
            <MaterialCommunityIcons name="bell-outline" size={25} color={PURPLE} />
            {unreadNotifications > 0 ? (
              <View style={s.bellBadge}>
                <Text style={s.bellBadgeText}>
                  {unreadNotifications > 99 ? '99+' : unreadNotifications}
                </Text>
              </View>
            ) : null}
          </Pressable>
        </View>
      </View>

      {loading && !profile ? (
        <ScrollView contentContainerStyle={s.content}>
          <DetailSkeleton />
        </ScrollView>
      ) : error && !profile ? (
        <View style={s.state}>
          <MaterialCommunityIcons name="cloud-alert-outline" size={38} color="#98A2B3" />
          <Text style={s.stateTitle}>Couldn&apos;t load your profile</Text>
          <Text style={s.muted}>{error}</Text>
          <Pressable style={s.retry} onPress={() => void load(false)}>
            <Text style={s.retryText}>Try again</Text>
          </Pressable>
          <Pressable onPress={confirmLogout} style={s.logoutRow}>
            <MaterialCommunityIcons name="logout" size={18} color="#DC2626" />
            <Text style={s.logoutText}>Log out</Text>
          </Pressable>
        </View>
      ) : (
        <ScrollView
          style={s.scroll}
          contentContainerStyle={s.content}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                void load(true);
              }}
              tintColor={PURPLE}
              colors={[PURPLE]}
            />
          }
        >
          {error ? (
            <View style={s.inlineError}>
              <Text style={s.inlineErrorText} numberOfLines={1}>
                {error}
              </Text>
              <Pressable onPress={() => void load(false)} hitSlop={8}>
                <Text style={s.inlineRetryText}>Retry</Text>
              </Pressable>
            </View>
          ) : null}

          <Text style={s.pageHeading}>My Business Profile</Text>

          {/* Company Identity Card */}
          <View style={s.companyCard}>
            <Pressable
              onPress={() => {
                setPreviewTab('Overview');
                setPreviewOpen(true);
                void load(true);
              }}
              style={({ pressed }) => [s.companyIdentityPress, pressed && s.pressedCard]}
              accessibilityRole="button"
              accessibilityLabel="Preview public supplier profile"
            >
              <View style={s.logoCircle}>
                {logoUrl ? (
                  <Image
                    source={{ uri: logoUrl }}
                    style={s.logoImg}
                    resizeMode="contain"
                    onError={() => setLogoUrl('')}
                  />
                ) : (
                  <MaterialCommunityIcons name="factory" size={28} color={PURPLE} />
                )}
              </View>

              <View style={s.companyTextCol}>
                <Text numberOfLines={1} style={s.companyName}>
                  {profile?.name || fallbackOrgName || 'Your Company'}
                </Text>
                <Text numberOfLines={2} style={s.companyMeta}>
                  {companyMetaLine}
                </Text>
                <View style={[s.statusPill, { backgroundColor: statusBadge.bg }]}>
                  <Text style={[s.statusText, { color: statusBadge.fg }]}>
                    {statusBadge.label}
                  </Text>
                </View>
              </View>
            </Pressable>

            <Pressable
              onPress={() => navigate('company-information')}
              hitSlop={10}
              style={({ pressed }) => [s.editBtn, pressed && s.pressed]}
              accessibilityRole="button"
              accessibilityLabel="Edit company information"
            >
              <MaterialCommunityIcons name="pencil-outline" size={20} color={PURPLE} />
            </Pressable>
          </View>

          {/* Profile Completion Card */}
          <View style={s.card}>
            <View style={s.completionTop}>
              <Text style={s.completionTitle}>Profile completion</Text>
              <Text style={s.completionPct}>{completion}%</Text>
            </View>
            <View style={s.progressTrack}>
              <View style={[s.progressFill, { width: `${completion}%` }]} />
            </View>
            <Text style={s.completionHint}>
              {completion === 100
                ? 'Your business profile is complete.'
                : 'Complete the sections below to build buyer confidence.'}
            </Text>
          </View>

          {/* My Orders Card */}
          <View style={s.card}>
            <View style={s.ordersHeaderRow}>
              <Text style={s.cardHeading}>My Orders</Text>
              <Pressable
                onPress={() => navigate('orders')}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="View all orders"
              >
                <Text style={s.viewAllText}>View all</Text>
              </Pressable>
            </View>

            <View style={s.ordersRow}>
              {orderShortcutItems.map(item => (
                <Pressable
                  key={item.key}
                  onPress={() => { void markBadgeItemsSeen(item.key, orders.filter(order => item.key === 'new' ? ['PO_CREATED', 'PENDING_ACCEPTANCE'].includes(order.status) : item.key === 'in-production' ? ['ACCEPTED', 'SAMPLE_PENDING', 'SAMPLE_APPROVED', 'PRODUCTION_STARTED', 'IN_PRODUCTION', 'QC_PENDING', 'QC'].includes(order.status) : item.key === 'to-ship' ? order.status === 'READY_TO_DISPATCH' : item.key === 'shipped' ? ['DISPATCHED', 'DELIVERED', 'COMPLETED'].includes(order.status) : item.key === 'returns' ? order.status === 'CANCELLED' : false).map(order => order.id)); router.push(item.route as any); }}
                  style={({ pressed }) => [s.orderActionCol, pressed && s.pressedCard]}
                  accessibilityRole="button"
                  accessibilityLabel={item.label.replace('\n', ' ')}
                >
                  <View style={s.orderIconWrap}>
                    <MaterialCommunityIcons name={item.icon} size={23} color={PURPLE} />
                    {item.count > 0 ? (
                      <View style={s.orderBadge}>
                        <Text style={s.orderBadgeText}>
                          {item.count > 99 ? '99+' : item.count}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                  <Text style={s.orderActionLabel}>{item.label}</Text>
                </Pressable>
              ))}
            </View>
          </View>

          {/* Workspace Section */}
          <Text style={s.sectionHeaderTitle}>Workspace</Text>
          <View style={s.workspaceCard}>
            <View style={s.workspaceGrid}>
              {WORKSPACE_SHORTCUTS.map(item => (
                <Pressable
                  key={item.key}
                  onPress={() => { void markBadgeItemsSeen(item.key, notificationRows.filter(row => { const value = `${row.type || ''} ${row.category || ''} ${row.title || ''} ${row.body || ''}`.toLowerCase(); return item.key === 'requests' ? /rfq|buyer request|request/.test(value) : item.key === 'offers' ? /quotation|quote|offer/.test(value) : item.key === 'payments' ? /payment|milestone|payout|refund|transaction/.test(value) : item.key === 'samples' ? /sample/.test(value) : item.key === 'chats' ? /chat|message/.test(value) : item.key === 'settings' ? /factory|organization settings|business settings|verification/.test(value) : item.key === 'photos' ? /photo|gallery|media|image/.test(value) : item.key === 'reels' ? /reel|video/.test(value) : item.key === 'certification' ? /certification|certificate/.test(value) : item.key === 'trendy' ? /trendy collection|featured collection/.test(value) : item.key === 'viral' ? /viral trend|trend/.test(value) : false; }).map(row => row.id)); navigate(item.section); }}
                  style={({ pressed }) => [s.workspaceTile, pressed && s.pressedCard]}
                  accessibilityRole="button"
                  accessibilityLabel={item.label.replace('\n', ' ')}
                >
                  <View style={s.workspaceIconWrap}>
                    <WorkspaceIcon type={item.iconType} />
                    {(workspaceNotificationCounts[item.key] || 0) > 0 ? (
                      <View style={s.workspaceBadge}>
                        <Text style={s.workspaceBadgeText}>
                          {workspaceNotificationCounts[item.key] > 99 ? '99+' : workspaceNotificationCounts[item.key]}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                  <Text style={s.workspaceLabel}>{item.label}</Text>
                </Pressable>
              ))}
            </View>
          </View>

          {/* Business Setup Section */}
          <Text style={s.sectionHeaderTitle}>Business setup</Text>

          <Pressable
            onPress={() => navigate('business-categories')}
            style={({ pressed }) => [s.setupCard, pressed && s.pressedCard]}
            accessibilityRole="button"
            accessibilityLabel="Business Categories"
          >
            <View style={s.setupIconBox}>
              <MaterialCommunityIcons name="layers" size={28} color={PURPLE} />
            </View>
            <View style={s.setupCopy}>
              <Text style={s.setupTitle}>Business Categories</Text>
              <Text style={s.setupSubtitle}>
                Select your business types and add details
              </Text>
            </View>
            <MaterialCommunityIcons name="chevron-right" size={22} color="#6B7280" />
          </Pressable>

          <Pressable
            onPress={() => navigate('supplier-reviews')}
            style={({ pressed }) => [s.setupCard, pressed && s.pressedCard]}
            accessibilityRole="button"
            accessibilityLabel="Reviews and Ratings"
          >
            <View style={s.setupIconBox}>
              <MaterialCommunityIcons name="message-star-outline" size={28} color={PURPLE} />
            </View>
            <View style={s.setupCopy}>
              <Text style={s.setupTitle}>Reviews &amp; Ratings</Text>
              <Text style={s.setupSubtitle}>View buyer reviews and ratings</Text>
            </View>
            <MaterialCommunityIcons name="chevron-right" size={22} color="#6B7280" />
          </Pressable>

          {/* Support & Legal Card */}
          <View style={s.legalCard}>
            <Pressable
              onPress={() => setInfoModal('help')}
              style={({ pressed }) => [s.legalRow, pressed && s.pressedRow]}
              accessibilityRole="button"
              accessibilityLabel="Help Center"
            >
              <MaterialCommunityIcons name="headphones" size={21} color={PURPLE} />
              <Text style={s.legalLabel}>Help Center</Text>
              <MaterialCommunityIcons name="chevron-right" size={20} color="#6B7280" />
            </Pressable>

            <View style={s.legalDivider} />

            <Pressable
              onPress={() => setInfoModal('terms')}
              style={({ pressed }) => [s.legalRow, pressed && s.pressedRow]}
              accessibilityRole="button"
              accessibilityLabel="Terms and Conditions"
            >
              <MaterialCommunityIcons name="file-document-outline" size={21} color={PURPLE} />
              <Text style={s.legalLabel}>Terms &amp; Conditions</Text>
              <MaterialCommunityIcons name="chevron-right" size={20} color="#6B7280" />
            </Pressable>

            <View style={s.legalDivider} />

            <Pressable
              onPress={() => setInfoModal('privacy')}
              style={({ pressed }) => [s.legalRow, pressed && s.pressedRow]}
              accessibilityRole="button"
              accessibilityLabel="Privacy Policy"
            >
              <MaterialCommunityIcons name="lock-outline" size={21} color={PURPLE} />
              <Text style={s.legalLabel}>Privacy Policy</Text>
              <MaterialCommunityIcons name="chevron-right" size={20} color="#6B7280" />
            </Pressable>
          </View>

          {/* Log out */}
          <Pressable
            onPress={confirmLogout}
            style={({ pressed }) => [s.logoutRow, pressed && s.pressedCard]}
            accessibilityRole="button"
            accessibilityLabel="Log out"
          >
            <MaterialCommunityIcons name="logout" size={20} color="#DC2626" />
            <Text style={s.logoutText}>Log out</Text>
          </Pressable>
        </ScrollView>
      )}

      <AppBottomNav role="SUPPLIER" activeSection="business-profile" onNavigate={navigate} />

      {/* Support & Legal Reader Modal */}
      <Modal
        visible={infoModal !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setInfoModal(null)}
      >
        <View style={s.modalBackdrop}>
          <View style={[s.modalSheet, { paddingBottom: Math.max(insets.bottom, 16) }]}>
            <View style={s.modalHandle} />
            <View style={s.modalHeader}>
              <Text style={s.modalTitle}>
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
              style={s.modalBody}
              contentContainerStyle={{ gap: 12, paddingBottom: 14 }}
              showsVerticalScrollIndicator={false}
            >
              {infoModal === 'help' ? (
                <>
                  <View style={s.helpGuideCard}>
                    <Text style={s.helpGuideTitle}>Supplier Partner Support</Text>
                    <Text style={s.helpGuideDesc}>
                      Need help managing RFQs, quotations, production milestones, payments, or profile verification? Access quick actions or email our team directly:
                    </Text>
                  </View>

                  <Pressable
                    onPress={() => {
                      setInfoModal(null);
                      setPreviewTab('Overview');
                      setPreviewOpen(true);
                    }}
                    style={s.helpActionTile}
                  >
                    <MaterialCommunityIcons name="eye-outline" size={20} color={PURPLE} />
                    <View style={{ flex: 1 }}>
                      <Text style={s.helpActionTitle}>Preview Public Supplier Profile</Text>
                      <Text style={s.helpActionSub}>See exactly how buyers view your factory and catalog</Text>
                    </View>
                    <MaterialCommunityIcons name="chevron-right" size={18} color="#6B7280" />
                  </Pressable>

                  <Pressable
                    onPress={() => {
                      setInfoModal(null);
                      navigate('chat');
                    }}
                    style={s.helpActionTile}
                  >
                    <MaterialCommunityIcons name="message-text-outline" size={20} color={PURPLE} />
                    <View style={{ flex: 1 }}>
                      <Text style={s.helpActionTitle}>Buyer Chats</Text>
                      <Text style={s.helpActionSub}>Message buyers on active RFQs and purchase orders</Text>
                    </View>
                    <MaterialCommunityIcons name="chevron-right" size={18} color="#6B7280" />
                  </Pressable>

                  <Pressable
                    onPress={() => {
                      setInfoModal(null);
                      navigate('account-settings');
                    }}
                    style={s.helpActionTile}
                  >
                    <MaterialCommunityIcons name="account-cog-outline" size={20} color={PURPLE} />
                    <View style={{ flex: 1 }}>
                      <Text style={s.helpActionTitle}>Account &amp; Contact Settings</Text>
                      <Text style={s.helpActionSub}>Update your account holder name and contact phone</Text>
                    </View>
                    <MaterialCommunityIcons name="chevron-right" size={18} color="#6B7280" />
                  </Pressable>

                  <Pressable
                    onPress={() =>
                      void Linking.openURL(
                        'mailto:officialsocialure@gmail.com?subject=STITCHGRID%20Supplier%20Support',
                      )
                    }
                    style={s.helpEmailBtn}
                  >
                    <MaterialCommunityIcons name="email-outline" size={18} color="#FFFFFF" />
                    <Text style={s.helpEmailBtnText}>
                      Email Support (officialsocialure@gmail.com)
                    </Text>
                  </Pressable>
                </>
              ) : (
                (infoModal === 'terms' ? TERMS_SECTIONS : PRIVACY_SECTIONS).map(sec => (
                  <View key={sec.title} style={s.legalDocSection}>
                    <Text style={s.legalDocTitle}>{sec.title}</Text>
                    <Text style={s.legalDocBody}>{sec.body}</Text>
                  </View>
                ))
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Public Profile Preview Modal */}
      <Modal
        visible={previewOpen}
        animationType="slide"
        presentationStyle="fullScreen"
        onRequestClose={() => setPreviewOpen(false)}
      >
        <View style={s.publicScreen}>
          <View style={[s.publicTop, { paddingTop: Math.max(insets.top, 0), height: 48 + Math.max(insets.top, 0) }]}>
            <Pressable onPress={() => setPreviewOpen(false)} hitSlop={10}>
              <MaterialCommunityIcons name="chevron-left" size={27} color="#1D2433" />
            </Pressable>
            <Text style={s.publicTopTitle}>Public Profile Preview</Text>
            <View style={{ width: 27 }} />
          </View>
          <ScrollView
            ref={previewContentRef}
            style={s.publicBody}
            contentContainerStyle={s.publicContent}
            showsVerticalScrollIndicator={false}
          >
            <View style={s.publicHero}>
              {(() => {
                const cover =
                  profile?.businessMedia?.find(m => m.mediaType === 'COVER_PHOTO') ||
                  profile?.businessMedia?.find(m => m.mediaType === 'COMPANY_PHOTO');
                return cover ? (
                  <Image source={{ uri: absoluteMediaUrl(cover.url) }} style={s.publicCover} />
                ) : (
                  <View style={s.publicCoverFallback}>
                    <MaterialCommunityIcons name="factory" size={42} color="#A99BCB" />
                  </View>
                );
              })()}
              <View style={s.publicIdentity}>
                {logoUrl ? (
                  <Image source={{ uri: logoUrl }} style={s.publicLogo} resizeMode="contain" />
                ) : (
                  <View style={s.publicLogoFallback}>
                    <MaterialCommunityIcons name="factory" size={25} color={PURPLE} />
                  </View>
                )}
                <View style={{ flex: 1 }}>
                  <Text style={s.publicName}>{profile?.name || 'Your Company'}</Text>
                  <Text style={s.publicType}>{categorySummary}</Text>
                  <View style={s.publicVerified}>
                    <MaterialCommunityIcons name="check-decagram" size={12} color="#16804A" />
                    <Text style={s.publicVerifiedText}>
                      {profile?.verificationStatus === 'APPROVED'
                        ? 'Verified Supplier'
                        : 'Verification pending'}
                    </Text>
                  </View>
                </View>
              </View>
              <Text style={s.publicLocation}>
                <MaterialCommunityIcons name="map-marker-outline" size={13} color="#7B8493" />{' '}
                {profile?.city || 'Location not added'}
                {profile?.country ? `, ${profile.country}` : ''}
              </Text>
              <View style={s.publicRatingLine}>
                <Text style={s.publicRatingValue}>
                  ★{' '}
                  {profile?.supplierTestimonials?.length
                    ? (
                        profile.supplierTestimonials.reduce((sum, item) => sum + item.rating, 0) /
                        profile.supplierTestimonials.length
                      ).toFixed(1)
                    : profile?.publicRating?.average != null
                      ? profile.publicRating.average.toFixed(1)
                      : '—'}
                  /5
                </Text>
                <Text style={s.publicRatingMeta}>
                  (
                  {profile?.supplierTestimonials?.length
                    ? `${profile.supplierTestimonials.length} testimonials`
                    : `${profile?.publicRating?.count || 0} verified reviews`}
                  )
                </Text>
              </View>
              <View style={s.publicActionRow}>
                <View style={s.publicActionDisabled}>
                  <Text style={s.publicActionText}>Send RFQ</Text>
                </View>
                <View style={s.publicActionOutline}>
                  <Text style={s.publicActionOutlineText}>Message Supplier</Text>
                </View>
              </View>
            </View>

            <ScrollView
              horizontal
              style={s.publicTabsScroll}
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={s.publicTabs}
            >
              {PREVIEW_TABS.map(tab => (
                <Pressable
                  key={tab}
                  onPress={() => selectPreviewTab(tab)}
                  style={[s.publicTab, previewTab === tab && s.publicTabActive]}
                >
                  <Text style={[s.publicTabText, previewTab === tab && s.publicTabTextActive]}>
                    {tab}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>

            {previewTab === 'Overview' && (
              <>
                <Text style={s.publicSectionTitle}>ABOUT THE COMPANY</Text>
                <Text style={s.publicDescription}>
                  {profile?.supplierProfile?.description ||
                    'Add a company description to introduce your business to buyers.'}
                </Text>
                <View style={s.publicMiniStats}>
                  <View style={s.publicMiniStat}>
                    <Text style={s.publicStatLabel}>Years in Business</Text>
                    <Text style={s.publicStatValue}>
                      {profile?.supplierProfile?.yearsInBusiness ?? '—'}
                    </Text>
                  </View>
                  <View style={s.publicMiniStat}>
                    <Text style={s.publicStatLabel}>Monthly Capacity</Text>
                    <Text style={s.publicStatValue}>
                      {profile?.supplierProfile?.productionCapacity
                        ? `${Number(profile.supplierProfile.productionCapacity).toLocaleString('en-IN')} pcs`
                        : '—'}
                    </Text>
                  </View>
                </View>
                <Pressable onPress={() => selectPreviewTab('Products')} style={s.publicSectionLink}>
                  <Text style={s.publicSectionTitle}>PRODUCTS</Text>
                  <Text style={s.publicLinkText}>View all</Text>
                </Pressable>
                <View style={s.publicProductGrid}>
                  {approvedProducts.slice(0, 4).map(item => (
                    <View key={item.id} style={s.publicProductCard}>
                      {item.imageUrl ? (
                        <Pressable
                          onPress={() =>
                            setSelectedProductImages(
                              [item.imageUrl!, ...(item.images || []).map(img => img.imageUrl)]
                                .filter(Boolean)
                                .map(url => absoluteMediaUrl(url)),
                            )
                          }
                        >
                          <Image
                            source={{ uri: absoluteMediaUrl(item.imageUrl) }}
                            style={s.publicProductImage}
                            resizeMode="contain"
                          />
                        </Pressable>
                      ) : (
                        <View style={s.publicProductPlaceholder}>
                          <MaterialCommunityIcons
                            name="tshirt-crew-outline"
                            size={31}
                            color="#A9A2B6"
                          />
                        </View>
                      )}
                      <Text style={s.publicProductName} numberOfLines={1}>
                        {item.name}
                      </Text>
                      <Text style={s.publicProductType}>{item.itemType}</Text>
                    </View>
                  ))}
                </View>
                {!approvedProducts.length && (
                  <Text style={s.publicEmpty}>No products added yet.</Text>
                )}
              </>
            )}

            {previewTab === 'Products' && (
              <>
                <Text style={s.publicSectionTitle}>Products ({approvedProducts.length})</Text>
                <View style={s.publicProductGrid}>
                  {approvedProducts.map(item => (
                    <View key={item.id} style={s.publicProductCard}>
                      {item.imageUrl ? (
                        <Pressable
                          onPress={() =>
                            setSelectedProductImages(
                              [item.imageUrl!, ...(item.images || []).map(img => img.imageUrl)]
                                .filter(Boolean)
                                .map(url => absoluteMediaUrl(url)),
                            )
                          }
                        >
                          <Image
                            source={{ uri: absoluteMediaUrl(item.imageUrl) }}
                            style={s.publicProductImage}
                            resizeMode="contain"
                          />
                        </Pressable>
                      ) : (
                        <View style={s.publicProductPlaceholder}>
                          <MaterialCommunityIcons
                            name="tshirt-crew-outline"
                            size={31}
                            color="#A9A2B6"
                          />
                        </View>
                      )}
                      <Text style={s.publicProductName} numberOfLines={1}>
                        {item.name}
                      </Text>
                      <Text style={s.publicProductType}>{item.itemType}</Text>
                    </View>
                  ))}
                </View>
                {!approvedProducts.length && (
                  <Text style={s.publicEmpty}>No products added yet.</Text>
                )}
              </>
            )}

            {previewTab === 'Capabilities' && (
              <>
                <Text style={s.publicSectionTitle}>Manufacturing Capabilities</Text>
                <View style={s.capabilityGrid}>
                  {(profile?.supplierProfile?.categories || []).map(c => (
                    <View key={c.id} style={s.capabilityCard}>
                      {c.imageUrl ? (
                        <Image
                          source={{ uri: absoluteMediaUrl(c.imageUrl) }}
                          style={s.capabilityImage}
                          resizeMode="contain"
                        />
                      ) : (
                        <View style={s.capabilityImageFallback}>
                          <MaterialCommunityIcons name="image-outline" size={25} color={PURPLE} />
                        </View>
                      )}
                      <Text style={s.capabilityText}>{c.category}</Text>
                    </View>
                  ))}
                </View>
                <View style={s.publicInfoCard}>
                  <Text style={s.publicInfoTitle}>Production Capacity</Text>
                  <Text style={s.publicInfoValue}>
                    {profile?.supplierProfile?.productionCapacity
                      ? `${Number(profile.supplierProfile.productionCapacity).toLocaleString('en-IN')} pcs / month`
                      : 'Not provided'}
                  </Text>
                  <Text style={s.publicInfoTitle}>Minimum Order Quantity – Pieces (PCS)</Text>
                  <Text style={s.publicInfoValue}>
                    {profile?.supplierProfile?.minimumOrderQuantity
                      ? `${Number(profile.supplierProfile.minimumOrderQuantity).toLocaleString('en-IN')} pcs`
                      : 'Not provided'}
                  </Text>
                  <Text style={s.publicInfoTitle}>Minimum Order Quantity – Fabric (Meters)</Text>
                  <Text style={s.publicInfoValue}>
                    {profile?.supplierProfile?.fabricMinimumOrderQuantity
                      ? `${Number(profile.supplierProfile.fabricMinimumOrderQuantity).toLocaleString('en-IN')} meters`
                      : 'Not provided'}
                  </Text>
                  <Text style={s.publicInfoTitle}>Years in Business</Text>
                  <Text style={s.publicInfoValue}>
                    {profile?.supplierProfile?.yearsInBusiness ?? 'Not provided'} years
                  </Text>
                  <Text style={s.publicInfoTitle}>Sample Development</Text>
                  <Text style={s.publicInfoValue}>
                    {profile?.supplierProfile?.sampleDevelopment ? 'Available' : 'Not available'}
                  </Text>
                </View>
                <Text style={s.publicSectionTitle}>Fabric Expertise</Text>
                <View style={s.chips}>
                  {(profile?.supplierProfile?.capabilities || [])
                    .filter(item => item.capabilityGroup === 'FABRIC')
                    .map(item => (
                      <View key={item.id} style={s.chip}>
                        <Text style={s.chipText}>{item.value}</Text>
                      </View>
                    ))}
                </View>
                <Text style={s.publicSectionTitle}>Additional Capabilities</Text>
                <View style={s.chips}>
                  {(profile?.supplierProfile?.capabilities || [])
                    .filter(item => item.capabilityGroup === 'SERVICE')
                    .map(item => (
                      <View key={item.id} style={s.chip}>
                        <Text style={s.chipText}>{item.value}</Text>
                      </View>
                    ))}
                </View>
              </>
            )}

            {previewTab === 'Factory' && (
              <>
                <Text style={s.publicSectionTitle}>Factory &amp; Infrastructure</Text>
                <View style={s.factoryGrid}>
                  {(profile?.businessMedia || [])
                    .filter(m =>
                      ['FACTORY_PHOTO', 'WORK_PROCESS', 'COMPANY_PHOTO'].includes(m.mediaType),
                    )
                    .map(media => (
                      <Image
                        key={media.id}
                        source={{ uri: absoluteMediaUrl(media.url) }}
                        style={s.factoryImage}
                      />
                    ))}
                </View>
                {!(profile?.businessMedia || []).some(m =>
                  ['FACTORY_PHOTO', 'WORK_PROCESS', 'COMPANY_PHOTO'].includes(m.mediaType),
                ) && (
                  <Text style={s.publicEmpty}>
                    Factory and infrastructure photos will appear here after you add them to your gallery.
                  </Text>
                )}
                <Text style={s.publicSectionTitle}>Certifications</Text>
                <View style={s.certificateRow}>
                  {(profile?.supplierProfile?.certifications || []).map(cert => (
                    <View key={cert.id} style={s.certificateBadge}>
                      <MaterialCommunityIcons name="certificate-outline" size={20} color="#1479B8" />
                      <Text style={s.certificateName}>{cert.name}</Text>
                      <Text style={s.certificateIssuer}>
                        {cert.category || cert.issuer || 'Verified'}
                      </Text>
                    </View>
                  ))}
                </View>
                {!(profile?.supplierProfile?.certifications || []).length && (
                  <Text style={s.publicEmpty}>No verified certifications to display yet.</Text>
                )}
              </>
            )}

            {previewTab === 'Reviews' && (
              <>
                <View style={s.reviewsSummary}>
                  <Text style={s.reviewsBig}>
                    ★{' '}
                    {profile?.supplierTestimonials?.length
                      ? (
                          profile.supplierTestimonials.reduce((sum, item) => sum + item.rating, 0) /
                          profile.supplierTestimonials.length
                        ).toFixed(1)
                      : profile?.publicRating?.average != null
                        ? profile.publicRating.average.toFixed(1)
                        : '—'}
                    /5
                  </Text>
                  <Text style={s.publicRatingMeta}>
                    Based on{' '}
                    {profile?.supplierTestimonials?.length
                      ? `${profile.supplierTestimonials.length} supplier testimonials`
                      : `${profile?.publicRating?.count || 0} verified buyer reviews`}
                  </Text>
                </View>
                {[5, 4, 3, 2, 1].map(star => {
                  const testimonials = profile?.supplierTestimonials || [];
                  const total = testimonials.length || profile?.publicRating?.count || 0;
                  const count = testimonials.length
                    ? testimonials.filter(item => item.rating === star).length
                    : profile?.publicRating?.breakdown?.find(row => row.rating === star)?.count || 0;
                  return (
                    <View key={star} style={s.ratingBarRow}>
                      <Text style={s.ratingStarLabel}>{star} ★</Text>
                      <View style={s.ratingBarTrack}>
                        <View
                          style={[
                            s.ratingBarFill,
                            { width: total ? `${(count / total) * 100}%` : '0%' },
                          ]}
                        />
                      </View>
                      <Text style={s.ratingCount}>
                        {total ? Math.round((count / total) * 100) : 0}%
                      </Text>
                    </View>
                  );
                })}
                <Text style={s.publicSectionTitle}>Verified Buyer Reviews</Text>
                {(profile?.publicReviews || []).map(review => (
                  <View key={review.id} style={s.reviewCard}>
                    <Text style={s.reviewBuyer}>{review.reviewerName}</Text>
                    <Text style={s.reviewStars}>
                      {'★'.repeat(review.rating)}
                      {'☆'.repeat(5 - review.rating)}
                    </Text>
                    <Text style={s.reviewComment}>
                      {review.comment || 'Buyer left a rating without a comment.'}
                    </Text>
                    <Text style={s.reviewDate}>
                      {new Date(review.createdAt).toLocaleDateString()}
                    </Text>
                  </View>
                ))}
                {!(profile?.publicReviews || []).length && (
                  <Text style={s.publicEmpty}>
                    No verified buyer reviews yet. Completed orders and buyer feedback will appear here.
                  </Text>
                )}
                <Text style={s.publicSectionTitle}>Supplier-provided Testimonials</Text>
                {profile?.supplierTestimonials?.length ? (
                  profile.supplierTestimonials.map(item => (
                    <View key={item.id} style={s.reviewCard}>
                      <Text style={s.reviewBuyer}>{item.customerName}</Text>
                      <Text style={s.reviewStars}>
                        {'★'.repeat(item.rating)}
                        {'☆'.repeat(5 - item.rating)}
                      </Text>
                      <Text style={s.reviewComment}>{item.comment}</Text>
                      <Text style={s.testimonialSource}>
                        Supplier-provided testimonial ·{' '}
                        {new Date(item.createdAt).toLocaleDateString()}
                      </Text>
                    </View>
                  ))
                ) : (
                  <Text style={s.publicEmpty}>
                    No supplier-provided testimonials added yet. Add a testimonial from Reviews &amp; Ratings to display it here.
                  </Text>
                )}
              </>
            )}
            <Text style={s.publicPreviewNote}>
              This is a preview of the public information buyers can see. RFQ and messaging actions are disabled in preview mode.
            </Text>
          </ScrollView>

          <Modal
            visible={selectedProductImages.length > 0}
            transparent
            animationType="fade"
            onRequestClose={() => setSelectedProductImages([])}
          >
            <View style={s.lightboxBackdrop}>
              <Pressable
                onPress={() => setSelectedProductImages([])}
                style={s.lightboxClose}
              >
                <MaterialCommunityIcons name="close" size={28} color="#FFFFFF" />
              </Pressable>
              <ScrollView
                horizontal
                pagingEnabled
                showsHorizontalScrollIndicator={false}
                style={{ width: '100%' }}
                contentContainerStyle={{ alignItems: 'center' }}
              >
                {selectedProductImages.map((uri, index) => (
                  <View
                    key={`${uri}-${index}`}
                    style={{
                      width: Dimensions.get('window').width,
                      height: '100%',
                      justifyContent: 'center',
                      alignItems: 'center',
                      paddingHorizontal: 12,
                    }}
                  >
                    <Image
                      source={{ uri }}
                      style={{ width: '100%', height: '85%' }}
                      resizeMode="contain"
                    />
                    <Text style={{ color: '#FFFFFF', fontSize: 13, marginTop: 10 }}>
                      {index + 1} / {selectedProductImages.length}
                    </Text>
                  </View>
                ))}
              </ScrollView>
            </View>
          </Modal>
        </View>
      </Modal>
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F8F7FC' },
  headerBar: {
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#EFEFF5',
    paddingHorizontal: 16,
    paddingBottom: 10,
    justifyContent: 'flex-end',
  },
  headerInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    maxWidth: 840,
    alignSelf: 'center',
  },
  brandText: { fontSize: 21, fontWeight: '900', letterSpacing: 0.4 },
  brandDark: { color: '#111827' },
  brandPurple: { color: PURPLE },
  bellButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  bellBadge: {
    position: 'absolute',
    top: 1,
    right: 0,
    minWidth: 19,
    height: 19,
    borderRadius: 10,
    backgroundColor: PURPLE,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  bellBadgeText: { color: '#FFFFFF', fontSize: 10, fontWeight: '800' },

  scroll: { flex: 1 },
  content: {
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 24,
    gap: 12,
    width: '100%',
    maxWidth: 840,
    alignSelf: 'center',
  },
  pageHeading: {
    fontSize: 22,
    fontWeight: '800',
    color: '#111827',
    letterSpacing: -0.2,
    marginBottom: 2,
  },

  companyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#ECE9F5',
    padding: 15,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    shadowColor: '#1E1B4B',
    shadowOpacity: 0.04,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  companyIdentityPress: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  logoCircle: {
    width: 62,
    height: 62,
    borderRadius: 31,
    backgroundColor: LIGHT_PURPLE,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  logoImg: { width: 52, height: 52, borderRadius: 26 },
  companyTextCol: { flex: 1, minWidth: 0, gap: 4 },
  companyName: { fontSize: 17, fontWeight: '800', color: '#111827' },
  companyMeta: { fontSize: 13, lineHeight: 18, color: '#6B7280' },
  statusPill: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 20,
    marginTop: 2,
  },
  statusText: { fontSize: 11.5, fontWeight: '700' },
  editBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: LIGHT_PURPLE,
    alignItems: 'center',
    justifyContent: 'center',
  },

  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#ECE9F5',
    padding: 15,
    gap: 10,
    shadowColor: '#1E1B4B',
    shadowOpacity: 0.03,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  completionTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  completionTitle: { fontSize: 15, fontWeight: '700', color: '#111827' },
  completionPct: { fontSize: 15.5, fontWeight: '800', color: PURPLE },
  progressTrack: {
    height: 7,
    borderRadius: 99,
    backgroundColor: '#EFEAF9',
    overflow: 'hidden',
  },
  progressFill: { height: 7, borderRadius: 99, backgroundColor: PURPLE },
  completionHint: { fontSize: 12, color: '#6B7280', lineHeight: 17 },

  ordersHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  cardHeading: { fontSize: 15.5, fontWeight: '800', color: '#111827' },
  viewAllText: { fontSize: 13.5, fontWeight: '700', color: PURPLE },
  ordersRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    paddingTop: 4,
  },
  orderActionCol: {
    flex: 1,
    alignItems: 'center',
    gap: 6,
    paddingVertical: 4,
    paddingHorizontal: 2,
  },
  orderIconWrap: {
    width: 34,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  orderBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 17,
    height: 17,
    borderRadius: 9,
    backgroundColor: PURPLE,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  orderBadgeText: { color: '#FFFFFF', fontSize: 9.5, fontWeight: '800' },
  orderActionLabel: {
    fontSize: 11.5,
    lineHeight: 14,
    fontWeight: '600',
    color: '#374151',
    textAlign: 'center',
  },

  sectionHeaderTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#111827',
    marginTop: 2,
    marginBottom: -2,
  },
  workspaceCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#ECE9F5',
    paddingVertical: 16,
    paddingHorizontal: 6,
    shadowColor: '#1E1B4B',
    shadowOpacity: 0.03,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  workspaceGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    rowGap: 18,
  },
  workspaceTile: {
    width: '25%',
    alignItems: 'center',
    paddingHorizontal: 4,
    gap: 7,
  },
  workspaceIconWrap: {
    width: 42,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  workspaceBadge: {
    position: 'absolute',
    top: -3,
    right: -2,
    minWidth: 17,
    height: 17,
    borderRadius: 9,
    backgroundColor: PURPLE,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    zIndex: 2,
  },
  workspaceBadgeText: { color: '#FFFFFF', fontSize: 9.5, fontWeight: '800' },
  wsIconBox: {
    width: 38,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  wsMiniDot: {
    position: 'absolute',
    width: 11,
    height: 11,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  wsCoinBadge: {
    position: 'absolute',
    top: 2,
    right: 6,
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  workspaceLabel: {
    fontSize: 11.5,
    lineHeight: 15,
    fontWeight: '600',
    color: '#374151',
    textAlign: 'center',
  },

  setupCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#ECE9F5',
    paddingHorizontal: 14,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    shadowColor: '#1E1B4B',
    shadowOpacity: 0.03,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  setupIconBox: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  setupCopy: { flex: 1, gap: 2 },
  setupTitle: { fontSize: 15, fontWeight: '700', color: '#111827' },
  setupSubtitle: { fontSize: 12.5, lineHeight: 17, color: '#6B7280' },

  legalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#ECE9F5',
    overflow: 'hidden',
    marginTop: 2,
    shadowColor: '#1E1B4B',
    shadowOpacity: 0.03,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  legalRow: {
    minHeight: 54,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  legalLabel: { flex: 1, fontSize: 14.5, fontWeight: '600', color: '#111827' },
  legalDivider: { height: 1, backgroundColor: '#F1EFF6', marginLeft: 49 },

  logoutRow: {
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 4,
    marginBottom: 4,
  },
  logoutText: { fontSize: 15, fontWeight: '700', color: '#DC2626' },

  pressed: { opacity: 0.65 },
  pressedCard: { opacity: 0.85 },
  pressedRow: { backgroundColor: '#F9F7FD' },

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
  inlineErrorText: { flex: 1, fontSize: 12, color: '#B91C1C', marginRight: 8 },
  inlineRetryText: { fontSize: 12, fontWeight: '700', color: PURPLE },

  state: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28, gap: 10 },
  stateTitle: { color: '#111827', fontSize: 16, fontWeight: '800' },
  muted: { color: '#6B7280', fontSize: 13, textAlign: 'center', lineHeight: 19 },
  retry: {
    paddingHorizontal: 20,
    paddingVertical: 10,
    backgroundColor: PURPLE,
    borderRadius: 10,
    marginTop: 4,
  },
  retryText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },

  modalBackdrop: { flex: 1, backgroundColor: 'rgba(17, 24, 39, 0.45)', justifyContent: 'flex-end' },
  modalSheet: {
    maxHeight: '84%',
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingHorizontal: 18,
    paddingTop: 10,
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
  modalTitle: { fontSize: 17, fontWeight: '800', color: '#111827' },
  modalBody: { marginTop: 12 },
  helpGuideCard: {
    backgroundColor: LIGHT_PURPLE,
    borderRadius: 14,
    padding: 14,
    gap: 5,
  },
  helpGuideTitle: { fontSize: 14.5, fontWeight: '800', color: PURPLE },
  helpGuideDesc: { fontSize: 13, color: '#374151', lineHeight: 19 },
  helpActionTile: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 14,
    padding: 13,
  },
  helpActionTitle: { fontSize: 14, fontWeight: '700', color: '#111827' },
  helpActionSub: { fontSize: 12, color: '#6B7280', marginTop: 2 },
  helpEmailBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: PURPLE,
    borderRadius: 12,
    paddingVertical: 13,
    marginTop: 4,
  },
  helpEmailBtnText: { fontSize: 13.5, fontWeight: '700', color: '#FFFFFF' },
  legalDocSection: {
    backgroundColor: '#FAFAFC',
    borderWidth: 1,
    borderColor: '#F3F4F6',
    borderRadius: 12,
    padding: 13,
    gap: 4,
  },
  legalDocTitle: { fontSize: 13.5, fontWeight: '700', color: '#111827' },
  legalDocBody: { fontSize: 12.5, color: '#4B5563', lineHeight: 18.5 },

  publicScreen: { flex: 1, backgroundColor: '#F7F8FC' },
  publicTop: {
    paddingHorizontal: 13,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#ECEEF3',
  },
  publicTopTitle: { color: '#202B3C', fontSize: 15, fontWeight: '900' },
  publicTabsScroll: {
    width: '100%',
    height: 42,
    flexGrow: 0,
    flexShrink: 0,
    backgroundColor: '#FFFFFF',
  },
  publicTabs: {
    width: '100%',
    minHeight: 42,
    flexGrow: 1,
    paddingHorizontal: 8,
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#ECEEF3',
  },
  publicTab: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  publicTabActive: { borderBottomColor: PURPLE },
  publicTabText: { color: '#7B8493', fontSize: 12, fontWeight: '700' },
  publicTabTextActive: { color: PURPLE },
  publicBody: { flex: 1 },
  publicContent: { padding: 13, paddingBottom: 32, gap: 10 },
  publicHero: {
    backgroundColor: '#FFFFFF',
    borderRadius: 13,
    borderWidth: 1,
    borderColor: '#E8EAF0',
    paddingBottom: 12,
    overflow: 'hidden',
  },
  publicCover: { width: '100%', height: 145, resizeMode: 'cover' },
  publicCoverFallback: {
    height: 145,
    backgroundColor: '#EAE8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  publicIdentity: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    marginTop: -20,
  },
  publicLogo: {
    width: 54,
    height: 54,
    borderRadius: 12,
    borderWidth: 3,
    borderColor: '#FFFFFF',
    backgroundColor: '#FFFFFF',
  },
  publicLogoFallback: {
    width: 54,
    height: 54,
    borderRadius: 12,
    borderWidth: 3,
    borderColor: '#FFFFFF',
    backgroundColor: '#F1ECFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  publicName: { color: '#1C2638', fontSize: 15, fontWeight: '900' },
  publicType: { color: '#657084', fontSize: 12, marginTop: 2 },
  publicVerified: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 },
  publicVerifiedText: { color: '#16804A', fontSize: 11, fontWeight: '800' },
  publicLocation: { color: '#687386', fontSize: 12, marginTop: 9, paddingHorizontal: 12 },
  publicRatingLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    marginTop: 6,
  },
  publicRatingValue: { color: '#243044', fontSize: 14, fontWeight: '900' },
  publicRatingMeta: { color: '#8791A0', fontSize: 11 },
  publicActionRow: { flexDirection: 'row', gap: 8, paddingHorizontal: 12, marginTop: 10 },
  publicActionDisabled: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 8,
    backgroundColor: PURPLE,
    alignItems: 'center',
    opacity: 0.55,
  },
  publicActionText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
  publicActionOutline: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: PURPLE,
    alignItems: 'center',
  },
  publicActionOutlineText: { color: PURPLE, fontSize: 12, fontWeight: '800' },
  publicSectionTitle: { color: '#283246', fontSize: 14, fontWeight: '900', marginTop: 8 },
  publicDescription: { color: '#586477', fontSize: 13, lineHeight: 20 },
  publicMiniStats: { flexDirection: 'row', gap: 8 },
  publicMiniStat: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#ECEEF2',
    padding: 10,
    gap: 4,
  },
  publicStatLabel: { color: '#8791A0', fontSize: 11 },
  publicStatValue: { color: '#263044', fontSize: 14, fontWeight: '900' },
  publicSectionLink: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 5,
  },
  publicLinkText: { color: PURPLE, fontSize: 12, fontWeight: '800' },
  publicProductGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    justifyContent: 'space-between',
  },
  publicProductCard: {
    width: '48%',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E8EAF0',
    padding: 8,
    gap: 5,
  },
  publicProductImage: {
    width: '100%',
    height: 175,
    borderRadius: 8,
    backgroundColor: '#F7F7FA',
  },
  publicProductPlaceholder: {
    width: '100%',
    height: 175,
    borderRadius: 8,
    backgroundColor: '#F0F1F5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  publicProductName: { color: '#263044', fontSize: 12, fontWeight: '900' },
  publicProductType: { color: '#8992A0', fontSize: 11 },
  publicEmpty: { color: '#8A93A1', fontSize: 11, lineHeight: 16, paddingVertical: 12 },
  capabilityGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    justifyContent: 'space-between',
  },
  capabilityCard: {
    width: '48%',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#ECEEF2',
    overflow: 'hidden',
    paddingBottom: 9,
    gap: 7,
  },
  capabilityImage: { width: '100%', height: 175, backgroundColor: '#F7F7FA' },
  capabilityImageFallback: {
    width: '100%',
    height: 175,
    backgroundColor: '#F5F1FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  capabilityText: {
    color: '#4B5567',
    fontSize: 12,
    fontWeight: '800',
    textAlign: 'center',
    paddingHorizontal: 4,
  },
  publicInfoCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#ECEEF2',
    padding: 12,
    gap: 5,
  },
  publicInfoTitle: { color: '#8992A0', fontSize: 11, fontWeight: '700', marginTop: 3 },
  publicInfoValue: { color: '#263044', fontSize: 14, fontWeight: '900' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 },
  chip: { paddingHorizontal: 9, paddingVertical: 6, borderRadius: 20, backgroundColor: '#F2EDFF' },
  chipText: { color: PURPLE, fontSize: 10, fontWeight: '700' },
  factoryGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  factoryImage: { width: '47%', height: 112, borderRadius: 9, resizeMode: 'cover' },
  certificateRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  certificateBadge: {
    width: '30%',
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#ECEEF2',
    padding: 9,
    alignItems: 'center',
    gap: 4,
  },
  certificateName: { color: '#263044', fontSize: 9, fontWeight: '900', textAlign: 'center' },
  certificateIssuer: { color: '#8992A0', fontSize: 8, textAlign: 'center' },
  reviewsSummary: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#ECEEF2',
    padding: 16,
    alignItems: 'center',
    gap: 5,
  },
  reviewsBig: { color: '#E4A000', fontSize: 26, fontWeight: '900' },
  ratingBarRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  ratingStarLabel: { color: '#536074', fontSize: 9, width: 28 },
  ratingBarTrack: {
    flex: 1,
    height: 6,
    backgroundColor: '#E9EBF0',
    borderRadius: 10,
    overflow: 'hidden',
  },
  ratingBarFill: { height: 6, backgroundColor: '#7450D8', borderRadius: 10 },
  ratingCount: { color: '#758093', fontSize: 9, width: 30, textAlign: 'right' },
  reviewCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#ECEEF2',
    borderRadius: 10,
    padding: 11,
    gap: 5,
  },
  reviewBuyer: { color: '#263044', fontSize: 12, fontWeight: '900' },
  reviewStars: { color: '#E4A000', fontSize: 12 },
  reviewComment: { color: '#566174', fontSize: 10, lineHeight: 16 },
  reviewDate: { color: '#929AA7', fontSize: 8, textAlign: 'right' },
  testimonialSource: { color: '#6941C6', fontSize: 8, fontWeight: '800', marginTop: 2 },
  publicPreviewNote: {
    color: '#929AA7',
    fontSize: 9,
    lineHeight: 14,
    textAlign: 'center',
    paddingVertical: 12,
  },
  lightboxBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.94)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 40,
  },
  lightboxClose: {
    position: 'absolute',
    top: 48,
    right: 22,
    zIndex: 2,
    width: 42,
    height: 42,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
