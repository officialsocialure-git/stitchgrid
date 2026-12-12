import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { ListSkeleton } from '@/components/Skeleton';
import { useRealtimeRefresh } from '@/hooks/useRealtimeRefresh';
import {
  fetchSupplierOrdersDataset,
  formatSupplierDate,
  formatSupplierMoney,
  getOrderPrimarySummary,
  SUPPLIER_NEW_STATUSES,
  updateSupplierOrderStatus,
  type SupplierOrderRecord,
} from '@/features/supplier/orders/supplierOrderService';
import {
  SUPPLIER_LIGHT_PURPLE,
  SUPPLIER_PURPLE,
  SupplierOrderSearchBar,
  SupplierOrdersBottomNav,
  SupplierOrdersHeader,
} from '@/features/supplier/orders/components/SupplierOrderChrome';

type SortOption = 'NEWEST' | 'DELIVERY_ASC' | 'AMOUNT_DESC';

export default function SupplierNewOrdersScreen() {
  const router = useRouter();
  const [orders, setOrders] = useState<SupplierOrderRecord[]>([]);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<SortOption>('NEWEST');
  const [filterOpen, setFilterOpen] = useState(false);
  const [acceptingId, setAcceptingId] = useState<string | null>(null);
  const hasLoadedRef = useRef(false);

  const load = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    setError('');
    try {
      const data = await fetchSupplierOrdersDataset();
      setOrders(data.orders.filter(o => SUPPLIER_NEW_STATUSES.has(o.status)));
      setUnreadNotifications(data.unreadNotifications);
      hasLoadedRef.current = true;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load new orders.');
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
    const list = orders.filter(order => {
      if (!q) return true;
      const summary = getOrderPrimarySummary(order);
      return [
        order.poNumber,
        order.buyer?.name || '',
        summary.title,
        ...(order.items || []).map(i => i.name),
      ].some(v => v.toLowerCase().includes(q));
    });

    if (sortBy === 'DELIVERY_ASC') {
      return [...list].sort(
        (a, b) =>
          new Date(a.expectedDate || a.createdAt).getTime() -
          new Date(b.expectedDate || b.createdAt).getTime(),
      );
    }
    if (sortBy === 'AMOUNT_DESC') {
      return [...list].sort((a, b) => Number(b.totalAmount || 0) - Number(a.totalAmount || 0));
    }
    return [...list].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
  }, [orders, search, sortBy]);

  const performAccept = async (order: SupplierOrderRecord) => {
    try {
      setAcceptingId(order.id);
      await updateSupplierOrderStatus(order.id, {
        status: 'ACCEPTED',
        note: `Supplier accepted purchase order #${order.poNumber}.`,
      });
      await load(true);
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        window.alert(`Order #${order.poNumber} accepted and moved to In Production.`);
      } else {
        Alert.alert(
          'Order accepted',
          `PO #${order.poNumber} has been accepted and moved to In Production.`,
        );
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Unable to accept order.';
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        window.alert(msg);
      } else {
        Alert.alert('Accept order failed', msg);
      }
    } finally {
      setAcceptingId(null);
    }
  };

  const handleAcceptOrder = (order: SupplierOrderRecord) => {
    const promptMsg = `Accept PO #${order.poNumber} from ${order.buyer?.name || 'buyer'} and begin fulfillment?`;
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      if (window.confirm(promptMsg)) {
        void performAccept(order);
      }
      return;
    }
    Alert.alert('Accept Purchase Order', promptMsg, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Accept Order', onPress: () => void performAccept(order) },
    ]);
  };

  return (
    <View style={s.screen}>
      <SupplierOrdersHeader
        title="New Orders"
        subtitle="Purchase orders from buyers awaiting your acceptance."
        unreadNotifications={unreadNotifications}
      />

      {loading && !orders.length ? (
        <ScrollView contentContainerStyle={s.content}>
          <ListSkeleton count={3} variant="stacked" />
        </ScrollView>
      ) : error && !orders.length ? (
        <View style={s.state}>
          <MaterialCommunityIcons name="cloud-alert-outline" size={38} color="#9CA3AF" />
          <Text style={s.stateTitle}>Unable to load New Orders</Text>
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
                placeholder="Search PO, buyer or product"
                onPressFilter={() => setFilterOpen(true)}
                filterActive={sortBy !== 'NEWEST'}
              />

              {error ? (
                <View style={s.inlineError}>
                  <Text style={s.inlineErrorText} numberOfLines={1}>
                    {error}
                  </Text>
                  <Pressable onPress={() => void load(true)}>
                    <Text style={s.inlineRetry}>Retry</Text>
                  </Pressable>
                </View>
              ) : null}
            </>
          }
          ListEmptyComponent={
            <View style={s.emptyCard}>
              <MaterialCommunityIcons name="tray-arrow-down" size={38} color="#9CA3AF" />
              <Text style={s.emptyTitle}>
                {orders.length ? 'No matching new orders' : 'No new purchase orders'}
              </Text>
              <Text style={s.emptySub}>
                {orders.length
                  ? 'Try adjusting your search query or sort filter.'
                  : 'New purchase orders issued when a buyer accepts your quotation will appear here.'}
              </Text>
              {search || sortBy !== 'NEWEST' ? (
                <Pressable
                  style={s.retryBtn}
                  onPress={() => {
                    setSearch('');
                    setSortBy('NEWEST');
                  }}
                >
                  <Text style={s.retryBtnText}>Reset Search</Text>
                </Pressable>
              ) : null}
            </View>
          }
          renderItem={({ item: order }) => {
              const summary = getOrderPrimarySummary(order);
              const busy = acceptingId === order.id;
              return (
                <View style={s.card}>
                  <View style={s.cardTopRow}>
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
                          size={32}
                          color="#9E82D9"
                        />
                      )}
                    </View>

                    <View style={s.cardInfoCol}>
                      <View style={s.poHeaderRow}>
                        <Text style={s.poText} numberOfLines={1}>
                          PO #{order.poNumber}
                        </Text>
                        <View style={s.newBadge}>
                          <Text style={s.newBadgeText}>New</Text>
                        </View>
                      </View>

                      <View style={s.buyerRow}>
                        <MaterialCommunityIcons name="domain" size={14} color="#6B7280" />
                        <Text style={s.buyerText} numberOfLines={1}>
                          {order.buyer?.name || 'Enterprise Buyer'}
                        </Text>
                      </View>

                      <Text style={s.productName} numberOfLines={1}>
                        {summary.title}
                      </Text>

                      <View style={s.qtyAmountRow}>
                        <View style={s.qtyRow}>
                          <MaterialCommunityIcons name="cube-outline" size={14} color="#6B7280" />
                          <Text style={s.qtyText}>
                            Qty: {summary.totalQty.toLocaleString('en-IN')} Pcs
                          </Text>
                        </View>
                        <Text style={s.amountText}>
                          {formatSupplierMoney(order.totalAmount, order.currency)}
                        </Text>
                      </View>
                    </View>
                  </View>

                  <View style={s.deliveryRow}>
                    <MaterialCommunityIcons name="calendar-outline" size={15} color="#6B7280" />
                    <Text style={s.deliveryLabel}>
                      Delivery by:{' '}
                      <Text style={s.deliveryDate}>{formatSupplierDate(order.expectedDate)}</Text>
                    </Text>
                  </View>

                  <View style={s.btnRow}>
                    <Pressable
                      onPress={() => router.push(`/supplier/order/${order.id}` as any)}
                      style={({ pressed }) => [s.outlineBtn, pressed && { opacity: 0.78 }]}
                      accessibilityRole="button"
                      accessibilityLabel={`View details for PO ${order.poNumber}`}
                    >
                      <Text style={s.outlineBtnText}>View Details</Text>
                    </Pressable>

                    <Pressable
                      disabled={busy}
                      onPress={() => handleAcceptOrder(order)}
                      style={({ pressed }) => [
                        s.primaryBtn,
                        busy && { opacity: 0.7 },
                        pressed && { opacity: 0.85 },
                      ]}
                      accessibilityRole="button"
                      accessibilityLabel={`Accept order PO ${order.poNumber}`}
                    >
                      {busy ? (
                        <ActivityIndicator size="small" color="#FFFFFF" />
                      ) : (
                        <Text style={s.primaryBtnText}>Accept Order</Text>
                      )}
                    </Pressable>
                  </View>
                </View>
              );
          }}
        />
      )}

      <SupplierOrdersBottomNav />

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
              <Text style={s.sheetTitle}>Sort New Orders</Text>
              <Pressable onPress={() => setFilterOpen(false)}>
                <MaterialCommunityIcons name="close" size={22} color="#6B7280" />
              </Pressable>
            </View>
            {(
              [
                ['NEWEST', 'Newest Received'],
                ['DELIVERY_ASC', 'Earliest Delivery Date'],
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
  cardTopRow: { flexDirection: 'row', gap: 12 },
  thumbWrap: {
    width: 78,
    height: 78,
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
  cardInfoCol: { flex: 1, minWidth: 0, gap: 4 },
  poHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  poText: { fontSize: 15.5, fontWeight: '800', color: '#111827', flex: 1 },
  newBadge: {
    backgroundColor: '#F3EEFC',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  newBadgeText: { fontSize: 11.5, fontWeight: '700', color: SUPPLIER_PURPLE },
  buyerRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  buyerText: { fontSize: 13, fontWeight: '600', color: '#1F2937', flex: 1 },
  productName: { fontSize: 12.5, color: '#6B7280' },
  qtyAmountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 2,
  },
  qtyRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  qtyText: { fontSize: 12.5, color: '#4B5563', fontWeight: '600' },
  amountText: { fontSize: 16, fontWeight: '800', color: '#111827' },

  deliveryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingTop: 2,
  },
  deliveryLabel: { fontSize: 12.5, color: '#6B7280' },
  deliveryDate: { color: '#111827', fontWeight: '700' },

  btnRow: { flexDirection: 'row', gap: 10 },
  outlineBtn: {
    flex: 1,
    minHeight: 42,
    borderRadius: 11,
    backgroundColor: SUPPLIER_LIGHT_PURPLE,
    borderWidth: 1,
    borderColor: '#DDD4F8',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  outlineBtnText: { fontSize: 13.5, fontWeight: '700', color: SUPPLIER_PURPLE },
  primaryBtn: {
    flex: 1,
    minHeight: 42,
    borderRadius: 11,
    backgroundColor: SUPPLIER_PURPLE,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  primaryBtnText: { fontSize: 13.5, fontWeight: '700', color: '#FFFFFF' },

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
    marginTop: 6,
  },
  emptyTitle: { fontSize: 15.5, fontWeight: '800', color: '#111827' },
  emptySub: { fontSize: 13, color: '#6B7280', textAlign: 'center', lineHeight: 19 },
  inlineError: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  inlineErrorText: { flex: 1, fontSize: 12, color: '#B91C1C', marginRight: 8 },
  inlineRetry: { fontSize: 12, fontWeight: '700', color: SUPPLIER_PURPLE },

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
  sheetTitle: { fontSize: 16, fontWeight: '800', color: '#111827' },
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
});
