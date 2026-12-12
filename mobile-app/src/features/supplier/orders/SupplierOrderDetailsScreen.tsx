import React, { useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Linking,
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
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { DetailSkeleton } from '@/components/Skeleton';
import { useRealtimeRefresh } from '@/hooks/useRealtimeRefresh';
import SupplierQcSubmitModal from '@/features/supplier/orders/SupplierQcSubmitModal';
import {
  extractShippingCarrier,
  fetchSingleSupplierOrder,
  formatSupplierDate,
  formatSupplierMoney,
  getOrderPrimarySummary,
  requestBuyerDeliveryAddress,
  SUPPLIER_ACTIVE_PROD_STATUSES,
  SUPPLIER_NEW_STATUSES,
  updateSupplierOrderStatus,
  type SupplierOrderRecord,
} from '@/features/supplier/orders/supplierOrderService';
import {
  SUPPLIER_GREEN,
  SUPPLIER_LIGHT_PURPLE,
  SUPPLIER_PURPLE,
  SupplierOrdersBottomNav,
  SupplierOrdersHeader,
} from '@/features/supplier/orders/components/SupplierOrderChrome';

export default function SupplierOrderDetailsScreen() {
  const router = useRouter();
  const { orderId } = useLocalSearchParams<{ orderId?: string }>();
  const resolvedId = typeof orderId === 'string' ? orderId : '';
  const [order, setOrder] = useState<SupplierOrderRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [qcOpen, setQcOpen] = useState(false);
  const hasLoadedRef = useRef(false);

  const load = useCallback(
    async (quiet = false) => {
      if (!resolvedId) {
        setError('Purchase order ID is missing.');
        setLoading(false);
        return;
      }
      if (!quiet) setLoading(true);
      setError('');
      try {
        const data = await fetchSingleSupplierOrder(resolvedId);
        setOrder(data);
        hasLoadedRef.current = true;
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Unable to load order details.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [resolvedId],
  );

  useFocusEffect(
    useCallback(() => {
      void load(hasLoadedRef.current);
    }, [load]),
  );

  useRealtimeRefresh(() => load(true), ['order:created', 'order:updated', 'payment:updated', 'payment:refund_updated', 'sample:created', 'sample:updated', 'qc:submitted', 'qc:reviewed', 'milestone:updated']);

  const notify = (title: string, msg: string) => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') window.alert(`${title}: ${msg}`);
    else Alert.alert(title, msg);
  };

  const handleAccept = async () => {
    if (!order) return;
    try {
      setBusy(true);
      await updateSupplierOrderStatus(order.id, {
        status: 'ACCEPTED',
        note: `Supplier accepted purchase order #${order.poNumber}.`,
      });
      await load(true);
      notify('Order Accepted', `PO #${order.poNumber} accepted successfully.`);
    } catch (e) {
      notify('Error', e instanceof Error ? e.message : 'Unable to accept order.');
    } finally {
      setBusy(false);
    }
  };

  const handleRequestAddress = async () => {
    if (!order) return;
    try {
      setBusy(true);
      await requestBuyerDeliveryAddress(order.id);
      await load(true);
      notify('Address Requested', 'Buyer has been notified to submit delivery address.');
    } catch (e) {
      notify('Error', e instanceof Error ? e.message : 'Unable to request delivery address.');
    } finally {
      setBusy(false);
    }
  };

  const handleShare = async () => {
    if (!order) return;
    const summary = getOrderPrimarySummary(order);
    try {
      await Share.share({
        message: `STITCHGRID Purchase Order #${order.poNumber}\nProduct: ${summary.title} (${summary.totalQty} pcs)\nAmount: ${formatSupplierMoney(order.totalAmount, order.currency)}\nStatus: ${order.status.replaceAll('_', ' ')}`,
      });
    } catch {
      // Ignore user cancel
    }
  };

  return (
    <View style={s.screen}>
      <SupplierOrdersHeader
        title="Order Details"
        subtitle={order ? `PO #${order.poNumber}` : 'Purchase order overview & timeline'}
      />

      {loading && !order ? (
        <ScrollView contentContainerStyle={s.content}>
          <DetailSkeleton />
        </ScrollView>
      ) : error && !order ? (
        <View style={s.state}>
          <MaterialCommunityIcons name="cloud-alert-outline" size={38} color="#9CA3AF" />
          <Text style={s.stateTitle}>Couldn&apos;t load order</Text>
          <Text style={s.stateSub}>{error}</Text>
          <Pressable style={s.primaryBtn} onPress={() => void load(false)}>
            <Text style={s.primaryBtnText}>Try Again</Text>
          </Pressable>
        </View>
      ) : order ? (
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
              tintColor={SUPPLIER_PURPLE}
            />
          }
        >
          {/* PO Header Summary Card */}
          <View style={s.card}>
            <View style={s.rowBetween}>
              <Text style={s.poTitle}>PO #{order.poNumber}</Text>
              <View style={s.statusBadge}>
                <Text style={s.statusBadgeText}>{order.status.replaceAll('_', ' ')}</Text>
              </View>
            </View>
            <Text style={s.metaText}>Placed on {formatSupplierDate(order.createdAt)}</Text>
            {order.expectedDate ? (
              <Text style={s.metaText}>Target Delivery: {formatSupplierDate(order.expectedDate)}</Text>
            ) : null}
            <View style={s.rowBetween}>
              <Text style={s.totalValue}>
                {formatSupplierMoney(order.totalAmount, order.currency)}
              </Text>
              <Pressable onPress={() => void handleShare()} style={s.shareChip}>
                <MaterialCommunityIcons name="share-variant-outline" size={16} color={SUPPLIER_PURPLE} />
                <Text style={s.shareChipText}>Share PO</Text>
              </Pressable>
            </View>
          </View>

          {/* Buyer Information */}
          <View style={s.card}>
            <Text style={s.sectionTitle}>Buyer Organization</Text>
            <View style={s.buyerCardRow}>
              <View style={s.buyerAvatar}>
                <MaterialCommunityIcons name="domain" size={22} color={SUPPLIER_PURPLE} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={s.buyerName}>{order.buyer?.name || 'Enterprise Buyer'}</Text>
                {order.buyer?.city ? (
                  <Text style={s.metaText}>
                    {[order.buyer.city, order.buyer.country].filter(Boolean).join(', ')}
                  </Text>
                ) : null}
              </View>
              <Pressable
                onPress={() =>
                  router.push({ pathname: '/supplier/[section]', params: { section: 'chat' } } as any)
                }
                style={s.chatChip}
              >
                <MaterialCommunityIcons name="message-text-outline" size={16} color={SUPPLIER_PURPLE} />
                <Text style={s.shareChipText}>Message</Text>
              </Pressable>
            </View>
          </View>

          {/* Order Items */}
          <View style={s.card}>
            <Text style={s.sectionTitle}>Order Line Items</Text>
            {getOrderPrimarySummary(order).imageUri ? (
              <Image
                source={{ uri: getOrderPrimarySummary(order).imageUri }}
                style={s.heroImg}
                resizeMode="contain"
              />
            ) : null}
            {(order.items || []).map(item => (
              <View key={item.id} style={s.itemRow}>
                <View style={{ flex: 1 }}>
                  <Text style={s.itemName}>{item.name}</Text>
                  <Text style={s.metaText}>
                    Qty: {Number(item.quantity || 0).toLocaleString('en-IN')} pcs
                    {item.unitPrice != null
                      ? ` · ${formatSupplierMoney(item.unitPrice, order.currency)} / pc`
                      : ''}
                  </Text>
                </View>
                {item.unitPrice != null ? (
                  <Text style={s.itemAmount}>
                    {formatSupplierMoney(
                      Number(item.unitPrice) * Number(item.quantity || 0),
                      order.currency,
                    )}
                  </Text>
                ) : null}
              </View>
            ))}
          </View>

          {/* Contextual Supplier Action */}
          <View style={s.card}>
            <Text style={s.sectionTitle}>Quick Actions</Text>
            <View style={s.actionWrap}>
              {SUPPLIER_NEW_STATUSES.has(order.status) ? (
                <Pressable
                  disabled={busy}
                  onPress={() => void handleAccept()}
                  style={s.primaryBtn}
                >
                  {busy ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <Text style={s.primaryBtnText}>Accept Order</Text>
                  )}
                </Pressable>
              ) : null}
              {SUPPLIER_ACTIVE_PROD_STATUSES.has(order.status) ? (
                <Pressable onPress={() => setQcOpen(true)} style={s.primaryBtn}>
                  <Text style={s.primaryBtnText}>Submit Quality Inspection (QC)</Text>
                </Pressable>
              ) : null}
              {order.status === 'READY_TO_DISPATCH' && order.deliveryAddressStatus !== 'CONFIRMED' ? (
                <Pressable
                  disabled={busy || order.deliveryAddressStatus === 'REQUESTED'}
                  onPress={() => void handleRequestAddress()}
                  style={[
                    s.primaryBtn,
                    order.deliveryAddressStatus === 'REQUESTED' && { opacity: 0.6 },
                  ]}
                >
                  <Text style={s.primaryBtnText}>
                    {order.deliveryAddressStatus === 'REQUESTED'
                      ? 'Delivery Address Requested'
                      : 'Request Buyer Delivery Address'}
                  </Text>
                </Pressable>
              ) : null}
              <View style={s.actionLinksRow}>
                <Pressable
                  onPress={() =>
                    router.push({
                      pathname: '/supplier/[section]',
                      params: { section: 'tracking', orderId: order.id },
                    } as any)
                  }
                  style={s.outlineBtn}
                >
                  <Text style={s.outlineBtnText}>Milestones</Text>
                </Pressable>
                <Pressable
                  onPress={() =>
                    router.push({
                      pathname: '/supplier/[section]',
                      params: { section: 'samples', orderId: order.id },
                    } as any)
                  }
                  style={s.outlineBtn}
                >
                  <Text style={s.outlineBtnText}>Samples</Text>
                </Pressable>
                <Pressable
                  onPress={() =>
                    router.push({
                      pathname: '/supplier/[section]',
                      params: { section: 'payments', orderId: order.id },
                    } as any)
                  }
                  style={s.outlineBtn}
                >
                  <Text style={s.outlineBtnText}>Payments</Text>
                </Pressable>
              </View>
            </View>
          </View>

          {/* Delivery & Shipment */}
          <View style={s.card}>
            <Text style={s.sectionTitle}>Delivery &amp; Shipment</Text>
            <Text style={s.metaText}>
              Address Status: {(order.deliveryAddressStatus || 'NOT_REQUESTED').replaceAll('_', ' ')}
            </Text>
            {order.deliveryAddressLine ? (
              <View style={s.addrBox}>
                <Text style={s.buyerName}>
                  {order.deliveryRecipientName} · {order.deliveryPhone}
                </Text>
                <Text style={s.metaText}>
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
                {order.deliveryLatitude != null && order.deliveryLongitude != null ? (
                  <Pressable
                    onPress={() =>
                      void Linking.openURL(
                        `https://www.google.com/maps/search/?api=1&query=${order.deliveryLatitude},${order.deliveryLongitude}`,
                      )
                    }
                  >
                    <Text style={{ color: SUPPLIER_PURPLE, fontWeight: '700', fontSize: 12.5 }}>
                      Open Location in Maps
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            ) : null}
            {order.trackingNumber || order.dispatchDate ? (
              <View style={s.addrBox}>
                <Text style={s.metaText}>Courier: {extractShippingCarrier(order)}</Text>
                <Text style={s.metaText}>
                  Tracking Number: {order.trackingNumber || 'Not assigned'}
                </Text>
                <Text style={s.metaText}>
                  Dispatch Date: {formatSupplierDate(order.dispatchDate, true)}
                </Text>
              </View>
            ) : null}
          </View>

          {/* Payment Milestones */}
          {!!order.paymentPlan?.milestones?.length && (
            <View style={s.card}>
              <Text style={s.sectionTitle}>Payment Milestones</Text>
              {[...order.paymentPlan.milestones]
                .sort((a, b) => a.sequence - b.sequence)
                .map(m => {
                  const paid = ['PAID', 'RELEASED'].includes(m.status);
                  return (
                    <View key={m.id} style={s.milestoneRow}>
                      <MaterialCommunityIcons
                        name={paid ? 'check-circle' : 'clock-outline'}
                        size={18}
                        color={paid ? SUPPLIER_GREEN : '#9CA3AF'}
                      />
                      <View style={{ flex: 1 }}>
                        <Text style={s.itemName}>{m.title}</Text>
                        <Text style={s.metaText}>{m.status.replaceAll('_', ' ')}</Text>
                      </View>
                      <Text style={s.itemAmount}>
                        {formatSupplierMoney(m.amount, order.paymentPlan?.currency || order.currency)}
                      </Text>
                    </View>
                  );
                })}
            </View>
          )}

          {/* Chronological Timeline */}
          {!!order.events?.length && (
            <View style={s.card}>
              <Text style={s.sectionTitle}>Order Timeline</Text>
              {order.events.map(evt => (
                <View key={evt.id} style={s.eventRow}>
                  <View style={s.eventDot} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={s.itemName}>{evt.eventType.replaceAll('_', ' ')}</Text>
                    {evt.note ? <Text style={s.metaText}>{evt.note}</Text> : null}
                    <Text style={s.eventDate}>{formatSupplierDate(evt.createdAt, true)}</Text>
                  </View>
                </View>
              ))}
            </View>
          )}
        </ScrollView>
      ) : null}

      <SupplierOrdersBottomNav />

      <SupplierQcSubmitModal
        visible={qcOpen}
        orderId={order?.id || ''}
        poNumber={order?.poNumber || ''}
        onClose={() => setQcOpen(false)}
        onSubmitted={() => {
          setQcOpen(false);
          void load(true);
        }}
      />
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F6F4FA' },
  scroll: { flex: 1 },
  content: {
    padding: 14,
    paddingBottom: 28,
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
    gap: 10,
  },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  poTitle: { fontSize: 17, fontWeight: '800', color: '#111827', flex: 1 },
  statusBadge: {
    backgroundColor: SUPPLIER_LIGHT_PURPLE,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
  },
  statusBadgeText: { fontSize: 11.5, fontWeight: '700', color: SUPPLIER_PURPLE },
  metaText: { fontSize: 12.5, color: '#6B7280', lineHeight: 18 },
  totalValue: { fontSize: 19, fontWeight: '800', color: '#111827' },
  shareChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: SUPPLIER_LIGHT_PURPLE,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
  },
  shareChipText: { fontSize: 12, fontWeight: '700', color: SUPPLIER_PURPLE },

  sectionTitle: { fontSize: 15, fontWeight: '800', color: '#111827' },
  buyerCardRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  buyerAvatar: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: SUPPLIER_LIGHT_PURPLE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buyerName: { fontSize: 14.5, fontWeight: '700', color: '#111827' },
  chatChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: SUPPLIER_LIGHT_PURPLE,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
  },

  heroImg: { width: '100%', height: 140, borderRadius: 12, backgroundColor: '#F8F7FC' },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
    gap: 10,
  },
  itemName: { fontSize: 13.5, fontWeight: '700', color: '#111827' },
  itemAmount: { fontSize: 13.5, fontWeight: '800', color: '#111827' },

  actionWrap: { gap: 10 },
  actionLinksRow: { flexDirection: 'row', gap: 8 },
  primaryBtn: {
    minHeight: 42,
    borderRadius: 10,
    backgroundColor: SUPPLIER_PURPLE,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  primaryBtnText: { fontSize: 13.5, fontWeight: '700', color: '#FFFFFF' },
  outlineBtn: {
    flex: 1,
    minHeight: 40,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#C4B5FD',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  outlineBtnText: { fontSize: 12.5, fontWeight: '700', color: SUPPLIER_PURPLE },

  addrBox: {
    backgroundColor: '#F8F7FC',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#ECE9F5',
    padding: 10,
    gap: 4,
  },
  milestoneRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  eventRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 4 },
  eventDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: SUPPLIER_PURPLE,
    marginTop: 5,
  },
  eventDate: { fontSize: 11, color: '#9CA3AF' },

  state: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28, gap: 10 },
  stateTitle: { fontSize: 16, fontWeight: '800', color: '#111827' },
  stateSub: { fontSize: 13, color: '#6B7280', textAlign: 'center', lineHeight: 19 },
});
