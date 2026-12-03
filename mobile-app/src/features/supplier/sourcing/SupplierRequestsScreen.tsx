import { ui } from '@/theme/ui';
import { SourcingTabs } from '@/components/navigation/SourcingTabs';
import { AppBottomNav } from '@/components/navigation/AppBottomNav';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator, FlatList, Alert, Image, ImageBackground, Modal, Pressable, RefreshControl, ScrollView,
  StyleSheet, Text, TextInput, View,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as SecureStore from 'expo-secure-store';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { apiGet, apiRequest, API_BASE_URL } from '@/services/api';
import { AppHeader } from '@/components/layout/AppHeader';
import { useRealtimeRefresh } from '@/hooks/useRealtimeRefresh';

const PURPLE = ui.accent;
const LOGO_URI = 'https://stitchgrid-three.vercel.app/stitchgrid-logo-transparent.png';
const REQUESTS_HERO_IMG = require('../../../../assets/requests-quote-hero.jpg');
type Tab = 'ALL' | 'NEW' | 'VIEWED' | 'QUOTE_SENT';
type Rfq = {
  id: string; title?: string; description?: string; garmentType?: string; fabricSpec?: string;
  targetQuantity?: number; targetDate?: string; targetPrice?: number; status?: string; sampleImageUrl?: string | null;
  buyer?: { id?: string; name?: string; city?: string; country?: string };
  items?: { id?: string; catalogItemId?: string; name?: string; description?: string; specifications?: string; quantity?: number; unit?: string }[];
  quotations?: Quote[];
};
type Quote = {
  id: string; supplierOrgId: string; totalAmount: number; currency?: string; leadTimeDays?: number;
  sampleCost?: number; terms?: string; status?: string;
  items?: { rfqItemId?: string; description?: string; quantity?: number; unitPrice?: number }[];
};
const money = (n: number) => '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
const rfqImageUrl = (value?: string | null) => !value ? '' : value.startsWith('http') ? value : `${API_BASE_URL.replace('/api', '')}${value.startsWith('/') ? '' : '/'}${value}`;
const date = (v?: string) => v ? new Date(v).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Not specified';
const code = (id: string) => `RFQ #RFQ-${String(id || '').slice(-4).toUpperCase()}`;
const statusColor = (s: string) => s === 'Quote Sent'
  ? { bg: '#FFF3D6', fg: '#946200' }
  : s === 'Viewed' ? { bg: '#EAF4FF', fg: '#2464A5' }
  : { bg: '#F2EAFF', fg: PURPLE };

