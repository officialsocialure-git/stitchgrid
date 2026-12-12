import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { ListSkeleton } from '@/components/Skeleton';
import { useRealtimeRefresh } from '@/hooks/useRealtimeRefresh';
import SupplierQcSubmitModal from '@/features/supplier/orders/SupplierQcSubmitModal';
import {
  fetchSupplierOrdersDataset,
  formatSupplierDate,
  getOrderPrimarySummary,
  getProductionProgress,
  parseSampleMeta,
  SUPPLIER_ACTIVE_PROD_STATUSES,
  SUPPLIER_IN_PRODUCTION_STATUSES,
  SUPPLIER_QC_STATUSES,
  SUPPLIER_SAMPLING_STATUSES,
  updateSupplierOrderStatus,
  type SupplierOrderRecord,
} from '@/features/supplier/orders/supplierOrderService';
import {
  SUPPLIER_GREEN,
  SUPPLIER_PURPLE,
  SupplierFilterPills,
  SupplierOrdersBottomNav,
  SupplierOrdersHeader,
} from '@/features/supplier/orders/components/SupplierOrderChrome';

type InProdTab = 'ALL' | 'SAMPLING' | 'PRODUCTION' | 'QC';

function stagePillMeta(status: string) {
  if (SUPPLIER_QC_STATUSES.has(status)) {
    return { label: 'QC Review', bg: '#FEF3C7', fg: '#92400E' };
  }
  if (SUPPLIER_SAMPLING_STATUSES.has(status)) {
    return { label: 'Sampling', bg: '#EDE9FE', fg: SUPPLIER_PURPLE };
  }
  return { label: 'In Production', bg: '#F3EEFC', fg: SUPPLIER_PURPLE };
}

