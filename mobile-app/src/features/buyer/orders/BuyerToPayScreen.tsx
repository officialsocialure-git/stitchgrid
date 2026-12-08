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
  fetchBuyerOrdersDataset,
  formatOrderMoney,
  getDuePaymentStage,
  getPrimaryOrderSummary,
  type BuyerOrderRecord,
} from '@/features/buyer/orders/orderService';
import {
  OrderFilterBar,
  OrderHeaderChrome,
  OrderProductPreview,
  OrdersBottomNavigation,
  ORDERS_PURPLE,
} from '@/features/buyer/orders/components/OrderScreenChrome';

type ToPayTab = 'ALL' | 'SAMPLE' | 'PRODUCTION' | 'FINAL';

export default function BuyerToPayScreen() {
  const router = useRouter();
  const [orders, setOrders] = useState<BuyerOrderRecord[]>([]);
  const [activeTab, setActiveTab] = useState<ToPayTab>('ALL');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    setError('');
    try {
      const { orders: all } = await fetchBuyerOrdersDataset();
      const due = all.filter(o => getDuePaymentStage(o).kind !== null);
      setOrders(due);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load pending payments.');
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
    let sample = 0;
    let production = 0;
    let finalCount = 0;
    for (const o of orders) {
      const kind = getDuePaymentStage(o).kind;
      if (kind === 'SAMPLE') sample += 1;
      else if (kind === 'PRODUCTION') production += 1;
      else if (kind === 'FINAL') finalCount += 1;
    }
    return { all: orders.length, sample, production, finalCount };
  }, [orders]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter(order => {
      const due = getDuePaymentStage(order);
      if (activeTab !== 'ALL' && due.kind !== activeTab) return false;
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
      <OrderHeaderChrome title="To Pay" />

      <OrderFilterBar<ToPayTab>
        tabs={[
          { key: 'ALL', label: 'All', count: counts.all },
          { key: 'SAMPLE', label: 'Sample', count: counts.sample },
          { key: 'PRODUCTION', label: 'Production', count: counts.production },
          { key: 'FINAL', label: 'Final', count: counts.finalCount },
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
          <Text style={styles.stateTitle}>Unable to load payments</Text>
          <Text style={styles.stateDesc}>{error}</Text>
          <Pressable onPress={() => void load(false)} style={styles.primaryBtn}>
            <Text style={styles.primaryBtnText}>Try Again</Text>
          </Pressable>
        </View>
      ) : filtered.length === 0 ? (
        <View style={styles.stateBox}>
          <MaterialCommunityIcons name="credit-card-check-outline" size={44} color="#C4B5FD" />
          <Text style={styles.stateTitle}>No pending payments</Text>
          <Text style={styles.stateDesc}>
            Orders awaiting sample, production, or final milestone payments appear here.
          </Text>
          <Pressable
            onPress={() => router.push({ pathname: '/buyer/[section]', params: { section: 'payments' } } as any)}
            style={styles.secondaryPill}
          >
            <Text style={styles.secondaryPillText}>Open Milestone Payments</Text>
          </Pressable>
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
            const due = getDuePaymentStage(order);
            const summary = getPrimaryOrderSummary(order);
            return (
              <View key={order.id} style={styles.card}>
                <View style={styles.cardTopRow}>
                  <View>
                    <Text style={styles.poText}>#{order.poNumber}</Text>
                    <Text style={styles.supplierText}>{order.supplier?.name || 'Verified Supplier'}</Text>
                  </View>
                  <View style={styles.duePill}>
                    <Text style={styles.duePillText}>{due.label || 'Payment Due'}</Text>
                  </View>
                </View>

                <OrderProductPreview
                  imageUri={summary.imageUri}
                  title={summary.title}
                  qtyLabel={`Qty: ${summary.totalQty.toLocaleString('en-IN')} pcs`}
                  amountLabel={formatOrderMoney(due.amount || order.totalAmount, order.currency)}
                  onPress={() => router.push(`/buyer/order/${order.id}` as any)}
                />

                <View style={styles.actionsRow}>
                  <Pressable
                    onPress={() =>
                      router.push({
                        pathname: '/buyer/[section]',
                        params: { section: 'payments', orderId: order.id },
                      } as any)
                    }
                    style={styles.solidBtn}
                  >
                    <Text style={styles.solidBtnText}>Pay Now</Text>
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
  duePill: {
    backgroundColor: '#FEE2E2',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  duePillText: { fontSize: 11, fontWeight: '700', color: '#B91C1C' },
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
  secondaryPill: {
    marginTop: 6,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: ORDERS_PURPLE,
    paddingHorizontal: 16,
    paddingVertical: 9,
  },
  secondaryPillText: { fontSize: 13, fontWeight: '700', color: ORDERS_PURPLE },
});
