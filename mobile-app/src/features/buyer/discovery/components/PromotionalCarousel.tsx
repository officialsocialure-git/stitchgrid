import React, { memo, useCallback, useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  AppState,
  Easing,
  FlatList,
  Image,
  ImageSourcePropType,
  ListRenderItem,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { VideoView, useVideoPlayer } from 'expo-video';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { PROMOTIONAL_BANNER_ASSETS } from '@/constants';
import { API_BASE_URL } from '@/services/api';
import type { PromotionalBanner } from '@/types';
import { ui } from '@/theme/ui';

export interface PromotionalCarouselProps {
  banners: PromotionalBanner[];
  loading?: boolean;
  error?: string;
  isScreenActive?: boolean;
  onPressBanner: (banner: PromotionalBanner) => void;
  onRetry?: () => void;
}

const PHOTO_SLIDE_MS = 4500;
const VIDEO_SLIDE_MS: Record<string, number> = {
  FABRIC_TO_FASHION: 7600,
  STITCHING_MANUFACTURING: 5600,
};

function resolveRemoteImageUrl(url: string): string {
  if (/^https?:\/\//i.test(url)) return url;
  const host = API_BASE_URL.replace(/\/api\/?$/, '');
  return `${host}${url.startsWith('/') ? '' : '/'}${url}`;
}

/**
 * Slides 1 & 4: Real commercial MP4 video playback with smooth scrim readability,
 * poster fallback under VideoView, adjacent frame-0 preloading, and auto-pause
 * whenever inactive, off-screen, backgrounded, or reduced-motion is active.
 */
const SlideCommercialVideo = memo(function SlideCommercialVideo({
  banner,
  videoSource,
  posterSource,
  active,
  preload,
  ctaTone = 'primary',
  onPress,
}: {
  banner: PromotionalBanner;
  videoSource: number;
  posterSource: ImageSourcePropType;
  active: boolean;
  preload: boolean;
  ctaTone?: 'primary' | 'emerald';
  onPress: () => void;
}) {
  const player = useVideoPlayer(videoSource, (instance) => {
    instance.loop = true;
    instance.muted = true;
  });
  const primedRef = useRef(false);

  useEffect(() => {
    if (active) {
      primedRef.current = true;
      try {
        player.play();
      } catch {}
    } else {
      try {
        player.pause();
      } catch {}
    }
  }, [active, player]);

  // Prime adjacent slide cleanly once so TextureView shows frame 0 immediately on swipe
  useEffect(() => {
    if (active || !preload || primedRef.current) return;
    let pauseTimer: ReturnType<typeof setTimeout> | undefined;
    const sub = player.addListener('statusChange', ({ status }) => {
      if (status === 'readyToPlay' && !primedRef.current && !active) {
        primedRef.current = true;
        try {
          player.muted = true;
          player.play();
          pauseTimer = setTimeout(() => {
            try {
              player.pause();
            } catch {}
          }, 100);
        } catch {}
      }
    });
    return () => {
      if (pauseTimer) clearTimeout(pauseTimer);
      sub.remove();
    };
  }, [active, preload, player]);

  return (
    <Pressable onPress={onPress} style={styles.slidePress}>
      <View style={styles.videoContainer}>
        <Image source={posterSource} style={styles.absoluteFillMedia} resizeMode="cover" />
        <VideoView
          player={player}
          style={styles.absoluteFillMedia}
          contentFit="cover"
          surfaceType="textureView"
          nativeControls={false}
          pointerEvents="none"
        />
        <LinearGradient
          colors={[
            'rgba(22, 12, 46, 0.88)',
            'rgba(48, 18, 108, 0.56)',
            'rgba(22, 12, 46, 0.14)',
          ]}
          locations={[0, 0.52, 1]}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={styles.absoluteFillMedia}
          pointerEvents="none"
        />

        <View style={styles.videoOverlayContent}>
          <Text numberOfLines={2} style={styles.heroTitleLight}>
            {banner.title}
          </Text>
          {!!banner.subtitle && (
            <Text numberOfLines={2} style={styles.heroSubtitleLight}>
              {banner.subtitle}
            </Text>
          )}
          <View style={ctaTone === 'emerald' ? styles.ctaPillEmerald : styles.ctaPillPrimary}>
            <Text style={styles.ctaTextLight}>{banner.ctaLabel}</Text>
            <MaterialCommunityIcons name="arrow-right" size={14} color="#FFFFFF" />
          </View>
        </View>
      </View>
    </Pressable>
  );
});

/**
 * Slide 2 (reworked): Realistic studio product photography crossfade with
 * subtle cinema push (zero floating cutouts, zero tilt/oscillation).
 */
const SlideProductShowcase = memo(function SlideProductShowcase({
  banner,
  animate,
  onPress,
}: {
  banner: PromotionalBanner;
  animate: boolean;
  onPress: () => void;
}) {
  const photos = PROMOTIONAL_BANNER_ASSETS['floating-products'];
  const [currentIdx, setCurrentIdx] = useState(0);
  const [nextIdx, setNextIdx] = useState(1);
  const crossfade = useRef(new Animated.Value(0)).current;
  const subtleDrift = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!animate) {
      crossfade.stopAnimation();
      subtleDrift.stopAnimation();
      crossfade.setValue(0);
      subtleDrift.setValue(0);
      return;
    }

    subtleDrift.setValue(0);
    Animated.timing(subtleDrift, {
      toValue: 1,
      duration: 2150,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    }).start();

    const holdTimer = setTimeout(() => {
      const targetNext = (currentIdx + 1) % photos.length;
      setNextIdx(targetNext);
      crossfade.setValue(0);
      Animated.timing(crossfade, {
        toValue: 1,
        duration: 600,
        easing: Easing.inOut(Easing.ease),
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (finished) {
          setCurrentIdx(targetNext);
          crossfade.setValue(0);
        }
      });
    }, 2100);

    return () => {
      clearTimeout(holdTimer);
      crossfade.stopAnimation();
      subtleDrift.stopAnimation();
    };
  }, [animate, currentIdx, photos.length, crossfade, subtleDrift]);

  const scale = subtleDrift.interpolate({ inputRange: [0, 1], outputRange: [1, 1.03] });
  const prevOpacity = crossfade.interpolate({ inputRange: [0, 1], outputRange: [1, 0] });

  return (
    <Pressable onPress={onPress} style={styles.slidePress}>
      <View style={styles.showcaseContainer}>
        <Animated.Image
          source={photos[nextIdx].image}
          style={[
            styles.absoluteFillMedia,
            { opacity: crossfade, transform: [{ scale }] },
          ]}
          resizeMode="cover"
        />
        <Animated.Image
          source={photos[currentIdx].image}
          style={[
            styles.absoluteFillMedia,
            { opacity: prevOpacity, transform: [{ scale }] },
          ]}
          resizeMode="cover"
        />

        <LinearGradient
          colors={[
            'rgba(244, 239, 252, 0.96)',
            'rgba(244, 239, 252, 0.88)',
            'rgba(244, 239, 252, 0.14)',
          ]}
          locations={[0, 0.46, 1]}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={styles.absoluteFillMedia}
          pointerEvents="none"
        />

        <View style={styles.showcaseTextCol}>
          <Text numberOfLines={2} style={styles.heroTitleDark}>
            {banner.title}
          </Text>
          {!!banner.subtitle && (
            <Text numberOfLines={1} style={styles.heroSubtitleDark}>
              {banner.subtitle}
            </Text>
          )}
          <View style={styles.ctaPillPrimary}>
            <Text style={styles.ctaTextLight}>{banner.ctaLabel}</Text>
            <MaterialCommunityIcons name="arrow-right" size={14} color="#FFFFFF" />
          </View>
        </View>
      </View>
    </Pressable>
  );
});

