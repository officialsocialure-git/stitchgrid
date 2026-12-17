import { ui } from '@/theme/ui';
import { ListSkeleton } from '@/components/Skeleton';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Image, ImageBackground, Platform, Pressable, RefreshControl, StyleSheet, Text, TextInput, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as SecureStore from 'expo-secure-store';
import { useRouter } from 'expo-router';
import { apiGet, API_BASE_URL } from '@/services/api';
import { AppHeader } from '@/components/layout/AppHeader';
import { AppBottomNav } from '@/components/navigation/AppBottomNav';
import { useRealtimeRefresh } from '@/hooks/useRealtimeRefresh';

const PURPLE = ui.accent;
const HERO = { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797488615/stitchgrid/static/mobile/requests-quote-hero-8B115CA9.jpg" };

type Quote = {
  id: string; supplierOrgId: string; totalAmount: number | string; currency?: string;
  leadTimeDays?: number; sampleCost?: number | string | null; sampleLeadDays?: number | null;
  moq?: number | null; terms?: string | null; status: string; validityUntil?: string | null; updatedAt?: string;
  items?: { id?: string; description?: string; quantity?: number; unitPrice?: number | string }[];
};
type Rfq = {
  id: string; title: string; status: string; targetQuantity?: number; targetDate?: string | null;
  targetPrice?: number | string | null; sampleImageUrl?: string | null; quotations?: Quote[];
};
type OfferRow = { rfq: Rfq; quote: Quote; status: 'Pending' | 'Accepted' | 'Rejected' | 'Expired' };
const FILTERS = ['All', 'Pending', 'Accepted', 'Rejected'] as const;

const money = (value: number | string | null | undefined, currency = 'INR') => {
  const amount = Number(value || 0);
  try { return new Intl.NumberFormat('en-IN', { style: 'currency', currency, maximumFractionDigits: 0 }).format(amount); }
  catch { return '₹' + amount.toLocaleString('en-IN'); }
};
const dateLabel = (value?: string | null) => {
  if (!value) return 'Not specified';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Not specified' : date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};
const code = (id: string) => `RFQ #RFQ-${String(id || '').slice(-4).toUpperCase()}`;
const imageUrl = (value?: string | null) => !value ? '' : /^https?:\/\//i.test(value) ? value : `${API_BASE_URL.replace('/api', '')}${value.startsWith('/') ? '' : '/'}${value}`;

export default function SupplierMyOffersScreen() {
  const router = useRouter();
  const [rows, setRows] = useState<OfferRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('All');
  const [search, setSearch] = useState('');

  const load = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    setError('');
    try {
      const raw = await SecureStore.getItemAsync('sg_membership');
      if (!raw) throw new Error('Supplier session not found. Please sign in again.');
      let member: any = null;
      try { member = JSON.parse(raw); } catch { throw new Error('Invalid supplier session. Please sign in again.'); }
      const id = member?.organizationId || member?.organization?.id;
      if (member?.role !== 'SUPPLIER' || !id) throw new Error('Active supplier membership not found. Please sign in again.');
      const rawData = await apiGet<Rfq[] | { data?: Rfq[] }>(`/rfqs?organizationId=${encodeURIComponent(id)}`);
      const data: Rfq[] = Array.isArray(rawData) ? rawData : Array.isArray((rawData as any)?.data) ? (rawData as any).data : [];
      const now = Date.now();
      const next: OfferRow[] = data.flatMap((rfq: Rfq) => {
        const quote = (rfq.quotations || []).find(item => item.supplierOrgId === id);
        if (!quote) return [];
        const expired = !!quote.validityUntil && new Date(quote.validityUntil).getTime() < now && quote.status !== 'ACCEPTED';
        const status: OfferRow['status'] = expired ? 'Expired'
          : quote.status === 'ACCEPTED' ? 'Accepted'
          : quote.status === 'REJECTED' || rfq.status === 'AWARDED' ? 'Rejected'
          : 'Pending';
        return [{ rfq, quote, status }];
      });
      next.sort((a,b) => new Date(b.quote.updatedAt || b.rfq.targetDate || 0).getTime() - new Date(a.quote.updatedAt || a.rfq.targetDate || 0).getTime());
      setRows(next);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load your offers.');
    } finally { setLoading(false); setRefreshing(false); }
  }, []);

  useEffect(() => { void load(); }, [load]);
  useRealtimeRefresh(load, ['rfq:created', 'rfq:updated', 'quotation:created', 'quotation:updated', 'order:created']);

  const counts = useMemo(() => ({
    All: rows.length,
    Pending: rows.filter(x => x.status === 'Pending').length,
    Accepted: rows.filter(x => x.status === 'Accepted').length,
    Rejected: rows.filter(x => x.status === 'Rejected').length,
    Expired: rows.filter(x => x.status === 'Expired').length,
  }), [rows]);
  const visible = useMemo(() => rows.filter(row => {
    if (filter !== 'All' && row.status !== filter) return false;
    const q = search.trim().toLowerCase();
    return !q || [code(row.rfq.id), row.rfq.id, row.rfq.title].some(v => String(v || '').toLowerCase().includes(q));
  }), [rows, filter, search]);

  const openDetails = (rfqId: string) => router.push({ pathname: '/supplier/[section]', params: { section: 'offer-details', rfqId } } as any);
  const openRevise = (rfqId: string) => router.push({ pathname: '/supplier/[section]', params: { section: 'requests', quoteRfqId: rfqId } } as any);
  const navigate = (section: string) => section === 'home'
    ? router.replace('/workspace?role=SUPPLIER' as any)
    : router.push({ pathname: '/supplier/[section]', params: { section } } as any);

  const statusStyle = (status: OfferRow['status']) => status === 'Accepted'
    ? { bg: '#E8F6EF', fg: '#008F55' }
    : status === 'Rejected' ? { bg: '#FDE6E6', fg: '#C52222' }
    : status === 'Expired' ? { bg: '#E9DCCB', fg: '#5C5852' }
    : { bg: '#FFF0C5', fg: '#A85A00' };

  return (
    <View style={styles.screen}>
      <AppHeader role="SUPPLIER" activeSection="offers" />
      <FlatList
        style={styles.list}
        data={loading || error ? [] : visible}
        keyExtractor={(item, index) => item.quote?.id || item.rfq?.id || String(index)}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        windowSize={7}
        initialNumToRender={6}
        maxToRenderPerBatch={6}
        updateCellsBatchingPeriod={50}
        removeClippedSubviews={Platform.OS === 'android'}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(true); }} tintColor={PURPLE} />}
        ListHeaderComponent={<View>
          <ImageBackground source={HERO} style={styles.hero} imageStyle={styles.heroBg} resizeMode="cover">
            <View style={styles.heroInner}>
              <View style={styles.heroCopy}>
                <Text style={styles.heroTitle}>My Offers (Quotes)</Text>
                <Text style={styles.heroSubtitle}>Track and manage all the quotes you have submitted to buyers.</Text>
              </View>
            </View>
          </ImageBackground>
          <View style={styles.filterRow}>
            {FILTERS.map(item => <Pressable key={item} onPress={() => setFilter(item)} style={[styles.filterPill, filter === item && styles.filterActive]}>
              <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.filterText, filter === item && styles.filterTextActive]}>{item} ({counts[item]})</Text>
            </Pressable>)}
          </View>
          <View style={styles.searchRow}>
            <View style={styles.searchBox}>
              <MaterialCommunityIcons name="magnify" size={20} color="#5C5852"/>
              <TextInput value={search} onChangeText={setSearch} placeholder="Search by RFQ ID or product..." placeholderTextColor="#6E685F" style={styles.searchInput}/>
              {search.length > 0 && <Pressable onPress={() => setSearch('')}><MaterialCommunityIcons name="close-circle" size={18} color="#8F877D"/></Pressable>}
            </View>
            <Pressable style={styles.filterButton} onPress={() => { setFilter('All'); setSearch(''); }}><MaterialCommunityIcons name="tune-variant" size={20} color="#3F3D39"/></Pressable>
          </View>
        </View>}
        renderItem={({ item }) => {
          const tone = statusStyle(item.status);
          const qty = Number(item.rfq.targetQuantity || item.quote.items?.[0]?.quantity || 0);
          const unitPrice = Number(item.quote.items?.[0]?.unitPrice || (qty ? Number(item.quote.totalAmount) / qty : 0));
          const canRevise = item.rfq.status === 'OPEN' && item.quote.status !== 'ACCEPTED' && item.quote.status !== 'REJECTED' && item.status !== 'Expired';
          return <View style={styles.card}>
            <View style={styles.cardRow}>
              {imageUrl(item.rfq.sampleImageUrl) ? <Image source={{ uri: imageUrl(item.rfq.sampleImageUrl) }} style={styles.productImage} resizeMode="contain"/> : <View style={styles.imagePlaceholder}><MaterialCommunityIcons name="tshirt-crew-outline" size={38} color="#D68B0E"/></View>}
              <View style={styles.cardInfo}>
                <View style={styles.cardTop}><Text numberOfLines={1} style={styles.rfqCode}>{code(item.rfq.id)}</Text><View style={[styles.statusBadge,{backgroundColor:tone.bg}]}><Text numberOfLines={1} style={[styles.statusText,{color:tone.fg}]}>{item.status}</Text></View></View>
                <Text numberOfLines={1} style={styles.productTitle}>{item.rfq.title}</Text>
                <View style={styles.quoteSummaryRow}>
                  <Text numberOfLines={1} adjustsFontSizeToFit style={styles.quoteLine}>Your Quote: <Text style={styles.quoteStrong}>{money(unitPrice,item.quote.currency)} / pc</Text></Text>
                  <View style={styles.metaDivider} />
                  <Text numberOfLines={1} adjustsFontSizeToFit style={styles.quoteLine}>Total: <Text style={styles.quoteStrong}>{money(item.quote.totalAmount,item.quote.currency)}</Text></Text>
                </View>
                <View style={styles.metaRow}>
                  <View style={styles.metaItem}>
                    <MaterialCommunityIcons name="cube-outline" size={13} color="#5C5852" />
                    <Text numberOfLines={1} adjustsFontSizeToFit style={styles.metaText}>Qty: <Text style={styles.metaStrong}>{qty.toLocaleString('en-IN')} pcs</Text></Text>
                  </View>
                  <View style={styles.metaDivider} />
                  <View style={styles.metaItem}>
                    <MaterialCommunityIcons name="calendar-month-outline" size={13} color="#5C5852" />
                    <Text numberOfLines={1} adjustsFontSizeToFit style={styles.metaText}>Delivery: <Text style={styles.metaStrong}>{dateLabel(item.rfq.targetDate)}</Text></Text>
                  </View>
                </View>
                <View style={[styles.cardActions, !canRevise && styles.cardActionsEnd]}>
                  {canRevise && <Pressable style={styles.sendButton} onPress={() => openRevise(item.rfq.id)}><MaterialCommunityIcons name="send" size={14} color="#FFFFFF"/><Text numberOfLines={1} adjustsFontSizeToFit style={styles.sendText}>Revise Quote</Text></Pressable>}
                  <Pressable style={[styles.detailsButton, !canRevise && styles.detailsRight]} onPress={() => openDetails(item.rfq.id)}><Text numberOfLines={1} adjustsFontSizeToFit style={styles.detailsText}>View Details</Text></Pressable>
                </View>
              </View>
            </View>
          </View>;
        }}
        ListEmptyComponent={loading ? <ListSkeleton count={3} variant="stacked" />
          : error ? <View style={styles.state}><MaterialCommunityIcons name="cloud-alert-outline" size={34} color="#6E685F"/><Text style={styles.stateTitle}>Couldn't load My Offers</Text><Text style={styles.muted}>{error}</Text><Pressable onPress={() => void load()} style={styles.retry}><Text style={styles.retryText}>Try Again</Text></Pressable></View>
          : <View style={styles.state}><MaterialCommunityIcons name="file-document-outline" size={38} color="#8F877D"/><Text style={styles.stateTitle}>{rows.length ? 'No matching offers' : 'No offers submitted yet'}</Text><Text style={styles.muted}>{rows.length ? 'Try another status or search term.' : 'Your submitted quotations for Buyer Requests will appear here.'}</Text></View>}
      />
      <AppBottomNav role="SUPPLIER" activeSection="offers" onNavigate={navigate}/>
    </View>
  );
}

