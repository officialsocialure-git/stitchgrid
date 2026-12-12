import { ui } from '@/theme/ui';
import { ListSkeleton } from '@/components/Skeleton';
import { AppBottomNav } from '@/components/navigation/AppBottomNav';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator, Alert, FlatList, Image, Modal, Pressable, RefreshControl,
  ScrollView, Share, StyleSheet, Text, View,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import * as SecureStore from 'expo-secure-store';
import { apiGet, apiPost, API_BASE_URL } from '@/services/api';
import { AppHeader } from '@/components/layout/AppHeader';
import { useRealtimeRefresh } from '@/hooks/useRealtimeRefresh';
import { getSelectedAddress } from '@/services/marketplace/addressService';

const PURPLE = ui.accent;

type Quote = {
  id: string;
  supplierOrgId: string;
  totalAmount: number | string;
  currency?: string;
  leadTimeDays: number;
  sampleCost?: number | string | null;
  sampleLeadDays?: number | null;
  moq?: number | null;
  terms?: string | null;
  validityUntil?: string | null;
  status: string;
  items?: { id: string; rfqItemId?: string; description: string; quantity: number; unitPrice: number | string }[];
  rfqId?: string;
  rfqTitle?: string;
  rfqTargetDate?: string | null;
  rfqFabricSpec?: string | null;
  supplier?: {
    id: string;
    name: string;
    city?: string | null;
    country?: string | null;
    verificationStatus?: string;
    publicRating?: { average: number | null; count: number };
    businessMedia?: { id: string; mediaType: string; url: string; sortOrder?: number }[];
  };
};

type Rfq = {
  submissionGroupId?: string | null;
  id: string;
  title: string;
  status: string;
  targetQuantity: number;
  targetDate?: string | null;
  sampleImageUrl?: string | null;
  fabricSpec?: string | null;
  description?: string | null;
  items?: { id: string; catalogItemId?: string | null; name: string; quantity: number; unit: string; specifications?: string | null }[];
  quotations?: Quote[];
};

const money = (value: number | string | null | undefined, currency = 'INR') =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency, maximumFractionDigits: 0 }).format(Number(value || 0));

