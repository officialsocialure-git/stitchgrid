import { ui } from '@/theme/ui';
import { ListSkeleton } from '@/components/Skeleton';
import { AppBottomNav } from '@/components/navigation/AppBottomNav';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator, Alert, Dimensions, Image, ImageBackground, KeyboardAvoidingView, Linking, Modal, Platform, Pressable, RefreshControl,
  ScrollView, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as SecureStore from 'expo-secure-store';
import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { apiGet, apiPatch, apiPost, API_BASE_URL } from '@/services/api';
import { AppHeader } from '@/components/layout/AppHeader';
import { LinearGradient } from 'expo-linear-gradient';
import { useRealtimeRefresh } from '@/hooks/useRealtimeRefresh';

const PURPLE = ui.accent;
const LOGO_URI = 'https://stitchgrid-three.vercel.app/stitchgrid-logo-transparent.png';
const HERO_APPAREL_IMG = require('../../../../assets/requests-hero-apparel.png');
const SUPPLIER_SAMPLES_HERO_IMG = require('../../../../assets/supplier-samples-hero.jpg');
const SAMPLE_TYPES = ['Final Sample', 'First Sample', 'Color Sample', 'Size Set', 'Lab Dip'];
const BUYER_TABS = ['All', 'New Samples', 'Checking', 'Approved', 'Changes Needed'];
const SUPPLIER_TABS = ['All', 'To Make', 'Sent', 'Waiting for Buyer', 'Approved'];

type Attachment = { url: string; label?: string; filename?: string; size?: number; mimeType?: string };
type SampleHistory = { action?: string; status?: string; note?: string; createdAt?: string; actorRole?: string };
type Sample = {
  id: string;
  status: string;
  createdAt: string;
  updatedAt?: string;
  purchaseOrderId: string;
  notes?: string | null;
  description?: string;
  sampleType?: string;
  sampleName?: string;
  quantity?: string;
  photos?: Attachment[];
  files?: Attachment[];
  buyerFeedback?: string | null;
  supplierNote?: string | null;
  history?: SampleHistory[];
  parsedMeta?: Record<string, any>;
  purchaseOrder?: {
    poNumber?: string;
    expectedDate?: string | null;
    buyer?: { id?: string; name?: string };
    supplier?: { id?: string; name?: string; city?: string };
    items?: { id: string; name: string; quantity: number }[];
    quotation?: { rfq?: { id?: string; title?: string; sampleImageUrl?: string | null } | null } | null;
  };
};
type Order = {
  id: string;
  poNumber: string;
  status: string;
  supplier?: { name?: string };
  buyer?: { name?: string };
  items?: { name: string; quantity: number }[];
  expectedDate?: string | null;
};
type Membership = { organizationId?: string; role?: string; organization?: { id?: string; name?: string } };
type NotificationItem = { id: string; title: string; body: string; readAt?: string | null; createdAt: string };