export default function SupplierInProductionScreen() {
  const router = useRouter();
  const { qcPoNumber } = useLocalSearchParams<{ qcPoNumber?: string }>();
  const autoOpenedQcPoRef = useRef<string | null>(null);
  const [orders, setOrders] = useState<SupplierOrderRecord[]>([]);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<InProdTab>('ALL');
  const [qcOrder, setQcOrder] = useState<SupplierOrderRecord | null>(null);
  const [firstPaymentOrder, setFirstPaymentOrder] = useState<SupplierOrderRecord | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const hasLoadedRef = useRef(false);

  const load = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    setError('');
    try {
      const data = await fetchSupplierOrdersDataset();
      setOrders(data.orders.filter(o => SUPPLIER_IN_PRODUCTION_STATUSES.has(o.status)));
      setUnreadNotifications(data.unreadNotifications);
      hasLoadedRef.current = true;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load production orders.');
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

  useEffect(() => {
    if (!qcPoNumber || autoOpenedQcPoRef.current === qcPoNumber) return;
    const target = orders.find(order => order.poNumber === qcPoNumber);
    if (!target) return;
    autoOpenedQcPoRef.current = qcPoNumber;
    setQcOrder(target);
  }, [orders, qcPoNumber]);

  const counts = useMemo(
    () => ({
      ALL: orders.length,
      SAMPLING: orders.filter(o => SUPPLIER_SAMPLING_STATUSES.has(o.status)).length,
      PRODUCTION: orders.filter(o => SUPPLIER_ACTIVE_PROD_STATUSES.has(o.status)).length,
      QC: orders.filter(o => SUPPLIER_QC_STATUSES.has(o.status)).length,
    }),
    [orders],
  );

  const visibleOrders = useMemo(() => {
    if (tab === 'SAMPLING') return orders.filter(o => SUPPLIER_SAMPLING_STATUSES.has(o.status));
    if (tab === 'PRODUCTION') {
      return orders.filter(o => SUPPLIER_ACTIVE_PROD_STATUSES.has(o.status));
    }
    if (tab === 'QC') return orders.filter(o => SUPPLIER_QC_STATUSES.has(o.status));
    return orders;
  }, [orders, tab]);

  const startBulkProduction = async (order: SupplierOrderRecord) => {
    try {
      setUpdatingId(order.id);
      await updateSupplierOrderStatus(order.id, {
        status: 'PRODUCTION_STARTED',
        note: `Supplier started bulk production for PO #${order.poNumber}.`,
      });
      await load(true);
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Unable to start bulk production.';
      if (Platform.OS === 'web' && typeof window !== 'undefined') window.alert(msg);
      else Alert.alert('Production update failed', msg);
    } finally {
      setUpdatingId(null);
    }
  };

  const renderPrimaryBottomLeftAction = (order: SupplierOrderRecord) => {
    if (SUPPLIER_ACTIVE_PROD_STATUSES.has(order.status)) {
      return (
        <Pressable
          onPress={() => setQcOrder(order)}
          style={({ pressed }) => [s.solidBtn, pressed && { opacity: 0.85 }]}
          accessibilityRole="button"
          accessibilityLabel={`Submit quality inspection for PO ${order.poNumber}`}
        >
          <MaterialCommunityIcons name="shield-check-outline" size={16} color="#FFFFFF" />
          <Text style={s.solidBtnText} numberOfLines={1}>
            Submit for Quality Inspection
          </Text>
        </Pressable>
      );
    }
    if (order.status === 'SAMPLE_APPROVED') {
      const prodMilestone = (order.paymentPlan?.milestones || []).find(
        m => /production|advance/i.test(m.title),
      );
      const needsProdPayment =
        Number(prodMilestone?.amount || 0) > 0 &&
        !['PAID', 'RELEASED'].includes(String(prodMilestone?.status || '').toUpperCase());
      if (needsProdPayment) {
        return (
          <Pressable
            onPress={() =>
              router.push({
                pathname: '/supplier/[section]',
                params: { section: 'payments', orderId: order.id },
              } as any)
            }
            style={({ pressed }) => [s.solidBtn, pressed && { opacity: 0.85 }]}
          >
            <MaterialCommunityIcons name="wallet-outline" size={16} color="#FFFFFF" />
            <Text style={s.solidBtnText} numberOfLines={1}>
              View Payment Request
            </Text>
          </Pressable>
        );
      }

      const hasProductionAmount = Number(prodMilestone?.amount || 0) > 0;
      const productionPaid =
        hasProductionAmount &&
        ['PAID', 'RELEASED'].includes(String(prodMilestone?.status || '').toUpperCase());
      const busy = updatingId === order.id;

      return (
        <Pressable
          disabled={busy}
          onPress={() => {
            if (!hasProductionAmount) setFirstPaymentOrder(order);
            else if (productionPaid) void startBulkProduction(order);
          }}
          style={({ pressed }) => [s.solidBtn, busy && { opacity: 0.7 }, pressed && { opacity: 0.85 }]}
        >
          {busy ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <>
              <MaterialCommunityIcons name="factory" size={16} color="#FFFFFF" />
              <Text style={s.solidBtnText} numberOfLines={1}>
                Start Bulk Production
              </Text>
            </>
          )}
        </Pressable>
      );
    }
    if (SUPPLIER_QC_STATUSES.has(order.status)) {
      return (
        <Pressable
          onPress={() => router.push(`/supplier/order/${order.id}` as any)}
          style={({ pressed }) => [s.amberBtn, pressed && { opacity: 0.82 }]}
        >
          <MaterialCommunityIcons name="clock-check-outline" size={16} color="#92400E" />
          <Text style={s.amberBtnText} numberOfLines={1}>
            Awaiting Buyer QC Review
          </Text>
        </Pressable>
      );
    }
    return (
      <Pressable
        onPress={() =>
          router.push({
            pathname: '/supplier/[section]',
            params: { section: 'samples', orderId: order.id },
          } as any)
        }
        style={({ pressed }) => [s.solidBtn, pressed && { opacity: 0.85 }]}
      >
        <MaterialCommunityIcons name="hanger" size={16} color="#FFFFFF" />
        <Text style={s.solidBtnText} numberOfLines={1}>
          Update PP Sample
        </Text>
      </Pressable>
    );
  };

  return (
    <View style={s.screen}>
      <SupplierOrdersHeader
        title="In Production"
        subtitle="Orders that are in sampling, production or QC stage."
        unreadNotifications={unreadNotifications}
      />

      {loading && !orders.length ? (
        <ScrollView contentContainerStyle={s.content}>
          <ListSkeleton count={3} variant="stacked" />
        </ScrollView>
      ) : error && !orders.length ? (
        <View style={s.state}>
          <MaterialCommunityIcons name="cloud-alert-outline" size={38} color="#9CA3AF" />
          <Text style={s.stateTitle}>Unable to load In Production orders</Text>
          <Text style={s.stateSub}>{error}</Text>
          <Pressable style={s.retryBtn} onPress={() => void load(false)}>
            <Text style={s.retryBtnText}>Try Again</Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          style={s.scroll}
          contentContainerStyle={s.content}
          data={visibleOrders}
          keyExtractor={order => order.id}
          showsVerticalScrollIndicator={false}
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
            <SupplierFilterPills
              activeTab={tab}
              onSelect={setTab}
              tabs={[
                { key: 'ALL', label: 'All', count: counts.ALL },
                { key: 'SAMPLING', label: 'Sampling', count: counts.SAMPLING },
                { key: 'PRODUCTION', label: 'Production', count: counts.PRODUCTION },
                { key: 'QC', label: 'QC', count: counts.QC },
              ]}
            />
          }
          ListEmptyComponent={
            <View style={s.emptyCard}>
              <MaterialCommunityIcons name="factory" size={38} color="#9CA3AF" />
              <Text style={s.emptyTitle}>No orders in this stage</Text>
              <Text style={s.emptySub}>
                Orders in sampling, active production, or quality inspection will appear here.
              </Text>
            </View>
          }
          renderItem={({ item: order }) => {
              const summary = getOrderPrimarySummary(order);
              const progress = getProductionProgress(order.status);
              const pill = stagePillMeta(order.status);

              const sampleDone = !['ACCEPTED', 'SAMPLE_PENDING'].includes(order.status);
              const prodActive = SUPPLIER_ACTIVE_PROD_STATUSES.has(order.status);
              const prodDone = SUPPLIER_QC_STATUSES.has(order.status);
              const qcActive = SUPPLIER_QC_STATUSES.has(order.status);

              // Payment milestones summary (Sample + Production + Final)
              const samplePaid = (order.samples || []).some(sm => {
                const m = parseSampleMeta(sm);
                return m.samplePrice === 0 || ['PAID', 'COMPLETED'].includes(m.samplePaymentStatus);
              });
              const planMilestones = [...(order.paymentPlan?.milestones || [])].sort(
                (a, b) => a.sequence - b.sequence,
              );
              const prodPlan = planMilestones.find(m => /production|advance/i.test(m.title));
              const finalPlan = planMilestones.find(m => /final/i.test(m.title)) || planMilestones[1];
              const prodPaid =
                !!prodPlan && ['PAID', 'RELEASED'].includes(String(prodPlan.status).toUpperCase());
              const finalPaid =
                !!finalPlan && ['PAID', 'RELEASED'].includes(String(finalPlan.status).toUpperCase());

              const paymentItems = [
                { label: 'Sample Payment', paid: samplePaid },
                { label: 'Production Payment', paid: prodPaid },
                { label: 'Final Payment', paid: finalPaid },
              ];
              const paidCount = paymentItems.filter(p => p.paid).length;

              return (
                <View style={s.card}>
                  <Pressable
                    onPress={() => router.push(`/supplier/order/${order.id}` as any)}
                    style={s.cardTopRow}
                  >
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

                    <View style={s.infoCol}>
                      <View style={s.poRow}>
                        <Text style={s.poText} numberOfLines={1}>
                          {order.poNumber}
                        </Text>
                        <View style={[s.stagePill, { backgroundColor: pill.bg }]}>
                          <Text style={[s.stagePillText, { color: pill.fg }]}>{pill.label}</Text>
                        </View>
                      </View>
                      <Text style={s.metaLine} numberOfLines={1}>
                        Buyer: {order.buyer?.name || 'Enterprise Buyer'}
                      </Text>
                      <Text style={s.metaLine} numberOfLines={1}>
                        Product: {summary.title} | Qty: {summary.totalQty.toLocaleString('en-IN')} pcs
                      </Text>
                      <View style={s.targetRow}>
                        <MaterialCommunityIcons name="calendar-outline" size={14} color="#6B7280" />
                        <Text style={s.metaLine}>
                          Target Delivery: {formatSupplierDate(order.expectedDate)}
                        </Text>
                      </View>
                    </View>
                  </Pressable>

                  {/* 3-Step Stage Pills: Sample -> Production -> QC */}
                  <View style={s.stageRow}>
                    <View style={[s.stageBox, sampleDone ? s.stageBoxGreen : s.stageBoxPurple]}>
                      <View
                        style={[
                          s.stageIconDot,
                          sampleDone ? { backgroundColor: SUPPLIER_GREEN } : { backgroundColor: SUPPLIER_PURPLE },
                        ]}
                      >
                        <MaterialCommunityIcons
                          name={sampleDone ? 'check' : 'hanger'}
                          size={12}
                          color="#FFFFFF"
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={s.stageBoxTitle}>Sample</Text>
                        <Text style={[s.stageBoxState, sampleDone ? { color: '#059669' } : { color: SUPPLIER_PURPLE }]}>
                          {sampleDone ? 'Approved' : 'In Progress'}
                        </Text>
                      </View>
                    </View>

                    <View style={[s.stageLine, sampleDone && { backgroundColor: SUPPLIER_PURPLE }]} />

                    <View
                      style={[
                        s.stageBox,
                        prodDone ? s.stageBoxGreen : prodActive ? s.stageBoxPurple : s.stageBoxMuted,
                      ]}
                    >
                      <View
                        style={[
                          s.stageIconDot,
                          prodDone
                            ? { backgroundColor: SUPPLIER_GREEN }
                            : prodActive
                              ? { backgroundColor: SUPPLIER_PURPLE }
                              : { backgroundColor: '#9CA3AF' },
                        ]}
                      >
                        <MaterialCommunityIcons
                          name={prodDone ? 'check' : 'cog'}
                          size={12}
                          color="#FFFFFF"
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={s.stageBoxTitle}>Production</Text>
                        <Text
                          style={[
                            s.stageBoxState,
                            prodDone
                              ? { color: '#059669' }
                              : prodActive
                                ? { color: SUPPLIER_PURPLE }
                                : { color: '#6B7280' },
                          ]}
                        >
                          {prodDone ? 'Completed' : prodActive ? 'In Progress' : 'Pending'}
                        </Text>
                      </View>
                    </View>

                    <View style={[s.stageLine, prodDone && { backgroundColor: SUPPLIER_PURPLE }]} />

                    <View style={[s.stageBox, qcActive ? s.stageBoxPurple : s.stageBoxMuted]}>
                      <View
                        style={[
                          s.stageIconDot,
                          qcActive ? { backgroundColor: SUPPLIER_PURPLE } : { backgroundColor: '#9CA3AF' },
                        ]}
                      >
                        <MaterialCommunityIcons name="shield-check-outline" size={12} color="#FFFFFF" />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={s.stageBoxTitle}>QC</Text>
                        <Text
                          style={[
                            s.stageBoxState,
                            qcActive ? { color: SUPPLIER_PURPLE } : { color: '#6B7280' },
                          ]}
                        >
                          {qcActive ? 'In Review' : 'Pending'}
                        </Text>
                      </View>
                    </View>
                  </View>

                  {/* Production Progress Bar */}
                  <View style={s.progressSection}>
                    <View style={s.progressHeader}>
                      <Text style={s.sectionLabel}>Production Progress</Text>
                      <Text style={s.progressPct}>{progress}%</Text>
                    </View>
                    <View style={s.progressTrack}>
                      <View style={[s.progressFill, { width: `${progress}%` }]} />
                    </View>
                  </View>

                  {/* Payment Milestones Row */}
                  <View style={s.milestonesSection}>
                    <View style={s.progressHeader}>
                      <Text style={s.sectionLabel}>Payment Milestones</Text>
                      <Text style={s.milestoneCount}>{paidCount} of 3 Paid</Text>
                    </View>
                    <View style={s.milestoneItemsRow}>
                      {paymentItems.map(item => (
                        <View key={item.label} style={s.milestoneItem}>
                          {item.paid ? (
                            <MaterialCommunityIcons
                              name="check-circle"
                              size={17}
                              color={SUPPLIER_GREEN}
                            />
                          ) : (
                            <View style={s.milestonePendingCircle} />
                          )}
                          <View style={{ flex: 1 }}>
                            <Text style={s.milestoneName} numberOfLines={2}>
                              {item.label}
                            </Text>
                            <Text
                              style={[
                                s.milestoneState,
                                item.paid ? { color: '#059669' } : { color: '#6B7280' },
                              ]}
                            >
                              {item.paid ? 'Paid' : 'Pending'}
                            </Text>
                          </View>
                        </View>
                      ))}
                    </View>
                  </View>

                  {/* 2x2 Action Button Grid */}
                  <View style={s.actionsGrid}>
                    <View style={s.actionsRow}>
                      <Pressable
                        onPress={() =>
                          router.push({
                            pathname: '/supplier/[section]',
                            params: { section: 'samples', orderId: order.id },
                          } as any)
                        }
                        style={({ pressed }) => [s.outlineBtn, pressed && { opacity: 0.78 }]}
                      >
                        <MaterialCommunityIcons name="layers-outline" size={16} color={SUPPLIER_PURPLE} />
                        <Text style={s.outlineBtnText}>View Samples</Text>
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
                        <MaterialCommunityIcons name="wallet-outline" size={16} color={SUPPLIER_PURPLE} />
                        <Text style={s.outlineBtnText}>View Payment Status</Text>
                      </Pressable>
                    </View>

                    <View style={s.actionsRow}>
                      {renderPrimaryBottomLeftAction(order)}

                      {!Number(
                        (order.paymentPlan?.milestones || []).find(m => /production|advance/i.test(m.title))?.amount || 0,
                      ) && (
                        <Pressable
                          onPress={() =>
                            router.push({
                              pathname: '/supplier/[section]',
                              params: { section: 'payments', orderId: order.id },
                            } as any)
                          }
                          style={({ pressed }) => [s.outlineBtn, pressed && { opacity: 0.78 }]}
                        >
                          <MaterialCommunityIcons name="wallet-outline" size={16} color={SUPPLIER_PURPLE} />
                          <Text style={s.outlineBtnText}>Set First Payment</Text>
                        </Pressable>
                      )}
                    </View>
                  </View>
                </View>
              );
          }}
        />
      )}

      <SupplierOrdersBottomNav />

      <Modal
        visible={!!firstPaymentOrder}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setFirstPaymentOrder(null)}
      >
        <View style={s.paymentModalBackdrop}>
          <View style={s.paymentModalCard}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close"
              onPress={() => setFirstPaymentOrder(null)}
              style={s.paymentModalClose}
              hitSlop={8}
            >
              <MaterialCommunityIcons name="close" size={22} color="#596273" />
            </Pressable>

            <View style={s.paymentModalIcon}>
              <MaterialCommunityIcons name="wallet-outline" size={42} color={SUPPLIER_PURPLE} />
              <View style={s.paymentModalRupee}>
                <MaterialCommunityIcons name="currency-inr" size={17} color={SUPPLIER_PURPLE} />
              </View>
            </View>

            <Text style={s.paymentModalTitle}>First Payment Required</Text>
            <Text style={s.paymentModalDescription}>
              To start bulk production, the buyer needs to complete the first production payment.
            </Text>

            <Pressable
              accessibilityRole="button"
              onPress={() => {
                const orderId = firstPaymentOrder?.id;
                setFirstPaymentOrder(null);
                if (orderId) {
                  router.push({
                    pathname: '/supplier/[section]',
                    params: { section: 'payments', orderId },
                  } as any);
                }
              }}
              style={({ pressed }) => [s.paymentModalPrimary, pressed && { opacity: 0.86 }]}
            >
              <MaterialCommunityIcons name="credit-card-outline" size={19} color="#FFFFFF" />
              <Text style={s.paymentModalPrimaryText}>Go to First Payment</Text>
              <MaterialCommunityIcons name="arrow-right" size={19} color="#FFFFFF" />
            </Pressable>

            <Pressable
              accessibilityRole="button"
              onPress={() => setFirstPaymentOrder(null)}
              style={({ pressed }) => [s.paymentModalCancel, pressed && { opacity: 0.75 }]}
            >
              <Text style={s.paymentModalCancelText}>Cancel</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      <SupplierQcSubmitModal
        visible={!!qcOrder}
        orderId={qcOrder?.id || ''}
        poNumber={qcOrder?.poNumber || ''}
        onClose={() => setQcOrder(null)}
        onSubmitted={() => {
          setQcOrder(null);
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
    gap: 12,
    shadowColor: '#1E1B4B',
    shadowOpacity: 0.03,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  cardTopRow: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  thumbWrap: {
    width: 68,
    height: 68,
    borderRadius: 12,
    backgroundColor: '#F4F4F8',
    borderWidth: 1,
    borderColor: '#EEEAF5',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    padding: 4,
  },
  thumbImg: { width: '100%', height: '100%' },
  infoCol: { flex: 1, minWidth: 0, gap: 3 },
  poRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  poText: { fontSize: 16, fontWeight: '800', color: '#111827', flex: 1 },
  stagePill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20 },
  stagePillText: { fontSize: 11.5, fontWeight: '700' },
  metaLine: { fontSize: 12.5, color: '#4B5563' },
  targetRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 1 },

  stageRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  stageBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 8,
    paddingVertical: 7,
    borderRadius: 12,
    borderWidth: 1,
  },
  stageBoxGreen: { backgroundColor: '#ECFDF5', borderColor: '#BBF7D0' },
  stageBoxPurple: { backgroundColor: '#F5F1FE', borderColor: '#D8C7FC' },
  stageBoxMuted: { backgroundColor: '#F9FAFB', borderColor: '#E5E7EB' },
  stageIconDot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stageBoxTitle: { fontSize: 11.5, fontWeight: '700', color: '#111827' },
  stageBoxState: { fontSize: 10.5, fontWeight: '600' },
  stageLine: { width: 10, height: 1.5, backgroundColor: '#D1D5DB' },

  progressSection: { gap: 6 },
  progressHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionLabel: { fontSize: 13, fontWeight: '700', color: '#111827' },
  progressPct: { fontSize: 13, fontWeight: '800', color: '#111827' },
  progressTrack: {
    height: 7,
    borderRadius: 99,
    backgroundColor: '#EFEAF9',
    overflow: 'hidden',
  },
  progressFill: { height: 7, borderRadius: 99, backgroundColor: SUPPLIER_PURPLE },

  milestonesSection: { gap: 8, paddingTop: 2 },
  milestoneCount: { fontSize: 12.5, fontWeight: '700', color: '#111827' },
  milestoneItemsRow: { flexDirection: 'row', gap: 6 },
  milestoneItem: { flex: 1, flexDirection: 'row', alignItems: 'flex-start', gap: 5 },
  milestonePendingCircle: {
    width: 15,
    height: 15,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: '#9CA3AF',
    marginTop: 2,
  },
  milestoneName: { fontSize: 11, fontWeight: '600', color: '#1F2937', lineHeight: 14 },
  milestoneState: { fontSize: 10.5, fontWeight: '600', marginTop: 1 },

  actionsGrid: { gap: 8, marginTop: 2 },
  actionsRow: { flexDirection: 'row', gap: 8 },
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
    gap: 6,
    paddingHorizontal: 8,
  },
  outlineBtnText: { fontSize: 12, fontWeight: '700', color: SUPPLIER_PURPLE },
  solidBtn: {
    flex: 1,
    minHeight: 40,
    borderRadius: 10,
    backgroundColor: SUPPLIER_PURPLE,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 8,
  },
  solidBtnText: { fontSize: 12, fontWeight: '700', color: '#FFFFFF', flexShrink: 1 },
  amberBtn: {
    flex: 1,
    minHeight: 40,
    borderRadius: 10,
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FDE68A',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 8,
  },
  amberBtnText: { fontSize: 11.5, fontWeight: '700', color: '#92400E', flexShrink: 1 },

  paymentModalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(17, 24, 39, 0.62)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 22,
  },
  paymentModalCard: {
    width: '100%',
    maxWidth: 460,
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    paddingHorizontal: 20,
    paddingTop: 28,
    paddingBottom: 18,
    alignItems: 'center',
  },
  paymentModalClose: {
    position: 'absolute',
    top: 14,
    right: 14,
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#F1F2F6',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1,
  },
  paymentModalIcon: {
    width: 92,
    height: 92,
    borderRadius: 46,
    backgroundColor: '#F2EAFE',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 18,
    marginBottom: 18,
  },
  paymentModalRupee: {
    position: 'absolute',
    right: 5,
    bottom: 4,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#FFFFFF',
    borderWidth: 2,
    borderColor: '#D8C7FC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  paymentModalTitle: {
    fontSize: 22,
    lineHeight: 28,
    fontWeight: '800',
    color: '#111827',
    textAlign: 'center',
  },
  paymentModalDescription: {
    marginTop: 12,
    marginBottom: 24,
    fontSize: 15,
    lineHeight: 22,
    color: '#596273',
    textAlign: 'center',
  },
  paymentModalPrimary: {
    width: '100%',
    minHeight: 54,
    borderRadius: 9,
    backgroundColor: SUPPLIER_PURPLE,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
    paddingHorizontal: 12,
  },
  paymentModalPrimaryText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  paymentModalCancel: {
    width: '100%',
    minHeight: 48,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: '#C8C4D8',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 12,
  },
  paymentModalCancelText: {
    color: '#596273',
    fontSize: 15,
    fontWeight: '700',
  },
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
});
