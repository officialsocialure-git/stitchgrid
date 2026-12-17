import { ui } from '@/theme/ui';
import { ListSkeleton } from '@/components/Skeleton';

import { AppBottomNav } from '@/components/navigation/AppBottomNav';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator, Alert, FlatList, Image, Modal, Platform, Pressable, RefreshControl,
  ScrollView, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import * as SecureStore from 'expo-secure-store';
import { apiGet, apiPost, apiRequest, API_BASE_URL } from '@/services/api';
import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { LinearGradient } from 'expo-linear-gradient';
import CreateRfqModal from '@/features/buyer/sourcing/CreateRfqModal';
import { AppHeader } from '@/components/layout/AppHeader';
import { useRealtimeRefresh } from '@/hooks/useRealtimeRefresh';

const PURPLE = ui.accent;
const HERO_APPAREL_IMG = { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797488613/stitchgrid/static/mobile/requests-hero-apparel-3DCBA2D4.png" };

type Rfq = {
  id: string; title: string; status: string; targetQuantity: number;
  targetDate?: string | null; createdAt?: string; garmentType?: string;
  fabricSpec?: string; description?: string; targetPrice?: number; sampleImageUrl?: string | null; isPublic?: boolean;
  items?: { id?: string; name?: string; quantity?: number; unit?: string; description?: string }[];
  quotations?: { id: string; status: string; totalAmount?: number; supplier?: { name?: string } }[];
};

const STATUSES = [
  { label: 'All Status', value: 'ALL' },
  { label: 'Quotes Received', value: 'QUOTES_RECEIVED' },
  { label: 'Open (0 Quotes)', value: 'OPEN' },
  { label: 'Awarded', value: 'AWARDED' },
  { label: 'Closed / Completed', value: 'CLOSED' },
  { label: 'Draft', value: 'DRAFT' },
];
const SORTS = [
  { label: 'Newest First', value: 'NEWEST' },
  { label: 'Oldest First', value: 'OLDEST' },
  { label: 'Quantity (High to Low)', value: 'QTY_DESC' },
  { label: 'Quantity (Low to High)', value: 'QTY_ASC' },
];

function formatDate(value?: string | null) {
  if (!value) return 'Flexible';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Flexible';
  return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}
function rfqCode(id: string) { return `RFQ #RFQ-${String(id || '').slice(-4).toUpperCase()}`; }
function statusOf(rfq: Rfq) {
  const count = rfq.quotations?.length || 0;
  if (rfq.status === 'AWARDED') return 'Awarded';
  if (rfq.status === 'OPEN' && count > 0) return 'Quotes Received';
  if (rfq.status === 'OPEN') return 'Open';
  if (rfq.status === 'DRAFT') return 'Draft';
  if (['CLOSED', 'COMPLETED', 'CANCELLED', 'EXPIRED'].includes(String(rfq.status || '').toUpperCase())) return 'Closed';
  return rfq.status || 'Unknown';
}

export default function BuyerRequestsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [rfqs, setRfqs] = useState<Rfq[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('ALL');
  const [sort, setSort] = useState('NEWEST');
  const [picker, setPicker] = useState<'filters' | null>(null);
  const [selected, setSelected] = useState<Rfq | null>(null);
  const [menuId, setMenuId] = useState<string | null>(null);
  const [postModalVisible, setPostModalVisible] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [headerHeight, setHeaderHeight] = useState(0);
  const [bottomNavHeight, setBottomNavHeight] = useState(0);
  const [bannerUrl, setBannerUrl] = useState<string | null>(null);
  const [bannerUploading, setBannerUploading] = useState(false);

  const load = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    setError('');
    try {
      const raw = await SecureStore.getItemAsync('sg_membership');
      const member = raw ? JSON.parse(raw) : null;
      const orgId = member?.organizationId || member?.organization?.id;
      if (!orgId) throw new Error('Buyer organization membership was not found. Please sign in again.');
      const data = await apiGet<Rfq[]>(`/rfqs?organizationId=${encodeURIComponent(orgId)}`);
      setRfqs(Array.isArray(data) ? data : []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load your requests.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useRealtimeRefresh(load, ['rfq:created', 'rfq:updated', 'rfq:cart-submitted', 'quotation:created', 'quotation:updated']);

  useEffect(() => {
    let active = true;
    const loadBanner = async () => {
      try {
        const raw = await SecureStore.getItemAsync('sg_membership');
        const member = raw ? JSON.parse(raw) : null;
        const orgId = member?.organizationId || member?.organization?.id;
        if (!orgId) return;
        const media = await apiGet<any[]>(`/business-gallery?organizationId=${encodeURIComponent(orgId)}`);
        const cover = Array.isArray(media) ? media.find(item => item.mediaType === 'COVER_PHOTO') : null;
        if (active && cover?.url) setBannerUrl(cover.url);
      } catch {
        // The page remains usable with its default lavender banner if no cover is saved yet.
      }
    };
    void loadBanner();
    return () => { active = false; };
  }, []);

  const chooseBannerImage = async () => {
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        Alert.alert('Permission required', 'Allow photo library access to upload your My Requests banner.');
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [16, 6],
        quality: 0.82,
      });
      if (result.canceled || !result.assets?.[0]) return;
      const asset = result.assets[0];
      if (asset.fileSize && asset.fileSize > 10 * 1024 * 1024) {
        Alert.alert('Image too large', 'Please select a banner image smaller than 10 MB.');
        return;
      }

      setBannerUploading(true);
      const raw = await SecureStore.getItemAsync('sg_membership');
      const member = raw ? JSON.parse(raw) : null;
      const orgId = member?.organizationId || member?.organization?.id;
      if (!orgId) throw new Error('Buyer organization membership was not found. Please sign in again.');

      const base64 = await FileSystem.readAsStringAsync(asset.uri, { encoding: FileSystem.EncodingType.Base64 });
      const mimeType = asset.mimeType || 'image/jpeg';
      if (!['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'].includes(mimeType)) {
        throw new Error('Please use a JPG, PNG, WEBP or HEIC banner image.');
      }
      const extension = mimeType === 'image/png' ? 'png' : mimeType === 'image/webp' ? 'webp' : mimeType === 'image/heic' ? 'heic' : mimeType === 'image/heif' ? 'heif' : 'jpg';
      const filename = asset.fileName || `my-requests-banner-${Date.now()}.${extension}`;
      const uploaded = await apiPost<{ url: string }>('/upload', {
        filename,
        data: `data:${mimeType};base64,${base64}`,
        label: 'COVER_PHOTO',
      }, 90000);
      const savedUrl = uploaded.url.startsWith('http')
        ? uploaded.url
        : `${API_BASE_URL.replace('/api', '')}${uploaded.url.startsWith('/') ? '' : '/'}${uploaded.url}`;

      await apiPost('/business-gallery', {
        organizationId: orgId,
        mediaType: 'COVER_PHOTO',
        url: savedUrl,
        fileName: filename,
      }, 45000);
      setBannerUrl(savedUrl);
      Alert.alert('Banner updated', 'Your My Requests banner has been saved.');
    } catch (e) {
      Alert.alert('Banner upload failed', e instanceof Error ? e.message : 'Please try again.');
    } finally {
      setBannerUploading(false);
    }
  };

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rfqs.filter(r => {
      const searchableValues = [r.id, r.title, r.garmentType, r.description, ...(r.items || []).map(item => item.name), ...(r.quotations || []).map(quote => quote.supplier?.name)];
      const matches = !q || searchableValues.some(v => String(v || '').toLowerCase().includes(q));
      if (!matches) return false;
      const count = r.quotations?.length || 0;
      if (status === 'QUOTES_RECEIVED') return r.status === 'OPEN' && count > 0;
      if (status === 'OPEN') return r.status === 'OPEN' && count === 0;
      if (status === 'AWARDED' || status === 'DRAFT') return r.status === status;
      if (status === 'CLOSED') return ['CLOSED', 'COMPLETED', 'CANCELLED', 'EXPIRED'].includes(String(r.status || '').toUpperCase());
      return true;
    }).sort((a,b) => {
      if (sort === 'OLDEST') return new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime();
      if (sort === 'QTY_DESC') return (b.targetQuantity || 0) - (a.targetQuantity || 0);
      if (sort === 'QTY_ASC') return (a.targetQuantity || 0) - (b.targetQuantity || 0);
      return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
    });
  }, [rfqs, search, status, sort]);

  const deleteRfq = (rfq: Rfq) => {
    Alert.alert('Delete request?', `Are you sure you want to delete "${rfq.title}"? This cannot be undone.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: async () => {
        try {
          await apiRequest(`/rfqs/${encodeURIComponent(rfq.id)}`, { method: 'DELETE' });
          setRfqs(prev => prev.filter(item => item.id !== rfq.id));
          setMenuId(null);
          if (selected?.id === rfq.id) setSelected(null);
        } catch (e) { Alert.alert('Unable to delete', e instanceof Error ? e.message : 'Please try again.'); }
      }},
    ]);
  };

  const navigate = (section: string) => {
    if (section === 'home') router.replace('/workspace?role=BUYER' as any);
    else router.replace({ pathname: '/buyer/[section]', params: { section } } as any);
  };

  return (
    <View style={styles.screen}>
      <LinearGradient
        colors={['#FDFCF8', '#FDFCF8', '#FDFCF8']}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 1 }}
        style={styles.fullFill}
      />
      <AppHeader
        role="BUYER"
        activeSection="requests"
        onLayout={event => setHeaderHeight(event.nativeEvent.layout.height)}
      />

      <FlatList
        data={loading || error ? [] : visible}
        keyExtractor={rfq => rfq.id}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        windowSize={7}
        initialNumToRender={6}
        maxToRenderPerBatch={6}
        updateCellsBatchingPeriod={50}
        removeClippedSubviews={Platform.OS === 'android'}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(true); }} tintColor={PURPLE} />}
        ListHeaderComponent={<>
        <View style={[styles.bannerHero, bannerUrl ? styles.bannerHeroWithImage : null]}>
          {bannerUrl ? <Image source={{ uri: bannerUrl }} style={[styles.fullFill, styles.bannerBackgroundImage]} resizeMode="cover" /> : null}
          {bannerUrl ? (
            <LinearGradient
              colors={['rgba(253, 252, 248,0.95)', 'rgba(253, 252, 248,0.78)', 'rgba(253, 252, 248,0.2)'] as const}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.fullFill}
            />
          ) : null}
          <View style={styles.bannerRow}>
            <View style={styles.bannerHeroContent}>
              <Text style={styles.pageTitle} numberOfLines={1} adjustsFontSizeToFit>My Requests (RFQs)</Text>
              <Text style={styles.subtitle}>Create RFQs, compare supplier quotes and place orders.</Text>
              <Pressable style={styles.postButton} onPress={() => setPostModalVisible(true)}>
                <MaterialCommunityIcons name="plus-circle" size={20} color="#FFFFFF" />
                <Text style={styles.postButtonText}>Post New RFQ</Text>
              </Pressable>
            </View>
            <View style={styles.bannerVisualCol}>
              {!bannerUrl ? (
                <Image source={HERO_APPAREL_IMG} style={styles.heroApparelImage} resizeMode="contain" />
              ) : null}
              <Pressable style={styles.bannerUploadButton} onPress={() => void chooseBannerImage()} disabled={bannerUploading} accessibilityRole="button" accessibilityLabel="Upload or change banner image">
                {bannerUploading ? <ActivityIndicator size="small" color={PURPLE} /> : <MaterialCommunityIcons name="image-edit-outline" size={14} color={PURPLE} />}
                <Text style={styles.bannerUploadText}>{bannerUploading ? 'Uploading...' : bannerUrl ? 'Change' : 'Banner'}</Text>
              </Pressable>
            </View>
          </View>
        </View>

        <View style={styles.searchFilterRow}>
          <View style={styles.searchBox}>
            <MaterialCommunityIcons name="magnify" size={20} color="#5C5852" />
            <TextInput value={search} onChangeText={setSearch} placeholder="Search by RFQ ID, product or supplier..." placeholderTextColor="#6E685F" style={styles.searchInput} autoCapitalize="none" />
            {!!search && <Pressable onPress={() => setSearch('')}><MaterialCommunityIcons name="close-circle" size={18} color="#6E685F" /></Pressable>}
          </View>
          <Pressable style={[styles.filterIconButton, (status !== 'ALL' || sort !== 'NEWEST') && styles.filterIconButtonActive]} onPress={() => setPicker('filters')} accessibilityRole="button" accessibilityLabel="Filter and sort requests">
            <MaterialCommunityIcons name="tune-variant" size={19} color={PURPLE} />
            <Text style={styles.filterIconLabel}>Filter</Text>
            {(status !== 'ALL' || sort !== 'NEWEST') && <View style={styles.filterActiveDot} />}
          </Pressable>
        </View>
        </>}
        ListEmptyComponent=        {loading ? (
          <ListSkeleton count={3} variant="stacked" />
        ) : error ? (
          <View style={styles.stateCard}><MaterialCommunityIcons name="cloud-alert-outline" size={30} color="#6E685F" /><Text style={styles.stateTitle}>Couldn't load requests</Text><Text style={styles.stateText}>{error}</Text><Pressable style={styles.retry} onPress={() => void load()}><Text style={styles.retryText}>Try Again</Text></Pressable></View>
        ) : (
          <View style={styles.stateCard}><MaterialCommunityIcons name="file-document-outline" size={26} color="#8F877D" /><Text style={styles.stateTitle}>No requests found</Text><Text style={styles.stateText}>{search || status !== 'ALL' ? 'Try changing your search or filters.' : 'You have not posted any production requests yet.'}</Text></View>)}
        renderItem={({ item: rfq }) => {
          const label = statusOf(rfq);
          const count = rfq.quotations?.length || 0;
          const isSingleAction = ['CLOSED', 'AWARDED', 'COMPLETED', 'CANCELLED', 'EXPIRED'].includes(String(rfq.status || '').toUpperCase()) || count === 0;
          return (
            <View key={rfq.id} style={styles.rfqCard}>
              <View style={styles.rfqMainRow}>
                {rfq.sampleImageUrl ? (
                  <Image source={{ uri: rfq.sampleImageUrl.startsWith('http') ? rfq.sampleImageUrl : `${API_BASE_URL.replace('/api', '')}${rfq.sampleImageUrl.startsWith('/') ? '' : '/'}${rfq.sampleImageUrl}` }} style={styles.rfqThumbnail} resizeMode="cover" />
                ) : (
                  <View style={styles.rfqImagePlaceholder}>
                    <MaterialCommunityIcons name="tshirt-crew-outline" size={36} color="#8F877D" />
                  </View>
                )}
                <View style={styles.rfqMainContent}>
                  <View style={styles.cardTop}>
                    <View style={styles.pillsRow}>
                      <Text style={styles.rfqPill}>{rfqCode(rfq.id)}</Text>
                    </View>
                    <View style={styles.cardTopRight}>
                      <Text style={[styles.statusPill, (label === 'Awarded' || label === 'Quotes Received') ? styles.greenPill : label === 'Open' ? styles.amberPill : styles.grayPill]}>{label}</Text>
                      <Pressable style={styles.moreButton} accessibilityRole="button" accessibilityLabel={`More actions for ${rfq.title}`} accessibilityState={{ expanded: menuId === rfq.id }} onPress={() => setMenuId(menuId === rfq.id ? null : rfq.id)}>
                        <MaterialCommunityIcons name="dots-vertical" size={19} color="#3F3D39" />
                      </Pressable>
                    </View>
                  </View>
                  {menuId === rfq.id && (
                    <View style={styles.menuPopup}>
                      <Pressable style={styles.menuAction} onPress={() => { setSelected(rfq); setMenuId(null); }}><MaterialCommunityIcons name="eye-outline" size={18} color="#3F3D39" /><Text style={styles.menuText}>View Details</Text></Pressable>
                      <Pressable style={styles.menuAction} onPress={() => deleteRfq(rfq)}><MaterialCommunityIcons name="delete-outline" size={18} color="#D92D20" /><Text style={[styles.menuText,{color:'#D92D20'}]}>Delete Request</Text></Pressable>
                    </View>
                  )}
                  <Text style={styles.rfqTitle} numberOfLines={2}>{rfq.title}</Text>
                  <View style={styles.metaRow}>
                    <View style={styles.metaItem}>
                      <MaterialCommunityIcons name="layers-outline" size={15} color="#5C5852" />
                      <Text style={styles.metaText}>Qty: {Number(rfq.targetQuantity || 0).toLocaleString('en-IN')} {rfq.items?.[0]?.unit || 'pieces'}</Text>
                    </View>
                    <View style={styles.deliveryQuotesRow}>
                      <View style={styles.metaItem}>
                        <MaterialCommunityIcons name="calendar-month-outline" size={15} color="#5C5852" />
                        <Text style={styles.metaText}>Delivery: {formatDate(rfq.targetDate)}</Text>
                      </View>
                      {count > 0 && (
                        <View style={styles.quoteMeta}>
                          <MaterialCommunityIcons name="file-document-outline" size={15} color="#5C5852" />
                          <Text style={styles.quoteMetaText}>Quotes: {count}</Text>
                        </View>
                      )}
                    </View>
                  </View>
                  {isSingleAction ? (
                    <View style={styles.singleActionRow}>
                      <Pressable style={styles.viewDetailsPill} onPress={() => setSelected(rfq)} accessibilityRole="button" accessibilityLabel="View RFQ details">
                        <MaterialCommunityIcons name="eye-outline" size={15} color={PURPLE} />
                        <Text style={styles.detailsText}>View Details</Text>
                      </Pressable>
                    </View>
                  ) : rfq.isPublic ? (
                    <View style={styles.actionsRow}>
                      <Pressable style={styles.compareOutlinedButton} onPress={() => router.push({ pathname: '/buyer/[section]', params: { section: 'offers', rfqId: rfq.id, tab: 'COMPARE' } } as any)}>
                        <MaterialCommunityIcons name="compare-horizontal" size={14} color={PURPLE} />
                        <Text style={styles.compareOutlinedText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>Compare Quotes</Text>
                      </Pressable>
                      <Pressable style={styles.viewQuotesSolidButton} onPress={() => router.push({ pathname: '/buyer/[section]', params: { section: 'offers', rfqId: rfq.id, tab: 'ALL' } } as any)}>
                        <MaterialCommunityIcons name="eye-outline" size={14} color="#FFFFFF" />
                        <Text style={styles.viewQuotesSolidText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>View Quotes ({count})</Text>
                      </Pressable>
                    </View>
                  ) : (
                    <View style={styles.singleActionRow}>
                      <Pressable style={styles.viewQuotesSolidButton} onPress={() => router.push({ pathname: '/buyer/[section]', params: { section: 'offers', rfqId: rfq.id, tab: 'ALL' } } as any)}>
                        <MaterialCommunityIcons name="eye-outline" size={14} color="#FFFFFF" />
                        <Text style={styles.viewQuotesSolidText} numberOfLines={1}>View Quotes ({count})</Text>
                      </Pressable>
                    </View>
                  )}
                </View>
              </View>
            </View>
          );
        }}
      />

      <AppBottomNav role="BUYER" activeSection="requests" onNavigate={navigate} onLayout={event => setBottomNavHeight(event.nativeEvent.layout.height)} />

      <CreateRfqModal
        visible={postModalVisible}
        onClose={() => setPostModalVisible(false)}
        onSuccess={() => { setPostModalVisible(false); void load(true); }}
      />



      <Modal visible={!!picker} transparent animationType="slide" onRequestClose={() => setPicker(null)}>
        <Pressable style={styles.pickerBackdrop} onPress={() => setPicker(null)}>
          <Pressable style={styles.pickerSheet} onPress={() => {}}>
            <View style={styles.dragHandle} />
            <View style={styles.pickerHeader}>
              <Text style={styles.pickerTitle}>Filter & Sort Requests</Text>
              <Pressable onPress={() => setPicker(null)}><MaterialCommunityIcons name="close" size={23} color="#5C5852" /></Pressable>
            </View>
            <Text style={styles.filterGroupTitle}>STATUS</Text>
            {STATUSES.map(option => (
              <Pressable key={option.value} style={styles.optionRow} onPress={() => setStatus(option.value)}>
                <Text style={[styles.optionText,status === option.value && styles.optionActive]}>{option.label}</Text>
                <MaterialCommunityIcons name={status === option.value ? 'radiobox-marked' : 'radiobox-blank'} size={21} color={status === option.value ? PURPLE : '#8F877D'} />
              </Pressable>
            ))}
            <Text style={styles.filterGroupTitle}>SORT BY</Text>
            {SORTS.map(option => (
              <Pressable key={option.value} style={styles.optionRow} onPress={() => setSort(option.value)}>
                <Text style={[styles.optionText,sort === option.value && styles.optionActive]}>{option.label}</Text>
                <MaterialCommunityIcons name={sort === option.value ? 'radiobox-marked' : 'radiobox-blank'} size={21} color={sort === option.value ? PURPLE : '#8F877D'} />
              </Pressable>
            ))}
            <View style={styles.filterFooter}>
              <Pressable style={styles.clearFiltersButton} onPress={() => { setStatus('ALL'); setSort('NEWEST'); }}>
                <Text style={styles.clearFiltersText}>Reset</Text>
              </Pressable>
              <Pressable style={styles.applyFiltersButton} onPress={() => setPicker(null)}>
                <Text style={styles.applyFiltersText}>Show Results</Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      <Modal visible={!!selected} transparent animationType="slide" onRequestClose={() => setSelected(null)}>
        <View style={styles.detailBackdrop}>
          <View style={[styles.detailSheet,{paddingBottom:Math.max(insets.bottom,16)}]}>
            <View style={styles.pickerHeader}><View style={{flex:1}}><Text style={styles.detailTitle}>{selected?.title || 'RFQ Details'}</Text><Text style={styles.detailSubtitle}>{selected ? rfqCode(selected.id) : ''} · Created {selected ? formatDate(selected.createdAt) : ''}</Text></View><Pressable onPress={() => setSelected(null)}><MaterialCommunityIcons name="close" size={21} color="#6E685F" /></Pressable></View>
            {selected && <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{gap:13,paddingTop:14}}>
              <View style={styles.detailStatus}><Text style={styles.rfqPill}>{rfqCode(selected.id)}</Text><Text style={[styles.statusPill,styles.greenPill]}>{statusOf(selected)}</Text></View>
              {selected.sampleImageUrl ? <Image source={{ uri: selected.sampleImageUrl.startsWith('http') ? selected.sampleImageUrl : `${API_BASE_URL.replace('/api', '')}${selected.sampleImageUrl}` }} style={styles.detailSampleImage} resizeMode="cover" /> : null}
              <View style={styles.detailGrid}>
                <View style={styles.detailStat}><Text style={styles.smallLabel}>Target Quantity</Text><Text style={styles.infoStrong}>{Number(selected.targetQuantity || 0).toLocaleString('en-IN')} {selected.items?.[0]?.unit || 'pieces'}</Text></View>
                <View style={styles.detailStat}><Text style={styles.smallLabel}>Target Delivery</Text><Text style={styles.infoStrong}>{formatDate(selected.targetDate)}</Text></View>
              </View>
              {!!selected.garmentType && <View><Text style={styles.detailLabel}>PRODUCT CATEGORY / TYPE</Text><Text style={styles.detailValue}>{selected.garmentType}</Text></View>}
              {!!selected.fabricSpec && <View><Text style={styles.detailLabel}>FABRIC & MATERIAL SPEC</Text><Text style={styles.detailValue}>{selected.fabricSpec}</Text></View>}
              {!!selected.description && <View><Text style={styles.detailLabel}>PRODUCTION SPECIFICATIONS & NOTES</Text><Text style={styles.detailValue}>{selected.description}</Text></View>}
              {!!selected.items?.length && <View><Text style={styles.detailLabel}>REQUEST ITEMS</Text>{selected.items.map((item,i)=><View key={item.id || i} style={styles.itemRow}><Text style={styles.detailValue}>{item.name || item.description || 'Garment item'}</Text><Text style={styles.smallLabel}>{Number(item.quantity || 0).toLocaleString('en-IN')} {item.unit || 'pieces'}</Text></View>)}</View>}
              {!!selected.quotations?.length && <View><Text style={styles.detailLabel}>RECEIVED SUPPLIER QUOTES ({selected.quotations.length})</Text>{selected.quotations.map(q=><View key={q.id} style={styles.itemRow}><Text style={styles.detailValue}>{q.supplier?.name || 'Textile Supplier'}</Text><Text style={styles.infoStrong}>₹{Number(q.totalAmount || 0).toLocaleString('en-IN')}</Text></View>)}</View>}
            </ScrollView>}
            <View style={styles.detailFooter}><Pressable style={styles.closeDetail} onPress={() => setSelected(null)}><Text style={styles.closeDetailText}>Close</Text></Pressable>{!!selected?.quotations?.length && <Pressable style={styles.compareButton} onPress={() => { const id=selected.id; setSelected(null); router.push({pathname:'/buyer/[section]',params:{section:'offers',rfqId:id}} as any); }}><MaterialCommunityIcons name="compare-horizontal" size={19} color="#fff"/><Text style={styles.compareText}>Compare Quotes</Text></Pressable>}</View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen:{flex:1,backgroundColor:'#FDFCF8'},
  fullFill:{position:'absolute',top:0,left:0,right:0,bottom:0},
  header:{minHeight:58,backgroundColor:ui.surface,borderBottomWidth:1,borderBottomColor:ui.border,paddingHorizontal:14,paddingBottom:5,flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:6},
  headerIcon:{width:30,alignItems:'flex-start',justifyContent:'center'},
  logo:{height:34,width:170,flexShrink:1},
  headerActions:{flexDirection:'row',alignItems:'center',gap:9},
  headerCircle:{width:38,height:38,borderRadius:19,backgroundColor:ui.accentSoft,alignItems:'center',justifyContent:'center',position:'relative'},
  badge:{position:'absolute',right:-1,top:-4,width:22,height:22,borderRadius:11,backgroundColor:'#D62828',alignItems:'center',justifyContent:'center',borderWidth:1,borderColor:ui.surface},
  badgeText:{fontSize: 12,fontWeight: '700',color:ui.surface},
  content:{paddingHorizontal:14,paddingTop:10,paddingBottom:24,gap:14,width:'100%',maxWidth:840,alignSelf:'center'},
  titleRow:{flexDirection:'row',alignItems:'center',flexWrap:'wrap',gap:9},
  pageTitle:{fontSize:25,fontWeight:'800',color:'#17181C',letterSpacing:-.6},
  hubPill:{fontSize: 13,fontWeight: '700',color:ui.accent,backgroundColor:'#FDFCF8',paddingHorizontal:11,paddingVertical:6,borderRadius:15,overflow:'hidden'},
  subtitle:{fontSize:13.5,lineHeight:19,color:'#3F3D39',marginTop:5},
  bannerHero:{minHeight:148,borderRadius:20,overflow:'hidden',justifyContent:'center',paddingVertical:4,position:'relative'},
  bannerHeroWithImage:{borderWidth:1,borderColor:'#F8E0C8',paddingHorizontal:14,paddingVertical:12},
  bannerBackgroundImage:{borderRadius:20},
  bannerRow:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8},
  bannerHeroContent:{flex:1,minWidth:0,paddingRight:4,zIndex:1},
  bannerVisualCol:{width:134,height:122,alignItems:'center',justifyContent:'center',position:'relative',flexShrink:0},
  heroApparelImage:{width:136,height:122},
  bannerUploadButton:{position:'absolute',top:0,right:0,zIndex:4,minHeight:26,paddingHorizontal:8,borderRadius:13,backgroundColor:'rgba(255,255,255,0.9)',borderWidth:1,borderColor:'#F8E0C8',flexDirection:'row',alignItems:'center',justifyContent:'center',gap:4},
  bannerUploadText:{fontSize:10.5,fontWeight:'700',color:'#D68B0E'},
  quoteMeta:{flexDirection:'row',alignItems:'center',gap:4,flexShrink:0},
  quoteMetaText:{fontSize:12.5,fontWeight:'600',color:'#3F3D39'},
  postButton:{alignSelf:'flex-start',minHeight:46,paddingHorizontal:18,borderRadius:999,backgroundColor:'#D68B0E',flexDirection:'row',alignItems:'center',gap:8,marginTop:14,shadowColor:'#D68B0E',shadowOpacity:0.25,shadowRadius:8,shadowOffset:{width:0,height:3},elevation:3,zIndex:1},
  postButtonText:{fontSize:15,fontWeight:'700',color:ui.surface},
  requestHeroArt:{width:112,height:92,alignItems:'center',justifyContent:'center',position:'relative',marginRight:3},
  heroArtCircle:{position:'absolute',width:100,height:82,borderRadius:50,backgroundColor:'#FDFCF8'},
  heroClipboard:{position:'absolute',left:2,bottom:3,backgroundColor:'#FDFCF8',borderRadius:10,padding:3},
  searchFilterRow:{flexDirection:'row',alignItems:'center',gap:10,marginTop:2},
  searchBox:{flex:1,minWidth:0,height:46,backgroundColor:ui.surface,borderWidth:1,borderColor:'#E9DCCB',borderRadius:23,paddingHorizontal:14,flexDirection:'row',alignItems:'center',gap:8,shadowColor:'#17181C',shadowOpacity:0.04,shadowRadius:6,shadowOffset:{width:0,height:2},elevation:1},
  searchInput:{flex:1,minWidth:0,fontSize:13,color:'#17181C',paddingVertical:8},
  filterIconButton:{height:46,paddingHorizontal:15,backgroundColor:'#FDFCF8',borderWidth:1,borderColor:'#F8E0C8',borderRadius:23,alignItems:'center',justifyContent:'center',flexDirection:'row',gap:6,shadowColor:'#17181C',shadowOpacity:0.04,shadowRadius:6,shadowOffset:{width:0,height:2},elevation:1},
  filterIconButtonActive:{backgroundColor:'#FDFCF8',borderColor:PURPLE},
  filterIconLabel:{fontSize:13.5,fontWeight:'700',color:'#17181C'},
  filterActiveDot:{position:'absolute',right:8,top:8,width:7,height:7,borderRadius:4,backgroundColor:PURPLE},
  rfqCard:{backgroundColor:ui.surface,borderRadius:18,borderWidth:1,borderColor:'#F8E0C8',padding:11,gap:0,marginBottom:2,shadowColor:'#17181C',shadowOpacity:.07,shadowRadius:10,shadowOffset:{width:0,height:3},elevation:2},
  rfqMainRow:{flexDirection:'row',alignItems:'stretch',gap:11},
  rfqMainContent:{flex:1,minWidth:0,justifyContent:'space-between',gap:5},
  rfqThumbnail:{width:104,height:132,borderRadius:14,backgroundColor:'#FDFCF8'},
  rfqImagePlaceholder:{width:104,height:132,borderRadius:14,backgroundColor:'#FDFCF8',alignItems:'center',justifyContent:'center'},
  detailSampleImage:{width:'100%',height:190,borderRadius:14,backgroundColor:'#FDFCF8'},
  cardTop:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:6},
  pillsRow:{flexDirection:'row',alignItems:'center',flexWrap:'nowrap',gap:4,flexShrink:1,minWidth:0},
  cardTopRight:{flexDirection:'row',alignItems:'center',gap:2,flexShrink:0},
  rfqPill:{fontSize:11,fontWeight:'800',color:PURPLE,backgroundColor:'#FDFCF8',paddingHorizontal:10,paddingVertical:4,borderRadius:999,overflow:'hidden'},
  statusPill:{fontSize:11,fontWeight:'700',paddingHorizontal:10,paddingVertical:4,borderRadius:999,overflow:'hidden'},
  moreButton:{width:24,height:28,alignItems:'center',justifyContent:'center',flexShrink:0},
  greenPill:{color:'#008F55',backgroundColor:'#E8F6EF'},
  amberPill:{color:'#8C5300',backgroundColor:'#FEF3D6'},
  grayPill:{color:'#3F3D39',backgroundColor:'#E9DCCB'},
  rfqTitle:{fontSize:16.5,fontWeight:'800',color:'#17181C',marginTop:4,marginBottom:2,lineHeight:21},
  metaRow:{flexDirection:'column',gap:5,marginTop:2},
  deliveryQuotesRow:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',flexWrap:'wrap',gap:6},
  metaItem:{flexDirection:'row',alignItems:'center',gap:5,flexShrink:1},
  metaText:{fontSize:12.5,color:'#3F3D39',flexShrink:1},
  cardDivider:{height:1,backgroundColor:'#E9DCCB'},
  singleActionRow:{flexDirection:'row',justifyContent:'flex-end',marginTop:4},
  viewDetailsPill:{minHeight:35,paddingHorizontal:14,borderRadius:999,borderWidth:1.3,borderColor:'#D68B0E',backgroundColor:ui.surface,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:5},
  bottomInfo:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',gap:12},
  smallLabel:{fontSize: 12,color:ui.muted},
  infoStrong:{fontSize:14,fontWeight: '700',color:ui.ink,marginTop:3},
  createdBlock:{alignItems:'flex-end'},
  quoteCount:{fontSize:17,fontWeight:'800',color:PURPLE,marginTop:2},
  linkText:{fontSize:13,fontWeight: '700',color:PURPLE,marginTop:3},
  actionsRow:{flexDirection:'row',alignItems:'center',gap:7,marginTop:4},
  compareOutlinedButton:{flex:1,minWidth:0,minHeight:35,borderRadius:999,borderWidth:1.3,borderColor:'#D68B0E',backgroundColor:ui.surface,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:4,paddingHorizontal:5},
  compareOutlinedText:{fontSize:9.5,fontWeight:'700',color:PURPLE,flexShrink:1},
  viewQuotesSolidButton:{width:112,flexGrow:0,flexShrink:0,minHeight:35,borderRadius:999,backgroundColor:'#D68B0E',flexDirection:'row',alignItems:'center',justifyContent:'center',gap:4,paddingHorizontal:7,shadowColor:'#D68B0E',shadowOpacity:0.2,shadowRadius:6,shadowOffset:{width:0,height:2},elevation:2},
  viewQuotesSolidText:{fontSize:9.5,fontWeight:'700',color:ui.surface,flexShrink:1},
  compareButton:{flex:1,minHeight:42,borderRadius:999,backgroundColor:'#D68B0E',flexDirection:'row',alignItems:'center',justifyContent:'center',gap:6,paddingHorizontal:10,elevation:2},
  compareText:{fontSize:12.5,fontWeight:'700',color:ui.surface},
  detailsButton:{flex:1,minHeight:40,borderRadius:999,borderWidth:1.3,borderColor:'#D68B0E',backgroundColor:ui.surface,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:6,paddingHorizontal:10},
  completedDetailsButton:{flex:1,minHeight:40,borderRadius:999,borderWidth:1.3,borderColor:'#D68B0E',backgroundColor:ui.surface,position:'relative',paddingHorizontal:16,justifyContent:'center'},
  detailsText:{fontSize:12.5,fontWeight:'700',color:PURPLE},
  detailsArrow:{position:'absolute',right:14},
  menuPopup:{alignSelf:'flex-end',backgroundColor:ui.surface,borderWidth:1,borderColor:ui.border,borderRadius:12,padding:5,minWidth:155,elevation: 0,zIndex:5},
  menuAction:{minHeight:39,flexDirection:'row',alignItems:'center',gap:9,paddingHorizontal:8},
  menuText:{fontSize:13,fontWeight:'700',color:'#3F3D39'},
  stateCard:{backgroundColor:ui.surface,borderRadius:16,borderWidth:1,borderColor:ui.border,padding:24,alignItems:'center',gap:9},
  stateTitle:{fontSize:16,fontWeight: '700',color:ui.ink},
  stateText:{fontSize:13,color:'#5C5852',textAlign:'center',lineHeight:19},
  retry:{backgroundColor:ui.accentSoft,paddingHorizontal:18,paddingVertical:10,borderRadius:11,marginTop:3},
  retryText:{fontSize:13,fontWeight: '700',color:PURPLE},
  bottomNav:{minHeight:75,backgroundColor:ui.surface,borderTopWidth:1,borderTopColor:'#E9DCCB',paddingTop:7,paddingHorizontal:5,flexDirection:'row',alignItems:'center',justifyContent:'space-around'},
  navItem:{minWidth:57,minHeight:58,borderRadius:16,alignItems:'center',justifyContent:'center',paddingHorizontal:6,paddingVertical:4,gap:2},
  navItemActive:{backgroundColor:ui.accentSoft},
  navLabel:{fontSize:10,color:ui.muted,fontWeight:'600'},
  navLabelActive:{color:PURPLE,fontWeight: '700'},
  pickerBackdrop:{flex:1,backgroundColor:'rgba(23, 24, 28,.45)',justifyContent:'flex-end'},
  pickerSheet:{backgroundColor:ui.surface,borderTopLeftRadius:25,borderTopRightRadius:25,paddingHorizontal:20,paddingTop:12,paddingBottom:28},
  dragHandle:{width:45,height:5,borderRadius:3,backgroundColor:'#E9DCCB',alignSelf:'center',marginBottom:17},
  pickerHeader:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:12},
  filterGroupTitle:{fontSize:11,fontWeight:'800',letterSpacing:1,color:'#6E685F',marginTop:18,marginBottom:4},
  filterFooter:{flexDirection:'row',gap:10,marginTop:18},
  clearFiltersButton:{flex:1,minHeight:48,borderRadius:13,borderWidth:1,borderColor:'#E9DCCB',alignItems:'center',justifyContent:'center'},
  clearFiltersText:{fontSize:14,fontWeight:'700',color:'#3F3D39'},
  applyFiltersButton:{flex:1,minHeight:48,borderRadius:13,backgroundColor:PURPLE,alignItems:'center',justifyContent:'center'},
  applyFiltersText:{fontSize:14,fontWeight:'800',color:'#FFFFFF'},
  pickerTitle:{fontSize:18,fontWeight: '700',color:ui.ink},
  optionRow:{minHeight:51,flexDirection:'row',alignItems:'center',justifyContent:'space-between',borderBottomWidth:1,borderBottomColor:'#E9DCCB'},
  optionText:{fontSize:14,color:'#3F3D39'},
  optionActive:{color:PURPLE,fontWeight: '700'},
  detailBackdrop:{flex:1,backgroundColor:'rgba(0,0,0,.5)',justifyContent:'center',padding:12},
  detailSheet:{maxHeight:'92%',backgroundColor:ui.surface,borderRadius:20,padding:16,overflow:'hidden'},
  detailTitle:{fontSize:18,fontWeight: '700',color:'#17181C'},
  detailSubtitle:{fontSize: 12,color:ui.muted,marginTop:4},
  detailStatus:{flexDirection:'row',gap:8,alignItems:'center'},
  detailGrid:{flexDirection:'row',gap:9},
  detailStat:{flex:1,backgroundColor:ui.canvas,borderRadius:12,padding:11},
  detailLabel:{fontSize: 12,fontWeight: '700',color:ui.muted,letterSpacing:.4},
  detailValue:{fontSize:13,color:'#17181C',lineHeight:19,marginTop:6,backgroundColor:'#FDFCF8',borderRadius:11,padding:11},
  itemRow:{padding:11,borderWidth:1,borderColor:'#E9DCCB',borderRadius:11,marginTop:7,flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:10},
  detailFooter:{flexDirection:'row',gap:9,paddingTop:12,borderTopWidth:1,borderTopColor:'#E9DCCB',marginTop:10},
  closeDetail:{minHeight:45,paddingHorizontal:18,borderRadius:12,backgroundColor:'#E9DCCB',alignItems:'center',justifyContent:'center'},
  closeDetailText:{fontSize:13,fontWeight: '700',color:'#5C5852'},
  drawerLayer:{position:'absolute',left:0,right:0,zIndex:30,flexDirection:'row'},
  drawer:{width:'68%',maxWidth:320,backgroundColor:ui.surface,paddingTop:18,paddingHorizontal:14,elevation: 0,shadowColor:'#000',shadowOpacity: 0,shadowRadius:12,shadowOffset:{width:3,height:0}},
  drawerBackdrop:{flex:1,backgroundColor:'rgba(23, 24, 28,.38)'},
  drawerItem:{minHeight:49,borderRadius:12,marginBottom:3,paddingHorizontal:12,flexDirection:'row',alignItems:'center',gap:14},
  drawerItemActive:{backgroundColor:PURPLE},
  drawerText:{fontSize:15,fontWeight:'600',color:'#3F3D39'},
  drawerTextActive:{color:ui.surface,fontWeight: '700'},
});