const dateLabel = (value?: string) => {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};
const absoluteUrl = (url?: string) => {
  if (!url) return '';
  if (/^https?:\/\//i.test(url)) return url;
  return `${API_BASE_URL.replace(/\/api\/?$/, '')}${url.startsWith('/') ? '' : '/'}${url}`;
};
const statusLabel = (status: string, supplier: boolean) => {
  if (status === 'APPROVED') return 'Approved';
  if (status === 'REVISION_REQUIRED' || status === 'REJECTED') return supplier ? 'To Make' : 'Changes Needed';
  if (status === 'IN_PROGRESS') return supplier ? 'Sent' : 'Checking';
  if (status === 'DISPATCHED') return supplier ? 'Waiting for Buyer' : 'Checking';
  return supplier ? 'To Make' : 'New Samples';
};
const statusColors = (status: string) => {
  if (status === 'APPROVED') return { bg: '#E8F8F0', text: '#087653', border: '#BDEBD2' };
  if (status === 'REVISION_REQUIRED' || status === 'REJECTED') return { bg: '#FDECEC', text: '#B42318', border: '#F2C6C2' };
  if (status === 'IN_PROGRESS') return { bg: '#EAF2FF', text: '#2457A6', border: '#C9D9F0' };
  if (status === 'DISPATCHED') return { bg: '#F0E9FF', text: PURPLE, border: '#D8C3F7' };
  return { bg: '#FFF8E7', text: '#8B5A00', border: '#F1E1A5' };
};

export default function BuyerSamplesScreen() {
  const router = useRouter();
  const { orderId: routeOrderId, poNumber: routePoNumber } = useLocalSearchParams<{ orderId?: string; poNumber?: string }>();
  const insets = useSafeAreaInsets();
  const [membership, setMembership] = useState<Membership | null>(null);
  const [samples, setSamples] = useState<Sample[]>([]);
  const [mockPaymentsEnabled, setMockPaymentsEnabled] = useState(false);
  const [orders, setOrders] = useState<Order[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string[]>([]);
  const [sampleTypeFilter, setSampleTypeFilter] = useState<string[]>([]);
  const [sortBy, setSortBy] = useState<'newest' | 'oldest'>('newest');
  const [filterOpen, setFilterOpen] = useState(false);
  const filterButtonRef = useRef<React.ComponentRef<typeof Pressable>>(null);
  const [filterPosition, setFilterPosition] = useState({ top: 150, left: 80 });
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [draftStatus, setDraftStatus] = useState<string[]>([]);
  const [draftType, setDraftType] = useState<string[]>([]);
  const [draftSort, setDraftSort] = useState<'newest' | 'oldest'>('newest');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [headerHeight, setHeaderHeight] = useState(0);
  const [bottomHeight, setBottomHeight] = useState(0);
  const [selected, setSelected] = useState<Sample | null>(null);
  const [detailsTab, setDetailsTab] = useState<'Sample Photos' | 'Buyer Reference' | 'Details' | 'Supplier Note' | 'Buyer Note' | 'Files' | 'History'>('Sample Photos');
  const [localPhotos, setLocalPhotos] = useState<Attachment[]>([]);
  const [activePhotoIndex, setActivePhotoIndex] = useState(0);
  const [imageViewerOpen, setImageViewerOpen] = useState(false);
  const [viewerPhotoIndex, setViewerPhotoIndex] = useState(0);
  const viewerWidth = Dimensions.get('window').width;
  const [requestOpen, setRequestOpen] = useState(false);
  const [selectedOrderId, setSelectedOrderId] = useState('');
  const [orderPickerOpen, setOrderPickerOpen] = useState(false);
  const [requestType, setRequestType] = useState('Final Sample');
  const [requestName, setRequestName] = useState('');
  const [requestQuantity, setRequestQuantity] = useState('5 pcs');
  const [requestNotes, setRequestNotes] = useState('');
  const [feedback, setFeedback] = useState('');
  const [feedbackAction, setFeedbackAction] = useState<'REJECTED' | 'REVISION_REQUIRED' | null>(null);
  const [supplierNoteDraft, setSupplierNoteDraft] = useState('');
  const [sampleSpecsDraft, setSampleSpecsDraft] = useState({ fabric: '', color: '', sizes: '', finish: '' });
  const [submitting, setSubmitting] = useState(false);
  const [uploading, setUploading] = useState(false);

  const [samplePriceDraft, setSamplePriceDraft] = useState('');
  const promptedSamplePaymentIds = useRef<Set<string>>(new Set());
  const autoOpenedRouteSampleKey = useRef('');
  const isSupplier = membership?.role === 'SUPPLIER';
  const unreadCount = notifications.filter(item => !item.readAt).length;

  useEffect(() => {
    if (!membership || isSupplier || !mockPaymentsEnabled) return;
    const dueSample = samples.find(sample => Number(sample.parsedMeta?.samplePrice || 0) > 0 && sample.parsedMeta?.samplePaymentStatus !== 'PAID' && !promptedSamplePaymentIds.current.has(sample.id));
    if (!dueSample) return;
    promptedSamplePaymentIds.current.add(dueSample.id);
    Alert.alert(
      'Sample payment due',
      `Supplier set the sample price to ₹${Number(dueSample.parsedMeta?.samplePrice).toLocaleString('en-IN')} for ${dueSample.purchaseOrder?.poNumber || 'your order'}. Pay the sample amount to proceed.`,
      [
        { text: 'Later', style: 'cancel' },
        { text: 'Pay now', onPress: () => Alert.alert('Choose test result', 'Select the mock sandbox outcome. No real money will be collected.', [
          { text: 'Success', onPress: () => void runSamplePayment(dueSample, 'SUCCESS') },
          { text: 'Failed', onPress: () => void runSamplePayment(dueSample, 'FAILED') },
          { text: 'Pending', onPress: () => void runSamplePayment(dueSample, 'PENDING') },
        ]) },
      ]
    );
  }, [samples, isSupplier, mockPaymentsEnabled, membership]);

  const loadData = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    setError('');
    try {
      const [sampleData, orderData, notificationData, paymentDashboard] = await Promise.all([
        apiGet<Sample[]>('/samples'),
        apiGet<Order[]>('/purchase-orders'),
        apiGet<NotificationItem[]>('/notifications'),
        apiGet<{ mockPaymentsEnabled?: boolean }>('/payments/dashboard'),
      ]);
      setSamples(Array.isArray(sampleData) ? sampleData : []);
      setOrders(Array.isArray(orderData) ? orderData : []);
      setNotifications(Array.isArray(notificationData) ? notificationData : []);
      setMockPaymentsEnabled(Boolean(paymentDashboard?.mockPaymentsEnabled));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load samples.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    SecureStore.getItemAsync('sg_membership').then(raw => {
      if (active && raw) setMembership(JSON.parse(raw) as Membership);
    }).catch(() => { }).finally(() => {
      if (active) void loadData();
    });
    return () => { active = false; };
  }, [loadData]);

  const visibleSamples = useMemo(() => {
    const query = search.trim().toLowerCase();
    return [...samples]
      .filter(sample => {
        const po = sample.purchaseOrder?.poNumber || sample.purchaseOrderId;
        const partner = isSupplier ? sample.purchaseOrder?.buyer?.name : sample.purchaseOrder?.supplier?.name;
        const name = sample.sampleName || sample.purchaseOrder?.items?.[0]?.name || 'Apparel Sample';
        const matchesSearch = !query || [name, partner || '', po, sample.sampleType || '', sample.quantity || '', sample.parsedMeta?.specifications?.fabric || ''].some(value => String(value).toLowerCase().includes(query));
        if (!matchesSearch) return false;
        if (sampleTypeFilter.length > 0 && !sampleTypeFilter.some(type => (sample.sampleType || '').toLowerCase().includes(type.toLowerCase()))) return false;
        if (statusFilter.length > 0 && !statusFilter.includes(statusLabel(sample.status, !!isSupplier))) return false;
        return true;
      })
      .sort((a, b) => sortBy === 'newest'
        ? new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        : new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
  }, [samples, search, sampleTypeFilter, statusFilter, sortBy, isSupplier]);

  const openImageViewer = () => {
    if (!localPhotos.length) return;
    setViewerPhotoIndex(activePhotoIndex);
    setImageViewerOpen(true);
  };

  const downloadSamplePhoto = async () => {
    const photo = localPhotos[viewerPhotoIndex];
    if (!photo?.url) return;
    const sourceUrl = absoluteUrl(photo.url);
    const safeLabel = (photo.label || 'sample-photo').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const rawExtension = (photo.filename || sourceUrl.split('?')[0].split('/').pop() || '').split('.').pop()?.toLowerCase();
    const extension = rawExtension === 'png' || rawExtension === 'webp' ? rawExtension : 'jpg';
    const mimeType = extension === 'png' ? 'image/png' : extension === 'webp' ? 'image/webp' : 'image/jpeg';
    const filename = `stitchgrid-${safeLabel || 'sample-photo'}-${viewerPhotoIndex + 1}.${extension}`;
    try {
      const downloaded = await FileSystem.downloadAsync(sourceUrl, `${FileSystem.cacheDirectory}${filename}`);
      if (Platform.OS === 'android' && FileSystem.StorageAccessFramework) {
        const permission = await FileSystem.StorageAccessFramework.requestDirectoryPermissionsAsync();
        if (!permission.granted) {
          Alert.alert('Download cancelled', 'Choose a folder to save the sample photo.');
          return;
        }
        const base64 = await FileSystem.readAsStringAsync(downloaded.uri, { encoding: FileSystem.EncodingType.Base64 });
        const destination = await FileSystem.StorageAccessFramework.createFileAsync(permission.directoryUri, filename, mimeType);
        await FileSystem.writeAsStringAsync(destination, base64, { encoding: FileSystem.EncodingType.Base64 });
        Alert.alert('Photo downloaded', 'The sample photo has been saved to your selected folder.');
      } else {
        await Linking.openURL(sourceUrl);
        Alert.alert('Sample photo opened', 'Use the browser or system share menu to save this photo.');
      }
    } catch (error) {
      Alert.alert('Download failed', error instanceof Error ? error.message : 'Unable to download this sample photo.');
    }
  };

  const openDetails = (sample: Sample) => {
    setSelected(sample);
    setDetailsTab(isSupplier ? 'Sample Photos' : 'Details');
    setLocalPhotos([...(sample.photos || [])]);
    setActivePhotoIndex(0);
    setFeedback('');
    setFeedbackAction(null);
    setSupplierNoteDraft(sample.supplierNote || '');
    setSampleSpecsDraft({ fabric: sample.parsedMeta?.specifications?.fabric || '', color: sample.parsedMeta?.specifications?.color || '', sizes: sample.parsedMeta?.specifications?.sizes || '', finish: sample.parsedMeta?.specifications?.finish || '' });
    setSamplePriceDraft(String(sample.parsedMeta?.samplePrice ?? ''));
  };

  useEffect(() => {
    const targetOrderIdParam = Array.isArray(routeOrderId) ? routeOrderId[0] : routeOrderId;
    const targetPoNumber = Array.isArray(routePoNumber) ? routePoNumber[0] : routePoNumber;
    const targetOrderId = targetOrderIdParam || orders.find(order => String(order.poNumber).toLowerCase() === String(targetPoNumber || '').toLowerCase())?.id;
    if (!targetOrderId) return;

    // Suppliers can open their order's sample workspace; buyers jump straight
    // into the sample only after the supplier has submitted it for review.
    const orderSamples = samples
      .filter(sample => sample.purchaseOrderId === targetOrderId)
      .filter(sample => isSupplier || String(sample.status).toUpperCase() === 'DISPATCHED')
      .sort((a, b) => new Date(b.updatedAt || b.createdAt).getTime() - new Date(a.updatedAt || a.createdAt).getTime());
    const targetSample = orderSamples[0];
    const autoOpenKey = targetSample ? `${targetOrderId}:${targetSample.id}` : '';

    // Deep-link into the latest sample only once. Closing the sheet or
    // refreshing sample data must not reopen it automatically.
    if (targetSample && autoOpenedRouteSampleKey.current !== autoOpenKey) {
      autoOpenedRouteSampleKey.current = autoOpenKey;
      openDetails(targetSample);
    }
  }, [routeOrderId, routePoNumber, orders, samples, isSupplier]);

  const performSampleAction = async (sample: Sample, status: string, extra: Record<string, unknown> = {}) => {
    try {
      setSubmitting(true);
      await apiPatch(`/samples/${sample.id}`, { status, ...extra });
      // Close immediately after the successful submit. A later list refresh
      // must never keep the sheet open if a background GET fails or is limited.
      if (status === 'DISPATCHED') setSelected(null);
      await loadData(true);
      if (status !== 'DISPATCHED') {
        const refreshed = await apiGet<Sample[]>('/samples');
        const updated = refreshed.find(item => item.id === sample.id);
        setSamples(refreshed);
        setSelected(updated || null);
      }
      setFeedbackAction(null);
      setFeedback('');
      Alert.alert('Updated', status === 'APPROVED' ? 'Sample approved successfully.' : status === 'REVISION_REQUIRED' ? 'Revision request sent to supplier.' : 'Sample status updated.');
    } catch (e) {
      Alert.alert('Unable to update sample', e instanceof Error ? e.message : 'Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const runSamplePayment = async (sample: Sample, outcome: 'SUCCESS' | 'FAILED' | 'PENDING') => {
    try {
      setSubmitting(true);
      const result = await apiPost<{ message?: string }>(`/payments/samples/${sample.id}/test-payment`, { outcome });
      await loadData(true);
      Alert.alert(outcome === 'SUCCESS' ? 'Sample payment successful' : outcome === 'FAILED' ? 'Sample payment failed' : 'Sample payment pending', result?.message || 'This was a simulated test payment. No money was collected.');
    } catch (e) {
      Alert.alert('Sample payment could not be completed', e instanceof Error ? e.message : 'Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const saveSamplePrice = async () => {
    if (!selected) return;
    const price = Number(samplePriceDraft);
    if (!Number.isFinite(price) || price <= 0) {
      Alert.alert('Valid sample price required', 'Enter a sample price greater than zero.');
      return;
    }
    try {
      setSubmitting(true);
      await apiPatch(`/samples/${selected.id}`, { samplePrice: price });
      await loadData(true);
      const refreshed = await apiGet<Sample[]>('/samples');
      setSamples(refreshed);
      setSelected(refreshed.find(item => item.id === selected.id) || null);
      Alert.alert('Sample price saved', 'The buyer has been notified that the sample payment is due.');
    } catch (e) {
      Alert.alert('Unable to set sample price', e instanceof Error ? e.message : 'Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const saveSupplierNote = async () => {
    if (!selected) return;
    try {
      setSubmitting(true);
      await apiPatch(`/samples/${selected.id}`, { supplierNote: supplierNoteDraft.trim() });
      await loadData(true);
      const refreshed = await apiGet<Sample[]>('/samples');
      setSamples(refreshed);
      setSelected(refreshed.find(item => item.id === selected.id) || null);
      Alert.alert('Note saved', 'Your supplier note has been saved for the buyer.');
    } catch (e) {
      Alert.alert('Unable to save note', e instanceof Error ? e.message : 'Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const submitRequest = async () => {
    if (!selectedOrderId) {
      Alert.alert('Purchase order required', 'Select a purchase order for this sample request.');
      return;
    }
    if (!requestName.trim() || !requestQuantity.trim()) {
      Alert.alert('Missing details', 'Enter sample name and quantity.');
      return;
    }
    try {
      setSubmitting(true);
      await apiPost(`/orders/${selectedOrderId}/samples`, {
        sampleType: requestType,
        sampleName: requestName.trim(),
        quantity: requestQuantity.trim(),
        notes: requestNotes.trim(),
      });
      setRequestOpen(false);
      setRequestName('');
      setRequestQuantity('5 pcs');
      setRequestNotes('');
      await loadData(true);
      Alert.alert('Request sent', 'Your supplier has been notified about the sample request.');
    } catch (e) {
      Alert.alert('Request failed', e instanceof Error ? e.message : 'Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const uploadSamplePhoto = async () => {
    if (!selected) return;
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        Alert.alert('Permission required', 'Allow photo library access to upload sample photos.');
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsMultipleSelection: true,
        base64: true,
        quality: 0.75,
        selectionLimit: Math.max(1, 10 - localPhotos.length),
      });
      if (result.canceled) return;
      setUploading(true);
      const uploaded: Attachment[] = [];
      for (const [index, asset] of result.assets.entries()) {
        if (!asset.base64) continue;
        const mime = asset.mimeType || 'image/jpeg';
        const filename = asset.fileName || `sample-photo-${Date.now()}-${index}.jpg`;
        const upload = await apiPost<Attachment & { url: string }>('/upload', {
          filename,
          data: `data:${mime};base64,${asset.base64}`,
          label: ['Front View', 'Back View', 'Fabric Texture', 'Stitching Detail', 'Close-up', 'Label'][index % 6],
        });
        uploaded.push({ ...upload, url: absoluteUrl(upload.url) });
      }
      setLocalPhotos(current => [...current, ...uploaded].slice(0, 10));
      if (uploaded.length) setActivePhotoIndex(Math.min(9, localPhotos.length + uploaded.length - 1));
      Alert.alert('Photos added', `${uploaded.length} photo(s) added. Select Save as Draft or Submit to Buyer to save them to this sample.`);
    } catch (e) {
      Alert.alert('Upload failed', e instanceof Error ? e.message : 'Unable to upload photos.');
    } finally {
      setUploading(false);
    }
  };

  const saveSampleDraft = async () => {
    if (!selected) return;
    try {
      setSubmitting(true);
      await apiPatch(`/samples/${selected.id}`, { photos: localPhotos, specifications: sampleSpecsDraft });
      const refreshed = await apiGet<Sample[]>('/samples');
      setSamples(refreshed);
      setSelected(refreshed.find(item => item.id === selected.id) || null);
      Alert.alert('Draft saved', 'Sample photos have been saved. They are not yet submitted to the buyer.');
    } catch (e) {
      Alert.alert('Unable to save draft', e instanceof Error ? e.message : 'Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const submitSampleToBuyer = async () => {
    if (!selected) return;
    if (!localPhotos.length) {
      Alert.alert('Sample photos required', 'Upload at least one sample photo before submitting to the buyer.');
      return;
    }
    await performSampleAction(selected, 'DISPATCHED', {
      photos: localPhotos,
      specifications: sampleSpecsDraft,
      supplierNote: 'Sample photos submitted to buyer for review.',
    });
  };

  const markNotificationRead = async (item: NotificationItem) => {
    try {
      if (!item.readAt) {
        await apiPatch(`/notifications/${item.id}/read`, {});
        setNotifications(current => current.map(n => n.id === item.id ? { ...n, readAt: new Date().toISOString() } : n));
      }
      setNotificationsOpen(false);
    } catch (e) {
      Alert.alert('Notification error', e instanceof Error ? e.message : 'Unable to open notification.');
    }
  };

  useRealtimeRefresh(loadData, [
    'sample:created',
    'sample:updated',
    'payment:updated',
    'notification:new',
  ]);

  const navigate = (section: string) => {
    setDrawerOpen(false);
    if (section === 'home') router.replace(`/workspace?role=${isSupplier ? 'SUPPLIER' : 'BUYER'}` as any);
    else if (isSupplier) router.replace({ pathname: '/supplier/[section]', params: { section } } as any);
    else router.replace({ pathname: '/buyer/[section]', params: { section } } as any);
  };

  const partnerName = (sample: Sample) => isSupplier
    ? sample.purchaseOrder?.buyer?.name || 'Buyer'
    : sample.purchaseOrder?.supplier?.name || 'Supplier';
  const productName = (sample: Sample) => (sample.sampleName || sample.purchaseOrder?.items?.[0]?.name || 'Apparel Sample').replace(/(?:\s*-\s*Supplier Quote)+\s*$/i, '').trim();
  const orderNumber = (sample: Sample) => (sample.purchaseOrder?.poNumber || sample.purchaseOrderId || '—').replace(/^SG-/, '');

  const header = (
    <AppHeader
      role={isSupplier ? 'SUPPLIER' : 'BUYER'}
      activeSection="samples"
      unreadCount={unreadCount}
      onNotificationPress={() => setNotificationsOpen(true)}
      onLayout={event => setHeaderHeight(event.nativeEvent.layout.height)}
    />
  );

  const tabCount = (tab: string) => {
    if (tab === 'All') return samples.length;
    return samples.filter(s => statusLabel(s.status, !!isSupplier) === tab).length;
  };

  const tabDisplayLabel = (tab: string) => {
    const label = !isSupplier && tab === 'New Samples' ? 'New' : tab;
    return `${label} (${tabCount(tab)})`;
  };

  return (
    <View style={styles.screen}>
      <LinearGradient
        colors={['#FAF8FF', '#F3ECFF', '#EFE6FF']}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 1 }}
        style={styles.fullFill}
      />
      {header}
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void loadData(true); }} tintColor={PURPLE} />}
      >
        <ImageBackground source={SUPPLIER_SAMPLES_HERO_IMG} style={styles.supplierSamplesHero} imageStyle={styles.supplierSamplesHeroBg} resizeMode="cover">
          <View style={styles.supplierSamplesHeroInner}>
            <View style={styles.supplierSamplesHeroCopy}>
              <Text style={styles.supplierSamplesHeroTitle}>Samples</Text>
              <Text style={styles.supplierSamplesHeroSubtitle}>
                {isSupplier
                  ? 'Review prototype specifications, inspect buyer feedback, and dispatch physical samples.'
                  : 'Check product samples and approve them before making bulk order.'}
              </Text>
              {!isSupplier && (
                <Pressable style={styles.heroRequestButton} onPress={() => {
                  const buyerOrders = orders.filter(order => order.status !== 'CANCELLED');
                  if (!buyerOrders.length) {
                    Alert.alert('No purchase orders', 'Samples must be linked to an active purchase order.');
                    return;
                  }
                  setSelectedOrderId(buyerOrders[0].id);
                  setRequestName(buyerOrders[0].items?.[0]?.name || 'Apparel Sample');
                  setRequestOpen(true);
                }}>
                  <MaterialCommunityIcons name="plus" size={19} color="#FFFFFF" />
                  <Text style={styles.heroRequestText}>Request Sample</Text>
                </Pressable>
              )}
            </View>
          </View>
        </ImageBackground>

        <View style={styles.searchRow}>
          <View style={styles.searchBox}>
            <MaterialCommunityIcons name="magnify" size={20} color="#5F6775" />
            <TextInput value={search} onChangeText={setSearch} placeholder={isSupplier ? 'Search by sample, buyer or order...' : 'Search by sample name, supplier...'} placeholderTextColor="#7A8190" style={styles.searchInput} />
            {search.length > 0 && <Pressable onPress={() => setSearch('')}><MaterialCommunityIcons name="close-circle" size={18} color="#9AA1AA" /></Pressable>}
          </View>
          <Pressable ref={filterButtonRef} style={styles.filterButton} onPress={() => {
            filterButtonRef.current?.measureInWindow((x, y, width, height) => {
              setFilterPosition({ top: y + height + 6, left: Math.max(12, Math.min(x + width - 280, Dimensions.get('window').width - 292)) });
              setDraftStatus(statusFilter); setDraftType(sampleTypeFilter); setDraftSort(sortBy); setFilterOpen(true);
            });
          }}>
            <MaterialCommunityIcons name="tune-variant" size={20} color="#3B4252" />
          </Pressable>
        </View>


        {loading ? (
          <ListSkeleton count={3} variant="stacked" />
        ) : error ? (
          <View style={styles.stateCard}>
            <MaterialCommunityIcons name="cloud-alert-outline" size={26} color="#8B929C" />
            <Text style={styles.stateTitle}>Couldn't load samples</Text>
            <Text style={styles.stateText}>{error}</Text>
            <Pressable style={styles.retryButton} onPress={() => void loadData()}><Text style={styles.retryText}>Try Again</Text></Pressable>
          </View>
        ) : visibleSamples.length === 0 ? (
          <View style={styles.stateCard}>
            <MaterialCommunityIcons name="hanger" size={34} color="#A0A6B0" />
            <Text style={styles.stateTitle}>No samples found</Text>
            <Text style={styles.stateText}>{search || statusFilter.length > 0 || sampleTypeFilter.length > 0 ? 'Try changing your search or filters.' : isSupplier ? 'Sample requests from buyers will appear here.' : 'Request a sample from one of your active purchase orders.'}</Text>
            {(search || statusFilter.length > 0 || sampleTypeFilter.length > 0) && <Pressable style={styles.retryButton} onPress={() => { setSearch(''); setStatusFilter([]); setSampleTypeFilter([]); }}><Text style={styles.retryText}>Clear Filters</Text></Pressable>}
          </View>
        ) : visibleSamples.map(sample => {
          const colors = statusColors(sample.status);
          const isChecking = (sample.status === 'IN_PROGRESS' || sample.status === 'DISPATCHED') && !isSupplier;
          const hasMultiActions = (!isSupplier && sample.status === 'DISPATCHED') || (isSupplier && (sample.status === 'REQUESTED' || sample.status === 'IN_PROGRESS' || sample.status === 'REVISION_REQUIRED'));
          return (
            <View key={sample.id} style={styles.sampleCard}>
              <View style={styles.sampleMainRow}>
                <Pressable style={styles.samplePhotoWrap} onPress={() => openDetails(sample)} accessibilityRole="button" accessibilityLabel={`View ${productName(sample)} sample photos`}>
                  {sample.photos?.[0]?.url ? (
                    <Image source={{ uri: absoluteUrl(sample.photos[0].url) }} style={styles.samplePhoto} resizeMode="cover" />
                  ) : sample.purchaseOrder?.quotation?.rfq?.sampleImageUrl ? (
                    <Image source={{ uri: absoluteUrl(sample.purchaseOrder.quotation.rfq.sampleImageUrl) }} style={styles.samplePhoto} resizeMode="cover" />
                  ) : <MaterialCommunityIcons name="tshirt-crew" size={40} color="#A77AD5" />}
                  {(sample.photos?.length || 0) > 0 && <View style={styles.samplePhotoCount}><Text style={styles.samplePhotoCountText}>Actual Sample</Text></View>}
                  {!(sample.photos?.length) && !!sample.purchaseOrder?.quotation?.rfq?.sampleImageUrl && <View style={styles.samplePhotoCount}><Text style={styles.samplePhotoCountText}>Buyer Reference</Text></View>}
                </Pressable>
                <View style={styles.sampleCardBody}>
                  <View style={styles.sampleCardHeading}>
                    <View style={styles.sampleTitleBlock}>
                      <Text numberOfLines={2} style={styles.sampleCardTitle}>{productName(sample)}</Text>
                      <View style={styles.samplePartnerLine}>
                        <MaterialCommunityIcons name="domain" size={13} color="#6B7280" />
                        <Text numberOfLines={1} style={styles.cardMetaText}>{isSupplier ? 'Buyer' : 'Supplier'}: <Text style={styles.strong}>{partnerName(sample)}</Text></Text>
                        <MaterialCommunityIcons name="check-decagram" size={14} color={PURPLE} />
                      </View>
                    </View>
                    <View style={[styles.compactStatusBadge, { backgroundColor: isChecking ? '#EFE7FF' : colors.bg }]}>
                      {sample.status === 'APPROVED' ? (
                        <MaterialCommunityIcons name="check-circle" size={13} color={colors.text} />
                      ) : isChecking ? (
                        <MaterialCommunityIcons name="timer-sand" size={12} color={PURPLE} />
                      ) : null}
                      <Text numberOfLines={1} style={[styles.compactStatusText, { color: isChecking ? PURPLE : colors.text }]}>{statusLabel(sample.status, !!isSupplier)}</Text>
                    </View>
                  </View>
                  <View style={styles.compactInfoGrid}>
                    <View style={styles.compactInfoCell}><MaterialCommunityIcons name="receipt-text-outline" size={14} color="#6B7280" /><Text numberOfLines={1} style={styles.compactInfoText}><Text style={styles.strong}>{orderNumber(sample)}</Text></Text></View>
                    <View style={styles.compactInfoCell}><MaterialCommunityIcons name="archive-outline" size={14} color="#6B7280" /><Text numberOfLines={1} style={styles.compactInfoText}>Qty: <Text style={styles.strong}>{sample.quantity || '5 pcs'}</Text></Text></View>
                    <View style={styles.compactInfoCell}><MaterialCommunityIcons name="tag-outline" size={14} color="#6B7280" /><Text numberOfLines={1} style={styles.compactInfoText}><Text style={styles.strong}>{sample.sampleType || 'Final Sample'}</Text></Text></View>
                    <View style={styles.compactInfoCell}><MaterialCommunityIcons name="calendar-month-outline" size={14} color="#6B7280" /><Text numberOfLines={1} style={styles.compactInfoText}><Text style={styles.strong}>{dateLabel(sample.parsedMeta?.dueDate || sample.purchaseOrder?.expectedDate)}</Text></Text></View>
                  </View>
                  {!hasMultiActions && (
                    <View style={styles.singleCardActionRow}>
                      <Pressable style={styles.singleViewButton} onPress={() => openDetails(sample)}>
                        <MaterialCommunityIcons name="eye-outline" size={15} color={PURPLE} />
                        <Text numberOfLines={1} style={styles.cardViewButtonText}>View Details</Text>
                      </Pressable>
                    </View>
                  )}
                </View>
              </View>
              {hasMultiActions && (
                <View style={styles.cardActionRow}>
                  {!isSupplier && (
                    <Pressable style={styles.cardViewButton} onPress={() => openDetails(sample)}>
                      <MaterialCommunityIcons name="eye-outline" size={14} color={PURPLE} />
                      <Text numberOfLines={1} adjustsFontSizeToFit style={styles.cardViewButtonText}>View Details</Text>
                    </Pressable>
                  )}
                  {!isSupplier && sample.status === 'DISPATCHED' && (
                    <Pressable style={styles.cardApproveButton} onPress={() => performSampleAction(sample, 'APPROVED', { feedback: 'Sample approved by buyer.' })} disabled={submitting}>
                      <MaterialCommunityIcons name="check" size={14} color="#FFFFFF" />
                      <Text numberOfLines={1} adjustsFontSizeToFit style={styles.cardApproveButtonText}>Approve</Text>
                    </Pressable>
                  )}
                  {!isSupplier && sample.status === 'DISPATCHED' && (
                    <Pressable style={styles.cardChangesButton} onPress={() => { openDetails(sample); setFeedbackAction('REVISION_REQUIRED'); }}>
                      <MaterialCommunityIcons name="refresh" size={14} color={PURPLE} />
                      <Text numberOfLines={1} adjustsFontSizeToFit style={styles.cardChangesButtonText}>Ask for Changes</Text>
                    </Pressable>
                  )}
                  {isSupplier && (sample.status === 'REQUESTED' || sample.status === 'IN_PROGRESS' || sample.status === 'REVISION_REQUIRED') && (
                    <Pressable style={[styles.cardApproveButton, styles.supplierMarkReadyButton]} onPress={() => {
                      if (!(sample.photos || []).length) {
                        openDetails(sample);
                        setDetailsTab('Sample Photos');
                        Alert.alert('Sample photos required', 'Upload at least one sample photo, save the draft, then mark it ready for the buyer.');
                        return;
                      }
                      void performSampleAction(sample, 'DISPATCHED', { supplierNote: 'Sample marked as ready and submitted to buyer.' });
                    }} disabled={submitting}>
                      <Text style={styles.cardApproveButtonText}>Mark Ready</Text>
                    </Pressable>
                  )}
                </View>
              )}
            </View>
          );
        })}
        <View style={{ height: 10 }} />
      </ScrollView>

      <AppBottomNav role={isSupplier ? 'SUPPLIER' : 'BUYER'} activeSection="samples" onNavigate={navigate} onLayout={event => setBottomHeight(event.nativeEvent.layout.height)} />



      <Modal visible={filterOpen} transparent animationType="fade" statusBarTranslucent onRequestClose={() => setFilterOpen(false)}>
        <View style={styles.filterOverlay}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setFilterOpen(false)} />
          <View style={[styles.filterPopup, { top: filterPosition.top, left: filterPosition.left, maxHeight: Math.max(260, Dimensions.get('window').height - filterPosition.top - bottomHeight - insets.bottom - 16) }]}>
            <View style={styles.filterPopupHeader}>
              <Text style={styles.sheetTitle}>Filter Samples</Text>
              <Pressable onPress={() => setFilterOpen(false)} hitSlop={8}><MaterialCommunityIcons name="close" size={21} color="#68727F" /></Pressable>
            </View>
            <ScrollView nestedScrollEnabled showsVerticalScrollIndicator={false} style={styles.filterPopupScroll}>
              <Text style={styles.sectionLabel}>FILTER BY STATUS</Text>
              <Pressable style={styles.filterCheckRow} onPress={() => setDraftStatus([])}>
                <MaterialCommunityIcons name={draftStatus.length === 0 ? 'checkbox-marked' : 'checkbox-blank-outline'} size={20} color={draftStatus.length === 0 ? PURPLE : '#87919D'} />
                <Text style={[styles.filterCheckText, draftStatus.length === 0 && styles.filterCheckTextActive]}>All</Text>
              </Pressable>
              {(isSupplier ? SUPPLIER_TABS : BUYER_TABS).filter(tab => tab !== 'All').map(tab => <Pressable key={tab} style={styles.filterCheckRow} onPress={() => setDraftStatus(current => current.includes(tab) ? current.filter(value => value !== tab) : [...current, tab])}>
                <MaterialCommunityIcons name={draftStatus.includes(tab) ? 'checkbox-marked' : 'checkbox-blank-outline'} size={20} color={draftStatus.includes(tab) ? PURPLE : '#87919D'} />
                <Text style={[styles.filterCheckText, draftStatus.includes(tab) && styles.filterCheckTextActive]}>{tab}</Text>
              </Pressable>)}
              <Text style={styles.sectionLabel}>SAMPLE TYPE</Text>
              <Pressable style={styles.filterCheckRow} onPress={() => setDraftType([])}>
                <MaterialCommunityIcons name={draftType.length === 0 ? 'checkbox-marked' : 'checkbox-blank-outline'} size={20} color={draftType.length === 0 ? PURPLE : '#87919D'} />
                <Text style={[styles.filterCheckText, draftType.length === 0 && styles.filterCheckTextActive]}>All</Text>
              </Pressable>
              {SAMPLE_TYPES.map(type => <Pressable key={type} style={styles.filterCheckRow} onPress={() => setDraftType(current => current.includes(type) ? current.filter(value => value !== type) : [...current, type])}>
                <MaterialCommunityIcons name={draftType.includes(type) ? 'checkbox-marked' : 'checkbox-blank-outline'} size={20} color={draftType.includes(type) ? PURPLE : '#87919D'} />
                <Text style={[styles.filterCheckText, draftType.includes(type) && styles.filterCheckTextActive]}>{type}</Text>
              </Pressable>)}
              <Text style={styles.sectionLabel}>SORT BY</Text>
              {[{ label: 'Newest First', value: 'newest' }, { label: 'Oldest First', value: 'oldest' }].map(item => <Pressable key={item.value} style={styles.filterCheckRow} onPress={() => setDraftSort(item.value as 'newest' | 'oldest')}>
                <MaterialCommunityIcons name={draftSort === item.value ? 'radiobox-marked' : 'radiobox-blank'} size={20} color={draftSort === item.value ? PURPLE : '#87919D'} />
                <Text style={[styles.filterCheckText, draftSort === item.value && styles.filterCheckTextActive]}>{item.label}</Text>
              </Pressable>)}
            </ScrollView>
            <View style={styles.filterPopupActions}>
              <Pressable style={styles.secondaryButton} onPress={() => { setDraftStatus([]); setDraftType([]); setDraftSort('newest'); }}><Text style={styles.secondaryButtonText}>Reset</Text></Pressable>
              <Pressable style={styles.approveButton} onPress={() => { setStatusFilter(draftStatus); setSampleTypeFilter(draftType); setSortBy(draftSort); setFilterOpen(false); }}><Text style={styles.approveButtonText}>Apply</Text></Pressable>
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={notificationsOpen} transparent animationType="fade" onRequestClose={() => setNotificationsOpen(false)}>
        <Pressable style={styles.modalBackdrop} onPress={() => setNotificationsOpen(false)}>
          <Pressable style={styles.sheet} onPress={() => { }}>
            <View style={styles.sheetHeader}><Text style={styles.sheetTitle}>Notifications</Text><Pressable onPress={() => setNotificationsOpen(false)}><MaterialCommunityIcons name="close" size={24} color="#68727F" /></Pressable></View>
            <ScrollView style={styles.notificationList} showsVerticalScrollIndicator={false}>
              {notifications.length === 0 ? <Text style={styles.emptyText}>No notifications yet.</Text> : notifications.map(item => (
                <Pressable key={item.id} onPress={() => markNotificationRead(item)} style={[styles.notificationItem, !item.readAt && styles.notificationUnread]}>
                  <MaterialCommunityIcons name="bell-outline" size={20} color={PURPLE} />
                  <View style={{ flex: 1 }}><Text style={styles.notificationTitle}>{item.title}</Text><Text style={styles.notificationBody}>{item.body}</Text><Text style={styles.notificationDate}>{dateLabel(item.createdAt)}</Text></View>
                  {!item.readAt && <View style={styles.unreadDot} />}
                </Pressable>
              ))}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>

      <Modal visible={requestOpen} transparent animationType="slide" onRequestClose={() => setRequestOpen(false)}>
        <KeyboardAvoidingView style={styles.modalBackdrop} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <View style={[styles.formSheet, { paddingBottom: Math.max(insets.bottom, 18) }]}>
            <View style={styles.sheetHeader}><Text style={styles.sheetTitle}>Request Physical Sample</Text><Pressable onPress={() => setRequestOpen(false)}><MaterialCommunityIcons name="close" size={24} color="#68727F" /></Pressable></View>
            <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              <Text style={styles.formLabel}>PURCHASE ORDER *</Text>
              <Pressable style={styles.formSelect} onPress={() => setOrderPickerOpen(value => !value)}>
                <Text style={styles.formSelectText}>{orders.find(order => order.id === selectedOrderId)?.poNumber || 'Select purchase order'}</Text><MaterialCommunityIcons name="chevron-down" size={22} color="#7B8491" />
              </Pressable>
              {orderPickerOpen && <View style={styles.orderOptions}>{orders.filter(order => order.status !== 'CANCELLED').map(order => <Pressable key={order.id} style={styles.orderOption} onPress={() => { setSelectedOrderId(order.id); setRequestName(order.items?.[0]?.name || 'Apparel Sample'); setOrderPickerOpen(false); }}><Text style={styles.orderOptionTitle}>{order.poNumber}</Text><Text style={styles.orderOptionSub}>{order.supplier?.name || 'Supplier'} • {order.items?.[0]?.name || 'Garment'}</Text></Pressable>)}</View>}
              <Text style={styles.formLabel}>SAMPLE NAME / GARMENT ITEM *</Text>
              <TextInput accessibilityLabel="Sample name" value={requestName} onChangeText={setRequestName} placeholder="e.g. Heavyweight Hoodie" style={styles.formInput} />
              <Text style={styles.formLabel}>SAMPLE TYPE *</Text>
              <View style={styles.chipWrap}>{SAMPLE_TYPES.map(type => <Pressable key={type} onPress={() => setRequestType(type)} style={[styles.choiceChip, requestType === type && styles.choiceChipActive]}><Text style={[styles.choiceText, requestType === type && styles.choiceTextActive]}>{type}</Text></Pressable>)}</View>
              <Text style={styles.formLabel}>QUANTITY REQUIRED *</Text>
              <TextInput value={requestQuantity} onChangeText={setRequestQuantity} placeholder="e.g. 5 pcs, 3 sets" style={styles.formInput} />
              <Text style={styles.formLabel}>INSPECTION NOTES & SPECIFICATIONS</Text>
              <TextInput value={requestNotes} onChangeText={setRequestNotes} placeholder="Fabric, GSM, colour, measurements, stitching and finishing requirements..." multiline numberOfLines={4} textAlignVertical="top" style={[styles.formInput, styles.notesInput]} />
              <Pressable style={[styles.primaryButton, submitting && { opacity: 0.6 }]} onPress={submitRequest} disabled={submitting}>
                {submitting ? <ActivityIndicator color="#fff" /> : <MaterialCommunityIcons name="send" size={20} color="#fff" />}
                <Text style={styles.primaryButtonText}>{submitting ? 'Sending...' : 'Send Sample Request'}</Text>
              </Pressable>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <Modal visible={imageViewerOpen} animationType="fade" onRequestClose={() => setImageViewerOpen(false)} statusBarTranslucent>
        <View style={styles.imageViewer}>
          <View style={styles.imageViewerHeader}>
            <Pressable style={styles.viewerIconButton} onPress={() => setImageViewerOpen(false)} accessibilityRole="button" accessibilityLabel="Close photo viewer">
              <MaterialCommunityIcons name="close" size={25} color="#FFFFFF" />
            </Pressable>
            <Text style={styles.viewerCounter}>{localPhotos.length ? `${viewerPhotoIndex + 1} / ${localPhotos.length}` : '0 / 0'}</Text>
            <Pressable style={styles.viewerIconButton} onPress={() => void downloadSamplePhoto()} disabled={!localPhotos[viewerPhotoIndex]?.url} accessibilityRole="button" accessibilityLabel="Download current sample photo">
              <MaterialCommunityIcons name="download" size={23} color="#FFFFFF" />
            </Pressable>
          </View>
          <ScrollView horizontal pagingEnabled contentOffset={{ x: viewerPhotoIndex * viewerWidth, y: 0 }} showsHorizontalScrollIndicator={false} onMomentumScrollEnd={event => {
            const nextIndex = Math.round(event.nativeEvent.contentOffset.x / event.nativeEvent.layoutMeasurement.width);
            const safeIndex = Math.max(0, Math.min(localPhotos.length - 1, nextIndex));
            setViewerPhotoIndex(safeIndex);
            setActivePhotoIndex(safeIndex);
          }}>
            {localPhotos.map((photo, index) => (
              <View key={photo.url + index} style={[styles.viewerPage, { width: viewerWidth }]}>
                <Image source={{ uri: absoluteUrl(photo.url) }} style={styles.viewerImage} resizeMode="contain" />
                <Text style={styles.viewerPhotoLabel}>{photo.label || 'Sample Photo'}</Text>
              </View>
            ))}
          </ScrollView>
          {localPhotos.length > 1 && <View style={styles.viewerHint}><Text style={styles.viewerHintText}>Swipe to view more photos</Text></View>}
        </View>
      </Modal>

      <Modal visible={!!selected && !imageViewerOpen} transparent animationType="slide" onRequestClose={() => setSelected(null)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.detailsSheet, { paddingBottom: Math.max(insets.bottom, 14) }]}>
            <View style={styles.sheetHeader}><Pressable style={styles.detailBackButton} onPress={() => setSelected(null)}><MaterialCommunityIcons name="arrow-left" size={24} color="#273244" /><Text style={styles.sheetTitle}>Sample Details</Text></Pressable><View style={[styles.statusBadge, { backgroundColor: selected ? statusColors(selected.status).bg : '#FFF8E7', borderColor: selected ? statusColors(selected.status).border : '#F1E1A5' }]}><Text style={[styles.statusBadgeText, { color: selected ? statusColors(selected.status).text : '#8B5A00' }]}>{selected ? statusLabel(selected.status, !!isSupplier) : ''}</Text></View></View>
            {selected && <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              <View style={styles.photoHero}>
                {localPhotos[activePhotoIndex]?.url ? <Pressable onPress={openImageViewer} accessibilityRole="button" accessibilityLabel="View supplier sample photo full screen"><Image source={{ uri: absoluteUrl(localPhotos[activePhotoIndex].url) }} style={styles.heroImage} resizeMode="contain" /></Pressable> : selected.purchaseOrder?.quotation?.rfq?.sampleImageUrl ? <Image source={{ uri: absoluteUrl(selected.purchaseOrder.quotation.rfq.sampleImageUrl) }} style={styles.heroImage} resizeMode="contain" /> : <View style={styles.photoPlaceholder}><MaterialCommunityIcons name="hanger" size={34} color="#A8B1BE" /><Text style={styles.photoPlaceholderTitle}>Sample View (0/0)</Text><Text style={styles.photoPlaceholderText}>Photos pending from supplier</Text></View>}
                {localPhotos.length > 1 && <><Pressable style={styles.photoPrev} accessibilityRole="button" accessibilityLabel="Previous sample photo" onPress={() => setActivePhotoIndex(index => (index - 1 + localPhotos.length) % localPhotos.length)}><MaterialCommunityIcons name="chevron-left" size={28} color="#fff" /></Pressable><Pressable style={styles.photoNext} accessibilityRole="button" accessibilityLabel="Next sample photo" onPress={() => setActivePhotoIndex(index => (index + 1) % localPhotos.length)}><MaterialCommunityIcons name="chevron-right" size={28} color="#fff" /></Pressable></>}
                {localPhotos.length > 0 && <View style={styles.photoCounter}><Text style={styles.photoCounterText}>{localPhotos[activePhotoIndex]?.label || 'Supplier Sample'} ({activePhotoIndex + 1}/{localPhotos.length})</Text></View>}
              </View>
              <View style={styles.detailTitleRow}>
                <Text style={styles.detailProductTitle}>{productName(selected)}</Text>
                <View style={[styles.statusBadge, { backgroundColor: statusColors(selected.status).bg, borderColor: statusColors(selected.status).border }]}><Text style={[styles.statusBadgeText, { color: statusColors(selected.status).text }]}>{statusLabel(selected.status, !!isSupplier)}</Text></View>
              </View>
              <View style={styles.detailMeta}>
                <Text style={styles.detailMetaText}>Supplier: <Text style={styles.strong}>{selected.purchaseOrder?.supplier?.name || '—'}</Text></Text>
                <Text style={styles.detailMetaText}>Buyer: <Text style={styles.strong}>{selected.purchaseOrder?.buyer?.name || '—'}</Text></Text>
                <Text style={styles.detailMetaText}><Text style={styles.strong}>{orderNumber(selected)}</Text></Text>
                <Text style={styles.detailMetaText}><Text style={styles.strong}>{selected.sampleType || 'Final Sample'}</Text></Text>
                <Text style={styles.detailMetaText}>Qty: <Text style={styles.strong}>{selected.quantity || '5 pcs'}</Text></Text>
                <Text style={styles.detailMetaText}><Text style={styles.strong}>{dateLabel(selected.parsedMeta?.dueDate || selected.purchaseOrder?.expectedDate)}</Text></Text>
                <Text style={styles.detailMetaText}>Sent on: <Text style={styles.strong}>{dateLabel(selected.createdAt)}</Text></Text>
              </View>
              <View style={styles.detailTabs}>
                {(['Sample Photos', 'Buyer Reference', 'Details', isSupplier ? 'Buyer Note' : 'Supplier Note', 'Files', 'History'] as const).map(tab => <Pressable key={tab} onPress={() => setDetailsTab(tab)} style={[styles.detailTab, detailsTab === tab && styles.detailTabActive]}><Text style={[styles.detailTabText, detailsTab === tab && styles.detailTabTextActive]}>{tab}</Text></Pressable>)}
              </View>
              {detailsTab === 'Sample Photos' && (
                <View style={styles.tabPanel}>
                  {isSupplier ? <>
                    <Text style={styles.sectionLabel}>UPLOAD SAMPLE PHOTOS</Text>
                    <Text style={styles.uploadHelp}>Add clear photos of the sample (front, back, fabric, close-up, etc.). JPG or PNG, up to 10 photos.</Text>
                    <Pressable style={styles.uploadDropzone} onPress={uploadSamplePhoto} disabled={uploading || localPhotos.length >= 10}>
                      {uploading ? <ActivityIndicator color={PURPLE} size="large" /> : <MaterialCommunityIcons name="cloud-upload-outline" size={38} color={PURPLE} />}
                      <Text style={styles.uploadTitle}>{uploading ? 'Uploading photos...' : 'Choose Photos'}</Text>
                      <Text style={styles.uploadHelp}>Select images from your device</Text>
                    </Pressable>
                    {localPhotos.length ? <View style={styles.photoGrid}>{localPhotos.map((photo, index) => <Pressable key={photo.url + index} accessibilityRole="button" accessibilityLabel={`Show sample photo ${index + 1} of ${localPhotos.length}${photo.label ? `, ${photo.label}` : ''}`} accessibilityState={{ selected: activePhotoIndex === index }} onPress={() => setActivePhotoIndex(index)}><Image accessible={false} source={{ uri: absoluteUrl(photo.url) }} style={[styles.photoThumb, activePhotoIndex === index && styles.photoThumbActive]} /></Pressable>)}</View> : <Text style={styles.emptyUpload}>No photos uploaded yet. Select files above to preview front, back, fabric and close-up angles.</Text>}
                    <View style={{ gap: 9, marginTop: 18 }}>
                      <Text style={styles.sectionLabel}>SAMPLE SPECIFICATIONS (OPTIONAL)</Text>
                      <Text style={styles.uploadHelp}>Add the actual sample details so the buyer can review them.</Text>
                      <TextInput value={sampleSpecsDraft.fabric} onChangeText={value => setSampleSpecsDraft(current => ({ ...current, fabric: value }))} placeholder="Fabric (e.g. 100% cotton)" style={styles.formInput} />
                      <TextInput value={sampleSpecsDraft.color} onChangeText={value => setSampleSpecsDraft(current => ({ ...current, color: value }))} placeholder="Color (e.g. Navy Blue)" style={styles.formInput} />
                      <TextInput value={sampleSpecsDraft.sizes} onChangeText={value => setSampleSpecsDraft(current => ({ ...current, sizes: value }))} placeholder="Sizes (e.g. S, M, L, XL)" style={styles.formInput} />
                      <TextInput value={sampleSpecsDraft.finish} onChangeText={value => setSampleSpecsDraft(current => ({ ...current, finish: value }))} placeholder="Finish (e.g. Bio-washed)" style={styles.formInput} />
                    </View>
                    <View style={styles.samplePhotoActions}>
                      <Pressable style={[styles.secondaryButton, { flex: 1 }]} onPress={saveSampleDraft} disabled={submitting || uploading}><Text style={styles.secondaryButtonText}>{submitting ? 'Saving...' : 'Save as Draft'}</Text></Pressable>
                      <Pressable style={styles.approveButton} onPress={submitSampleToBuyer} disabled={submitting || uploading}><Text style={styles.approveButtonText}>{submitting ? 'Submitting...' : 'Submit to Buyer'}</Text></Pressable>
                    </View>
                  </> : <>
                    <Text style={styles.sectionLabel}>SAMPLE PHOTOS</Text>
                    {localPhotos.length ? <View style={styles.photoGrid}>{localPhotos.map((photo, index) => <Pressable key={photo.url + index} accessibilityRole="button" accessibilityLabel={`Show sample photo ${index + 1} of ${localPhotos.length}${photo.label ? `, ${photo.label}` : ''}`} accessibilityState={{ selected: activePhotoIndex === index }} onPress={() => setActivePhotoIndex(index)}><Image accessible={false} source={{ uri: absoluteUrl(photo.url) }} style={[styles.photoThumb, activePhotoIndex === index && styles.photoThumbActive]} /></Pressable>)}</View> : <Text style={styles.emptyUpload}>The supplier has not uploaded sample photos yet.</Text>}
                  </>}
                </View>
              )}
              {detailsTab === 'Buyer Reference' && (
                <View style={styles.tabPanel}>
                  <Text style={styles.sectionLabel}>BUYER'S ORIGINAL RFQ REFERENCE</Text>
                  {selected.purchaseOrder?.quotation?.rfq?.sampleImageUrl ? (
                    <Image source={{ uri: absoluteUrl(selected.purchaseOrder.quotation.rfq.sampleImageUrl) }} style={styles.buyerReferenceImage} resizeMode="contain" />
                  ) : (
                    <Text style={styles.emptyText}>Buyer did not upload a reference image with this RFQ.</Text>
                  )}
                  <Text style={styles.uploadHelp}>This is the design reference shared by the buyer. Supplier's actual sample photos are shown separately under Sample Photos.</Text>
                </View>
              )}
              {detailsTab === 'Details' && (
                <View style={styles.tabPanel}>
                  <Text style={styles.sectionLabel}>SAMPLE INFORMATION</Text>
                  <View style={styles.detailInfoRow}><Text style={styles.muted}>Product</Text><Text style={styles.strong}>{productName(selected)}</Text></View>
                  {!!selected.parsedMeta?.specifications?.fabric && <View style={styles.detailInfoRow}><Text style={styles.muted}>Fabric</Text><Text style={styles.strong}>{selected.parsedMeta.specifications.fabric}</Text></View>}
                  {!!selected.parsedMeta?.specifications?.color && <View style={styles.detailInfoRow}><Text style={styles.muted}>Color</Text><Text style={styles.strong}>{selected.parsedMeta.specifications.color}</Text></View>}
                  {!!selected.parsedMeta?.specifications?.sizes && <View style={styles.detailInfoRow}><Text style={styles.muted}>Sizes</Text><Text style={styles.strong}>{selected.parsedMeta.specifications.sizes}</Text></View>}
                  {!!selected.parsedMeta?.specifications?.finish && <View style={styles.detailInfoRow}><Text style={styles.muted}>Finish</Text><Text style={styles.strong}>{selected.parsedMeta.specifications.finish}</Text></View>}
                  <View style={styles.detailInfoRow}><Text style={styles.muted}>Quantity</Text><Text style={styles.strong}>{selected.quantity || '5 pcs'}</Text></View>
                  <View style={styles.detailInfoRow}><Text style={styles.muted}>Order ID</Text><Text style={styles.strong}>{selected.purchaseOrder?.poNumber || orderNumber(selected)}</Text></View>
                  <View style={styles.detailInfoRow}><Text style={styles.muted}>Sample Type</Text><Text style={styles.strong}>{selected.sampleType || 'Final Sample'}</Text></View>
                  <View style={styles.detailInfoRow}><Text style={styles.muted}>Due Date</Text><Text style={styles.strong}>{dateLabel(selected.parsedMeta?.dueDate || selected.purchaseOrder?.expectedDate)}</Text></View>
                  {isSupplier && selected.status !== 'APPROVED' && Number(selected.parsedMeta?.samplePrice || 0) > 0 ? (
                    <View style={{ gap: 9, marginTop: 14 }}>
                      <Text style={styles.sectionLabel}>SAMPLE PRICE FROM ACCEPTED QUOTATION</Text>
                      <View style={styles.detailInfoRow}>
                        <Text style={styles.muted}>Agreed sample price</Text>
                        <Text style={styles.strong}>₹{Number(selected.parsedMeta?.samplePrice ?? 0).toLocaleString('en-IN')}</Text>
                      </View>
                      <Text style={styles.uploadHelp}>This price was already submitted with your quotation and is shared with the buyer. You do not need to enter it again.</Text>
                    </View>
                  ) : isSupplier && selected.status !== 'APPROVED' ? (
                    <View style={{ gap: 9, marginTop: 14 }}>
                      <Text style={styles.sectionLabel}>SAMPLE PRICE (INR)</Text>
                      <TextInput value={samplePriceDraft} onChangeText={setSamplePriceDraft} placeholder="Enter sample amount" keyboardType="decimal-pad" style={styles.formInput} />
                      <Pressable style={styles.approveButton} onPress={saveSamplePrice} disabled={submitting}><Text style={styles.approveButtonText}>{submitting ? 'Saving...' : 'Set Sample Price'}</Text></Pressable>
                    </View>
                  ) : null}
                  {!isSupplier && selected.parsedMeta?.samplePrice ? <View style={styles.detailInfoRow}><Text style={styles.muted}>Sample price</Text><Text style={styles.strong}>₹{Number(selected.parsedMeta.samplePrice).toLocaleString('en-IN')}</Text></View> : null}
                  {selected.parsedMeta?.samplePaymentStatus ? <View style={styles.detailInfoRow}><Text style={styles.muted}>Sample payment</Text><Text style={styles.strong}>{String(selected.parsedMeta.samplePaymentStatus).replaceAll('_', ' ')}</Text></View> : null}
                  {!isSupplier && Number(selected.parsedMeta?.samplePrice || 0) > 0 && selected.parsedMeta?.samplePaymentStatus !== 'PAID' && (
                    <Pressable style={styles.approveButton} onPress={() => Alert.alert('Choose test result', 'Simulate the sample payment. No real money will be collected.', [
                      { text: 'Success', onPress: () => void runSamplePayment(selected, 'SUCCESS') },
                      { text: 'Failed', onPress: () => void runSamplePayment(selected, 'FAILED') },
                      { text: 'Pending', onPress: () => void runSamplePayment(selected, 'PENDING') },
                    ])} disabled={submitting}><Text style={styles.approveButtonText}>Pay Sample Amount</Text></Pressable>
                  )}
                </View>
              )}
              {detailsTab === (isSupplier ? 'Buyer Note' : 'Supplier Note') && (
                <View style={styles.tabPanel}>
                  <Text style={styles.sectionLabel}>{isSupplier ? 'BUYER REQUEST NOTES' : 'SUPPLIER / FACTORY NOTES'}</Text>
                  <Text style={styles.notePanel}>{isSupplier
                    ? (selected.description || selected.notes || 'No buyer specifications were provided.')
                    : (selected.supplierNote || 'The supplier has not added a note yet.')}</Text>
                  {!!selected.buyerFeedback && <View style={styles.feedbackPanel}><Text style={styles.feedbackHeading}>BUYER CHANGES REQUESTED</Text><Text style={styles.feedbackText}>{selected.buyerFeedback}</Text></View>}
                  {isSupplier && (
                    <View style={{ gap: 9, marginTop: 14 }}>
                      <Text style={styles.formLabel}>YOUR NOTE TO THE BUYER</Text>
                      <TextInput value={supplierNoteDraft} onChangeText={setSupplierNoteDraft} placeholder="Add production progress, fabric observations or sample details..." multiline textAlignVertical="top" style={[styles.formInput, styles.notesInput]} />
                      <Pressable style={styles.approveButton} onPress={saveSupplierNote} disabled={submitting}><Text style={styles.approveButtonText}>{submitting ? 'Saving...' : 'Save Supplier Note'}</Text></Pressable>
                    </View>
                  )}
                </View>
              )}
              {detailsTab === 'Files' && (
                <View style={styles.tabPanel}>
                  {[...(selected.files || []), ...(selected.photos || [])].length === 0 ? <Text style={styles.emptyText}>No sample files or photos have been uploaded yet.</Text> : [...(selected.files || []), ...(selected.photos || [])].map((file, index) => <Pressable key={file.url + index} style={styles.fileRow} onPress={() => Linking.openURL(absoluteUrl(file.url))}><MaterialCommunityIcons name="file-document-outline" size={24} color={PURPLE} /><View style={{ flex: 1 }}><Text style={styles.fileName}>{file.filename || file.label || 'Sample attachment'}</Text><Text style={styles.fileSize}>{file.size ? `${(file.size / 1024 / 1024).toFixed(1)} MB` : 'Attachment'}</Text></View><MaterialCommunityIcons name="download" size={22} color="#68727F" /></Pressable>)}
                </View>
              )}
              {detailsTab === 'History' && (
                <View style={styles.tabPanel}>
                  {(selected.history || []).length === 0 ? <Text style={styles.emptyText}>No sample history has been recorded yet.</Text> : [...(selected.history || [])].reverse().map((entry, index) => <View key={String(entry.createdAt) + index} style={styles.historyRow}><View style={styles.historyMarker}><MaterialCommunityIcons name="check" size={14} color="#fff" /></View><View style={{ flex: 1 }}><Text style={styles.historyTitle}>{entry.action || entry.status || 'Sample updated'}</Text>{!!entry.note && <Text style={styles.historyNote}>{entry.note}</Text>}<Text style={styles.historyDate}>{dateLabel(entry.createdAt)} {entry.actorRole ? `• ${entry.actorRole}` : ''}</Text></View></View>)}
                </View>
              )}
              {!isSupplier && selected.status === 'DISPATCHED' && (
                <View style={styles.supplierActions}>
                  {feedbackAction && <View style={{ width: '100%', gap: 8, padding: 13, borderRadius: 14, backgroundColor: '#F8F6FC', borderWidth: 1, borderColor: '#E6DDF5' }}><Text style={styles.formLabel}>{feedbackAction === 'REJECTED' ? 'REASON FOR REJECTION' : 'CHANGES REQUIRED FROM SUPPLIER'}</Text><Text style={styles.muted}>{feedbackAction === 'REJECTED' ? 'Explain why this sample does not meet your requirements.' : 'Tell the supplier exactly what needs correction.'}</Text><TextInput value={feedback} onChangeText={setFeedback} placeholder={feedbackAction === 'REJECTED' ? 'e.g. Fabric quality is below approved standard...' : 'e.g. Please correct sleeve length and stitching...'} multiline textAlignVertical="top" style={[styles.formInput, styles.notesInput]} maxLength={5000} /><Text style={styles.muted}>{feedback.trim().length}/5000 characters · Minimum 5 characters</Text><Pressable style={[feedbackAction === 'REJECTED' ? { backgroundColor: '#B42318' } : { backgroundColor: PURPLE }, { minHeight: 46, borderRadius: 11, alignItems: 'center', justifyContent: 'center' }]} disabled={submitting || feedback.trim().length < 5} onPress={() => void performSampleAction(selected, feedbackAction, { feedback: feedback.trim() })}>{submitting ? <ActivityIndicator color="#fff" /> : <Text style={styles.approveButtonText}>{feedbackAction === 'REJECTED' ? 'Submit Rejection' : 'Send Revision Request'}</Text>}</Pressable><Pressable onPress={() => { setFeedbackAction(null); setFeedback(''); }}><Text style={{ textAlign: 'center', color: ui.muted, fontWeight: '600', padding: 6 }}>Cancel</Text></Pressable></View>}
                  <Pressable style={styles.approveButton} onPress={() => performSampleAction(selected, 'APPROVED', { feedback: 'Sample approved by buyer.' })} disabled={submitting}><Text style={styles.approveButtonText}>{submitting ? 'Saving...' : 'Approve'}</Text></Pressable>
                  <Pressable style={[styles.secondaryButton, { flex: 1 }]} onPress={() => {
                    if (feedbackAction !== 'REVISION_REQUIRED') { setFeedback(''); setFeedbackAction('REVISION_REQUIRED'); return; }
                    if (!feedback.trim()) { Alert.alert('Feedback required', 'Please describe the changes required.'); return; }
                    void performSampleAction(selected, 'REVISION_REQUIRED', { feedback: feedback.trim() });
                  }} disabled={submitting}><Text style={styles.secondaryButtonText}>{feedbackAction ? 'Send Changes' : 'Ask for Changes'}</Text></Pressable>
                  <Pressable style={[styles.secondaryButton, { flex: 1 }]} onPress={() => {
                    if (feedbackAction !== 'REJECTED') { setFeedback(''); setFeedbackAction('REJECTED'); return; }
                    if (!feedback.trim()) { Alert.alert('Reason required', 'Please explain why the sample is rejected.'); return; }
                    void performSampleAction(selected, 'REJECTED', { feedback: feedback.trim() });
                  }} disabled={submitting}><Text style={styles.secondaryButtonText}>{feedbackAction ? 'Confirm Reject' : 'Reject'}</Text></Pressable>
                </View>
              )}
            </ScrollView>}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F6F2FF' },
  fullFill: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  header: { minHeight: 58, backgroundColor: ui.surface, borderBottomWidth: 1, borderBottomColor: '#E9EAF0', paddingHorizontal: 14, paddingBottom: 7, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headerIcon: { width: 40, height: 42, alignItems: 'center', justifyContent: 'center' },
  logo: { width: 142, height: 34, flex: 1, marginHorizontal: 5 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  headerCircle: { width: 38, height: 38, borderRadius: 19, backgroundColor: ui.accentSoft, alignItems: 'center', justifyContent: 'center' },
  unreadBadge: { position: 'absolute', right: -2, top: -3, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, backgroundColor: '#D62828', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: ui.surface },
  unreadBadgeText: { fontSize: 10, fontWeight: '700', color: ui.surface },
  content: { paddingHorizontal: 14, paddingTop: 10, paddingBottom: 24, gap: 11, width: '100%', maxWidth: 840, alignSelf: 'center' },
  pageHeading: { gap: 5 },
  samplesHero: { paddingVertical: 4 },
  supplierSamplesHero: { marginHorizontal: -14, marginTop: -10, minHeight: 152, overflow: 'hidden', backgroundColor: '#FFFFFF' },
  supplierSamplesHeroBg: { width: '100%', height: '100%' },
  supplierSamplesHeroInner: { paddingHorizontal: 16, paddingTop: 18, paddingBottom: 18, justifyContent: 'flex-start' },
  supplierSamplesHeroCopy: { maxWidth: '58%', zIndex: 1, gap: 5 },
  supplierSamplesHeroTitle: { fontSize: 23, fontWeight: '800', color: '#0F1523', letterSpacing: -0.4 },
  supplierSamplesHeroSubtitle: { fontSize: 12.5, lineHeight: 18, color: '#4B5563' },
  samplesHeroRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  samplesHeroCopy: { flex: 1, minWidth: 0, gap: 4 },
  samplesHeroTitle: { fontSize: 26, fontWeight: '800', color: '#111625', letterSpacing: -0.6 },
  samplesHeroSubtitle: { fontSize: 13.5, lineHeight: 19, color: '#3B4252' },
  samplesHeroArt: { width: 128, height: 116, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  samplesHeroImage: { width: 130, height: 116 },
  heroRequestButton: { marginTop: 10, alignSelf: 'flex-start', minHeight: 44, paddingHorizontal: 18, borderRadius: 999, backgroundColor: '#5B0EE8', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, shadowColor: '#4C09D0', shadowOpacity: 0.24, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 3 },
  heroRequestText: { fontSize: 14.5, fontWeight: '700', color: '#FFFFFF' },
  pageTitle: { fontSize: 25, fontWeight: '800', color: ui.ink, lineHeight: 32 },
  subtitle: { fontSize: 13.5, color: ui.muted, lineHeight: 19 },
  primaryButton: { height: 50, backgroundColor: PURPLE, borderRadius: 999, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 10 },
  primaryButtonText: { fontSize: 15, fontWeight: '700', color: ui.surface },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  searchBox: { flex: 1, minWidth: 0, height: 46, borderRadius: 7, backgroundColor: ui.surface, borderWidth: 1, borderColor: '#E3DDF0', paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 8, shadowColor: '#2E1A5B', shadowOpacity: 0.04, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 1 },
  searchInput: { flex: 1, minWidth: 0, fontSize: 13, color: '#1F2430', paddingVertical: 8 },
  filterButton: { width: 46, height: 46, borderRadius: 7, backgroundColor: ui.surface, borderWidth: 1, borderColor: '#E3DDF0', alignItems: 'center', justifyContent: 'center', shadowColor: '#2E1A5B', shadowOpacity: 0.04, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 1 },
  dropdownRow: { flexDirection: 'row', gap: 9 },
  dropdown: { flex: 1, minHeight: 40, borderRadius: 20, backgroundColor: ui.surface, borderWidth: 1, borderColor: '#E3DDF0', paddingHorizontal: 13, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 5 },
  dropdownText: { flex: 1, fontSize: 12.5, color: '#2B3242', fontWeight: '600' },
  statusTabs: { flexDirection: 'row', gap: 7, flexWrap: 'wrap' },
  statusTab: { borderRadius: 999, paddingHorizontal: 13, paddingVertical: 7, backgroundColor: ui.surface, borderWidth: 1, borderColor: '#E5DFF2' },
  statusTabActive: { backgroundColor: '#5B0EE8', borderColor: '#5B0EE8' },
  statusTabText: { fontSize: 12, fontWeight: '700', color: '#2E3443' },
  statusTabTextActive: { color: ui.surface },
  sampleCard: { backgroundColor: ui.surface, borderRadius: 20, borderWidth: 1, borderColor: '#EAE4F5', padding: 13, gap: 10, shadowColor: '#2E1A5B', shadowOpacity: 0.08, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 3 },
  sampleMainRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  samplePhotoWrap: { width: 96, height: 112, borderRadius: 14, overflow: 'hidden', backgroundColor: '#F5F4F8', alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  samplePhoto: { width: '100%', height: '100%' },
  samplePhotoCount: { position: 'absolute', right: 6, bottom: 6, backgroundColor: 'rgba(18,18,24,0.75)', paddingHorizontal: 7, paddingVertical: 2, borderRadius: 999 },
  samplePhotoCountText: { color: '#fff', fontSize: 10.5, fontWeight: '800' },
  sampleCardBody: { flex: 1, minWidth: 0, gap: 5 },
  sampleCardTop: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 5 },
  sampleTitle: { fontSize: 18, fontWeight: '700', color: ui.ink, lineHeight: 24 },
  sampleCardTitle: { fontSize: 16, lineHeight: 20, fontWeight: '800', color: '#141824' },
  samplePartnerLine: { flexDirection: 'row', alignItems: 'center', gap: 4, minWidth: 0 },
  sampleCardHeading: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 6 },
  sampleTitleBlock: { flex: 1, minWidth: 0, gap: 3 },
  cardMetaText: { flexShrink: 1, minWidth: 0, fontSize: 12, color: '#596373' },
  compactStatusBadge: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999 },
  compactStatusText: { fontSize: 11, fontWeight: '700' },
  compactInfoGrid: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 8, rowGap: 4, marginTop: 3 },
  compactInfoCell: { width: '47%', minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 4 },
  compactInfoText: { flex: 1, minWidth: 0, fontSize: 11.5, lineHeight: 16, color: '#4B5563' },
  singleCardActionRow: { flexDirection: 'row', justifyContent: 'flex-end', marginTop: 6 },
  singleViewButton: { width: '42%', minHeight: 32, borderRadius: 6, borderWidth: 1.2, borderColor: '#6317E8', backgroundColor: ui.surface, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 5 },
  cardActionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6, width: '100%' },
  cardViewButton: { flex: 1, minWidth: 0, minHeight: 36, borderRadius: 6, borderWidth: 1.2, borderColor: '#6317E8', backgroundColor: ui.surface, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 4 },
  cardViewButtonText: { color: PURPLE, fontSize: 11, fontWeight: '700' },
  cardApproveButton: { flex: 1, minWidth: 0, minHeight: 36, borderRadius: 6, backgroundColor: '#5B0EE8', paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 4 },
  supplierMarkReadyButton: { flex: 0, width: '42%', minHeight: 32, marginLeft: 'auto', paddingHorizontal: 4 },
  cardApproveButtonText: { color: '#FFFFFF', fontSize: 11, fontWeight: '700' },
  cardChangesButton: { flex: 1.15, minWidth: 0, minHeight: 36, borderRadius: 6, borderWidth: 1.2, borderColor: '#6317E8', backgroundColor: ui.surface, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 4 },
  cardChangesButtonText: { color: PURPLE, fontSize: 11, fontWeight: '700' },
  sampleIcon: { width: 48, height: 48, borderRadius: 24, backgroundColor: '#F2EAFE', alignItems: 'center', justifyContent: 'center' },
  metaLine: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  sampleInfoGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 5 },
  sampleInfoCell: { width: '47%', flexDirection: 'row', alignItems: 'center', gap: 8 },
  sampleInfoText: { flex: 1, fontSize: 13, color: '#596675', lineHeight: 19 },
  metaText: { fontSize: 15, color: '#596675', flex: 1 },
  infoGrid: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 18, rowGap: 8, paddingTop: 4 },
  infoText: { fontSize: 13, color: '#283342' },
  muted: { color: '#98A2AF' },
  strong: { fontWeight: '700', color: '#202A37' },
  cardFooter: { flexDirection: 'row', alignItems: 'center' },
  statusBadge: { alignSelf: 'flex-start', borderRadius: 7, borderWidth: 1, paddingHorizontal: 13, paddingVertical: 8 },
  statusBadgeText: { fontSize: 13, fontWeight: '700' },
  actionRow: { flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' },
  secondaryButton: { minHeight: 48, borderRadius: 7, borderWidth: 1, borderColor: '#DDE1E7', backgroundColor: ui.surface, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 7 },
  secondaryButtonText: { fontSize: 14, fontWeight: '700', color: '#354151' },
  approveButton: { minHeight: 48, borderRadius: 7, backgroundColor: PURPLE, paddingHorizontal: 20, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 7 },
  approveButtonText: { fontSize: 14, fontWeight: '700', color: ui.surface },
  changesButton: { alignSelf: 'flex-start', minHeight: 47, borderRadius: 7, borderWidth: 1, borderColor: '#DDE1E7', paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center' },
  stateCard: { backgroundColor: ui.surface, borderRadius: 16, borderWidth: 1, borderColor: ui.border, padding: 24, alignItems: 'center', gap: 10, marginTop: 8 },
  stateTitle: { fontSize: 16, fontWeight: '700', color: ui.ink, textAlign: 'center' },
  stateText: { fontSize: 13, color: '#737B87', textAlign: 'center', lineHeight: 19 },
  retryButton: { backgroundColor: ui.accentSoft, paddingHorizontal: 18, paddingVertical: 10, borderRadius: 11, marginTop: 3 },
  retryText: { fontSize: 13, fontWeight: '700', color: PURPLE },
  bottomNav: { minHeight: 75, backgroundColor: ui.surface, borderTopWidth: 1, borderTopColor: '#E6E8ED', paddingTop: 7, paddingHorizontal: 5, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around' },
  navItem: { minWidth: 57, minHeight: 58, borderRadius: 16, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6, paddingVertical: 4, gap: 2 },
  navItemActive: { backgroundColor: ui.accentSoft },
  navLabel: { fontSize: 10, color: ui.muted, fontWeight: '600' },
  navLabelActive: { color: PURPLE, fontWeight: '700' },
  drawerLayer: { position: 'absolute', left: 0, right: 0, zIndex: 30, flexDirection: 'row', backgroundColor: 'rgba(13,10,22,.38)' },
  drawer: { width: '68%', maxWidth: 320, backgroundColor: ui.surface, paddingTop: 20, paddingHorizontal: 14, elevation: 0 },
  drawerBackdrop: { flex: 1 },
  drawerItem: { minHeight: 59, borderRadius: 12, marginBottom: 3, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 14 },
  drawerItemActive: { backgroundColor: PURPLE },
  drawerText: { fontSize: 15, fontWeight: '600', color: '#4B515B' },
  drawerTextActive: { color: ui.surface, fontWeight: '700' },
  filterOverlay: { flex: 1 },
  filterPopup: { position: 'absolute', width: 280, maxWidth: '88%', maxHeight: '72%', backgroundColor: ui.surface, borderRadius: 14, borderWidth: 1, borderColor: '#E3D9F5', padding: 13, shadowColor: '#1F1235', shadowOpacity: 0.2, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 22 },
  filterPopupHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 2 },
  filterPopupScroll: { flex: 1, flexShrink: 1, minHeight: 0 },
  filterCheckRow: { minHeight: 34, flexDirection: 'row', alignItems: 'center', gap: 9, paddingVertical: 4, paddingHorizontal: 2 },
  filterCheckText: { fontSize: 13, color: '#4B5563' },
  filterCheckTextActive: { color: PURPLE, fontWeight: '700' },
  filterPopupActions: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: 8, marginTop: 10 },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(13,18,30,.48)', justifyContent: 'center', padding: 14 },
  sheet: { maxHeight: '90%', backgroundColor: ui.surface, borderRadius: 20, padding: 18 },
  formSheet: { maxHeight: '92%', backgroundColor: ui.surface, borderTopLeftRadius: 25, borderTopRightRadius: 25, padding: 20, marginTop: 'auto' },
  detailsSheet: { height: '94%', backgroundColor: ui.surface, borderRadius: 10, padding: 18, marginTop: 'auto' },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 },
  detailBackButton: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  sheetTitle: { fontSize: 20, fontWeight: '700', color: ui.ink },
  sectionLabel: { fontSize: 12, fontWeight: '700', letterSpacing: 1, color: '#778291', marginTop: 13, marginBottom: 9 },
  notificationList: { maxHeight: 300 },
  notificationItem: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, padding: 12, borderRadius: 13, marginBottom: 7, backgroundColor: '#F8F9FC' },
  notificationUnread: { backgroundColor: ui.accentSoft, borderWidth: 1, borderColor: '#E3D7FB' },
  notificationTitle: { fontSize: 13, fontWeight: '700', color: '#202A37' },
  notificationBody: { fontSize: 13, color: '#667281', lineHeight: 18, marginTop: 3 },
  notificationDate: { fontSize: 10, color: ui.muted, marginTop: 5 },
  unreadDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: PURPLE, marginTop: 5 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  choiceChip: { borderRadius: 20, borderWidth: 1, borderColor: '#E1E4EA', paddingHorizontal: 12, paddingVertical: 9, backgroundColor: ui.surface },
  choiceChipActive: { backgroundColor: ui.accentSoft, borderColor: '#CDB9F6' },
  choiceText: { fontSize: 13, fontWeight: '700', color: '#596575' },
  choiceTextActive: { color: PURPLE },
  sheetActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 20 },
  formLabel: { fontSize: 12, fontWeight: '700', letterSpacing: .8, color: '#596575', marginTop: 12, marginBottom: 7 },
  formSelect: { height: 48, borderWidth: 1, borderColor: ui.border, borderRadius: 13, paddingHorizontal: 13, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  formSelectText: { fontSize: 14, color: '#344052', fontWeight: '700' },
  orderOptions: { borderWidth: 1, borderColor: ui.border, borderRadius: 13, marginTop: 6, overflow: 'hidden' },
  orderOption: { padding: 12, borderBottomWidth: 1, borderBottomColor: '#EEF0F3' },
  orderOptionTitle: { fontSize: 13, fontWeight: '700', color: '#253142' },
  orderOptionSub: { fontSize: 12, color: '#738091', marginTop: 3 },
  formInput: { minHeight: 47, borderWidth: 1, borderColor: ui.border, borderRadius: 13, paddingHorizontal: 13, fontSize: 14, color: '#26313F', backgroundColor: ui.surface },
  notesInput: { minHeight: 100, paddingTop: 12, textAlignVertical: 'top' },
  photoHero: { height: 210, borderRadius: 9, overflow: 'hidden', backgroundColor: ui.ink, marginBottom: 17 },
  imageViewer: { flex: 1, backgroundColor: '#090A0F', justifyContent: 'center' },
  imageViewerHeader: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 2, paddingTop: 48, paddingHorizontal: 18, paddingBottom: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: 'rgba(0,0,0,.35)' },
  viewerIconButton: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,.16)' },
  viewerCounter: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  viewerPage: { height: '100%', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
  viewerImage: { width: '100%', height: '78%' },
  viewerPhotoLabel: { color: '#FFFFFF', fontSize: 14, fontWeight: '600', marginTop: 18 },
  viewerHint: { position: 'absolute', bottom: 32, alignSelf: 'center', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 18, backgroundColor: 'rgba(255,255,255,.14)' },
  viewerHintText: { color: '#FFFFFF', fontSize: 12 },
  heroImage: { width: '100%', height: '100%' },
  buyerReferenceImage: { width: '100%', height: 260, borderRadius: 16, backgroundColor: '#F4F0FA' },
  photoPlaceholder: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 7 },
  photoPlaceholderTitle: { fontSize: 16, fontWeight: '700', color: '#F4F5F7' },
  photoPlaceholderText: { fontSize: 13, color: '#A9B2C0' },
  detailTitleRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 },
  detailProductTitle: { flex: 1, fontSize: 23, fontWeight: '700', color: ui.ink, lineHeight: 29 },
  detailMeta: { gap: 13, marginTop: 18, marginBottom: 19 },
  detailMetaText: { fontSize: 14, color: '#657181' },
  detailTabs: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, borderBottomWidth: 1, borderBottomColor: '#EEF0F3', paddingBottom: 12 },
  detailTab: { width: '31.5%', minHeight: 38, borderRadius: 7, backgroundColor: '#F0F2F6', paddingHorizontal: 5, paddingVertical: 9, alignItems: 'center', justifyContent: 'center' },
  detailTabActive: { backgroundColor: PURPLE },
  detailTabText: { fontSize: 12, fontWeight: '700', color: '#596575', textAlign: 'center' },
  detailTabTextActive: { color: ui.surface },
  tabPanel: { paddingTop: 12, paddingBottom: 16 },
  detailInfoRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: '#EEF0F3' },
  photoGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14 },
  photoThumb: { width: 94, height: 94, borderRadius: 7, backgroundColor: '#EEF0F3' },
  photoThumbActive: { borderWidth: 3, borderColor: PURPLE },
  photoPrev: { position: 'absolute', left: 8, top: '45%', width: 48, height: 48, borderRadius: 24, backgroundColor: 'rgba(0,0,0,.5)', alignItems: 'center', justifyContent: 'center' },
  photoNext: { position: 'absolute', right: 8, top: '45%', width: 48, height: 48, borderRadius: 24, backgroundColor: 'rgba(0,0,0,.5)', alignItems: 'center', justifyContent: 'center' },
  photoCounter: { position: 'absolute', left: 12, right: 12, bottom: 10, borderRadius: 10, backgroundColor: 'rgba(0,0,0,.62)', paddingVertical: 6, paddingHorizontal: 10, alignItems: 'center' },
  photoCounterText: { color: ui.surface, fontSize: 13, fontWeight: '700' },
  uploadHelp: { fontSize: 13, color: ui.muted, lineHeight: 20, marginBottom: 12 },
  uploadDropzone: { minHeight: 190, borderWidth: 1.5, borderStyle: 'dashed', borderColor: '#DCCDF8', borderRadius: 7, alignItems: 'center', justifyContent: 'center', padding: 18, gap: 9, backgroundColor: '#FCFBFF' },
  uploadTitle: { fontSize: 15, fontWeight: '700', color: '#273244' },
  emptyUpload: { marginTop: 14, padding: 16, borderRadius: 7, backgroundColor: ui.canvas, color: ui.muted, fontSize: 13, lineHeight: 20, textAlign: 'center' },
  samplePhotoActions: { flexDirection: 'row', gap: 10, marginTop: 18 },
  notePanel: { padding: 14, borderRadius: 7, backgroundColor: ui.canvas, fontSize: 13, color: '#4B5665', lineHeight: 20 },
  feedbackPanel: { padding: 14, borderRadius: 7, backgroundColor: '#FFF3F2', marginTop: 12 },
  feedbackHeading: { fontSize: 12, fontWeight: '700', color: '#A82B25', marginBottom: 6 },
  feedbackText: { fontSize: 13, color: '#7C2924', lineHeight: 19 },
  fileRow: { flexDirection: 'row', alignItems: 'center', gap: 11, padding: 13, borderWidth: 1, borderColor: '#E7E9EF', borderRadius: 7, marginBottom: 8 },
  fileName: { fontSize: 13, fontWeight: '700', color: '#273244' },
  fileSize: { fontSize: 12, color: '#7D8794', marginTop: 4 },
  emptyText: { fontSize: 13, color: ui.muted, paddingVertical: 16 },
  historyRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingVertical: 10 },
  historyMarker: { width: 25, height: 25, borderRadius: 13, backgroundColor: '#16A36A', alignItems: 'center', justifyContent: 'center' },
  historyTitle: { fontSize: 13, fontWeight: '700', color: '#273244' },
  historyNote: { fontSize: 13, color: ui.muted, marginTop: 3, lineHeight: 18 },
  historyDate: { fontSize: 12, color: ui.muted, marginTop: 5 },
  supplierActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 9, marginTop: 16, marginBottom: 16 },
});
