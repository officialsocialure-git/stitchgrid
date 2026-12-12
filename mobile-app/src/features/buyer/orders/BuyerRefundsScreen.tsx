import React, { useCallback, useMemo, useState } from 'react';
import {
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
import { ListSkeleton } from '@/components/Skeleton';
import { useRealtimeRefresh } from '@/hooks/useRealtimeRefresh';
import {
  fetchBuyerOrdersDataset,
  formatOrderDate,
  formatOrderMoney,
  getPrimaryOrderSummary,
  type RefundDisplayEntry,
} from '@/features/buyer/orders/orderService';
import {
  OrderFilterBar,
  OrderHeaderChrome,
  OrderHorizontalStepper,
  OrderProductPreview,
  OrdersBottomNavigation,
  ORDERS_GREEN,
  ORDERS_PURPLE,
  type StepNodeState,
} from '@/features/buyer/orders/components/OrderScreenChrome';

type RefundTab = 'ALL' | 'REQUESTED' | 'PROCESSING' | 'COMPLETED';

function buildRefundSteps(
  status: RefundDisplayEntry['status'],
): { label: string; state: StepNodeState }[] {
  if (status === 'PROCESSING') {
    return [
      { label: 'Requested', state: 'done' },
      { label: 'Under Review', state: 'done' },
      { label: 'Processing', state: 'warning' },
      { label: 'Completed', state: 'pending' },
    ];
  }
  if (status === 'UNDER_REVIEW') {
    return [
      { label: 'Requested', state: 'done' },
      { label: 'Under Review', state: 'active' },
      { label: 'Processing', state: 'pending' },
      { label: 'Completed', state: 'pending' },
    ];
  }
  return [
    { label: 'Requested', state: 'active' },
    { label: 'Under Review', state: 'pending' },
    { label: 'Processing', state: 'pending' },
    { label: 'Completed', state: 'pending' },
  ];
}

export default function BuyerRefundsScreen() {
  const router = useRouter();
  const [refunds, setRefunds] = useState<RefundDisplayEntry[]>([]);
  const [activeTab, setActiveTab] = useState<RefundTab>('ALL');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    setError('');
    try {
      const { refundEntries } = await fetchBuyerOrdersDataset();
      setRefunds(refundEntries);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load refunds.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load(refunds.length > 0);
    }, [load, refunds.length]),
  );
  useRealtimeRefresh(() => load(true), ['order:created', 'order:updated', 'payment:updated', 'payment:refund_updated', 'sample:created', 'sample:updated', 'qc:submitted', 'qc:reviewed', 'milestone:updated']);

  const counts = useMemo(() => {
    let requested = 0;
    let processing = 0;
    let completed = 0;
    for (const r of refunds) {
      if (r.status === 'COMPLETED') completed += 1;
      else if (r.status === 'PROCESSING' || r.status === 'UNDER_REVIEW') processing += 1;
      else if (r.status === 'REQUESTED') requested += 1;
    }
    return { all: refunds.length, requested, processing, completed };
  }, [refunds]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return refunds.filter(entry => {
      if (activeTab === 'COMPLETED' && entry.status !== 'COMPLETED') return false;
      if (activeTab === 'REQUESTED' && entry.status !== 'REQUESTED') return false;
      if (
        activeTab === 'PROCESSING' &&
        entry.status !== 'PROCESSING' &&
        entry.status !== 'UNDER_REVIEW'
      ) {
        return false;
      }
      if (!q) return true;
      const summary = getPrimaryOrderSummary(entry.order);
      return (
        entry.order.poNumber.toLowerCase().includes(q) ||
        (entry.order.supplier?.name || '').toLowerCase().includes(q) ||
        summary.title.toLowerCase().includes(q)
      );
    });
  }, [activeTab, refunds, search]);

  return (
    <View style={styles.screen}>
      <OrderHeaderChrome title="Refunds" />

      <OrderFilterBar<RefundTab>
        tabs={[
          { key: 'ALL', label: 'All', count: counts.all },
          { key: 'REQUESTED', label: 'Requested', count: counts.requested },
          { key: 'PROCESSING', label: 'Processing', count: counts.processing },
          { key: 'COMPLETED', label: 'Completed', count: counts.completed },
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
          <Text style={styles.stateTitle}>Unable to load refunds</Text>
          <Text style={styles.stateDesc}>{error}</Text>
          <Pressable onPress={() => void load(false)} style={styles.primaryBtn}>
            <Text style={styles.primaryBtnText}>Try Again</Text>
          </Pressable>
        </View>
      ) : filtered.length === 0 ? (
        <View style={styles.stateBox}>
          <MaterialCommunityIcons name="cached" size={44} color="#C4B5FD" />
          <Text style={styles.stateTitle}>No refunds found</Text>
          <Text style={styles.stateDesc}>
            Any refund requests or completed refunds for your orders will be tracked here.
          </Text>
          <Pressable
            onPress={() =>
              router.push({ pathname: '/buyer/[section]', params: { section: 'payment-history' } } as any)
            }
            style={styles.secondaryPill}
          >
            <Text style={styles.secondaryPillText}>View Payment History</Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          style={styles.scroll}
          contentContainerStyle={styles.list}
          data={filtered}
          keyExtractor={entry => entry.refundId}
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
          renderItem={({ item: entry }) => {
            const summary = getPrimaryOrderSummary(entry.order);
            const isCompleted = entry.status === 'COMPLETED';
            const isRejected = entry.status === 'REJECTED';
            return (
              <View style={styles.card}>
                <View style={styles.cardTopRow}>
                  <View>
                    <Text style={styles.poText}>#{entry.order.poNumber}</Text>
                    <Text style={styles.supplierText}>
                      {entry.order.supplier?.name || 'Verified Supplier'}
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.statusPill,
                      {
                        backgroundColor: isCompleted
                          ? '#DCFCE7'
                          : isRejected
                            ? '#FEE2E2'
                            : '#FEF3C7',
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.statusPillText,
                        {
                          color: isCompleted
                            ? '#15803D'
                            : isRejected
                              ? '#B91C1C'
                              : '#B45309',
                        },
                      ]}
                    >
                      {isCompleted
                        ? 'Refund Completed'
                        : isRejected
                          ? 'Refund Declined'
                          : entry.status === 'PROCESSING'
                            ? 'Refund Processing'
                            : 'Refund Requested'}
                    </Text>
                  </View>
                </View>

                <OrderProductPreview
                  imageUri={summary.imageUri}
                  title={summary.title}
                  qtyLabel={`Qty: ${summary.totalQty.toLocaleString('en-IN')} pcs`}
                  amountLabel={formatOrderMoney(entry.amount, entry.currency)}
                  onPress={() => router.push(`/buyer/order/${entry.order.id}` as any)}
                />

                {isCompleted ? (
                  <View style={styles.completedDateRow}>
                    <MaterialCommunityIcons name="check-circle" size={16} color={ORDERS_GREEN} />
                    <Text style={styles.completedDateText}>
                      Refunded on {formatOrderDate(entry.createdAt)}
                    </Text>
                  </View>
                ) : !isRejected ? (
                  <OrderHorizontalStepper steps={buildRefundSteps(entry.status)} />
                ) : null}

                <Pressable
                  onPress={() => router.push(`/buyer/order/${entry.order.id}` as any)}
                  style={isCompleted ? styles.outlineFullBtn : styles.solidFullBtn}
                >
                  <Text style={isCompleted ? styles.outlineFullText : styles.solidFullText}>
                    {isCompleted ? 'View Details' : 'View Refund Details'}
                  </Text>
                </Pressable>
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
  completedDateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 2,
  },
  completedDateText: { fontSize: 12, fontWeight: '600', color: '#374151' },
  solidFullBtn: {
    height: 40,
    borderRadius: 10,
    backgroundColor: ORDERS_PURPLE,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  solidFullText: { fontSize: 13, fontWeight: '700', color: '#FFFFFF' },
  outlineFullBtn: {
    height: 40,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: ORDERS_PURPLE,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  outlineFullText: { fontSize: 13, fontWeight: '700', color: ORDERS_PURPLE },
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
