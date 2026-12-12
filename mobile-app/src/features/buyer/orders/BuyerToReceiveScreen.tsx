import React, { useCallback, useMemo, useState } from 'react';
import {
  Alert,
  FlatList,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { apiRequest } from '@/services/api';
import { ListSkeleton } from '@/components/Skeleton';
import { useRealtimeRefresh } from '@/hooks/useRealtimeRefresh';
import {
  fetchBuyerOrdersDataset,
  formatOrderMoney,
  getPrimaryOrderSummary,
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

type ToReceiveTab = 'ALL' | 'SHIPPED' | 'IN_TRANSIT' | 'OUT_FOR_DELIVERY';

function classifyReceiveStage(order: BuyerOrderRecord): Exclude<ToReceiveTab, 'ALL'> {
  if (order.trackingNumber && /out/i.test(order.trackingNumber)) return 'OUT_FOR_DELIVERY';
  if (order.dispatchDate) return 'IN_TRANSIT';
  return 'SHIPPED';
}

function buildReceiveSteps(stage: Exclude<ToReceiveTab, 'ALL'>): { label: string; state: StepNodeState }[] {
  if (stage === 'OUT_FOR_DELIVERY') {
    return [
      { label: 'Shipped', state: 'done' },
      { label: 'In Transit', state: 'done' },
      { label: 'Out for Delivery', state: 'active' },
      { label: 'Delivered', state: 'pending' },
    ];
  }
  if (stage === 'IN_TRANSIT') {
    return [
      { label: 'Shipped', state: 'done' },
      { label: 'In Transit', state: 'active' },
      { label: 'Out for Delivery', state: 'pending' },
      { label: 'Delivered', state: 'pending' },
    ];
  }
  return [
    { label: 'Shipped', state: 'active' },
    { label: 'In Transit', state: 'pending' },
    { label: 'Out for Delivery', state: 'pending' },
    { label: 'Delivered', state: 'pending' },
  ];
}

export default function BuyerToReceiveScreen() {
  const router = useRouter();
  const [orders, setOrders] = useState<BuyerOrderRecord[]>([]);
  const [activeTab, setActiveTab] = useState<ToReceiveTab>('ALL');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);

  const load = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    setError('');
    try {
      const { orders: all } = await fetchBuyerOrdersDataset();
      setOrders(all.filter(o => o.status === 'DISPATCHED'));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load shipments.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  const confirmDeliveryReceived = (order: BuyerOrderRecord) => {
    if (updatingOrderId) return;
    Alert.alert(
      'Confirm delivery received?',
      'Please confirm only after you have physically received and checked all cartons for this order.',
      [
        { text: 'Not Yet', style: 'cancel' },
        {
          text: 'Yes, Confirm Received',
          onPress: async () => {
            try {
              setUpdatingOrderId(order.id);
              await apiRequest(`/purchase-orders/${order.id}/status`, {
                method: 'PATCH',
                body: { status: 'DELIVERED', note: 'Buyer confirmed delivery received from To Receive.' },
              });
              await load(true);
              Alert.alert('Delivery confirmed', 'Your order has moved to To Review.');
            } catch (e) {
              Alert.alert('Unable to confirm delivery', e instanceof Error ? e.message : 'Please try again.');
            } finally {
              setUpdatingOrderId(null);
            }
          },
        },
      ],
    );
  };

  useFocusEffect(
    useCallback(() => {
      void load(orders.length > 0);
    }, [load, orders.length]),
  );
  useRealtimeRefresh(() => load(true), ['order:created', 'order:updated', 'payment:updated', 'payment:refund_updated', 'sample:created', 'sample:updated', 'qc:submitted', 'qc:reviewed', 'milestone:updated']);

  const counts = useMemo(() => {
    let shipped = 0;
    let inTransit = 0;
    let outForDelivery = 0;
    for (const o of orders) {
      const st = classifyReceiveStage(o);
      if (st === 'SHIPPED') shipped += 1;
      else if (st === 'IN_TRANSIT') inTransit += 1;
      else outForDelivery += 1;
    }
    return { all: orders.length, shipped, inTransit, outForDelivery };
  }, [orders]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter(order => {
      if (activeTab !== 'ALL' && classifyReceiveStage(order) !== activeTab) return false;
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
      <OrderHeaderChrome title="To Receive" />

      <OrderFilterBar<ToReceiveTab>
        tabs={[
          { key: 'ALL', label: 'All', count: counts.all },
          { key: 'SHIPPED', label: 'Shipped', count: counts.shipped },
          { key: 'IN_TRANSIT', label: 'In Transit', count: counts.inTransit },
          { key: 'OUT_FOR_DELIVERY', label: 'Out for Delivery', count: counts.outForDelivery },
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
          <Text style={styles.stateTitle}>Unable to load shipments</Text>
          <Text style={styles.stateDesc}>{error}</Text>
          <Pressable onPress={() => void load(false)} style={styles.primaryBtn}>
            <Text style={styles.primaryBtnText}>Try Again</Text>
          </Pressable>
        </View>
      ) : filtered.length === 0 ? (
        <View style={styles.stateBox}>
          <MaterialCommunityIcons name="truck-fast-outline" size={44} color="#C4B5FD" />
          <Text style={styles.stateTitle}>No shipments in transit</Text>
          <Text style={styles.stateDesc}>
            Dispatched purchase orders on the way to your facility will appear here.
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
            const stage = classifyReceiveStage(order);
            const summary = getPrimaryOrderSummary(order);
            const steps = buildReceiveSteps(stage);
            const isOut = stage === 'OUT_FOR_DELIVERY';
            return (
              <View style={styles.card}>
                <View style={styles.cardTopRow}>
                  <View>
                    <Text style={styles.poText}>#{order.poNumber}</Text>
                    <Text style={styles.supplierText}>{order.supplier?.name || 'Verified Supplier'}</Text>
                  </View>
                  <View
                    style={[
                      styles.statusPill,
                      { backgroundColor: isOut ? '#DBEAFE' : '#DCFCE7' },
                    ]}
                  >
                    <Text
                      style={[
                        styles.statusPillText,
                        { color: isOut ? '#1D4ED8' : '#15803D' },
                      ]}
                    >
                      {isOut ? 'Out for Delivery' : stage === 'IN_TRANSIT' ? 'In Transit' : 'Shipped'}
                    </Text>
                  </View>
                </View>

                <OrderProductPreview
                  imageUri={summary.imageUri}
                  title={summary.title}
                  qtyLabel={`Qty: ${summary.totalQty.toLocaleString('en-IN')} pcs`}
                  amountLabel={formatOrderMoney(order.totalAmount, order.currency)}
                  onPress={() => router.push(`/buyer/order/${order.id}` as any)}
                />

                <OrderHorizontalStepper steps={steps} />

                <View style={styles.actionsRow}>
                  <Pressable
                    onPress={() => confirmDeliveryReceived(order)}
                    disabled={updatingOrderId === order.id}
                    style={[styles.solidBtn, updatingOrderId === order.id && { opacity: 0.65 }]}
                  >
                    {updatingOrderId === order.id ? (
                      <Text style={styles.solidBtnText}>Confirming...</Text>
                    ) : (
                      <Text style={styles.solidBtnText}>Confirm Delivery Received</Text>
                    )}
                  </Pressable>
                  <Pressable
                    onPress={() => router.push(`/buyer/order/${order.id}` as any)}
                    style={styles.outlineBtn}
                  >
                    <Text style={styles.outlineBtnText}>View Details</Text>
                  </Pressable>
                </View>
              </View>
            );
          }}
        />
      )}

      <OrdersBottomNavigation />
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
  actionsRow: { flexDirection: 'row', gap: 10, marginTop: 4 },
  solidBtn: {
    flex: 1,
    height: 40,
    borderRadius: 10,
    backgroundColor: ORDERS_PURPLE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  solidBtnText: { fontSize: 12, fontWeight: '700', color: '#FFFFFF', textAlign: 'center', paddingHorizontal: 4, lineHeight: 15 },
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
});
