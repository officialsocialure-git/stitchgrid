import { ui } from '@/theme/ui';
import { DetailSkeleton } from '@/components/Skeleton';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as SecureStore from 'expo-secure-store';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { apiGet, API_BASE_URL } from '@/services/api';
import { AppHeader } from '@/components/layout/AppHeader';
import { useRealtimeRefresh } from '@/hooks/useRealtimeRefresh';

const PURPLE = ui.accent;
type Quote = {
  id: string; supplierOrgId: string; totalAmount: number | string; currency?: string; status: string;
  leadTimeDays?: number; sampleCost?: number | string | null; sampleLeadDays?: number | null;
  moq?: number | null; terms?: string | null; validityUntil?: string | null;
  items?: { id?: string; rfqItemId?: string; description?: string; quantity?: number; unitPrice?: number | string }[];
};
type Rfq = {
  id: string; buyerOrgId?: string; title: string; description?: string | null; sampleImageUrl?: string | null;
  garmentType?: string | null; fabricSpec?: string | null; targetPrice?: number | string | null;
  targetQuantity?: number; targetDate?: string | null; status: string;
  buyer?: { id?: string; name?: string; city?: string | null; country?: string | null };
  items?: { id?: string; name?: string; description?: string | null; specifications?: string | null; quantity?: number; unit?: string }[];
  quotations?: Quote[];
};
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
const imageUrl = (value?: string | null) => !value ? '' : /^https?:\/\//i.test(value) ? value : `${API_BASE_URL.replace(/\/api\/?$/, '')}${value.startsWith('/') ? '' : '/'}${value}`;

const parseSpecificationText = (value?: string | null) => {
  if (!value) return [] as { label: string; value: string }[];
  let text = String(value).replace(/\\n/g, '\n').trim();
  const result: { label: string; value: string }[] = [];

  // Some RFQs store variant selections as JSON inside the description text.
  const jsonStart = text.indexOf('{');
  if (jsonStart >= 0) {
    let depth = 0;
    let inString = false;
    let escaped = false;
    let jsonEnd = -1;
    for (let i = jsonStart; i < text.length; i += 1) {
      const char = text[i];
      if (inString) {
        if (escaped) escaped = false;
        else if (char === '\\\\') escaped = true;
        else if (char === '"') inString = false;
      } else if (char === '"') inString = true;
      else if (char === '{') depth += 1;
      else if (char === '}') {
        depth -= 1;
        if (depth === 0) { jsonEnd = i; break; }
      }
    }
    if (jsonEnd > jsonStart) {
      try {
        const parsed = JSON.parse(text.slice(jsonStart, jsonEnd + 1));
        const lines = Array.isArray(parsed?.lines) ? parsed.lines : [];
        const variants = lines.map((line: any) => {
          const attrs = line?.attributes && typeof line.attributes === 'object'
            ? Object.entries(line.attributes).map(([key, val]) => `${key}: ${String(val)}`).join(' · ')
            : '';
          const qty = line?.quantity != null ? `Qty: ${line.quantity}` : '';
          return [attrs, qty].filter(Boolean).join('  |  ');
        }).filter(Boolean);
        if (variants.length) result.push({ label: 'Selected variants', value: variants.join('\n') });
        text = `${text.slice(0, jsonStart)} ${text.slice(jsonEnd + 1)}`.trim();
      } catch {
        // Keep malformed source text visible as readable text instead of hiding RFQ data.
      }
    }
  }

  text.split(/[\n·]+/).map(part => part.trim()).filter(Boolean).forEach((part, index) => {
    const separator = part.indexOf(':');
    if (separator > 0) result.push({ label: part.slice(0, separator).trim(), value: part.slice(separator + 1).trim() });
    else if (part) result.push({ label: index === 0 ? 'Additional details' : 'Description', value: part });
  });
  return result.filter(item => item.value.length > 0);
};