export default function SupplierRequestsScreen() {
  const router = useRouter();
  const { quoteRfqId } = useLocalSearchParams<{ quoteRfqId?: string }>();
  const autoOpenedQuoteRef = useRef<string | null>(null);
  const insets = useSafeAreaInsets();
  const [membership, setMembership] = useState<any>(null);
  const [rfqs, setRfqs] = useState<Rfq[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<Tab>('ALL');
  const [search, setSearch] = useState('');
  const [filterOpen, setFilterOpen] = useState(false);
  const [category, setCategory] = useState('ALL');
  const [location, setLocation] = useState('ALL');
  const [filterStatus, setFilterStatus] = useState('ALL');
  const [viewed, setViewed] = useState<string[]>([]);
  const [selected, setSelected] = useState<Rfq | null>(null);
  const [detailTab, setDetailTab] = useState<'REQUIREMENTS' | 'BUYER_INFO'>('REQUIREMENTS');
  const [editing, setEditing] = useState(false);
  const [price, setPrice] = useState('180');
  const [linePrices, setLinePrices] = useState<Record<string, string>>({});
  const [delivery, setDelivery] = useState('21');
  const [sampleCost, setSampleCost] = useState('0');
  const [terms, setTerms] = useState('50% Advance, 50% on QC Pass');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const orgId = membership?.organizationId || membership?.organization?.id || '';

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError('');
    try {
      const raw = await SecureStore.getItemAsync('sg_membership');
      if (!raw) throw new Error('Supplier session not found. Please sign in again.');
      let m: any = null;
      try { m = JSON.parse(raw); } catch { throw new Error('Invalid supplier session. Please sign in again.'); }
      if (m?.role !== 'SUPPLIER' || !(m?.organizationId || m?.organization?.id)) throw new Error('Active supplier membership not found. Please sign in again.');
      setMembership(m);
      const rows = await apiGet<Rfq[] | { data?: Rfq[] }>(`/rfqs?organizationId=${encodeURIComponent(m.organizationId || m.organization.id)}`);
      const normalized = Array.isArray(rows) ? rows : Array.isArray((rows as any)?.data) ? (rows as any).data : [];
      setRfqs(normalized);
      try {
        const seen = await SecureStore.getItemAsync('sg_supplier_viewed_rfqs');
        const parsed = seen ? JSON.parse(seen) : [];
        setViewed(Array.isArray(parsed) ? parsed : []);
      } catch {
        setViewed([]);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load buyer requests.');
    } finally { setLoading(false); setRefreshing(false); }
  }, []);

  useEffect(() => { void load(); }, [load]);
  useRealtimeRefresh(load, ['*']);

  const getQuote = useCallback((rfq: Rfq) =>
    (rfq.quotations || []).find(q => q.supplierOrgId === orgId) || null, [orgId]);
  const getStatus = useCallback((rfq: Rfq) => {
    const q = getQuote(rfq);
    if (rfq.status === 'AWARDED') {
      if (q?.status === 'ACCEPTED') return 'Awarded';
      if (q?.status === 'REJECTED') return 'Not Selected';
      return 'Closed';
    }
    return q ? 'Quote Sent' : viewed.includes(rfq.id) ? 'Viewed' : 'New';
  }, [getQuote, viewed]);
  const garment = (r: Rfq) => r.garmentType || r.items?.[0]?.name || 'Apparel';
  const fabric = (r: Rfq) => r.fabricSpec || r.items?.[0]?.description || 'Not specified';
  const city = (r: Rfq) => [r.buyer?.city, r.buyer?.country === 'IN' || !r.buyer?.country ? 'UP' : r.buyer?.country].filter(Boolean).join(', ') || 'Not specified';

  const counts = useMemo(() => ({
    ALL: rfqs.filter(r => r.status === 'OPEN').length,
    NEW: rfqs.filter(r => r.status === 'OPEN' && getStatus(r) === 'New').length,
    VIEWED: rfqs.filter(r => r.status === 'OPEN' && getStatus(r) === 'Viewed').length,
    QUOTE_SENT: rfqs.filter(r => r.status === 'OPEN' && getStatus(r) === 'Quote Sent').length,
  }), [rfqs, getStatus]);

  const categories = useMemo(() => Array.from(new Set(rfqs.map(garment).filter(Boolean))), [rfqs]);
  const locations = useMemo(() => Array.from(new Set(rfqs.map(city).filter(Boolean))), [rfqs]);
  const visible = useMemo(() => rfqs.filter(r => {
    if (r.status !== 'OPEN') return false;
    const s = getStatus(r);
    if (tab !== 'ALL' && s !== (tab === 'QUOTE_SENT' ? 'Quote Sent' : tab === 'NEW' ? 'New' : 'Viewed')) return false;
    const q = search.trim().toLowerCase();
    if (q && ![code(r.id), r.id, r.title, garment(r), fabric(r), city(r), r.buyer?.name].some(v => String(v || '').toLowerCase().includes(q))) return false;
    if (category !== 'ALL' && garment(r) !== category) return false;
    if (location !== 'ALL' && city(r) !== location) return false;
    if (filterStatus !== 'ALL' && s !== filterStatus) return false;
    return true;
  }), [rfqs, tab, search, category, location, filterStatus, getStatus]);

  const openDetails = async (rfq: Rfq) => {
    setSelected(rfq); setDetailTab('REQUIREMENTS'); setEditing(false);
    const next = Array.from(new Set([...viewed, rfq.id]));
    setViewed(next);
    await SecureStore.setItemAsync('sg_supplier_viewed_rfqs', JSON.stringify(next));
  };
  const openQuoteForm = (rfq: Rfq) => {
    const existing = getQuote(rfq);
    setSelected(rfq); setDetailTab('REQUIREMENTS'); setEditing(true);
    const qty = Math.max(1, Number(rfq.targetQuantity || rfq.items?.[0]?.quantity || 1));
    setPrice(String(existing?.items?.[0]?.unitPrice ?? rfq.targetPrice ?? 180));
    setLinePrices(Object.fromEntries((rfq.items || []).map((item, index) => [item.id || 'line-' + index, String(existing?.items?.find(q => q.rfqItemId === item.id)?.unitPrice ?? existing?.items?.[index]?.unitPrice ?? rfq.targetPrice ?? 180)])));
    setDelivery(String(existing?.leadTimeDays || 21));
    setSampleCost(String(existing?.sampleCost || 0));
    setTerms(existing?.terms || '50% Advance, 50% on QC Pass');
    setNote('');
  };

  // Dashboard shortcut: select the requested RFQ and open this screen's existing quote form.
  useEffect(() => {
    const requestedId = Array.isArray(quoteRfqId) ? quoteRfqId[0] : quoteRfqId;
    if (!requestedId || loading || autoOpenedQuoteRef.current === requestedId) return;
    const requestedRfq = rfqs.find(item => item.id === requestedId);
    if (!requestedRfq) return;
    autoOpenedQuoteRef.current = requestedId;
    openQuoteForm(requestedRfq);
  }, [quoteRfqId, loading, rfqs, orgId]);

  const submitQuote = async () => {
    if (!selected || !orgId) return;
    const days = Number(delivery), sample = Number(sampleCost);
    const sourceLines = selected.items?.length ? selected.items : [{ id: undefined, name: selected.title || 'Garment Lot', quantity: selected.targetQuantity || 1 }];
    const quoteItems = sourceLines.map((line, index) => {
      const key = line.id || 'line-' + index;
      const unitPrice = Number(linePrices[key] ?? price);
      return { rfqItemId: line.id, description: line.name || selected.title || 'Product', quantity: Math.max(1, Number(line.quantity || 1)), unitPrice };
    });
    const totalAmount = quoteItems.reduce((sum, line) => sum + line.quantity * line.unitPrice, 0);
    if (quoteItems.some(line => !Number.isFinite(line.unitPrice) || line.unitPrice <= 0) || !Number.isInteger(days) || days <= 0 || !Number.isFinite(sample) || sample < 0) {
      Alert.alert('Invalid quote', 'Please enter a valid price for every product, delivery time and sample cost.'); return;
    }
    setSaving(true);
    try {
      const existing = getQuote(selected);
      const payload = {
        rfqId: selected.id, supplierOrgId: orgId, totalAmount,
        currency: 'INR', leadTimeDays: days, sampleCost: sample, sampleLeadDays: 7,
        moq: Math.max(...quoteItems.map(line => line.quantity)), terms: note.trim() ? `${terms}\n${note.trim()}` : terms,
        items: quoteItems,
      };
      if (existing) {
        await apiRequest(`/quotations/${encodeURIComponent(existing.id)}`, { method: 'PUT', body: payload });
      } else {
        await apiRequest('/quotations', { method: 'POST', body: payload });
      }
      Alert.alert('Success', existing ? 'Your revised quotation has been submitted to the buyer.' : 'Your quotation has been submitted to the buyer.');
      setSelected(null); setEditing(false); await load(true);
    } catch (e) {
      Alert.alert('Unable to submit quote', e instanceof Error ? e.message : 'Please try again.');
    } finally { setSaving(false); }
  };

  const tabItems: { key: Tab; label: string }[] = [
    { key: 'ALL', label: 'All Requests' }, { key: 'NEW', label: 'New' },
    { key: 'VIEWED', label: 'Viewed' }, { key: 'QUOTE_SENT', label: 'Quote Sent' },
  ];

  return (
    <View style={styles.screen}>
      <AppHeader
        role="SUPPLIER"
        activeSection="requests"
      />
      <FlatList
        style={styles.list}
        data={loading || error ? [] : visible}
        keyExtractor={(rfq, index) => rfq?.id || String(index)}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(true); }} tintColor={PURPLE} />}
        ListHeaderComponent={<View>
        <ImageBackground source={REQUESTS_HERO_IMG} style={styles.heroBanner} imageStyle={styles.heroBannerBg} resizeMode="cover">
          <View style={styles.heroBannerInner}>
            <View style={styles.heroBannerCopy}>
              <Text style={styles.title}>Buyer Requests</Text>
              <Text style={styles.subtitle}>View buyer requirements and send your price quote.</Text>
            </View>
          </View>
        </ImageBackground>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tabsScroll} contentContainerStyle={styles.tabs}>
          {tabItems.map(item => (
            <Pressable key={item.key} onPress={() => setTab(item.key)} style={[styles.tab, tab === item.key && styles.tabActive]}>
              <Text style={[styles.tabText, tab === item.key && styles.tabTextActive]}>{item.label} ({counts[item.key]})</Text>
            </Pressable>
          ))}
        </ScrollView>

        <View style={styles.searchRow}>
          <View style={styles.searchBox}>
            <MaterialCommunityIcons name="magnify" size={20} color="#6B7280" />
            <TextInput value={search} onChangeText={setSearch} placeholder="Search by RFQ ID or product..." placeholderTextColor="#7A8190" style={styles.searchInput} />
            {search.length > 0 && <Pressable onPress={() => setSearch('')}><MaterialCommunityIcons name="close-circle" size={18} color="#9AA1AA" /></Pressable>}
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Filter buyer requests" accessibilityState={{ expanded: filterOpen }} style={[styles.filterButton, filterOpen && styles.filterButtonActive]} onPress={() => setFilterOpen(v => !v)}>
            <MaterialCommunityIcons name="tune-variant" size={20} color={filterOpen ? '#FFFFFF' : '#374151'} />
          </Pressable>
        </View>
        {filterOpen && <View style={styles.filterPanel}>
          <Text style={styles.filterLabel}>Category</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>{['ALL', ...categories].map(v => <Pressable key={v} onPress={() => setCategory(v)} style={[styles.chip, category === v && styles.chipActive]}><Text style={[styles.chipText, category === v && styles.chipTextActive]}>{v === 'ALL' ? 'All' : v}</Text></Pressable>)}</ScrollView>
          <Text style={styles.filterLabel}>Delivery Location</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>{['ALL', ...locations].map(v => <Pressable key={v} onPress={() => setLocation(v)} style={[styles.chip, location === v && styles.chipActive]}><Text style={[styles.chipText, location === v && styles.chipTextActive]}>{v === 'ALL' ? 'All' : v}</Text></Pressable>)}</ScrollView>
          <Text style={styles.filterLabel}>Status</Text>
          <View style={styles.chipRow}>{['ALL','New','Viewed','Quote Sent'].map(v => <Pressable key={v} onPress={() => setFilterStatus(v)} style={[styles.chip, filterStatus === v && styles.chipActive]}><Text style={[styles.chipText, filterStatus === v && styles.chipTextActive]}>{v === 'ALL' ? 'All' : v}</Text></Pressable>)}</View>
          <Pressable onPress={() => { setCategory('ALL'); setLocation('ALL'); setFilterStatus('ALL'); setSearch(''); }}><Text style={styles.clearFilters}>Clear all filters</Text></Pressable>
        </View>}
        </View>}
        ListEmptyComponent={loading ? <View style={styles.state}><ActivityIndicator size="large" color={PURPLE} /><Text style={styles.stateText}>Loading buyer requests...</Text></View>
          : error ? <View style={styles.state}><MaterialCommunityIcons name="cloud-alert-outline" size={34} color="#9099A5" /><Text style={styles.stateTitle}>Couldn't load buyer requests</Text><Text style={styles.stateText}>{error}</Text><Pressable style={styles.retry} onPress={() => void load()}><Text style={styles.retryText}>Try Again</Text></Pressable></View>
          : <View style={styles.state}><MaterialCommunityIcons name="file-search-outline" size={34} color="#9099A5" /><Text style={styles.stateTitle}>No buyer requests found</Text><Text style={styles.stateText}>Try changing your search or filters, or check back shortly.</Text></View>}
        renderItem={({ item: rfq }) => {
          const s = getStatus(rfq), tone = statusColor(s);
          const qty = Number(rfq.targetQuantity || rfq.items?.[0]?.quantity || 0);
          const unit = rfq.items?.[0]?.unit || 'pcs';
          const ownQuote = getQuote(rfq);
          const canSend = s !== 'Quote Sent' && rfq.status === 'OPEN';
          const imageUri = rfqImageUrl(rfq.sampleImageUrl);
          const unitQuotePrice = Number(ownQuote?.items?.[0]?.unitPrice || (qty > 0 ? Number(ownQuote?.totalAmount || 0) / qty : 0));

          return (
            <View key={rfq.id} style={styles.rfqCard}>
              <View style={styles.rfqRow}>
                {imageUri ? (
                  <Image source={{ uri: imageUri }} style={styles.rfqImage} resizeMode="contain" />
                ) : (
                  <View style={styles.rfqImagePlaceholder}>
                    <MaterialCommunityIcons name="tshirt-crew-outline" size={38} color="#A78ACD" />
                  </View>
                )}
                <View style={styles.rfqBody}>
                  <View style={styles.cardTop}>
                    <Text numberOfLines={1} style={styles.rfqCode}>{code(rfq.id)}</Text>
                    <View style={[styles.statusPillWrap, { backgroundColor: tone.bg }]}>
                      <Text numberOfLines={1} style={[styles.statusPillText, { color: tone.fg }]}>{s}</Text>
                    </View>
                  </View>
                  <Text numberOfLines={1} style={styles.rfqTitle}>{rfq.title || garment(rfq)}</Text>
                  {ownQuote ? (
                    <View style={styles.quoteSummaryRow}>
                      <Text numberOfLines={1} style={styles.quoteSummaryText}>Your Quote: <Text style={styles.quoteSummaryStrong}>{money(unitQuotePrice)} / pc</Text></Text>
                      <View style={styles.metaDivider} />
                      <Text numberOfLines={1} style={styles.quoteSummaryText}>Total: <Text style={styles.quoteSummaryStrong}>{money(ownQuote.totalAmount)}</Text></Text>
                    </View>
                  ) : (
                    <Text numberOfLines={1} style={styles.fabricLine}>Fabric: <Text style={styles.metaStrong}>{fabric(rfq)}</Text></Text>
                  )}
                  <View style={styles.metaRow}>
                    <View style={styles.metaItem}>
                      <MaterialCommunityIcons name="cube-outline" size={13} color="#6B7280" />
                      <Text numberOfLines={1} adjustsFontSizeToFit style={styles.metaText}>Qty: <Text style={styles.metaStrong}>{qty.toLocaleString('en-IN')} {unit}</Text></Text>
                    </View>
                    <View style={styles.metaDivider} />
                    <View style={styles.metaItem}>
                      <MaterialCommunityIcons name="calendar-month-outline" size={13} color="#6B7280" />
                      <Text numberOfLines={1} adjustsFontSizeToFit style={styles.metaText}>Delivery: <Text style={styles.metaStrong}>{date(rfq.targetDate)}</Text></Text>
                    </View>
                  </View>
                  <View style={[styles.cardFooter, !canSend && styles.cardFooterEnd]}>
                    {canSend && (
                      <Pressable style={styles.sendButton} onPress={() => openQuoteForm(rfq)}>
                        <MaterialCommunityIcons name="send" size={14} color="#FFFFFF" />
                        <Text numberOfLines={1} adjustsFontSizeToFit style={styles.sendText}>Send Quote</Text>
                      </Pressable>
                    )}
                    <Pressable style={[styles.detailsButton, !canSend && styles.detailsButtonRight]} onPress={() => void openDetails(rfq)}>
                      <Text numberOfLines={1} adjustsFontSizeToFit style={styles.detailsText}>View Details</Text>
                    </Pressable>
                  </View>
                </View>
              </View>
            </View>
          );
        }}
      />

            <AppBottomNav role="SUPPLIER" activeSection="requests" onNavigate={(section) => section === 'home' ? router.replace('/workspace?role=SUPPLIER' as any) : router.push({ pathname: '/supplier/[section]', params: { section } } as any)} />

      <Modal visible={!!selected} animationType="slide" presentationStyle="fullScreen" onRequestClose={() => { setSelected(null); setEditing(false); }}>
        {selected && (() => {
          const detailStatus = getStatus(selected);
          const detailTone = statusColor(detailStatus);
          const detailQty = Number(selected.targetQuantity || selected.items?.[0]?.quantity || 0);
          const detailUnit = selected.items?.[0]?.unit || 'pcs';
          const detailQuote = getQuote(selected);
          const detailUnitPrice = Number(detailQuote?.items?.[0]?.unitPrice || (detailQty > 0 ? Number(detailQuote?.totalAmount || 0) / detailQty : 0));
          const detailImg = rfqImageUrl(selected.sampleImageUrl);
          const estUnit = detailQuote ? detailUnitPrice : Number(selected.targetPrice || 0);
          const estTotal = detailQuote ? Number(detailQuote.totalAmount || 0) : estUnit * Math.max(1, detailQty);
          const specRows: [string, string][] = [
            ['Product Type', garment(selected)],
            ['Fabric', fabric(selected)],
            ['Quantity', `${detailQty.toLocaleString('en-IN')} ${detailUnit}`],
            ['Delivery Date', date(selected.targetDate)],
            ['Delivery Location', city(selected)],
            ['Sample Required', /sample\s*:\s*yes/i.test(selected.description || '') ? 'Yes' : 'As per RFQ'],
          ];

          return (
            <View style={styles.modalScreen}>
              <View style={[styles.detailTopBar, { paddingTop: Math.max(insets.top, 10) }]}>
                <Pressable accessibilityRole="button" accessibilityLabel="Back to Buyer Requests" style={styles.detailBackBtn} onPress={() => { setSelected(null); setEditing(false); }}>
                  <MaterialCommunityIcons name="chevron-left" size={28} color="#141824" />
                </Pressable>
                <Image source={{ uri: LOGO_URI }} style={styles.detailLogo} resizeMode="contain" />
                <View style={styles.headerRight}>
                  <Pressable style={styles.headerCircle} onPress={() => { setSelected(null); setEditing(false); router.push('/supplier/notifications' as any); }}>
                    <MaterialCommunityIcons name="bell-outline" size={20} color="#141824" />
                  </Pressable>
                  <Pressable style={styles.headerCircle} onPress={() => { setSelected(null); setEditing(false); router.push({ pathname: '/supplier/[section]', params: { section: 'business-profile' } } as any); }}>
                    <MaterialCommunityIcons name="account-outline" size={20} color={PURPLE} />
                  </Pressable>
                </View>
              </View>

              <ScrollView contentContainerStyle={styles.detailScrollContent} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
                <Text style={styles.detailPageTitle}>RFQ Details</Text>
                <Text style={styles.detailPageSub}>Complete details of the buyer's request for quotation.</Text>

                <View style={styles.detailSummaryCard}>
                  <View style={styles.detailSummaryRow}>
                    {detailImg ? (
                      <Image source={{ uri: detailImg }} style={styles.detailThumb} resizeMode="contain" />
                    ) : (
                      <View style={styles.detailThumbPlaceholder}>
                        <MaterialCommunityIcons name="tshirt-crew-outline" size={34} color="#A78ACD" />
                      </View>
                    )}
                    <View style={styles.detailSummaryBody}>
                      <View style={styles.cardTop}>
                        <Text numberOfLines={1} style={styles.rfqCode}>{code(selected.id)}</Text>
                        <View style={[styles.statusPillWrap, { backgroundColor: detailTone.bg }]}>
                          <Text numberOfLines={1} style={[styles.statusPillText, { color: detailTone.fg }]}>{detailStatus}</Text>
                        </View>
                      </View>
                      <Text numberOfLines={2} style={styles.detailItemTitle}>{selected.title || garment(selected)}</Text>
                      <View style={styles.detailBuyerRow}>
                        <Text numberOfLines={1} style={styles.detailBuyerText}>Buyer: <Text style={styles.detailBuyerStrong}>{selected.buyer?.name || 'Buyer'}</Text></Text>
                        <MaterialCommunityIcons name="check-decagram" size={15} color="#5B0EE8" />
                      </View>
                      <View style={styles.metaRow}>
                        <View style={styles.metaItem}>
                          <MaterialCommunityIcons name="cube-outline" size={13} color="#6B7280" />
                          <Text numberOfLines={1} adjustsFontSizeToFit style={styles.metaText}>Qty: <Text style={styles.metaStrong}>{detailQty.toLocaleString('en-IN')} {detailUnit}</Text></Text>
                        </View>
                        <View style={styles.metaDivider} />
                        <View style={styles.metaItem}>
                          <MaterialCommunityIcons name="calendar-month-outline" size={13} color="#6B7280" />
                          <Text numberOfLines={1} adjustsFontSizeToFit style={styles.metaText}>Delivery: <Text style={styles.metaStrong}>{date(selected.targetDate)}</Text></Text>
                        </View>
                      </View>
                    </View>
                  </View>
                </View>

                {editing ? (
                  <View style={styles.quoteCard}>
                    <Text style={styles.quoteTitle}>{detailQuote ? 'Revise Your Quote' : 'Send Your Quote'}</Text>
                    {selected.items?.length ? selected.items.map((line, index) => <View key={line.id || index} style={{ marginBottom: 10 }}><Text style={styles.fieldLabel}>{line.name || 'Product'} · {Number(line.quantity || 0).toLocaleString('en-IN')} pcs (₹ / pc) *</Text><TextInput value={linePrices[line.id || 'line-' + index] ?? price} onChangeText={value => setLinePrices(current => ({ ...current, [line.id || 'line-' + index]: value }))} keyboardType="decimal-pad" style={styles.fieldInput} placeholder="Enter unit price" /><Text style={styles.metricLabel}>{line.specifications || line.description || 'Product specifications'}</Text></View>) : <><Text style={styles.fieldLabel}>Price per Piece (₹) *</Text><TextInput value={price} onChangeText={setPrice} keyboardType="decimal-pad" style={styles.fieldInput} placeholder="Enter price" /></>}
                    <Text style={styles.fieldLabel}>Total Quotation Amount (₹)</Text><View style={styles.totalBox}><Text style={styles.totalText}>{money(selected.items?.length ? selected.items.reduce((sum, line, index) => sum + Number(line.quantity || 0) * Number(linePrices[line.id || 'line-' + index] || price || 0), 0) : Number(price || 0) * Math.max(1, Number(selected.targetQuantity || 1)))}</Text></View>
                    <Text style={styles.fieldLabel}>Delivery Time</Text><View style={styles.choiceRow}>{['15', '21', '30', '45'].map(v => <Pressable key={v} onPress={() => setDelivery(v)} style={[styles.choice, delivery === v && styles.choiceActive]}><Text style={[styles.choiceText, delivery === v && styles.choiceTextActive]}>{v} Days</Text></Pressable>)}</View>
                    <Text style={styles.fieldLabel}>Sample Cost (₹)</Text><TextInput value={sampleCost} onChangeText={setSampleCost} keyboardType="decimal-pad" style={styles.fieldInput} placeholder="0" />
                    <Text style={styles.fieldLabel}>Payment Terms</Text>
                    {['50% Advance, 50% on QC Pass', '30% Advance, 70% before Dispatch', '100% Secure Payment on PO', 'Net 30 Days'].map(v => <Pressable key={v} onPress={() => setTerms(v)} style={[styles.termChoice, terms === v && styles.choiceActive]}><MaterialCommunityIcons name={terms === v ? 'radiobox-marked' : 'radiobox-blank'} size={18} color={terms === v ? PURPLE : '#87919D'} /><Text style={[styles.choiceText, terms === v && styles.choiceTextActive]}>{v}</Text></Pressable>)}
                    <Text style={styles.fieldLabel}>Note (Optional)</Text><TextInput value={note} onChangeText={setNote} multiline style={[styles.fieldInput, { minHeight: 76, textAlignVertical: 'top' }]} placeholder="Additional details for buyer..." />
                    <Pressable style={[styles.submitButton, saving && { opacity: 0.6 }]} onPress={() => void submitQuote()} disabled={saving}>{saving ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.submitText}>{detailQuote ? 'Update & Submit Quote' : 'Submit Quote'}</Text>}</Pressable>
                    <Pressable onPress={() => setEditing(false)} style={styles.cancelButton}><Text style={styles.cancelText}>Back to RFQ Details</Text></Pressable>
                  </View>
                ) : (
                  <>
                    <View style={styles.detailQuoteCard}>
                      <View style={styles.detailSectionHeader}>
                        <MaterialCommunityIcons name="clipboard-text-outline" size={18} color={PURPLE} />
                        <Text style={styles.detailSectionTitle}>Quote Summary</Text>
                      </View>
                      <View style={styles.detailQuoteGrid}>
                        <View style={styles.detailQuoteCol}>
                          <View style={styles.detailQuoteIconCircle}>
                            <MaterialCommunityIcons name="currency-inr" size={18} color={PURPLE} />
                          </View>
                          <View style={styles.detailQuoteColText}>
                            <Text numberOfLines={1} style={styles.detailQuoteAmount}>{estUnit > 0 ? `${money(estUnit)} / pc` : 'Open'}</Text>
                            <Text numberOfLines={1} style={styles.detailQuoteLabel}>{detailQuote ? 'Your Quoted Price' : 'Your Target Price'}</Text>
                          </View>
                        </View>
                        <View style={styles.detailQuoteDivider} />
                        <View style={styles.detailQuoteCol}>
                          <View style={styles.detailQuoteIconCircle}>
                            <MaterialCommunityIcons name="database-outline" size={18} color={PURPLE} />
                          </View>
                          <View style={styles.detailQuoteColText}>
                            <Text numberOfLines={1} style={styles.detailQuoteAmount}>{estTotal > 0 ? money(estTotal) : 'Pending'}</Text>
                            <Text numberOfLines={1} style={styles.detailQuoteLabel}>{detailQuote ? 'Total Quoted' : 'Total (Estimated)'}</Text>
                          </View>
                        </View>
                      </View>
                    </View>

                    <View style={styles.detailSectionCard}>
                      <View style={styles.detailSectionHeader}>
                        <MaterialCommunityIcons name="file-document-outline" size={18} color={PURPLE} />
                        <Text style={styles.detailSectionTitle}>RFQ Description</Text>
                      </View>
                      <Text style={styles.detailDescriptionText}>
                        {selected.description || 'Please share your best quote with lead time, sample cost, and production details.'}
                      </Text>
                    </View>

                    <View style={styles.detailSectionCard}>
                      <View style={styles.detailSectionHeader}>
                        <MaterialCommunityIcons name="cube-outline" size={18} color={PURPLE} />
                        <Text style={styles.detailSectionTitle}>Product Specifications</Text>
                      </View>
                      {specRows.map(([label, value], idx) => (
                        <View key={label} style={[styles.specRow, idx === specRows.length - 1 && !selected.items?.length && styles.specRowLast]}>
                          <Text style={styles.specLabel}>{label}</Text>
                          <Text style={styles.specColon}>:</Text>
                          <Text style={styles.specValue}>{value}</Text>
                        </View>
                      ))}
                      {selected.items?.length ? selected.items.map((line, index) => (
                        <View key={line.id || index} style={styles.lineItemBox}>
                          <Text style={styles.lineItemTitle}>{line.name || 'Item'} · {Number(line.quantity || 0).toLocaleString('en-IN')} {line.unit || 'pcs'}</Text>
                          <Text style={styles.lineItemSpec}>{line.specifications || line.description || 'Standard buyer specifications'}</Text>
                        </View>
                      )) : null}
                    </View>

                    <View style={styles.detailSectionCard}>
                      <View style={styles.detailSectionHeader}>
                        <MaterialCommunityIcons name="image-outline" size={18} color={PURPLE} />
                        <Text style={styles.detailSectionTitle}>Reference Images (Buyer Sample)</Text>
                      </View>
                      {detailImg ? (
                        <View style={styles.refImagesRow}>
                          <Image source={{ uri: detailImg }} style={styles.refImageThumb} resizeMode="contain" />
                        </View>
                      ) : (
                        <Text style={styles.refEmptyText}>No sample image uploaded by the buyer for this RFQ.</Text>
                      )}
                    </View>
                  </>
                )}
              </ScrollView>

              {!editing && (
                <View style={[styles.detailStickyBar, { paddingBottom: Math.max(insets.bottom, 12) }]}>
                  {selected.status === 'OPEN' && (
                    <Pressable style={styles.detailStickyOutline} onPress={() => openQuoteForm(selected)}>
                      <MaterialCommunityIcons name="send-outline" size={16} color={PURPLE} />
                      <Text style={styles.detailStickyOutlineText}>{detailQuote ? 'Revise Quote' : 'Send Quote'}</Text>
                    </Pressable>
                  )}
                  <Pressable style={styles.detailStickyPrimary} onPress={() => { setSelected(null); setEditing(false); router.push({ pathname: '/supplier/[section]', params: { section: 'chat' } } as any); }}>
                    <MaterialCommunityIcons name="message-text-outline" size={16} color="#FFFFFF" />
                    <Text style={styles.detailStickyPrimaryText}>Chat with Buyer</Text>
                  </Pressable>
                </View>
              )}
            </View>
          );
        })()}
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen:{flex:1,backgroundColor:'#F7F7FA'},
  fullFill:{position:'absolute',top:0,left:0,width:'100%',height:'100%'},
  header:{minHeight:58,backgroundColor:ui.surface,borderBottomWidth:1,borderBottomColor:ui.border,paddingHorizontal:14,paddingBottom:5,flexDirection:'row',alignItems:'center',gap:12},
  headerButton:{width:38,height:42,alignItems:'center',justifyContent:'center'},logo:{width:142,height:34,flex:1},headerRight:{flexDirection:'row',gap:9},headerCircle:{width:38,height:38,borderRadius:19,backgroundColor:'#F5F0FF',alignItems:'center',justifyContent:'center'},
  list:{flex:1},
  content:{paddingHorizontal:14,paddingTop:10,paddingBottom:22,flexGrow:1},
  heroBanner:{marginHorizontal:-14,marginTop:-10,minHeight:162,overflow:'hidden',marginBottom:12,backgroundColor:'#FFFFFF'},
  heroBannerBg:{width:'100%',height:'100%'},
  heroBannerInner:{paddingHorizontal:16,paddingTop:12,paddingBottom:18,justifyContent:'flex-start'},
  heroBannerCopy:{maxWidth:'55%',zIndex:1},
  title:{fontSize:22,fontWeight:'800',color:'#0F1523',letterSpacing:-0.4},
  subtitle:{fontSize:13,color:'#4B5563',marginTop:5,lineHeight:18.5},
  tabsScroll:{marginBottom:10},
  tabs:{alignItems:'center',gap:8,paddingVertical:2},
  tab:{paddingHorizontal:14,paddingVertical:7.5,borderRadius:999,backgroundColor:'#FFFFFF',borderWidth:1,borderColor:'#E5E7EB'},
  tabActive:{backgroundColor:'#EFE7FF',borderColor:'#D5C2FA'},
  tabText:{fontSize:12.5,fontWeight:'600',color:'#1F2937'},
  tabTextActive:{color:PURPLE,fontWeight:'700'},
  searchRow:{flexDirection:'row',gap:9,marginBottom:12},
  searchBox:{height:44,flex:1,backgroundColor:ui.surface,borderWidth:1,borderColor:'#E3E5EC',borderRadius:999,paddingHorizontal:14,flexDirection:'row',alignItems:'center',gap:8},
  searchInput:{flex:1,fontSize:13,color:'#141824'},
  filterButton:{width:46,height:44,borderRadius:14,backgroundColor:ui.surface,borderWidth:1,borderColor:'#E3E5EC',alignItems:'center',justifyContent:'center'},
  filterButtonActive:{backgroundColor:PURPLE,borderColor:PURPLE},
  filterPanel:{backgroundColor:ui.surface,borderWidth:1,borderColor:ui.border,borderRadius:16,padding:13,gap:9,marginBottom:12},
  filterLabel:{fontSize:13,fontWeight:'700',color:'#5D6877',marginTop:4},
  chipRow:{flexDirection:'row',flexWrap:'wrap',gap:7},
  chip:{paddingHorizontal:11,paddingVertical:8,borderRadius:20,backgroundColor:'#F3F4F6'},
  chipActive:{backgroundColor:ui.accentSoft},
  chipText:{fontSize:13,color:'#566171'},
  chipTextActive:{color:PURPLE,fontWeight:'700'},
  clearFilters:{color:PURPLE,fontSize:13,fontWeight:'700',alignSelf:'flex-end',paddingTop:4},
  rfqCard:{backgroundColor:ui.surface,borderWidth:1,borderColor:'#ECEAF2',borderRadius:18,padding:12,marginBottom:12,shadowColor:'#2E1A5B',shadowOpacity:0.06,shadowRadius:10,shadowOffset:{width:0,height:3},elevation:2},
  rfqRow:{flexDirection:'row',alignItems:'center',gap:12},
  rfqImage:{width:106,height:124,borderRadius:12,backgroundColor:'#F2F3F7',overflow:'hidden',flexShrink:0},
  rfqImagePlaceholder:{width:106,height:124,borderRadius:12,backgroundColor:'#F2F3F7',alignItems:'center',justifyContent:'center',flexShrink:0},
  rfqBody:{flex:1,minWidth:0,justifyContent:'space-between',gap:4},
  cardTop:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:6},
  rfqCode:{fontSize:13,fontWeight:'800',color:PURPLE,flexShrink:1},
  statusPillWrap:{borderRadius:999,paddingHorizontal:11,paddingVertical:4,flexShrink:0},
  statusPill:{overflow:'hidden',borderRadius:999,paddingHorizontal:10,paddingVertical:4,fontSize:11.5,fontWeight:'700'},
  statusPillText:{fontSize:11.5,fontWeight:'700'},
  rfqTitle:{fontSize:16,fontWeight:'800',color:'#141824'},
  quoteSummaryRow:{flexDirection:'row',alignItems:'center',gap:6,flexWrap:'nowrap'},
  quoteSummaryText:{fontSize:11.5,color:'#4B5563',flexShrink:1},
  quoteSummaryStrong:{fontWeight:'700',color:PURPLE},
  fabricLine:{fontSize:11.5,color:'#6B7280'},
  metaRow:{flexDirection:'row',alignItems:'center',flexWrap:'nowrap',gap:5,paddingVertical:2},
  metaItem:{flexDirection:'row',alignItems:'center',gap:3,flexShrink:1,minWidth:0},
  metaDivider:{width:1,height:11,backgroundColor:'#E5E7EB'},
  metaText:{fontSize:11,color:'#4B5563',flexShrink:1},
  metaStrong:{fontWeight:'700',color:'#141824'},
  cardFooter:{flexDirection:'row',alignItems:'center',gap:8,marginTop:5},
  cardFooterEnd:{justifyContent:'flex-end'},
  sendButton:{flex:1,minHeight:36,backgroundColor:'#5B0EE8',borderRadius:999,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:5,paddingHorizontal:8},
  sendText:{fontSize:12,fontWeight:'700',color:'#FFFFFF'},
  detailsButton:{flex:1,minHeight:36,borderWidth:1.2,borderColor:'#6317E8',backgroundColor:'#FFFFFF',borderRadius:999,alignItems:'center',justifyContent:'center',paddingHorizontal:10},
  detailsButtonRight:{flex:0,minWidth:114,paddingHorizontal:16},
  detailsText:{fontSize:12,fontWeight:'700',color:PURPLE},
    state:{minHeight:230,alignItems:'center',justifyContent:'center',padding:25,gap:10},stateText:{fontSize:13,color:'#737D8B',textAlign:'center',lineHeight:20},stateTitle:{fontSize:17,fontWeight: '700',color:ui.ink},retry:{paddingHorizontal:22,paddingVertical:11,backgroundColor:PURPLE,borderRadius:12,marginTop:5},retryText:{color:ui.surface,fontWeight: '700'},
  drawer:{position:'absolute',zIndex:10,top:80,bottom:0,left:0,width:'68%',backgroundColor:ui.surface,padding:16,elevation: 0},drawerItem:{paddingVertical:15,paddingHorizontal:14,borderRadius:14},drawerActive:{backgroundColor:PURPLE},drawerText:{fontSize:16,fontWeight:'700',color:'#586372'},
  modalScreen:{flex:1,backgroundColor:'#F7F7FA'},
  detailTopBar:{minHeight:58,backgroundColor:'#FFFFFF',borderBottomWidth:1,borderBottomColor:'#ECEAF2',paddingHorizontal:14,paddingBottom:8,flexDirection:'row',alignItems:'center',gap:10},
  detailBackBtn:{width:36,height:36,alignItems:'center',justifyContent:'center'},
  detailLogo:{width:142,height:34,flex:1},
  detailScrollContent:{paddingHorizontal:14,paddingTop:14,paddingBottom:28,width:'100%',maxWidth:840,alignSelf:'center'},
  detailPageTitle:{fontSize:22,fontWeight:'800',color:'#111625',letterSpacing:-0.4},
  detailPageSub:{fontSize:12.5,color:'#4B5563',marginTop:3,marginBottom:12},
  detailSummaryCard:{backgroundColor:'#FFFFFF',borderWidth:1,borderColor:'#ECEAF2',borderRadius:18,padding:12,marginBottom:12,shadowColor:'#2E1A5B',shadowOpacity:0.05,shadowRadius:8,shadowOffset:{width:0,height:2},elevation:2},
  detailSummaryRow:{flexDirection:'row',alignItems:'center',gap:12},
  detailThumb:{width:92,height:104,borderRadius:12,backgroundColor:'#F2F3F7',flexShrink:0},
  detailThumbPlaceholder:{width:92,height:104,borderRadius:12,backgroundColor:'#F2F3F7',alignItems:'center',justifyContent:'center',flexShrink:0},
  detailSummaryBody:{flex:1,minWidth:0,gap:4},
  detailItemTitle:{fontSize:16.5,fontWeight:'800',color:'#141824'},
  detailBuyerRow:{flexDirection:'row',alignItems:'center',gap:5},
  detailBuyerText:{fontSize:12.5,color:'#4B5563',flexShrink:1},
  detailBuyerStrong:{fontWeight:'700',color:'#141824'},
  detailQuoteCard:{backgroundColor:'#F8F4FF',borderWidth:1,borderColor:'#E7DBFF',borderRadius:18,padding:14,marginBottom:12},
  detailSectionHeader:{flexDirection:'row',alignItems:'center',gap:8,marginBottom:10},
  detailSectionTitle:{fontSize:15,fontWeight:'800',color:'#111625'},
  detailQuoteGrid:{flexDirection:'row',alignItems:'center'},
  detailQuoteCol:{flex:1,flexDirection:'row',alignItems:'center',gap:10},
  detailQuoteIconCircle:{width:36,height:36,borderRadius:18,backgroundColor:'#EFE5FF',alignItems:'center',justifyContent:'center',flexShrink:0},
  detailQuoteColText:{flex:1,minWidth:0},
  detailQuoteAmount:{fontSize:15.5,fontWeight:'800',color:'#5B0EE8'},
  detailQuoteLabel:{fontSize:11,color:'#4B5563',marginTop:1},
  detailQuoteDivider:{width:1,height:34,backgroundColor:'#E2D7FA',marginHorizontal:10},
  detailSectionCard:{backgroundColor:'#FFFFFF',borderWidth:1,borderColor:'#ECEAF2',borderRadius:18,padding:14,marginBottom:12,shadowColor:'#2E1A5B',shadowOpacity:0.04,shadowRadius:8,shadowOffset:{width:0,height:2},elevation:1},
  detailDescriptionText:{fontSize:13,lineHeight:19.5,color:'#374151'},
  specRow:{flexDirection:'row',alignItems:'center',paddingVertical:8,borderBottomWidth:1,borderBottomColor:'#F1F2F6'},
  specRowLast:{borderBottomWidth:0,paddingBottom:2},
  specLabel:{width:128,fontSize:12.5,color:'#4B5563'},
  specColon:{width:14,fontSize:12.5,color:'#6B7280'},
  specValue:{flex:1,fontSize:12.5,fontWeight:'700',color:'#141824'},
  lineItemBox:{marginTop:10,padding:10,borderRadius:12,backgroundColor:'#F9FAFB',borderWidth:1,borderColor:'#ECEEF2'},
  lineItemTitle:{fontSize:12.5,fontWeight:'800',color:'#141824'},
  lineItemSpec:{fontSize:12,color:'#4B5563',marginTop:3,lineHeight:17},
  refImagesRow:{flexDirection:'row',flexWrap:'wrap',gap:10},
  refImageThumb:{width:84,height:84,borderRadius:12,backgroundColor:'#F2F3F7'},
  refEmptyText:{fontSize:12.5,color:'#6B7280'},
  detailStickyBar:{flexDirection:'row',alignItems:'center',gap:10,backgroundColor:'#FFFFFF',borderTopWidth:1,borderTopColor:'#ECEAF2',paddingHorizontal:14,paddingTop:10},
  detailStickyOutline:{flex:1,minHeight:42,borderRadius:999,borderWidth:1.2,borderColor:'#6317E8',backgroundColor:'#FFFFFF',flexDirection:'row',alignItems:'center',justifyContent:'center',gap:6},
  detailStickyOutlineText:{fontSize:13,fontWeight:'700',color:PURPLE},
  detailStickyPrimary:{flex:1,minHeight:42,borderRadius:999,backgroundColor:'#5B0EE8',flexDirection:'row',alignItems:'center',justifyContent:'center',gap:6},
  detailStickyPrimaryText:{fontSize:13,fontWeight:'700',color:'#FFFFFF'},
  quoteCard:{borderWidth:1,borderColor:'#E3D8F8',borderRadius:18,padding:16,marginTop:2,marginBottom:20,backgroundColor:'#FFFFFF'},quoteTop:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',marginBottom:17},quoteTitle:{fontSize:18,fontWeight: '700',color:ui.ink},quoteSent:{fontSize:13,color:'#16845A',fontWeight: '700',marginTop:5},revise:{flexDirection:'row',alignItems:'center',gap:4},reviseText:{fontSize:14,fontWeight: '700',color:PURPLE},quoteGrid:{flexDirection:'row',flexWrap:'wrap',gap:10,marginBottom:15},quoteMetric:{width:'48%',minHeight:90,backgroundColor:ui.surface,borderWidth:1,borderColor:ui.border,borderRadius:15,padding:13,justifyContent:'center'},metricLabel:{fontSize: 13,color:'#7A8592'},metricValue:{fontSize:19,fontWeight: '700',color:ui.ink,marginTop:6},termsText:{fontSize:14,color:'#303846',marginTop:6,lineHeight:21},
  fieldLabel:{fontSize:13,fontWeight: '700',color:'#394352',marginTop:14,marginBottom:7},fieldInput:{minHeight:49,borderWidth:1,borderColor:'#DDE1E7',borderRadius:12,paddingHorizontal:13,fontSize:15,color:ui.ink,backgroundColor:ui.surface},totalBox:{minHeight:48,backgroundColor:'#F4F1FA',borderRadius:13,justifyContent:'center',paddingHorizontal:13},totalText:{fontSize:16,fontWeight: '700',color:PURPLE},choiceRow:{flexDirection:'row',gap:8},choice:{flex:1,borderWidth:1,borderColor:'#E0E3E8',borderRadius:12,paddingVertical:12,alignItems:'center'},choiceActive:{borderColor:PURPLE,backgroundColor:'#F4EEFF'},choiceText:{fontSize: 13,color:'#536071'},choiceTextActive:{color:PURPLE,fontWeight: '700'},termChoice:{flexDirection:'row',alignItems:'center',gap:9,padding:11,borderWidth:1,borderColor:ui.border,borderRadius:12,marginBottom:7},submitButton:{minHeight:51,backgroundColor:PURPLE,borderRadius:14,alignItems:'center',justifyContent:'center',marginTop:18},submitText:{fontSize:15,fontWeight: '700',color:ui.surface},cancelButton:{alignItems:'center',padding:13},cancelText:{color:'#6C7786',fontWeight: '700'},
});