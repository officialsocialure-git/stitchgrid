import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  Platform,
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
import * as Location from 'expo-location';
import { apiRequest } from '@/services/api';
import { ListSkeleton } from '@/components/Skeleton';
import { useRealtimeRefresh } from '@/hooks/useRealtimeRefresh';
import {
  classifyToShipBucket,
  fetchBuyerOrdersDataset,
  formatOrderMoney,
  getPrimaryOrderSummary,
  PRE_SHIP_STATUS_SET,
  type BuyerOrderRecord,
} from '@/features/buyer/orders/orderService';
import {
  OrderFilterBar,
  OrderHeaderChrome,
  OrderHorizontalStepper,
  OrderProductPreview,
  OrdersBottomNavigation,
  ORDERS_PURPLE,
  type StepNodeState,
} from '@/features/buyer/orders/components/OrderScreenChrome';

type ToShipTab = 'ALL' | 'CONFIRMED' | 'IN_PRODUCTION' | 'READY';

function buildPreShipSteps(status: string): { label: string; state: StepNodeState }[] {
  if (status === 'READY_TO_DISPATCH') {
    return [
      { label: 'Confirmed', state: 'done' },
      { label: 'Production', state: 'done' },
      { label: 'QC', state: 'done' },
      { label: 'Dispatch', state: 'active' },
    ];
  }
  if (status === 'QC_PENDING' || status === 'QC') {
    return [
      { label: 'Confirmed', state: 'done' },
      { label: 'Production', state: 'done' },
      { label: 'QC', state: 'active' },
      { label: 'Dispatch', state: 'pending' },
    ];
  }
  if (status === 'PRODUCTION_STARTED' || status === 'IN_PRODUCTION') {
    return [
      { label: 'Confirmed', state: 'done' },
      { label: 'Production', state: 'active' },
      { label: 'QC', state: 'pending' },
      { label: 'Dispatch', state: 'pending' },
    ];
  }
  return [
    { label: 'Confirmed', state: 'active' },
    { label: 'Production', state: 'pending' },
    { label: 'QC', state: 'pending' },
    { label: 'Dispatch', state: 'pending' },
  ];
}

function statusPillInfo(status: string) {
  if (status === 'READY_TO_DISPATCH') {
    return { label: 'Ready to Ship', bg: '#E0F2FE', fg: '#1D4ED8' };
  }
  if (status === 'QC_PENDING' || status === 'QC') {
    return { label: 'QC Review', bg: '#FEF3C7', fg: '#92400E' };
  }
  if (status === 'PRODUCTION_STARTED' || status === 'IN_PRODUCTION') {
    return { label: 'Production', bg: '#F3EBFF', fg: ORDERS_PURPLE };
  }
  return { label: 'Confirmed', bg: '#ECFDF5', fg: '#047857' };
}