/**
 * Slide 3: Real fashion model lookbook portraits with clean, stepped horizontal
 * carousel glide (zero dizzy ticker loop).
 */
const SlideCollectionShowcase = memo(function SlideCollectionShowcase({
  banner,
  animate,
  onPress,
}: {
  banner: PromotionalBanner;
  animate: boolean;
  onPress: () => void;
}) {
  const models = PROMOTIONAL_BANNER_ASSETS['new-collection'];
  const stepX = useRef(new Animated.Value(0)).current;
  const pageRef = useRef(0);
  const dirRef = useRef(1);
  const cardSlot = 78; // 70px card + 8px gap

  useEffect(() => {
    if (!animate) {
      stepX.stopAnimation();
      return;
    }
    const maxIndex = Math.max(1, models.length - 2);
    const timer = setInterval(() => {
      if (pageRef.current >= maxIndex) dirRef.current = -1;
      else if (pageRef.current <= 0) dirRef.current = 1;
      pageRef.current += dirRef.current;
      Animated.timing(stepX, {
        toValue: -(pageRef.current * cardSlot),
        duration: 580,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start();
    }, 1850);

    return () => {
      clearInterval(timer);
      stepX.stopAnimation();
    };
  }, [animate, models.length, stepX]);

  return (
    <Pressable onPress={onPress} style={styles.slidePress}>
      <LinearGradient
        colors={['#FAF8FF', '#EFE7FF', '#E3D5FF']}
        start={{ x: 0, y: 0.2 }}
        end={{ x: 1, y: 0.8 }}
        style={styles.slideGradient}
      >
        <View style={styles.collectionTextCol}>
          <Text numberOfLines={2} style={styles.heroTitleMediumDark}>
            {banner.title}
          </Text>
          {!!banner.subtitle && (
            <Text numberOfLines={2} style={styles.heroSubtitleDark}>
              {banner.subtitle}
            </Text>
          )}
          <View style={styles.ctaPillPrimary}>
            <Text style={styles.ctaTextLight}>{banner.ctaLabel}</Text>
            <MaterialCommunityIcons name="arrow-right" size={14} color="#FFFFFF" />
          </View>
        </View>

        <View style={styles.collectionViewport}>
          <Animated.View
            style={[
              styles.collectionTrack,
              { transform: [{ translateX: stepX }] },
            ]}
          >
            {models.map((img, idx) => (
              <View key={idx} style={styles.collectionModelCard}>
                <Image source={img} style={styles.coverMedia} resizeMode="cover" />
              </View>
            ))}
          </Animated.View>
        </View>
      </LinearGradient>
    </Pressable>
  );
});

/**
 * Slide 5 (reworked): Clean, completely stable trending product photography
 * pairs with a smooth crossfade (zero 3D tilt, zero rotation).
 */
const SlideTrendingStable = memo(function SlideTrendingStable({
  banner,
  animate,
  onPress,
}: {
  banner: PromotionalBanner;
  animate: boolean;
  onPress: () => void;
}) {
  const pairs = PROMOTIONAL_BANNER_ASSETS['trending-products'];
  const [pairIdx, setPairIdx] = useState(0);
  const fade = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (!animate || pairs.length <= 1) {
      fade.stopAnimation();
      fade.setValue(1);
      return;
    }

    const timer = setInterval(() => {
      Animated.timing(fade, {
        toValue: 0.2,
        duration: 240,
        easing: Easing.out(Easing.ease),
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (!finished) return;
        setPairIdx((prev) => (prev + 1) % pairs.length);
        Animated.timing(fade, {
          toValue: 1,
          duration: 340,
          easing: Easing.in(Easing.ease),
          useNativeDriver: true,
        }).start();
      });
    }, 2200);

    return () => {
      clearInterval(timer);
      fade.stopAnimation();
    };
  }, [animate, pairs.length, fade]);

  const activePair = pairs[pairIdx] || pairs[0];

  return (
    <Pressable onPress={onPress} style={styles.slidePress}>
      <LinearGradient
        colors={['#FAF8FF', '#F2EBFF', '#E6DAFF']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.slideGradient}
      >
        <Animated.View style={[styles.trendingPhotoPair, { opacity: fade }]}>
          {activePair.map((item) => (
            <View key={item.label} style={styles.trendingStableCard}>
              <Image source={item.image} style={styles.trendingCardPhoto} resizeMode="cover" />
              <View style={styles.trendingCardCaption}>
                <Text numberOfLines={1} style={styles.trendingCardLabel}>
                  {item.label}
                </Text>
              </View>
            </View>
          ))}
        </Animated.View>

        <View style={styles.trendingTextCol}>
          <Text numberOfLines={2} style={styles.heroTitleMediumDark}>
            {banner.title}
          </Text>
          {!!banner.subtitle && (
            <Text numberOfLines={2} style={styles.heroSubtitleDark}>
              {banner.subtitle}
            </Text>
          )}
          <View style={styles.ctaPillPrimary}>
            <Text style={styles.ctaTextLight}>{banner.ctaLabel}</Text>
            <MaterialCommunityIcons name="arrow-right" size={14} color="#FFFFFF" />
          </View>
        </View>
      </LinearGradient>
    </Pressable>
  );
});

