import { ui } from '@/theme/ui';
import { ListSkeleton } from '@/components/Skeleton';
import { AppBottomNav } from '@/components/navigation/AppBottomNav';
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import * as SecureStore from 'expo-secure-store';
import {
  Alert, Animated, Easing, FlatList, Image, Modal, PanResponder, Pressable, RefreshControl, ScrollView, StyleSheet,
  Text, TextInput, View, useWindowDimensions,
} from 'react-native';
import type { ScrollViewInstance } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { apiGet, apiPost, API_BASE_URL } from '@/services/api';
import { clearSession } from '@/services/auth/sessionService';
import { VideoView, useVideoPlayer } from 'expo-video';
import { LinearGradient } from 'expo-linear-gradient';
import CreateRfqModal from '@/features/buyer/sourcing/CreateRfqModal';
import { AppHeader } from '@/components/layout/AppHeader';
import { useRealtimeRefresh } from '@/hooks/useRealtimeRefresh';
import BuyerProductMarketplaceScreen from '@/features/buyer/discovery/BuyerProductMarketplaceScreen';

const PURPLE = ui.accent;
const HERO_SLIDES = [
  { image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486924/stitchgrid/static/mobile/mobile/banners/banner-1.png" }, tint: '#5C5852' },
  { image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486926/stitchgrid/static/mobile/mobile/banners/banner3.png" }, tint: '#5C5852' },
  { image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486925/stitchgrid/static/mobile/mobile/banners/banner-2.png" }, tint: '#5C5852' },
  { image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486927/stitchgrid/static/mobile/mobile/banners/banner4.png" }, tint: '#5C5852' },
] as const;
// Legacy sprite replaced by separate high-resolution category PNG assets.

const FILTERS = [
  { label: 'All Categories', value: 'All' },
  { label: 'Garment', value: 'Garment' },
  { label: 'Fabric', value: 'Fabric' },
  { label: 'Trims', value: 'Trims' },
  { label: 'Job Work', value: 'Job work' },
];

type Supplier = {
  id: string;
  organizationId: string;
  name: string;
  businessType: string;
  city: string;
  address?: string;
  verificationStatus: string;
  moq: string;
  capacity: string;
  tags: string;
  description: string;
  yearsInBusiness?: number | null;
  sampleDevelopment?: boolean;
  fabricExpertise: string[];
  additionalCapabilities: string[];
  catalog: { name: string; price: string; moq?: number }[];
  products: { id: string; name: string; itemType: string; imageUrl?: string | null; images?: { imageUrl: string; sortOrder?: number }[] }[];
  logoUrl?: string;
  factoryPhotoUrl?: string;
};

function parseSupplier(row: any): Supplier {
  const org = row?.organization || {};
  const description = String(row?.description || '');
  const moqMatch = description.match(/MOQ:\s*([^|]+)/i);
  const capacityMatch = description.match(/Capacity:\s*([^|]+)/i);
  const firstCatalog = Array.isArray(row?.catalogItems) ? row.catalogItems[0] : undefined;
  const logoMedia = Array.isArray(row?.businessMedia) ? row.businessMedia.find((item: any) => item.mediaType === 'COMPANY_LOGO' && item.url) : undefined;
  const rawLogoUrl = String(logoMedia?.url || '');
  const logoUrl = rawLogoUrl ? (rawLogoUrl.startsWith('http') ? rawLogoUrl : `${API_BASE_URL.replace('/api', '')}${rawLogoUrl.startsWith('/') ? '' : '/'}${rawLogoUrl}`) : undefined;
  const factoryMedia = Array.isArray(row?.businessMedia) ? row.businessMedia.find((item: any) => (item.mediaType === 'FACTORY_PHOTO' || item.mediaType === 'COMPANY_PHOTO') && item.url) : undefined;
  const rawFactoryUrl = String(factoryMedia?.url || '');
  const factoryPhotoUrl = rawFactoryUrl ? (rawFactoryUrl.startsWith('http') ? rawFactoryUrl : `${API_BASE_URL.replace('/api', '')}${rawFactoryUrl.startsWith('/') ? '' : '/'}${rawFactoryUrl}`) : undefined;
  const categories = Array.isArray(row?.categories) ? row.categories.map((item: any) => item.category).filter(Boolean) : [];
  const catalog = Array.isArray(row?.catalogItems) ? row.catalogItems.map((item: any) => ({
    name: item.name || 'Catalog item',
    price: item.unitPrice ? `₹${Number(item.unitPrice).toFixed(0)}` : 'Quote required',
    moq: item.minOrderQty,
  })) : [];

  return {
    id: String(row?.id || org.id || ''),
    organizationId: String(row?.organizationId || org.id || ''),
    name: org.name || 'Textile Partner',
    businessType: org.businessType || categories[0] || 'Manufacturer',
    city: org.city || 'India',
    address: org.address || undefined,
    verificationStatus: row?.verificationStatus || org.verificationStatus || 'PENDING',
    moq: row?.minimumOrderQuantity ? `${Number(row.minimumOrderQuantity).toLocaleString('en-IN')} pcs` : moqMatch?.[1]?.trim() || (firstCatalog?.minOrderQty ? `${firstCatalog.minOrderQty} pcs` : 'Flexible'),
    capacity: row?.productionCapacity ? `${Number(row.productionCapacity).toLocaleString('en-IN')} pcs / month` : capacityMatch?.[1]?.trim() || 'Flexible',
    tags: categories.slice(0, 3).join(' · ') || 'Garment manufacturing',
    description: description.split('|')[0].trim() || 'Registered business in the STITCHGRID supplier network.',
    yearsInBusiness: row?.yearsInBusiness ?? null,
    sampleDevelopment: Boolean(row?.sampleDevelopment),
    fabricExpertise: Array.isArray(row?.capabilities) ? row.capabilities.filter((item: any) => item.capabilityGroup === 'FABRIC').map((item: any) => item.value) : [],
    additionalCapabilities: Array.isArray(row?.capabilities) ? row.capabilities.filter((item: any) => item.capabilityGroup === 'SERVICE').map((item: any) => item.value) : [],
    catalog,
    products: Array.isArray(row?.catalogItems) ? row.catalogItems.map((item: any) => ({ id: String(item.id), name: item.name || 'Catalog product', itemType: item.itemType || 'Product', imageUrl: item.imageUrl || null, images: Array.isArray(item.images) ? item.images : [] })) : [],
    logoUrl,
    factoryPhotoUrl,
  };
}

function SupplierCard({ supplier, onPress }: { supplier: Supplier; onPress: () => void }) {
  const approved = supplier.verificationStatus === 'APPROVED';
  return (
    <View style={styles.supplierCard}>
      <View style={styles.cardTopRow}>
        <View style={[styles.statusPill, approved ? styles.verifiedPill : styles.reviewPill]}>
          <MaterialCommunityIcons name={approved ? 'check-circle-outline' : 'information-outline'} size={17} color={approved ? '#008F55' : '#8B4C08'} />
          <Text style={[styles.statusText, { color: approved ? '#008F55' : '#8B4C08' }]}>{approved ? 'Verified' : 'Under review'}</Text>
        </View>
        <Text numberOfLines={1} style={styles.categoryPill}>{supplier.tags.split(' · ')[0] || supplier.businessType}</Text>
      </View>

      <View style={styles.supplierInfo}>
        <View style={styles.factoryPhoto}>
          {supplier.factoryPhotoUrl ? <Image source={{ uri: supplier.factoryPhotoUrl }} style={styles.factoryPhotoImage} resizeMode="cover" /> : supplier.logoUrl ? <Image source={{ uri: supplier.logoUrl }} style={styles.factoryPhotoImage} resizeMode="contain" /> : <MaterialCommunityIcons name="factory" size={30} color={PURPLE} />}
        </View>
        <View style={styles.supplierDetails}>
          <Text numberOfLines={1} style={styles.supplierName}>{supplier.name}</Text>
          <View style={styles.locationRow}>
            <MaterialCommunityIcons name="map-marker-outline" size={19} color="#8F877D" />
            <Text numberOfLines={1} style={styles.locationText}>{supplier.city}</Text>
          </View>
          <View style={styles.supplierBusinessPill}><Text numberOfLines={1} style={styles.supplierBusinessText}>{supplier.businessType}</Text></View>
          <View><View style={styles.supplierTags}>{supplier.tags.split(' · ').filter(Boolean).slice(0, 4).map(tag => <Text key={tag} numberOfLines={1} style={styles.supplierTag}>{tag}</Text>)}</View>
          </View>
        </View>
      </View>

      <View style={styles.statsRow}>
        <View style={styles.statColumn}>
          <Text style={styles.statLabel}>MOQ</Text>
          <Text numberOfLines={1} style={styles.statValue}>{supplier.moq}</Text>
        </View>
        <View style={styles.statColumn}>
          <Text style={styles.statLabel}>Capacity</Text>
          <Text numberOfLines={1} style={styles.statValue}>{supplier.capacity}</Text>
        </View>
        <Pressable onPress={onPress} style={styles.profileButton}>
          <Text style={styles.profileButtonText}>View Profile</Text>
          <MaterialCommunityIcons name="arrow-right" size={22} color={PURPLE} />
        </Pressable>
      </View>
      <View style={styles.tagsRow}>
        <Text numberOfLines={2} style={styles.tagsText}>{supplier.tags}</Text>
      </View>
    </View>
  );
}

type SupplierReel = {
  id: string;
  title: string;
  videoUrl: string;
  durationSeconds: number;
  impressionCount: number;
  viewCount: number;
  organization: {
    id: string;
    name: string;
    businessType?: string | null;
    city?: string | null;
    verificationStatus: string;
    businessMedia?: { url: string }[];
  };
  products?: { catalogItem: { id: string; name: string; itemType: string } }[];
};

function shuffleReels<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function ReelSlide({
  reel,
  active,
  preload = false,
  width,
  height,
  muted = true,
  fullscreen = false,
  onPressCard,
  onOpenSupplier,
}: {
  reel: SupplierReel;
  active: boolean;
  preload?: boolean;
  width: number;
  height: number;
  muted?: boolean;
  fullscreen?: boolean;
  onPressCard?: () => void;
  onOpenSupplier: () => void;
}) {
  const player = useVideoPlayer(reel.videoUrl, instance => {
    instance.loop = true;
    instance.muted = muted;
  });
  const [paused, setPaused] = useState(!active);
  const primedRef = useRef(false);

  useEffect(() => {
    try { player.muted = muted; } catch {}
  }, [muted, player]);

  useEffect(() => {
    if (active) {
      primedRef.current = true;
      setPaused(false);
      try { player.play(); } catch {}
    } else {
      setPaused(true);
      try { player.pause(); } catch {}
    }
  }, [active, player]);

  // Prime adjacent non-active reel once on load so TextureView displays frame 0 before swipe.
  useEffect(() => {
    if (active || !preload || primedRef.current) return;
    let stopTimer: ReturnType<typeof setTimeout> | undefined;
    const sub = player.addListener('statusChange', ({ status }) => {
      if (status === 'readyToPlay' && !primedRef.current && !active) {
        primedRef.current = true;
        try {
          player.muted = true;
          player.play();
          stopTimer = setTimeout(() => {
            try { player.pause(); } catch {}
          }, 120);
        } catch {}
      }
    });
    return () => {
      if (stopTimer) clearTimeout(stopTimer);
      sub.remove();
    };
  }, [active, preload, player]);

  const logo = reel.organization.businessMedia?.[0]?.url;
  const logoUrl = logo ? (logo.startsWith('http') ? logo : `${API_BASE_URL.replace('/api', '')}${logo.startsWith('/') ? '' : '/'}${logo}`) : '';
  const looksCount = reel.products?.length || 0;

  return (
    <View style={[styles.reelCard, fullscreen && styles.reelCardFullscreen, { width, height }]}>
      <VideoView
        player={player}
        style={styles.fullFill}
        contentFit="cover"
        surfaceType="textureView"
        nativeControls={false}
      />
      <Pressable
        style={styles.fullFill}
        onPress={() => {
          if (onPressCard) {
            onPressCard();
            return;
          }
          if (paused) { player.play(); setPaused(false); }
          else { player.pause(); setPaused(true); }
        }}
      >
        <LinearGradient colors={['rgba(23, 24, 28,.38)', 'transparent', 'rgba(23, 24, 28,.86)']} locations={[0, .45, 1]} style={styles.fullFill} />
        <View style={styles.reelTopBadges}>
          <View style={styles.mostSharedRow}>
            <View style={styles.mostSharedCircle}>
              <MaterialCommunityIcons name="repeat" size={14} color="#FFFFFF" />
            </View>
            <Text style={styles.mostSharedText}>Most Shared</Text>
          </View>
          {reel.organization.verificationStatus === 'APPROVED' && (
            <View style={styles.reelBadge}>
              <MaterialCommunityIcons name="check-decagram" size={12} color="#E9DCCB" />
              <Text style={styles.reelBadgeText}>Verified</Text>
            </View>
          )}
        </View>
        {paused && (
          <View style={styles.reelPlayButton}>
            <MaterialCommunityIcons name="play" size={28} color="#FFFFFF" />
          </View>
        )}
        <View style={[styles.reelBottomInfo, fullscreen && { bottom: 36, left: 18, right: 18 }]}>
          <Text numberOfLines={2} style={styles.reelCollectionTitle}>{reel.title}</Text>
          <View style={styles.reelLooksRow}>
            <View style={styles.reelAvatarStack}>
              <View style={styles.reelAvatarMini}>
                {logoUrl ? <Image source={{ uri: logoUrl }} style={styles.reelLogoImage} resizeMode="cover" /> : <MaterialCommunityIcons name="factory" size={13} color={PURPLE} />}
              </View>
              <View style={[styles.reelAvatarMini, styles.reelAvatarOverlap]}>
                <MaterialCommunityIcons name="hanger" size={13} color={PURPLE} />
              </View>
            </View>
            <Text numberOfLines={1} style={styles.reelLooksText}>
              {looksCount > 0 ? `${looksCount} looks · ` : ''}{reel.organization.name}
            </Text>
          </View>
          <Pressable
            style={styles.shopLookButton}
            onPress={event => {
              event.stopPropagation();
              onOpenSupplier();
            }}
          >
            <Text style={styles.shopLookText}>shop this look</Text>
            <MaterialCommunityIcons name="arrow-right" size={16} color="#FFFFFF" />
          </Pressable>
        </View>
      </Pressable>
    </View>
  );
}

function ReelStackedDeck({
  reels,
  activeIndex,
  cardWidth,
  cardHeight,
  containerWidth,
  reelModalOpen,
  onChangeIndex,
  onPressActive,
  onOpenSupplier,
}: {
  reels: SupplierReel[];
  activeIndex: number;
  cardWidth: number;
  cardHeight: number;
  containerWidth: number;
  reelModalOpen: boolean;
  onChangeIndex: (nextIndex: number) => void;
  onPressActive: (index: number) => void;
  onOpenSupplier: (reel: SupplierReel) => void;
}) {
  const n = reels.length;
  const safeActive = ((activeIndex % n) + n) % n;
  const sideOffset = Math.max(46, Math.round((containerWidth - cardWidth) * 0.44));
  const swipeDistance = Math.max(120, Math.round(cardWidth * 0.72));

  const dragX = useRef(new Animated.Value(0)).current;
  const isAnimating = useRef(false);
  const [dragDir, setDragDir] = useState<'left' | 'right' | null>(null);
  const activeRef = useRef(safeActive);
  activeRef.current = safeActive;

  const commitSwipe = useCallback((direction: 'left' | 'right') => {
    if (n <= 1 || isAnimating.current) return;
    isAnimating.current = true;
    setDragDir(direction);
    const target = direction === 'left' ? -swipeDistance : swipeDistance;
    Animated.timing(dragX, {
      toValue: target,
      duration: 210,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished) {
        const cur = activeRef.current;
        const next = direction === 'left' ? (cur + 1) % n : (cur - 1 + n) % n;
        onChangeIndex(next);
      } else {
        dragX.setValue(0);
        setDragDir(null);
        isAnimating.current = false;
      }
    });
  }, [n, swipeDistance, dragX, onChangeIndex]);

  // Reset dragX synchronously in the exact same commit frame as the new safeActive
  // so cards never snap back for 1-2 frames between animation end and state update.
  useLayoutEffect(() => {
    dragX.setValue(0);
    setDragDir(null);
    isAnimating.current = false;
  }, [safeActive, dragX]);

  const panResponder = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) =>
      n > 1 && !isAnimating.current && Math.abs(g.dx) > 10 && Math.abs(g.dx) > Math.abs(g.dy) * 1.15,
    onPanResponderGrant: () => {
      dragX.stopAnimation();
    },
    onPanResponderMove: (_, g) => {
      if (isAnimating.current) return;
      const clamped = Math.max(-swipeDistance, Math.min(swipeDistance, g.dx));
      dragX.setValue(clamped);
      if (clamped < -8) setDragDir(prev => (prev === 'left' ? prev : 'left'));
      else if (clamped > 8) setDragDir(prev => (prev === 'right' ? prev : 'right'));
      else setDragDir(prev => (prev === null ? prev : null));
    },
    onPanResponderRelease: (_, g) => {
      if (isAnimating.current) return;
      if (g.dx < -42 || g.vx < -0.35) {
        commitSwipe('left');
      } else if (g.dx > 42 || g.vx > 0.35) {
        commitSwipe('right');
      } else {
        Animated.spring(dragX, {
          toValue: 0,
          tension: 120,
          friction: 14,
          useNativeDriver: true,
        }).start(() => setDragDir(null));
      }
    },
    onPanResponderTerminate: () => {
      Animated.spring(dragX, {
        toValue: 0,
        tension: 120,
        friction: 14,
        useNativeDriver: true,
      }).start(() => setDragDir(null));
    },
  }), [n, swipeDistance, dragX, commitSwipe]);

  const progress = dragX.interpolate({
    inputRange: [-swipeDistance, 0, swipeDistance],
    outputRange: [-1, 0, 1],
    extrapolate: 'clamp',
  });

  if (n === 1) {
    const onlyReel = reels[0];
    return (
      <View style={[styles.reelDeckStage, { height: cardHeight + 16 }]}>
        <View style={styles.reelCenterWrap}>
          <ReelSlide
            reel={onlyReel}
            active={!reelModalOpen}
            width={cardWidth}
            height={cardHeight}
            onPressCard={() => onPressActive(0)}
            onOpenSupplier={() => onOpenSupplier(onlyReel)}
          />
        </View>
      </View>
    );
  }

  const prevIdx = (safeActive - 1 + n) % n;
  const nextIdx = (safeActive + 1) % n;
  const prevReel = reels[prevIdx];
  const centerReel = reels[safeActive];
  const nextReel = reels[nextIdx];

  const centerTranslateX = progress.interpolate({
    inputRange: [-1, 0, 1],
    outputRange: [-sideOffset, 0, sideOffset],
  });
  const centerScale = progress.interpolate({
    inputRange: [-1, 0, 1],
    outputRange: [0.88, 1, 0.88],
  });
  const centerOpacity = progress.interpolate({
    inputRange: [-1, 0, 1],
    outputRange: [0.9, 1, 0.9],
  });

  const leftTranslateX = progress.interpolate({
    inputRange: [-1, 0, 1],
    outputRange: [-sideOffset * 1.25, -sideOffset, 0],
  });
  const leftScale = progress.interpolate({
    inputRange: [-1, 0, 1],
    outputRange: [0.8, 0.88, 1],
  });
  const leftOpacity = progress.interpolate({
    inputRange: [-1, 0, 1],
    outputRange: [0.35, 0.9, 1],
  });

  const rightTranslateX = progress.interpolate({
    inputRange: [-1, 0, 1],
    outputRange: [0, sideOffset, sideOffset * 1.25],
  });
  const rightScale = progress.interpolate({
    inputRange: [-1, 0, 1],
    outputRange: [1, 0.88, 0.8],
  });
  const rightOpacity = progress.interpolate({
    inputRange: [-1, 0, 1],
    outputRange: [1, 0.9, 0.35],
  });

  const hiddenStyle = {
    transform: [{ translateX: 0 }, { scale: 0.8 }],
    opacity: 0,
  };

  return (
    <View style={[styles.reelDeckStage, { height: cardHeight + 16 }]} {...panResponder.panHandlers}>
      {reels.map((reel, index) => {
        const isCenter = index === safeActive;
        const isRight = n > 2 ? index === nextIdx : index === prevIdx;
        const isLeft = n > 2 && index === prevIdx;
        const zIndex = isCenter
          ? (dragDir ? 2 : 4)
          : isLeft
            ? (dragDir === 'right' ? 5 : 2)
            : isRight
              ? (dragDir === 'left' ? 5 : 2)
              : 0;
        const slotStyle = isCenter
          ? { transform: [{ translateX: centerTranslateX }, { scale: centerScale }], opacity: centerOpacity }
          : isLeft
            ? { transform: [{ translateX: leftTranslateX }, { scale: leftScale }], opacity: leftOpacity }
            : isRight
              ? { transform: [{ translateX: rightTranslateX }, { scale: rightScale }], opacity: rightOpacity }
              : hiddenStyle;
        const onPressCard = isCenter
          ? () => onPressActive(safeActive)
          : isLeft
            ? () => commitSwipe('right')
            : isRight
              ? () => commitSwipe('left')
              : undefined;

        return (
          <Animated.View
            key={reel.id}
            pointerEvents={isCenter || isLeft || isRight ? 'auto' : 'none'}
            style={[
              styles.reelAnimatedSlot,
              { width: cardWidth, height: cardHeight, zIndex },
              slotStyle,
            ]}
          >
            <ReelSlide
              reel={reel}
              active={isCenter && !reelModalOpen}
              preload={isLeft || isRight}
              width={cardWidth}
              height={cardHeight}
              onPressCard={onPressCard}
              onOpenSupplier={() => onOpenSupplier(reel)}
            />
          </Animated.View>
        );
      })}
    </View>
  );
}

