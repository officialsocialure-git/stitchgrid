import { ui } from '@/theme/ui';
import { ListSkeleton } from '@/components/Skeleton';
import { AppBottomNav } from '@/components/navigation/AppBottomNav';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator, Alert, Dimensions, Image, ImageBackground, KeyboardAvoidingView, Modal, Platform, Pressable, RefreshControl, Share,
  ScrollView, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as SecureStore from 'expo-secure-store';
import * as FileSystem from 'expo-file-system/legacy';
import * as Location from 'expo-location';
import { apiGet, apiPost, apiRequest } from '@/services/api';
import { AppHeader } from '@/components/layout/AppHeader';
import { useRealtimeRefresh } from '@/hooks/useRealtimeRefresh';
import { resolveOrderImageUrl } from '@/features/buyer/orders/orderService';

const PURPLE = ui.accent;
const LOGO_URI = 'https://stitchgrid-three.vercel.app/stitchgrid-logo-transparent.png';

type Milestone = { id: string; title: string; status: string; dueDate?: string | null; completedAt?: string | null };
type OrderItem = { id: string; name: string; quantity: number; unitPrice?: number | string };
type SamplePaymentInfo = {
  id: string; status: string; sampleName?: string; sampleType?: string;
  parsedMeta?: { samplePrice?: number | string; samplePaymentStatus?: string };
};
type QcReport = { id: string; status: string; totalQuantity: number; inspectedQuantity: number; passedQuantity: number; defectiveQuantity: number; checklist: Record<string, boolean>; photos: string[]; defectivePhotos?: string[] | null; remarks?: string | null; buyerFeedback?: string | null; submittedAt: string };
type Order = {
  id: string; poNumber: string; status: string; totalAmount: number | string; currency?: string; qcNotes?: string | null;
  expectedDate?: string | null; createdAt: string; buyerOrgId: string; supplierOrgId: string;
  buyer?: { id: string; name: string; city?: string | null };
  supplier?: { id: string; name: string; city?: string | null };
  items?: OrderItem[]; quotation?: { rfq?: { id: string; title?: string; sampleImageUrl?: string | null } | null } | null; milestones?: Milestone[]; samples?: { id: string; status: string }[]; qcReports?: QcReport[];
  deliveryAddressStatus?: string;
  trackingNumber?: string | null;
  dispatchDate?: string | null;
  deliveryDate?: string | null;
  buyerReviewSubmitted?: boolean;
  deliveryRecipientName?: string | null; deliveryPhone?: string | null; deliveryAddressLine?: string | null;
  deliveryCity?: string | null; deliveryState?: string | null; deliveryPostalCode?: string | null; deliveryCountry?: string | null;
  deliveryLatitude?: number | null; deliveryLongitude?: number | null;
};
type Membership = { organizationId?: string; organization?: { id?: string }; role?: string };
type PaymentSummary = {
  id: string;
  buyerOrgId: string;
  poNumber?: string;
  supplier?: { name: string };
  paymentPlan?: { totalAmount: number | string; currency: string; milestones: { id: string; title: string; sequence: number; percentage: number | string; amount: number | string; status: string }[] } | null;
  paymentTransactions?: { id: string; amount: number | string; currency: string; status: string; provider: string; paymentMethod?: string | null; createdAt: string; capturedAt?: string | null; refunds?: { id: string; amount: number | string; status: string; reason?: string | null; createdAt: string }[] }[];
};