const SlideRemoteGeneric = memo(function SlideRemoteGeneric({
  banner,
  onPress,
}: {
  banner: PromotionalBanner;
  onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} style={styles.slidePress}>
      <View style={styles.videoContainer}>
        {banner.imageUrl ? (
          <Image
            source={{ uri: resolveRemoteImageUrl(banner.imageUrl) }}
            style={styles.absoluteFillMedia}
            resizeMode="cover"
          />
        ) : null}
        <LinearGradient
          colors={[
            'rgba(22, 12, 46, 0.86)',
            'rgba(68, 22, 160, 0.52)',
            'rgba(22, 12, 46, 0.14)',
          ]}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={styles.absoluteFillMedia}
        />
        <View style={styles.videoOverlayContent}>
          <Text numberOfLines={2} style={styles.heroTitleLight}>
            {banner.title}
          </Text>
          {!!banner.subtitle && (
            <Text numberOfLines={2} style={styles.heroSubtitleLight}>
              {banner.subtitle}
            </Text>
          )}
          <View style={styles.ctaPillPrimary}>
            <Text style={styles.ctaTextLight}>{banner.ctaLabel}</Text>
            <MaterialCommunityIcons name="arrow-right" size={14} color="#FFFFFF" />
          </View>
        </View>
      </View>
    </Pressable>
  );
});

