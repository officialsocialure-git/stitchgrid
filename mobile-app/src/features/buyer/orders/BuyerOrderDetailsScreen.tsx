import React, { useCallback, useMemo, useState } from 'react';
import {
  Alert,
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DetailSkeleton } from '@/components/Skeleton';
import { useRealtimeRefresh } from '@/hooks/useRealtimeRefresh';
import { apiRequest } from '@/services/api';
import {
  fetchSingleBuyerOrder,
  formatOrderDate,
  formatOrderMoney,
  getDuePaymentStage,
  resolveOrderImageUrl,
  type BuyerOrderRecord,
} from '@/features/buyer/orders/orderService';
import {
  ORDERS_GREEN,
  ORDERS_LIGHT_PURPLE,
  ORDERS_PURPLE,
  OrdersBottomNavigation,
} from '@/features/buyer/orders/components/OrderScreenChrome';

type TimelineRow = {
  title: string;
  subtitle: string;
  state: 'done' | 'active' | 'pending';
};

function buildOrderTimeline(order: BuyerOrderRecord): TimelineRow[] {
  const s = order.status;
  const orderPlacedDone = true;
  const prodDone = [
    'QC_PENDING',
    'QC',
    'READY_TO_DISPATCH',
    'DISPATCHED',
    'DELIVERED',
    'COMPLETED',
  ].includes(s);
  const prodActive = ['PRODUCTION_STARTED', 'IN_PRODUCTION', 'SAMPLE_PENDING', 'SAMPLE_APPROVED'].includes(s);
  const shippedDone = ['DISPATCHED', 'DELIVERED', 'COMPLETED'].includes(s);
  const shippedActive = s === 'READY_TO_DISPATCH';
  const transitDone = ['DELIVERED', 'COMPLETED'].includes(s);
  const transitActive = s === 'DISPATCHED';
  const deliveredDone = ['DELIVERED', 'COMPLETED'].includes(s);

  const eventTime = (keyword: RegExp) => {
    const match = (order.events || []).find(ev => keyword.test(ev.eventType) || keyword.test(ev.note || ''));
    return match ? formatOrderDate(match.createdAt, true) : '';
  };

  return [
    {
      title: 'Order Confirmed',
      subtitle: formatOrderDate(order.createdAt, true),
      state: orderPlacedDone ? 'done' : 'pending',
    },
    {
      title: prodDone ? 'Production Completed' : 'In Production',
      subtitle: eventTime(/production|sample|qc/i) || (prodDone ? 'Completed' : prodActive ? 'In progress' : 'Pending'),
      state: prodDone ? 'done' : prodActive ? 'active' : 'pending',
    },
    {
      title: 'Shipped',
      subtitle: order.dispatchDate
        ? formatOrderDate(order.dispatchDate, true)
        : eventTime(/dispatch|ship/i) || (shippedActive ? 'Ready for dispatch' : 'Pending'),
      state: shippedDone ? 'done' : shippedActive ? 'active' : 'pending',
    },
    {
      title: 'In Transit',
      subtitle: order.trackingNumber
        ? `Tracking: ${order.trackingNumber}`
        : eventTime(/transit|dispatch/i) || (transitActive ? 'On the way' : 'Pending'),
      state: transitDone ? 'done' : transitActive ? 'active' : 'pending',
    },
    {
      title: 'Delivered',
      subtitle: order.deliveryDate
        ? formatOrderDate(order.deliveryDate, true)
        : order.expectedDate
          ? `Expected: ${formatOrderDate(order.expectedDate)}`
          : 'Awaiting delivery',
      state: deliveredDone ? 'done' : 'pending',
    },
  ];
}

