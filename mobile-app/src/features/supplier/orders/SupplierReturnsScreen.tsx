import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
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
  type SupplierReturnEntry,
} from '@/features/supplier/orders/supplierOrderService';
import {
  SUPPLIER_PURPLE,
  SupplierFilterPills,
  SupplierOrderSearchBar,
  SupplierOrdersBottomNav,
  SupplierOrdersHeader,
} from '@/features/supplier/orders/components/SupplierOrderChrome';

type ReturnsTab = 'ALL' | 'RETURN_REQUESTED' | 'REFUNDED' | 'CANCELLED';

function badgeForCategory(cat: SupplierReturnEntry['category']) {
  if (cat === 'RETURN_REQUESTED') {
    return { label: 'Return Requested', bg: '#FEE2E2', fg: '#B91C1C' };
  }
  if (cat === 'REFUNDED') {
    return { label: 'Refunded', bg: '#DCFCE7', fg: '#15803D' };
  }
  return { label: 'Cancelled', bg: '#F3F4F6', fg: '#374151' };
}

export default function SupplierReturnsScreen() {
  const router = useRouter();
  const [entries, setEntries] = useState<SupplierReturnEntry[]>([]);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState<ReturnsTab>('ALL');
  const [filterOpen, setFilterOpen] = useState(false);
  const [activeEntry, setActiveEntry] = useState<SupplierReturnEntry | null>(null);
  const hasLoadedRef = useRef(false);

  const load = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    setError('');
    try {
      const data = await fetchSupplierOrdersDataset();
      setEntries(data.returnEntries);
      setUnreadNotifications(data.unreadNotifications);
      hasLoadedRef.current = true;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load returns and cancellations.');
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
      ALL: entries.length,
      RETURN_REQUESTED: entries.filter(e => e.category === 'RETURN_REQUESTED').length,
      REFUNDED: entries.filter(e => e.category === 'REFUNDED').length,
      CANCELLED: entries.filter(e => e.category === 'CANCELLED').length,
    }),
    [entries],
  );

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return entries.filter(entry => {
      if (tab !== 'ALL' && entry.category !== tab) return false;
      if (!q) return true;
      const summary = getOrderPrimarySummary(entry.order);
      return [
        entry.order.poNumber,
        entry.order.buyer?.name || '',
        entry.reason,
        summary.title,
      ].some(v => v.toLowerCase().includes(q));
    });
  }, [entries, search, tab]);

  return (
    <View style={s.screen}>
      <SupplierOrdersHeader
        title="Returns"
        subtitle="Manage return, refund and cancellation requests"
        unreadNotifications={unreadNotifications}
        pillBack
      />

      {loading && !entries.length ? (
        <ScrollView contentContainerStyle={s.content}>
          <ListSkeleton count={3} variant="stacked" />
        </ScrollView>
      ) : error && !entries.length ? (
        <View style={s.state}>
          <MaterialCommunityIcons name="cloud-alert-outline" size={38} color="#9CA3AF" />
          <Text style={s.stateTitle}>Unable to load Returns</Text>
          <Text style={s.stateSub}>{error}</Text>
          <Pressable style={s.retryBtn} onPress={() => void load(false)}>
            <Text style={s.retryBtnText}>Try Again</Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          style={s.scroll}
          contentContainerStyle={s.content}
          data={filteredEntries}
          keyExtractor={(entry, idx) => `${entry.order.id}-${entry.refund?.id || entry.category}-${idx}`}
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
                tintFilterButton
                filterIconName="tune-variant"
                filterActive={tab !== 'ALL'}
              />

              <SupplierFilterPills
                activeTab={tab}
                onSelect={setTab}
                tabs={[
                  { key: 'ALL', label: 'All', count: counts.ALL },
                  { key: 'RETURN_REQUESTED', label: 'Return Requests', count: counts.RETURN_REQUESTED },
                  { key: 'REFUNDED', label: 'Refunded', count: counts.REFUNDED },
                  { key: 'CANCELLED', label: 'Cancelled', count: counts.CANCELLED },
                ]}
              />
            </>
          }
          ListEmptyComponent={
            <View style={s.emptyCard}>
              <MaterialCommunityIcons name="cached" size={38} color="#9CA3AF" />
              <Text style={s.emptyTitle}>No returns or cancellations</Text>
              <Text style={s.emptySub}>
                Any buyer refund requests, processed refunds, or cancelled purchase orders will appear here.
              </Text>
            </View>
          }
          renderItem={({ item: entry }) => {
              const summary = getOrderPrimarySummary(entry.order);
              const badge = badgeForCategory(entry.category);
              const datePrefix =
                entry.category === 'REFUNDED'
                  ? 'Refunded on:'
                  : entry.category === 'CANCELLED'
                    ? 'Cancelled on:'
                    : 'Requested on:';

              return (
                <View style={s.card}>
                  <View style={s.topRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={s.poText} numberOfLines={1}>
                        PO #{entry.order.poNumber}
                      </Text>
                      <View style={s.buyerRow}>
                        <MaterialCommunityIcons name="domain" size={14} color="#6B7280" />
                        <Text style={s.buyerText} numberOfLines={1}>
                          Buyer: {entry.order.buyer?.name || 'Enterprise Buyer'}
                        </Text>
                      </View>
                    </View>
                    <View style={[s.statusPill, { backgroundColor: badge.bg }]}>
                      <Text style={[s.statusPillText, { color: badge.fg }]}>{badge.label}</Text>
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
                    <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                      <Text style={s.productName} numberOfLines={1}>
                        {summary.title}
                      </Text>
                      <Text style={s.metaLine}>
                        Quantity: <Text style={s.metaBold}>{summary.totalQty.toLocaleString('en-IN')} pcs</Text>
                      </Text>
                      <Text style={s.metaLine}>
                        Amount:{' '}
                        <Text style={s.metaBold}>
                          {formatSupplierMoney(entry.amount, entry.currency)}
                        </Text>
                      </Text>
                    </View>
                  </View>

                  <View style={s.divider} />

                  <View style={s.reasonSection}>
                    {entry.category !== 'REFUNDED' ? (
                      <View style={s.reasonRow}>
                        <MaterialCommunityIcons
                          name="tag-outline"
                          size={15}
                          color={SUPPLIER_PURPLE}
                        />
                        <Text style={s.reasonText} numberOfLines={2}>
                          Reason: <Text style={s.reasonBold}>{entry.reason}</Text>
                        </Text>
                      </View>
                    ) : null}
                    <View style={s.reasonRow}>
                      <MaterialCommunityIcons
                        name="calendar-outline"
                        size={15}
                        color={SUPPLIER_PURPLE}
                      />
                      <Text style={s.reasonText}>
                        {datePrefix}{' '}
                        <Text style={s.reasonBold}>
                          {formatSupplierDate(entry.eventDate)}
                        </Text>
                      </Text>
                    </View>
                  </View>

                  <View style={s.btnRow}>
                    <Pressable
                      onPress={() => router.push(`/supplier/order/${entry.order.id}` as any)}
                      style={({ pressed }) => [s.outlineBtn, pressed && { opacity: 0.78 }]}
                    >
                      <Text style={s.outlineBtnText}>View Details</Text>
                    </Pressable>

                    {entry.category !== 'CANCELLED' ? (
                      <Pressable
                        onPress={() => setActiveEntry(entry)}
                        style={({ pressed }) => [s.primaryBtn, pressed && { opacity: 0.85 }]}
                      >
                        <Text style={s.primaryBtnText}>
                          {entry.category === 'RETURN_REQUESTED' ? 'Respond' : 'View Refund'}
                        </Text>
                      </Pressable>
                    ) : null}
                  </View>
                </View>
              );
          }}
        />
      )}

      <SupplierOrdersBottomNav />

      {/* Filter Modal */}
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
              <Text style={s.sheetTitle}>Filter Returns</Text>
              <Pressable onPress={() => setFilterOpen(false)}>
                <MaterialCommunityIcons name="close" size={22} color="#6B7280" />
              </Pressable>
            </View>
            {(
              [
                ['ALL', `All (${counts.ALL})`],
                ['RETURN_REQUESTED', `Return Requests (${counts.RETURN_REQUESTED})`],
                ['REFUNDED', `Refunded (${counts.REFUNDED})`],
                ['CANCELLED', `Cancelled (${counts.CANCELLED})`],
              ] as const
            ).map(([key, label]) => {
              const selected = tab === key;
              return (
                <Pressable
                  key={key}
                  onPress={() => {
                    setTab(key);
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

      {/* Respond / View Refund Details Modal */}
      <Modal
        visible={!!activeEntry}
        transparent
        animationType="slide"
        onRequestClose={() => setActiveEntry(null)}
      >
        <Pressable style={s.modalBackdrop} onPress={() => setActiveEntry(null)}>
          <Pressable style={s.sheet} onPress={() => undefined}>
            <View style={s.sheetHandle} />
            <View style={s.sheetHeader}>
              <Text style={s.sheetTitle}>
                {activeEntry?.category === 'RETURN_REQUESTED'
                  ? `Respond to Request · PO #${activeEntry?.order.poNumber}`
                  : `Refund Details · PO #${activeEntry?.order.poNumber}`}
              </Text>
              <Pressable onPress={() => setActiveEntry(null)}>
                <MaterialCommunityIcons name="close" size={22} color="#6B7280" />
              </Pressable>
            </View>
            {activeEntry ? (
              <View style={{ gap: 12, paddingTop: 12 }}>
                <View style={s.detailCard}>
                  <Text style={s.detailLine}>
                    Buyer: <Text style={s.detailStrong}>{activeEntry.order.buyer?.name || 'Buyer'}</Text>
                  </Text>
                  <Text style={s.detailLine}>
                    Amount:{' '}
                    <Text style={s.detailStrong}>
                      {formatSupplierMoney(activeEntry.amount, activeEntry.currency)}
                    </Text>
                  </Text>
                  <Text style={s.detailLine}>
                    Status:{' '}
                    <Text style={s.detailStrong}>
                      {(activeEntry.refund?.status || activeEntry.category).replaceAll('_', ' ')}
                    </Text>
                  </Text>
                  <Text style={s.detailLine}>
                    Reason: <Text style={s.detailStrong}>{activeEntry.reason}</Text>
                  </Text>
                  <Text style={s.detailLine}>
                    Date:{' '}
                    <Text style={s.detailStrong}>
                      {formatSupplierDate(activeEntry.eventDate, true)}
                    </Text>
                  </Text>
                </View>

                <View style={s.btnRow}>
                  <Pressable
                    onPress={() => {
                      const orderId = activeEntry.order.id;
                      setActiveEntry(null);
                      router.push({
                        pathname: '/supplier/[section]',
                        params: { section: 'payments', orderId },
                      } as any);
                    }}
                    style={s.outlineBtn}
                  >
                    <Text style={s.outlineBtnText}>Payment Status</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => {
                      setActiveEntry(null);
                      router.push({
                        pathname: '/supplier/[section]',
                        params: { section: 'chat' },
                      } as any);
                    }}
                    style={s.primaryBtn}
                  >
                    <Text style={s.primaryBtnText}>Message Buyer</Text>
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
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#ECE9F5',
    padding: 14,
    gap: 10,
    shadowColor: '#1E1B4B',
    shadowOpacity: 0.03,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  topRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  poText: { fontSize: 16, fontWeight: '800', color: '#111827' },
  buyerRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 2 },
  buyerText: { fontSize: 12.5, color: '#4B5563' },
  statusPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20 },
  statusPillText: { fontSize: 11.5, fontWeight: '700' },

  productRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  thumbWrap: {
    width: 72,
    height: 72,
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
  productName: { fontSize: 15, fontWeight: '700', color: '#111827' },
  metaLine: { fontSize: 12.5, color: '#6B7280' },
  metaBold: { color: '#111827', fontWeight: '700' },

  divider: { height: 1, backgroundColor: '#F3F4F6' },
  reasonSection: { gap: 5 },
  reasonRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  reasonText: { fontSize: 12.5, color: '#6B7280', flex: 1 },
  reasonBold: { color: '#111827', fontWeight: '600' },

  btnRow: { flexDirection: 'row', gap: 10, marginTop: 2 },
  outlineBtn: {
    flex: 1,
    minHeight: 42,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#C4B5FD',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  outlineBtnText: { fontSize: 13, fontWeight: '700', color: '#111827' },
  primaryBtn: {
    flex: 1,
    minHeight: 42,
    borderRadius: 10,
    backgroundColor: SUPPLIER_PURPLE,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  primaryBtnText: { fontSize: 13, fontWeight: '700', color: '#FFFFFF' },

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
  detailCard: {
    backgroundColor: '#F8F7FC',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#ECE9F5',
    padding: 13,
    gap: 6,
  },
  detailLine: { fontSize: 13, color: '#4B5563' },
  detailStrong: { fontWeight: '700', color: '#111827' },
});
