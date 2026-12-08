import React, { useCallback, useMemo, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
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
  useRealtimeRefresh(() => load(true), ['*']);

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
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.list}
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
          {filtered.map(order => {
            const pill = statusPillInfo(order.status);
            const summary = getPrimaryOrderSummary(order);
            const steps = buildPreShipSteps(order.status);
            const ready = order.status === 'READY_TO_DISPATCH';
            return (
              <View key={order.id} style={styles.card}>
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

                <View style={styles.actionsRow}>
                  {ready ? (
                    <>
                      <Pressable
                        onPress={() => router.push(`/buyer/order/${order.id}` as any)}
                        style={styles.outlineBtn}
                      >
                        <Text style={styles.outlineBtnText}>View Details</Text>
                      </Pressable>
                      <Pressable
                        onPress={() =>
                          router.push({
                            pathname: '/buyer/[section]',
                            params: { section: 'tracking', orderId: order.id },
                          } as any)
                        }
                        style={styles.solidBtn}
                      >
                        <Text style={styles.solidBtnText}>Track Shipment</Text>
                      </Pressable>
                    </>
                  ) : (
                    <>
                      <Pressable
                        onPress={() =>
                          router.push({
                            pathname: '/buyer/[section]',
                            params: { section: 'tracking', orderId: order.id },
                          } as any)
                        }
                        style={styles.solidBtn}
                      >
                        <Text style={styles.solidBtnText}>Track Progress</Text>
                      </Pressable>
                      <Pressable
                        onPress={() => router.push(`/buyer/order/${order.id}` as any)}
                        style={styles.outlineBtn}
                      >
                        <Text style={styles.outlineBtnText}>View Details</Text>
                      </Pressable>
                    </>
                  )}
                </View>
              </View>
            );
          })}
        </ScrollView>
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
});