const styles = StyleSheet.create({
  screen:{flex:1,backgroundColor:'#FDFCF8'},
  list:{flex:1},
  content:{paddingHorizontal:14,paddingTop:10,paddingBottom:22,flexGrow:1},
  hero:{marginHorizontal:-14,marginTop:-10,minHeight:158,overflow:'hidden',marginBottom:12,backgroundColor:'#FFFFFF'},
  heroBg:{width:'100%',height:'100%'},
  heroInner:{paddingHorizontal:16,paddingTop:14,paddingBottom:16,justifyContent:'flex-start'},
  heroCopy:{maxWidth:'56%',zIndex:1},
  heroTitle:{fontSize:22,fontWeight:'800',color:'#17181C',letterSpacing:-0.4},
  heroSubtitle:{fontSize:13,color:'#3F3D39',marginTop:5,lineHeight:18.5},
  filterRow:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:7,marginBottom:12},
  filterPill:{flex:1,minHeight:36,paddingHorizontal:6,borderRadius:999,backgroundColor:'#FFFFFF',borderWidth:1,borderColor:'#E9DCCB',alignItems:'center',justifyContent:'center'},
  filterActive:{backgroundColor:'#FDFCF8',borderColor:'#FDFCF8'},
  filterText:{fontSize:12,fontWeight:'700',color:'#17181C'},
  filterTextActive:{color:PURPLE,fontWeight:'700'},
  searchRow:{flexDirection:'row',gap:9,marginBottom:12},
  searchBox:{height:44,flex:1,backgroundColor:ui.surface,borderWidth:1,borderColor:'#E9DCCB',borderRadius:999,paddingHorizontal:14,flexDirection:'row',alignItems:'center',gap:8},
  searchInput:{flex:1,fontSize:13,color:'#17181C'},
  filterButton:{width:46,height:44,borderRadius:14,backgroundColor:ui.surface,borderWidth:1,borderColor:'#E9DCCB',alignItems:'center',justifyContent:'center'},
  card:{backgroundColor:ui.surface,borderWidth:1,borderColor:'#E9DCCB',borderRadius:18,padding:12,marginBottom:12,shadowColor:'#17181C',shadowOpacity:0.06,shadowRadius:10,shadowOffset:{width:0,height:3},elevation:2},
  cardRow:{flexDirection:'row',alignItems:'center',gap:12},
  productImage:{width:106,height:124,borderRadius:12,backgroundColor:'#FDFCF8',overflow:'hidden',flexShrink:0},
  imagePlaceholder:{width:106,height:124,borderRadius:12,backgroundColor:'#FDFCF8',alignItems:'center',justifyContent:'center',flexShrink:0},
  cardInfo:{flex:1,minWidth:0,justifyContent:'space-between',gap:4},
  cardTop:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:6},
  rfqCode:{fontSize:13,fontWeight:'800',color:PURPLE,flexShrink:1},
  statusBadge:{paddingHorizontal:11,paddingVertical:4,borderRadius:999,flexShrink:0},
  statusText:{fontSize:11.5,fontWeight:'700'},
  productTitle:{fontSize:16,fontWeight:'800',color:'#17181C'},
  quoteSummaryRow:{flexDirection:'row',alignItems:'center',gap:6,flexWrap:'nowrap'},
  quoteLine:{fontSize:11.5,color:'#3F3D39',flexShrink:1},
  quoteStrong:{fontWeight:'700',color:PURPLE},
  metaRow:{flexDirection:'row',alignItems:'center',flexWrap:'nowrap',gap:5,paddingVertical:2},
  metaItem:{flexDirection:'row',alignItems:'center',gap:3,flexShrink:1,minWidth:0},
  metaDivider:{width:1,height:11,backgroundColor:'#E9DCCB'},
  metaText:{fontSize:11,color:'#3F3D39',flexShrink:1},
  metaStrong:{fontWeight:'700',color:'#17181C'},
  cardActions:{flexDirection:'row',alignItems:'center',gap:8,marginTop:5},
  cardActionsEnd:{justifyContent:'flex-end'},
  sendButton:{flex:1,minHeight:36,backgroundColor:'#D68B0E',borderRadius:999,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:5,paddingHorizontal:8},
  sendText:{fontSize:12,fontWeight:'700',color:'#FFFFFF'},
  detailsButton:{flex:1,minHeight:36,borderWidth:1.2,borderColor:'#D68B0E',backgroundColor:'#FFFFFF',borderRadius:999,alignItems:'center',justifyContent:'center',paddingHorizontal:10},
  detailsRight:{flex:0,minWidth:114,paddingHorizontal:16},
  detailsText:{fontSize:12,fontWeight:'700',color:PURPLE},
  state:{minHeight:220,alignItems:'center',justifyContent:'center',padding:24,gap:11},
  stateTitle:{fontSize:17,fontWeight:'900',color:'#17181C'},
  muted:{fontSize:13,color:'#5C5852',textAlign:'center',lineHeight:20},
  retry:{backgroundColor:PURPLE,borderRadius:12,paddingHorizontal:20,paddingVertical:11},
  retryText:{fontSize:13,fontWeight:'800',color:'#FFFFFF'},
});
