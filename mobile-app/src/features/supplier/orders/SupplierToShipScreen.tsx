import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  Linking,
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
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { ListSkeleton } from '@/components/Skeleton';
import { useRealtimeRefresh } from '@/hooks/useRealtimeRefresh';
import {
  fetchSupplierOrdersDataset,
  formatDaysRemaining,
  formatSupplierDate,
  formatSupplierMoney,
  getOrderPrimarySummary,
  isUrgentDispatch,
  requestBuyerDeliveryAddress,
  SUPPLIER_TO_SHIP_STATUSES,
  updateSupplierOrderStatus,
  type SupplierOrderRecord,
} from '@/features/supplier/orders/supplierOrderService';
import {
  SUPPLIER_LIGHT_PURPLE,
  SUPPLIER_PURPLE,
  SupplierFilterPills,
  SupplierOrderSearchBar,
  SupplierOrdersBottomNav,
  SupplierOrdersHeader,
} from '@/features/supplier/orders/components/SupplierOrderChrome';

type ToShipTab = 'ALL' | 'URGENT' | 'ADDRESS_PENDING';
type SortMode = 'DATE_ASC' | 'NEWEST' | 'AMOUNT_DESC';

export default function SupplierToShipScreen() {
  const router = useRouter();
  const [orders, setOrders] = useState<SupplierOrderRecord[]>([]);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState<ToShipTab>('ALL');
  const [sortBy, setSortBy] = useState<SortMode>('DATE_ASC');
  const [filterOpen, setFilterOpen] = useState(false);

  const [addressOrder, setAddressOrder] = useState<SupplierOrderRecord | null>(null);
  const [dispatchOrder, setDispatchOrder] = useState<SupplierOrderRecord | null>(null);
  const [courierDraft, setCourierDraft] = useState('');
  const [trackingDraft, setTrackingDraft] = useState('');
  const [noteDraft, setNoteDraft] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const hasLoadedRef = useRef(false);

  const notify = (title: string, msg: string) => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') window.alert(`${title}: ${msg}`);
    else Alert.alert(title, msg);
  };

  const load = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    setError('');
    try {
      const data = await fetchSupplierOrdersDataset();
      const readyOrders = data.orders.filter(o => SUPPLIER_TO_SHIP_STATUSES.has(o.status));
      setOrders(readyOrders);
      setUnreadNotifications(data.unreadNotifications);
      setAddressOrder(curr => (curr ? readyOrders.find(o => o.id === curr.id) || curr : null));
      setDispatchOrder(curr => (curr ? readyOrders.find(o => o.id === curr.id) || curr : null));
      hasLoadedRef.current = true;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load To Ship orders.');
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

  useRealtimeRefresh(() => load(true), ['order:created', 'order:updated', 'payment:updated', 'payment:refund_updated', 'sample:created', 'sample:updated', 'qc:submitted', 'qc:reviewed', 'milestone:updated']);

  const counts = useMemo(
    () => ({
      ALL: orders.length,
      URGENT: orders.filter(o => isUrgentDispatch(o.expectedDate)).length,
      ADDRESS_PENDING: orders.filter(o => o.deliveryAddressStatus !== 'CONFIRMED').length,
    }),
    [orders],
  );

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = orders.filter(order => {
      if (tab === 'URGENT' && !isUrgentDispatch(order.expectedDate)) return false;
      if (tab === 'ADDRESS_PENDING' && order.deliveryAddressStatus === 'CONFIRMED') return false;
      if (!q) return true;
      const summary = getOrderPrimarySummary(order);
      return [
        order.poNumber,
        order.buyer?.name || '',
        summary.title,
        ...(order.items || []).map(i => i.name),
      ].some(v => v.toLowerCase().includes(q));
    });

    if (sortBy === 'NEWEST') {
      return [...list].sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      );
    }
    if (sortBy === 'AMOUNT_DESC') {
      return [...list].sort((a, b) => Number(b.totalAmount || 0) - Number(a.totalAmount || 0));
    }
    return [...list].sort(
      (a, b) =>
        new Date(a.expectedDate || a.createdAt).getTime() -
        new Date(b.expectedDate || b.createdAt).getTime(),
    );
  }, [orders, search, tab, sortBy]);

  const handleRequestAddress = async (order: SupplierOrderRecord) => {
    try {
      setBusyId(order.id);
      await requestBuyerDeliveryAddress(order.id);
      await load(true);
      notify('Address Requested', 'The buyer has been notified to submit their delivery address.');
    } catch (e) {
      notify('Unable to request address', e instanceof Error ? e.message : 'Please try again.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDispatch = async () => {
    if (!dispatchOrder) return;
    if (dispatchOrder.deliveryAddressStatus !== 'CONFIRMED') {
      notify(
        'Delivery Address Needed',
        'Please request and confirm the buyer delivery address before dispatching.',
      );
      return;
    }
    const tracking = trackingDraft.trim();
    const courier = courierDraft.trim();
    const noteParts = [
      courier ? `Courier: ${courier}` : null,
      tracking ? `Tracking: ${tracking}` : null,
      noteDraft.trim() || 'Supplier dispatched shipment after buyer delivery address confirmation.',
    ].filter(Boolean);

    try {
      setBusyId(dispatchOrder.id);
      await updateSupplierOrderStatus(dispatchOrder.id, {
        status: 'DISPATCHED',
        ...(tracking ? { trackingNumber: tracking } : {}),
        note: noteParts.join(' | '),
      });
      const po = dispatchOrder.poNumber;
      setDispatchOrder(null);
      setCourierDraft('');
      setTrackingDraft('');
      setNoteDraft('');
      await load(true);
      notify('Shipment Dispatched', `PO #${po} is now marked as Shipped.`);
    } catch (e) {
      notify('Dispatch failed', e instanceof Error ? e.message : 'Please try again.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <View style={s.screen}>
      <SupplierOrdersHeader
        title="To Ship Orders"
        subtitle="Orders ready for dispatch"
        unreadNotifications={unreadNotifications}
      />

      {loading && !orders.length ? (
        <ScrollView contentContainerStyle={s.content}>
          <ListSkeleton count={3} variant="stacked" />
        </ScrollView>
      ) : error && !orders.length ? (
        <View style={s.state}>
          <MaterialCommunityIcons name="cloud-alert-outline" size={38} color="#9CA3AF" />
          <Text style={s.stateTitle}>Unable to load To Ship Orders</Text>
          <Text style={s.stateSub}>{error}</Text>
          <Pressable style={s.retryBtn} onPress={() => void load(false)}>
            <Text style={s.retryBtnText}>Try Again</Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          style={s.scroll}
          contentContainerStyle={s.content}
          data={filteredOrders}
          keyExtractor={order => order.id}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          windowSize={7}
          initialNumToRender={5}
          maxToRenderPerBatch={5}
          updateCellsBatchingPeriod={50}
          removeClippedSubviews={Platform.OS === 'android'}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                void load(true);
              }}
              tintColor={SUPPLIER_PURPLE}
            />
          }
          ListHeaderComponent={
            <>
              <SupplierOrderSearchBar
                search={search}
                onChangeSearch={setSearch}
                placeholder="Search by PO No., Buyer or Product"
                onPressFilter={() => setFilterOpen(true)}
                tintFilterButton
                filterActive={sortBy !== 'DATE_ASC'}
              />

              <SupplierFilterPills
                equalWidth
                softActiveStyle
                activeTab={tab}
                onSelect={setTab}
                tabs={[
                  { key: 'ALL', label: 'All', count: counts.ALL },
                  { key: 'URGENT', label: 'Urgent', count: counts.URGENT },
                  { key: 'ADDRESS_PENDING', label: 'Address Pending', count: counts.ADDRESS_PENDING },
                ]}
              />
            </>
          }
          ListEmptyComponent={
            <View style={s.emptyCard}>
              <MaterialCommunityIcons name="truck-outline" size={38} color="#9CA3AF" />
              <Text style={s.emptyTitle}>No orders ready to ship</Text>
              <Text style={s.emptySub}>
                Orders whose quality checks have been approved by the buyer will appear here for dispatch.
              </Text>
            </View>
          }
          renderItem={({ item: order }) => {
              const summary = getOrderPrimarySummary(order);
              const addressConfirmed = order.deliveryAddressStatus === 'CONFIRMED';
              const addressRequested = order.deliveryAddressStatus === 'REQUESTED';
              const daysLabel = formatDaysRemaining(order.expectedDate);

              return (
                <View style={s.card}>
                  <View style={s.cardTopHeader}>
                    <View style={{ flex: 1 }}>
                      <Text style={s.poTitle}>PO #{order.poNumber}</Text>
                      <Text style={s.placedDate}>
                        Placed on {formatSupplierDate(order.createdAt)}
                      </Text>
                    </View>
                    <View style={s.toShipPill}>
                      <MaterialCommunityIcons
                        name="truck-outline"
                        size={14}
                        color={SUPPLIER_PURPLE}
                      />
                      <Text style={s.toShipPillText}>To Ship</Text>
                    </View>
                  </View>

                  <View style={s.productRow}>
                    <View style={s.thumbWrap}>
                      {summary.imageUri ? (
                        <Image
                          source={{ uri: summary.imageUri }}
                          style={s.thumbImg}
                          resizeMode="contain"
                        />
                      ) : (
                        <MaterialCommunityIcons
                          name="tshirt-crew-outline"
                          size={30}
                          color="#9E82D9"
                        />
                      )}
                    </View>
                    <View style={s.productInfoCol}>
                      <Text style={s.productName} numberOfLines={1}>
                        {summary.title}
                      </Text>
                      <Text style={s.productSub} numberOfLines={1}>
                        Ref: {summary.subtitleCode}
                      </Text>
                      <Text style={s.productSub}>
                        Qty: {summary.totalQty.toLocaleString('en-IN')} pcs
                      </Text>
                    </View>
                    <Text style={s.amountText}>
                      {formatSupplierMoney(order.totalAmount, order.currency)}
                    </Text>
                  </View>

                  <View style={s.kvTable}>
                    <Pressable
                      onPress={() => router.push(`/supplier/order/${order.id}` as any)}
                      style={s.kvRow}
                    >
                      <View style={s.kvLeft}>
                        <MaterialCommunityIcons name="account-outline" size={16} color="#4B5563" />
                        <Text style={s.kvLabel}>Buyer</Text>
                      </View>
                      <View style={s.kvRight}>
                        <Text style={s.kvValue} numberOfLines={1}>
                          {order.buyer?.name || 'Enterprise Buyer'}
                        </Text>
                        <MaterialCommunityIcons name="chevron-right" size={16} color="#6B7280" />
                      </View>
                    </Pressable>

                    <View style={s.kvRow}>
                      <View style={s.kvLeft}>
                        <MaterialCommunityIcons name="truck-fast-outline" size={16} color="#4B5563" />
                        <Text style={s.kvLabel}>Dispatch Status</Text>
                      </View>
                      <View style={s.greenBadge}>
                        <Text style={s.greenBadgeText}>Ready to Dispatch</Text>
                      </View>
                    </View>

                    <View style={s.kvRow}>
                      <View style={s.kvLeft}>
                        <MaterialCommunityIcons name="map-marker-outline" size={16} color="#4B5563" />
                        <Text style={s.kvLabel}>Delivery Address</Text>
                      </View>
                      {addressConfirmed ? (
                        <View style={s.greenBadge}>
                          <MaterialCommunityIcons name="check-circle" size={13} color="#059669" />
                          <Text style={s.greenBadgeText}>Address Confirmed</Text>
                        </View>
                      ) : (
                        <View style={s.amberBadge}>
                          <MaterialCommunityIcons name="clock-outline" size={13} color="#B45309" />
                          <Text style={s.amberBadgeText}>
                            {addressRequested ? 'Requested · Pending' : 'Address Pending'}
                          </Text>
                        </View>
                      )}
                    </View>

                    <View style={[s.kvRow, { borderBottomWidth: 0 }]}>
                      <View style={s.kvLeft}>
                        <MaterialCommunityIcons name="calendar-outline" size={16} color="#4B5563" />
                        <Text style={s.kvLabel}>Target Dispatch Date</Text>
                      </View>
                      <Text style={s.kvDate}>
                        {formatSupplierDate(order.expectedDate)}{' '}
                        {daysLabel ? <Text style={s.kvDays}>{daysLabel}</Text> : null}
                      </Text>
                    </View>
                  </View>

                  <View style={s.actionsRow}>
                    <Pressable
                      onPress={() => setAddressOrder(order)}
                      style={({ pressed }) => [s.outlineBtn, pressed && { opacity: 0.78 }]}
                    >
                      <Text style={s.outlineBtnText} numberOfLines={2}>
                        View Delivery Address
                      </Text>
                    </Pressable>

                    <Pressable
                      onPress={() => {
                        setCourierDraft('');
                        setTrackingDraft('');
                        setNoteDraft('');
                        setDispatchOrder(order);
                      }}
                      style={({ pressed }) => [s.solidBtn, pressed && { opacity: 0.85 }]}
                    >
                      <MaterialCommunityIcons name="truck-delivery-outline" size={16} color="#FFFFFF" />
                      <Text style={s.solidBtnText} numberOfLines={2}>
                        Dispatch Shipment
                      </Text>
                    </Pressable>

                    <Pressable
                      onPress={() =>
                        router.push({
                          pathname: '/supplier/[section]',
                          params: { section: 'payments', orderId: order.id },
                        } as any)
                      }
                      style={({ pressed }) => [s.outlineBtn, pressed && { opacity: 0.78 }]}
                    >
                      <Text style={s.outlineBtnText} numberOfLines={2}>
                        View Payment Status
                      </Text>
                    </Pressable>
                  </View>
                </View>
              );
          }}
        />
      )}

      <SupplierOrdersBottomNav />

      {/* Sort / Filter Modal */}
      <Modal
        visible={filterOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setFilterOpen(false)}
      >
        <Pressable style={s.modalBackdrop} onPress={() => setFilterOpen(false)}>
          <Pressable style={s.sheet} onPress={() => undefined}>
            <View style={s.sheetHandle} />
            <View style={s.sheetHeader}>
              <Text style={s.sheetTitle}>Sort To Ship Orders</Text>
              <Pressable onPress={() => setFilterOpen(false)}>
                <MaterialCommunityIcons name="close" size={22} color="#6B7280" />
              </Pressable>
            </View>
            {(
              [
                ['DATE_ASC', 'Earliest Target Dispatch Date'],
                ['NEWEST', 'Newest Purchase Order'],
                ['AMOUNT_DESC', 'Highest Order Value'],
              ] as const
            ).map(([key, label]) => {
              const selected = sortBy === key;
              return (
                <Pressable
                  key={key}
                  onPress={() => {
                    setSortBy(key);
                    setFilterOpen(false);
                  }}
                  style={s.optionRow}
                >
                  <Text style={[s.optionText, selected && s.optionTextActive]}>{label}</Text>
                  <MaterialCommunityIcons
                    name={selected ? 'radiobox-marked' : 'radiobox-blank'}
                    size={21}
                    color={selected ? SUPPLIER_PURPLE : '#9CA3AF'}
                  />
                </Pressable>
              );
            })}
          </Pressable>
        </Pressable>
      </Modal>

      {/* Delivery Address Viewer / Request Modal */}
      <Modal
        visible={!!addressOrder}
        transparent
        animationType="slide"
        onRequestClose={() => setAddressOrder(null)}
      >
        <Pressable style={s.modalBackdrop} onPress={() => setAddressOrder(null)}>
          <Pressable style={s.sheet} onPress={() => undefined}>
            <View style={s.sheetHandle} />
            <View style={s.sheetHeader}>
              <Text style={s.sheetTitle}>
                Delivery Address · PO #{addressOrder?.poNumber}
              </Text>
              <Pressable onPress={() => setAddressOrder(null)}>
                <MaterialCommunityIcons name="close" size={22} color="#6B7280" />
              </Pressable>
            </View>
            {addressOrder?.deliveryAddressStatus === 'CONFIRMED' ? (
              <View style={s.addrConfirmedBox}>
                <Text style={s.addrRecipient}>
                  {addressOrder.deliveryRecipientName || 'Buyer Recipient'} ·{' '}
                  {addressOrder.deliveryPhone || '—'}
                </Text>
                <Text style={s.addrLines}>
                  {[
                    addressOrder.deliveryAddressLine,
                    addressOrder.deliveryCity,
                    addressOrder.deliveryState,
                    addressOrder.deliveryPostalCode,
                    addressOrder.deliveryCountry,
                  ]
                    .filter(Boolean)
                    .join(', ')}
                </Text>
                {addressOrder.deliveryLatitude != null && addressOrder.deliveryLongitude != null ? (
                  <Pressable
                    onPress={() =>
                      void Linking.openURL(
                        `https://www.google.com/maps/search/?api=1&query=${addressOrder.deliveryLatitude},${addressOrder.deliveryLongitude}`,
                      )
                    }
                    style={{ marginTop: 6 }}
                  >
                    <Text style={{ color: SUPPLIER_PURPLE, fontWeight: '700', fontSize: 13 }}>
                      Open Location Pin in Maps
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            ) : (
              <View style={s.addrPendingBox}>
                <Text style={s.addrPendingTitle}>Buyer delivery address not submitted yet</Text>
                <Text style={s.addrPendingSub}>
                  {addressOrder?.deliveryAddressStatus === 'REQUESTED'
                    ? 'You have already requested the delivery address. The buyer has been notified to submit it.'
                    : 'Request the delivery address from the buyer before dispatching this order.'}
                </Text>
                <Pressable
                  disabled={
                    !addressOrder ||
                    busyId === addressOrder.id ||
                    addressOrder.deliveryAddressStatus === 'REQUESTED'
                  }
                  onPress={() => addressOrder && void handleRequestAddress(addressOrder)}
                  style={[
                    s.modalPrimaryBtn,
                    addressOrder?.deliveryAddressStatus === 'REQUESTED' && { opacity: 0.55 },
                  ]}
                >
                  {busyId === addressOrder?.id ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <Text style={s.modalPrimaryBtnText}>
                      {addressOrder?.deliveryAddressStatus === 'REQUESTED'
                        ? 'Address Requested'
                        : 'Request Buyer Address'}
                    </Text>
                  )}
                </Pressable>
              </View>
            )}
          </Pressable>
        </Pressable>
      </Modal>

      {/* Dispatch Shipment Modal */}
      <Modal
        visible={!!dispatchOrder}
        transparent
        animationType="slide"
        onRequestClose={() => setDispatchOrder(null)}
      >
        <Pressable style={s.modalBackdrop} onPress={() => setDispatchOrder(null)}>
          <Pressable style={s.sheet} onPress={() => undefined}>
            <View style={s.sheetHandle} />
            <View style={s.sheetHeader}>
              <Text style={s.sheetTitle}>Dispatch Shipment · PO #{dispatchOrder?.poNumber}</Text>
              <Pressable onPress={() => setDispatchOrder(null)}>
                <MaterialCommunityIcons name="close" size={22} color="#6B7280" />
              </Pressable>
            </View>

            {dispatchOrder?.deliveryAddressStatus !== 'CONFIRMED' ? (
              <View style={s.addrPendingBox}>
                <Text style={s.addrPendingTitle}>Buyer delivery address required</Text>
                <Text style={s.addrPendingSub}>
                  Request the delivery address from the buyer first. Dispatch unlocks automatically once submitted.
                </Text>
                <Pressable
                  disabled={
                    !dispatchOrder ||
                    busyId === dispatchOrder.id ||
                    dispatchOrder.deliveryAddressStatus === 'REQUESTED'
                  }
                  onPress={() => dispatchOrder && void handleRequestAddress(dispatchOrder)}
                  style={[
                    s.modalPrimaryBtn,
                    dispatchOrder?.deliveryAddressStatus === 'REQUESTED' && { opacity: 0.55 },
                  ]}
                >
                  {busyId === dispatchOrder?.id ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <Text style={s.modalPrimaryBtnText}>
                      {dispatchOrder?.deliveryAddressStatus === 'REQUESTED'
                        ? 'Address Requested · Waiting for Buyer'
                        : 'Request Buyer Address'}
                    </Text>
                  )}
                </Pressable>
              </View>
            ) : (
              <View style={{ gap: 10, paddingTop: 12 }}>
                <Text style={s.inputLabel}>Courier / Logistics Partner (Optional)</Text>
                <TextInput
                  value={courierDraft}
                  onChangeText={setCourierDraft}
                  placeholder="e.g. BlueDart, Delhivery, SafeExpress"
                  placeholderTextColor="#9CA3AF"
                  style={s.modalInput}
                />
                <Text style={s.inputLabel}>Tracking / AWB Number (Optional)</Text>
                <TextInput
                  value={trackingDraft}
                  onChangeText={setTrackingDraft}
                  placeholder="Enter tracking number"
                  placeholderTextColor="#9CA3AF"
                  style={s.modalInput}
                />
                <Text style={s.inputLabel}>Dispatch Note (Optional)</Text>
                <TextInput
                  value={noteDraft}
                  onChangeText={setNoteDraft}
                  placeholder="Packing cartons, challan or invoice reference"
                  placeholderTextColor="#9CA3AF"
                  style={s.modalInput}
                />
                <Pressable
                  disabled={busyId === dispatchOrder.id}
                  onPress={() => void handleDispatch()}
                  style={[s.modalPrimaryBtn, busyId === dispatchOrder.id && { opacity: 0.7 }]}
                >
                  {busyId === dispatchOrder.id ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <Text style={s.modalPrimaryBtnText}>Confirm &amp; Mark Dispatched</Text>
                  )}
                </Pressable>
              </View>
            )}
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F6F4FA' },
  scroll: { flex: 1 },
  content: {
    padding: 14,
    paddingBottom: 24,
    gap: 12,
    width: '100%',
    maxWidth: 840,
    alignSelf: 'center',
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#ECE9F5',
    padding: 14,
    gap: 11,
    shadowColor: '#1E1B4B',
    shadowOpacity: 0.03,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  cardTopHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  poTitle: { fontSize: 16, fontWeight: '800', color: '#111827' },
  placedDate: { fontSize: 12, color: '#6B7280', marginTop: 2 },
  toShipPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: SUPPLIER_LIGHT_PURPLE,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
  },
  toShipPillText: { fontSize: 12, fontWeight: '700', color: SUPPLIER_PURPLE },

  productRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  thumbWrap: {
    width: 68,
    height: 68,
    borderRadius: 12,
    backgroundColor: '#F5F5F8',
    borderWidth: 1,
    borderColor: '#EEEAF5',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    padding: 4,
  },
  thumbImg: { width: '100%', height: '100%' },
  productInfoCol: { flex: 1, minWidth: 0, gap: 2 },
  productName: { fontSize: 15, fontWeight: '700', color: '#111827' },
  productSub: { fontSize: 12.5, color: '#6B7280' },
  amountText: { fontSize: 16, fontWeight: '800', color: '#111827' },

  kvTable: {
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
    paddingTop: 4,
  },
  kvRow: {
    minHeight: 34,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
    paddingVertical: 5,
    gap: 8,
  },
  kvLeft: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  kvLabel: { fontSize: 12.5, color: '#4B5563' },
  kvRight: { flexDirection: 'row', alignItems: 'center', gap: 3, flexShrink: 1 },
  kvValue: { fontSize: 13, fontWeight: '700', color: '#111827' },
  greenBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 20,
  },
  greenBadgeText: { fontSize: 11.5, fontWeight: '700', color: '#15803D' },
  amberBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 20,
  },
  amberBadgeText: { fontSize: 11.5, fontWeight: '700', color: '#92400E' },
  kvDate: { fontSize: 12.5, fontWeight: '700', color: '#111827' },
  kvDays: { color: SUPPLIER_PURPLE, fontWeight: '700' },

  actionsRow: { flexDirection: 'row', gap: 8, marginTop: 2 },
  outlineBtn: {
    flex: 1,
    minHeight: 42,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#C4B5FD',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
    paddingVertical: 6,
  },
  outlineBtnText: { fontSize: 11.5, fontWeight: '700', color: SUPPLIER_PURPLE, textAlign: 'center' },
  solidBtn: {
    flex: 1.15,
    minHeight: 42,
    borderRadius: 10,
    backgroundColor: SUPPLIER_PURPLE,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  solidBtnText: { fontSize: 11.5, fontWeight: '700', color: '#FFFFFF', textAlign: 'center', flexShrink: 1 },

  state: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28, gap: 10 },
  stateTitle: { fontSize: 16, fontWeight: '800', color: '#111827' },
  stateSub: { fontSize: 13, color: '#6B7280', textAlign: 'center', lineHeight: 19 },
  retryBtn: {
    marginTop: 4,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: SUPPLIER_PURPLE,
  },
  retryBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  emptyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#ECE9F5',
    padding: 28,
    alignItems: 'center',
    gap: 8,
  },
  emptyTitle: { fontSize: 15.5, fontWeight: '800', color: '#111827' },
  emptySub: { fontSize: 13, color: '#6B7280', textAlign: 'center', lineHeight: 19 },

  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(17, 24, 39, 0.45)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 28,
  },
  sheetHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#D1D5DB',
    alignSelf: 'center',
    marginBottom: 12,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  sheetTitle: { fontSize: 16, fontWeight: '800', color: '#111827', flex: 1 },
  optionRow: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  optionText: { fontSize: 14, color: '#374151', fontWeight: '600' },
  optionTextActive: { color: SUPPLIER_PURPLE, fontWeight: '700' },
  addrConfirmedBox: {
    marginTop: 12,
    backgroundColor: '#ECFDF5',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#BBF7D0',
    padding: 14,
    gap: 6,
  },
  addrRecipient: { fontSize: 14, fontWeight: '800', color: '#065F46' },
  addrLines: { fontSize: 13, color: '#047857', lineHeight: 19 },
  addrPendingBox: {
    marginTop: 12,
    backgroundColor: '#FFFBEB',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#FDE68A',
    padding: 14,
    gap: 8,
  },
  addrPendingTitle: { fontSize: 14, fontWeight: '800', color: '#92400E' },
  addrPendingSub: { fontSize: 12.5, color: '#92400E', lineHeight: 18 },
  inputLabel: { fontSize: 12.5, fontWeight: '700', color: '#374151' },
  modalInput: {
    minHeight: 44,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 10,
    paddingHorizontal: 12,
    color: '#111827',
    fontSize: 13.5,
  },
  modalPrimaryBtn: {
    minHeight: 44,
    borderRadius: 11,
    backgroundColor: SUPPLIER_PURPLE,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  modalPrimaryBtnText: { color: '#FFFFFF', fontSize: 13.5, fontWeight: '700' },
});