export function PromotionalCarousel({
  banners,
  loading = false,
  error = '',
  isScreenActive = true,
  onPressBanner,
  onRetry,
}: PromotionalCarouselProps) {
  const { width: windowWidth } = useWindowDimensions();
  const cardWidth = Math.min(Math.max(windowWidth - 24, 280), 876);
  const bannerHeight = windowWidth < 370 ? 156 : 168;

  const listRef = useRef<FlatList<PromotionalBanner>>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [reduceMotion, setReduceMotion] = useState(false);
  const [appForeground, setAppForeground] = useState(true);
  const [isDragging, setIsDragging] = useState(false);

  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (mounted) setReduceMotion(Boolean(enabled));
      })
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', (enabled) => {
      setReduceMotion(Boolean(enabled));
    });
    return () => {
      mounted = false;
      sub.remove();
    };
  }, []);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      setAppForeground(state === 'active');
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (activeIndex >= banners.length && banners.length > 0) {
      setActiveIndex(0);
    }
  }, [banners.length, activeIndex]);

  const allowMotion = isScreenActive && appForeground && !reduceMotion && !isDragging;

  useEffect(() => {
    if (!allowMotion || banners.length <= 1) return;
    const currentBanner = banners[activeIndex];
    const delayMs =
      (currentBanner && VIDEO_SLIDE_MS[currentBanner.animationType]) || PHOTO_SLIDE_MS;
    const timer = setTimeout(() => {
      const next = (activeIndex + 1) % banners.length;
      setActiveIndex(next);
      listRef.current?.scrollToOffset({
        offset: next * cardWidth,
        animated: true,
      });
    }, delayMs);
    return () => clearTimeout(timer);
  }, [allowMotion, banners, activeIndex, cardWidth]);

  const handleMomentumEnd = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const x = event.nativeEvent.contentOffset.x;
      const idx = Math.round(x / Math.max(cardWidth, 1));
      if (idx >= 0 && idx < banners.length) {
        setActiveIndex(idx);
      }
      setIsDragging(false);
    },
    [cardWidth, banners.length],
  );

  const jumpToSlide = useCallback(
    (index: number) => {
      setActiveIndex(index);
      listRef.current?.scrollToOffset({
        offset: index * cardWidth,
        animated: true,
      });
    },
    [cardWidth],
  );

  const renderSlide: ListRenderItem<PromotionalBanner> = useCallback(
    ({ item, index }) => {
      const slideActive = allowMotion && activeIndex === index;
      const isAdjacent =
        banners.length > 1 &&
        (index === (activeIndex + 1) % banners.length ||
          index === (activeIndex - 1 + banners.length) % banners.length);
      const onPress = () => onPressBanner(item);

      return (
        <View style={{ width: cardWidth, height: bannerHeight }}>
          {item.imageUrl ? (
            <SlideRemoteGeneric banner={item} onPress={onPress} />
          ) : item.animationType === 'FABRIC_TO_FASHION' ? (
            <SlideCommercialVideo
              banner={item}
              videoSource={PROMOTIONAL_BANNER_ASSETS['fabric-to-fashion'].video}
              posterSource={PROMOTIONAL_BANNER_ASSETS['fabric-to-fashion'].poster}
              active={slideActive}
              preload={allowMotion && isAdjacent}
              ctaTone="primary"
              onPress={onPress}
            />
          ) : item.animationType === 'FLOATING_PRODUCTS' ? (
            <SlideProductShowcase banner={item} animate={slideActive} onPress={onPress} />
          ) : item.animationType === 'SLIDING_COLLECTION' ? (
            <SlideCollectionShowcase banner={item} animate={slideActive} onPress={onPress} />
          ) : item.animationType === 'STITCHING_MANUFACTURING' ? (
            <SlideCommercialVideo
              banner={item}
              videoSource={PROMOTIONAL_BANNER_ASSETS.manufacturing.video}
              posterSource={PROMOTIONAL_BANNER_ASSETS.manufacturing.poster}
              active={slideActive}
              preload={allowMotion && isAdjacent}
              ctaTone="emerald"
              onPress={onPress}
            />
          ) : item.animationType === 'CARDS_3D_SHOWCASE' ? (
            <SlideTrendingStable banner={item} animate={slideActive} onPress={onPress} />
          ) : (
            <SlideRemoteGeneric banner={item} onPress={onPress} />
          )}
        </View>
      );
    },
    [cardWidth, bannerHeight, allowMotion, activeIndex, banners.length, onPressBanner],
  );

  if (loading && banners.length === 0) {
    return (
      <View style={styles.carouselWrapper}>
        <View style={[styles.skeletonBanner, { width: cardWidth, height: bannerHeight }]} />
      </View>
    );
  }

  if (error && banners.length === 0) {
    return (
      <View style={[styles.errorBanner, { width: cardWidth }]}>
        <Text numberOfLines={1} style={styles.errorBannerText}>
          {error}
        </Text>
        {onRetry ? (
          <Pressable onPress={onRetry} style={styles.retryButton}>
            <Text style={styles.retryButtonText}>Retry</Text>
          </Pressable>
        ) : null}
      </View>
    );
  }

  if (banners.length === 0) {
    return null;
  }

  return (
    <View style={styles.carouselWrapper}>
      <View style={[styles.carouselCardFrame, { width: cardWidth, height: bannerHeight }]}>
        <FlatList
          ref={listRef}
          horizontal
          pagingEnabled
          data={banners}
          keyExtractor={(item) => item.id || item.slug}
          renderItem={renderSlide}
          showsHorizontalScrollIndicator={false}
          decelerationRate="fast"
          snapToInterval={cardWidth}
          snapToAlignment="start"
          disableIntervalMomentum
          getItemLayout={(_data, index) => ({
            length: cardWidth,
            offset: cardWidth * index,
            index,
          })}
          onScrollBeginDrag={() => setIsDragging(true)}
          onScrollEndDrag={() => setIsDragging(false)}
          onMomentumScrollEnd={handleMomentumEnd}
          initialNumToRender={2}
          maxToRenderPerBatch={3}
          windowSize={3}
        />
      </View>

      {banners.length > 1 ? (
        <View style={styles.paginationRow}>
          {banners.map((banner, index) => {
            const isActive = index === activeIndex;
            return (
              <Pressable
                key={banner.id || banner.slug}
                onPress={() => jumpToSlide(index)}
                hitSlop={6}
                accessibilityRole="button"
                accessibilityLabel={`Go to slide ${index + 1}: ${banner.title}`}
                style={[styles.dot, isActive && styles.dotActive]}
              />
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  carouselWrapper: {
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
    marginBottom: 2,
  },
  carouselCardFrame: {
    borderRadius: 18,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#E5DAF8',
    backgroundColor: '#F4EFFC',
    shadowColor: ui.accent,
    shadowOpacity: 0.11,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  slidePress: {
    flex: 1,
  },
  absoluteFillMedia: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    width: '100%',
    height: '100%',
  },
  coverMedia: {
    width: '100%',
    height: '100%',
  },
  videoContainer: {
    flex: 1,
    position: 'relative',
    justifyContent: 'center',
    backgroundColor: '#1E103E',
  },
  videoOverlayContent: {
    width: '62%',
    paddingHorizontal: 16,
    paddingVertical: 12,
    justifyContent: 'center',
    gap: 5,
    zIndex: 2,
  },
  showcaseContainer: {
    flex: 1,
    position: 'relative',
    justifyContent: 'center',
    backgroundColor: '#F4EFFC',
  },
  showcaseTextCol: {
    width: '58%',
    paddingHorizontal: 16,
    paddingVertical: 12,
    justifyContent: 'center',
    gap: 5,
    zIndex: 2,
  },
  slideGradient: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  collectionTextCol: {
    width: '44%',
    justifyContent: 'center',
    gap: 5,
    paddingRight: 6,
    zIndex: 2,
  },
  collectionViewport: {
    width: '56%',
    height: 132,
    overflow: 'hidden',
    justifyContent: 'center',
  },
  collectionTrack: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  collectionModelCard: {
    width: 70,
    height: 124,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#EDE4FF',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    shadowColor: '#2B1F51',
    shadowOpacity: 0.12,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
    elevation: 3,
  },
  trendingPhotoPair: {
    width: '52%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  trendingStableCard: {
    width: 72,
    height: 112,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5DAF8',
    shadowColor: '#2B1F51',
    shadowOpacity: 0.08,
    shadowRadius: 5,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  trendingCardPhoto: {
    width: '100%',
    height: 86,
  },
  trendingCardCaption: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    backgroundColor: '#FFFFFF',
  },
  trendingCardLabel: {
    fontFamily: 'Inter',
    fontSize: 9.5,
    fontWeight: '700',
    color: '#1F1B2E',
  },
  trendingTextCol: {
    width: '48%',
    paddingLeft: 10,
    justifyContent: 'center',
    gap: 5,
  },
  heroTitleDark: {
    fontFamily: 'Inter',
    fontSize: 18,
    lineHeight: 22,
    fontWeight: '800',
    color: '#171226',
    letterSpacing: -0.35,
  },
  heroTitleMediumDark: {
    fontFamily: 'Inter',
    fontSize: 16.5,
    lineHeight: 20,
    fontWeight: '800',
    color: '#171226',
    letterSpacing: -0.3,
  },
  heroSubtitleDark: {
    fontFamily: 'Inter',
    fontSize: 10.5,
    lineHeight: 14,
    fontWeight: '600',
    color: '#4E4668',
  },
  heroTitleLight: {
    fontFamily: 'Inter',
    fontSize: 18,
    lineHeight: 22,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: -0.3,
  },
  heroSubtitleLight: {
    fontFamily: 'Inter',
    fontSize: 10.5,
    lineHeight: 14,
    fontWeight: '500',
    color: '#EDE9FE',
  },
  ctaPillPrimary: {
    marginTop: 4,
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: ui.accent,
    paddingHorizontal: 12,
    paddingVertical: 6.5,
    borderRadius: 999,
    shadowColor: ui.accent,
    shadowOpacity: 0.25,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  ctaPillEmerald: {
    marginTop: 4,
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#10B981',
    paddingHorizontal: 12,
    paddingVertical: 6.5,
    borderRadius: 999,
    elevation: 3,
  },
  ctaTextLight: {
    fontFamily: 'Inter',
    fontSize: 11.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  paginationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    marginTop: 7,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#D6CEE8',
  },
  dotActive: {
    width: 18,
    height: 6,
    borderRadius: 3,
    backgroundColor: ui.accent,
  },
  skeletonBanner: {
    borderRadius: 18,
    backgroundColor: '#EFE9FB',
    borderWidth: 1,
    borderColor: '#E5DAF8',
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 14,
    backgroundColor: '#FFF7FA',
    borderWidth: 1,
    borderColor: '#F3D8E6',
    gap: 10,
  },
  errorBannerText: {
    flex: 1,
    fontSize: 12,
    color: '#6B213B',
    fontFamily: 'Inter',
  },
  retryButton: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: ui.accent,
  },
  retryButtonText: {
    color: '#FFFFFF',
    fontSize: 11.5,
    fontWeight: '700',
    fontFamily: 'Inter',
  },
});
