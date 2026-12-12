import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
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
import { useFocusEffect, useRouter } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { ListSkeleton } from '@/components/Skeleton';
import { useRealtimeRefresh } from '@/hooks/useRealtimeRefresh';
import {
  fetchBuyerOrdersDataset,
  formatOrderMoney,
  getPrimaryOrderSummary,
  submitSupplierOrderReview,
  type BuyerOrderRecord,
} from '@/features/buyer/orders/orderService';
import {
  OrderFilterBar,
  OrderHeaderChrome,
  OrderProductPreview,
  OrdersBottomNavigation,
  ORDERS_GREEN,
  ORDERS_PURPLE,
} from '@/features/buyer/orders/components/OrderScreenChrome';

type ToReviewTab = 'PENDING' | 'REVIEWED';

export default function BuyerToReviewScreen() {
  const router = useRouter();
  const [orders, setOrders] = useState<BuyerOrderRecord[]>([]);
  const [activeTab, setActiveTab] = useState<ToReviewTab>('PENDING');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const [reviewOrder, setReviewOrder] = useState<BuyerOrderRecord | null>(null);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    setError('');
    try {
      const { orders: all } = await fetchBuyerOrdersDataset();
      const reviewable = all.filter(o => ['DELIVERED', 'COMPLETED'].includes(o.status));
      setOrders(reviewable);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load reviewable orders.');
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
  useRealtimeRefresh(() => load(true), ['order:created', 'order:updated', 'payment:updated', 'payment:refund_updated', 'sample:created', 'sample:updated', 'qc:submitted', 'qc:reviewed', 'milestone:updated']);

  const counts = useMemo(() => {
    let pending = 0;
    let reviewed = 0;
    for (const o of orders) {
      if (o.buyerReviewSubmitted) reviewed += 1;
      else pending += 1;
    }
    return { pending, reviewed };
  }, [orders]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter(order => {
      const isReviewed = Boolean(order.buyerReviewSubmitted);
      if (activeTab === 'PENDING' && isReviewed) return false;
      if (activeTab === 'REVIEWED' && !isReviewed) return false;
      if (!q) return true;
      const summary = getPrimaryOrderSummary(order);
      return (
        order.poNumber.toLowerCase().includes(q) ||
        (order.supplier?.name || '').toLowerCase().includes(q) ||
        summary.title.toLowerCase().includes(q)
      );
    });
  }, [activeTab, orders, search]);

  const openReviewModal = (order: BuyerOrderRecord, stars = 5) => {
    setReviewOrder(order);
    setRating(stars);
    setComment('');
  };

  const handleSubmitReview = async () => {
    if (!reviewOrder || submitting) return;
    setSubmitting(true);
    try {
      await submitSupplierOrderReview(reviewOrder.id, rating, comment);
      setOrders(old =>
        old.map(o => (o.id === reviewOrder.id ? { ...o, buyerReviewSubmitted: true } : o)),
      );
      setReviewOrder(null);
      setComment('');
      Alert.alert('Review submitted', 'Thank you for reviewing this supplier.');
    } catch (e) {
      Alert.alert(
        'Unable to submit review',
        e instanceof Error ? e.message : 'Please try again.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View style={styles.screen}>
      <OrderHeaderChrome title="To Review" />

      <OrderFilterBar<ToReviewTab>
        tabs={[
          { key: 'PENDING', label: 'Pending Review', count: counts.pending },
          { key: 'REVIEWED', label: 'Reviewed', count: counts.reviewed },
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
          <MaterialCommunityIcons name="star-check-outline" size={44} color="#C4B5FD" />
          <Text style={styles.stateTitle}>
            {activeTab === 'PENDING' ? 'No pending reviews' : 'No submitted reviews yet'}
          </Text>
          <Text style={styles.stateDesc}>
            {activeTab === 'PENDING'
              ? 'Delivered and completed purchase orders ready for your feedback appear here.'
              : 'Orders you have reviewed will appear in this list.'}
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
            const summary = getPrimaryOrderSummary(order);
            const reviewed = Boolean(order.buyerReviewSubmitted);
            return (
              <View style={styles.card}>
                <View style={styles.cardTopRow}>
                  <View>
                    <Text style={styles.poText}>#{order.poNumber}</Text>
                    <Text style={styles.supplierText}>{order.supplier?.name || 'Verified Supplier'}</Text>
                  </View>
                  <View style={styles.deliveredPill}>
                    <Text style={styles.deliveredPillText}>Delivered</Text>
                  </View>
                </View>

                <OrderProductPreview
                  imageUri={summary.imageUri}
                  title={summary.title}
                  qtyLabel={`Qty: ${summary.totalQty.toLocaleString('en-IN')} pcs`}
                  amountLabel={formatOrderMoney(order.totalAmount, order.currency)}
                  onPress={() => router.push(`/buyer/order/${order.id}` as any)}
                />

                {!reviewed ? (
                  <>
                    <Text style={styles.ratePrompt}>Rate your experience</Text>
                    <View style={styles.starsRow}>
                      {[1, 2, 3, 4, 5].map(star => (
                        <Pressable
                          key={star}
                          onPress={() => openReviewModal(order, star)}
                          hitSlop={6}
                          accessibilityRole="button"
                          accessibilityLabel={`Rate ${star} stars`}
                        >
                          <MaterialCommunityIcons
                            name="star-outline"
                            size={24}
                            color={ORDERS_PURPLE}
                          />
                        </Pressable>
                      ))}
                    </View>
                    <Pressable
                      onPress={() => openReviewModal(order, 5)}
                      style={styles.writeReviewBtn}
                    >
                      <Text style={styles.writeReviewBtnText}>Write a Review</Text>
                    </Pressable>
                  </>
                ) : (
                  <View style={styles.reviewedFooter}>
                    <View style={styles.reviewedBadge}>
                      <MaterialCommunityIcons name="check-circle" size={16} color={ORDERS_GREEN} />
                      <Text style={styles.reviewedText}>Review Submitted</Text>
                    </View>
                    <Pressable
                      onPress={() => router.push(`/buyer/order/${order.id}` as any)}
                      style={styles.outlineSmallBtn}
                    >
                      <Text style={styles.outlineSmallText}>View Details</Text>
                    </Pressable>
                  </View>
                )}
              </View>
            );
          }}
        />
      )}

      {/* Write Review Modal */}
      <Modal
        visible={Boolean(reviewOrder)}
        transparent
        animationType="fade"
        onRequestClose={() => setReviewOrder(null)}
      >
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <View>
                <Text style={styles.modalTitle}>Review Supplier</Text>
                <Text style={styles.modalSub}>#{reviewOrder?.poNumber}</Text>
              </View>
              <Pressable onPress={() => setReviewOrder(null)} hitSlop={10}>
                <MaterialCommunityIcons name="close" size={22} color="#6B7280" />
              </Pressable>
            </View>

            <Text style={styles.modalPrompt}>Tap to adjust star rating</Text>
            <View style={styles.modalStarsRow}>
              {[1, 2, 3, 4, 5].map(val => (
                <Pressable key={val} onPress={() => setRating(val)} hitSlop={6}>
                  <MaterialCommunityIcons
                    name={val <= rating ? 'star' : 'star-outline'}
                    size={32}
                    color={val <= rating ? '#F59E0B' : '#9CA3AF'}
                  />
                </Pressable>
              ))}
            </View>

            <TextInput
              value={comment}
              onChangeText={setComment}
              placeholder="Share feedback on garment quality, communication, and delivery..."
              placeholderTextColor="#9CA3AF"
              multiline
              textAlignVertical="top"
              style={styles.commentInput}
            />

            <Pressable
              onPress={() => void handleSubmitReview()}
              disabled={submitting}
              style={[styles.submitReviewBtn, submitting && { opacity: 0.65 }]}
            >
              {submitting ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.submitReviewText}>Submit Review</Text>
              )}
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </Modal>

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
  deliveredPill: {
    backgroundColor: '#DCFCE7',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  deliveredPillText: { fontSize: 11, fontWeight: '700', color: '#15803D' },
  ratePrompt: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#111827',
    textAlign: 'center',
    marginTop: 2,
  },
  starsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
    marginVertical: 2,
  },
  writeReviewBtn: {
    height: 40,
    borderRadius: 10,
    backgroundColor: ORDERS_PURPLE,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  writeReviewBtnText: { fontSize: 13.5, fontWeight: '700', color: '#FFFFFF' },
  reviewedFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  reviewedBadge: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  reviewedText: { fontSize: 12.5, fontWeight: '700', color: '#047857' },
  outlineSmallBtn: {
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  outlineSmallText: { fontSize: 12, fontWeight: '700', color: '#1F2937' },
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
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(17, 24, 39, 0.5)',
    justifyContent: 'center',
    padding: 18,
  },
  modalSheet: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 18,
    gap: 12,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  modalTitle: { fontSize: 17, fontWeight: '800', color: '#111827' },
  modalSub: { fontSize: 12, color: '#6B7280', marginTop: 1 },
  modalPrompt: { fontSize: 13, fontWeight: '600', color: '#374151', textAlign: 'center' },
  modalStarsRow: { flexDirection: 'row', justifyContent: 'center', gap: 10 },
  commentInput: {
    minHeight: 88,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    backgroundColor: '#F9FAFB',
    padding: 12,
    fontSize: 13.5,
    color: '#111827',
  },
  submitReviewBtn: {
    height: 46,
    borderRadius: 10,
    backgroundColor: ORDERS_PURPLE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitReviewText: { fontSize: 14.5, fontWeight: '700', color: '#FFFFFF' },
});
