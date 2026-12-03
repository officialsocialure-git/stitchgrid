import { ui } from '@/theme/ui';
import { AppBottomNav } from '@/components/navigation/AppBottomNav';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator, Alert, AppState, Image, KeyboardAvoidingView, Modal, Platform, Pressable, RefreshControl, ScrollView,
  StyleSheet, Text, TextInput, View, useWindowDimensions,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as SecureStore from 'expo-secure-store';
import { apiGet, apiRequest, API_BASE_URL } from '@/services/api';
import { AppHeader } from '@/components/layout/AppHeader';
import { LinearGradient } from 'expo-linear-gradient';
import { useRealtimeRefresh } from '@/hooks/useRealtimeRefresh';
import { disconnectRealtime } from '@/services/realtime';
import { getSupplierProfileCompletion } from '@/features/supplier/profile/utils/supplierProfileCompletion';

const PURPLE = ui.accent;
const LOGO_URI = 'https://stitchgrid-three.vercel.app/stitchgrid-logo-transparent.png';
const BG = '#F7F7FA';
const HERO_RACK_IMAGE = require('../../../../assets/banners/supplier-hero-rack.jpg');

type Membership = { organizationId?: string; organization?: { id?: string; name?: string }; role?: string };
type Rfq = {
  id: string; title?: string; description?: string; garmentType?: string; fabricSpec?: string;
  targetQuantity?: number; targetDate?: string; targetPrice?: number; status?: string;
  createdAt?: string; buyer?: { name?: string; city?: string }; sampleImageUrl?: string | null;
  items?: { id?: string; name?: string; description?: string; quantity?: number; unit?: string }[];
  quotations?: { id: string; supplierOrgId: string; totalAmount?: number; currency?: string; leadTimeDays?: number; status?: string; items?: any[] }[];
};
type OrgProfile = {
  id: string; name?: string; legalName?: string | null; taxId?: string | null;
  city?: string | null; address?: string | null; businessType?: string | null;
  verificationStatus?: string; supplierProfile?: {
    description?: string | null; yearsInBusiness?: number | null;
    productionCapacity?: number | null; minimumOrderQuantity?: number | null; fabricMinimumOrderQuantity?: number | null;
    categories?: { category: string }[];
    capabilities?: { capabilityGroup?: string | null; value?: string }[];
  } | null;
};
type Order = { id: string; status?: string; createdAt?: string };
type Sample = { id: string; status?: string; createdAt?: string };

const money = (value?: number, currency = 'INR') => {
  if (value == null) return '—';
  try { return new Intl.NumberFormat('en-IN', { style: 'currency', currency, maximumFractionDigits: 0 }).format(value); }
  catch { return `₹${Number(value).toLocaleString('en-IN')}`; }
};
const dateLabel = (value?: string) => value
  ? new Date(value).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
  : 'Flexible';
const rfqCode = (id: string) => `RFQ-${id.slice(-4).toUpperCase()}`;
const rfqImageUrl = (value?: string | null) => !value ? '' : value.startsWith('http') ? value : `${API_BASE_URL.replace('/api', '')}${value.startsWith('/') ? '' : '/'}${value}`;

function getSupplierQuote(rfq: Rfq | null | undefined, supplierOrgId: string) {
  if (!rfq || !supplierOrgId) return null;
  return (rfq.quotations || []).find(quote => quote.supplierOrgId === supplierOrgId) || null;
}

function statusFor(rfq: Rfq, supplierOrgId: string) {
  const ownQuote = getSupplierQuote(rfq, supplierOrgId);
  if (rfq.status === 'AWARDED' && ownQuote?.status === 'ACCEPTED') return { label: 'Awarded', color: '#16804A', bg: '#EAF9F1' };
  if (rfq.status === 'AWARDED' && ownQuote) return { label: 'Not Selected', color: '#68727F', bg: '#F1F3F6' };
  if (rfq.status === 'AWARDED') return { label: 'Closed', color: '#68727F', bg: '#F1F3F6' };
  if (getSupplierQuote(rfq, supplierOrgId)) return { label: 'In Review', color: '#2563B8', bg: '#EDF5FF' };
  if (rfq.status === 'OPEN') return { label: 'New RFQ', color: PURPLE, bg: '#F2EAFF' };
  return { label: rfq.status || 'Open', color: '#68727F', bg: '#F1F3F6' };
}

function matchesRange(value: string | undefined, range: string) {
  if (range === 'All Time' || !value) return true;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return true;
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), 1);
  if (range === 'This Week') {
    start.setDate(now.getDate() - ((now.getDay() + 6) % 7));
  }
  return date >= start && date <= now;
}

function StatCard({ icon, value, label, tone, onPress }: { icon: any; value: number | string; label: string; tone: 'purple' | 'amber' | 'green' | 'blue'; onPress?: () => void }) {
  const toneStyle = tone === 'purple' ? styles.stat_purple : tone === 'amber' ? styles.stat_amber : tone === 'green' ? styles.stat_green : styles.stat_blue;
  const iconStyle = tone === 'purple' ? styles.statIcon_purple : tone === 'amber' ? styles.statIcon_amber : tone === 'green' ? styles.statIcon_green : styles.statIcon_blue;
  const accentColor = tone === 'purple' ? PURPLE : tone === 'amber' ? '#D97706' : tone === 'green' ? '#15803D' : '#2563EB';
  return (
    <Pressable style={[styles.statCard, toneStyle]} onPress={onPress}>
      <View style={[styles.statIcon, iconStyle]}>
        <MaterialCommunityIcons name={icon} size={21} color={accentColor} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={styles.statValue}>{value}</Text>
        <Text numberOfLines={1} style={styles.statLabel}>{label}</Text>
      </View>
      <MaterialCommunityIcons name="chevron-right" size={18} color={accentColor} />
    </Pressable>
  );
}