const dateLabel = (value?: string | null) => {
  if (!value) return 'Flexible';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Flexible' : date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

const resolveMediaUrl = (url?: string | null) => {
  if (!url) return '';
  if (/^https?:\/\//i.test(url)) return url;
  const origin = API_BASE_URL.replace(/\/api\/?$/, '');
  return `${origin}${url.startsWith('/') ? '' : '/'}${url}`;
};

const supplierImage = (quote: Quote) => {
  const media = quote.supplier?.businessMedia || [];
  const preferred = ['COMPANY_PHOTO', 'FACTORY_PHOTO', 'COMPANY_LOGO'];
  for (const type of preferred) {
    const found = media.find(item => item.mediaType === type && item.url);
    if (found) return resolveMediaUrl(found.url);
  }
  return '';
};

const unitPrice = (quote: Quote, quantity: number) => {
  const itemPrice = Number(quote.items?.[0]?.unitPrice || 0);
  return itemPrice || (quantity > 0 ? Number(quote.totalAmount || 0) / quantity : 0);
};

const rfqCode = (id: string) => `RFQ-${String(id || '').slice(-4).toUpperCase()}`;

export default function BuyerMyOffersScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ rfqId?: string; quotationId?: string; tab?: string }>();
  const [rfqs, setRfqs] = useState<Rfq[]>([]);
  const [activeRfqId, setActiveRfqId] = useState(params.rfqId || '');
  const [selectedQuoteId, setSelectedQuoteId] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [rfqPickerOpen, setRfqPickerOpen] = useState(false);
  const [detailQuote, setDetailQuote] = useState<Quote | null>(null);
  const [activeTab, setActiveTab] = useState<'COMPARE' | 'ALL'>(params.tab === 'ALL' ? 'ALL' : 'COMPARE');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    setError('');
    try {
      const raw = await SecureStore.getItemAsync('sg_membership');
      const member = raw ? JSON.parse(raw) : null;
      const orgId = member?.organizationId || member?.organization?.id;
      if (!orgId) throw new Error('Buyer organization membership was not found. Please sign in again.');

      const data = await apiGet<Rfq[]>(`/rfqs?organizationId=${encodeURIComponent(orgId)}`);
      const list = Array.isArray(data) ? data : [];
      setRfqs(list);

      const requested = params.rfqId && list.some(r => r.id === params.rfqId) ? params.rfqId : '';
      const current = (activeRfqId && list.some(r => r.id === activeRfqId) ? activeRfqId : '') || requested ||
        (list.find(r => (r.quotations || []).length > 0)?.id || list[0]?.id || '');
      setActiveRfqId(current);

      const currentRfq = list.find(r => r.id === current);
      // A submission group can contain different products and supplier-specific RFQs.
      // Only compare quotations belonging to the RFQ the buyer opened.
      const currentQuotes = currentRfq?.quotations || [];
      setSelectedQuoteId(previous =>
        (params.quotationId && currentQuotes.some(q => q.id === params.quotationId) ? params.quotationId : '') ||
        currentQuotes.find(q => q.status === 'ACCEPTED')?.id ||
        (currentQuotes.some(q => q.id === previous) ? previous :
          currentQuotes.find(q => ['SUBMITTED', 'REVISED'].includes(q.status))?.id || currentQuotes[0]?.id || '')
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load supplier offers.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [params.rfqId, params.quotationId, activeRfqId]);

  useEffect(() => {
    if (params.rfqId) setActiveRfqId(params.rfqId);
  }, [params.rfqId]);

  useEffect(() => {
    void load();
    const interval = setInterval(() => { void load(true); }, 60000);
    return () => clearInterval(interval);
  }, [load]);

  useRealtimeRefresh(load, ['*']);

  useEffect(() => {
    setActiveTab(params.tab === 'ALL' ? 'ALL' : 'COMPARE');
  }, [params.tab]);

  const activeRfq = rfqs.find(r => r.id === activeRfqId) || null;
  const quotes = (activeRfq?.quotations || []).map(q => ({
    ...q,
    rfqId: activeRfq?.id,
    rfqTitle: activeRfq?.title,
    rfqTargetDate: activeRfq?.targetDate,
    rfqFabricSpec: activeRfq?.fabricSpec,
  }));
  const selectedQuote = quotes.find(q => q.id === selectedQuoteId) || quotes.find(q => q.status === 'ACCEPTED') || quotes[0] || null;
  const accepted = quotes.some(q => q.status === 'ACCEPTED');
  const canAccept = !!selectedQuote && ['SUBMITTED', 'REVISED'].includes(selectedQuote.status) &&
    !quotes.some(q => q.status === 'ACCEPTED');
  const comparableQuotes = quotes.filter(q => !['REJECTED', 'WITHDRAWN'].includes(q.status));
  const visibleQuotes = activeTab === 'COMPARE' ? comparableQuotes : quotes;

  const bestValueId = useMemo(() => {
    if (comparableQuotes.length < 2) return '';
    const productMix = comparableQuotes.map(q => (q.items || []).map(item => item.description).sort().join('|'));
    if (new Set(productMix).size > 1) return '';
    return [...comparableQuotes].sort((a, b) => Number(a.totalAmount) - Number(b.totalAmount))[0]?.id || '';
  }, [comparableQuotes]);

  const navigate = (section: string) => {
    if (section === 'home') router.replace('/workspace?role=BUYER' as any);
    else router.replace({ pathname: '/buyer/[section]', params: { section } } as any);
  };

  const chooseRfq = (rfq: Rfq) => {
    setActiveRfqId(rfq.id);
    const nextQuotes = rfq.quotations || [];
    setSelectedQuoteId(nextQuotes.find(q => q.status === 'ACCEPTED')?.id ||
      nextQuotes.find(q => ['SUBMITTED', 'REVISED'].includes(q.status))?.id ||
      nextQuotes[0]?.id || '');
    setActiveTab('COMPARE');
    setRfqPickerOpen(false);
  };

  const shareQuotes = async () => {
    if (!activeRfq) return;
    try {
      await Share.share({
        message: `Supplier quotations for ${activeRfq.title} (${rfqCode(activeRfq.id)}) – ${quotes.length} quote(s) received on STITCHGRID.`,
      });
    } catch {
      Alert.alert('Unable to share', 'Please try again.');
    }
  };

  const acceptQuote = () => {
    if (!selectedQuote || !activeRfq || !canAccept || busy) return;
    Alert.alert(
      'Accept supplier quotation?',
      `This will issue a Purchase Order to ${selectedQuote.supplier?.name || 'the selected supplier'} for ${selectedQuote.rfqTitle || activeRfq.title}. Other supplier RFQs in this cart submission remain separate.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Accept & Issue PO',
          onPress: async () => {
            try {
              setBusy(true);
              const selectedAddress = await getSelectedAddress();
              const po = await apiPost<{ id: string; poNumber?: string }>('/purchase-orders', {
                quotationId: selectedQuote.id,
                ...(selectedQuote.rfqTargetDate ? { expectedDate: selectedQuote.rfqTargetDate } :
                  activeRfq.targetDate ? { expectedDate: activeRfq.targetDate } : {}),
                ...(selectedAddress ? {
                  deliveryAddress: {
                    recipientName: selectedAddress.fullName,
                    phone: selectedAddress.phone,
                    addressLine: [selectedAddress.addressLine, selectedAddress.locality, selectedAddress.district].filter(Boolean).join(', '),
                    city: selectedAddress.city,
                    state: selectedAddress.state,
                    postalCode: selectedAddress.pincode,
                    country: 'India',
                  },
                } : {}),
              });
              Alert.alert('Purchase Order issued', `PO ${po?.poNumber || 'created'} has been issued and sent to the supplier.`, [
                { text: 'View My Orders', onPress: () => router.replace({ pathname: '/buyer/[section]', params: { section: 'orders' } } as any) },
                { text: 'Done', onPress: () => void load(true) },
              ]);
              await load(true);
            } catch (e) {
              Alert.alert('Unable to issue Purchase Order', e instanceof Error ? e.message : 'Please try again.');
            } finally {
              setBusy(false);
            }
          },
        },
      ],
    );
  };

  const renderQuote = (quote: Quote) => {
    const isSelected = selectedQuoteId === quote.id;
    const best = quote.id === bestValueId;
    const imageUrl = supplierImage(quote);
    const rating = quote.supplier?.publicRating;
    const price = unitPrice(quote, Number(quote.items?.[0]?.quantity || activeRfq?.targetQuantity || 0));
    const companyLocation = [quote.supplier?.city, quote.supplier?.country].filter(Boolean).join(', ');

    return (
      <Pressable
        key={quote.id}
        accessibilityRole="radio"
        accessibilityState={{ checked: isSelected }}
        onPress={() => setSelectedQuoteId(quote.id)}
        style={[styles.quoteCard, isSelected && styles.quoteCardSelected]}
      >
        {best && (
          <View style={styles.bestBadgeFloating}>
            <Text style={styles.bestBadgeText}>Best Value</Text>
          </View>
        )}

        <View style={styles.supplierRow}>
          {imageUrl
            ? <Image source={{ uri: imageUrl }} style={styles.supplierImage} resizeMode="cover" />
            : <View style={styles.supplierImageFallback}><MaterialCommunityIcons name="factory" size={26} color="#9A8AB7" /></View>}

          <View style={styles.supplierInfo}>
            <View style={styles.supplierNameRow}>
              <Text numberOfLines={1} style={styles.supplierName}>{quote.supplier?.name || 'Supplier'}</Text>
              {quote.supplier?.verificationStatus === 'APPROVED'
                ? <MaterialCommunityIcons name="check-decagram" size={16} color={PURPLE} />
                : null}
            </View>
            <Text numberOfLines={1} style={styles.supplierLocation}>{companyLocation || 'Location not provided'}</Text>
            <View style={styles.ratingRow}>
              {rating?.count
                ? <>
                    <MaterialCommunityIcons name="star" size={14} color="#E7A62B" />
                    <Text style={styles.ratingText}>{Number(rating.average || 0).toFixed(1)}</Text>
                    <Text style={styles.reviewCount}>({rating.count})</Text>
                  </>
                : <Text style={styles.reviewCount}>No reviews yet</Text>}
            </View>
          </View>

          <View style={styles.priceAndRadioCol}>
            <MaterialCommunityIcons
              name={isSelected ? 'radiobox-marked' : 'radiobox-blank'}
              size={22}
              color={isSelected ? PURPLE : '#9CA3AF'}
              style={styles.radioIconTop}
            />
            <View style={styles.priceColumn}>
              <View style={styles.unitPriceInline}>
                <Text style={styles.unitPrice}>{quote.items && quote.items.length > 1 ? 'Multi' : money(price, quote.currency)}</Text>
                {(!quote.items || quote.items.length <= 1) ? <Text style={styles.perPiece}> / pc</Text> : null}
              </View>
              <Text style={styles.totalPrice}>{money(Number(quote.totalAmount), quote.currency)} Total</Text>
            </View>
          </View>
        </View>

        <View style={styles.quoteMetaRow}>
          <View style={styles.quoteMetaItem}>
            <MaterialCommunityIcons name="truck-outline" size={16} color="#4B5563" />
            <Text style={styles.quoteMetaText}>Bulk: {quote.leadTimeDays} Days</Text>
          </View>
          <View style={styles.quoteMetaItem}>
            <MaterialCommunityIcons name="cube-outline" size={16} color="#4B5563" />
            <Text style={styles.quoteMetaText}>Sample: {quote.sampleLeadDays ? `${quote.sampleLeadDays} Days` : 'Not specified'}</Text>
          </View>
        </View>

        {quote.status === 'ACCEPTED'
          ? <View style={styles.acceptedBanner}><MaterialCommunityIcons name="check-circle" size={16} color="#14804A" /><Text style={styles.acceptedText}>Accepted • Purchase Order Issued</Text></View>
          : quote.status === 'REJECTED'
            ? <View style={styles.rejectedBanner}><Text style={styles.rejectedText}>Not selected</Text></View>
            : quote.status === 'WITHDRAWN'
              ? <View style={styles.withdrawnBanner}><Text style={styles.withdrawnText}>Withdrawn by supplier</Text></View>
              : null}
      </Pressable>
    );
  };

  return (
    <View style={styles.screen}>
      <AppHeader role="BUYER" activeSection="offers" />

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(true); }} tintColor={PURPLE} />}
      >
        {loading ? (
          <ListSkeleton count={3} variant="stacked" />
        ) : error ? (
          <View style={styles.stateCard}>
            <MaterialCommunityIcons name="cloud-alert-outline" size={30} color="#8B929C" />
            <Text style={styles.stateTitle}>Couldn't load supplier quotes</Text>
            <Text style={styles.stateText}>{error}</Text>
            <Pressable style={styles.retry} onPress={() => void load()}><Text style={styles.retryText}>Try Again</Text></Pressable>
          </View>
        ) : !activeRfq ? (
          <View style={styles.stateCard}>
            <MaterialCommunityIcons name="file-document-outline" size={32} color="#9AA1AA" />
            <Text style={styles.stateTitle}>No requests available</Text>
            <Text style={styles.stateText}>Post a buyer request to receive supplier quotations.</Text>
            <Pressable style={styles.primaryButton} onPress={() => navigate('requests')}><Text style={styles.primaryButtonText}>Go to My Requests</Text></Pressable>
          </View>
        ) : (
          <>
            <View style={styles.titleRow}>
              <Pressable style={styles.backButton} onPress={() => navigate('requests')} accessibilityRole="button" accessibilityLabel="Back to My Requests">
                <MaterialCommunityIcons name="arrow-left" size={23} color="#202633" />
              </Pressable>
              <Pressable style={styles.titleContent} onPress={() => setRfqPickerOpen(true)}>
                <Text numberOfLines={1} style={styles.pageTitle}>Supplier Quotes ({rfqCode(activeRfq.id)})</Text>
                <Text numberOfLines={1} style={styles.pageSubtitle}>{activeRfq.title} • Qty: {Number(activeRfq.targetQuantity || 0).toLocaleString('en-IN')} {activeRfq.items?.[0]?.unit || 'pcs'}</Text>
              </Pressable>
              <Pressable style={styles.shareButton} onPress={() => void shareQuotes()} accessibilityRole="button" accessibilityLabel="Share supplier quotes">
                <MaterialCommunityIcons name="share-variant" size={21} color="#303747" />
              </Pressable>
            </View>

            <View style={styles.tabs}>
              <Pressable style={[styles.tab, activeTab === 'COMPARE' && styles.tabActive]} onPress={() => {
                setActiveTab('COMPARE');
                if (selectedQuote && !comparableQuotes.some(q => q.id === selectedQuote.id)) {
                  setSelectedQuoteId(comparableQuotes[0]?.id || '');
                }
              }}>
                <Text style={[styles.tabText, activeTab === 'COMPARE' && styles.tabTextActive]}>Compare Quotes</Text>
              </Pressable>
              <Pressable style={[styles.tab, activeTab === 'ALL' && styles.tabActive]} onPress={() => setActiveTab('ALL')}>
                <Text style={[styles.tabText, activeTab === 'ALL' && styles.tabTextActive]}>All Quotes ({quotes.length})</Text>
              </Pressable>
            </View>

            <View style={styles.productSummary}>
              {activeRfq.sampleImageUrl
                ? <Image source={{ uri: resolveMediaUrl(activeRfq.sampleImageUrl) }} style={styles.productImage} resizeMode="contain" />
                : <View style={styles.productImageFallback}><MaterialCommunityIcons name="tshirt-crew-outline" size={28} color="#9A8AB7" /></View>}
              <View style={styles.productInfo}>
                <Text style={styles.productTitle}>{activeRfq.items?.[0]?.name || activeRfq.title}</Text>
                {!!activeRfq.fabricSpec && <Text numberOfLines={2} style={styles.productSpec}>Fabric: {activeRfq.fabricSpec}</Text>}
                <Text style={styles.productSpec}>Qty: {Number(activeRfq.targetQuantity || 0).toLocaleString('en-IN')} {activeRfq.items?.[0]?.unit || 'pcs'}</Text>
              </View>
            </View>

            {visibleQuotes.length === 0 ? (
              <View style={styles.stateCard}>
                <MaterialCommunityIcons name="compare-horizontal" size={31} color="#9AA1AA" />
                <Text style={styles.stateTitle}>{activeTab === 'COMPARE' ? 'No active quotes to compare' : 'No quotations received'}</Text>
                <Text style={styles.stateText}>Supplier quotations for this RFQ will appear here as soon as they are submitted.</Text>
              </View>
            ) : (
              <View style={styles.quotesListWrap}>
                {visibleQuotes.map(renderQuote)}
              </View>
            )}
          </>
        )}
      </ScrollView>

      {!!activeRfq && !loading && !error && quotes.length > 0 && (
        <View style={styles.actionFooterShell}>
          <Text style={styles.selectedCountText}>{selectedQuote ? '1 Supplier Selected' : 'Select a Supplier'}</Text>
          <View style={styles.actionFooter}>
            <Pressable style={styles.viewDetailsButton} disabled={!selectedQuote} onPress={() => selectedQuote && setDetailQuote(selectedQuote)}>
              <Text style={styles.viewDetailsText}>View Details</Text>
            </Pressable>
            {accepted ? (
              <Pressable style={styles.acceptButton} onPress={() => navigate('orders')}>
                <MaterialCommunityIcons name="archive-outline" size={18} color="#FFFFFF" />
                <Text style={styles.acceptButtonText}>View Order</Text>
              </Pressable>
            ) : (
              <Pressable style={[styles.acceptButton, (!canAccept || busy) && styles.disabledButton]} disabled={!canAccept || busy} onPress={acceptQuote}>
                {busy ? <ActivityIndicator color="#FFFFFF" size="small" /> : <MaterialCommunityIcons name="check-circle-outline" size={18} color="#FFFFFF" />}
                <Text style={styles.acceptButtonText}>{busy ? 'Processing...' : 'Accept Quote'}</Text>
              </Pressable>
            )}
          </View>
        </View>
      )}

      <AppBottomNav role="BUYER" activeSection="offers" onNavigate={navigate} />

      <Modal visible={!!detailQuote} animationType="slide" onRequestClose={() => setDetailQuote(null)}>
        <View style={[styles.quoteDetailScreen, { paddingTop: Math.max(insets.top, 10), paddingBottom: Math.max(insets.bottom, 12) }]}>
          <View style={styles.quoteDetailTopBar}>
            <Pressable style={styles.backButton} onPress={() => setDetailQuote(null)} accessibilityRole="button" accessibilityLabel="Back to quotes">
              <MaterialCommunityIcons name="arrow-left" size={23} color="#141824" />
            </Pressable>
            <Text style={styles.quoteDetailHeaderTitle}>Quote Detail</Text>
            <View style={styles.quoteDetailTopActions}>
              <Pressable style={styles.shareButton} onPress={() => void shareQuotes()} accessibilityRole="button" accessibilityLabel="Share quote">
                <MaterialCommunityIcons name="share-variant" size={21} color="#1F2430" />
              </Pressable>
              <Pressable style={styles.shareButton} onPress={() => navigate('suppliers')} accessibilityRole="button" accessibilityLabel="Browse suppliers">
                <MaterialCommunityIcons name="heart-outline" size={22} color="#1F2430" />
              </Pressable>
            </View>
          </View>

          {detailQuote && (
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.quoteDetailScroll}>
              <View style={styles.detailSupplierCard}>
                {supplierImage(detailQuote)
                  ? <Image source={{ uri: supplierImage(detailQuote) }} style={styles.detailSupplierImg} resizeMode="cover" />
                  : <View style={styles.detailSupplierImgFallback}><MaterialCommunityIcons name="factory" size={28} color="#9A8AB7" /></View>}
                <View style={styles.detailSupplierMeta}>
                  <View style={styles.supplierNameRow}>
                    <Text numberOfLines={1} style={styles.detailSupplierName}>{detailQuote.supplier?.name || 'Supplier'}</Text>
                    {detailQuote.supplier?.verificationStatus === 'APPROVED'
                      ? <MaterialCommunityIcons name="check-decagram" size={16} color={PURPLE} />
                      : null}
                  </View>
                  <Text numberOfLines={1} style={styles.detailSupplierLoc}>{[detailQuote.supplier?.city, detailQuote.supplier?.country].filter(Boolean).join(', ') || 'Location not provided'}</Text>
                  <View style={styles.ratingRow}>
                    {detailQuote.supplier?.publicRating?.count
                      ? <>
                          <MaterialCommunityIcons name="star" size={14} color="#E7A62B" />
                          <Text style={styles.ratingText}>{Number(detailQuote.supplier.publicRating.average || 0).toFixed(1)}</Text>
                          <Text style={styles.reviewCount}>({detailQuote.supplier.publicRating.count} Reviews)</Text>
                        </>
                      : <Text style={styles.reviewCount}>No reviews yet</Text>}
                  </View>
                </View>
                <View style={styles.detailSupplierRightCol}>
                  {detailQuote.id === bestValueId && (
                    <View style={styles.bestBadge}>
                      <Text style={styles.bestBadgeText}>Best Value</Text>
                    </View>
                  )}
                  <Pressable style={styles.viewSupplierBtn} onPress={() => { setDetailQuote(null); navigate('suppliers'); }}>
                    <Text style={styles.viewSupplierBtnText}>View Supplier</Text>
                  </Pressable>
                </View>
              </View>

              <Text style={styles.quoteSummaryHeading}>Quote Summary</Text>

              <View style={styles.quoteSummaryCard}>
                <LinearGradient
                  colors={['#FFFFFF', '#F3ECFF']}
                  start={{ x: 0.25, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.fullFill}
                />
                {activeRfq?.sampleImageUrl
                  ? <Image source={{ uri: resolveMediaUrl(activeRfq.sampleImageUrl) }} style={styles.summaryProductImg} resizeMode="contain" />
                  : <View style={styles.summaryProductImgFallback}><MaterialCommunityIcons name="tshirt-crew-outline" size={26} color="#9A8AB7" /></View>}
                <View style={styles.summaryProductTextCol}>
                  <Text numberOfLines={1} style={styles.summaryProductTitle}>{activeRfq?.items?.[0]?.name || detailQuote.rfqTitle || activeRfq?.title || 'Garment Order'}</Text>
                  <Text style={styles.summaryProductQty}>Qty: {Number(activeRfq?.targetQuantity || detailQuote.items?.[0]?.quantity || 0).toLocaleString('en-IN')} {activeRfq?.items?.[0]?.unit || 'pcs'}</Text>
                </View>
                <View style={styles.summaryPriceCol}>
                  <View style={styles.unitPriceInline}>
                    <Text style={styles.summaryUnitPrice}>{detailQuote.items && detailQuote.items.length > 1 ? 'Multi' : money(unitPrice(detailQuote, Number(detailQuote.items?.[0]?.quantity || activeRfq?.targetQuantity || 0)), detailQuote.currency)}</Text>
                    {(!detailQuote.items || detailQuote.items.length <= 1) ? <Text style={styles.summaryPerPiece}> / pc</Text> : null}
                  </View>
                  <Text style={styles.summaryTotalPrice}>{money(detailQuote.totalAmount, detailQuote.currency)} Total</Text>
                </View>
              </View>

              <View style={styles.specRowsContainer}>
                <View style={styles.specRow}>
                  <View style={styles.specLabelWrap}>
                    <MaterialCommunityIcons name="calendar-blank-outline" size={18} color="#4B5563" />
                    <Text style={styles.specLabel}>Bulk Production</Text>
                  </View>
                  <Text style={styles.specValue}>{detailQuote.leadTimeDays} Days</Text>
                </View>
                <View style={styles.specRow}>
                  <View style={styles.specLabelWrap}>
                    <MaterialCommunityIcons name="cube-outline" size={18} color="#4B5563" />
                    <Text style={styles.specLabel}>Pre-Prod Sample</Text>
                  </View>
                  <Text style={styles.specValue}>{detailQuote.sampleLeadDays ? `${detailQuote.sampleLeadDays} Days` : 'Not specified'}</Text>
                </View>
                <View style={styles.specRow}>
                  <View style={styles.specLabelWrap}>
                    <MaterialCommunityIcons name="layers-outline" size={18} color="#4B5563" />
                    <Text style={styles.specLabel}>Fabric Spec</Text>
                  </View>
                  <Text numberOfLines={2} style={styles.specValue}>{detailQuote.rfqFabricSpec || activeRfq?.fabricSpec || 'As per RFQ'}</Text>
                </View>
                <View style={styles.specRow}>
                  <View style={styles.specLabelWrap}>
                    <MaterialCommunityIcons name="file-document-outline" size={18} color="#4B5563" />
                    <Text style={styles.specLabel}>Payment Terms</Text>
                  </View>
                  <Text numberOfLines={2} style={styles.specValue}>{detailQuote.terms || 'Standard terms'}</Text>
                </View>
                <View style={styles.specRow}>
                  <View style={styles.specLabelWrap}>
                    <MaterialCommunityIcons name="package-variant-closed" size={18} color="#4B5563" />
                    <Text style={styles.specLabel}>Minimum Order</Text>
                  </View>
                  <Text style={styles.specValue}>{detailQuote.moq ? `${Number(detailQuote.moq).toLocaleString('en-IN')} pcs` : 'Not specified'}</Text>
                </View>
                {Number(detailQuote.sampleCost || 0) > 0 && (
                  <View style={styles.specRow}>
                    <View style={styles.specLabelWrap}>
                      <MaterialCommunityIcons name="cash-multiple" size={18} color="#4B5563" />
                      <Text style={styles.specLabel}>Sample Cost</Text>
                    </View>
                    <Text style={styles.specValue}>{money(detailQuote.sampleCost, detailQuote.currency)}</Text>
                  </View>
                )}
                {!!detailQuote.validityUntil && (
                  <View style={styles.specRow}>
                    <View style={styles.specLabelWrap}>
                      <MaterialCommunityIcons name="clock-outline" size={18} color="#4B5563" />
                      <Text style={styles.specLabel}>Quote Valid Until</Text>
                    </View>
                    <Text style={styles.specValue}>{dateLabel(detailQuote.validityUntil)}</Text>
                  </View>
                )}
              </View>

              {!!detailQuote.items?.length && (
                <View style={styles.detailBlock}>
                  <Text style={styles.detailLabel}>Product Lines</Text>
                  {detailQuote.items.map((item, index) => (
                    <View key={item.id || index} style={styles.lineItem}>
                      <Text style={styles.lineItemTitle}>{item.description}</Text>
                      <Text style={styles.lineItemMeta}>{Number(item.quantity).toLocaleString('en-IN')} pcs × {money(item.unitPrice, detailQuote.currency)}</Text>
                    </View>
                  ))}
                </View>
              )}
            </ScrollView>
          )}

          <View style={styles.detailBottomActions}>
            <Pressable style={styles.backToQuotesBtn} onPress={() => setDetailQuote(null)}>
              <Text style={styles.backToQuotesText}>Back to Quotes</Text>
            </Pressable>
            {accepted ? (
              <Pressable style={styles.acceptThisQuoteBtn} onPress={() => { setDetailQuote(null); navigate('orders'); }}>
                <MaterialCommunityIcons name="archive-outline" size={18} color="#FFFFFF" />
                <Text style={styles.acceptThisQuoteText}>View Order</Text>
              </Pressable>
            ) : (
              <Pressable
                style={[styles.acceptThisQuoteBtn, (!detailQuote || !['SUBMITTED', 'REVISED'].includes(detailQuote.status) || busy) && styles.disabledButton]}
                disabled={!detailQuote || !['SUBMITTED', 'REVISED'].includes(detailQuote.status) || busy}
                onPress={() => {
                  if (detailQuote) {
                    setSelectedQuoteId(detailQuote.id);
                    setDetailQuote(null);
                    acceptQuote();
                  }
                }}
              >
                <MaterialCommunityIcons name="check" size={18} color="#FFFFFF" />
                <Text style={styles.acceptThisQuoteText}>{busy ? 'Processing...' : 'Accept This Quote'}</Text>
              </Pressable>
            )}
          </View>
        </View>
      </Modal>

      <Modal visible={rfqPickerOpen} transparent animationType="slide" onRequestClose={() => setRfqPickerOpen(false)}>
        <Pressable style={styles.modalBackdrop} onPress={() => setRfqPickerOpen(false)}>
          <Pressable style={styles.pickerSheet} onPress={() => {}}>
            <View style={styles.sheetHandle} />
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Select Buyer Request</Text>
              <Pressable onPress={() => setRfqPickerOpen(false)} style={styles.closeButton}><MaterialCommunityIcons name="close" size={22} color="#626B79" /></Pressable>
            </View>
            <FlatList
              data={rfqs}
              keyExtractor={r => r.id}
              style={{ flexGrow: 0, flexShrink: 1, maxHeight: 380 }}
              keyboardShouldPersistTaps="handled"
              renderItem={({ item: r }) => (
                <Pressable style={styles.pickerOption} accessibilityRole="radio" accessibilityState={{ checked: r.id === activeRfqId }} onPress={() => chooseRfq(r)}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.pickerOptionTitle}>{r.title}</Text>
                    <Text style={styles.pickerOptionMeta}>{r.quotations?.length || 0} quotations · {rfqCode(r.id)}</Text>
                  </View>
                  <MaterialCommunityIcons name={r.id === activeRfqId ? 'radiobox-marked' : 'radiobox-blank'} size={21} color={r.id === activeRfqId ? PURPLE : ui.muted} />
                </Pressable>
              )}
              ListEmptyComponent={<Text style={styles.pickerOptionMeta}>No requests available.</Text>}
            />
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F7F5FC' },
  fullFill: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  content: { paddingHorizontal: 14, paddingTop: 10, paddingBottom: 18, gap: 11, width: '100%', maxWidth: 840, alignSelf: 'center' },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 50 },
  backButton: { width: 34, height: 40, alignItems: 'center', justifyContent: 'center' },
  titleContent: { flex: 1, minWidth: 0, justifyContent: 'center' },
  pageTitle: { fontSize: 17.5, fontWeight: '800', color: '#111625' },
  pageSubtitle: { fontSize: 12.5, color: '#5F6775', marginTop: 2 },
  shareButton: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  tabs: { minHeight: 44, flexDirection: 'row', backgroundColor: '#FFFFFF', borderRadius: 999, borderWidth: 1, borderColor: '#E4DFEE', padding: 3, gap: 3, shadowColor: '#2E1A5B', shadowOpacity: 0.04, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 1 },
  tab: { flex: 1, minHeight: 36, borderRadius: 999, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  tabActive: { backgroundColor: '#5B0EE8' },
  tabText: { fontSize: 13, fontWeight: '700', color: '#1F2430' },
  tabTextActive: { color: '#FFFFFF' },
  productSummary: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 4, minHeight: 68 },
  productImage: { width: 56, height: 58, borderRadius: 10, backgroundColor: '#FFFFFF' },
  productImageFallback: { width: 56, height: 58, borderRadius: 10, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#EAE5F5', alignItems: 'center', justifyContent: 'center' },
  productInfo: { flex: 1, minWidth: 0, gap: 2 },
  productTitle: { fontSize: 15, fontWeight: '800', color: '#141824' },
  productSpec: { fontSize: 12, color: '#454E5C', lineHeight: 16 },
  productDelivery: { fontSize: 11.5, color: '#727B88' },
  quotesListWrap: { gap: 14, paddingTop: 4 },
  quoteCard: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E4DFEE', borderRadius: 16, paddingHorizontal: 12, paddingTop: 14, paddingBottom: 11, gap: 8, shadowColor: '#211638', shadowOpacity: 0.05, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 2, position: 'relative' },
  quoteCardSelected: { borderColor: '#7C3AED', borderWidth: 1.5, backgroundColor: '#FFFFFF', shadowColor: '#5B0EE8', shadowOpacity: 0.14, shadowRadius: 10, elevation: 4 },
  bestBadgeFloating: { position: 'absolute', top: -11, left: 14, backgroundColor: '#5B0EE8', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 3, zIndex: 2 },
  bestBadge: { backgroundColor: '#5B0EE8', borderRadius: 999, paddingHorizontal: 11, paddingVertical: 4 },
  bestBadgeText: { color: '#FFFFFF', fontSize: 10.5, fontWeight: '800' },
  supplierRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  supplierImage: { width: 70, height: 54, borderRadius: 8, backgroundColor: '#F0F1F4' },
  supplierImageFallback: { width: 70, height: 54, borderRadius: 8, backgroundColor: '#F0F1F4', alignItems: 'center', justifyContent: 'center' },
  supplierInfo: { flex: 1, minWidth: 0, gap: 2 },
  supplierNameRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  supplierName: { flexShrink: 1, fontSize: 13.5, fontWeight: '800', color: '#141824' },
  supplierLocation: { fontSize: 11.5, color: '#5E6775' },
  ratingRow: { flexDirection: 'row', alignItems: 'center', gap: 3, minHeight: 16 },
  ratingText: { fontSize: 11.5, fontWeight: '800', color: '#A16C08' },
  reviewCount: { fontSize: 11, color: '#6B7280' },
  priceAndRadioCol: { alignItems: 'flex-end', justifyContent: 'space-between', gap: 2, minWidth: 96 },
  radioIconTop: { marginBottom: 2 },
  priceColumn: { alignItems: 'flex-end' },
  unitPriceInline: { flexDirection: 'row', alignItems: 'baseline' },
  unitPrice: { fontSize: 17, fontWeight: '900', color: '#141824' },
  perPiece: { fontSize: 11, fontWeight: '600', color: '#5E6775' },
  totalPrice: { fontSize: 10.5, color: '#5E6775', fontWeight: '600', marginTop: 1 },
  quoteMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingTop: 8, borderTopWidth: 1, borderTopColor: '#F1EEF7' },
  quoteMetaItem: { flexDirection: 'row', alignItems: 'center', gap: 5, flex: 1 },
  quoteMetaText: { fontSize: 11.5, color: '#2F3644', fontWeight: '500' },
  acceptedBanner: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: '#EAF8F0', borderRadius: 9, paddingVertical: 7 },
  acceptedText: { fontSize: 11, color: '#147A48', fontWeight: '700' },
  rejectedBanner: { backgroundColor: '#FFF0F0', borderRadius: 8, padding: 7 },
  rejectedText: { fontSize: 11, color: '#B42318', fontWeight: '700', textAlign: 'center' },
  withdrawnBanner: { backgroundColor: '#F2F3F5', borderRadius: 8, padding: 7 },
  withdrawnText: { fontSize: 11, color: '#606977', fontWeight: '700', textAlign: 'center' },
  actionFooterShell: { backgroundColor: '#F7F5FC', paddingHorizontal: 15, paddingTop: 6, paddingBottom: 10, gap: 8, borderTopWidth: 1, borderTopColor: '#ECE8F4' },
  selectedCountText: { fontSize: 13, fontWeight: '800', color: '#141824' },
  actionFooter: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  viewDetailsButton: { flex: 1, minHeight: 44, borderRadius: 999, borderWidth: 1.4, borderColor: '#6317E8', backgroundColor: '#FFFFFF', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  viewDetailsText: { fontSize: 13.5, fontWeight: '700', color: PURPLE },
  acceptButton: { flex: 1, minHeight: 44, borderRadius: 999, backgroundColor: '#5B0EE8', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 10, shadowColor: '#4C09D0', shadowOpacity: 0.2, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 2 },
  acceptButtonText: { fontSize: 13.5, fontWeight: '700', color: '#FFFFFF' },
  disabledButton: { opacity: 0.45 },
  quoteDetailScreen: { flex: 1, backgroundColor: '#FFFFFF' },
  quoteDetailTopBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '#F1EEF7' },
  quoteDetailHeaderTitle: { flex: 1, fontSize: 18, fontWeight: '800', color: '#141824', marginLeft: 4 },
  quoteDetailTopActions: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  quoteDetailScroll: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 24, gap: 14 },
  detailSupplierCard: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  detailSupplierImg: { width: 80, height: 58, borderRadius: 10, backgroundColor: '#F0F1F4' },
  detailSupplierImgFallback: { width: 80, height: 58, borderRadius: 10, backgroundColor: '#F0F1F4', alignItems: 'center', justifyContent: 'center' },
  detailSupplierMeta: { flex: 1, minWidth: 0, gap: 2 },
  detailSupplierName: { flexShrink: 1, fontSize: 14.5, fontWeight: '800', color: '#141824' },
  detailSupplierLoc: { fontSize: 12, color: '#5E6775' },
  detailSupplierRightCol: { alignItems: 'flex-end', gap: 6 },
  viewSupplierBtn: { borderRadius: 999, borderWidth: 1.2, borderColor: '#6317E8', paddingHorizontal: 12, paddingVertical: 5, backgroundColor: '#FFFFFF' },
  viewSupplierBtnText: { fontSize: 11.5, fontWeight: '700', color: PURPLE },
  quoteSummaryHeading: { fontSize: 15, fontWeight: '800', color: '#141824', marginTop: 4 },
  quoteSummaryCard: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 16, borderWidth: 1, borderColor: '#EAE4F5', padding: 12, overflow: 'hidden', position: 'relative' },
  summaryProductImg: { width: 54, height: 54, borderRadius: 10, backgroundColor: '#F5F4F8' },
  summaryProductImgFallback: { width: 54, height: 54, borderRadius: 10, backgroundColor: '#F5F4F8', alignItems: 'center', justifyContent: 'center' },
  summaryProductTextCol: { flex: 1, minWidth: 0, gap: 3 },
  summaryProductTitle: { fontSize: 15, fontWeight: '800', color: '#141824' },
  summaryProductQty: { fontSize: 12, color: '#4B5563' },
  summaryPriceCol: { alignItems: 'flex-end' },
  summaryUnitPrice: { fontSize: 18, fontWeight: '900', color: '#5B0EE8' },
  summaryPerPiece: { fontSize: 11.5, fontWeight: '700', color: '#5B0EE8' },
  summaryTotalPrice: { fontSize: 11, fontWeight: '600', color: '#5B0EE8', marginTop: 2 },
  specRowsContainer: { backgroundColor: '#FFFFFF', borderRadius: 14, borderWidth: 1, borderColor: '#F0EDF6', paddingHorizontal: 12 },
  specRow: { minHeight: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, borderBottomWidth: 1, borderBottomColor: '#F2EFF8', paddingVertical: 8 },
  specLabelWrap: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  specLabel: { fontSize: 13, color: '#4B5563', fontWeight: '500' },
  specValue: { flex: 1, textAlign: 'right', fontSize: 13, color: '#141824', fontWeight: '700' },
  detailBottomActions: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingTop: 10, borderTopWidth: 1, borderTopColor: '#F1EEF7', backgroundColor: '#FFFFFF' },
  backToQuotesBtn: { flex: 1, minHeight: 46, borderRadius: 999, borderWidth: 1.3, borderColor: '#6317E8', backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  backToQuotesText: { fontSize: 13.5, fontWeight: '700', color: PURPLE },
  acceptThisQuoteBtn: { flex: 1.3, minHeight: 46, borderRadius: 999, backgroundColor: '#5B0EE8', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 12 },
  acceptThisQuoteText: { fontSize: 13.5, fontWeight: '700', color: '#FFFFFF' },
  stateCard: { backgroundColor: '#FFFFFF', borderRadius: 15, borderWidth: 1, borderColor: '#E6E2EB', padding: 23, alignItems: 'center', gap: 9 },
  stateTitle: { fontSize: 15, fontWeight: '800', color: '#202633', textAlign: 'center' },
  stateText: { fontSize: 12.5, color: '#737B87', textAlign: 'center', lineHeight: 18 },
  retry: { backgroundColor: ui.accentSoft, paddingHorizontal: 18, paddingVertical: 10, borderRadius: 10, marginTop: 3 },
  retryText: { fontSize: 13, fontWeight: '700', color: PURPLE },
  primaryButton: { marginTop: 8, backgroundColor: PURPLE, borderRadius: 11, paddingHorizontal: 18, paddingVertical: 11 },
  primaryButtonText: { fontSize: 13, fontWeight: '700', color: '#FFFFFF' },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(13,10,22,.48)', justifyContent: 'flex-end' },
  detailSheet: { backgroundColor: '#FFFFFF', borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 18, paddingTop: 11, paddingBottom: 18, maxHeight: '88%' },
  pickerSheet: { backgroundColor: '#FFFFFF', borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 18, paddingTop: 11, paddingBottom: 25, maxHeight: '78%' },
  sheetHandle: { width: 43, height: 5, borderRadius: 3, backgroundColor: '#D2D5DB', alignSelf: 'center', marginBottom: 15 },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  sheetTitle: { fontSize: 17, fontWeight: '800', color: '#202633' },
  sheetSubtitle: { fontSize: 12, color: '#6D7582', marginTop: 3 },
  closeButton: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  detailContent: { paddingBottom: 12, gap: 0 },
  detailPriceBox: { backgroundColor: '#F3ECFF', borderRadius: 13, padding: 13, marginBottom: 9 },
  detailLabel: { fontSize: 11, color: '#707987', fontWeight: '600' },
  detailTotal: { fontSize: 23, color: '#4F0AC7', fontWeight: '900', marginTop: 3 },
  detailRow: { minHeight: 42, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, borderBottomWidth: 1, borderBottomColor: '#F0EDF3' },
  detailValue: { flexShrink: 1, textAlign: 'right', fontSize: 12, color: '#202633', fontWeight: '700' },
  detailBlock: { paddingVertical: 12, gap: 8 },
  lineItem: { backgroundColor: '#F8F7FA', borderRadius: 9, padding: 10, gap: 3 },
  lineItemTitle: { fontSize: 12, color: '#252B36', fontWeight: '700' },
  lineItemMeta: { fontSize: 11, color: '#697382' },
  termsText: { fontSize: 12, color: '#333B48', lineHeight: 18 },
  sheetDoneButton: { minHeight: 43, borderRadius: 11, backgroundColor: '#5700D8', alignItems: 'center', justifyContent: 'center', marginTop: 8 },
  sheetDoneText: { fontSize: 13, fontWeight: '800', color: '#FFFFFF' },
  pickerOption: { minHeight: 58, borderBottomWidth: 1, borderBottomColor: '#F0F1F3', flexDirection: 'row', alignItems: 'center', gap: 12 },
  pickerOptionTitle: { fontSize: 13, fontWeight: '700', color: '#303744' },
  pickerOptionMeta: { fontSize: 11, color: ui.muted, marginTop: 3 },
});