const money = (value: number | string | null | undefined, currency = 'INR') => {
  const amount = Number(value || 0);
  if (currency === 'INR' && amount >= 100000) return `₹${(amount / 100000).toFixed(2)}L`;
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency, maximumFractionDigits: 0 }).format(amount);
};
const dateLabel = (value?: string | null) => {
  if (!value) return 'Not scheduled';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Not scheduled' : date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};
const progressFor = (status: string) => ({
  PO_CREATED: 10, PENDING_ACCEPTANCE: 10, ACCEPTED: 20, SAMPLE_PENDING: 30,
  SAMPLE_APPROVED: 45, PRODUCTION_STARTED: 65, IN_PRODUCTION: 65,
  QC_PENDING: 80, QC: 80, READY_TO_DISPATCH: 90, DISPATCHED: 95,
  DELIVERED: 100, COMPLETED: 100, CANCELLED: 0,
}[status] ?? 10);
const milestoneFor = (order: Order) => {
  const active = order.milestones?.find(m => m.status === 'IN_PROGRESS');
  if (active?.title) return active.title;
  const status = order.status;
  if (status === 'COMPLETED') return 'Order Fulfilled & Payment Released';
  if (status === 'DELIVERED') return 'Delivered at Buyer Warehouse';
  if (status === 'DISPATCHED') return 'In Transit (Tracking Active)';
  if (status === 'READY_TO_DISPATCH') return 'Packed & Ready for Carrier';
  if (status === 'QC_PENDING' || status === 'QC') return 'Quality Inspection (AQL 2.5)';
  if (status === 'PRODUCTION_STARTED' || status === 'IN_PRODUCTION') return 'Bulk Production Lines Active';
  if (status === 'SAMPLE_APPROVED') return 'Pre-Production Sample Approved';
  if (status === 'SAMPLE_PENDING') return 'PP Sample in Review';
  if (status === 'ACCEPTED') return 'Order Accepted by Factory';
  if (status === 'CANCELLED') return 'Order Cancelled';
  return 'Purchase Order Generated';
};
const statusLabel = (status: string) => status.replaceAll('_', ' ');
const statusColor = (status: string) => status === 'COMPLETED' || status === 'DELIVERED'
  ? { bg: '#F1E6FF', fg: '#5B13B8' }
  : status === 'CANCELLED' ? { bg: '#FEECEC', fg: '#B42318' }
    : { bg: '#F1E6FF', fg: '#5B13B8' };

type OrderFilterKey =
  | 'ALL'
  | 'TO_PAY'
  | 'TO_SHIP'
  | 'TO_RECEIVE'
  | 'TO_REVIEW'
  | 'REFUND'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'CANCELLED';

const VALID_FILTERS = new Set<OrderFilterKey>([
  'ALL',
  'TO_PAY',
  'TO_SHIP',
  'TO_RECEIVE',
  'TO_REVIEW',
  'REFUND',
  'IN_PROGRESS',
  'COMPLETED',
  'CANCELLED',
]);

export default function BuyerMyOrdersScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ filter?: string }>();
  const insets = useSafeAreaInsets();
  const [orders, setOrders] = useState<Order[]>([]);
  const [orderFilter, setOrderFilter] = useState<OrderFilterKey>(() => {
    const requested = typeof params.filter === 'string' ? params.filter.toUpperCase() : '';
    return VALID_FILTERS.has(requested as OrderFilterKey)
      ? (requested as OrderFilterKey)
      : 'ALL';
  });

  useEffect(() => {
    const requested = typeof params.filter === 'string' ? params.filter.toUpperCase() : '';
    if (requested && VALID_FILTERS.has(requested as OrderFilterKey)) {
      setOrderFilter(requested as OrderFilterKey);
    }
  }, [params.filter]);
  const [membership, setMembership] = useState<Membership | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [headerHeight, setHeaderHeight] = useState(0);
  const [bottomHeight, setBottomHeight] = useState(0);
  const [milestoneOrder, setMilestoneOrder] = useState<Order | null>(null);
  const [reviewOrder, setReviewOrder] = useState<Order | null>(null);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [reviewBusy, setReviewBusy] = useState(false);
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);
  const [reviewedOrderIds, setReviewedOrderIds] = useState<string[]>([]);
  const [paymentSummaries, setPaymentSummaries] = useState<Record<string, PaymentSummary>>({});
  const [orderSearch, setOrderSearch] = useState('');
  const [refundFilter, setRefundFilter] = useState<'ALL' | 'REQUESTED' | 'PROCESSING' | 'COMPLETED'>('ALL');
  const [paymentFilter, setPaymentFilter] = useState<'ALL' | 'SAMPLE' | 'PRODUCTION' | 'FINAL'>('ALL');
  const [reviewFilter, setReviewFilter] = useState<'PENDING' | 'REVIEWED'>('PENDING');
  const [samplesByOrder, setSamplesByOrder] = useState<Record<string, SamplePaymentInfo[]>>({});
  const [samplePaymentOpen, setSamplePaymentOpen] = useState<{ order: Order; sample: SamplePaymentInfo } | null>(null);
  const [samplePaymentBusy, setSamplePaymentBusy] = useState(false);
  const [qcReviewOrder, setQcReviewOrder] = useState<Order | null>(null);
  const [qcFeedback, setQcFeedback] = useState('');
  const [qcPhotoViewerOpen, setQcPhotoViewerOpen] = useState(false);
  const [qcViewerPhotos, setQcViewerPhotos] = useState<string[]>([]);
  const [qcViewerIndex, setQcViewerIndex] = useState(0);
  const [deliveryAddressOrder, setDeliveryAddressOrder] = useState<Order | null>(null);
  const [deliveryAddressBusy, setDeliveryAddressBusy] = useState(false);
  const [deliveryForm, setDeliveryForm] = useState({ recipientName: '', phone: '', addressLine: '', city: '', state: '', postalCode: '', country: 'India' });
  const [deliveryCoordinates, setDeliveryCoordinates] = useState<{ latitude: number; longitude: number } | null>(null);
  const qcViewerWidth = Dimensions.get('window').width;


  const loadOrders = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    setError('');
    try {
      const raw = await SecureStore.getItemAsync('sg_membership');
      const member = raw ? JSON.parse(raw) as Membership : null;
      setMembership(member);
      const orgId = member?.organizationId || member?.organization?.id;
      if (!orgId) throw new Error('Buyer organization membership was not found. Please sign in again.');
      const [data, sampleData] = await Promise.all([apiGet<Order[]>('/purchase-orders'), apiGet<SamplePaymentInfo[]>('/samples').catch(() => [] as SamplePaymentInfo[])]);
      const list = Array.isArray(data) ? data : [];
      // The shared endpoint returns orders for every active organization membership.
      // My Orders must show only POs where the signed-in organization is the buyer.
      const buyerOrders = list.filter(order => order.buyerOrgId === orgId);
      setOrders(buyerOrders);
      setReviewedOrderIds(buyerOrders.filter(order => order.buyerReviewSubmitted).map(order => order.id));
      const sampleMap: Record<string, SamplePaymentInfo[]> = {};
      (Array.isArray(sampleData) ? sampleData : []).forEach(sample => {
        const sampleOrderId = (sample as SamplePaymentInfo & { purchaseOrderId?: string }).purchaseOrderId;
        if (sampleOrderId) sampleMap[sampleOrderId] = [...(sampleMap[sampleOrderId] || []), sample];
      });
      setSamplesByOrder(sampleMap);
      try {
        let paymentDashboard = await apiGet<{ orders: PaymentSummary[] }>('/payments/dashboard');
        let paymentOrders = (paymentDashboard.orders || []).filter(order => order.buyerOrgId === orgId);
        const missingPlans = paymentOrders.filter(order => !order.paymentPlan);
        await Promise.all(missingPlans.map(order => apiPost(`/payments/orders/${order.id}/plan`, {})));
        if (missingPlans.length) {
          paymentDashboard = await apiGet<{ orders: PaymentSummary[] }>('/payments/dashboard');
          paymentOrders = (paymentDashboard.orders || []).filter(order => order.buyerOrgId === orgId);
        }
        setPaymentSummaries(Object.fromEntries(paymentOrders.map(order => [order.id, order])));
      } catch {
        // Keep order tracking available if payment services are temporarily unavailable.
        setPaymentSummaries({});
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load your purchase orders.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadOrders();
    const interval = setInterval(() => { void loadOrders(true); }, 60000);
    return () => clearInterval(interval);
  }, [loadOrders]);

  useRealtimeRefresh(loadOrders, ['*']);

  const visibleOrders = orders.filter(order => {
    const payment = paymentSummaries[order.id];
    const dueMilestones = payment?.paymentPlan?.milestones || [];
    const dueSamples = (samplesByOrder[order.id] || []).some(sample => Number(sample.parsedMeta?.samplePrice || 0) > 0 && !['PAID', 'COMPLETED'].includes(String(sample.parsedMeta?.samplePaymentStatus || sample.status).toUpperCase()));
    const hasDuePayment = dueMilestones.some(m => m.status === 'DUE') || dueSamples;
    const refunds = (payment?.paymentTransactions || []).flatMap(transaction => transaction.refunds || []);
    const hasRefund = (payment?.paymentTransactions || []).some(transaction => transaction.status === 'PAID' || (transaction.refunds || []).length > 0);
    if (orderFilter === 'TO_PAY') {
      if (paymentFilter === 'SAMPLE') return dueSamples;
      if (paymentFilter === 'PRODUCTION') return dueMilestones.some(m => m.status === 'DUE' && /production/i.test(m.title));
      if (paymentFilter === 'FINAL') return dueMilestones.some(m => m.status === 'DUE' && /final/i.test(m.title));
      return hasDuePayment;
    }
    if (orderFilter === 'TO_SHIP') return order.status === 'READY_TO_DISPATCH' && order.deliveryAddressStatus === 'CONFIRMED';
    if (orderFilter === 'TO_RECEIVE') return order.status === 'DISPATCHED';
    if (orderFilter === 'TO_REVIEW') return ['DELIVERED', 'COMPLETED'].includes(order.status) && (reviewFilter === 'REVIEWED' ? reviewedOrderIds.includes(order.id) : !reviewedOrderIds.includes(order.id));
    if (orderFilter === 'REFUND') return refundFilter === 'ALL' ? hasRefund : refunds.some(refund => refundFilter === 'COMPLETED' ? ['PROCESSED', 'COMPLETED'].includes(refund.status) : refund.status === refundFilter);
    if (orderFilter === 'COMPLETED') return ['COMPLETED', 'DELIVERED'].includes(order.status);
    if (orderFilter === 'CANCELLED') return order.status === 'CANCELLED';
    if (orderFilter === 'IN_PROGRESS') return !['COMPLETED', 'DELIVERED', 'CANCELLED'].includes(order.status);
    return true;
  }).filter(order => {
    const query = orderSearch.trim().toLowerCase();
    if (!query) return true;
    return [order.poNumber, order.supplier?.name, ...(order.items || []).map(item => item.name)].some(value => String(value || '').toLowerCase().includes(query));
  });

  const navigate = (section: string) => {
    setDrawerOpen(false);
    if (section === 'home') router.replace('/workspace?role=BUYER' as any);
    else router.replace({ pathname: '/buyer/[section]', params: { section } } as any);
  };

  const captureDeliveryLocation = async () => {
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (!permission.granted) { Alert.alert('Location permission needed', 'Allow location access to attach an optional map pin. You can still submit the postal address without it.'); return; }
      const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      setDeliveryCoordinates({ latitude: position.coords.latitude, longitude: position.coords.longitude });
    } catch (e) { Alert.alert('Unable to get location', e instanceof Error ? e.message : 'Please try again.'); }
  };

  const submitDeliveryAddress = async () => {
    if (!deliveryAddressOrder) return;
    const required = Object.values(deliveryForm).every(value => value.trim().length > 0);
    if (!required) { Alert.alert('Missing details', 'Please complete all required delivery address fields.'); return; }
    try {
      setDeliveryAddressBusy(true);
      await apiRequest(`/purchase-orders/${deliveryAddressOrder.id}/delivery-address`, { method: 'PUT', body: { ...deliveryForm, ...(deliveryCoordinates || {}) } });
      setDeliveryAddressOrder(null);
      setDeliveryForm({ recipientName: '', phone: '', addressLine: '', city: '', state: '', postalCode: '', country: 'India' });
      await loadOrders(true);
      Alert.alert('Address submitted', 'Your supplier has received the delivery address and can now dispatch the order.');
    } catch (e) {
      Alert.alert('Unable to submit address', e instanceof Error ? e.message : 'Please try again.');
    } finally { setDeliveryAddressBusy(false); }
  };

  const updateOrderStatus = async (order: Order, status: string) => {
    const label = status === 'SAMPLE_APPROVED' ? 'approve the pre-production sample' :
      status === 'DELIVERED' ? 'confirm delivery received' : 'mark the order completed';
    Alert.alert('Confirm order update', `Are you sure you want to ${label}?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Confirm', onPress: async () => {
          try {
            setUpdatingOrderId(order.id);
            await apiRequest(`/purchase-orders/${order.id}/status`, { method: 'PATCH', body: { status, note: `Buyer updated order status to ${status}` } });
            await loadOrders(true);
          } catch (e) {
            Alert.alert('Unable to update order', e instanceof Error ? e.message : 'Please try again.');
          } finally {
            setUpdatingOrderId(null);
          }
        }
      },
    ]);
  };

  const openQcPhotoViewer = (photos: string[], index: number) => {
    if (!photos.length) return;
    setQcViewerPhotos(photos);
    setQcViewerIndex(index);
    setQcPhotoViewerOpen(true);
  };

  const downloadQcPhoto = async () => {
    const sourceUrl = qcViewerPhotos[qcViewerIndex];
    if (!sourceUrl) return;
    const cleanUrl = sourceUrl.split('?')[0];
    const extension = cleanUrl.split('.').pop()?.toLowerCase();
    const safeExtension = extension && ['jpg', 'jpeg', 'png', 'webp'].includes(extension) ? extension : 'jpg';
    const mimeType = safeExtension === 'png' ? 'image/png' : safeExtension === 'webp' ? 'image/webp' : 'image/jpeg';
    const filename = `stitchgrid-qc-inspection-${qcViewerIndex + 1}.${safeExtension}`;
    try {
      if (!FileSystem.cacheDirectory) throw new Error('Photo storage is unavailable on this device.');
      const downloaded = await FileSystem.downloadAsync(sourceUrl, `${FileSystem.cacheDirectory}${filename}`);
      if (Platform.OS === 'android' && FileSystem.StorageAccessFramework) {
        const permission = await FileSystem.StorageAccessFramework.requestDirectoryPermissionsAsync();
        if (!permission.granted) return;
        const base64 = await FileSystem.readAsStringAsync(downloaded.uri, { encoding: FileSystem.EncodingType.Base64 });
        const destination = await FileSystem.StorageAccessFramework.createFileAsync(permission.directoryUri, filename, mimeType);
        await FileSystem.writeAsStringAsync(destination, base64, { encoding: FileSystem.EncodingType.Base64 });
        Alert.alert('Photo downloaded', 'The QC inspection photo has been saved to your selected folder.');
      } else {
        await Share.share({ url: downloaded.uri, message: filename });
      }
    } catch (error) {
      Alert.alert('Download failed', error instanceof Error ? error.message : 'Unable to download this QC photo.');
    }
  };

  const reviewQualityCheck = async (decision: 'APPROVE' | 'REJECT') => {
    if (!qcReviewOrder) return;
    if (decision === 'REJECT' && qcFeedback.trim().length < 5) {
      Alert.alert('Reason required', 'Please explain the QC issue in at least 5 characters.');
      return;
    }
    const order = qcReviewOrder;
    try {
      setUpdatingOrderId(order.id);
      const report = order.qcReports?.find(item => item.status === 'SUBMITTED');
      if (!report) throw new Error('The supplier QC report could not be found. Please refresh the order and try again.');
      await apiRequest(`/quality-checks/${report.id}/review`, {
        method: 'PATCH',
        body: { decision: decision === 'APPROVE' ? 'APPROVE' : 'RECHECK', feedback: qcFeedback.trim() || undefined },
      });
      setQcReviewOrder(null);
      setQcFeedback('');
      await loadOrders(true);
      Alert.alert(decision === 'APPROVE' ? 'Quality check approved' : 'Recheck requested',
        decision === 'APPROVE' ? 'Supplier can now proceed to dispatch.' : 'Supplier has been asked to correct the QC issues and resubmit for buyer review.');
    } catch (e) {
      Alert.alert('Unable to update quality check', e instanceof Error ? e.message : 'Please try again.');
    } finally {
      setUpdatingOrderId(null);
    }
  };

  const runSamplePayment = async (outcome: 'SUCCESS' | 'FAILED' | 'PENDING') => {
    if (!samplePaymentOpen) return;
    try {
      setSamplePaymentBusy(true);
      const result = await apiPost<{ message?: string }>(`/payments/samples/${samplePaymentOpen.sample.id}/test-payment`, { outcome });
      setSamplePaymentOpen(null);
      await loadOrders(true);
      Alert.alert(
        outcome === 'SUCCESS' ? 'Sample payment successful' : outcome === 'FAILED' ? 'Sample payment failed' : 'Sample payment pending',
        result?.message || 'This is a simulated test payment. No real money was collected.',
      );
    } catch (e) {
      Alert.alert('Sample payment could not be completed', e instanceof Error ? e.message : 'Please try again.');
    } finally {
      setSamplePaymentBusy(false);
    }
  };

  const submitReview = async () => {
    if (!reviewOrder || !membership) return;
    const orgId = membership.organizationId || membership.organization?.id;
    if (!orgId) {
      Alert.alert('Organization not found', 'Please sign in again and retry.');
      return;
    }
    try {
      setReviewBusy(true);
      await apiPost(`/orders/${reviewOrder.id}/reviews`, {
        reviewerOrgId: orgId,
        rating,
        ...(comment.trim() ? { comment: comment.trim() } : {}),
      });
      setReviewedOrderIds(ids => [...ids, reviewOrder.id]);
      setReviewOrder(null);
      setComment('');
      setRating(5);
      Alert.alert('Review submitted', 'Thank you for reviewing your supplier.');
    } catch (e) {
      Alert.alert('Unable to submit review', e instanceof Error ? e.message : 'Please try again.');
    } finally {
      setReviewBusy(false);
    }
  };

  return (
    <View style={styles.screen}>
      <AppHeader
        role="BUYER"
        activeSection="orders"
        onLayout={e => setHeaderHeight(e.nativeEvent.layout.height)}
      />

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void loadOrders(true); }} tintColor={PURPLE} />}
      >
        <ImageBackground source={require('../../../../assets/images/order-banner.png')} style={styles.ordersHero} imageStyle={styles.ordersHeroBackground} resizeMode="cover">
          <View style={styles.ordersHeroInner}>
            <View style={styles.ordersHeroCopy}>
              <Text style={styles.ordersHeroTitle}>Manage Your Purchase Orders</Text>
              <Text style={styles.ordersHeroDescription}>Create, track and manage all your production orders in one place.</Text>
              <Pressable style={styles.ordersHeroButton} onPress={() => navigate('requests')}><MaterialCommunityIcons name="plus" size={25} color="#FFFFFF" /><Text style={styles.ordersHeroButtonText}>New PO</Text></Pressable>
            </View>
          </View>
        </ImageBackground>
        <View>
        <Text style={styles.pageTitle}>{({ ALL: 'My Orders', TO_PAY: 'To Pay', TO_SHIP: 'To Ship', TO_RECEIVE: 'To Receive', TO_REVIEW: 'To Review', REFUND: 'Refunds', IN_PROGRESS: 'In Progress', COMPLETED: 'Completed', CANCELLED: 'Cancelled' } as Record<OrderFilterKey, string>)[orderFilter]}</Text>
        {orders.length > 0 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.orderFilters}>
            {([
              { key: 'ALL', label: 'All Orders', icon: 'layers-outline' },
              { key: 'TO_PAY', label: 'To Pay', icon: 'credit-card-outline' },
              { key: 'TO_SHIP', label: 'To Ship', icon: 'cube-outline' },
              { key: 'TO_RECEIVE', label: 'To Receive', icon: 'truck-outline' },
              { key: 'TO_REVIEW', label: 'To Review', icon: 'check-circle-outline' },
              { key: 'REFUND', label: 'Refund', icon: 'cached' },
              { key: 'IN_PROGRESS', label: 'In Progress', icon: 'clock-outline' },
              { key: 'COMPLETED', label: 'Completed', icon: 'check-circle-outline' },
              { key: 'CANCELLED', label: 'Cancelled', icon: 'close-circle-outline' },
            ] as const).map(filter => (
              <Pressable key={filter.key} onPress={() => setOrderFilter(filter.key)} style={[styles.orderFilterChip, orderFilter === filter.key && styles.orderFilterChipActive]}>
                <Text style={[styles.orderFilterText, orderFilter === filter.key && styles.orderFilterTextActive]}>{filter.label}</Text>
              </Pressable>
            ))}
          </ScrollView>
        )}
        {orderFilter !== 'ALL' && orderFilter !== 'IN_PROGRESS' && orderFilter !== 'COMPLETED' && orderFilter !== 'CANCELLED' && (
          <View style={{ gap: 10, marginTop: 10 }}>
            <View style={styles.searchBox}>
              <MaterialCommunityIcons name="magnify" size={19} color="#7A8190" />
              <TextInput value={orderSearch} onChangeText={setOrderSearch} placeholder="Search by Order ID, Supplier..." placeholderTextColor="#9299A3" style={styles.searchInput} returnKeyType="search" />
              {!!orderSearch && <Pressable onPress={() => setOrderSearch('')}><MaterialCommunityIcons name="close-circle" size={18} color="#8A8F98" /></Pressable>}
            </View>
            {orderFilter === 'TO_PAY' && <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.orderFilters}>{([{key:'ALL',label:'All'},{key:'SAMPLE',label:'Sample'},{key:'PRODUCTION',label:'Production'},{key:'FINAL',label:'Final'}] as const).map(item => <Pressable key={item.key} onPress={() => setPaymentFilter(item.key)} style={[styles.orderFilterChip, paymentFilter === item.key && styles.orderFilterChipActive]}><Text style={[styles.orderFilterText, paymentFilter === item.key && styles.orderFilterTextActive]}>{item.label}</Text></Pressable>)}</ScrollView>}
            {orderFilter === 'TO_REVIEW' && <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.orderFilters}>{([{key:'PENDING',label:'Pending Review'},{key:'REVIEWED',label:'Reviewed'}] as const).map(item => <Pressable key={item.key} onPress={() => setReviewFilter(item.key)} style={[styles.orderFilterChip, reviewFilter === item.key && styles.orderFilterChipActive]}><Text style={[styles.orderFilterText, reviewFilter === item.key && styles.orderFilterTextActive]}>{item.label}</Text></Pressable>)}</ScrollView>}
            {orderFilter === 'TO_RECEIVE' && <View style={styles.sectionNotice}><MaterialCommunityIcons name="bell-ring-outline" size={16} color={PURPLE}/><Text style={styles.sectionNoticeText}>Shipment updates refresh automatically when new order events arrive. You can also pull down to refresh.</Text></View>}
            {orderFilter === 'REFUND' && <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.orderFilters}>{([{key:'ALL',label:'All'},{key:'REQUESTED',label:'Requested'},{key:'PROCESSING',label:'Processing'},{key:'COMPLETED',label:'Completed'}] as const).map(item => <Pressable key={item.key} onPress={() => setRefundFilter(item.key)} style={[styles.orderFilterChip, refundFilter === item.key && styles.orderFilterChipActive]}><Text style={[styles.orderFilterText, refundFilter === item.key && styles.orderFilterTextActive]}>{item.label}</Text></Pressable>)}</ScrollView>}
          </View>
        )}
        </View>

        <View style={styles.topDivider} />

        {loading ? (
          <ListSkeleton count={3} variant="stacked" />
        ) : error ? (
          <View style={styles.stateCard}>
            <MaterialCommunityIcons name="cloud-alert-outline" size={30} color="#8B929C" />
            <Text style={styles.stateTitle}>Couldn't load orders</Text>
            <Text style={styles.stateText}>{error}</Text>
            <Pressable style={styles.retryButton} onPress={() => void loadOrders()}><Text style={styles.retryText}>Try Again</Text></Pressable>
          </View>
        ) : orders.length === 0 ? (
          <View style={styles.stateCard}>
            <MaterialCommunityIcons name="archive-outline" size={34} color="#A0A6B0" />
            <Text style={styles.stateTitle}>No purchase orders found</Text>
            <Text style={styles.stateText}>Accept a supplier quotation from My Offers to issue your first purchase order.</Text>
            <Pressable style={styles.emptyButton} onPress={() => navigate('offers')}><Text style={styles.emptyButtonText}>View My Offers</Text></Pressable>
          </View>
        ) : (
          visibleOrders.length === 0 ? (
            <View style={styles.stateCard}>
              <MaterialCommunityIcons name="filter-off-outline" size={30} color="#A0A6B0" />
              <Text style={styles.stateTitle}>No orders in this category</Text>
              <Text style={styles.stateText}>Try another order filter to see your purchase orders.</Text>
              {orderFilter === 'REFUND' || orderFilter === 'TO_PAY' ? (
                <Pressable
                  style={styles.emptyButton}
                  onPress={() => navigate(orderFilter === 'REFUND' ? 'payment-history' : 'payments')}
                >
                  <Text style={styles.emptyButtonText}>
                    {orderFilter === 'REFUND' ? 'View Payment & Refund History' : 'Open Milestone Payments'}
                  </Text>
                </Pressable>
              ) : null}
            </View>
          ) : visibleOrders.map(order => {
            const progress = progressFor(order.status);
            const currentMilestone = milestoneFor(order);
            const color = statusColor(order.status);
            const itemText = order.items?.length
              ? order.items.map(item => `${Number(item.quantity || 0).toLocaleString('en-IN')} pcs ${item.name}`).join(', ')
              : 'Garment Production Order';
            const buyerName = order.buyer?.name || 'Your Organization';
            const canReview = ['DELIVERED', 'COMPLETED'].includes(order.status) && !reviewedOrderIds.includes(order.id);
            const paymentSummary = paymentSummaries[order.id];
            const paymentPlan = paymentSummary?.paymentPlan;
            const paymentMilestones = [...(paymentPlan?.milestones || [])].sort((a, b) => a.sequence - b.sequence);
            const paymentPaid = paymentMilestones.filter(item => ['PAID', 'RELEASED'].includes(item.status)).reduce((sum, item) => sum + Number(item.amount || 0), 0);
            const paymentTotal = Number(paymentPlan?.totalAmount || order.totalAmount || 0);
            const orderRefunds = (paymentSummary?.paymentTransactions || []).flatMap(transaction => (transaction.refunds || []).map(refund => ({ ...refund, transaction, currency: transaction.currency }))).filter(refund => refundFilter === 'ALL' || (refundFilter === 'COMPLETED' ? ['PROCESSED', 'COMPLETED'].includes(refund.status) : refund.status === refundFilter));
            const paymentPercent = paymentTotal > 0 ? Math.min(100, Math.round(paymentPaid / paymentTotal * 100)) : 0;
            const paidCount = paymentMilestones.filter(item => ['PAID', 'RELEASED'].includes(item.status)).length;
            const pendingPaymentCount = paymentMilestones.filter(item => item.status === 'DUE').length;
            const orderPendingSampleCount = (samplesByOrder[order.id] || []).filter(sample => String((sample as any).status).toUpperCase() === 'DISPATCHED').length;
            return (
              <View key={order.id} style={styles.orderCard}>
                {orderFilter === 'TO_PAY' && <View style={styles.sectionNotice}><MaterialCommunityIcons name="wallet-outline" size={17} color={PURPLE}/><Text style={styles.sectionNoticeText}>Pending payments for this purchase order. Only payments marked Due can be paid.</Text></View>}
                {orderFilter === 'TO_SHIP' && <View style={styles.sectionNotice}><MaterialCommunityIcons name="map-marker-check-outline" size={17} color="#087653"/><Text style={styles.sectionNoticeText}>Delivery address confirmed. This order is ready for supplier dispatch.</Text></View>}
                {orderFilter === 'TO_RECEIVE' && <View style={styles.sectionNotice}><MaterialCommunityIcons name="truck-fast-outline" size={17} color={PURPLE}/><Text style={styles.sectionNoticeText}>Shipment dispatched{order.trackingNumber ? ` · Tracking: ${order.trackingNumber}` : ''}{order.dispatchDate ? ` · ${dateLabel(order.dispatchDate)}` : ''}. Confirm receipt only after goods arrive.</Text></View>}
                <View style={styles.orderProductRow}>
                  {order.quotation?.rfq?.sampleImageUrl ? <Image source={{ uri: resolveOrderImageUrl(order.quotation.rfq.sampleImageUrl) }} style={styles.orderProductImage} resizeMode="contain" /> : <View style={styles.orderProductPlaceholder}><MaterialCommunityIcons name="tshirt-crew-outline" size={34} color="#A78ACD" /></View>}
                  <View style={styles.orderProductInfo}>
                <View style={styles.orderMeta}>
                  <Text style={styles.poNumber}>{order.poNumber}</Text>
                  <View style={[styles.statusPill, { backgroundColor: color.bg }]}><Text style={[styles.statusText, { color: color.fg }]}>{statusLabel(order.status)}</Text></View>
                </View>
                <Text style={styles.orderTitle}>{itemText}</Text>
                <Text style={styles.buyerLine}>Buyer: <Text style={styles.buyerName}>{buyerName}</Text></Text>
                  </View>
                </View>
                <View style={styles.amountRow}>
                  <Text style={styles.amount}>{money(order.totalAmount, order.currency)}</Text>
                  <Text style={styles.targetDate}>Target: {dateLabel(order.expectedDate)}</Text>
                </View>
                <View style={styles.progressPanel}>
                  <View style={styles.progressTextRow}>
                    <Text style={styles.currentMilestone}>{currentMilestone}</Text>
                    <Text style={styles.progressPercent}>{progress}%{'\n'}{progress === 100 ? 'Completed' : order.status === 'CANCELLED' ? 'Cancelled' : 'In Progress'}</Text>
                  </View>
                  <View style={styles.progressTrack}><View style={[styles.progressFill, { width: `${progress}%` }]} /></View>
                {!!paymentMilestones.length && (
                    <View style={styles.paymentProgressPanel}>
                      <View style={styles.paymentProgressHeader}>
                        <Text style={styles.paymentProgressTitle}>Payment Milestones</Text>
                        <Text style={styles.paymentProgressCount}>{paidCount} of {paymentMilestones.length} paid</Text>
                      </View>
                      <View style={styles.paymentSegments}>
                        {paymentMilestones.map(item => <View key={item.id} style={[styles.paymentSegment, ['PAID', 'RELEASED'].includes(item.status) && styles.paymentSegmentPaid]} />)}
                      </View>
                      <View style={styles.paymentProgressFooter}>
                        <View><Text style={styles.paymentCaption}>Verified payment</Text><Text style={styles.paymentValue}>{money(paymentPaid, paymentPlan?.currency || order.currency)}</Text></View>
                        <View style={{ alignItems: 'flex-end' }}><Text style={styles.paymentCaption}>Payment progress</Text><Text style={styles.paymentValue}>{paymentPercent}%</Text></View>
                      </View>
                      <Pressable style={styles.paymentDetailsButton} onPress={() => router.push({ pathname: '/buyer/[section]', params: { section: 'payments', orderId: order.id } } as any)}>
                        <MaterialCommunityIcons name="wallet-outline" size={18} color={PURPLE} />
                        <Text style={styles.paymentDetailsText}>View {paymentMilestones.length} payment milestones</Text>
                        <MaterialCommunityIcons name="chevron-right" size={20} color={PURPLE} />
                      </Pressable>
                    </View>
                  )}
                </View>
                {updatingOrderId === order.id ? (
                  <View style={styles.inlineStatus}><ActivityIndicator color={PURPLE} /><Text style={styles.inlineStatusText}>Updating order...</Text></View>
                ) : order.status === 'PO_CREATED' || order.status === 'PENDING_ACCEPTANCE' ? (
                  <View style={[styles.inlineStatus, { backgroundColor: '#FFF7E8', borderColor: '#F4D79B' }]}><MaterialCommunityIcons name="sync" size={17} color="#A66A00" /><Text style={[styles.inlineStatusText, { color: '#8A5700' }]}>PO Issued • Awaiting Factory Order Acceptance</Text></View>
                ) : order.status === 'ACCEPTED' ? (
                  <View style={[styles.inlineStatus, { backgroundColor: '#E9FBF2', borderColor: '#B7EED4' }]}><MaterialCommunityIcons name="check-circle" size={17} color="#087653" /><Text style={[styles.inlineStatusText, { color: '#087653' }]}>Order Accepted by Supplier • PP Sample in Progress</Text></View>
                ) : order.status === 'SAMPLE_PENDING' ? (
                  <Pressable style={styles.buyerActionButton} onPress={() => updateOrderStatus(order, 'SAMPLE_APPROVED')}><MaterialCommunityIcons name="check-circle" size={19} color="#fff" /><Text style={styles.buyerActionText}>Approve PP Sample</Text></Pressable>
                ) : order.status === 'QC_PENDING' || order.status === 'QC' ? (
                  <Pressable style={styles.buyerActionButton} onPress={() => { setQcReviewOrder(order); setQcFeedback(''); }}>
                    <MaterialCommunityIcons name="clipboard-check-outline" size={19} color="#fff" />
                    <Text style={styles.buyerActionText}>Review Quality Check</Text>
                  </Pressable>
                ) : order.status === 'READY_TO_DISPATCH' && order.deliveryAddressStatus === 'REQUESTED' ? (
                  <Pressable style={styles.buyerActionButton} onPress={() => { setDeliveryForm({ recipientName: '', phone: '', addressLine: '', city: '', state: '', postalCode: '', country: 'India' }); setDeliveryCoordinates(null); setDeliveryAddressOrder(order); }}><MaterialCommunityIcons name="map-marker-plus" size={19} color="#fff" /><Text style={styles.buyerActionText}>Provide Delivery Address</Text></Pressable>
                ) : order.status === 'READY_TO_DISPATCH' && order.deliveryAddressStatus === 'CONFIRMED' ? (
                  <View style={{ gap: 7 }}>
                    <View style={[styles.inlineStatus, { backgroundColor: '#E9FBF2', borderColor: '#B7EED4', marginBottom: 0 }]}><MaterialCommunityIcons name="map-marker-check" size={18} color="#087653" /><Text style={[styles.inlineStatusText, { color: '#087653' }]}>Delivery Address Submitted to Supplier</Text></View>
                    <Pressable style={[styles.buyerActionButton, { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: PURPLE }]} onPress={() => { setDeliveryForm({ recipientName: order.deliveryRecipientName || '', phone: order.deliveryPhone || '', addressLine: order.deliveryAddressLine || '', city: order.deliveryCity || '', state: order.deliveryState || '', postalCode: order.deliveryPostalCode || '', country: order.deliveryCountry || 'India' }); setDeliveryCoordinates(order.deliveryLatitude != null && order.deliveryLongitude != null ? { latitude: order.deliveryLatitude, longitude: order.deliveryLongitude } : null); setDeliveryAddressOrder(order); }}><MaterialCommunityIcons name="pencil-outline" size={18} color={PURPLE} /><Text style={[styles.buyerActionText, { color: PURPLE }]}>View / Edit Delivery Address</Text></Pressable>
                  </View>
                ) : order.status === 'DISPATCHED' ? (
                  <Pressable style={styles.buyerActionButton} onPress={() => updateOrderStatus(order, 'DELIVERED')}><MaterialCommunityIcons name="package-variant-closed-check" size={19} color="#fff" /><Text style={styles.buyerActionText}>Confirm Delivery Received</Text></Pressable>
                ) : order.status === 'DELIVERED' ? (
                  <Pressable style={styles.buyerActionButton} onPress={() => updateOrderStatus(order, 'COMPLETED')}><MaterialCommunityIcons name="cash-check" size={19} color="#fff" /><Text style={styles.buyerActionText}>Release Payment & Complete</Text></Pressable>
                ) : null}
                {orderFilter === 'TO_PAY' && pendingPaymentCount > 0 && <Pressable style={styles.payNowAction} onPress={() => router.push({ pathname: '/buyer/[section]', params: { section: 'payments', orderId: order.id } } as any)}><MaterialCommunityIcons name="credit-card-check-outline" size={19} color="#FFFFFF"/><Text style={styles.payNowActionText}>Pay Now · {pendingPaymentCount} Due</Text></Pressable>}
                {(samplesByOrder[order.id] || []).filter(sample => Number(sample.parsedMeta?.samplePrice || 0) > 0).slice(0, 1).map(sample => {
                  const samplePaid = sample.parsedMeta?.samplePaymentStatus === 'PAID';
                  return <Pressable key={sample.id} style={[styles.samplePaymentButton, samplePaid && styles.samplePaymentPaidButton]} onPress={() => setSamplePaymentOpen({ order, sample })}>
                    <MaterialCommunityIcons name={samplePaid ? 'check-circle' : 'hanger'} size={19} color={samplePaid ? '#087653' : '#fff'} />
                    <Text style={[styles.samplePaymentButtonText, samplePaid && styles.samplePaymentPaidText]}>{samplePaid ? 'Sample Paid · View Details' : 'Pay Sample Amount'}</Text>
                    <Text style={[styles.samplePaymentAmount, samplePaid && styles.samplePaymentPaidText]}>{money(sample.parsedMeta?.samplePrice, order.currency)}</Text>
                  </Pressable>;
                })}
                {orderFilter === 'REFUND' && <View style={styles.refundList}>{orderRefunds.map(refund => <View key={refund.id} style={styles.refundRow}><View style={{ flex: 1, gap: 3 }}><Text style={styles.refundTitle}>{money(refund.amount, refund.currency)} · {refund.status.replaceAll('_', ' ')}</Text><Text style={styles.refundReason}>{refund.reason || 'Refund request submitted'}</Text><Text style={styles.refundReason}>{dateLabel(refund.createdAt)}</Text></View><MaterialCommunityIcons name={['PROCESSED','COMPLETED'].includes(refund.status) ? 'check-circle' : refund.status === 'FAILED' || refund.status === 'REJECTED' ? 'alert-circle' : 'clock-outline'} size={22} color={['PROCESSED','COMPLETED'].includes(refund.status) ? '#087653' : '#9A5B00'} /></View>)}{refundFilter === 'ALL' && (paymentSummary?.paymentTransactions || []).filter(transaction => transaction.status === 'PAID' && !(transaction.refunds || []).some(refund => ['REQUESTED','PROCESSING','PROCESSED'].includes(refund.status))).map(transaction => <View key={transaction.id} style={styles.refundRow}><View style={{ flex: 1, gap: 3 }}><Text style={styles.refundTitle}>Eligible payment · {money(transaction.amount, transaction.currency)}</Text><Text style={styles.refundReason}>Paid transaction · {dateLabel(transaction.capturedAt || transaction.createdAt)}</Text></View><Pressable onPress={() => router.push({ pathname: '/buyer/[section]', params: { section: 'payments', orderId: order.id } } as any)}><Text style={styles.refundAction}>Request</Text></Pressable></View>)}<Pressable style={styles.paymentDetailsButton} onPress={() => router.push({ pathname: '/buyer/[section]', params: { section: 'payment-history', orderId: order.id } } as any)}><MaterialCommunityIcons name="receipt-text-outline" size={18} color={PURPLE}/><Text style={styles.paymentDetailsText}>View payment & refund history</Text><MaterialCommunityIcons name="chevron-right" size={20} color={PURPLE}/></Pressable></View>}
                <View style={styles.cardDivider} />
                {canReview && (
                  <Pressable style={styles.reviewButton} onPress={() => { setReviewOrder(order); setRating(5); setComment(''); }}>
                    <MaterialCommunityIcons name="star-outline" size={24} color="#152033" />
                    <Text style={styles.reviewButtonText}>Rate Supplier & Share Feedback</Text>
                  </Pressable>
                )}
                {reviewedOrderIds.includes(order.id) && <View style={styles.reviewedTag}><MaterialCommunityIcons name="check-circle" size={17} color="#087653" /><Text style={styles.reviewedText}>Review Submitted</Text></View>}
                <View style={styles.actionsRow}>
                  <Pressable style={styles.actionItemActive} onPress={() => router.push(`/buyer/order/${order.id}` as any)}>
                    <MaterialCommunityIcons name="factory" size={27} color="#17202D" />
                    <Text style={styles.actionLabel}>Order Details</Text>
                  </Pressable>
                  <Pressable style={styles.actionItem} onPress={() => navigate('samples')}>
                    <View style={styles.sampleActionIconWrap}><MaterialCommunityIcons name="hanger" size={27} color="#17202D" />{orderPendingSampleCount > 0 && <View style={styles.sampleActionBadge}><Text style={styles.sampleActionBadgeText}>{orderPendingSampleCount > 99 ? "99+" : orderPendingSampleCount}</Text></View>}</View>
                    <Text style={styles.actionLabel}>View Samples</Text>
                  </Pressable>
                  <Pressable style={styles.actionItem} onPress={() => router.push({ pathname: '/buyer/[section]', params: { section: 'payments', orderId: order.id } } as any)}>
                    <View style={{ position: 'relative' }}><MaterialCommunityIcons name="wallet-outline" size={27} color="#17202D" />{pendingPaymentCount > 0 && <View style={{ position: 'absolute', top: -9, right: -12, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, backgroundColor: '#E53935', alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: '#FFFFFF' }}><Text style={{ color: '#FFFFFF', fontSize: 10, fontWeight: '800' }}>{pendingPaymentCount > 99 ? '99+' : pendingPaymentCount}</Text></View>}</View>
                    <Text style={styles.actionLabel}>Secure Payment</Text>
                  </Pressable>
                </View>
              </View>
            );
          })
        )}
      </ScrollView>

      <AppBottomNav role="BUYER" activeSection="orders" onNavigate={navigate} onLayout={e => setBottomHeight(e.nativeEvent.layout.height)} />

      <Modal visible={!!deliveryAddressOrder} transparent animationType="slide" onRequestClose={() => setDeliveryAddressOrder(null)}>
        <Pressable style={styles.modalBackdrop} onPress={() => setDeliveryAddressOrder(null)}>
          <Pressable style={styles.samplePaymentSheet} onPress={() => undefined}>
            <View style={styles.dragHandle} />
            <View style={styles.sheetHeader}><View style={{ flex: 1 }}><Text style={styles.sheetTitle}>Add Delivery Address</Text><Text style={styles.sheetSubtitle}>{deliveryAddressOrder?.poNumber}</Text></View><Pressable onPress={() => setDeliveryAddressOrder(null)}><MaterialCommunityIcons name="close" size={24} color="#737B87" /></Pressable></View>
            <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              {([
                ['recipientName', 'Receiver Name', 'Enter receiver name'],
                ['phone', 'Mobile Number', 'Enter contact number'],
                ['addressLine', 'Full Address', 'House / building, street, area'],
                ['city', 'City', 'Enter city'],
                ['state', 'State', 'Enter state'],
                ['postalCode', 'PIN Code', 'Enter postal / PIN code'],
                ['country', 'Country', 'Enter country']
              ] as const).map(([key, label, placeholder]) => (
                <View key={key} style={{ marginBottom: 11, gap: 5 }}>
                  <Text style={{ color: ui.ink, fontSize: 12, fontWeight: '700' }}>{label} *</Text>
                  <TextInput value={deliveryForm[key]} onChangeText={value => setDeliveryForm(current => ({ ...current, [key]: value }))} placeholder={placeholder} placeholderTextColor="#9299A3" style={{ minHeight: 46, borderWidth: 1, borderColor: '#DDE1E8', borderRadius: 11, paddingHorizontal: 12, color: ui.ink, backgroundColor: '#FFFFFF' }} />
                </View>
              ))}
              <Pressable onPress={() => void captureDeliveryLocation()} style={{ minHeight: 44, borderWidth: 1, borderColor: '#D8C8F5', borderRadius: 11, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 }}>
                <MaterialCommunityIcons name="map-marker-plus-outline" size={19} color={PURPLE} />
                <Text style={{ color: PURPLE, fontSize: 12, fontWeight: '700', flex: 1 }}>{deliveryCoordinates ? 'Location pin added' : 'Add Location Pin (Optional)'}</Text>
                {deliveryCoordinates ? <MaterialCommunityIcons name="check-circle" size={18} color="#087653" /> : null}
              </Pressable>
              <Text style={{ color: ui.muted, fontSize: 11, marginBottom: 12 }}>Please verify the address carefully. It will be locked once the supplier dispatches the order.</Text>
              <Pressable disabled={deliveryAddressBusy} style={[styles.samplePayNowButton, deliveryAddressBusy && { opacity: 0.6 }]} onPress={() => void submitDeliveryAddress()}>
                {deliveryAddressBusy ? <ActivityIndicator color="#fff" /> : <Text style={styles.samplePayNowText}>Submit Address</Text>}
              </Pressable>
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>

      {drawerOpen && <View style={[styles.drawerLayer, { top: headerHeight, bottom: bottomHeight }]}>
        <View style={styles.drawer}>
          {[
            { label: 'Home', icon: 'view-dashboard', section: 'home' },
            { label: 'My Requests', icon: 'file-document-currency-outline', section: 'requests' },
            { label: 'My Offers', icon: 'swap-horizontal', section: 'offers' },
            { label: 'My Orders', icon: 'archive-outline', section: 'orders' },
            { label: 'Order Tracking', icon: 'factory', section: 'tracking' },
            { label: 'Samples', icon: 'hanger', section: 'samples' },
            { label: 'Chat', icon: 'message-text-outline', section: 'chat' },
            { label: 'Payments', icon: 'wallet-outline', section: 'payments' },
            { label: 'Organization Settings', icon: 'cog-outline', section: 'organization-settings' },
          ].map(item => <Pressable key={item.section} style={[styles.drawerItem, item.section === 'orders' && styles.drawerItemActive]} onPress={() => navigate(item.section)}><MaterialCommunityIcons name={item.icon as any} size={21} color={item.section === 'orders' ? '#fff' : '#9AA1AA'} /><Text style={[styles.drawerText, item.section === 'orders' && styles.drawerTextActive]}>{item.label}</Text></Pressable>)}
        </View>
        <Pressable style={styles.drawerBackdrop} onPress={() => setDrawerOpen(false)} />
      </View>}

      <Modal visible={!!milestoneOrder} transparent animationType="slide" onRequestClose={() => setMilestoneOrder(null)}>
        <Pressable style={styles.modalBackdrop} onPress={() => setMilestoneOrder(null)}>
          <Pressable style={styles.milestoneSheet} onPress={() => { }}>
            <View style={styles.dragHandle} />
            <View style={styles.sheetHeader}><View style={{ flex: 1 }}><Text style={styles.sheetTitle}>Order Milestones</Text><Text style={styles.sheetSubtitle}>{milestoneOrder?.poNumber}</Text></View><Pressable onPress={() => setMilestoneOrder(null)}><MaterialCommunityIcons name="close" size={24} color="#737B87" /></Pressable></View>
            <ScrollView showsVerticalScrollIndicator={false}>
              {(milestoneOrder?.milestones || []).map((milestone, index) => {
                const done = milestone.status === 'COMPLETED';
                const active = milestone.status === 'IN_PROGRESS';
                return <View key={milestone.id} style={styles.milestoneRow}>
                  <View style={[styles.milestoneIcon, { backgroundColor: done ? '#E9FBF2' : active ? '#F0E9FF' : '#F3F4F6' }]}><MaterialCommunityIcons name={done ? 'check' : active ? 'progress-clock' : 'circle-outline'} size={19} color={done ? '#087653' : active ? PURPLE : '#9AA1AA'} /></View>
                  <View style={{ flex: 1 }}><Text style={styles.milestoneTitle}>{index + 1}. {milestone.title}</Text><Text style={styles.milestoneMeta}>{statusLabel(milestone.status)}{milestone.dueDate ? ` · Due ${dateLabel(milestone.dueDate)}` : ''}</Text></View>
                </View>;
              })}
              {(!milestoneOrder?.milestones || milestoneOrder.milestones.length === 0) && <Text style={styles.stateText}>Milestone details are not available yet.</Text>}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>

      <Modal visible={!!samplePaymentOpen} transparent animationType="slide" onRequestClose={() => setSamplePaymentOpen(null)}>
        <Pressable style={styles.modalBackdrop} onPress={() => setSamplePaymentOpen(null)}>
          <Pressable style={styles.samplePaymentSheet} onPress={() => { }}>
            <View style={styles.dragHandle} />
            <View style={styles.sheetHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.sheetTitle}>Sample Payment</Text>
                <Text style={styles.sheetSubtitle}>{samplePaymentOpen?.order.poNumber}</Text>
              </View>
              <Pressable onPress={() => setSamplePaymentOpen(null)}><MaterialCommunityIcons name="close" size={24} color="#737B87" /></Pressable>
            </View>
            <Text style={styles.samplePaymentName}>{samplePaymentOpen?.sample.sampleName || samplePaymentOpen?.sample.sampleType || 'Order Sample'}</Text>
            <View style={styles.samplePaymentInfoRow}>
              <Text style={styles.samplePaymentLabel}>Sample amount</Text>
              <Text style={styles.samplePaymentValue}>{money(samplePaymentOpen?.sample.parsedMeta?.samplePrice, samplePaymentOpen?.order.currency)}</Text>
            </View>
            <View style={styles.samplePaymentInfoRow}>
              <Text style={styles.samplePaymentLabel}>Payment status</Text>
              <Text style={[styles.samplePaymentValue, { color: samplePaymentOpen?.sample.parsedMeta?.samplePaymentStatus === 'PAID' ? '#087653' : '#9A5B00' }]}>
                {samplePaymentOpen?.sample.parsedMeta?.samplePaymentStatus === 'PAID' ? 'PAID' : samplePaymentOpen?.sample.parsedMeta?.samplePaymentStatus || 'NOT PAID'}
              </Text>
            </View>
            {samplePaymentOpen?.sample.parsedMeta?.samplePaymentStatus === 'PAID' ? (
              <View style={styles.samplePaidNotice}><MaterialCommunityIcons name="check-circle" size={20} color="#087653" /><Text style={styles.samplePaidNoticeText}>Sample payment is already completed. You do not need to pay again.</Text></View>
            ) : (
              <>
                <Text style={styles.samplePaymentHint}>This payment is only for the sample. Production and final payments will be handled separately after sample approval.</Text>
                <Pressable disabled={samplePaymentBusy} style={[styles.samplePayNowButton, samplePaymentBusy && { opacity: 0.6 }]} onPress={() => Alert.alert('Choose test result', 'Select a test outcome. This simulator does not collect real money.', [
                  { text: 'Cancel', style: 'cancel' },
                  { text: 'Success', onPress: () => void runSamplePayment('SUCCESS') },
                  { text: 'Failed', style: 'destructive', onPress: () => void runSamplePayment('FAILED') },
                  { text: 'Pending', onPress: () => void runSamplePayment('PENDING') },
                ])}>
                  {samplePaymentBusy ? <ActivityIndicator color="#fff" /> : <Text style={styles.samplePayNowText}>Pay Sample Amount</Text>}
                </Pressable>
              </>
            )}
          </Pressable>
        </Pressable>
      </Modal>

      <Modal visible={!!qcReviewOrder} transparent animationType="slide" onRequestClose={() => setQcReviewOrder(null)}>
        <KeyboardAvoidingView style={styles.reviewBackdrop} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <ScrollView contentContainerStyle={styles.reviewScroll} keyboardShouldPersistTaps="handled" bounces={false}>
            <View style={styles.reviewSheet}>
              <View style={styles.sheetHeader}>
                <View style={{ flex: 1 }}><Text style={styles.sheetTitle}>Quality Check Review</Text><Text style={styles.sheetSubtitle}>{qcReviewOrder?.poNumber}</Text></View>
                <Pressable style={styles.reviewClose} onPress={() => setQcReviewOrder(null)}><MaterialCommunityIcons name="close" size={24} color={ui.muted} /></Pressable>
              </View>
              <Text style={styles.ratingPrompt}>Supplier QC report</Text>
              {(() => {
                const report = qcReviewOrder?.qcReports?.find(item => item.status === 'SUBMITTED') || qcReviewOrder?.qcReports?.[0];
                if (!report) return <Text style={styles.qcReportText}>No detailed QC report is available yet. Please refresh the order.</Text>;
                const checks: Record<string, string> = { fabricQuality: 'Fabric quality', stitching: 'Stitching and seams', measurements: 'Measurements', colorAndFinishing: 'Color and finishing', buttonsZippersAccessories: 'Buttons, zippers and accessories', defectsInspected: 'Defects inspection' };
                return <View style={{ backgroundColor: '#F8F7FC', borderRadius: 12, padding: 12, gap: 10 }}>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                    {[['Total produced', report.totalQuantity], ['Inspected', report.inspectedQuantity], ['Passed', report.passedQuantity], ['Defective', report.defectiveQuantity]].map(([label, value]) => <View key={String(label)} style={{ width: '47%', backgroundColor: '#fff', borderRadius: 9, padding: 9 }}><Text style={{ color: '#667085', fontSize: 11 }}>{label}</Text><Text style={{ color: '#172033', fontSize: 18, fontWeight: '800' }}>{value}</Text></View>)}
                  </View>
                  <Text style={styles.ratingPrompt}>Quality checklist</Text>
                  {Object.entries(checks).map(([key, label]) => <View key={key} style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}><MaterialCommunityIcons name={report.checklist?.[key] ? 'check-circle' : 'close-circle'} size={17} color={report.checklist?.[key] ? '#087653' : '#B42318'} /><Text style={{ color: '#344054', fontSize: 12 }}>{label}</Text></View>)}
                  <Text style={styles.ratingPrompt}>QC inspection photos</Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{(report.photos || []).map((url, index) => <Pressable key={url + index} onPress={() => openQcPhotoViewer(report.photos || [], index)} accessibilityRole="button" accessibilityLabel={`View QC inspection photo ${index + 1} full screen`}><Image source={{ uri: url }} style={{ width: 88, height: 88, borderRadius: 9, backgroundColor: '#EAECF0' }} /></Pressable>)}</View>
                  {!!report.defectivePhotos?.length && <><Text style={styles.ratingPrompt}>Defective-item photos</Text><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{report.defectivePhotos.map((url, index) => <Pressable key={url + index} onPress={() => openQcPhotoViewer(report.defectivePhotos || [], index)} accessibilityRole="button" accessibilityLabel={`View defective-item photo ${index + 1} full screen`}><Image source={{ uri: url }} style={{ width: 88, height: 88, borderRadius: 9 }} /></Pressable>)}</View></>}
                  {!!report.remarks && <Text style={styles.qcReportText}>Supplier remarks: {report.remarks}</Text>}
                </View>;
              })()}
              <Text style={styles.ratingPrompt}>Your review note (optional for approval, required for recheck)</Text>
              <TextInput value={qcFeedback} onChangeText={setQcFeedback} placeholder="Add your QC observations..." placeholderTextColor={ui.muted} multiline style={styles.commentInput} />
              <Pressable disabled={!!updatingOrderId} onPress={() => Alert.alert('Approve quality check?', 'This will allow the supplier to proceed to dispatch.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Approve QC', onPress: () => void reviewQualityCheck('APPROVE') }])} style={[styles.submitReviewButton, !!updatingOrderId && { opacity: .6 }]}>
                {updatingOrderId === qcReviewOrder?.id ? <ActivityIndicator color="#fff" /> : <Text style={styles.submitReviewText}>Approve QC</Text>}
              </Pressable>
              <Pressable disabled={!!updatingOrderId} onPress={() => void reviewQualityCheck('REJECT')} style={styles.qcRejectButton}><Text style={styles.qcRejectText}>Reject / Request Recheck</Text></Pressable>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>

      <Modal visible={qcPhotoViewerOpen} animationType="fade" onRequestClose={() => setQcPhotoViewerOpen(false)} statusBarTranslucent>
        <View style={styles.qcPhotoViewer}>
          <View style={styles.qcPhotoViewerHeader}>
            <Pressable style={styles.qcViewerIconButton} onPress={() => setQcPhotoViewerOpen(false)} accessibilityRole="button" accessibilityLabel="Close QC photo viewer">
              <MaterialCommunityIcons name="close" size={25} color="#FFFFFF" />
            </Pressable>
            <Text style={styles.qcViewerCounter}>{qcViewerPhotos.length ? `${qcViewerIndex + 1} / ${qcViewerPhotos.length}` : '0 / 0'}</Text>
            <Pressable style={styles.qcViewerIconButton} onPress={() => void downloadQcPhoto()} disabled={!qcViewerPhotos[qcViewerIndex]} accessibilityRole="button" accessibilityLabel="Download QC photo">
              <MaterialCommunityIcons name="download" size={23} color="#FFFFFF" />
            </Pressable>
          </View>
          <ScrollView horizontal pagingEnabled contentOffset={{ x: qcViewerIndex * qcViewerWidth, y: 0 }} showsHorizontalScrollIndicator={false} onMomentumScrollEnd={event => {
            const nextIndex = Math.round(event.nativeEvent.contentOffset.x / event.nativeEvent.layoutMeasurement.width);
            setQcViewerIndex(Math.max(0, Math.min(qcViewerPhotos.length - 1, nextIndex)));
          }}>
            {qcViewerPhotos.map((url, index) => (
              <View key={url + index} style={[styles.qcViewerPage, { width: qcViewerWidth }]}>
                <Image source={{ uri: url }} style={styles.qcViewerImage} resizeMode="contain" />
                <Text style={styles.qcViewerPhotoLabel}>QC Inspection Photo</Text>
              </View>
            ))}
          </ScrollView>
          {qcViewerPhotos.length > 1 && <View style={styles.qcViewerHint}><Text style={styles.qcViewerHintText}>Swipe to view more photos</Text></View>}
        </View>
      </Modal>

      <Modal visible={!!reviewOrder} transparent animationType="fade" onRequestClose={() => setReviewOrder(null)}>
        <KeyboardAvoidingView style={styles.reviewBackdrop} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <ScrollView contentContainerStyle={styles.reviewScroll} keyboardShouldPersistTaps="handled" bounces={false}>
            <View style={styles.reviewSheet}>
              <View style={styles.sheetHeader}><View style={{ flex: 1 }}><Text style={styles.sheetTitle}>Rate Supplier</Text><Text style={styles.sheetSubtitle}>{reviewOrder?.poNumber}</Text></View><Pressable accessibilityRole="button" accessibilityLabel="Close review" style={styles.reviewClose} onPress={() => setReviewOrder(null)}><MaterialCommunityIcons name="close" size={24} color={ui.muted} /></Pressable></View>
              <Text style={styles.ratingPrompt}>Rate your supplier experience</Text>
              <Text style={{ color: ui.muted, fontSize: 12, lineHeight: 18 }}>Your rating will be linked to this completed purchase order and supplier profile.</Text>
              <View style={styles.starsRow}>{[1, 2, 3, 4, 5].map(value => <Pressable key={value} accessibilityRole="radio" accessibilityLabel={`${value} out of 5 stars`} accessibilityState={{ checked: rating === value }} style={styles.starButton} onPress={() => setRating(value)}><MaterialCommunityIcons name={value <= rating ? 'star' : 'star-outline'} size={32} color="#B67806" /></Pressable>)}</View>
              <TextInput accessibilityLabel="Review comment" value={comment} onChangeText={setComment} placeholder="Share your feedback (optional)" placeholderTextColor={ui.muted} multiline style={styles.commentInput} />
              <Pressable disabled={reviewBusy} onPress={submitReview} style={[styles.submitReviewButton, reviewBusy && { opacity: .6 }]}>{reviewBusy ? <ActivityIndicator color="#fff" /> : <Text style={styles.submitReviewText}>Submit Review</Text>}</Pressable>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: ui.canvas },
  header: { minHeight: 58, backgroundColor: ui.surface, borderBottomWidth: 1, borderBottomColor: '#E9EAF0', paddingHorizontal: 14, paddingBottom: 7, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headerIcon: { width: 40, height: 42, alignItems: 'center', justifyContent: 'center' },
  logo: { width: 142, height: 34, flex: 1, marginHorizontal: 5 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  headerCircle: { width: 38, height: 38, borderRadius: 19, backgroundColor: ui.accentSoft, alignItems: 'center', justifyContent: 'center' },
  content: { padding: 16, paddingBottom: 24, gap: 16, width: '100%', maxWidth: 840, alignSelf: 'center' },
  ordersHero: { height: 205, borderRadius: 20, overflow: 'hidden', backgroundColor: '#F0E4FB', marginBottom: 3 },
  ordersHeroBackground: { width: '100%', height: '100%', borderRadius: 20 },
  ordersHeroInner: { flex: 1, justifyContent: 'center', paddingVertical: 16, paddingLeft: 18, paddingRight: 8 },
  ordersHeroCopy: { width: '52%', zIndex: 3, gap: 8 },
  ordersHeroTitle: { color: '#24104F', fontSize: 22, lineHeight: 25, fontWeight: '800' },
  ordersHeroDescription: { color: '#28184B', fontSize: 13, lineHeight: 18, fontWeight: '500' },
  ordersHeroButton: { minHeight: 43, alignSelf: 'flex-start', minWidth: 125, paddingHorizontal: 16, borderRadius: 24, backgroundColor: '#4B00B8', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 3 },
  ordersHeroButtonText: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
  pageTitle: { fontSize: 26, fontWeight: '800', color: '#101828', marginTop: 5, marginBottom: 0 },
  orderFilters: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 2, paddingRight: 8 },
  orderFilterChip: { flex: 1, minWidth: 0, minHeight: 42, borderRadius: 24, borderWidth: 1, borderColor: '#E0E3E9', backgroundColor: '#FFFFFF', paddingHorizontal: 4, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  orderFilterChipActive: { backgroundColor: '#4B00B8', borderColor: '#4B00B8' },
  orderFilterText: { color: '#202735', fontSize: 11, fontWeight: '700' },
  orderFilterTextActive: { color: '#FFFFFF' },
  issueButton: { minHeight: 58, alignSelf: 'flex-start', maxWidth: '100%', backgroundColor: '#4B00B8', borderRadius: 13, paddingHorizontal: 17, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, elevation: 0 },
  issueButtonText: { fontSize: 16, fontWeight: '700', color: ui.surface },
  topDivider: { height: 1, backgroundColor: '#E7E9EF', marginTop: -7, marginBottom: 1 },
  searchBox: { minHeight: 43, borderWidth: 1, borderColor: '#D7D2E3', borderRadius: 12, backgroundColor: '#FFFFFF', paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 8 },
  searchInput: { flex: 1, minWidth: 0, color: ui.ink, fontSize: 13, paddingVertical: 8 },
  sectionNotice: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#F4F0FC', borderRadius: 10, padding: 10, marginBottom: 12 },
  sectionNoticeText: { flex: 1, fontSize: 11, lineHeight: 16, color: '#51436C', fontWeight: '600' },
  refundList: { gap: 9, marginBottom: 8 },
  refundRow: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#F8F6FC', borderWidth: 1, borderColor: '#E9E1F5', borderRadius: 11, padding: 11 },
  refundTitle: { fontSize: 13, fontWeight: '800', color: ui.ink },
  refundReason: { fontSize: 11, lineHeight: 15, color: ui.muted },
  refundAction: { fontSize: 12, fontWeight: '800', color: PURPLE, paddingHorizontal: 10, paddingVertical: 7 },
  orderCard: { backgroundColor: ui.surface, borderRadius: 16, borderWidth: 1, borderColor: '#E4E6EB', padding: 16, gap: 0, elevation: 0, shadowColor: '#1D2433', shadowOpacity: 0, shadowRadius: 7, shadowOffset: { width: 0, height: 2 }, marginTop: 0, marginBottom: 2 },
  orderProductRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 2 },
  orderProductImage: { width: 94, height: 112, borderRadius: 12, backgroundColor: '#F4F1F8' },
  orderProductPlaceholder: { width: 94, height: 112, borderRadius: 12, backgroundColor: '#F4F1F8', alignItems: 'center', justifyContent: 'center' },
  orderProductInfo: { flex: 1, minWidth: 0 },
  orderMeta: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginBottom: 7 },
  poNumber: { fontSize: 13, fontWeight: '700', color: '#5314B8' },
  statusPill: { paddingHorizontal: 11, paddingVertical: 6, borderRadius: 18 },
  statusText: { fontSize: 12, fontWeight: '700' },
  orderTitle: { fontSize: 19, fontWeight: '700', color: ui.ink, lineHeight: 25 },
  buyerLine: { fontSize: 14, color: ui.muted, marginTop: 8 },
  buyerName: { fontWeight: '700', color: ui.ink },
  amountRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, marginTop: 21, marginBottom: 17 },
  amount: { fontSize: 27, fontWeight: '700', color: '#5314B8' },
  targetDate: { fontSize: 13, color: ui.muted, textAlign: 'right', flexShrink: 0 },
  progressPanel: { backgroundColor: '#F5F0FC', borderRadius: 16, padding: 14, marginBottom: 14 },
  progressTextRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10, marginBottom: 9 },
  currentMilestone: { fontSize: 13, fontWeight: '700', color: '#5314B8', lineHeight: 20, flex: 1 },
  progressPercent: { fontSize: 13, color: ui.muted, lineHeight: 18, textAlign: 'left', minWidth: 76 },
  progressTrack: { height: 8, borderRadius: 8, backgroundColor: '#E4DDF1', overflow: 'hidden' },
  progressFill: { height: 8, borderRadius: 8, backgroundColor: '#4B00B8' },
  paymentProgressPanel: { backgroundColor: '#F7F2FE', borderRadius: 14, padding: 12, marginTop: 2, marginBottom: 12, borderWidth: 1, borderColor: '#E9DDFB' },
  paymentProgressHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 9 },
  paymentProgressTitle: { fontSize: 13, fontWeight: '700', color: '#5314B8' },
  paymentProgressCount: { fontSize: 12, fontWeight: '700', color: '#5314B8' },
  paymentSegments: { flexDirection: 'row', gap: 5, marginBottom: 10 },
  paymentSegment: { flex: 1, height: 7, borderRadius: 6, backgroundColor: '#DED8E8' },
  paymentSegmentPaid: { backgroundColor: '#4B00B8' },
  paymentProgressFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  paymentCaption: { fontSize: 11, color: '#6D6679' },
  paymentValue: { fontSize: 14, fontWeight: '700', color: '#5314B8', marginTop: 2 },
  paymentDetailsButton: { minHeight: 40, borderWidth: 1, borderColor: '#D9C7F5', borderRadius: 10, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', gap: 7, backgroundColor: '#FFFFFF' },
  paymentDetailsText: { flex: 1, fontSize: 12, fontWeight: '700', color: '#5314B8' },
  inlineStatus: { minHeight: 42, backgroundColor: '#F5F0FC', borderWidth: 1, borderColor: '#E7DDF8', borderRadius: 12, paddingHorizontal: 11, flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 2 },
  inlineStatusText: { flex: 1, fontSize: 12, fontWeight: '700', color: '#5314B8', lineHeight: 16 },
  buyerActionButton: { minHeight: 44, alignSelf: 'flex-start', backgroundColor: PURPLE, borderRadius: 12, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 2 },
  buyerActionText: { fontSize: 13, fontWeight: '700', color: ui.surface },
  cardDivider: { height: 1, backgroundColor: '#E9EBEF', marginVertical: 13 },
  reviewButton: { alignSelf: 'flex-start', minHeight: 46, paddingHorizontal: 14, borderRadius: 12, borderWidth: 1, borderColor: '#D8DCE2', backgroundColor: ui.surface, flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 13 },
  reviewButtonText: { fontSize: 14, fontWeight: '700', color: ui.ink },
  reviewedTag: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 12 },
  reviewedText: { fontSize: 13, fontWeight: '700', color: '#087653' },
  actionsRow: { flexDirection: 'row', alignItems: 'stretch', justifyContent: 'space-between', gap: 5 },
  sampleActionIconWrap: { position: 'relative', alignItems: 'center', justifyContent: 'center' },
  sampleActionBadge: { position: 'absolute', top: -7, right: -12, minWidth: 19, height: 19, paddingHorizontal: 4, borderRadius: 10, backgroundColor: '#E11D48', alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: ui.surface },
  sampleActionBadgeText: { color: '#FFFFFF', fontSize: 10, fontWeight: '800' },
  actionItem: { flex: 1, minHeight: 74, alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: 12, paddingHorizontal: 2 },
  actionItemActive: { flex: 1, minHeight: 74, alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: 12, borderWidth: 1, borderColor: '#D8DCE2', paddingHorizontal: 2 },
  actionLabel: { fontSize: 12, fontWeight: '700', color: ui.ink, textAlign: 'center' },
  stateCard: { backgroundColor: ui.surface, borderRadius: 16, borderWidth: 1, borderColor: ui.border, padding: 24, alignItems: 'center', gap: 9, marginTop: 12 },
  stateTitle: { fontSize: 16, fontWeight: '700', color: ui.ink },
  stateText: { fontSize: 13, color: '#737B87', textAlign: 'center', lineHeight: 19 },
  retryButton: { backgroundColor: ui.accentSoft, paddingHorizontal: 18, paddingVertical: 10, borderRadius: 11, marginTop: 3 },
  retryText: { fontSize: 13, fontWeight: '700', color: PURPLE },
  emptyButton: { marginTop: 7, backgroundColor: PURPLE, borderRadius: 12, paddingHorizontal: 18, paddingVertical: 12 },
  emptyButtonText: { fontSize: 13, fontWeight: '700', color: ui.surface },
  bottomNav: { minHeight: 75, backgroundColor: ui.surface, borderTopWidth: 1, borderTopColor: '#E6E8ED', paddingTop: 7, paddingHorizontal: 5, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around' },
  navItem: { minWidth: 57, minHeight: 58, borderRadius: 16, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6, paddingVertical: 4, gap: 2 },
  navItemActive: { backgroundColor: ui.accentSoft },
  navLabel: { fontSize: 10, color: ui.muted, fontWeight: '600' },
  navLabelActive: { color: PURPLE, fontWeight: '700' },
  drawerLayer: { position: 'absolute', left: 0, right: 0, zIndex: 30, flexDirection: 'row' },
  drawer: { width: '68%', maxWidth: 320, backgroundColor: ui.surface, paddingTop: 18, paddingHorizontal: 14, elevation: 0, shadowColor: '#000', shadowOpacity: 0, shadowRadius: 12, shadowOffset: { width: 3, height: 0 } },
  drawerBackdrop: { flex: 1, backgroundColor: 'rgba(13,10,22,.38)' },
  drawerItem: { minHeight: 49, borderRadius: 12, marginBottom: 3, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 14 },
  drawerItemActive: { backgroundColor: PURPLE },
  drawerText: { fontSize: 15, fontWeight: '600', color: '#4B515B' },
  drawerTextActive: { color: ui.surface, fontWeight: '700' },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(13,10,22,.45)', justifyContent: 'flex-end' },
  milestoneSheet: { backgroundColor: ui.surface, borderTopLeftRadius: 25, borderTopRightRadius: 25, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 28, maxHeight: '78%' },
  dragHandle: { width: 45, height: 5, borderRadius: 3, backgroundColor: '#D1D5DB', alignSelf: 'center', marginBottom: 17 },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 15 },
  sheetTitle: { fontSize: 19, fontWeight: '700', color: ui.ink },
  sheetSubtitle: { fontSize: 13, color: '#737B87', marginTop: 3 },
  milestoneRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#F0F1F3' },
  milestoneIcon: { width: 35, height: 35, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  milestoneTitle: { fontSize: 13, fontWeight: '700', color: '#303744' },
  milestoneMeta: { fontSize: 12, color: ui.muted, marginTop: 4 },
  payNowAction: { minHeight: 47, backgroundColor: PURPLE, borderRadius: 12, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 10 },
  payNowActionText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
  samplePaymentButton: { minHeight: 48, backgroundColor: PURPLE, borderRadius: 12, paddingHorizontal: 13, flexDirection: 'row', alignItems: 'center', gap: 9, marginTop: 12 },
  samplePaymentButtonText: { flex: 1, fontSize: 13, fontWeight: '700', color: '#fff' },
  samplePaymentAmount: { fontSize: 13, fontWeight: '800', color: '#fff' },
  samplePaymentPaidButton: { backgroundColor: '#E8F8F0', borderWidth: 1, borderColor: '#BDEBD2' },
  samplePaymentPaidText: { color: '#087653' },
  samplePaymentSheet: { backgroundColor: ui.surface, borderTopLeftRadius: 25, borderTopRightRadius: 25, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 28 },
  samplePaymentName: { fontSize: 16, fontWeight: '700', color: ui.ink, marginBottom: 14 },
  samplePaymentInfoRow: { minHeight: 44, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: '#EEF0F3' },
  samplePaymentLabel: { fontSize: 13, color: ui.muted },
  samplePaymentValue: { fontSize: 14, fontWeight: '700', color: ui.ink },
  samplePaymentHint: { fontSize: 12, lineHeight: 18, color: ui.muted, marginTop: 14 },
  samplePaidNotice: { flexDirection: 'row', alignItems: 'center', gap: 9, backgroundColor: '#E8F8F0', borderRadius: 12, padding: 12, marginTop: 15 },
  samplePaidNoticeText: { flex: 1, fontSize: 12, color: '#087653', lineHeight: 18, fontWeight: '600' },
  samplePayNowButton: { minHeight: 49, backgroundColor: PURPLE, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginTop: 16 },
  samplePayNowText: { fontSize: 14, fontWeight: '700', color: '#fff' },
  qcPhotoViewer: { flex: 1, backgroundColor: '#090A0F', justifyContent: 'center' },
  qcPhotoViewerHeader: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 2, paddingTop: 48, paddingHorizontal: 18, paddingBottom: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: 'rgba(0,0,0,.35)' },
  qcViewerIconButton: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,.16)' },
  qcViewerCounter: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  qcViewerPage: { height: '100%', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
  qcViewerImage: { width: '100%', height: '78%' },
  qcViewerPhotoLabel: { color: '#FFFFFF', fontSize: 14, fontWeight: '600', marginTop: 18 },
  qcViewerHint: { position: 'absolute', bottom: 32, alignSelf: 'center', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 18, backgroundColor: 'rgba(255,255,255,.14)' },
  qcViewerHintText: { color: '#FFFFFF', fontSize: 12 },
  qcReportText: { fontSize: 13, color: ui.ink, lineHeight: 20, backgroundColor: '#F6F4F9', borderRadius: 12, padding: 12, marginTop: 8 },
  qcRejectButton: { minHeight: 46, borderWidth: 1, borderColor: '#E6B8B4', borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginTop: 10 },
  qcRejectText: { color: '#B42318', fontSize: 13, fontWeight: '700' },
  reviewBackdrop: { flex: 1, backgroundColor: 'rgba(13,10,22,.48)', justifyContent: 'center', padding: 18 },
  reviewSheet: { width: '100%', maxWidth: 480, alignSelf: 'center', backgroundColor: ui.surface, borderRadius: 20, padding: 20 },
  reviewScroll: { flexGrow: 1, justifyContent: 'center' },
  reviewClose: { minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  starButton: { flex: 1, minWidth: 44, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  ratingPrompt: { fontSize: 14, fontWeight: '700', color: '#303744', marginTop: 7 },
  starsRow: { flexDirection: 'row', gap: 2, marginTop: 10, marginBottom: 12 },
  commentInput: { minHeight: 100, maxHeight: 190, borderWidth: 1, borderColor: '#DDE0E6', borderRadius: 13, padding: 12, textAlignVertical: 'top', fontSize: 14, color: ui.ink },
  submitReviewButton: { height: 49, borderRadius: 13, backgroundColor: PURPLE, alignItems: 'center', justifyContent: 'center', marginTop: 15 },
  submitReviewText: { fontSize: 14, fontWeight: '700', color: ui.surface },
});