export default function BuyerOrderDetailsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ orderId?: string }>();
  const orderId = typeof params.orderId === 'string' ? params.orderId : '';

  const [order, setOrder] = useState<BuyerOrderRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [updatingStatus, setUpdatingStatus] = useState(false);

  const load = useCallback(async (quiet = false) => {
    if (!orderId) return;
    if (!quiet) setLoading(true);
    setError('');
    try {
      const data = await fetchSingleBuyerOrder(orderId);
      setOrder(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load order details.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [orderId]);

  useFocusEffect(
    useCallback(() => {
      void load(Boolean(order));
    }, [load, order]),
  );
  useRealtimeRefresh(() => load(true), ['*']);

  const timeline = useMemo(() => (order ? buildOrderTimeline(order) : []), [order]);
  const dueStage = useMemo(() => (order ? getDuePaymentStage(order) : null), [order]);

  const handleShareOrderSummary = async () => {
    if (!order) return;
    const itemLines = (order.items || [])
      .map(i => `- ${i.name}: ${i.quantity} pcs`)
      .join('\n');
    try {
      await Share.share({
        message: `STITCHGRID Purchase Order #${order.poNumber}\nSupplier: ${order.supplier?.name || 'Supplier'}\nStatus: ${order.status.replaceAll('_', ' ')}\nTotal: ${formatOrderMoney(order.totalAmount, order.currency)}\n${itemLines}`,
      });
    } catch {
      // Dismissed share sheet cleanly
    }
  };

  const confirmDelivery = () => {
    if (!order || updatingStatus) return;
    Alert.alert(
      'Confirm delivery received?',
      'Mark this purchase order as delivered once all cartons pass your warehouse receipt check.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Confirm Delivery',
          onPress: async () => {
            setUpdatingStatus(true);
            try {
              await apiRequest(`/purchase-orders/${order.id}/status`, {
                method: 'PATCH',
                body: { status: 'DELIVERED', note: 'Buyer confirmed delivery received' },
              });
              await load(true);
            } catch (e) {
              Alert.alert(
                'Unable to update status',
                e instanceof Error ? e.message : 'Please try again.',
              );
            } finally {
              setUpdatingStatus(false);
            }
          },
        },
      ],
    );
  };

  const photoUri = resolveOrderImageUrl(order?.quotation?.rfq?.sampleImageUrl);

  return (
    <View style={styles.screen}>
      {/* Custom Top Header matching Reference Screen 4 */}
      <View style={[styles.headerBar, { paddingTop: insets.top }]}>
        <View style={styles.headerInner}>
          <Pressable onPress={() => router.back()} hitSlop={10} style={styles.backBtn}>
            <MaterialCommunityIcons name="arrow-left" size={22} color="#111827" />
          </Pressable>
          <Text style={styles.headerTitle}>Order Details</Text>
          <View style={styles.headerActions}>
            <Pressable
              onPress={() =>
                router.push({ pathname: '/buyer/[section]', params: { section: 'chat' } } as any)
              }
              hitSlop={8}
              style={styles.headerIconBtn}
              accessibilityLabel="Message supplier"
            >
              <MaterialCommunityIcons name="message-text-outline" size={21} color={ORDERS_PURPLE} />
            </Pressable>
            <Pressable
              onPress={() => void handleShareOrderSummary()}
              hitSlop={8}
              style={styles.headerIconBtn}
              accessibilityLabel="Download or share order summary"
            >
              <MaterialCommunityIcons name="download-outline" size={22} color={ORDERS_PURPLE} />
            </Pressable>
          </View>
        </View>
      </View>

      {loading ? (
        <ScrollView contentContainerStyle={styles.content}>
          <DetailSkeleton />
        </ScrollView>
      ) : error || !order ? (
        <View style={styles.stateBox}>
          <MaterialCommunityIcons name="cloud-alert-outline" size={38} color="#9CA3AF" />
          <Text style={styles.stateTitle}>Unable to load order details</Text>
          <Text style={styles.stateDesc}>{error || 'Purchase order not found.'}</Text>
          <Pressable onPress={() => void load(false)} style={styles.primaryBtn}>
            <Text style={styles.primaryBtnText}>Try Again</Text>
          </Pressable>
        </View>
      ) : (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.content}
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
        >
          {/* PO Number + Status Pill */}
          <View style={styles.orderMetaRow}>
            <View>
              <Text style={styles.poNumber}>#{order.poNumber}</Text>
              <Text style={styles.placedOn}>Placed on {formatOrderDate(order.createdAt)}</Text>
            </View>
            <View
              style={[
                styles.statusBadge,
                {
                  backgroundColor: order.status === 'CANCELLED' ? '#FEE2E2' : '#DCFCE7',
                },
              ]}
            >
              <View
                style={[
                  styles.statusDot,
                  { backgroundColor: order.status === 'CANCELLED' ? '#DC2626' : ORDERS_GREEN },
                ]}
              />
              <Text
                style={[
                  styles.statusBadgeText,
                  { color: order.status === 'CANCELLED' ? '#B91C1C' : '#15803D' },
                ]}
              >
                {order.status.replaceAll('_', ' ')}
              </Text>
            </View>
          </View>

          {/* Supplier Card */}
          <Pressable
            onPress={() =>
              router.push({
                pathname: '/buyer/supplier-preview/[organizationId]',
                params: { organizationId: order.supplierOrgId },
              } as any)
            }
            style={styles.supplierCard}
          >
            <View style={styles.supplierIconBox}>
              <MaterialCommunityIcons name="office-building" size={24} color={ORDERS_PURPLE} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={styles.supplierName}>{order.supplier?.name || 'Verified Supplier'}</Text>
              <View style={styles.verifiedRow}>
                <MaterialCommunityIcons name="check-circle" size={14} color={ORDERS_GREEN} />
                <Text style={styles.verifiedText}>Verified Supplier</Text>
                {order.supplier?.city ? (
                  <Text style={styles.cityText}>· {order.supplier.city}</Text>
                ) : null}
              </View>
            </View>
            <MaterialCommunityIcons name="chevron-right" size={20} color="#6B7280" />
          </Pressable>

          {/* Products Card */}
          <View style={styles.card}>
            <Text style={styles.cardHeading}>Products</Text>
            {(order.items || []).map(item => (
              <View key={item.id} style={styles.productItemRow}>
                <View style={styles.productThumbBox}>
                  {photoUri ? (
                    <Image source={{ uri: photoUri }} style={styles.productThumb} resizeMode="contain" />
                  ) : (
                    <MaterialCommunityIcons name="tshirt-crew-outline" size={24} color="#9CA3AF" />
                  )}
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.productTitle}>{item.name}</Text>
                  <Text style={styles.productQty}>
                    Qty: {Number(item.quantity || 0).toLocaleString('en-IN')} pcs
                  </Text>
                </View>
                <Text style={styles.productPrice}>
                  {item.unitPrice
                    ? formatOrderMoney(Number(item.unitPrice) * Number(item.quantity || 1), order.currency)
                    : formatOrderMoney(order.totalAmount, order.currency)}
                </Text>
              </View>
            ))}
            <View style={styles.totalBar}>
              <Text style={styles.totalLabel}>Order Total</Text>
              <Text style={styles.totalAmount}>
                {formatOrderMoney(order.totalAmount, order.currency)}
              </Text>
            </View>
          </View>

          {/* Order Timeline Card */}
          <View style={styles.card}>
            <Text style={styles.cardHeading}>Order Timeline</Text>
            <View style={styles.timelineList}>
              {timeline.map((step, idx) => {
                const isLast = idx === timeline.length - 1;
                return (
                  <View key={step.title} style={styles.timelineRow}>
                    <View style={styles.timelineAxis}>
                      <View
                        style={[
                          styles.timelineDot,
                          step.state === 'done' && { backgroundColor: ORDERS_GREEN, borderColor: ORDERS_GREEN },
                          step.state === 'active' && { backgroundColor: ORDERS_PURPLE, borderColor: ORDERS_PURPLE },
                        ]}
                      >
                        {step.state === 'done' ? (
                          <MaterialCommunityIcons name="check" size={11} color="#FFFFFF" />
                        ) : step.state === 'active' ? (
                          <View style={styles.timelineInnerDot} />
                        ) : null}
                      </View>
                      {!isLast ? (
                        <View
                          style={[
                            styles.timelineConnector,
                            step.state === 'done' && { backgroundColor: ORDERS_GREEN },
                          ]}
                        />
                      ) : null}
                    </View>
                    <View style={styles.timelineCopy}>
                      <Text
                        style={[
                          styles.timelineTitle,
                          step.state === 'pending' && { color: '#9CA3AF', fontWeight: '500' },
                        ]}
                      >
                        {step.title}
                      </Text>
                      <Text style={styles.timelineSub}>{step.subtitle}</Text>
                    </View>
                  </View>
                );
              })}
            </View>
          </View>

          {/* Payment Milestones Card */}
          <View style={styles.card}>
            <View style={styles.rowBetween}>
              <Text style={styles.cardHeading}>Payment Milestones</Text>
              <Pressable
                onPress={() =>
                  router.push({
                    pathname: '/buyer/[section]',
                    params: { section: 'payment-history', orderId: order.id },
                  } as any)
                }
              >
                <Text style={styles.linkText}>Payment History</Text>
              </Pressable>
            </View>

            {(order.paymentPlan?.milestones || []).length > 0 ? (
              (order.paymentPlan?.milestones || []).map(ms => {
                const paid = ['PAID', 'RELEASED', 'COMPLETED'].includes(ms.status);
                const due = ms.status === 'DUE';
                return (
                  <View key={ms.id} style={styles.milestoneRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.milestoneTitle}>{ms.title}</Text>
                      <Text style={styles.milestoneMeta}>
                        {formatOrderMoney(ms.amount, order.currency)} · {ms.status.replaceAll('_', ' ')}
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.msPill,
                        { backgroundColor: paid ? '#DCFCE7' : due ? '#FEE2E2' : '#F3F4F6' },
                      ]}
                    >
                      <Text
                        style={[
                          styles.msPillText,
                          { color: paid ? '#15803D' : due ? '#B91C1C' : '#4B5563' },
                        ]}
                      >
                        {paid ? 'Paid' : due ? 'Due' : ms.status}
                      </Text>
                    </View>
                  </View>
                );
              })
            ) : (
              <Text style={styles.emptySubText}>
                Payment plan will activate once the supplier sets production &amp; final milestones.
              </Text>
            )}

            {dueStage?.kind ? (
              <Pressable
                onPress={() =>
                  router.push({
                    pathname: '/buyer/[section]',
                    params: { section: 'payments', orderId: order.id },
                  } as any)
                }
                style={styles.payNowFullBtn}
              >
                <Text style={styles.payNowFullText}>
                  Pay Now ({formatOrderMoney(dueStage.amount, order.currency)})
                </Text>
              </Pressable>
            ) : null}
          </View>

          {/* Shipment & Delivery Address */}
          <View style={styles.card}>
            <Text style={styles.cardHeading}>Shipment &amp; Delivery</Text>
            <View style={styles.infoPair}>
              <Text style={styles.infoLabel}>Tracking ID</Text>
              <Text style={styles.infoValue}>{order.trackingNumber || 'Not dispatched yet'}</Text>
            </View>
            <View style={styles.infoPair}>
              <Text style={styles.infoLabel}>Expected Delivery</Text>
              <Text style={styles.infoValue}>{formatOrderDate(order.expectedDate)}</Text>
            </View>
            {order.deliveryAddressLine ? (
              <View style={styles.addressBox}>
                <Text style={styles.addrName}>
                  {order.deliveryRecipientName || 'Delivery Destination'}
                  {order.deliveryPhone ? ` · ${order.deliveryPhone}` : ''}
                </Text>
                <Text style={styles.addrLine}>
                  {[
                    order.deliveryAddressLine,
                    order.deliveryCity,
                    order.deliveryState,
                    order.deliveryPostalCode,
                    order.deliveryCountry,
                  ]
                    .filter(Boolean)
                    .join(', ')}
                </Text>
              </View>
            ) : null}

            <View style={styles.bottomActionsRow}>
              <Pressable
                onPress={() =>
                  router.push({
                    pathname: '/buyer/[section]',
                    params: { section: 'tracking', orderId: order.id },
                  } as any)
                }
                style={styles.outlineFullBtn}
              >
                <Text style={styles.outlineFullText}>Live Production Tracking</Text>
              </Pressable>

              {order.status === 'DISPATCHED' ? (
                <Pressable
                  onPress={confirmDelivery}
                  disabled={updatingStatus}
                  style={styles.solidFullBtn}
                >
                  <Text style={styles.solidFullText}>
                    {updatingStatus ? 'Updating...' : 'Confirm Delivery'}
                  </Text>
                </Pressable>
              ) : ['DELIVERED', 'COMPLETED'].includes(order.status) && !order.buyerReviewSubmitted ? (
                <Pressable
                  onPress={() => router.push('/buyer/to-review' as any)}
                  style={styles.solidFullBtn}
                >
                  <Text style={styles.solidFullText}>Write a Review</Text>
                </Pressable>
              ) : null}
            </View>
          </View>
        </ScrollView>
      )}

      <OrdersBottomNavigation />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F9FAFB' },
  headerBar: {
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#F1EFF6',
  },
  headerInner: {
    height: 50,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  backBtn: { padding: 2 },
  headerTitle: { flex: 1, fontSize: 18, fontWeight: '800', color: '#111827' },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  headerIconBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: ORDERS_LIGHT_PURPLE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scroll: { flex: 1 },
  content: { padding: 14, paddingBottom: 28, gap: 12 },
  orderMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 2,
  },
  poNumber: { fontSize: 18, fontWeight: '900', color: '#111827' },
  placedOn: { fontSize: 12, color: '#6B7280', marginTop: 2 },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 999,
    paddingHorizontal: 11,
    paddingVertical: 5,
  },
  statusDot: { width: 7, height: 7, borderRadius: 4 },
  statusBadgeText: { fontSize: 11.5, fontWeight: '700' },
  supplierCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  supplierIconBox: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: ORDERS_LIGHT_PURPLE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  supplierName: { fontSize: 14.5, fontWeight: '800', color: '#111827' },
  verifiedRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
  verifiedText: { fontSize: 11.5, fontWeight: '700', color: '#047857' },
  cityText: { fontSize: 11.5, color: '#6B7280' },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    padding: 14,
    gap: 10,
  },
  cardHeading: { fontSize: 15, fontWeight: '800', color: '#111827' },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  linkText: { fontSize: 12.5, fontWeight: '700', color: ORDERS_PURPLE },
  productItemRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  productThumbBox: {
    width: 58,
    height: 58,
    borderRadius: 10,
    backgroundColor: '#F8F7FC',
    borderWidth: 1,
    borderColor: '#EFEBF8',
    padding: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  productThumb: { width: '100%', height: '100%' },
  productTitle: { fontSize: 13.5, fontWeight: '700', color: '#111827' },
  productQty: { fontSize: 12, color: '#6B7280', marginTop: 2 },
  productPrice: { fontSize: 14.5, fontWeight: '800', color: '#111827' },
  totalBar: {
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
    paddingTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  totalLabel: { fontSize: 13.5, fontWeight: '700', color: '#4B5563' },
  totalAmount: { fontSize: 16, fontWeight: '900', color: ORDERS_PURPLE },
  timelineList: { gap: 2, marginTop: 2 },
  timelineRow: { flexDirection: 'row', minHeight: 52 },
  timelineAxis: { width: 26, alignItems: 'center' },
  timelineDot: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: '#D1D5DB',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  timelineInnerDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#FFFFFF' },
  timelineConnector: { width: 2, flex: 1, backgroundColor: '#E5E7EB', marginVertical: 2 },
  timelineCopy: { flex: 1, paddingLeft: 10, paddingBottom: 12, gap: 2 },
  timelineTitle: { fontSize: 13.5, fontWeight: '700', color: '#111827' },
  timelineSub: { fontSize: 11.5, color: '#6B7280' },
  milestoneRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
    gap: 10,
  },
  milestoneTitle: { fontSize: 13, fontWeight: '700', color: '#111827' },
  milestoneMeta: { fontSize: 11.5, color: '#6B7280', marginTop: 1 },
  msPill: { borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3 },
  msPillText: { fontSize: 11, fontWeight: '700' },
  emptySubText: { fontSize: 12.5, color: '#6B7280', lineHeight: 18 },
  payNowFullBtn: {
    height: 42,
    borderRadius: 10,
    backgroundColor: ORDERS_PURPLE,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  payNowFullText: { fontSize: 13.5, fontWeight: '700', color: '#FFFFFF' },
  infoPair: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  infoLabel: { fontSize: 12.5, color: '#6B7280', fontWeight: '500' },
  infoValue: { fontSize: 12.5, color: '#111827', fontWeight: '700' },
  addressBox: {
    borderRadius: 10,
    backgroundColor: ORDERS_LIGHT_PURPLE,
    padding: 11,
    gap: 3,
  },
  addrName: { fontSize: 12.5, fontWeight: '700', color: '#111827' },
  addrLine: { fontSize: 12, color: '#4B5563', lineHeight: 17 },
  bottomActionsRow: { gap: 8, marginTop: 4 },
  outlineFullBtn: {
    height: 42,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: ORDERS_PURPLE,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  outlineFullText: { fontSize: 13.5, fontWeight: '700', color: ORDERS_PURPLE },
  solidFullBtn: {
    height: 42,
    borderRadius: 10,
    backgroundColor: ORDERS_PURPLE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  solidFullText: { fontSize: 13.5, fontWeight: '700', color: '#FFFFFF' },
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
});