export default function BuyerDashboard() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width, height: windowHeight } = useWindowDimensions();
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshingError, setRefreshingError] = useState('');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [filterOpen, setFilterOpen] = useState(false);
  const [draftCategory, setDraftCategory] = useState('All');
  const [selectedSupplier, setSelectedSupplier] = useState<Supplier | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [rfqModalVisible, setRfqModalVisible] = useState(false);
  const [rfqSupplier, setRfqSupplier] = useState<{ id?: string; name?: string }>({});
  const [activeTab, setActiveTab] = useState('Dashboard');
  const [headerHeight, setHeaderHeight] = useState(0);
  const [bottomNavHeight, setBottomNavHeight] = useState(0);
  const dashboardScrollRef = useRef<ScrollViewInstance | null>(null);
  const heroSlideRef = useRef<ScrollViewInstance | null>(null);
  const [heroSlideIndex, setHeroSlideIndex] = useState(0);
  const [trendyCollections, setTrendyCollections] = useState<{ id: string; productId: string; name: string; description?: string | null; imageUrl: string; organization: { id: string; name: string; city?: string | null; businessMedia?: { url: string }[] } }[]>([]);
  const [refreshingTrendy, setRefreshingTrendy] = useState(false);
  const [activeTrendyIndex, setActiveTrendyIndex] = useState(1);
  const trendyScrollRef = useRef<ScrollViewInstance | null>(null);
  const [supplierReels, setSupplierReels] = useState<SupplierReel[]>([]);
  const [supplierReelTotal, setSupplierReelTotal] = useState(0);
  const [activeReelIndex, setActiveReelIndex] = useState(0);
  const [reelModalOpen, setReelModalOpen] = useState(false);
  const [reelMuted, setReelMuted] = useState(true);
  const reelViewerKey = useRef<string | null>(null);
  const reelCarouselRef = useRef<ScrollViewInstance | null>(null);
  const reelVerticalListRef = useRef<FlatList<SupplierReel> | null>(null);
  const reelCardWidth = Math.min(Math.round(width * 0.64), 264);
  const reelCardHeight = Math.min(420, Math.max(350, Math.round(reelCardWidth * 1.48)));
  const heroWidth = Math.min(width - 32, 808);
  const heroHeight = 220;
  const supplierRequestId = useRef(0);

  const loadSuppliers = useCallback(async () => {
    const requestId = ++supplierRequestId.current;
    setLoading(true);
    setRefreshingError('');
    try {
      const params = new URLSearchParams();
      if (category !== 'All') params.append('category', category);
      if (search.trim()) params.append('q', search.trim());
      const query = params.toString();
      const data = await apiGet<any[]>(`/suppliers${query ? `?${query}` : ''}`);
      if (requestId !== supplierRequestId.current) return;
      setSuppliers(Array.isArray(data)
        ? data.map(parseSupplier).filter(supplier => !/^sup[abc]\s+org\s+test-/i.test(supplier.name.trim()))
        : []);
    } catch (error) {
      if (requestId !== supplierRequestId.current) return;
      setSuppliers([]);
      setRefreshingError(error instanceof Error ? error.message : 'Unable to load suppliers.');
    } finally {
      setLoading(false);
    }
  }, [category, search]);

  useEffect(() => {
    const timer = setTimeout(() => { void loadSuppliers(); }, 400);
    return () => clearTimeout(timer);
  }, [loadSuppliers]);
  useRealtimeRefresh(loadSuppliers, ['supplier:updated', 'catalog:updated', 'catalog:moderated']);

  const visibleSuppliers = useMemo(() => suppliers, [suppliers]);
  const displayedTrendingCollections = trendyCollections.slice(0, 10);
  const trendyAvailableWidth = Math.min(width, 840) - 32 - 16;
  const trendyCardWidth = Math.max(92, Math.floor(trendyAvailableWidth / 3.12));
  const trendyCenterWidth = Math.max(trendyCardWidth, trendyAvailableWidth - trendyCardWidth * 2);
  const trendyCardHeight = Math.round(trendyCardWidth * 1.5);
  const trendyCenterHeight = Math.round(trendyCenterWidth * 1.5);
  const safeActiveTrendy = displayedTrendingCollections.length
    ? Math.min(displayedTrendingCollections.length - 1, activeTrendyIndex)
    : 0;
  const refreshTrendingCollections = useCallback(async () => {
    const nextSeed = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    setRefreshingTrendy(true);
    try {
      const result = await apiGet<{ items?: typeof trendyCollections; total?: number }>(`/trendy-collections?page=1&limit=24&seed=${encodeURIComponent(nextSeed)}`);
      setTrendyCollections(Array.isArray(result?.items) ? result.items : []);
    } catch {
      Alert.alert('Unable to refresh collections', 'Please try again.');
    } finally {
      setRefreshingTrendy(false);
    }
  }, []);
  useEffect(() => { void refreshTrendingCollections(); }, [refreshTrendingCollections]);

  const getReelViewerKey = useCallback(async () => {
    if (reelViewerKey.current) return reelViewerKey.current;
    let key = await SecureStore.getItemAsync('sg_reel_viewer_key');
    if (!key) {
      key = `buyer-${Date.now()}-${Math.random().toString(36).slice(2, 14)}`;
      await SecureStore.setItemAsync('sg_reel_viewer_key', key);
    }
    reelViewerKey.current = key;
    return key;
  }, []);

  const refreshSupplierReels = useCallback(async () => {
    try {
      const viewerKey = await getReelViewerKey();
      const seed = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      const result = await apiGet<{ items?: SupplierReel[]; total?: number; hasMore?: boolean }>(`/reels/feed?limit=5&seed=${encodeURIComponent(seed)}&viewerKey=${encodeURIComponent(viewerKey)}`);
      const rawItems = Array.isArray(result?.items) ? result.items : [];
      const shuffled = shuffleReels(rawItems);
      setSupplierReels(shuffled);
      setSupplierReelTotal(Number(result?.total || 0));
      setActiveReelIndex(shuffled.length > 1 ? 1 : 0);
    } catch {
      // Keep the last successfully loaded feed visible if a refresh request fails.
    }
  }, [getReelViewerKey]);

  const trackReelEvent = useCallback(async (reelId: string, eventType: 'IMPRESSION' | 'VIEW' | 'CLICK', watchSeconds = 0) => {
    try {
      const viewerKey = await getReelViewerKey();
      const eventKey = `${viewerKey}-${reelId}-${eventType}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      await apiPost(`/reels/${reelId}/events`, { eventKey, viewerKey, eventType, watchSeconds }, 12000);
    } catch {
      // Analytics failures must never interrupt video playback.
    }
  }, [getReelViewerKey]);

  useEffect(() => { void refreshSupplierReels(); }, [refreshSupplierReels]);

  const openVerticalReels = useCallback((startIndex: number) => {
    setActiveReelIndex(startIndex);
    setReelModalOpen(true);
    requestAnimationFrame(() => {
      reelVerticalListRef.current?.scrollToIndex({ index: startIndex, animated: false });
    });
  }, []);

  useEffect(() => {
    const activeReel = supplierReels[activeReelIndex];
    if (!activeReel) return;
    void trackReelEvent(activeReel.id, 'IMPRESSION');
    const timer = setTimeout(() => { void trackReelEvent(activeReel.id, 'VIEW', 3); }, 3000);
    return () => clearTimeout(timer);
  }, [supplierReels, activeReelIndex, trackReelEvent]);

  useEffect(() => {
    const timer = setInterval(() => {
      setHeroSlideIndex(current => {
        const next = (current + 1) % HERO_SLIDES.length;
        heroSlideRef.current?.scrollTo({ x: next * heroWidth, animated: true });
        return next;
      });
    }, 4200);
    return () => clearInterval(timer);
  }, [heroWidth]);

  const confirmLogout = () => {
    Alert.alert('Logout', 'Are you sure you want to logout from STITCHGRID?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Logout', style: 'destructive', onPress: async () => {
        try {
          await clearSession();
          router.replace('/' as any);
        } catch {
          Alert.alert('Logout failed', 'Please try again.');
        }
      } },
    ]);
  };

  const openNextPage = (tab: string) => {
    setMenuOpen(false);
    if (tab === 'Home') {
      setActiveTab('Dashboard');
      return;
    }
    const routes: Record<string, string> = {
      Requests: 'requests',
      'My Requests': 'requests',
      'My Offers': 'offers',
      Orders: 'orders',
      'My Orders': 'orders',
      'Order Tracking': 'tracking',
      Samples: 'samples',
      Chat: 'chat',
      Payments: 'payments',
      Settings: 'organization-settings',
      'Organization Settings': 'organization-settings',
    };
    const section = routes[tab];
    if (section) {
      setActiveTab(tab);
      router.push({ pathname: '/buyer/[section]', params: { section } } as any);
    }
  };

  return (
    <View style={styles.screen}>
      <AppHeader
        role="BUYER"
        activeSection="home"
        showCart
        buyerHomeHeader
        onLayout={(event) => setHeaderHeight(event.nativeEvent.layout.height)}
      />

      {/* Products / Manufacturers switcher removed. Manufacturers page is temporarily disabled. */}
      {false ? ( /* TEMPORARILY DISABLED: complete Manufacturers page; restore only when requested. */
      <ScrollView
        ref={dashboardScrollRef}
        style={{ flex: 1, minHeight: 0 }}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshingTrendy} onRefresh={() => { void refreshTrendingCollections(); void refreshSupplierReels(); }} tintColor={PURPLE} colors={[PURPLE]} />}
      >
        <View style={[styles.hero, { width: heroWidth, height: heroHeight, alignSelf: 'center' }]}> 
          <ScrollView
            ref={heroSlideRef}
            horizontal
            pagingEnabled
            scrollEnabled
            showsHorizontalScrollIndicator={false}
            removeClippedSubviews={false}
            style={{ position: 'absolute', top: 0, left: 0, right: 0, height: heroHeight, zIndex: 0 }}
            contentContainerStyle={{ flexDirection: 'row', width: heroWidth * HERO_SLIDES.length, height: heroHeight }}
            onMomentumScrollEnd={(event) => setHeroSlideIndex(Math.round(event.nativeEvent.contentOffset.x / heroWidth))}
          >
            {HERO_SLIDES.map((slide, index) => (
              <Image
                key={index}
                source={slide.image}
                style={{ width: heroWidth, height: heroHeight, backgroundColor: slide.tint }}
                resizeMode="cover"
                fadeDuration={0}
              />
            ))}
          </ScrollView>
          <Text style={styles.heroTitle}>Source Garments, Fabrics &amp; Trims Directly from Verified Suppliers</Text>

          <Pressable style={styles.postRfqButton} onPress={() => dashboardScrollRef.current?.scrollTo({ y: 300, animated: true })}>
            <Text style={styles.postRfqText}>Find Suppliers</Text>
            <MaterialCommunityIcons name="chevron-right" size={18} color="#FFFFFF" />
          </Pressable>
          <View style={styles.heroDots}>
            {HERO_SLIDES.map((_, index) => <View key={index} style={[styles.heroDot, heroSlideIndex === index && styles.heroDotActive]} />)}
          </View>
        </View>

        <View style={styles.categoryGrid}>
          {([
            { category: 'Garments', image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486931/stitchgrid/static/mobile/mobile/categories/garments.png" } },
            { category: 'Fabrics', image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486929/stitchgrid/static/mobile/mobile/categories/fabrics.png" } },
            { category: 'Trims', image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486933/stitchgrid/static/mobile/mobile/categories/trims.png" } },
            { category: 'Sampling', image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486932/stitchgrid/static/mobile/mobile/categories/sampling.png" } },
          ] as const).map(({ category, image }) => (
            <View key={category} style={styles.categoryButtonShadow}>
              <Pressable
                style={({ pressed }) => [styles.categoryButton, pressed && styles.categoryButtonPressed]}
                onPress={() => category === 'Garments' ? router.push('/buyer/garments' as any) : category === 'Fabrics' ? router.push('/buyer/fabrics' as any) : category === 'Trims' ? router.push('/buyer/trims' as any) : router.push('/buyer/sampling' as any)}
                accessibilityRole="button"
                accessibilityLabel={category}
                android_ripple={{ color: '#F8E0C8' }}
              >
                <Image
                  source={image}
                  style={styles.categoryButtonArtwork}
                  resizeMode="contain"
                  fadeDuration={0}
                  resizeMethod="resize"
                />
              </Pressable>
            </View>
          ))}
        </View>

        <View style={styles.trendySection}>
          <View style={styles.trendyHeader}>
            <View style={styles.trendyTitleBlock}>
              <View style={styles.trendyTitleRow}>
                <Text style={styles.trendyTitle}>Trending Collection</Text>
                <MaterialCommunityIcons name="crown" size={19} color="#D68B0E" />
              </View>
              <Text style={styles.trendySubtitle}>Explore popular products from trusted suppliers</Text>
            </View>
            <Pressable onPress={() => router.push('/buyer/trendy-collections' as any)} style={styles.trendyViewAll}>
              <Text style={styles.trendyViewAllText}>View All</Text>
              <MaterialCommunityIcons name="arrow-right" size={16} color={PURPLE} />
            </Pressable>
          </View>
          {displayedTrendingCollections.length ? (
            <>
              <ScrollView
                ref={trendyScrollRef}
                horizontal
                showsHorizontalScrollIndicator={false}
                decelerationRate="fast"
                snapToInterval={trendyCardWidth + 8}
                contentContainerStyle={styles.trendyList}
                onScroll={event => {
                  const step = trendyCardWidth + 8;
                  const offsetX = event.nativeEvent.contentOffset.x;
                  const centerOffset = displayedTrendingCollections.length >= 3 ? 1 : 0;
                  const idx = Math.min(
                    displayedTrendingCollections.length - 1,
                    Math.max(0, Math.round(offsetX / step) + centerOffset),
                  );
                  if (idx !== activeTrendyIndex) setActiveTrendyIndex(idx);
                }}
                scrollEventThrottle={32}
              >
                {displayedTrendingCollections.map((collection, index) => {
                  const isHighlighted = index === safeActiveTrendy;
                  const cardImg = collection.imageUrl.startsWith('http')
                    ? collection.imageUrl
                    : `${API_BASE_URL.replace('/api', '')}${collection.imageUrl.startsWith('/') ? '' : '/'}${collection.imageUrl}`;
                  return (
                    <Pressable
                      key={collection.id}
                      style={[
                        styles.trendyCard,
                        {
                          width: isHighlighted ? trendyCenterWidth : trendyCardWidth,
                          height: isHighlighted ? trendyCenterHeight : trendyCardHeight,
                        },
                        isHighlighted && styles.trendyCardActive,
                      ]}
                      onPress={() => router.push({ pathname: '/buyer/product/[productId]', params: { productId: collection.productId } } as any)}
                    >
                      <Image source={{ uri: cardImg }} style={styles.trendyImage} resizeMode="cover" />
                      <LinearGradient
                        pointerEvents="none"
                        colors={['transparent', 'rgba(23, 24, 28, 0.62)']}
                        locations={[0.42, 1]}
                        style={styles.trendyNameGradient}
                      />
                      {isHighlighted && (
                        <View style={styles.trendyCrownBadge}>
                          <MaterialCommunityIcons name="crown" size={13} color="#FFFFFF" />
                        </View>
                      )}
                      <Text numberOfLines={2} style={styles.trendyCollectionName}>{collection.name || collection.organization.name}</Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
              <View style={styles.trendyDotsRow}>
                {displayedTrendingCollections.map((collection, index) => {
                  const active = index === safeActiveTrendy;
                  return (
                    <Pressable
                      key={collection.id}
                      onPress={() => {
                        setActiveTrendyIndex(index);
                        const step = trendyCardWidth + 8;
                        const targetOffset = Math.max(0, (index - (displayedTrendingCollections.length >= 3 ? 1 : 0)) * step);
                        trendyScrollRef.current?.scrollTo({ x: targetOffset, animated: true });
                      }}
                    >
                      <View style={[styles.trendyDot, active && styles.trendyDotActive]} />
                    </Pressable>
                  );
                })}
              </View>
            </>
          ) : (
            <View style={styles.trendyEmpty}><MaterialCommunityIcons name="crown-outline" size={21} color="#8F877D" /><Text style={styles.trendyEmptyText}>Featured supplier collections will appear here after admin approval.</Text></View>
          )}
        </View>

        <View style={styles.marketplaceQuickFilters}>
          <Pressable style={styles.marketplaceQuickFilterItem} onPress={() => Alert.alert('Sort products', 'Choose how you want to sort products.', [
            { text: 'Recommended', onPress: () => router.push({ pathname: '/buyer/products', params: { sort: 'ALL' } } as any) },
            { text: 'Newest', onPress: () => router.push({ pathname: '/buyer/products', params: { sort: 'NEWEST' } } as any) },
            { text: 'Popular', onPress: () => router.push({ pathname: '/buyer/products', params: { sort: 'POPULAR' } } as any) },
            { text: 'Lowest MOQ', onPress: () => router.push({ pathname: '/buyer/products', params: { sort: 'LOW_MOQ' } } as any) },
            { text: 'Cancel', style: 'cancel' },
          ])}>
            <MaterialCommunityIcons name="sort" size={17} color="#17181C" />
            <Text style={styles.marketplaceQuickFilterText}>Sort</Text>
          </Pressable>
          <View style={styles.marketplaceQuickFilterDivider} />
          <Pressable style={styles.marketplaceQuickFilterItem} onPress={() => Alert.alert('Choose category', 'Browse products by category.', [
            { text: 'Garments', onPress: () => router.push({ pathname: '/buyer/products', params: { businessCategory: 'Garments' } } as any) },
            { text: 'Fabrics', onPress: () => router.push({ pathname: '/buyer/products', params: { businessCategory: 'Fabrics' } } as any) },
            { text: 'Trims', onPress: () => router.push({ pathname: '/buyer/products', params: { businessCategory: 'Trims' } } as any) },
            { text: 'Sampling', onPress: () => router.push({ pathname: '/buyer/products', params: { businessCategory: 'Sampling' } } as any) },
            { text: 'Cancel', style: 'cancel' },
          ])}>
            <Text style={styles.marketplaceQuickFilterText}>Category</Text>
            <MaterialCommunityIcons name="chevron-down" size={16} color="#17181C" />
          </Pressable>
          <View style={styles.marketplaceQuickFilterDivider} />
          <Pressable style={styles.marketplaceQuickFilterItem} onPress={() => Alert.alert('Choose gender', 'Filter garment products by gender.', [
            { text: 'Men', onPress: () => router.push({ pathname: '/buyer/products', params: { gender: 'Men' } } as any) },
            { text: 'Women', onPress: () => router.push({ pathname: '/buyer/products', params: { gender: 'Women' } } as any) },
            { text: 'Kids', onPress: () => router.push({ pathname: '/buyer/products', params: { gender: 'Kids' } } as any) },
            { text: 'Unisex', onPress: () => router.push({ pathname: '/buyer/products', params: { gender: 'Unisex' } } as any) },
            { text: 'Cancel', style: 'cancel' },
          ])}>
            <Text style={styles.marketplaceQuickFilterText}>Gender</Text>
            <MaterialCommunityIcons name="chevron-down" size={16} color="#17181C" />
          </Pressable>
          <View style={styles.marketplaceQuickFilterDivider} />
          <Pressable style={styles.marketplaceQuickFilterItem} onPress={() => router.push({ pathname: '/buyer/products', params: { openFilters: '1' } } as any)}>
            <MaterialCommunityIcons name="tune-variant" size={16} color="#17181C" />
            <Text style={styles.marketplaceQuickFilterText}>Filters</Text>
          </Pressable>
        </View>

        <View style={styles.productCategoriesSection}>
          <Text style={styles.productCategoriesTitle}>Product Categories</Text>

          <View style={styles.productCategorySection}>
            <View style={styles.productCategoryHeader}>
              <Text style={styles.productCategoryTitle}>Garments</Text>
              <Pressable
                onPress={() => router.push('/buyer/popular-categories' as any)}
                style={styles.productCategoryViewAll}
                accessibilityRole="button"
                accessibilityLabel="View all garment categories"
              >
                <Text style={styles.productCategoryViewAllText}>View All</Text>
                <MaterialCommunityIcons name="chevron-right" size={18} color={PURPLE} />
              </Pressable>
            </View>
            <View style={styles.productCategoryGrid}>
              {([
                { label: 'T-Shirts', image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486864/stitchgrid/static/frontend/frontend/categories/garments/tshirts-icon.png" } },
                { label: 'Dresses', image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486935/stitchgrid/static/mobile/mobile/categories/clothing/dress.png" } },
                { label: 'Shirts', image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486858/stitchgrid/static/frontend/frontend/categories/garments/shirt-icon.png" } },
              ] as const).map(item => (
                <Pressable
                  key={item.label}
                  style={({ pressed }) => [styles.productCategoryItem, pressed && styles.productCategoryItemPressed]}
                  onPress={() => router.push({ pathname: '/buyer/products', params: { category: item.label, businessCategory: 'Garments' } } as any)}
                  accessibilityRole="button"
                  accessibilityLabel={`Browse ${item.label}`}
                >
                  <View style={styles.productCategoryArtwork}>
                    <Image source={item.image} style={styles.productCategoryPhoto} resizeMode="contain" />
                  </View>
                  <Text style={styles.productCategoryLabel} numberOfLines={1}>{item.label}</Text>
                </Pressable>
              ))}
            </View>
          </View>

          <View style={styles.productCategorySection}>
            <View style={styles.productCategoryHeader}>
              <Text style={styles.productCategoryTitle}>Fabrics</Text>
              <Pressable
                onPress={() => router.push('/buyer/fabric-categories' as any)}
                style={styles.productCategoryViewAll}
                accessibilityRole="button"
                accessibilityLabel="View all fabric categories"
              >
                <Text style={styles.productCategoryViewAllText}>View All</Text>
                <MaterialCommunityIcons name="chevron-right" size={18} color={PURPLE} />
              </Pressable>
            </View>
            <View style={styles.productCategoryGrid}>
              {([
                { label: 'Denim', image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486942/stitchgrid/static/mobile/mobile/categories/fabrics/denim.png" }, tint: '#E6F0FC' },
                { label: 'Woven', image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486850/stitchgrid/static/frontend/frontend/categories/fabrics/woven.png" }, tint: '#E8F6EF' },
                { label: 'Knitted', image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486944/stitchgrid/static/mobile/mobile/categories/fabrics/knitted.png" }, tint: '#E9DCCB' },
              ] as const).map(item => (
                <Pressable
                  key={item.label}
                  style={({ pressed }) => [styles.productCategoryItem, pressed && styles.productCategoryItemPressed]}
                  onPress={() => router.push({ pathname: '/buyer/products', params: { category: item.label, businessCategory: 'Fabrics' } } as any)}
                  accessibilityRole="button"
                  accessibilityLabel={`Browse ${item.label} fabrics`}
                >
                  <View style={[styles.productCategoryArtwork, { backgroundColor: item.tint }]}>
                    <Image source={item.image} style={styles.productCategoryPhoto} resizeMode="contain" />
                  </View>
                  <Text style={styles.productCategoryLabel} numberOfLines={1}>{item.label}</Text>
                </Pressable>
              ))}
            </View>
          </View>

          <View style={styles.productCategorySection}>
            <View style={styles.productCategoryHeader}>
              <Text style={styles.productCategoryTitle}>Trims</Text>
              <Pressable
                onPress={() => router.push('/buyer/trim-categories' as any)}
                style={styles.productCategoryViewAll}
                accessibilityRole="button"
                accessibilityLabel="View all trims categories"
              >
                <Text style={styles.productCategoryViewAllText}>View All</Text>
                <MaterialCommunityIcons name="chevron-right" size={18} color={PURPLE} />
              </Pressable>
            </View>
            <View style={styles.productCategoryGrid}>
              {([
                { label: 'Zippers', image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486959/stitchgrid/static/mobile/mobile/categories/trims/zippers.png" }, tint: '#E9DCCB' },
                { label: 'Buttons', image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486950/stitchgrid/static/mobile/mobile/categories/trims/buttons.png" }, tint: '#FFF2DD' },
                { label: 'Threads', image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486957/stitchgrid/static/mobile/mobile/categories/trims/threads.png" }, tint: '#FBEAF0' },
              ] as const).map(item => (
                <Pressable
                  key={item.label}
                  style={({ pressed }) => [styles.productCategoryItem, pressed && styles.productCategoryItemPressed]}
                  onPress={() => router.push({ pathname: '/buyer/products', params: { category: item.label, businessCategory: 'Trims' } } as any)}
                  accessibilityRole="button"
                  accessibilityLabel={`Browse ${item.label}`}
                >
                  <View style={[styles.productCategoryArtwork, { backgroundColor: item.tint }]}>
                    <Image source={item.image} style={styles.productCategoryPhoto} resizeMode="contain" />
                  </View>
                  <Text style={styles.productCategoryLabel} numberOfLines={1}>{item.label}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        </View>

        <View style={styles.reelsSection}>
          <View style={styles.reelsHeader}>
            <View style={{ flex: 1 }}>
              <Text style={styles.reelsTitle}>Viral Trends This Week</Text>
              <Text style={styles.reelsSubtitle}>{supplierReelTotal ? `${supplierReelTotal} approved collection videos from verified suppliers` : 'Collections from verified supplier companies'}</Text>
            </View>
            <Pressable onPress={() => void refreshSupplierReels()} style={styles.reelsRefresh}>
              <MaterialCommunityIcons name="refresh" size={17} color={PURPLE} />
              <Text style={styles.reelsRefreshText}>Refresh</Text>
            </Pressable>
          </View>
          {supplierReels.length ? (
            <>
                    <ReelStackedDeck
                reels={supplierReels.slice(0, 5)}
                activeIndex={activeReelIndex}
                cardWidth={reelCardWidth}
                cardHeight={reelCardHeight}
                containerWidth={width - 32}
                reelModalOpen={reelModalOpen}
                onChangeIndex={setActiveReelIndex}
                onPressActive={openVerticalReels}
                onOpenSupplier={reel => {
                  void trackReelEvent(reel.id, 'CLICK');
                  router.push({ pathname: '/buyer/supplier/[organizationId]', params: { organizationId: reel.organization.id } } as any);
                }}
              />
              <View style={styles.reelControlsRow}>
                <View style={styles.reelDots}>
                  {supplierReels.slice(0, 5).map((reel, index) => (
                    <Pressable key={reel.id} onPress={() => setActiveReelIndex(index)}>
                      <View style={[styles.reelDot, index === activeReelIndex && styles.reelDotActive]} />
                    </Pressable>
                  ))}
                </View>
                <Pressable style={styles.watchReelsButton} onPress={() => openVerticalReels(activeReelIndex)}>
                  <MaterialCommunityIcons name="gesture-swipe-up" size={16} color={PURPLE} />
                  <Text style={styles.watchReelsText}>Swipe Up Reels</Text>
                </Pressable>
              </View>
              <View style={styles.reelsFairNote}>
                <MaterialCommunityIcons name="shuffle-variant" size={17} color={PURPLE} />
                <Text style={styles.reelsFairText}>Different supplier collections are rotated for every buyer and refresh.</Text>
              </View>
            </>
          ) : (
            <View style={styles.reelsEmpty}>
              <MaterialCommunityIcons name="movie-play-outline" size={27} color="#6E685F" />
              <Text style={styles.reelsEmptyTitle}>Supplier Reels are coming soon</Text>
              <Text style={styles.reelsEmptyText}>Approved collection videos from verified suppliers will appear here.</Text>
            </View>
          )}
        </View>

        <View style={styles.searchRow}>
          <View style={styles.searchBox}>
            <MaterialCommunityIcons name="magnify" size={22} color="#6E685F" />
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder="Search by name, capability or location."
              placeholderTextColor={ui.muted}
              style={styles.searchInput}
              returnKeyType="search"
              autoCapitalize="none"
            />
            {search.length > 0 && <Pressable onPress={() => setSearch('')}><MaterialCommunityIcons name="close-circle" size={20} color="#8F877D" /></Pressable>}
          </View>
          <Pressable style={styles.filterButton} onPress={() => { setDraftCategory(category); setFilterOpen(true); }}>
            <MaterialCommunityIcons name="tune-variant" size={21} color={PURPLE} />
          </Pressable>
        </View>

        {category !== 'All' && <View style={styles.activeFilter}><Text style={styles.activeFilterText}>{category}</Text><Pressable onPress={() => setCategory('All')}><MaterialCommunityIcons name="close-circle" size={18} color={PURPLE} /></Pressable></View>}

        {loading ? (
          <ListSkeleton count={3} />
        ) : refreshingError ? (
          <View style={styles.emptyState}>
            <MaterialCommunityIcons name="cloud-alert-outline" size={34} color="#6E685F" />
            <Text style={styles.emptyTitle}>Couldn't load suppliers</Text>
            <Text style={styles.emptyText}>{refreshingError}</Text>
            <Pressable onPress={() => void loadSuppliers()} style={styles.retryButton}><Text style={styles.retryText}>Try again</Text></Pressable>
          </View>
        ) : visibleSuppliers.length === 0 ? (
          <View style={styles.emptyState}>
            <MaterialCommunityIcons name="factory" size={34} color="#8F877D" />
            <Text style={styles.emptyTitle}>No production partners found</Text>
            <Text style={styles.emptyText}>Try adjusting your search terms or category filter.</Text>
            <Pressable onPress={() => { setSearch(''); setCategory('All'); }} style={styles.retryButton}><Text style={styles.retryText}>Reset filters</Text></Pressable>
          </View>
        ) : (
          <View style={{ gap: 16, paddingBottom: 20 }}>
            {visibleSuppliers.map(supplier => <SupplierCard key={supplier.id} supplier={supplier} onPress={() => router.push({ pathname: '/buyer/supplier/[organizationId]', params: { organizationId: supplier.organizationId } } as any)} />)}
          </View>
        )}
      </ScrollView>
      ) : (
        <View style={{ flex: 1, minHeight: 0 }}>
          <BuyerProductMarketplaceScreen />
        </View>
      )}

      <AppBottomNav role="BUYER" activeSection="home" onNavigate={(section) => {
        if (section === 'rfq') { setRfqSupplier({}); setRfqModalVisible(true); return; }
        if (section === 'cart') { router.push('/buyer/cart' as any); return; }
        if (section === 'offers') { openNextPage('My Offers'); return; }
        if (section === 'orders') { openNextPage('Orders'); return; }
        if (section === 'chat') { openNextPage('Chat'); return; }
        if (section === 'profile') return;
        openNextPage('Home');
      }} onLayout={event => setBottomNavHeight(event.nativeEvent.layout.height)} />

      <Modal visible={filterOpen} transparent animationType="slide" onRequestClose={() => setFilterOpen(false)}>
        <Pressable style={styles.modalBackdrop} onPress={() => setFilterOpen(false)}>
          <Pressable style={styles.sheet} onPress={() => {}}>
            <View style={styles.dragHandle} />
            <View style={styles.sheetHeader}><Text style={styles.sheetTitle}>Select Category</Text><Pressable onPress={() => setFilterOpen(false)}><MaterialCommunityIcons name="close" size={23} color="#6E685F" /></Pressable></View>
            {FILTERS.map(item => {
              const active = draftCategory === item.value;
              return <Pressable key={item.value} style={styles.filterOption} onPress={() => setDraftCategory(item.value)}>
                <Text style={[styles.filterOptionText, active && { color: PURPLE, fontWeight: '800' }]}>{item.label}</Text>
                <MaterialCommunityIcons name={active ? 'checkbox-marked' : 'checkbox-blank-outline'} size={23} color={active ? PURPLE : '#8F877D'} />
              </Pressable>;
            })}
            <View style={styles.sheetActions}>
              <Pressable style={styles.clearButton} onPress={() => setDraftCategory('All')}><Text style={styles.clearText}>Clear</Text></Pressable>
              <Pressable style={styles.applyButton} onPress={() => { setCategory(draftCategory); setFilterOpen(false); }}><Text style={styles.applyText}>Apply</Text></Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      <Modal visible={!!selectedSupplier} transparent animationType="slide" onRequestClose={() => setSelectedSupplier(null)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.profileSheet}>
            <View style={styles.sheetHeader}>
              <Text numberOfLines={1} style={styles.sheetTitle}>{selectedSupplier?.name}</Text>
              <Pressable onPress={() => setSelectedSupplier(null)}><MaterialCommunityIcons name="close" size={23} color="#6E685F" /></Pressable>
            </View>
            {selectedSupplier && (
              <ScrollView showsVerticalScrollIndicator={false}>
                <View style={styles.profileSummary}>
                  <View style={styles.factoryPhoto}>{selectedSupplier.logoUrl ? <Image source={{ uri: selectedSupplier.logoUrl }} style={styles.supplierLogo} resizeMode="contain" /> : <MaterialCommunityIcons name="factory" size={22} color={PURPLE} />}</View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.profileName}>{selectedSupplier.name}</Text>
                    <Text style={styles.locationText}>{selectedSupplier.city}{selectedSupplier.address ? ` · ${selectedSupplier.address}` : ''}</Text>
                  </View>
                </View>
                <Text style={styles.detailHeading}>ABOUT SUPPLIER & CAPABILITIES</Text>
                <Text style={styles.description}>{selectedSupplier.description}</Text>
                <View style={styles.detailGrid}>
                  <View style={styles.detailBox}><Text style={styles.statLabel}>Minimum Order (MOQ)</Text><Text style={styles.statValue}>{selectedSupplier.moq}</Text></View>
                  <View style={styles.detailBox}><Text style={styles.statLabel}>Capacity / Range</Text><Text style={styles.statValue}>{selectedSupplier.capacity}</Text></View>
                  <View style={styles.detailBox}><Text style={styles.statLabel}>Years in Business</Text><Text style={styles.statValue}>{selectedSupplier.yearsInBusiness ?? '—'}</Text></View>
                  <View style={styles.detailBox}><Text style={styles.statLabel}>Sample Development</Text><Text style={styles.statValue}>{selectedSupplier.sampleDevelopment ? 'Available' : 'Not specified'}</Text></View>
                </View>
                {!!selectedSupplier.fabricExpertise.length && <><Text style={styles.detailHeading}>FABRIC EXPERTISE</Text><Text style={styles.description}>{selectedSupplier.fabricExpertise.join(' · ')}</Text></>}
                {!!selectedSupplier.additionalCapabilities.length && <><Text style={styles.detailHeading}>ADDITIONAL CAPABILITIES</Text><Text style={styles.description}>{selectedSupplier.additionalCapabilities.join(' · ')}</Text></>}
                {!!selectedSupplier.catalog.length && <>
                  <Text style={styles.detailHeading}>VERIFIED PRODUCTION CATALOG</Text>
                  {selectedSupplier.catalog.map((item, index) => <View key={index} style={styles.catalogRow}><View style={{ flex: 1 }}><Text style={styles.catalogName}>{item.name}</Text>{!!item.moq && <Text style={styles.statLabel}>MOQ: {item.moq} units</Text>}</View><Text style={styles.catalogPrice}>{item.price}</Text></View>)}
                </>}
                <Pressable style={styles.directRfqButton} onPress={() => { const supplier = selectedSupplier; setSelectedSupplier(null); setRfqSupplier({ id: supplier.organizationId, name: supplier.name }); setRfqModalVisible(true); }}>
                  <MaterialCommunityIcons name="send" size={19} color="#fff" /><Text style={styles.directRfqText}>Send Direct RFQ to this Supplier</Text>
                </Pressable>
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>

      <Modal visible={reelModalOpen} animationType="slide" statusBarTranslucent onRequestClose={() => setReelModalOpen(false)}>
        <View style={styles.verticalReelModal}>
          <FlatList
            ref={reelVerticalListRef}
            data={supplierReels}
            keyExtractor={item => item.id}
            pagingEnabled
            showsVerticalScrollIndicator={false}
            decelerationRate="fast"
            snapToInterval={windowHeight}
            snapToAlignment="start"
            getItemLayout={(_, index) => ({ length: windowHeight, offset: windowHeight * index, index })}
            onMomentumScrollEnd={event => {
              const nextIdx = Math.max(0, Math.min(supplierReels.length - 1, Math.round(event.nativeEvent.contentOffset.y / windowHeight)));
              setActiveReelIndex(nextIdx);
            }}
            renderItem={({ item, index }) => (
              <View style={{ width, height: windowHeight, backgroundColor: '#0B0712' }}>
                <ReelSlide
                  reel={item}
                  active={reelModalOpen && index === activeReelIndex}
                  width={width}
                  height={windowHeight}
                  muted={reelMuted}
                  fullscreen
                  onOpenSupplier={() => {
                    setReelModalOpen(false);
                    void trackReelEvent(item.id, 'CLICK');
                    router.push({ pathname: '/buyer/supplier/[organizationId]', params: { organizationId: item.organization.id } } as any);
                  }}
                />
                {index < supplierReels.length - 1 && (
                  <View style={[styles.swipeUpHint, { bottom: Math.max(insets.bottom, 16) }]} pointerEvents="none">
                    <MaterialCommunityIcons name="chevron-double-up" size={18} color="rgba(255,255,255,0.85)" />
                    <Text style={styles.swipeUpHintText}>Swipe up for next reel</Text>
                  </View>
                )}
              </View>
            )}
          />
          <View style={[styles.verticalModalTopControls, { top: Math.max(insets.top, 14) }]}>
            <Pressable style={styles.verticalModalBtn} onPress={() => setReelModalOpen(false)} accessibilityRole="button" accessibilityLabel="Close reels">
              <MaterialCommunityIcons name="close" size={22} color="#FFFFFF" />
            </Pressable>
            <Pressable style={styles.verticalModalBtn} onPress={() => setReelMuted(m => !m)} accessibilityRole="button" accessibilityLabel={reelMuted ? 'Unmute reel' : 'Mute reel'}>
              <MaterialCommunityIcons name={reelMuted ? 'volume-off' : 'volume-high'} size={21} color="#FFFFFF" />
            </Pressable>
          </View>
        </View>
      </Modal>

      <CreateRfqModal
        visible={rfqModalVisible}
        onClose={() => setRfqModalVisible(false)}
        supplierOrgId={rfqSupplier.id}
        supplierName={rfqSupplier.name}
        onSuccess={() => {
          setRfqModalVisible(false);
          router.push({ pathname: '/buyer/[section]', params: { section: 'requests' } } as any);
        }}
      />


    </View>
  );
}

const styles = StyleSheet.create({
  screen:{flex:1,backgroundColor:ui.canvas},
  marketplaceSwitcher:{width:'100%',maxWidth:840,alignSelf:'center',minHeight:52,marginTop:10,marginBottom:2,padding:4,borderRadius:999,backgroundColor:'#F8E0C8',borderWidth:1,borderColor:'#E9DCCB',flexDirection:'row',alignItems:'center',gap:4},
  marketplaceTab:{flex:1,minHeight:42,borderRadius:999,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:7,paddingHorizontal:8},
  marketplaceTabActive:{backgroundColor:PURPLE,shadowColor:PURPLE,shadowOpacity:.18,shadowRadius:5,shadowOffset:{width:0,height:2},elevation:3},
  marketplaceTabText:{fontSize:14,fontWeight:'800',color:'#17181C'},
  marketplaceTabTextActive:{color:'#FFFFFF'},
  productsBlankView:{flex:1,backgroundColor:ui.canvas},
  header:{minHeight:70,backgroundColor:ui.surface,borderBottomWidth:1,borderBottomColor:ui.border,paddingHorizontal:14,paddingBottom:6,flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:6,zIndex:2},
  headerIcon:{width:30,alignItems:'flex-start',justifyContent:'center'},
  headerLogo:{height:36,flexShrink:1},
  headerActions:{flexDirection:'row',alignItems:'center',gap:9},
  roundHeaderButton:{width:38,height:38,borderRadius:19,backgroundColor:ui.accentSoft,alignItems:'center',justifyContent:'center',position:'relative'},
  notificationBadge:{position:'absolute',right:-1,top:-4,width:25,height:25,borderRadius:13,backgroundColor:'#D62828',alignItems:'center',justifyContent:'center',borderWidth:1,borderColor:ui.surface},
  notificationText:{fontSize: 13,fontWeight: '700',color:ui.surface},
  scrollContent:{paddingHorizontal:16,paddingTop:16,paddingBottom:20,gap:16,width:'100%',maxWidth:840,alignSelf:'center'},
  hero:{height:220,backgroundColor:'#5C5852',borderRadius:16,overflow:'hidden',paddingHorizontal:20,paddingVertical:15,justifyContent:'center',shadowColor:'#D68B0E',shadowOpacity:0.12,shadowRadius:9,shadowOffset:{width:0,height:5},elevation:2},
  heroSlide:{height:220,alignItems:'flex-end',justifyContent:'center',paddingRight:4},
  heroSlideImage:{position:'absolute',left:0,top:0,width:'100%',height:'100%',opacity:1},
  heroDots:{position:'absolute',bottom:10,left:0,right:0,flexDirection:'row',justifyContent:'center',gap:6},
  heroDot:{width:6,height:6,borderRadius:3,backgroundColor:'rgba(255,255,255,0.45)'},
  heroDotActive:{width:18,backgroundColor:'#FFFFFF'},

  heroTitle:{fontSize:18,lineHeight:22,fontWeight:'600',letterSpacing:-.2,color:'#FFFFFF',maxWidth:'58%',zIndex:2},

  heroSubtitle:{fontSize:15,lineHeight:22,color:ui.body,marginTop:9,maxWidth:380},
  postRfqButton:{alignSelf:'flex-start',height:34,paddingHorizontal:14,backgroundColor:'#D68B0E',borderRadius:20,marginTop:10,flexDirection:'row',alignItems:'center',gap:5,zIndex:2},
  postRfqText:{fontSize:13,fontWeight:'700',color:ui.surface},
  categoryGrid:{width:'104%',marginLeft:'-2%',flexDirection:'row',gap:6},
  categoryButtonShadow:{flex:1,aspectRatio:0.84,minHeight:104,borderRadius:16,backgroundColor:'#FFFFFF',borderWidth:1,borderColor:'#F8E0C8',elevation:9,shadowColor:'#D68B0E',shadowOpacity:0.34,shadowRadius:12,shadowOffset:{width:0,height:6}},
  categoryButton:{flex:1,borderRadius:16,overflow:'hidden',backgroundColor:'#FFFFFF',borderWidth:0},

  categoryButtonPressed:{opacity:0.76,transform:[{scale:0.98}]},
  categoryButtonArtwork:{width:'100%',height:'100%'},

  productCategoriesSection:{marginTop:4,marginBottom:4,gap:11},
  productCategoriesTitle:{fontSize:19,fontWeight:'900',color:ui.ink,letterSpacing:-.25},
  productCategorySection:{backgroundColor:'#FFFFFF',borderRadius:16,borderWidth:1,borderColor:'#E9DCCB',padding:10,gap:9,shadowColor:'#B87409',shadowOpacity:.045,shadowRadius:5,shadowOffset:{width:0,height:2},elevation:1},
  productCategoryHeader:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',minHeight:26},
  productCategoryTitle:{fontSize:17,fontWeight:'900',color:ui.ink,letterSpacing:-.2},
  productCategoryViewAll:{flexDirection:'row',alignItems:'center',gap:1,paddingVertical:3,paddingLeft:8},
  productCategoryViewAllText:{fontSize:12,fontWeight:'800',color:PURPLE},
  productCategoryGrid:{flexDirection:'row',gap:8},
  productCategoryItem:{flex:1,minWidth:0,minHeight:136,backgroundColor:'#FFFFFF',borderRadius:13,borderWidth:1,borderColor:'#E9DCCB',padding:6,alignItems:'center',justifyContent:'center',overflow:'hidden'},
  productCategoryItemPressed:{opacity:.78,transform:[{scale:.97}]},
  productCategoryArtwork:{width:'100%',height:104,borderRadius:10,backgroundColor:'#FDFCF8',alignItems:'center',justifyContent:'center',overflow:'hidden'},
  productCategoryPhoto:{width:'100%',height:'100%'},
  productCategoryLabel:{fontSize:12.5,fontWeight:'800',color:ui.ink,textAlign:'center',marginTop:6,marginBottom:2},

  trendySection:{gap:10,marginTop:2,marginBottom:2},
  trendyHeader:{flexDirection:'row',alignItems:'flex-start',justifyContent:'space-between',paddingHorizontal:1},
  trendyTitleBlock:{flex:1,minWidth:0,gap:2},
  trendyTitleRow:{flexDirection:'row',alignItems:'center',gap:7},
  trendyTitle:{fontSize:19,fontWeight:'800',color:'#17181C',letterSpacing:-.3},
  trendySubtitle:{fontSize:12,color:'#5C5852'},
  trendyViewAll:{flexDirection:'row',alignItems:'center',gap:3,paddingVertical:3},
  trendyViewAllText:{fontSize:13,fontWeight:'700',color:PURPLE},
  trendyList:{gap:8,paddingVertical:Math.round(8),alignItems:'center'},
  trendyCard:{borderRadius:16,backgroundColor:'#FDFCF8',borderWidth:1,borderColor:'#E9DCCB',overflow:'hidden',position:'relative'},
  trendyCardActive:{borderWidth:2,borderColor:'#D68B0E',shadowColor:'#D68B0E',shadowOpacity:.22,shadowRadius:8,shadowOffset:{width:0,height:3},elevation:4},
  trendyImage:{width:'100%',height:'100%',backgroundColor:'#FDFCF8'},
  trendyNameGradient:{position:'absolute',left:0,right:0,bottom:0,height:'58%'},
  trendyCollectionName:{position:'absolute',left:9,right:9,bottom:8,fontSize:11,fontWeight:'800',lineHeight:14,color:'#FFFFFF',textShadowColor:'rgba(0,0,0,0.45)',textShadowOffset:{width:0,height:1},textShadowRadius:3},
  trendyCrownBadge:{position:'absolute',top:8,right:8,width:24,height:24,borderRadius:12,backgroundColor:'#F59E0B',alignItems:'center',justifyContent:'center',shadowColor:'#000000',shadowOpacity:.18,shadowRadius:4,shadowOffset:{width:0,height:1},elevation:2},
  trendyLogoBadge:{position:'absolute',left:7,bottom:7,width:27,height:27,borderRadius:14,backgroundColor:'rgba(255,255,255,0.96)',borderWidth:1,borderColor:'#FDFCF8',alignItems:'center',justifyContent:'center',overflow:'hidden',shadowColor:'#17181C',shadowOpacity:.12,shadowRadius:4,shadowOffset:{width:0,height:1},elevation:2},
  trendyLogoImg:{width:'100%',height:'100%'},
  trendyDotsRow:{flexDirection:'row',alignItems:'center',justifyContent:'center',gap:5,marginTop:-2},
  trendyDot:{width:6,height:6,borderRadius:3,backgroundColor:'#E9DCCB'},
  trendyDotActive:{width:16,height:6,borderRadius:3,backgroundColor:'#D68B0E'},
  trendyEmpty:{minHeight:62,borderWidth:1,borderStyle:'dashed',borderColor:'#E9DCCB',borderRadius:12,backgroundColor:'#FDFCF8',paddingHorizontal:12,paddingVertical:10,flexDirection:'row',alignItems:'center',gap:9},
  trendyEmptyText:{flex:1,fontSize:11,lineHeight:16,color:'#5C5852'},
  marketplaceQuickFilters:{minHeight:48,marginTop:-4,marginBottom:2,backgroundColor:'#FFFFFF',borderTopWidth:1,borderBottomWidth:1,borderColor:'#E9DCCB',flexDirection:'row',alignItems:'center',justifyContent:'space-around',paddingHorizontal:3},
  marketplaceQuickFilterItem:{flex:1,minHeight:46,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:5,paddingHorizontal:2},
  marketplaceQuickFilterText:{fontSize:12.5,fontWeight:'600',color:'#17181C'},
  marketplaceQuickFilterDivider:{width:1,height:22,backgroundColor:'#E9DCCB'},
  fullFill:{position:'absolute',top:0,left:0,right:0,bottom:0},
  reelsSection:{gap:12,marginTop:4,marginBottom:2},
  reelsHeader:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:10,paddingHorizontal:2},
  reelsTitle:{fontSize:22,lineHeight:28,fontWeight:'900',color:'#D68B0E',letterSpacing:-.4},
  reelsSubtitle:{fontSize:12,color:'#5C5852',marginTop:2},
  reelsRefresh:{minHeight:34,paddingHorizontal:11,borderRadius:17,backgroundColor:'#FDFCF8',flexDirection:'row',alignItems:'center',gap:4},
  reelsRefreshText:{fontSize:11.5,fontWeight:'800',color:PURPLE},
  reelDeckStage:{width:'100%',alignItems:'center',justifyContent:'center',position:'relative',overflow:'hidden'},
  reelAnimatedSlot:{position:'absolute',alignItems:'center',justifyContent:'center'},
  reelPeekCard:{position:'absolute',zIndex:1,opacity:0.9,borderRadius:18,overflow:'hidden'},
  reelPeekLeft:{left:2,transform:[{rotate:'-2deg'}]},
  reelPeekRight:{right:2,transform:[{rotate:'2deg'}]},
  reelCenterWrap:{zIndex:3,alignItems:'center',justifyContent:'center'},
  reelCard:{borderRadius:22,overflow:'hidden',backgroundColor:'#1E1629',borderWidth:1.5,borderColor:'rgba(255,255,255,0.85)',shadowColor:'#17181C',shadowOpacity:.26,shadowRadius:14,shadowOffset:{width:0,height:8},elevation:8},
  reelCardFullscreen:{borderRadius:0,borderWidth:0},
  reelTopBadges:{position:'absolute',top:14,left:12,right:12,flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8},
  mostSharedRow:{flexDirection:'row',alignItems:'center',gap:6},
  mostSharedCircle:{width:24,height:24,borderRadius:12,backgroundColor:'#D68B0E',alignItems:'center',justifyContent:'center'},
  mostSharedText:{fontSize:13,fontWeight:'800',color:'#FFFFFF',textShadowColor:'rgba(0,0,0,0.45)',textShadowOffset:{width:0,height:1},textShadowRadius:4},
  reelBadge:{minHeight:24,paddingHorizontal:8,borderRadius:14,backgroundColor:'rgba(23, 24, 28,.58)',borderWidth:1,borderColor:'rgba(255,255,255,.45)',flexDirection:'row',alignItems:'center',gap:4},
  reelBadgeText:{fontSize:10,fontWeight:'800',color:'#FFFFFF'},
  reelPlayButton:{position:'absolute',top:'42%',alignSelf:'center',width:54,height:54,borderRadius:27,backgroundColor:'rgba(23, 24, 28,.52)',borderWidth:1.5,borderColor:'rgba(255,255,255,.85)',alignItems:'center',justifyContent:'center'},
  reelBottomInfo:{position:'absolute',left:14,right:14,bottom:16,gap:8},
  reelCollectionTitle:{fontSize:17.5,lineHeight:22,fontWeight:'800',color:'#FFFFFF',textShadowColor:'rgba(0,0,0,0.45)',textShadowOffset:{width:0,height:1},textShadowRadius:4},
  reelLooksRow:{flexDirection:'row',alignItems:'center',gap:8},
  reelAvatarStack:{flexDirection:'row',alignItems:'center'},
  reelAvatarMini:{width:24,height:24,borderRadius:12,backgroundColor:'#FFFFFF',borderWidth:1.5,borderColor:'#FFFFFF',alignItems:'center',justifyContent:'center',overflow:'hidden'},
  reelAvatarOverlap:{marginLeft:-8,backgroundColor:'#FDFCF8'},
  reelLogoImage:{width:'100%',height:'100%'},
  reelLooksText:{flex:1,fontSize:12.5,fontWeight:'600',color:'rgba(255,255,255,.94)'},
  shopLookButton:{alignSelf:'flex-start',flexDirection:'row',alignItems:'center',gap:8,paddingHorizontal:16,paddingVertical:9,borderRadius:999,backgroundColor:'rgba(20,16,28,0.56)',borderWidth:1,borderColor:'rgba(255,255,255,0.48)'},
  shopLookText:{fontSize:13.5,fontWeight:'700',color:'#FFFFFF'},
  reelControlsRow:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',paddingHorizontal:4},
  reelDots:{flexDirection:'row',alignItems:'center',gap:7,paddingVertical:3},
  reelDot:{width:8,height:8,borderRadius:4,backgroundColor:'#E9DCCB'},
  reelDotActive:{width:20,backgroundColor:PURPLE},
  watchReelsButton:{flexDirection:'row',alignItems:'center',gap:5,paddingHorizontal:11,paddingVertical:6,borderRadius:999,backgroundColor:'#FDFCF8',borderWidth:1,borderColor:'#F8E0C8'},
  watchReelsText:{fontSize:11.5,fontWeight:'700',color:PURPLE},
  reelsFairNote:{minHeight:38,borderRadius:12,backgroundColor:'#FDFCF8',flexDirection:'row',alignItems:'center',justifyContent:'center',gap:8,paddingHorizontal:12},
  reelsFairText:{fontSize:11,fontWeight:'700',color:'#5C5852',flexShrink:1},
  reelsEmpty:{minHeight:116,borderWidth:1,borderStyle:'dashed',borderColor:'#E9DCCB',borderRadius:16,backgroundColor:'#FDFCF8',alignItems:'center',justifyContent:'center',padding:18,gap:7},
  reelsEmptyTitle:{fontSize:14,fontWeight:'800',color:ui.ink},
  reelsEmptyText:{fontSize:11,lineHeight:16,color:ui.muted,textAlign:'center'},
  verticalReelModal:{flex:1,backgroundColor:'#0B0712'},
  verticalModalTopControls:{position:'absolute',right:16,zIndex:20,flexDirection:'row',alignItems:'center',gap:10},
  verticalModalBtn:{width:40,height:40,borderRadius:20,backgroundColor:'rgba(23, 24, 28,0.62)',borderWidth:1,borderColor:'rgba(255,255,255,0.35)',alignItems:'center',justifyContent:'center'},
  swipeUpHint:{position:'absolute',alignSelf:'center',flexDirection:'row',alignItems:'center',gap:4,paddingHorizontal:12,paddingVertical:5,borderRadius:999,backgroundColor:'rgba(23, 24, 28,0.5)'},
  swipeUpHintText:{fontSize:11,fontWeight:'600',color:'rgba(255,255,255,0.88)'},
  searchRow:{flexDirection:'row',alignItems:'center',gap:12},
  searchBox:{flex:1,minHeight:52,borderRadius:12,backgroundColor:ui.surface,borderWidth:1,borderColor:ui.border,paddingHorizontal:14,flexDirection:'row',alignItems:'center',gap:8,shadowColor:'#000',shadowOpacity: 0,shadowRadius:4,elevation: 0},
  searchInput:{flex:1,minWidth:0,fontSize:15,color:'#17181C',paddingVertical:10},
  filterButton:{width:52,height:52,borderRadius:12,backgroundColor:ui.accentSoft,borderWidth:1,borderColor:'#F8E0C8',alignItems:'center',justifyContent:'center'},
  activeFilter:{alignSelf:'flex-start',flexDirection:'row',alignItems:'center',gap:7,backgroundColor:ui.accentSoft,paddingHorizontal:12,paddingVertical:7,borderRadius:18},
  activeFilterText:{fontSize:13,color:PURPLE,fontWeight:'700'},
  supplierCard:{backgroundColor:'#FFFFFF',borderRadius:22,borderWidth:1,borderColor:'#E9DCCB',padding:13,shadowColor:'#D68B0E',shadowOpacity:0.09,shadowRadius:12,shadowOffset:{width:0,height:4},elevation:2},
  cardTopRow:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8,marginBottom:17},
  statusPill:{minHeight:36,paddingHorizontal:11,borderRadius:22,borderWidth:1,flexDirection:'row',alignItems:'center',gap:6},
  verifiedPill:{backgroundColor:'#E8F6EF',borderColor:'#B6E0CB'},
  reviewPill:{backgroundColor:'#FFFCED',borderColor:'#F5E6A1'},
  statusText:{fontSize:13,fontWeight:'700'},
  categoryPill:{maxWidth:'52%',backgroundColor:'#FDFCF8',color:PURPLE,fontSize:13,fontWeight: '700',paddingHorizontal:12,paddingVertical:7,borderRadius:18,overflow:'hidden'},
  supplierInfo:{flexDirection:'row',alignItems:'flex-start',gap:12,marginBottom:14},
  factoryPhoto:{width:104,height:112,borderRadius:14,backgroundColor:'#FDFCF8',alignItems:'center',justifyContent:'center',overflow:'hidden'},
  factoryPhotoImage:{width:'100%',height:'100%'},
  supplierDetails:{flex:1,minWidth:0,gap:5},
  supplierBusinessPill:{alignSelf:'flex-start',maxWidth:'100%',backgroundColor:'#FDFCF8',paddingHorizontal:10,paddingVertical:5,borderRadius:16},
  supplierBusinessText:{fontSize:11,fontWeight:'700',color:PURPLE},
  supplierTags:{flexDirection:'row',flexWrap:'wrap',gap:5,marginTop:2},
  supplierTag:{backgroundColor:'#FDFCF8',color:'#17181C',fontSize:11,fontWeight:'600',paddingHorizontal:8,paddingVertical:5,borderRadius:14,overflow:'hidden'},
  factoryIcon:{width:54,height:54,borderRadius:16,backgroundColor:'#FDFCF8',borderWidth:1,borderColor:'#F8E0C8',alignItems:'center',justifyContent:'center',overflow:'hidden'},
  supplierLogo:{width:'100%',height:'100%'},
  supplierName:{fontSize:19,fontWeight: '700',color:ui.ink,letterSpacing:-.3},
  locationRow:{flexDirection:'row',alignItems:'center',gap:4,marginTop:3},
  locationText:{fontSize:14,color:ui.muted,flexShrink:1},
  statsRow:{borderTopWidth:1,borderTopColor:ui.border,paddingTop:12,flexDirection:'row',alignItems:'center',gap:8,flexWrap:'nowrap'},
  capacityColumn:{borderLeftWidth:1,borderLeftColor:ui.border,paddingLeft:10},
  statColumn:{flex:1,minWidth:0},
  statLabel:{fontSize:13,color:ui.muted,lineHeight:19},
  statValue:{fontSize:15,fontWeight: '700',color:ui.ink,marginTop:2},
  profileButton:{minHeight:42,paddingHorizontal:10,borderWidth:1,borderColor:PURPLE,borderRadius:12,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:3,backgroundColor:'#FFFFFF'},
  profileButtonText:{fontSize: 12,fontWeight: '700',color:PURPLE},
  tagsRow:{display:'none'},
  tagsText:{fontSize: 13,color:'#5C5852',fontWeight:'500'},
  bottomNav:{minHeight:75,backgroundColor:ui.surface,borderTopWidth:1,borderTopColor:'#E9DCCB',paddingTop:7,paddingHorizontal:5,flexDirection:'row',alignItems:'center',justifyContent:'space-around'},
  navItem:{minWidth:61,minHeight:61,borderRadius:18,alignItems:'center',justifyContent:'center',paddingHorizontal:8,paddingVertical:5,gap:2},
  navItemActive:{backgroundColor:ui.accentSoft},
  navLabel:{fontSize: 12,color:ui.muted,fontWeight:'600'},
  navLabelActive:{color:PURPLE,fontWeight: '700'},
  loadingCard:{minHeight:100,borderRadius:22,borderWidth:1,borderColor:'#E9DCCB',backgroundColor:ui.surface,alignItems:'center',justifyContent:'center',gap:9},
  loadingText:{fontSize:13,color:ui.muted},
  emptyState:{backgroundColor:ui.surface,borderRadius:22,borderWidth:1,borderColor:'#E9DCCB',padding:25,alignItems:'center',gap:10},
  emptyTitle:{fontSize:17,fontWeight: '700',color:ui.ink},
  emptyText:{fontSize:13,color:ui.muted,textAlign:'center',lineHeight:20},
  retryButton:{paddingHorizontal:18,paddingVertical:11,borderRadius:12,backgroundColor:ui.accentSoft,marginTop:4},
  retryText:{fontSize:13,color:PURPLE,fontWeight: '700'},
  modalBackdrop:{flex:1,backgroundColor:'rgba(23, 24, 28,.48)',justifyContent:'flex-end'},
  sheet:{backgroundColor:ui.surface,borderTopLeftRadius:28,borderTopRightRadius:28,paddingHorizontal:22,paddingTop:12,paddingBottom:28},
  dragHandle:{width:48,height:5,borderRadius:3,backgroundColor:'#E9DCCB',alignSelf:'center',marginBottom:17},
  sheetHeader:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:12,marginBottom:14},
  sheetTitle:{fontSize:18,fontWeight: '700',color:ui.ink,flex:1},
  filterOption:{minHeight:54,flexDirection:'row',alignItems:'center',justifyContent:'space-between',borderBottomWidth:1,borderBottomColor:'#E9DCCB'},
  filterOptionText:{fontSize:15,color:'#3F3D39',fontWeight:'600'},
  sheetActions:{flexDirection:'row',alignItems:'center',gap:12,marginTop:19},
  clearButton:{height:50,paddingHorizontal:23,borderWidth:1,borderColor:'#E9DCCB',borderRadius:13,alignItems:'center',justifyContent:'center'},
  clearText:{fontSize:14,color:'#5C5852',fontWeight: '700'},
  applyButton:{height:50,flex:1,backgroundColor:PURPLE,borderRadius:13,alignItems:'center',justifyContent:'center'},
  applyText:{fontSize:15,color:ui.surface,fontWeight: '700'},
  profileSheet:{maxHeight:'88%',backgroundColor:ui.surface,borderTopLeftRadius:25,borderTopRightRadius:25,paddingHorizontal:20,paddingTop:22,paddingBottom:30},
  profileSummary:{flexDirection:'row',alignItems:'center',gap:13,backgroundColor:'#FDFCF8',borderRadius:17,padding:13,marginBottom:19},
  profileName:{fontSize:16,fontWeight: '700',color:ui.ink},
  detailHeading:{fontSize: 13,fontWeight: '700',letterSpacing:.6,color:'#5C5852',marginBottom:9,marginTop:8},
  description:{fontSize:14,color:'#3F3D39',lineHeight:21,backgroundColor:'#FDFCF8',borderRadius:13,padding:13,marginBottom:14},
  detailGrid:{flexDirection:'row',gap:10,marginBottom:15},
  detailBox:{flex:1,backgroundColor:'#FDFCF8',borderRadius:13,padding:12},
  catalogRow:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:12,padding:12,borderWidth:1,borderColor:'#E9DCCB',borderRadius:13,marginBottom:8},
  catalogName:{fontSize:13,fontWeight: '700',color:ui.ink},
  catalogPrice:{fontSize:14,fontWeight: '700',color:PURPLE},
  directRfqButton:{minHeight:53,backgroundColor:PURPLE,borderRadius:14,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:8,marginTop:14},
  directRfqText:{fontSize:14,color:ui.surface,fontWeight: '700'},
  drawerLayer:{position:'absolute',left:0,right:0,zIndex:20,flexDirection:'row'},
  drawerBackdrop:{flex:1,backgroundColor:'rgba(23, 24, 28,.38)'},
  drawer:{width:'68%',maxWidth:320,backgroundColor:ui.surface,paddingTop:18,paddingHorizontal:14,elevation: 0,shadowColor:'#000',shadowOpacity: 0,shadowRadius:12,shadowOffset:{width:3,height:0}},
  drawerItem:{minHeight:49,borderRadius:12,marginBottom:3,paddingHorizontal:12,flexDirection:'row',alignItems:'center',gap:14},
  drawerItemActive:{backgroundColor:PURPLE},
  drawerItemText:{fontSize:15,fontWeight:'600',color:'#3F3D39'},
  drawerItemTextActive:{color:ui.surface,fontWeight: '700'},
});