export default function SupplierDashboard() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [membership, setMembership] = useState<Membership | null>(null);
  const [profile, setProfile] = useState<OrgProfile | null>(null);
  const [rfqs, setRfqs] = useState<Rfq[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [samples, setSamples] = useState<Sample[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [range, setRange] = useState('This Month');
  const [rangeOpen, setRangeOpen] = useState(false);
  const [selectedRfq, setSelectedRfq] = useState<Rfq | null>(null);
  const [quoteOpen, setQuoteOpen] = useState(false);
  const [quoteAmount, setQuoteAmount] = useState('');
  const [leadDays, setLeadDays] = useState('21');
  const [quoteBusy, setQuoteBusy] = useState(false);
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [catalogName, setCatalogName] = useState('');
  const [catalogType, setCatalogType] = useState('');
  const [catalogMoq, setCatalogMoq] = useState('');
  const [catalogPrice, setCatalogPrice] = useState('');
  const [catalogBusy, setCatalogBusy] = useState(false);
  const [catalogItems, setCatalogItems] = useState<any[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loadWarnings, setLoadWarnings] = useState<string[]>([]);

  const orgId = membership?.organizationId || membership?.organization?.id || '';
  const heroWidth = Math.min(width - 28, 812);
  const heroHeight = 212;

  const loadDashboard = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError('');
    try {
      const raw = await SecureStore.getItemAsync('sg_membership');
      if (!raw) throw new Error('Supplier session not found. Please sign in again.');
      const currentMembership = JSON.parse(raw) as Membership;
      const currentOrgId = currentMembership.organizationId || currentMembership.organization?.id;
      if (!currentOrgId || currentMembership.role !== 'SUPPLIER') throw new Error('Active supplier organization was not found. Please sign in again.');
      setMembership(currentMembership);

      const requests = await Promise.allSettled([
        apiGet<Rfq[]>(`/rfqs?organizationId=${encodeURIComponent(currentOrgId)}`),
        apiGet<Order[]>('/purchase-orders'),
        apiGet<Sample[]>('/samples'),
        apiGet<OrgProfile>(`/organization-profile?organizationId=${encodeURIComponent(currentOrgId)}`),
        apiGet<any[]>(`/catalog-items?organizationId=${encodeURIComponent(currentOrgId)}`),
        apiGet<any[]>('/notifications'),
      ]);
      const names = ['RFQs', 'Purchase Orders', 'Samples', 'Organization Profile', 'Catalogue', 'Notifications'];
      const warnings = requests.flatMap((result, index) => result.status === 'rejected'
        ? [`${names[index]}: ${result.reason instanceof Error ? result.reason.message : 'Request failed'}`]
        : []);
      setLoadWarnings(warnings);
      const valueAt = <T,>(index: number, fallback: T): T => {
        const result = requests[index];
        return result.status === 'fulfilled' ? result.value as T : fallback;
      };
      const rfqResult = valueAt<Rfq[]>(0, []);
      const orderResult = valueAt<Order[]>(1, []);
      const sampleResult = valueAt<Sample[]>(2, []);
      const profileResult = valueAt<OrgProfile | null>(3, null);
      const catalogResult = valueAt<any[]>(4, []);
      const notificationResult = valueAt<any[]>(5, []);
      setRfqs(Array.isArray(rfqResult) ? rfqResult : []);
      setOrders(Array.isArray(orderResult) ? orderResult : []);
      setSamples(Array.isArray(sampleResult) ? sampleResult : []);
      setProfile(profileResult || null);
      setCatalogItems(Array.isArray(catalogResult) ? catalogResult : []);
      setUnreadCount(Array.isArray(notificationResult) ? notificationResult.filter((item: any) => !item.readAt).length : 0);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load Supplier Dashboard.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadDashboard();
    const timer = setInterval(() => {
      if (AppState.currentState === 'active') void loadDashboard(true);
    }, 60000);
    return () => clearInterval(timer);
  }, [loadDashboard]);

  const rfqsInRange = useMemo(() => rfqs.filter(r => matchesRange(r.createdAt, range)), [rfqs, range]);
  const ordersInRange = useMemo(() => orders.filter(o => matchesRange(o.createdAt, range)), [orders, range]);
  const samplesInRange = useMemo(() => samples.filter(s => matchesRange(s.createdAt, range)), [samples, range]);
  const newRfqs = useMemo(
    () => rfqsInRange.filter(r => r.status === 'OPEN' && !getSupplierQuote(r, orgId)),
    [rfqsInRange, orgId],
  );
  const quotesPending = useMemo(
    () => rfqsInRange.reduce((total, rfq) => total + (rfq.quotations || []).filter(
      quote => ['SUBMITTED', 'REVISED'].includes(String(quote.status)),
    ).length, 0),
    [rfqsInRange, orgId],
  );
  const activeOrders = useMemo(
    () => ordersInRange.filter(o => [
      'PENDING_ACCEPTANCE', 'ACCEPTED', 'IN_PRODUCTION', 'QC', 'QC_PENDING',
      'DISPATCHED', 'READY_TO_DISPATCH', 'SAMPLE_PENDING', 'SAMPLE_APPROVED',
      'PRODUCTION_STARTED',
    ].includes(String(o.status))),
    [ordersInRange],
  );
  const pendingSamples = useMemo(() => samplesInRange.filter(s => ['REQUESTED', 'IN_PROGRESS', 'REVISION_REQUIRED', 'DISPATCHED'].includes(String(s.status))).length, [samplesInRange]);

  const profileCompletion = useMemo(() => getSupplierProfileCompletion(profile, catalogItems.length), [profile, catalogItems]);

  /* legacy completion calculation removed */
  const legacyProfileCompletion = useMemo(() => {
    if (!profile) return 0;
    const fields = [
      profile.name, profile.legalName, profile.taxId, profile.city, profile.address,
      profile.supplierProfile?.description, profile.supplierProfile?.yearsInBusiness,
      profile.supplierProfile?.productionCapacity, (profile.supplierProfile?.categories || []).length,
    ];
    return Math.round(fields.filter(v => v !== null && v !== undefined && String(v).trim() !== '').length / fields.length * 100);
  }, [profile]);

  const confirmLogout = () => {
    setProfileMenuOpen(false);
    Alert.alert('Logout', 'Are you sure you want to logout from STITCHGRID?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Logout', style: 'destructive', onPress: async () => {
        try {
          await Promise.all([
            SecureStore.deleteItemAsync('sg_token'),
            SecureStore.deleteItemAsync('sg_user'),
            SecureStore.deleteItemAsync('sg_membership'),
          ]);
          disconnectRealtime();
          router.replace('/' as any);
        } catch {
          Alert.alert('Logout failed', 'Please try again.');
        }
      } },
    ]);
  };

  const openAccountMenuItem = (item: 'profile' | 'account-settings') => {
    setProfileMenuOpen(false);
    router.push({ pathname: '/supplier/[section]', params: { section: item === 'profile' ? 'business-profile' : 'account-settings' } } as any);
  };

  useRealtimeRefresh(loadDashboard, ['*']);

  const navigate = (section: string) => {
    setMenuOpen(false);
    if (section === 'home') return;
    if (section === 'profile') {
      router.push({ pathname: '/supplier/[section]', params: { section: 'business-profile' } } as any);
      return;
    }
    router.push({ pathname: '/supplier/[section]', params: { section } } as any);
  };

  const openQuote = (rfq: Rfq) => {

    setQuoteAmount('');
    setLeadDays('21');
    // Open the same Sourcing quote form instead of the old simplified dashboard-only form.
    router.push({ pathname: '/supplier/[section]', params: { section: 'requests', quoteRfqId: rfq.id } } as any);
  };

  const submitQuote = async () => {
    if (!selectedRfq || !orgId) return;
    const amount = Number(quoteAmount);
    const days = Number(leadDays);
    if (!Number.isFinite(amount) || amount <= 0 || !Number.isInteger(days) || days <= 0) {
      Alert.alert('Check quote details', 'Enter a valid total quote amount and lead time in days.');
      return;
    }
    const sourceItems = selectedRfq.items || [];
    const totalQuantity = sourceItems.length
      ? sourceItems.reduce((sum, item) => sum + Math.max(1, Number(item.quantity || selectedRfq.targetQuantity || 1)), 0)
      : Math.max(1, Number(selectedRfq.targetQuantity || 1));
    const items = sourceItems.length
      ? sourceItems.map(item => ({
          description: item.name || item.description || selectedRfq.title || 'Garment order',
          quantity: Math.max(1, Number(item.quantity || selectedRfq.targetQuantity || 1)),
          unitPrice: amount / totalQuantity,
          ...(item.id ? { rfqItemId: item.id } : {}),
        }))
      : [{
          description: selectedRfq.title || 'Garment order',
          quantity: totalQuantity,
          unitPrice: amount / totalQuantity,
        }];
    setQuoteBusy(true);
    try {
      await apiRequest('/quotations', {
        method: 'POST', body: {
          rfqId: selectedRfq.id, supplierOrgId: orgId, totalAmount: amount,
          currency: 'INR', leadTimeDays: days, items,
        }
      });
      setQuoteOpen(false);
      setSelectedRfq(null);
      Alert.alert('Quote submitted', 'Your quotation has been submitted successfully.');
      await loadDashboard(true);
    } catch (e) {
      Alert.alert('Unable to submit quote', e instanceof Error ? e.message : 'Please try again.');
    } finally { setQuoteBusy(false); }
  };

  const createCatalogItem = async () => {
    if (!orgId) return;
    if (catalogName.trim().length < 2 || catalogType.trim().length < 2) {
      Alert.alert('Required details', 'Enter a product name and category (item type).');
      return;
    }
    setCatalogBusy(true);
    try {
      const payload = {
        organizationId: orgId, name: catalogName.trim(), itemType: catalogType.trim(),
        ...(catalogMoq.trim() ? { moq: Number(catalogMoq) } : {}),
        ...(catalogPrice.trim() ? { unitPrice: Number(catalogPrice) } : {}),
      };
      if ((payload.moq !== undefined && (!Number.isInteger(payload.moq) || payload.moq <= 0)) ||
        (payload.unitPrice !== undefined && (!Number.isFinite(payload.unitPrice) || payload.unitPrice <= 0))) {
        throw new Error('MOQ and unit price must be positive numbers.');
      }
      await apiRequest('/catalog-items', { method: 'POST', body: payload });
      setCatalogName(''); setCatalogType(''); setCatalogMoq(''); setCatalogPrice('');
      Alert.alert('Catalogue updated', 'Your item has been submitted for moderation.');
      const rows = await apiGet<any[]>(`/catalog-items?organizationId=${encodeURIComponent(orgId)}`);
      setCatalogItems(Array.isArray(rows) ? rows : []);
      setCatalogOpen(false);
    } catch (e) {
      Alert.alert('Unable to update catalogue', e instanceof Error ? e.message : 'Please try again.');
    } finally { setCatalogBusy(false); }
  };

  const displayRfqs = rfqs.slice(0, 5);
  const menuItems = [
    { label: 'Home', icon: 'view-dashboard-outline', section: 'home' },
    { label: 'Buyer Requests', icon: 'file-document-currency-outline', section: 'requests' },
    { label: 'My Offers', icon: 'file-document-outline', section: 'offers' },
    { label: 'My Orders', icon: 'archive-outline', section: 'orders' },
    { label: 'Tracking', icon: 'factory', section: 'tracking' },
    { label: 'Samples', icon: 'hanger', section: 'samples' },
    { label: 'Chats', icon: 'message-text-outline', section: 'chat' },
    { label: 'Payments', icon: 'wallet-outline', section: 'payments' },
  ];

  return (
    <View style={styles.screen}>
      <AppHeader
        role="SUPPLIER"
        activeSection="home"
        unreadCount={unreadCount}
        onProfilePress={() => setProfileMenuOpen(true)}
      />

      <Modal visible={profileMenuOpen} transparent animationType="fade" statusBarTranslucent onRequestClose={() => setProfileMenuOpen(false)}>
        <View style={styles.accountMenuRoot}>
          <Pressable style={styles.accountMenuBackdrop} onPress={() => setProfileMenuOpen(false)} />
          <View style={[styles.accountMenu, { top: Math.max(insets.top, 8) + 58 }]}>
            <Pressable style={styles.accountMenuItem} onPress={() => openAccountMenuItem('profile')}>
              <MaterialCommunityIcons name="account-outline" size={20} color="#667085" />
              <Text style={styles.accountMenuText}>My Profile</Text>
            </Pressable>
            <View style={styles.accountMenuDivider} />
            <Pressable style={styles.accountMenuItem} onPress={() => openAccountMenuItem('account-settings')}>
              <MaterialCommunityIcons name="cog-outline" size={20} color="#667085" />
              <Text style={styles.accountMenuText}>Account Settings</Text>
            </Pressable>
            <View style={styles.accountMenuDivider} />
            <Pressable style={styles.accountMenuItem} onPress={confirmLogout}>
              <MaterialCommunityIcons name="logout" size={20} color="#DC2626" />
              <Text style={[styles.accountMenuText, styles.accountMenuLogout]}>Logout</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void loadDashboard(true); }} tintColor={PURPLE} />}
      >
        {loading ? (
          <View style={styles.stateCard}><ActivityIndicator size="large" color={PURPLE} /><Text style={styles.stateText}>Loading your supplier dashboard...</Text></View>
        ) : error ? (
          <View style={styles.stateCard}>
            <MaterialCommunityIcons name="cloud-alert-outline" size={34} color="#8B929C" />
            <Text style={styles.stateTitle}>Couldn't load dashboard</Text>
            <Text style={styles.stateText}>{error}</Text>
            <Pressable style={styles.retryButton} onPress={() => void loadDashboard()}><Text style={styles.retryText}>Try Again</Text></Pressable>
          </View>
        ) : (
          <>
            {loadWarnings.length > 0 && <View style={styles.warningCard}><MaterialCommunityIcons name="alert-circle-outline" size={22} color="#B7791F" /><View style={{ flex: 1 }}><Text style={styles.warningTitle}>Some dashboard data could not load</Text>{loadWarnings.map((warning, index) => <Text key={`${index}-${warning}`} style={styles.warningText}>{warning}</Text>)}</View></View>}
            <View style={styles.heroWrap}>
              <View style={[styles.hero, { width: heroWidth, height: heroHeight }]}>
                <Image
                  source={HERO_RACK_IMAGE}
                  style={{ position: 'absolute', top: 0, left: 0, width: heroWidth, height: heroHeight }}
                  resizeMode="cover"
                />
                <View style={styles.heroCopy}>
                  <Text style={styles.heroTitle}>Get More Orders{'\n'}from Verified Buyers</Text>
                  <Text style={styles.heroSubtitle}>Receive RFQs, share quotations{'\n'}and grow your manufacturing business.</Text>
                  <Pressable style={styles.catalogButton} onPress={() => setCatalogOpen(true)}>
                    <Text style={styles.catalogButtonText}>Update Catalogue</Text>
                    <MaterialCommunityIcons name="arrow-right" size={16} color={PURPLE} />
                  </Pressable>
                </View>
              </View>
              <View style={styles.heroDotsRow}>
                <View style={[styles.heroDot, styles.heroDotActive]} />
                <View style={styles.heroDot} />
              </View>
            </View>

            <Pressable style={styles.profileCard} onPress={() => navigate('profile')}>
              <View style={styles.progressOuter}>
                <View style={styles.progressInner}>
                  <Text style={styles.progressText}>{profileCompletion}%</Text>
                </View>
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.profileTitle}>Complete Your Profile</Text>
                <Text numberOfLines={2} style={styles.profileSubtitle}>Get more RFQs and orders from verified buyers.</Text>
              </View>
              <MaterialCommunityIcons name="chevron-right" size={22} color={PURPLE} />
            </Pressable>

            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Business Overview</Text>
              <Pressable style={styles.rangeButton} onPress={() => setRangeOpen(true)}>
                <Text style={styles.rangeText}>{range}</Text>
                <MaterialCommunityIcons name="chevron-down" size={18} color="#6B7280" />
              </Pressable>
            </View>
            <View style={styles.statsGrid}>
              <StatCard icon="file-document-outline" value={newRfqs.length} label="New RFQs" tone="purple" onPress={() => navigate('requests')} />
              <StatCard icon="tag-outline" value={quotesPending} label="Quotes Pending" tone="amber" onPress={() => navigate('offers')} />
              <StatCard icon="archive-outline" value={activeOrders.length} label="Active Orders" tone="green" onPress={() => navigate('orders')} />
              <StatCard icon="layers-outline" value={pendingSamples} label="Samples Pending" tone="blue" onPress={() => navigate('samples')} />
            </View>

            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Recent RFQs</Text>
              <Pressable onPress={() => navigate('requests')} style={styles.viewAll}>
                <Text style={styles.viewAllText}>View All RFQs</Text>
                <MaterialCommunityIcons name="arrow-right" size={17} color={PURPLE} />
              </Pressable>
            </View>
            {displayRfqs.length === 0 ? (
              <View style={styles.emptyCard}><MaterialCommunityIcons name="inbox-outline" size={32} color="#A1A1AA" /><Text style={styles.emptyTitle}>No Buyer Requests Found</Text><Text style={styles.emptyText}>New RFQs shared with your supplier network will appear here.</Text></View>
            ) : displayRfqs.map(rfq => {
              const status = statusFor(rfq, orgId);
              const alreadyQuoted = Boolean(getSupplierQuote(rfq, orgId));
              const canSendQuote = !alreadyQuoted && rfq.status === 'OPEN';
              return (
                <View key={rfq.id} style={styles.rfqCard}>
                  <View style={styles.rfqProductRow}>
                    {rfq.sampleImageUrl
                      ? <Image source={{ uri: rfqImageUrl(rfq.sampleImageUrl) }} style={styles.rfqProductImage} resizeMode="contain" />
                      : <View style={styles.rfqProductPlaceholder}><MaterialCommunityIcons name="tshirt-crew-outline" size={38} color="#A78ACD" /></View>}
                    <View style={styles.rfqProductInfo}>
                      <View style={styles.rfqTop}>
                        <Text style={styles.rfqCode}>{rfqCode(rfq.id)}</Text>
                        <View style={[styles.statusPill, { backgroundColor: status.bg }]}>
                          <Text style={[styles.statusText, { color: status.color }]}>{status.label}</Text>
                        </View>
                      </View>
                      <Text numberOfLines={1} style={styles.rfqTitle}>{rfq.title || rfq.garmentType || 'Garment Order'}</Text>
                      <Text numberOfLines={1} style={styles.buyerText}>Buyer: <Text style={styles.buyerName}>{rfq.buyer?.name || 'Enterprise Buyer'}</Text></Text>
                      <View style={styles.rfqMeta}>
                        <View style={styles.metaItem}>
                          <MaterialCommunityIcons name="cube-outline" size={13} color="#6B7280" />
                          <Text numberOfLines={1} adjustsFontSizeToFit style={styles.metaText}>Qty: <Text style={styles.metaStrong}>{Number(rfq.targetQuantity || rfq.items?.[0]?.quantity || 0).toLocaleString('en-IN')} {rfq.items?.[0]?.unit || 'pcs'}</Text></Text>
                        </View>
                        <View style={styles.metaDivider} />
                        <View style={styles.metaItem}>
                          <MaterialCommunityIcons name="calendar-month-outline" size={13} color="#6B7280" />
                          <Text numberOfLines={1} adjustsFontSizeToFit style={styles.metaText}>Delivery: <Text style={styles.metaStrong}>{dateLabel(rfq.targetDate)}</Text></Text>
                        </View>
                      </View>
                      <View style={[styles.rfqActions, !canSendQuote && styles.rfqActionsEnd]}>
                        {canSendQuote && (
                          <Pressable style={[styles.rfqActionButton, styles.sendQuoteButton]} onPress={() => openQuote(rfq)}>
                            <MaterialCommunityIcons name="send" size={14} color="#FFFFFF" />
                            <Text numberOfLines={1} adjustsFontSizeToFit style={styles.sendQuoteText}>Send Quote</Text>
                          </Pressable>
                        )}
                        <Pressable
                          style={[styles.rfqActionButton, styles.viewDetailsButton, !canSendQuote && styles.viewDetailsRight]}
                          onPress={() => setSelectedRfq(rfq)}
                        >
                          <Text numberOfLines={1} adjustsFontSizeToFit style={styles.viewDetailsText}>View Details</Text>
                        </Pressable>
                      </View>
                    </View>
                  </View>
                </View>
              );
            })}
          </>
        )}
      </ScrollView>

      <AppBottomNav role="SUPPLIER" activeSection="home" onNavigate={navigate} />

      {menuOpen && (
        <View style={[styles.drawerLayer, { top: 78 + insets.top, bottom: 76 + insets.bottom }]}>
          <View style={styles.drawer}>
            <ScrollView showsVerticalScrollIndicator={false}>
              {menuItems.map((item, index) => (
                <Pressable key={item.label} style={[styles.drawerItem, index === 0 && styles.drawerItemActive]} onPress={() => navigate(item.section)}>
                  <MaterialCommunityIcons name={item.icon as any} size={23} color={index === 0 ? '#FFFFFF' : '#9AA1AA'} />
                  <Text style={[styles.drawerText, index === 0 && styles.drawerTextActive]}>{item.label}</Text>
                </Pressable>
              ))}
            </ScrollView>
          </View>
          <Pressable style={styles.drawerBackdrop} onPress={() => setMenuOpen(false)} />
        </View>
      )}

      <Modal visible={!!selectedRfq && !quoteOpen} transparent animationType="slide" onRequestClose={() => setSelectedRfq(null)}>
        <View style={styles.modalBackdrop}><View style={styles.detailsSheet}>
          <View style={styles.modalHeader}><View style={{ flex: 1 }}><Text style={styles.modalTitle}>{selectedRfq?.title || selectedRfq?.garmentType || 'RFQ Details'}</Text><Text style={styles.modalSub}>Request ID: #{selectedRfq ? rfqCode(selectedRfq.id) : ''} · Created {dateLabel(selectedRfq?.createdAt)}</Text></View><Pressable onPress={() => setSelectedRfq(null)}><MaterialCommunityIcons name="close" size={26} color="#68727F" /></Pressable></View>
          <ScrollView showsVerticalScrollIndicator={false}>
            <View style={styles.detailBanner}><Text style={styles.rfqCode}>#{selectedRfq ? rfqCode(selectedRfq.id) : ''}</Text><Text style={styles.statusText}>{statusFor(selectedRfq || { id: '' }, orgId).label}</Text><Text style={styles.detailCategory}>Category: {selectedRfq?.garmentType || 'Garment'}</Text></View>
            <View style={styles.detailGrid}>
              <View style={styles.detailBox}><Text style={styles.detailLabel}>TARGET QUANTITY</Text><Text style={styles.detailValue}>{Number(selectedRfq?.targetQuantity || 0).toLocaleString('en-IN')} pcs</Text></View>
              <View style={styles.detailBox}><Text style={styles.detailLabel}>TARGET DELIVERY</Text><Text style={styles.detailValue}>{dateLabel(selectedRfq?.targetDate)}</Text></View>
            </View>
            <View style={styles.detailBox}><Text style={styles.detailLabel}>TARGET UNIT PRICE</Text><Text style={styles.detailPrice}>{selectedRfq?.targetPrice ? money(selectedRfq.targetPrice) : 'Competitive bidding'}</Text></View>
            {!!(selectedRfq?.description || selectedRfq?.fabricSpec) && <><Text style={styles.detailHeading}>PRODUCTION SPECIFICATIONS & NOTES</Text><Text style={styles.description}>{[selectedRfq?.fabricSpec, selectedRfq?.description].filter(Boolean).join('\n\n')}</Text></>}
            <Text style={styles.detailHeading}>YOUR SUBMITTED QUOTATION</Text>
            {!getSupplierQuote(selectedRfq, orgId) ? <Text style={styles.description}>You have not submitted a quotation for this request yet.</Text> : [getSupplierQuote(selectedRfq, orgId)!].map(q => <View key={q.id} style={styles.quoteRow}><View><Text style={styles.quoteName}>Your quotation</Text><Text style={styles.quoteMeta}>Lead time: {q.leadTimeDays || '—'} days</Text></View><View><Text style={styles.quoteAmount}>{money(q.totalAmount, q.currency || 'INR')}</Text><Text style={styles.quoteStatus}>{q.status || 'Submitted'}</Text></View></View>)}
          </ScrollView>
          <View style={styles.modalFooter}><Pressable style={styles.closeButton} onPress={() => setSelectedRfq(null)}><Text style={styles.closeText}>Close</Text></Pressable>{selectedRfq?.status === 'OPEN' && !getSupplierQuote(selectedRfq, orgId) && <Pressable style={styles.modalPrimary} onPress={() => { const row = selectedRfq; setSelectedRfq(null); openQuote(row); }}><Text style={styles.modalPrimaryText}>Send Quote</Text></Pressable>}</View>
        </View></View>
      </Modal>

      <Modal visible={quoteOpen} transparent animationType="slide" onRequestClose={() => { setQuoteOpen(false); setSelectedRfq(null); }}>
        <KeyboardAvoidingView style={styles.modalBackdrop} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View style={[styles.formSheet, { paddingBottom: Math.max(insets.bottom, 16) }]}>
            <View style={styles.modalHeader}><Text style={styles.modalTitle}>Submit Quotation</Text><Pressable onPress={() => { setQuoteOpen(false); setSelectedRfq(null); }}><MaterialCommunityIcons name="close" size={26} color="#68727F" /></Pressable></View>
            <ScrollView style={styles.formScroll} contentContainerStyle={styles.formFields} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} bounces={false}>
              <Text style={styles.formHint}>{selectedRfq?.title || 'RFQ'} · {Number(selectedRfq?.targetQuantity || 0).toLocaleString('en-IN')} pcs</Text>
              <Text style={styles.inputLabel}>TOTAL QUOTE AMOUNT (INR)</Text><TextInput accessibilityLabel="Total quote amount in rupees" value={quoteAmount} onChangeText={setQuoteAmount} keyboardType="decimal-pad" placeholder="e.g. 185000" placeholderTextColor={ui.muted} style={styles.input} />
              <Text style={styles.inputLabel}>LEAD TIME (DAYS)</Text><TextInput accessibilityLabel="Lead time in days" value={leadDays} onChangeText={setLeadDays} keyboardType="number-pad" placeholder="e.g. 21" placeholderTextColor={ui.muted} style={styles.input} />
              <Pressable disabled={quoteBusy} style={[styles.modalPrimary, { minHeight: 52, opacity: quoteBusy ? .65 : 1 }]} onPress={() => void submitQuote()}>{quoteBusy ? <ActivityIndicator color="#fff" /> : <Text style={styles.modalPrimaryText}>Submit Quote</Text>}</Pressable>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <Modal visible={catalogOpen} transparent animationType="slide" onRequestClose={() => setCatalogOpen(false)}>
        <KeyboardAvoidingView style={styles.modalBackdrop} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View style={[styles.formSheet, { paddingBottom: Math.max(insets.bottom, 16) }]}>
            <View style={styles.modalHeader}><Text style={styles.modalTitle}>Update Catalogue</Text><Pressable onPress={() => setCatalogOpen(false)}><MaterialCommunityIcons name="close" size={26} color="#68727F" /></Pressable></View>
            <ScrollView style={styles.formScroll} contentContainerStyle={styles.formFields} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} bounces={false}>
              <Text style={styles.formHint}>{catalogItems.length} catalogue item(s) currently listed</Text>
              <Text style={styles.inputLabel}>PRODUCT / ITEM NAME</Text><TextInput accessibilityLabel="Product or item name" value={catalogName} onChangeText={setCatalogName} placeholder="e.g. Cotton T-Shirt" placeholderTextColor={ui.muted} style={styles.input} />
              <Text style={styles.inputLabel}>CATEGORY / ITEM TYPE</Text><TextInput accessibilityLabel="Category or item type" value={catalogType} onChangeText={setCatalogType} placeholder="e.g. T-Shirts" placeholderTextColor={ui.muted} style={styles.input} />
              <Text style={styles.inputLabel}>MINIMUM ORDER QUANTITY (OPTIONAL)</Text><TextInput accessibilityLabel="Minimum order quantity" value={catalogMoq} onChangeText={setCatalogMoq} keyboardType="number-pad" placeholder="e.g. 500" placeholderTextColor={ui.muted} style={styles.input} />
              <Text style={styles.inputLabel}>UNIT PRICE IN INR (OPTIONAL)</Text><TextInput accessibilityLabel="Unit price in rupees" value={catalogPrice} onChangeText={setCatalogPrice} keyboardType="decimal-pad" placeholder="e.g. 185" placeholderTextColor={ui.muted} style={styles.input} />
              <Pressable disabled={catalogBusy} style={[styles.modalPrimary, { minHeight: 52, opacity: catalogBusy ? .65 : 1 }]} onPress={() => void createCatalogItem()}>{catalogBusy ? <ActivityIndicator color="#fff" /> : <Text style={styles.modalPrimaryText}>Add Catalogue Item</Text>}</Pressable>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <Modal visible={rangeOpen} transparent animationType="fade" onRequestClose={() => setRangeOpen(false)}>
        <Pressable style={styles.rangeBackdrop} onPress={() => setRangeOpen(false)}><View style={styles.rangeSheet}><Text style={styles.modalTitle}>Business Overview</Text>{['This Month', 'This Week', 'All Time'].map(option => <Pressable key={option} style={styles.rangeOption} onPress={() => { setRange(option); setRangeOpen(false); }}><Text style={styles.rangeOptionText}>{option}</Text>{range === option && <MaterialCommunityIcons name="check" size={20} color={PURPLE} />}</Pressable>)}</View></Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: BG },
  header: { minHeight: 62, backgroundColor: ui.surface, borderBottomWidth: 1, borderBottomColor: ui.border, paddingHorizontal: 14, paddingBottom: 7, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 5, zIndex: 3 },
  menuButton: { width: 28, alignItems: 'flex-start', justifyContent: 'center' },
  logo: { height: 36, flexShrink: 1 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  headerCircle: { width: 38, height: 38, borderRadius: 19, backgroundColor: ui.accentSoft, alignItems: 'center', justifyContent: 'center' },
  notificationBadge: { position: 'absolute', right: -2, top: -4, minWidth: 21, height: 21, borderRadius: 11, backgroundColor: '#D62828', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4, borderWidth: 1, borderColor: ui.surface },
  notificationBadgeText: { color: ui.surface, fontSize: 10, fontWeight: '700' },
  fullFill: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  content: { paddingHorizontal: 14, paddingTop: 12, paddingBottom: 20, gap: 13, width: '100%', maxWidth: 840, alignSelf: 'center' },
  heroWrap: { gap: 8 },
  hero: { minHeight: 212, borderRadius: 18, paddingHorizontal: 18, paddingVertical: 16, backgroundColor: '#6615E3', flexDirection: 'row', alignItems: 'center', overflow: 'hidden', position: 'relative', shadowColor: '#4B08C6', shadowOpacity: 0.22, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 4 },
  heroRackImage: { position: 'absolute', right: -4, top: 0, bottom: 0, width: '56%', height: '100%' },
  heroCopy: { flex: 1, maxWidth: '58%', zIndex: 2 },
  heroTitle: { color: '#FFFFFF', fontSize: 19, lineHeight: 23, fontWeight: '800', letterSpacing: -0.4 },
  heroSubtitle: { color: 'rgba(255,255,255,0.92)', fontSize: 11.5, lineHeight: 16, marginTop: 6 },
  catalogButton: { alignSelf: 'flex-start', minHeight: 38, paddingHorizontal: 15, borderRadius: 999, backgroundColor: '#FFFFFF', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 12, shadowColor: '#1B0747', shadowOpacity: 0.14, shadowRadius: 4, shadowOffset: { width: 0, height: 2 }, elevation: 2 },
  catalogButtonText: { color: '#141824', fontSize: 12.5, fontWeight: '700' },
  heroDotsRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  heroDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#D5CEE5' },
  heroDotActive: { backgroundColor: PURPLE },
  profileCard: { borderRadius: 16, backgroundColor: ui.surface, borderWidth: 1, borderColor: '#EDE9F5', paddingHorizontal: 14, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', gap: 13, shadowColor: '#2E1A5B', shadowOpacity: 0.05, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 2 },
  progressOuter: { width: 58, height: 58, borderRadius: 29, borderWidth: 5, borderColor: '#E9DFFF', borderTopColor: PURPLE, borderRightColor: PURPLE, borderBottomColor: PURPLE, alignItems: 'center', justifyContent: 'center' },
  progressInner: { width: 46, height: 46, borderRadius: 23, backgroundColor: ui.surface, alignItems: 'center', justifyContent: 'center' },
  progressText: { color: '#141824', fontSize: 14.5, fontWeight: '800' },
  profileTitle: { color: '#141824', fontSize: 15, fontWeight: '800' },
  profileSubtitle: { color: '#5F6775', fontSize: 12, lineHeight: 17, marginTop: 2 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginTop: 2 },
  sectionTitle: { color: '#141824', fontSize: 17, fontWeight: '800' },
  rangeButton: { minHeight: 34, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, borderColor: '#E3E5EC', backgroundColor: ui.surface, flexDirection: 'row', alignItems: 'center', gap: 4 },
  rangeText: { color: '#2E3440', fontSize: 12.5, fontWeight: '700' },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  statCard: { width: '48.3%', minHeight: 74, borderRadius: 16, borderWidth: 1, paddingHorizontal: 11, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 9, shadowColor: '#2E1A5B', shadowOpacity: 0.04, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 1 },
  stat_purple: { backgroundColor: '#F6F1FE', borderColor: '#EDE5FB' },
  stat_amber: { backgroundColor: '#FFFDF3', borderColor: '#F8ECC4' },
  stat_green: { backgroundColor: '#F2FBF5', borderColor: '#D3F0DE' },
  stat_blue: { backgroundColor: '#F2F7FF', borderColor: '#D8E8FC' },
  statIcon_purple: { backgroundColor: '#ECE0FD' },
  statIcon_amber: { backgroundColor: '#FEF3CC' },
  statIcon_green: { backgroundColor: '#DCF6E6' },
  statIcon_blue: { backgroundColor: '#DFECFF' },
  statIcon: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  statValue: { color: '#141824', fontSize: 20, fontWeight: '800', lineHeight: 24 },
  statLabel: { color: '#4B5563', fontSize: 11.5, lineHeight: 15, fontWeight: '500' },
  viewAll: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  viewAllText: { color: PURPLE, fontSize: 13, fontWeight: '700' },
  rfqCard: { backgroundColor: ui.surface, borderRadius: 18, borderWidth: 1, borderColor: '#EAE5F2', padding: 11, shadowColor: '#2E1A5B', shadowOpacity: 0.06, shadowRadius: 10, shadowOffset: { width: 0, height: 3 }, elevation: 2 },
  rfqProductRow: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  rfqProductImage: { width: 126, height: 144, borderRadius: 12, backgroundColor: '#F3F4F6' },
  rfqProductPlaceholder: { width: 126, height: 144, borderRadius: 12, backgroundColor: '#F3F4F6', alignItems: 'center', justifyContent: 'center' },
  rfqProductInfo: { flex: 1, minWidth: 0, justifyContent: 'space-between', gap: 3 },
  rfqActions: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 },
  rfqActionsEnd: { justifyContent: 'flex-end' },
  rfqActionButton: { flex: 1, minHeight: 34, borderRadius: 999, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, paddingHorizontal: 8 },
  viewDetailsButton: { borderWidth: 1.2, borderColor: '#6317E8', backgroundColor: '#FFFFFF' },
  viewDetailsRight: { flex: 0, minWidth: 104, paddingHorizontal: 16 },
  viewDetailsText: { color: PURPLE, fontSize: 11.5, fontWeight: '700' },
  rfqTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  rfqCode: { color: PURPLE, fontSize: 13, fontWeight: '800' },
  statusPill: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3.5 },
  statusText: { fontSize: 11, fontWeight: '700' },
  rfqTitle: { color: '#141824', fontSize: 15, fontWeight: '800', marginTop: 1 },
  buyerText: { color: '#6B7280', fontSize: 11.5 },
  buyerName: { color: '#1F2937', fontWeight: '700' },
  rfqMeta: { paddingVertical: 3, flexDirection: 'row', alignItems: 'center', flexWrap: 'nowrap', gap: 5 },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 3, flexShrink: 1, minWidth: 0 },
  metaDivider: { width: 1, height: 11, backgroundColor: '#E5E7EB' },
  metaText: { color: '#4B5563', fontSize: 10.5, flexShrink: 1 },
  metaStrong: { color: '#141824', fontWeight: '700' },
  detailsButton: { minHeight: 42, borderRadius: 999, borderWidth: 1.3, borderColor: '#6317E8', alignItems: 'center', justifyContent: 'center' },
  detailsButtonText: { color: '#4B5563', fontSize: 13, fontWeight: '700' },
  sendQuoteButton: { backgroundColor: '#5B0EE8', borderColor: '#5B0EE8' },
  sendQuoteText: { color: '#FFFFFF', fontSize: 11.5, fontWeight: '700' },
  secondaryDetails: { alignItems: 'center', paddingVertical: 4 },
  secondaryDetailsText: { color: PURPLE, fontSize: 13, fontWeight: '700' },
  emptyCard: { backgroundColor: ui.surface, borderRadius: 16, borderWidth: 1, borderColor: ui.border, padding: 25, alignItems: 'center', gap: 9 },
  emptyTitle: { color: ui.ink, fontSize: 16, fontWeight: '700' },
  emptyText: { color: ui.muted, fontSize: 13, lineHeight: 20, textAlign: 'center' },
  stateCard: { minHeight: 230, backgroundColor: ui.surface, borderRadius: 16, padding: 24, alignItems: 'center', justifyContent: 'center', gap: 12 },
  stateTitle: { color: ui.ink, fontSize: 17, fontWeight: '700' },
  stateText: { color: ui.muted, fontSize: 13, textAlign: 'center', lineHeight: 20 },
  warningCard: { backgroundColor: '#FFF8E8', borderWidth: 1, borderColor: '#F4D9A3', borderRadius: 16, padding: 13, flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  warningTitle: { color: '#8A5A12', fontSize: 13, fontWeight: '700', marginBottom: 5 },
  warningText: { color: '#8A5A12', fontSize: 13, lineHeight: 18, marginTop: 2 },
  retryButton: { backgroundColor: ui.accentSoft, borderRadius: 12, paddingHorizontal: 19, paddingVertical: 11 },
  retryText: { color: PURPLE, fontSize: 13, fontWeight: '700' },
  bottomNav: { minHeight: 75, backgroundColor: ui.surface, borderTopWidth: 1, borderTopColor: '#E6E8ED', paddingTop: 6, paddingHorizontal: 3, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around' },
  tabItem: { flex: 1, minHeight: 61, borderRadius: 17, alignItems: 'center', justifyContent: 'center', gap: 2, paddingHorizontal: 2 },
  tabActive: { backgroundColor: ui.accentSoft, marginHorizontal: 3 },
  tabLabel: { color: ui.muted, fontSize: 10, fontWeight: '600' },
  tabLabelActive: { color: PURPLE, fontWeight: '700' },
  drawerLayer: { position: 'absolute', left: 0, right: 0, zIndex: 10, flexDirection: 'row' },
  drawer: { width: '66%', maxWidth: 320, backgroundColor: ui.surface, paddingTop: 18, paddingHorizontal: 14, elevation: 0 },
  drawerBackdrop: { flex: 1, backgroundColor: 'rgba(13,10,22,.38)' },
  drawerItem: { minHeight: 52, borderRadius: 13, marginBottom: 4, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 14 },
  drawerItemActive: { backgroundColor: PURPLE },
  drawerText: { color: '#4B515B', fontSize: 15, fontWeight: '600' },
  drawerTextActive: { color: ui.surface, fontWeight: '700' },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(13,10,22,.52)', justifyContent: 'flex-end' },
  detailsSheet: { maxHeight: '92%', backgroundColor: ui.surface, borderTopLeftRadius: 25, borderTopRightRadius: 25, paddingHorizontal: 18, paddingTop: 18, paddingBottom: 25, gap: 13 },
  formSheet: { backgroundColor: ui.surface, borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingHorizontal: 20, paddingTop: 16, paddingBottom: 16, gap: 8, maxHeight: '88%' },
  formScroll: { flexShrink: 1 },
  formFields: { gap: 8, paddingBottom: 4 },
  modalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  modalTitle: { flex: 1, color: ui.ink, fontSize: 21, fontWeight: '700' },
  modalSub: { color: ui.muted, fontSize: 13, lineHeight: 20, marginTop: 4 },
  detailBanner: { backgroundColor: '#F8F4FF', borderWidth: 1, borderColor: '#E9DDFB', borderRadius: 16, padding: 14, gap: 7 },
  detailCategory: { color: '#4B5563', fontSize: 14, fontWeight: '700' },
  detailGrid: { flexDirection: 'row', gap: 10 },
  detailBox: { flex: 1, backgroundColor: '#F8F9FB', borderWidth: 1, borderColor: ui.border, borderRadius: 15, padding: 13, marginTop: 3 },
  detailLabel: { color: ui.muted, fontSize: 12, fontWeight: '700', letterSpacing: .6 },
  detailValue: { color: ui.ink, fontSize: 16, fontWeight: '700', marginTop: 5 },
  detailPrice: { color: PURPLE, fontSize: 17, fontWeight: '700', marginTop: 5 },
  detailHeading: { color: ui.muted, fontSize: 13, fontWeight: '700', letterSpacing: .5, marginTop: 7 },
  description: { color: '#4B5563', fontSize: 14, lineHeight: 21, backgroundColor: '#F8F9FB', borderRadius: 13, padding: 13 },
  quoteRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderWidth: 1, borderColor: ui.border, borderRadius: 14, padding: 13 },
  quoteName: { color: ui.ink, fontSize: 14, fontWeight: '700' },
  quoteMeta: { color: ui.muted, fontSize: 13, marginTop: 5 },
  quoteAmount: { color: PURPLE, fontSize: 15, fontWeight: '700', textAlign: 'right' },
  quoteStatus: { color: '#16804A', fontSize: 12, fontWeight: '700', textAlign: 'right', marginTop: 4 },
  modalFooter: { flexDirection: 'row', gap: 10, paddingTop: 10, borderTopWidth: 1, borderColor: ui.border },
  closeButton: { flex: 1, minHeight: 50, borderRadius: 13, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: ui.border },
  closeText: { color: '#596273', fontSize: 14, fontWeight: '700' },
  modalPrimary: { flex: 1, minHeight: 50, borderRadius: 13, backgroundColor: PURPLE, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14 },
  modalPrimaryText: { color: ui.surface, fontSize: 15, fontWeight: '700' },
  formHint: { color: ui.muted, fontSize: 13, lineHeight: 20 },
  inputLabel: { color: '#596273', fontSize: 12, fontWeight: '700', letterSpacing: .5, marginTop: 5 },
  input: { minHeight: 51, borderWidth: 1, borderColor: '#E1E4EA', borderRadius: 12, paddingHorizontal: 14, fontSize: 15, color: ui.ink, backgroundColor: ui.surface },
  accountMenuRoot: { flex: 1 },
  accountMenuBackdrop: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(15, 23, 42, 0.08)' },
  accountMenu: { position: 'absolute', right: 16, width: '85%', maxWidth: 238, backgroundColor: ui.surface, borderRadius: 20, paddingVertical: 5, paddingHorizontal: 7, elevation: 0, shadowColor: ui.ink, shadowOpacity: 0, shadowRadius: 18, shadowOffset: { width: 0, height: 7 }, borderWidth: 1, borderColor: '#EEF0F4' },
  accountMenuItem: { minHeight: 47, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 10 },
  accountMenuText: { color: '#303846', fontSize: 13, fontWeight: '600' },
  accountMenuLogout: { color: '#DC2626' },
  accountMenuDivider: { height: 1, backgroundColor: '#F0F1F4', marginHorizontal: 8 },
  rangeBackdrop: { flex: 1, backgroundColor: 'rgba(13,10,22,.38)', justifyContent: 'center', padding: 25 },
  rangeSheet: { backgroundColor: ui.surface, borderRadius: 20, padding: 20, gap: 8 },
  rangeOption: { minHeight: 49, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: '#F0F1F3' },
  rangeOptionText: { color: '#3F4854', fontSize: 15, fontWeight: '700' },
});
