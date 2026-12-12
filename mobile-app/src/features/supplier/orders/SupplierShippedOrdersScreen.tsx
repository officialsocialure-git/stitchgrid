import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  Alert,
  FlatList,
  Image,
  Linking,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { ListSkeleton } from '@/components/Skeleton';
import { useRealtimeRefresh } from '@/hooks/useRealtimeRefresh';
import {
  extractShippingCarrier,
  fetchSupplierOrdersDataset,
  formatSupplierDate,
  formatSupplierMoney,
  getOrderPrimarySummary,
  SUPPLIER_SHIPPED_STATUSES,
  type SupplierOrderRecord,
} from '@/features/supplier/orders/supplierOrderService';
import {
  SUPPLIER_LIGHT_PURPLE,
  SUPPLIER_PURPLE,
  SupplierOrderSearchBar,
  SupplierOrdersBottomNav,
  SupplierOrdersHeader,
} from '@/features/supplier/orders/components/SupplierOrderChrome';

type ShippedFilter = 'ALL' | 'IN_TRANSIT' | 'DELIVERED';

function shortDayMonth(value?: string | null): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
}

export default function SupplierShippedOrdersScreen() {
  const router = useRouter();
  const [orders, setOrders] = useState<SupplierOrderRecord[]>([]);
  const [stageCounts, setStageCounts] = useState({
    newCount: 0,
    inProductionCount: 0,
    toShipCount: 0,
    shippedCount: 0,
    returnsCount: 0,
  });
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<ShippedFilter>('ALL');
  const [filterOpen, setFilterOpen] = useState(false);
  const [trackOrder, setTrackOrder] = useState<SupplierOrderRecord | null>(null);
  const hasLoadedRef = useRef(false);

  const load = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    setError('');
    try {
      const data = await fetchSupplierOrdersDataset();
      const shippedList = data.orders.filter(o => SUPPLIER_SHIPPED_STATUSES.has(o.status));
      setOrders(shippedList);
      setStageCounts(data.stageCounts);
      setUnreadNotifications(data.unreadNotifications);
      setTrackOrder(curr => (curr ? shippedList.find(o => o.id === curr.id) || curr : null));
      hasLoadedRef.current = true;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load shipped orders.');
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

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter(order => {
      const isDelivered = ['DELIVERED', 'COMPLETED'].includes(order.status);
      if (statusFilter === 'IN_TRANSIT' && isDelivered) return false;
      if (statusFilter === 'DELIVERED' && !isDelivered) return false;
      if (!q) return true;
      const summary = getOrderPrimarySummary(order);
      return [
        order.poNumber,
        order.buyer?.name || '',
        order.trackingNumber || '',
        summary.title,
        ...(order.items || []).map(i => i.name),
      ].some(v => v.toLowerCase().includes(q));
    });
  }, [orders, search, statusFilter]);

  const copyTracking = async (trackingNo: string, poNumber: string) => {
    if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard) {
      try {
        await navigator.clipboard.writeText(trackingNo);
        window.alert(`Copied tracking number ${trackingNo}`);
        return;
      } catch {
        // Fallback below
      }
    }
    Alert.alert(`Tracking · PO #${poNumber}`, trackingNo, [
      { text: 'Share', onPress: () => void Share.share({ message: `PO #${poNumber} Tracking: ${trackingNo}` }) },
      { text: 'OK' },
    ]);
  };

  const stageNavTabs: { key: string; label: string; count: number; route: string; active?: boolean }[] = [
    { key: 'new', label: 'New', count: stageCounts.newCount, route: '/supplier/new-orders' },
    {
      key: 'prod',
      label: 'In Production',
      count: stageCounts.inProductionCount,
      route: '/supplier/in-production',
    },
    { key: 'toship', label: 'To Ship', count: stageCounts.toShipCount, route: '/supplier/to-ship' },
    {
      key: 'shipped',
      label: 'Shipped',
      count: stageCounts.shippedCount,
      route: '/supplier/shipped',
      active: true,
    },
    { key: 'returns', label: 'Returns', count: stageCounts.returnsCount, route: '/supplier/returns' },
  ];

  return (
    <View style={s.screen}>
      <SupplierOrdersHeader
        title="Shipped Orders"
        subtitle="Orders that have been dispatched to the buyer."
        unreadNotifications={unreadNotifications}
      />

      {loading && !orders.length ? (
        <ScrollView contentContainerStyle={s.content}>
          <ListSkeleton count={3} variant="stacked" />
        </ScrollView>
      ) : error && !orders.length ? (
        <View style={s.state}>
          <MaterialCommunityIcons name="cloud-alert-outline" size={38} color="#9CA3AF" />
          <Text style={s.stateTitle}>Unable to load Shipped Orders</Text>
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
                placeholder="Search by PO number, buyer or product"
                onPressFilter={() => setFilterOpen(true)}
                tintFilterButton
                filterActive={statusFilter !== 'ALL'}
              />

              {/* 5-Stage Horizontal Stage Switcher Strip matching reference */}
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={s.stageBarWrap}
                style={s.stageBarOuter}
              >
                {stageNavTabs.map(st => (
                  <Pressable
                    key={st.key}
                    onPress={() => {
                      if (!st.active) router.replace(st.route as any);
                    }}
                    style={[s.stagePill, st.active && s.stagePillActive]}
                  >
                    <Text style={[s.stagePillLabel, st.active && s.stagePillLabelActive]}>
                      {st.label}
                    </Text>
                    <View style={[s.stageCountBubble, st.active && s.stageCountBubbleActive]}>
                      <Text style={[s.stageCountText, st.active && s.stageCountTextActive]}>
                        {st.count}
                      </Text>
                    </View>
                  </Pressable>
                ))}
              </ScrollView>
            </>
          }
          ListEmptyComponent={
            <View style={s.emptyCard}>
              <MaterialCommunityIcons name="truck-check-outline" size={38} color="#9CA3AF" />
              <Text style={s.emptyTitle}>No shipped orders found</Text>
              <Text style={s.emptySub}>
                Orders you dispatch to buyers will appear here with shipment tracking details.
              </Text>
            </View>
          }
          renderItem={({ item: order }) => {
              const summary = getOrderPrimarySummary(order);
              const isDelivered = ['DELIVERED', 'COMPLETED'].includes(order.status);
              const dispatchDateVal = order.dispatchDate || order.updatedAt || order.createdAt;
              const carrier = extractShippingCarrier(order);
              const tracking = order.trackingNumber || 'Pending AWB';

              const steps = [
                {
                  label: 'Dispatched',
                  date: shortDayMonth(dispatchDateVal),
                  state: 'done' as const,
                },
                {
                  label: 'In Transit',
                  date: shortDayMonth(dispatchDateVal),
                  state: isDelivered ? ('done' as const) : ('active' as const),
                },
                {
                  label: 'Out for Delivery',
                  date: isDelivered ? shortDayMonth(order.deliveryDate) : '—',
                  state: isDelivered ? ('done' as const) : ('pending' as const),
                },
                {
                  label: 'Delivered',
                  date: isDelivered ? shortDayMonth(order.deliveryDate || order.updatedAt) : '—',
                  state: isDelivered ? ('done' as const) : ('pending' as const),
                },
              ];

              return (
                <View style={s.card}>
                  <Pressable
                    onPress={() => router.push(`/supplier/order/${order.id}` as any)}
                    style={s.cardHeader}
                  >
                    <View style={s.poIconBox}>
                      <MaterialCommunityIcons
                        name="package-variant-closed"
                        size={20}
                        color={SUPPLIER_PURPLE}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={s.poText} numberOfLines={1}>
                        PO #{order.poNumber}
                      </Text>
                      <Text style={s.buyerSub} numberOfLines={1}>
                        Buyer: {order.buyer?.name || 'Enterprise Buyer'}
                      </Text>
                    </View>
                    <View style={s.shippedPill}>
                      <MaterialCommunityIcons name="truck-outline" size={14} color="#059669" />
                      <Text style={s.shippedPillText}>
                        {isDelivered ? 'Delivered' : 'Shipped'}
                      </Text>
                    </View>
                    <MaterialCommunityIcons name="chevron-right" size={18} color="#6B7280" />
                  </Pressable>

                  <View style={s.productSummaryBox}>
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
                          size={26}
                          color="#9E82D9"
                        />
                      )}
                    </View>
                    <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                      <Text style={s.productName} numberOfLines={1}>
                        {summary.title}
                      </Text>
                      <Text style={s.productMeta}>
                        Qty: {summary.totalQty.toLocaleString('en-IN')} pcs   |   Amount:{' '}
                        <Text style={s.productAmount}>
                          {formatSupplierMoney(order.totalAmount, order.currency)}
                        </Text>
                      </Text>
                    </View>
                  </View>

                  <View style={s.shipMetaGrid}>
                    <View style={s.shipMetaCol}>
                      <MaterialCommunityIcons name="calendar-outline" size={15} color="#6B7280" />
                      <View style={{ flex: 1 }}>
                        <Text style={s.shipMetaLabel}>Dispatch Date</Text>
                        <Text style={s.shipMetaVal} numberOfLines={1}>
                          {formatSupplierDate(dispatchDateVal)}
                        </Text>
                      </View>
                    </View>

                    <View style={s.shipMetaDivider} />

                    <View style={s.shipMetaCol}>
                      <MaterialCommunityIcons name="truck-outline" size={15} color="#6B7280" />
                      <View style={{ flex: 1 }}>
                        <Text style={s.shipMetaLabel}>Shipping Via</Text>
                        <Text style={s.shipMetaVal} numberOfLines={1}>
                          {carrier}
                        </Text>
                      </View>
                    </View>

                    <View style={s.shipMetaDivider} />

                    <View style={s.shipMetaCol}>
                      <MaterialCommunityIcons name="cube-outline" size={15} color="#6B7280" />
                      <View style={{ flex: 1 }}>
                        <Text style={s.shipMetaLabel}>Tracking No.</Text>
                        <Pressable
                          onPress={() =>
                            order.trackingNumber &&
                            void copyTracking(order.trackingNumber, order.poNumber)
                          }
                          style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}
                        >
                          <Text
                            style={[s.shipMetaVal, order.trackingNumber && s.trackingLink]}
                            numberOfLines={1}
                          >
                            {tracking}
                          </Text>
                          {order.trackingNumber ? (
                            <MaterialCommunityIcons
                              name="content-copy"
                              size={12}
                              color={SUPPLIER_PURPLE}
                            />
                          ) : null}
                        </Pressable>
                      </View>
                    </View>
                  </View>

                  {/* 4-Stage Horizontal Delivery Stepper */}
                  <View style={s.stepperWrap}>
                    {steps.map((step, idx) => {
                      const isLast = idx === steps.length - 1;
                      const prevDone = idx > 0 && steps[idx - 1].state === 'done';
                      return (
                        <View key={step.label} style={s.stepCol}>
                          <View style={s.stepLineRow}>
                            <View
                              style={[
                                s.stepLine,
                                idx === 0 && { backgroundColor: 'transparent' },
                                prevDone && { backgroundColor: SUPPLIER_PURPLE },
                              ]}
                            />
                            <View
                              style={[
                                s.stepDot,
                                step.state === 'done' && {
                                  backgroundColor: SUPPLIER_PURPLE,
                                  borderColor: SUPPLIER_PURPLE,
                                },
                                step.state === 'active' && {
                                  backgroundColor: '#FFFFFF',
                                  borderColor: SUPPLIER_PURPLE,
                                  borderWidth: 2,
                                },
                              ]}
                            >
                              {step.state === 'done' ? (
                                <MaterialCommunityIcons name="check" size={11} color="#FFFFFF" />
                              ) : step.state === 'active' ? (
                                <View style={s.stepInnerPurple} />
                              ) : null}
                            </View>
                            <View
                              style={[
                                s.stepLine,
                                isLast && { backgroundColor: 'transparent' },
                                step.state === 'done' && !isLast && { backgroundColor: SUPPLIER_PURPLE },
                              ]}
                            />
                          </View>
                          <Text style={s.stepLabel} numberOfLines={1}>
                            {step.label}
                          </Text>
                          <Text style={s.stepDate}>{step.date}</Text>
                        </View>
                      );
                    })}
                  </View>

                  <View style={s.actionsRow}>
                    <Pressable
                      onPress={() => router.push(`/supplier/order/${order.id}` as any)}
                      style={({ pressed }) => [s.outlineBtn, pressed && { opacity: 0.78 }]}
                    >
                      <MaterialCommunityIcons
                        name="file-document-outline"
                        size={15}
                        color={SUPPLIER_PURPLE}
                      />
                      <Text style={s.outlineBtnText} numberOfLines={2}>
                        View Shipment Details
                      </Text>
                    </Pressable>

                    <Pressable
                      onPress={() => setTrackOrder(order)}
                      style={({ pressed }) => [s.solidBtn, pressed && { opacity: 0.85 }]}
                    >
                      <MaterialCommunityIcons
                        name="map-marker-outline"
                        size={16}
                        color="#FFFFFF"
                      />
                      <Text style={s.solidBtnText} numberOfLines={1}>
                        Track Delivery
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
                      <MaterialCommunityIcons name="wallet-outline" size={15} color={SUPPLIER_PURPLE} />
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

      {/* Filter Sheet */}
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
              <Text style={s.sheetTitle}>Filter Shipped Orders</Text>
              <Pressable onPress={() => setFilterOpen(false)}>
                <MaterialCommunityIcons name="close" size={22} color="#6B7280" />
              </Pressable>
            </View>
            {(
              [
                ['ALL', 'All Shipped Orders'],
                ['IN_TRANSIT', 'In Transit (Awaiting Delivery)'],
                ['DELIVERED', 'Delivered / Completed'],
              ] as const
            ).map(([key, label]) => {
              const selected = statusFilter === key;
              return (
                <Pressable
                  key={key}
                  onPress={() => {
                    setStatusFilter(key);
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

      {/* Track Delivery Live Modal */}
      <Modal
        visible={!!trackOrder}
        transparent
        animationType="slide"
        onRequestClose={() => setTrackOrder(null)}
      >
        <Pressable style={s.modalBackdrop} onPress={() => setTrackOrder(null)}>
          <Pressable style={s.sheet} onPress={() => undefined}>
            <View style={s.sheetHandle} />
            <View style={s.sheetHeader}>
              <Text style={s.sheetTitle}>
                Delivery Tracking · PO #{trackOrder?.poNumber}
              </Text>
              <Pressable onPress={() => setTrackOrder(null)}>
                <MaterialCommunityIcons name="close" size={22} color="#6B7280" />
              </Pressable>
            </View>
            {trackOrder ? (
              <View style={{ gap: 10, paddingTop: 12 }}>
                <View style={s.trackInfoCard}>
                  <Text style={s.trackLine}>
                    Status:{' '}
                    <Text style={{ fontWeight: '800', color: SUPPLIER_PURPLE }}>
                      {trackOrder.status.replaceAll('_', ' ')}
                    </Text>
                  </Text>
                  <Text style={s.trackLine}>
                    Courier: {extractShippingCarrier(trackOrder)}
                  </Text>
                  <Text style={s.trackLine}>
                    Tracking Number: {trackOrder.trackingNumber || 'Not assigned'}
                  </Text>
                  <Text style={s.trackLine}>
                    Dispatched: {formatSupplierDate(trackOrder.dispatchDate, true)}
                  </Text>
                  {trackOrder.deliveryDate ? (
                    <Text style={s.trackLine}>
                      Delivered: {formatSupplierDate(trackOrder.deliveryDate, true)}
                    </Text>
                  ) : null}
                </View>

                {trackOrder.deliveryAddressLine ? (
                  <View style={s.trackInfoCard}>
                    <Text style={{ fontSize: 12.5, fontWeight: '800', color: '#111827' }}>
                      Buyer Destination
                    </Text>
                    <Text style={s.trackLine}>
                      {trackOrder.deliveryRecipientName} · {trackOrder.deliveryPhone}
                    </Text>
                    <Text style={s.trackLine}>
                      {[
                        trackOrder.deliveryAddressLine,
                        trackOrder.deliveryCity,
                        trackOrder.deliveryState,
                        trackOrder.deliveryPostalCode,
                      ]
                        .filter(Boolean)
                        .join(', ')}
                    </Text>
                    {trackOrder.deliveryLatitude != null &&
                    trackOrder.deliveryLongitude != null ? (
                      <Pressable
                        onPress={() =>
                          void Linking.openURL(
                            `https://www.google.com/maps/search/?api=1&query=${trackOrder.deliveryLatitude},${trackOrder.deliveryLongitude}`,
                          )
                        }
                      >
                        <Text style={{ color: SUPPLIER_PURPLE, fontWeight: '700', fontSize: 12.5 }}>
                          Open Destination Pin
                        </Text>
                      </Pressable>
                    ) : null}
                  </View>
                ) : null}

                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <Pressable
                    onPress={() => {
                      const id = trackOrder.id;
                      setTrackOrder(null);
                      router.push({
                        pathname: '/supplier/[section]',
                        params: { section: 'tracking', orderId: id },
                      } as any);
                    }}
                    style={s.modalOutlineBtn}
                  >
                    <Text style={s.modalOutlineBtnText}>Full Milestones</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => {
                      const id = trackOrder.id;
                      setTrackOrder(null);
                      router.push(`/supplier/order/${id}` as any);
                    }}
                    style={s.modalPrimaryBtn}
                  >
                    <Text style={s.modalPrimaryBtnText}>Order Details</Text>
                  </Pressable>
                </View>
              </View>
            ) : null}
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
  stageBarOuter: { flexGrow: 0 },
  stageBarWrap: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#ECE9F5',
    padding: 5,
    gap: 6,
    flexDirection: 'row',
    alignItems: 'center',
  },
  stagePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 9,
  },
  stagePillActive: { backgroundColor: SUPPLIER_PURPLE },
  stagePillLabel: { fontSize: 12, fontWeight: '700', color: '#4B5563' },
  stagePillLabelActive: { color: '#FFFFFF' },
  stageCountBubble: {
    backgroundColor: '#EDE9FE',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 10,
  },
  stageCountBubbleActive: { backgroundColor: 'rgba(255,255,255,0.22)' },
  stageCountText: { fontSize: 11, fontWeight: '800', color: SUPPLIER_PURPLE },
  stageCountTextActive: { color: '#FFFFFF' },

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
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  poIconBox: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: SUPPLIER_LIGHT_PURPLE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  poText: { fontSize: 15, fontWeight: '800', color: '#111827' },
  buyerSub: { fontSize: 12.5, color: '#6B7280', marginTop: 1 },
  shippedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
  },
  shippedPillText: { fontSize: 11.5, fontWeight: '700', color: '#15803D' },

  productSummaryBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#F9F8FC',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#F1EFF6',
    padding: 9,
  },
  thumbWrap: {
    width: 54,
    height: 54,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#ECE9F5',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    padding: 3,
  },
  thumbImg: { width: '100%', height: '100%' },
  productName: { fontSize: 14, fontWeight: '700', color: '#111827' },
  productMeta: { fontSize: 12.5, color: '#4B5563' },
  productAmount: { fontWeight: '800', color: '#111827' },

  shipMetaGrid: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 4,
  },
  shipMetaCol: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 5,
    paddingHorizontal: 2,
  },
  shipMetaDivider: { width: 1, height: 28, backgroundColor: '#ECE9F5', marginHorizontal: 4 },
  shipMetaLabel: { fontSize: 10.5, color: '#6B7280' },
  shipMetaVal: { fontSize: 11.5, fontWeight: '700', color: '#111827', marginTop: 1 },
  trackingLink: { color: SUPPLIER_PURPLE, textDecorationLine: 'underline' },

  stepperWrap: { flexDirection: 'row', paddingTop: 4 },
  stepCol: { flex: 1, alignItems: 'center' },
  stepLineRow: { width: '100%', flexDirection: 'row', alignItems: 'center' },
  stepLine: { flex: 1, height: 2, backgroundColor: '#E5E7EB' },
  stepDot: {
    width: 19,
    height: 19,
    borderRadius: 10,
    backgroundColor: '#E5E7EB',
    borderWidth: 1,
    borderColor: '#D1D5DB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepInnerPurple: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: SUPPLIER_PURPLE,
  },
  stepLabel: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#111827',
    marginTop: 5,
    textAlign: 'center',
  },
  stepDate: { fontSize: 10, color: '#6B7280', marginTop: 1 },

  actionsRow: { flexDirection: 'row', gap: 8, marginTop: 2 },
  outlineBtn: {
    flex: 1,
    minHeight: 40,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#C4B5FD',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 6,
    paddingVertical: 5,
  },
  outlineBtnText: { fontSize: 11, fontWeight: '700', color: SUPPLIER_PURPLE, textAlign: 'center', flexShrink: 1 },
  solidBtn: {
    flex: 1.05,
    minHeight: 40,
    borderRadius: 10,
    backgroundColor: SUPPLIER_PURPLE,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 8,
  },
  solidBtnText: { fontSize: 11.5, fontWeight: '700', color: '#FFFFFF' },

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
  trackInfoCard: {
    backgroundColor: '#F8F7FC',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#ECE9F5',
    padding: 12,
    gap: 5,
  },
  trackLine: { fontSize: 13, color: '#374151' },
  modalOutlineBtn: {
    flex: 1,
    minHeight: 42,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#C4B5FD',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalOutlineBtnText: { fontSize: 13, fontWeight: '700', color: SUPPLIER_PURPLE },
  modalPrimaryBtn: {
    flex: 1,
    minHeight: 42,
    borderRadius: 10,
    backgroundColor: SUPPLIER_PURPLE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalPrimaryBtnText: { fontSize: 13, fontWeight: '700', color: '#FFFFFF' },
});
