import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  Image,
  Linking,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { AppHeader } from '@/components/layout/AppHeader';
import { AppBottomNav } from '@/components/navigation/AppBottomNav';
import { ListSkeleton } from '@/components/Skeleton';
import { useRealtimeRefresh } from '@/hooks/useRealtimeRefresh';
import { apiGet, API_BASE_URL } from '@/services/api';
import { ui } from '@/theme/ui';

const PURPLE = ui.accent;

type SupplierReelItem = {
  id: string;
  title: string;
  videoUrl: string;
  durationSeconds: number;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'HIDDEN' | string;
  moderationNote?: string | null;
  impressionCount: number;
  viewCount: number;
  createdAt: string;
  organization?: {
    id: string;
    name: string;
    city?: string | null;
    country?: string | null;
  };
  products?: {
    catalogItem: {
      id: string;
      name: string;
      itemType?: string;
      imageUrl?: string | null;
    };
  }[];
};

type ReelFeedResponse = {
  items?: SupplierReelItem[];
  total?: number;
};

function absoluteUrl(url?: string | null) {
  if (!url) return '';
  if (/^https?:\/\//i.test(url)) return url;
  const base = API_BASE_URL.replace(/\/api\/?$/, '');
  return `${base}${url.startsWith('/') ? '' : '/'}${url}`;
}

export default function SupplierViralTrendsScreen() {
  const router = useRouter();
  const [myReels, setMyReels] = useState<SupplierReelItem[]>([]);
  const [trendingFeed, setTrendingFeed] = useState<SupplierReelItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const hasLoadedRef = useRef(false);

  const load = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    setError('');
    try {
      const [mine, feed] = await Promise.all([
        apiGet<SupplierReelItem[]>('/supplier/reels'),
        apiGet<ReelFeedResponse | SupplierReelItem[]>('/reels/feed?limit=12').catch(() => ({ items: [] })),
      ]);
      setMyReels(Array.isArray(mine) ? mine : []);
      const feedItems = Array.isArray(feed) ? feed : Array.isArray(feed?.items) ? feed.items : [];
      setTrendingFeed(feedItems);
      hasLoadedRef.current = true;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load Viral Trends data.');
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

  useRealtimeRefresh(() => load(true), ['catalog:updated', 'catalog:moderated', 'supplier:updated']);

  const stats = useMemo(() => {
    const approvedCount = myReels.filter(r => r.status === 'APPROVED').length;
    const totalViews = myReels.reduce((sum, r) => sum + Number(r.viewCount || 0), 0);
    const totalImpressions = myReels.reduce((sum, r) => sum + Number(r.impressionCount || 0), 0);
    return {
      totalReels: myReels.length,
      approvedCount,
      totalViews,
      totalImpressions,
    };
  }, [myReels]);

  const navigate = (section: string) => {
    if (section === 'home') {
      router.replace('/workspace?role=SUPPLIER' as any);
      return;
    }
    router.push({ pathname: '/supplier/[section]', params: { section } } as any);
  };

  const openVideo = async (videoUrl?: string) => {
    const target = absoluteUrl(videoUrl);
    if (!target) return;
    try {
      await Linking.openURL(target);
    } catch {
      // Ignore unlaunchable URL errors gracefully
    }
  };

  return (
    <View style={s.screen}>
      <AppHeader
        isBack
        onBack={() => router.back()}
        role="SUPPLIER"
        activeSection="viral-trends"
        title="Viral Trends"
        showLogo={true}
      />

      {loading ? (
        <ScrollView contentContainerStyle={s.content}>
          <ListSkeleton count={4} variant="stacked" />
        </ScrollView>
      ) : error ? (
        <View style={s.centerState}>
          <MaterialCommunityIcons name="cloud-alert-outline" size={36} color="#98A2B3" />
          <Text style={s.stateTitle}>Unable to load Viral Trends</Text>
          <Text style={s.stateSub}>{error}</Text>
          <Pressable style={s.primaryBtn} onPress={() => void load()}>
            <Text style={s.primaryBtnText}>Try Again</Text>
          </Pressable>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={s.content}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                void load(true);
              }}
              tintColor={PURPLE}
            />
          }
        >
          <View style={s.heroCard}>
            <View style={s.heroIconBox}>
              <MaterialCommunityIcons name="trending-up" size={26} color={PURPLE} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={s.heroTitle}>Viral Trends Performance</Text>
              <Text style={s.heroSubtitle}>
                Approved Supplier Reels appear in Viral Trends on the Buyer Marketplace.
              </Text>
            </View>
          </View>

          <View style={s.statsGrid}>
            <View style={s.statTile}>
              <Text style={s.statVal}>{stats.approvedCount}/{stats.totalReels}</Text>
              <Text style={s.statLbl}>Live Reels</Text>
            </View>
            <View style={s.statTile}>
              <Text style={s.statVal}>{stats.totalViews.toLocaleString('en-IN')}</Text>
              <Text style={s.statLbl}>Total Views</Text>
            </View>
            <View style={s.statTile}>
              <Text style={s.statVal}>{stats.totalImpressions.toLocaleString('en-IN')}</Text>
              <Text style={s.statLbl}>Impressions</Text>
            </View>
          </View>

          <Pressable
            style={s.manageReelsBtn}
            onPress={() => navigate('supplier-reels')}
          >
            <MaterialCommunityIcons name="video-plus-outline" size={20} color="#FFFFFF" />
            <Text style={s.manageReelsText}>Upload &amp; Manage Your Reels</Text>
          </Pressable>

          <Text style={s.sectionTitle}>Your Reels in Viral Trends</Text>
          {myReels.length ? (
            myReels.map(reel => {
              const badgeColor =
                reel.status === 'APPROVED'
                  ? { bg: '#DCFCE7', fg: '#15803D', label: 'Live in Viral Trends' }
                  : reel.status === 'REJECTED'
                    ? { bg: '#FEE2E2', fg: '#B91C1C', label: 'Rejected' }
                    : reel.status === 'HIDDEN'
                      ? { bg: '#F3F4F6', fg: '#4B5563', label: 'Hidden' }
                      : { bg: '#FEF3C7', fg: '#92400E', label: 'Pending Review' };
              return (
                <View key={reel.id} style={s.reelCard}>
                  <View style={s.reelHeader}>
                    <View style={s.reelThumb}>
                      <MaterialCommunityIcons name="play-circle-outline" size={24} color={PURPLE} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text numberOfLines={1} style={s.reelTitle}>{reel.title}</Text>
                      <Text style={s.reelMeta}>
                        {reel.durationSeconds}s · {reel.viewCount} views · {reel.impressionCount} impressions
                      </Text>
                    </View>
                    <View style={[s.statusBadge, { backgroundColor: badgeColor.bg }]}>
                      <Text style={[s.statusText, { color: badgeColor.fg }]}>{badgeColor.label}</Text>
                    </View>
                  </View>
                  {!!reel.moderationNote && (
                    <Text style={s.modNote}>{reel.moderationNote}</Text>
                  )}
                </View>
              );
            })
          ) : (
            <View style={s.emptyBox}>
              <MaterialCommunityIcons name="movie-open-outline" size={28} color="#9CA3AF" />
              <Text style={s.emptyTitle}>No Reels submitted yet</Text>
              <Text style={s.emptySub}>
                Upload a 15–60s video showcasing your garment or fabric collections to feature in Viral Trends.
              </Text>
            </View>
          )}

          <Text style={s.sectionTitle}>Featured Marketplace Viral Trends</Text>
          {trendingFeed.length ? (
            trendingFeed.map(item => {
              const previewImg = item.products?.[0]?.catalogItem?.imageUrl;
              return (
                <Pressable
                  key={item.id}
                  onPress={() => void openVideo(item.videoUrl)}
                  style={s.feedCard}
                >
                  {previewImg ? (
                    <Image
                      source={{ uri: absoluteUrl(previewImg) }}
                      style={s.feedThumb}
                      resizeMode="contain"
                    />
                  ) : (
                    <View style={s.feedThumbPlaceholder}>
                      <MaterialCommunityIcons name="fire" size={24} color={PURPLE} />
                    </View>
                  )}
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text numberOfLines={1} style={s.reelTitle}>{item.title}</Text>
                    <Text numberOfLines={1} style={s.reelMeta}>
                      {item.organization?.name || 'Verified Supplier'}
                      {item.organization?.city ? ` · ${item.organization.city}` : ''}
                    </Text>
                    <Text style={s.feedMetrics}>
                      {item.viewCount || 0} views · {item.products?.length || 0} linked products
                    </Text>
                  </View>
                  <MaterialCommunityIcons name="open-in-new" size={18} color={PURPLE} />
                </Pressable>
              );
            })
          ) : (
            <View style={s.emptyBox}>
              <Text style={s.emptySub}>No active public Viral Trends reels available yet.</Text>
            </View>
          )}
        </ScrollView>
      )}

      <AppBottomNav role="SUPPLIER" activeSection="business-profile" onNavigate={navigate} />
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F7F7FB' },
  content: { padding: 14, paddingBottom: 28, gap: 12, width: '100%', maxWidth: 840, alignSelf: 'center' },
  centerState: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 10 },
  stateTitle: { fontSize: 16, fontWeight: '800', color: '#111827' },
  stateSub: { fontSize: 13, color: '#6B7280', textAlign: 'center' },
  primaryBtn: { marginTop: 6, backgroundColor: PURPLE, paddingHorizontal: 18, paddingVertical: 10, borderRadius: 10 },
  primaryBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
  heroCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#ECE9F5',
    padding: 14,
  },
  heroIconBox: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: '#F4EFFC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroTitle: { fontSize: 16, fontWeight: '800', color: '#111827' },
  heroSubtitle: { fontSize: 12.5, color: '#6B7280', marginTop: 2, lineHeight: 18 },
  statsGrid: { flexDirection: 'row', gap: 10 },
  statTile: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#ECE9F5',
    padding: 12,
    alignItems: 'center',
    gap: 3,
  },
  statVal: { fontSize: 18, fontWeight: '800', color: PURPLE },
  statLbl: { fontSize: 11.5, fontWeight: '600', color: '#6B7280' },
  manageReelsBtn: {
    minHeight: 46,
    borderRadius: 12,
    backgroundColor: PURPLE,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  manageReelsText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
  sectionTitle: { fontSize: 15, fontWeight: '800', color: '#111827', marginTop: 4 },
  reelCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#ECE9F5',
    padding: 12,
    gap: 8,
  },
  reelHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  reelThumb: {
    width: 42,
    height: 42,
    borderRadius: 11,
    backgroundColor: '#F4EFFC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  reelTitle: { fontSize: 14, fontWeight: '700', color: '#111827' },
  reelMeta: { fontSize: 12, color: '#6B7280', marginTop: 2 },
  statusBadge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 20 },
  statusText: { fontSize: 11, fontWeight: '700' },
  modNote: { fontSize: 11.5, color: '#B91C1C', backgroundColor: '#FEF2F2', padding: 8, borderRadius: 8 },
  feedCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#ECE9F5',
    padding: 10,
  },
  feedThumb: { width: 52, height: 52, borderRadius: 10, backgroundColor: '#F8F7FC' },
  feedThumbPlaceholder: {
    width: 52,
    height: 52,
    borderRadius: 10,
    backgroundColor: '#F4EFFC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  feedMetrics: { fontSize: 11.5, fontWeight: '600', color: PURPLE, marginTop: 2 },
  emptyBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#ECE9F5',
    padding: 18,
    alignItems: 'center',
    gap: 6,
  },
  emptyTitle: { fontSize: 14, fontWeight: '700', color: '#111827' },
  emptySub: { fontSize: 12.5, color: '#6B7280', textAlign: 'center', lineHeight: 18 },
});