const parseRfqDescription = (value?: string | null) => {
  if (!value) return [] as { label: string; value: string }[];
  return value
    .replace(/\\n/g, '\n')
    .split(/[\n·]+/)
    .map(part => part.trim())
    .filter(Boolean)
    .map((part, index) => {
      const separator = part.indexOf(':');
      return separator > 0
        ? { label: part.slice(0, separator).trim(), value: part.slice(separator + 1).trim() }
        : { label: index === 0 ? 'Additional details' : 'Details', value: part };
    })
    .filter(item => item.value.length > 0);
};

export default function SupplierOfferDetailsScreen() {
  const { rfqId } = useLocalSearchParams<{ rfqId?: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [rfq, setRfq] = useState<Rfq | null>(null);
  const [orgId, setOrgId] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async (quiet = false) => {
    if (!rfqId) { setError('RFQ reference is missing.'); setLoading(false); return; }
    if (!quiet) setLoading(true);
    setError('');
    try {
      const raw = await SecureStore.getItemAsync('sg_membership');
      if (!raw) throw new Error('Supplier session not found. Please sign in again.');
      const member = JSON.parse(raw);
      const id = member?.organizationId || member?.organization?.id;
      if (member?.role !== 'SUPPLIER' || !id) throw new Error('Active supplier membership not found.');
      setOrgId(id);
      const data = await apiGet<Rfq>(`/rfqs/${encodeURIComponent(Array.isArray(rfqId) ? rfqId[0] : rfqId)}`);
      setRfq(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load RFQ details.');
    } finally { setLoading(false); }
  }, [rfqId]);

  useEffect(() => { void load(); }, [load]);
  useRealtimeRefresh(load, ['rfq:created', 'rfq:updated', 'rfq:cart-submitted', 'quotation:created', 'quotation:updated']);

  const quote = useMemo(() => rfq?.quotations?.find(item => item.supplierOrgId === orgId) || null, [rfq, orgId]);
  const qty = Number(rfq?.targetQuantity || rfq?.items?.reduce((sum, item) => sum + Number(item.quantity || 0), 0) || 0);
  const unitPrice = Number(quote?.items?.[0]?.unitPrice || (qty ? Number(quote?.totalAmount || 0) / qty : 0));
  const isExpired = !!quote?.validityUntil && new Date(quote.validityUntil).getTime() < Date.now() && quote.status !== 'ACCEPTED';
  const status = quote?.status === 'ACCEPTED' ? 'Awarded to You'
    : quote?.status === 'REJECTED' ? 'Not Selected'
    : quote?.status === 'WITHDRAWN' ? 'Withdrawn'
    : isExpired ? 'Expired'
    : quote?.status?.replaceAll('_', ' ') || 'Submitted';
  const isAwarded = quote?.status === 'ACCEPTED';
  const canRevise = !!quote && rfq?.status === 'OPEN' && quote.status !== 'ACCEPTED' && quote.status !== 'REJECTED' && quote.status !== 'WITHDRAWN';

  const goToOrders = () => router.push({ pathname: '/supplier/[section]', params: { section: 'orders' } } as any);
  const reviseQuote = () => router.push({ pathname: '/supplier/[section]', params: { section: 'requests', quoteRfqId: rfq?.id || '' } } as any);
  const chatBuyer = async () => {
    try {
      const conversations = await apiGet<{ id: string; buyerOrgId: string; supplierOrgId: string }[]>('/conversations');
      const match = conversations.find(item => item.buyerOrgId === rfq?.buyerOrgId && item.supplierOrgId === orgId);
      router.push({ pathname: '/supplier/[section]', params: { section: 'chat', ...(match ? { conversationId: match.id } : {}) } } as any);
    } catch {
      router.push({ pathname: '/supplier/[section]', params: { section: 'chat' } } as any);
    }
  };

  const image = imageUrl(rfq?.sampleImageUrl);
  const specifications = (rfq?.items || []).map(item => ({
    name: item.name || 'Product',
    details: parseSpecificationText([item.specifications, item.description].filter(Boolean).join('\\n')),
  }));

  return (
    <View style={styles.screen}>
      <AppHeader role="SUPPLIER" activeSection="offers" isBack onBack={() => router.back()} />
      {loading ? <ScrollView contentContainerStyle={styles.content}><DetailSkeleton /></ScrollView>
      : error || !rfq ? <View style={styles.state}><MaterialCommunityIcons name="alert-circle-outline" size={34} color="#A0A8B2"/><Text style={styles.stateTitle}>Couldn't load RFQ details</Text><Text style={styles.muted}>{error || 'RFQ not found.'}</Text><Pressable style={styles.retry} onPress={() => void load()}><Text style={styles.retryText}>Try Again</Text></Pressable></View>
      : <>
        <ScrollView contentContainerStyle={[styles.content,{paddingBottom:22+insets.bottom}]} showsVerticalScrollIndicator={false}>
          <View style={styles.pageIntro}><Text style={styles.pageTitle}>RFQ Details</Text><Text style={styles.pageSubtitle}>Complete details of the buyer’s request for quotation.</Text></View>

          <View style={styles.rfqCard}>
            {image ? <Image source={{uri:image}} style={styles.sampleImage} resizeMode="contain"/> : <View style={styles.samplePlaceholder}><MaterialCommunityIcons name="tshirt-crew-outline" size={46} color="#A78ACD"/></View>}
            <View style={styles.rfqInfo}>
              <View style={styles.rfqTop}><Text style={styles.rfqCode}>{code(rfq.id)}</Text><Text style={[styles.status,{backgroundColor:isAwarded?'#DDF8E5':quote?.status==='REJECTED'?'#FDE6E6':'#FFF0C5',color:isAwarded?'#07952D':quote?.status==='REJECTED'?'#C52222':'#A85A00'}]}>{status}</Text></View>
              <Text style={styles.productTitle}>{rfq.title}</Text>
              <Text style={styles.buyer}>Buyer: <Text style={styles.buyerStrong}>{rfq.buyer?.name || 'Buyer'}</Text></Text>
              <View style={styles.metaRow}><View style={styles.metaItem}><MaterialCommunityIcons name="cube-outline" size={18} color="#40536C"/><Text style={styles.metaText}>Qty: <Text style={styles.metaStrong}>{qty.toLocaleString('en-IN')} {rfq.items?.[0]?.unit || 'pcs'}</Text></Text></View><View style={styles.metaItem}><MaterialCommunityIcons name="calendar-month-outline" size={18} color="#40536C"/><Text style={styles.metaText}>Delivery: <Text style={styles.metaStrong}>{dateLabel(rfq.targetDate)}</Text></Text></View></View>
            </View>
          </View>

          <View style={styles.quoteSummary}>
            <View style={styles.sectionHeader}><MaterialCommunityIcons name="clipboard-text-outline" size={22} color={PURPLE}/><Text style={styles.sectionTitle}>Quote Summary</Text></View>
            <View style={styles.summaryBody}>
              <View style={styles.summaryMetric}><View style={styles.metricIcon}><MaterialCommunityIcons name="currency-inr" size={24} color={PURPLE}/></View><View><Text style={styles.metricValue}>{quote ? money(unitPrice,quote.currency) : money(rfq.targetPrice)}</Text><Text style={styles.metricLabel}>{quote ? 'Your Quoted Price' : 'Buyer Target Price'}</Text></View></View>
              <View style={styles.summaryDivider}/>
              <View style={styles.summaryMetric}><View style={styles.metricIcon}><MaterialCommunityIcons name="database-outline" size={24} color={PURPLE}/></View><View><Text style={styles.metricValue}>{quote ? money(quote.totalAmount,quote.currency) : money(Number(rfq.targetPrice || 0) * qty)}</Text><Text style={styles.metricLabel}>{quote ? 'Your Total Quote' : 'Total (Estimated)'}</Text></View></View>
            </View>
          </View>

          {!!rfq.description && <View style={styles.sectionCard}>
            <View style={styles.sectionHeader}><MaterialCommunityIcons name="file-document-outline" size={22} color={PURPLE}/><Text style={styles.sectionTitle}>RFQ Description</Text></View>
            <View style={styles.descriptionDetails}>
              {parseRfqDescription(rfq.description).map((item, index) => (
                <View key={`${item.label}-${index}`} style={styles.descriptionRow}>
                  <View style={styles.descriptionIcon}><MaterialCommunityIcons name={/payment/i.test(item.label) ? 'credit-card-outline' : /contact|phone/i.test(item.label) ? 'account-outline' : /location|address/i.test(item.label) ? 'map-marker-outline' : 'text-box-outline'} size={18} color={PURPLE}/></View>
                  <View style={styles.descriptionCopy}>
                    <Text style={styles.descriptionLabel}>{item.label}</Text>
                    <Text style={styles.descriptionValue}>{item.value}</Text>
                  </View>
                </View>
              ))}
            </View>
          </View>}

          <View style={styles.sectionCard}>
            <View style={styles.sectionHeader}><MaterialCommunityIcons name="package-variant-closed" size={22} color={PURPLE}/><Text style={styles.sectionTitle}>Product Specifications</Text></View>
            <View style={styles.specRow}><Text style={styles.specLabel}>Product Type</Text><Text style={styles.specValue}>{rfq.garmentType || rfq.items?.[0]?.name || rfq.title}</Text></View>
            <View style={styles.specRow}><Text style={styles.specLabel}>Fabric</Text><Text style={styles.specValue}>{rfq.fabricSpec || 'Not specified'}</Text></View>
            <View style={styles.specRow}><Text style={styles.specLabel}>Quantity</Text><Text style={styles.specValue}>{qty.toLocaleString('en-IN')} {rfq.items?.[0]?.unit || 'pcs'}</Text></View>
            {specifications.map((item,index)=>(
              <View key={`${item.name}-${index}`} style={styles.specificationGroup}>
                <Text style={styles.specificationGroupTitle}>{item.name}</Text>
                {item.details.length ? item.details.map((detail, detailIndex) => (
                  <View key={`${detail.label}-${detailIndex}`} style={styles.specificationDetail}>
                    <Text style={styles.specificationDetailLabel}>{detail.label}</Text>
                    <Text style={styles.specificationDetailValue}>{detail.value}</Text>
                  </View>
                )) : <Text style={styles.specificationDetailValue}>Not specified</Text>}
              </View>
            ))}
            <View style={styles.specRow}><Text style={styles.specLabel}>Target Delivery</Text><Text style={styles.specValue}>{dateLabel(rfq.targetDate)}</Text></View>
          </View>

          <View style={styles.sectionCard}>
            <View style={styles.sectionHeader}><MaterialCommunityIcons name="image-multiple-outline" size={22} color={PURPLE}/><Text style={styles.sectionTitle}>Reference Images (Buyer Sample)</Text></View>
            {image ? <Image source={{uri:image}} style={styles.referenceImage} resizeMode="contain"/> : <View style={styles.noImage}><MaterialCommunityIcons name="image-off-outline" size={25} color="#98A2B3"/><Text style={styles.muted}>Buyer has not uploaded a sample image.</Text></View>}
          </View>

          {!!quote && <View style={styles.sectionCard}>
            <View style={styles.sectionHeader}><MaterialCommunityIcons name="file-document-check-outline" size={22} color={PURPLE}/><Text style={styles.sectionTitle}>Your Submitted Quotation</Text></View>
            <View style={styles.specRow}><Text style={styles.specLabel}>Bulk Production</Text><Text style={styles.specValue}>{quote.leadTimeDays || '—'} Days</Text></View>
            <View style={styles.specRow}><Text style={styles.specLabel}>Pre-Prod Sample</Text><Text style={styles.specValue}>{quote.sampleLeadDays || '—'} Days</Text></View>
            <View style={styles.specRow}><Text style={styles.specLabel}>Payment Terms</Text><Text style={styles.specValue}>{quote.terms || 'Not specified'}</Text></View>
            <View style={styles.specRow}><Text style={styles.specLabel}>Minimum Order</Text><Text style={styles.specValue}>{quote.moq ? Number(quote.moq).toLocaleString('en-IN')+' pcs' : 'Not specified'}</Text></View>
            <View style={styles.specRow}><Text style={styles.specLabel}>Sample Cost</Text><Text style={styles.specValue}>{money(quote.sampleCost,quote.currency)}</Text></View>
          </View>}
        </ScrollView>
        <View style={[styles.footer,{paddingBottom:Math.max(insets.bottom,12)}]}>
          {isAwarded
            ? <Pressable style={styles.primaryButton} onPress={goToOrders}><MaterialCommunityIcons name="archive-check-outline" size={20} color="#FFFFFF"/><Text style={styles.primaryText}>Go to Orders</Text></Pressable>
            : canRevise
              ? <Pressable style={styles.outlineButton} onPress={reviseQuote}><MaterialCommunityIcons name="send-outline" size={20} color={PURPLE}/><Text style={styles.outlineText}>Revise Quote</Text></Pressable>
              : <Pressable style={styles.outlineButton} onPress={() => router.back()}><MaterialCommunityIcons name="arrow-left" size={20} color={PURPLE}/><Text style={styles.outlineText}>Back to My Offers</Text></Pressable>}
          <Pressable style={styles.primaryButton} onPress={chatBuyer}><MaterialCommunityIcons name="message-text-outline" size={20} color="#FFFFFF"/><Text style={styles.primaryText}>Chat with Buyer</Text></Pressable>
        </View>
      </>}
    </View>
  );
}

const styles = StyleSheet.create({
  screen:{flex:1,backgroundColor:'#F8F7FC'},
  content:{paddingHorizontal:16,paddingTop:14,gap:13},
  pageIntro:{paddingHorizontal:3,marginBottom:2},
  pageTitle:{fontSize:27,fontWeight:'900',color:'#11172E'},
  pageSubtitle:{fontSize:14,color:'#34445E',marginTop:4,lineHeight:20},
  rfqCard:{backgroundColor:'#FFFFFF',borderRadius:20,padding:12,borderWidth:1,borderColor:'#EFECF5',flexDirection:'row',gap:12,shadowColor:'#35205C',shadowOpacity:.06,shadowRadius:9,elevation:2},
  sampleImage:{width:116,height:148,borderRadius:15,backgroundColor:'#F0EFF6'},
  samplePlaceholder:{width:116,height:148,borderRadius:15,backgroundColor:'#F0EFF6',alignItems:'center',justifyContent:'center'},
  rfqInfo:{flex:1,minWidth:0,justifyContent:'space-between',gap:7},
  rfqTop:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:4},
  rfqCode:{fontSize:15,fontWeight:'900',color:PURPLE,flex:1},
  status:{fontSize:10,fontWeight:'900',paddingHorizontal:9,paddingVertical:6,borderRadius:20,overflow:'hidden'},
  productTitle:{fontSize:18,fontWeight:'900',color:'#101828'},
  buyer:{fontSize:13,color:'#34445E'},
  buyerStrong:{fontWeight:'900',color:'#111827'},
  metaRow:{flexDirection:'row',justifyContent:'space-between',gap:5,flexWrap:'wrap'},
  metaItem:{flexDirection:'row',alignItems:'center',gap:4,flexShrink:1},
  metaText:{fontSize:10.5,color:'#475467'},
  metaStrong:{fontWeight:'900',color:'#101828'},
  quoteSummary:{backgroundColor:'#F0E8FF',borderRadius:18,overflow:'hidden',borderWidth:1,borderColor:'#E6D9FF'},
  sectionHeader:{minHeight:47,flexDirection:'row',alignItems:'center',gap:10,paddingHorizontal:15},
  sectionTitle:{fontSize:17,fontWeight:'900',color:'#11172E'},
  summaryBody:{backgroundColor:'#FFFFFF',padding:14,flexDirection:'row',alignItems:'center',justifyContent:'space-around',gap:10},
  summaryMetric:{flex:1,flexDirection:'row',alignItems:'center',gap:9},
  metricIcon:{width:42,height:42,borderRadius:22,backgroundColor:'#F1E8FF',alignItems:'center',justifyContent:'center'},
  metricValue:{fontSize:17,fontWeight:'900',color:PURPLE},
  metricLabel:{fontSize:11.5,color:'#34445E',marginTop:3},
  summaryDivider:{width:1,height:46,backgroundColor:'#D6C5F8'},
  sectionCard:{backgroundColor:'#FFFFFF',borderRadius:18,padding:13,borderWidth:1,borderColor:'#EFECF5',shadowColor:'#35205C',shadowOpacity:.05,shadowRadius:8,elevation:1},
  descriptionDetails:{paddingHorizontal:12,paddingBottom:5,gap:10},
  descriptionRow:{flexDirection:'row',alignItems:'flex-start',gap:10,padding:11,borderRadius:12,backgroundColor:'#FAF8FE',borderWidth:1,borderColor:'#F0EAF8'},
  descriptionIcon:{width:34,height:34,borderRadius:10,backgroundColor:'#F0E7FF',alignItems:'center',justifyContent:'center'},
  descriptionCopy:{flex:1,minWidth:0,gap:3},
  descriptionLabel:{fontSize:11,fontWeight:'800',color:'#786A91',textTransform:'uppercase',letterSpacing:.45},
  descriptionValue:{fontSize:13.5,color:'#172033',lineHeight:20,fontWeight:'600'},
  specRow:{minHeight:36,borderBottomWidth:1,borderBottomColor:'#E9E3F2',flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:10,paddingHorizontal:8},
  specLabel:{fontSize:12.5,color:'#34445E',flex:1},
  specValue:{fontSize:12.5,fontWeight:'800',color:'#101828',flex:1.2,textAlign:'left',flexWrap:'wrap'},
  specificationGroup:{paddingVertical:10,paddingHorizontal:9,borderBottomWidth:1,borderBottomColor:'#E9E3F2',gap:7},
  specificationGroupTitle:{fontSize:13,fontWeight:'900',color:'#24113F'},
  specificationDetail:{backgroundColor:'#FAF8FE',borderRadius:10,paddingHorizontal:10,paddingVertical:8,gap:3},
  specificationDetailLabel:{fontSize:10.5,fontWeight:'800',color:'#786A91',textTransform:'uppercase',letterSpacing:.35},
  specificationDetailValue:{fontSize:12.5,fontWeight:'600',color:'#273244',lineHeight:19,flexShrink:1},
  referenceImage:{width:'100%',height:190,borderRadius:14,backgroundColor:'#F1F0F6'},
  noImage:{minHeight:95,alignItems:'center',justifyContent:'center',gap:8},
  footer:{flexDirection:'row',gap:9,paddingHorizontal:14,paddingTop:11,backgroundColor:'#FFFFFF',borderTopWidth:1,borderTopColor:'#EAE5F2'},
  outlineButton:{flex:1,minHeight:52,borderRadius:25,borderWidth:1.5,borderColor:PURPLE,alignItems:'center',justifyContent:'center',flexDirection:'row',gap:7,paddingHorizontal:8},
  outlineText:{fontSize:13,fontWeight:'900',color:PURPLE},
  primaryButton:{flex:1,minHeight:52,borderRadius:25,backgroundColor:'#5900E8',alignItems:'center',justifyContent:'center',flexDirection:'row',gap:7,paddingHorizontal:8},
  primaryText:{fontSize:13,fontWeight:'900',color:'#FFFFFF'},
  state:{flex:1,alignItems:'center',justifyContent:'center',padding:26,gap:12},
  stateTitle:{fontSize:18,fontWeight:'900',color:'#172033'},
  muted:{fontSize:13,color:'#667085',textAlign:'center',lineHeight:20},
  retry:{backgroundColor:PURPLE,borderRadius:12,paddingHorizontal:20,paddingVertical:11},
  retryText:{fontSize:13,fontWeight:'800',color:'#FFFFFF'},
});