export default function BuyerToShipScreen() {
  const router = useRouter();
  const [orders, setOrders] = useState<BuyerOrderRecord[]>([]);
  const [activeTab, setActiveTab] = useState<ToShipTab>('ALL');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [addressOrder, setAddressOrder] = useState<BuyerOrderRecord | null>(null);
  const [addressForm, setAddressForm] = useState({ recipientName: '', phone: '', addressLine: '', city: '', state: '', postalCode: '', country: 'India' });
  const [addressCoordinates, setAddressCoordinates] = useState<{ latitude: number; longitude: number } | null>(null);
  const [addressBusy, setAddressBusy] = useState(false);
  const [pinLookupBusy, setPinLookupBusy] = useState(false);
  const pinLookupRef = useRef(0);

  const load = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    setError('');
    try {
      const { orders: all } = await fetchBuyerOrdersDataset();
      setOrders(all.filter(o => PRE_SHIP_STATUS_SET.has(o.status)));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load orders to ship.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load(orders.length > 0);
    }, [load, orders.length]),
  );
  useRealtimeRefresh(() => load(true), ['order:created', 'order:updated', 'payment:updated', 'payment:refund_updated', 'sample:created', 'sample:updated', 'qc:submitted', 'qc:reviewed', 'milestone:updated']);

  const openAddressEditor = (order: BuyerOrderRecord) => {
    setAddressForm({
      recipientName: order.deliveryRecipientName || '',
      phone: order.deliveryPhone || '',
      addressLine: order.deliveryAddressLine || '',
      city: order.deliveryCity || '',
      state: order.deliveryState || '',
      postalCode: order.deliveryPostalCode || '',
      country: order.deliveryCountry || 'India',
    });
    setAddressCoordinates(order.deliveryLatitude != null && order.deliveryLongitude != null
      ? { latitude: order.deliveryLatitude, longitude: order.deliveryLongitude } : null);
    setAddressOrder(order);
  };

  const handlePinChange = async (value: string) => {
    const postalCode = value.replace(/\D/g, '').slice(0, 6);
    setAddressForm(current => ({ ...current, postalCode, ...(postalCode.length < 6 ? { city: '', state: '', country: 'India' } : {}) }));
    if (postalCode.length !== 6) {
      pinLookupRef.current += 1;
      setPinLookupBusy(false);
      return;
    }
    const lookupId = ++pinLookupRef.current;
    setPinLookupBusy(true);
    try {
      const response = await fetch(`https://api.postalpincode.in/pincode/${postalCode}`);
      if (!response.ok) throw new Error('PIN lookup unavailable');
      const payload = await response.json();
      const result = Array.isArray(payload) ? payload[0] : null;
      const office = result?.Status === 'Success' && Array.isArray(result.PostOffice) ? result.PostOffice[0] : null;
      if (lookupId !== pinLookupRef.current) return;
      if (!office) {
        Alert.alert('PIN code not found', 'Please check the 6-digit PIN code or enter City, State and Country manually.');
        return;
      }
      setAddressForm(current => ({ ...current, postalCode, city: String(office.District || office.Block || ''), state: String(office.State || ''), country: String(office.Country || 'India') }));
    } catch {
      if (lookupId === pinLookupRef.current) Alert.alert('Unable to verify PIN code', 'Please check your internet connection and enter City, State and Country manually.');
    } finally {
      if (lookupId === pinLookupRef.current) setPinLookupBusy(false);
    }
  };

  const captureAddressLocation = async () => {
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (!permission.granted) {
        Alert.alert('Location permission needed', 'Allow location access to attach an optional map pin. You can still save the postal address without it.');
        return;
      }
      const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      setAddressCoordinates({ latitude: position.coords.latitude, longitude: position.coords.longitude });
    } catch (e) {
      Alert.alert('Unable to get location', e instanceof Error ? e.message : 'Please try again.');
    }
  };

  const submitAddress = async () => {
    if (!addressOrder) return;
    if (pinLookupBusy) { Alert.alert('Please wait', 'PIN code location lookup is still in progress.'); return; }
    if (!/^\d{6}$/.test(addressForm.postalCode)) { Alert.alert('Invalid PIN code', 'Please enter a valid 6-digit PIN code.'); return; }
    if (!Object.values(addressForm).every(value => value.trim().length > 0)) { Alert.alert('Missing details', 'Please complete all required delivery address fields.'); return; }
    try {
      setAddressBusy(true);
      await apiRequest(`/purchase-orders/${addressOrder.id}/delivery-address`, {
        method: 'PUT',
        body: { ...addressForm, ...(addressCoordinates || {}) },
      });
      const wasUpdate = addressOrder.deliveryAddressStatus === 'CONFIRMED';
      setAddressOrder(null);
      await load(true);
      Alert.alert(
        wasUpdate ? 'Delivery address updated' : 'Delivery address saved',
        wasUpdate ? 'Your supplier has been notified about the updated address.' : 'Your supplier can now view this delivery address and will be notified.',
      );
    } catch (e) {
      Alert.alert('Unable to save delivery address', e instanceof Error ? e.message : 'Please try again.');
    } finally {
      setAddressBusy(false);
    }
  };

  const counts = useMemo(() => {
    let confirmed = 0;
    let inProduction = 0;
    let ready = 0;
    for (const o of orders) {
      const bucket = classifyToShipBucket(o.status);
      if (bucket === 'CONFIRMED') confirmed += 1;
      else if (bucket === 'IN_PRODUCTION') inProduction += 1;
      else ready += 1;
    }
    return { all: orders.length, confirmed, inProduction, ready };
  }, [orders]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter(order => {
      if (activeTab !== 'ALL' && classifyToShipBucket(order.status) !== activeTab) {
        return false;
      }
      if (!q) return true;
      const summary = getPrimaryOrderSummary(order);
      return (
        order.poNumber.toLowerCase().includes(q) ||
        (order.supplier?.name || '').toLowerCase().includes(q) ||
        summary.title.toLowerCase().includes(q)
      );
    });
  }, [activeTab, orders, search]);

  return (
    <View style={styles.screen}>
      <OrderHeaderChrome title="To Ship" />

      <OrderFilterBar<ToShipTab>
        tabs={[
          { key: 'ALL', label: 'All', count: counts.all },
          { key: 'CONFIRMED', label: 'Confirmed', count: counts.confirmed },
          { key: 'IN_PRODUCTION', label: 'In Production', count: counts.inProduction },
          { key: 'READY', label: 'Ready', count: counts.ready },
        ]}
        activeTab={activeTab}
        onSelect={setActiveTab}
        search={search}
        onChangeSearch={setSearch}
      />

      {loading ? (
        <ScrollView contentContainerStyle={styles.list}>
          <ListSkeleton count={3} variant="stacked" />
        </ScrollView>
      ) : error ? (
        <View style={styles.stateBox}>
          <MaterialCommunityIcons name="cloud-alert-outline" size={34} color="#9CA3AF" />
          <Text style={styles.stateTitle}>Unable to load orders</Text>
          <Text style={styles.stateDesc}>{error}</Text>
          <Pressable onPress={() => void load(false)} style={styles.primaryBtn}>
            <Text style={styles.primaryBtnText}>Try Again</Text>
          </Pressable>
        </View>
      ) : filtered.length === 0 ? (
        <View style={styles.stateBox}>
          <MaterialCommunityIcons name="package-variant-closed" size={44} color="#C4B5FD" />
          <Text style={styles.stateTitle}>No orders awaiting shipment</Text>
          <Text style={styles.stateDesc}>
            Orders in production, QC review, or ready to dispatch appear here.
          </Text>
        </View>
      ) : (
        <FlatList
          style={styles.scroll}
          contentContainerStyle={styles.list}
          data={filtered}
          keyExtractor={order => order.id}
          windowSize={7}
          initialNumToRender={6}
          maxToRenderPerBatch={6}
          updateCellsBatchingPeriod={50}
          removeClippedSubviews={Platform.OS === 'android'}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                void load(true);
              }}
              tintColor={ORDERS_PURPLE}
            />
          }
          showsVerticalScrollIndicator={false}
          renderItem={({ item: order }) => {
            const pill = statusPillInfo(order.status);
            const summary = getPrimaryOrderSummary(order);
            const steps = buildPreShipSteps(order.status);
            const ready = order.status === 'READY_TO_DISPATCH';
            return (
              <View style={styles.card}>
                <View style={styles.cardTopRow}>
                  <View>
                    <Text style={styles.poText}>#{order.poNumber}</Text>
                    <Text style={styles.supplierText}>{order.supplier?.name || 'Verified Supplier'}</Text>
                  </View>
                  <View style={[styles.statusPill, { backgroundColor: pill.bg }]}>
                    <Text style={[styles.statusPillText, { color: pill.fg }]}>{pill.label}</Text>
                  </View>
                </View>

                <OrderProductPreview
                  imageUri={summary.imageUri}
                  title={summary.title}
                  qtyLabel={`Qty: ${summary.totalQty.toLocaleString('en-IN')} pcs`}
                  amountLabel={formatOrderMoney(order.totalAmount, order.currency)}
                  onPress={() => router.push(`/buyer/order/${order.id}` as any)}
                />

                {!ready ? <OrderHorizontalStepper steps={steps} /> : null}

                <View style={styles.addressNotice}>
                  <MaterialCommunityIcons name={order.deliveryAddressStatus === 'CONFIRMED' ? 'map-marker-check' : 'map-marker-alert-outline'} size={17} color={order.deliveryAddressStatus === 'CONFIRMED' ? '#087653' : '#A66A00'} />
                  <Text style={[styles.addressNoticeText, { color: order.deliveryAddressStatus === 'CONFIRMED' ? '#087653' : '#8A5700' }]}>
                    {order.deliveryAddressStatus === 'CONFIRMED' ? 'Delivery address saved · Supplier will be notified of changes' : order.deliveryAddressStatus === 'REQUESTED' ? 'Supplier requested the delivery address' : 'Add a delivery address before dispatch'}
                  </Text>
                </View>
                <View style={styles.actionsRow}>
                  <Pressable onPress={() => openAddressEditor(order)} style={styles.solidBtn}>
                    <Text style={styles.solidBtnText}>{order.deliveryAddressStatus === 'CONFIRMED' ? 'Edit Address' : 'Add Address'}</Text>
                  </Pressable>
                  <Pressable onPress={() => router.push(`/buyer/order/${order.id}` as any)} style={styles.outlineBtn}>
                    <Text style={styles.outlineBtnText}>View Details</Text>
                  </Pressable>
                </View>
              </View>
            );
          }}
        />
      )}

      <OrdersBottomNavigation />

      <Modal visible={!!addressOrder} transparent animationType="slide" onRequestClose={() => setAddressOrder(null)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.addressSheet}>
            <View style={styles.sheetHandle} />
            <View style={styles.sheetHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.sheetTitle}>{addressOrder?.deliveryAddressStatus === 'CONFIRMED' ? 'Edit Delivery Address' : 'Add Delivery Address'}</Text>
                <Text style={styles.sheetSubtitle}>{addressOrder?.poNumber}</Text>
              </View>
              <Pressable onPress={() => setAddressOrder(null)}><MaterialCommunityIcons name="close" size={24} color="#737B87" /></Pressable>
            </View>
            <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              {([
                ['recipientName', 'Receiver Name', 'Enter receiver name'],
                ['phone', 'Mobile Number', 'Enter contact number'],
                ['addressLine', 'Full Address', 'House / building, street, area'],
                ['postalCode', 'PIN Code', 'Enter 6-digit PIN code'],
                ['city', 'City', 'Auto-filled from PIN code'],
                ['state', 'State', 'Auto-filled from PIN code'],
                ['country', 'Country', 'Auto-filled from PIN code'],
              ] as const).map(([key, label, placeholder]) => (
                <View key={key} style={styles.addressField}>
                  <Text style={styles.addressFieldLabel}>{label} *</Text>
                  <TextInput
                    value={addressForm[key]}
                    onChangeText={key === 'postalCode' ? value => void handlePinChange(value) : value => setAddressForm(current => ({ ...current, [key]: value }))}
                    placeholder={placeholder}
                    placeholderTextColor="#9299A3"
                    keyboardType={key === 'postalCode' || key === 'phone' ? 'number-pad' : 'default'}
                    maxLength={key === 'postalCode' ? 6 : key === 'phone' ? 16 : undefined}
                    style={styles.addressInput}
                  />
                  {key === 'postalCode' && pinLookupBusy ? <View style={styles.pinLookupRow}><ActivityIndicator size="small" color={ORDERS_PURPLE} /><Text style={styles.pinLookupText}>Finding city and state...</Text></View> : null}
                </View>
              ))}
              <Pressable onPress={() => void captureAddressLocation()} style={styles.locationButton}>
                <MaterialCommunityIcons name="map-marker-plus-outline" size={19} color={ORDERS_PURPLE} />
                <Text style={styles.locationButtonText}>{addressCoordinates ? 'Location pin added' : 'Add Location Pin (Optional)'}</Text>
                {addressCoordinates ? <MaterialCommunityIcons name="check-circle" size={18} color="#087653" /> : null}
              </Pressable>
              <Text style={styles.addressHelper}>Your supplier will be notified whenever you save an updated address. Address editing is locked after dispatch.</Text>
              <Pressable disabled={addressBusy || pinLookupBusy} style={[styles.saveAddressButton, (addressBusy || pinLookupBusy) && { opacity: 0.6 }]} onPress={() => void submitAddress()}>
                {addressBusy ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.saveAddressButtonText}>Save Delivery Address</Text>}
              </Pressable>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F9FAFB' },
  scroll: { flex: 1 },
  list: { padding: 14, paddingBottom: 24, gap: 12 },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    padding: 13,
    gap: 8,
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  poText: { fontSize: 14.5, fontWeight: '800', color: '#111827' },
  supplierText: { fontSize: 12.5, color: '#4B5563', fontWeight: '500', marginTop: 1 },
  statusPill: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  statusPillText: { fontSize: 11, fontWeight: '700' },
  addressNotice: { minHeight: 34, borderRadius: 9, backgroundColor: '#ECFDF5', paddingHorizontal: 10, paddingVertical: 7, flexDirection: 'row', alignItems: 'center', gap: 7 },
  addressNoticeText: { flex: 1, fontSize: 11.5, fontWeight: '700' },
  actionsRow: { flexDirection: 'row', gap: 10, marginTop: 4 },
  solidBtn: {
    flex: 1,
    height: 40,
    borderRadius: 10,
    backgroundColor: ORDERS_PURPLE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  solidBtnText: { fontSize: 13, fontWeight: '700', color: '#FFFFFF' },
  outlineBtn: {
    flex: 1,
    height: 40,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  outlineBtnText: { fontSize: 13, fontWeight: '700', color: '#1F2937' },
  stateBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 28,
    gap: 10,
    backgroundColor: '#FFFFFF',
  },
  stateTitle: { fontSize: 17, fontWeight: '800', color: '#111827' },
  stateDesc: { fontSize: 13, color: '#6B7280', textAlign: 'center', lineHeight: 19 },
  primaryBtn: {
    marginTop: 4,
    backgroundColor: ORDERS_PURPLE,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 10,
  },
  primaryBtnText: { color: '#FFFFFF', fontSize: 13.5, fontWeight: '700' },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.42)', justifyContent: 'flex-end' },
  addressSheet: { maxHeight: '88%', backgroundColor: '#FFFFFF', borderTopLeftRadius: 22, borderTopRightRadius: 22, paddingHorizontal: 18, paddingTop: 10, paddingBottom: 24 },
  sheetHandle: { width: 42, height: 4, borderRadius: 3, backgroundColor: '#D7DCE4', alignSelf: 'center', marginBottom: 14 },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 16 },
  sheetTitle: { fontSize: 18, fontWeight: '800', color: '#111827' },
  sheetSubtitle: { fontSize: 12, color: '#6B7280', marginTop: 3 },
  addressField: { marginBottom: 11, gap: 5 },
  addressFieldLabel: { color: '#202938', fontSize: 12, fontWeight: '700' },
  addressInput: { minHeight: 46, borderWidth: 1, borderColor: '#DDE1E8', borderRadius: 11, paddingHorizontal: 12, color: '#111827', backgroundColor: '#FFFFFF' },
  pinLookupRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  pinLookupText: { color: '#6B7280', fontSize: 11 },
  locationButton: { minHeight: 44, borderWidth: 1, borderColor: '#D8C8F5', borderRadius: 11, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 },
  locationButtonText: { color: ORDERS_PURPLE, fontSize: 12, fontWeight: '700', flex: 1 },
  addressHelper: { color: '#6B7280', fontSize: 11, lineHeight: 16, marginBottom: 12 },
  saveAddressButton: { minHeight: 48, borderRadius: 12, backgroundColor: ORDERS_PURPLE, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  saveAddressButtonText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
});
