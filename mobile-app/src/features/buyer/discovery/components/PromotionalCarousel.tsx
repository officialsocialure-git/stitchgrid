import React, { memo, useCallback, useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  AppState,
  Easing,
  FlatList,
  Image,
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

const AUTO_SLIDE_INTERVAL_MS = 4500;

function resolveRemoteImageUrl(url: string): string {
  if (/^https?:\/\//i.test(url)) return url;
  const host = API_BASE_URL.replace(/\/api\/?$/, '');
  return `${host}${url.startsWith('/') ? '' : '/'}${url}`;
}

const SlideFabricToFashion = memo(function SlideFabricToFashion({
  banner,
  animate,
  onPress,
}: {
  banner: PromotionalBanner;
  animate: boolean;
  onPress: () => void;
}) {
  const phase = useRef(new Animated.Value(0)).current;
  const assets = PROMOTIONAL_BANNER_ASSETS['fabric-to-fashion'];

  useEffect(() => {
    if (!animate) {
      phase.stopAnimation();
      phase.setValue(0.5);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(phase, {
          toValue: 1,
          duration: 2400,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(phase, {
          toValue: 0,
          duration: 2400,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [animate, phase]);

  const fabricY = phase.interpolate({ inputRange: [0, 1], outputRange: [3, -4] });
  const hoodieY = phase.interpolate({ inputRange: [0, 1], outputRange: [-3, 3] });
  const hoodieScale = phase.interpolate({ inputRange: [0, 1], outputRange: [0.97, 1.03] });
  const arrowOpacity = phase.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0.65, 1, 0.7] });
  const arrowX = phase.interpolate({ inputRange: [0, 1], outputRange: [-2, 3] });

  return (
    <Pressable onPress={onPress} style={styles.slidePress}>
      <LinearGradient
        colors={['#FAF8FF', '#EDE3FF', '#DBC7FF']}
        start={{ x: 0, y: 0.2 }}
        end={{ x: 1, y: 0.9 }}
        style={styles.slideGradient}
      >
        <View style={styles.glowHaloRight} />
        <View style={styles.leftTextColWide}>
          <Text numberOfLines={3} style={styles.heroTitleDark}>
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

        <View style={styles.visualStageRight}>
          <Animated.View
            style={[
              styles.fabricRollWrap,
              { transform: [{ translateY: fabricY }] },
            ]}
          >
            <Image source={assets.fabricRoll} style={styles.containImage} resizeMode="contain" />
          </Animated.View>

          <Animated.View
            style={[
              styles.transformArrowBadge,
              { opacity: arrowOpacity, transform: [{ translateX: arrowX }, { rotate: '-22deg' }] },
            ]}
          >
            <MaterialCommunityIcons name="arrow-top-right-thick" size={20} color={ui.accent} />
          </Animated.View>

          <Animated.View
            style={[
              styles.hoodieHeroWrap,
              { transform: [{ translateY: hoodieY }, { scale: hoodieScale }] },
            ]}
          >
            <Image source={assets.purpleHoodie} style={styles.containImage} resizeMode="contain" />
          </Animated.View>
        </View>
      </LinearGradient>
    </Pressable>
  );
});

const SlideFloatingProducts = memo(function SlideFloatingProducts({
  banner,
  animate,
  onPress,
}: {
  banner: PromotionalBanner;
  animate: boolean;
  onPress: () => void;
}) {
  const floatA = useRef(new Animated.Value(0)).current;
  const floatB = useRef(new Animated.Value(0)).current;
  const assets = PROMOTIONAL_BANNER_ASSETS['floating-products'];

  useEffect(() => {
    if (!animate) {
      floatA.stopAnimation();
      floatB.stopAnimation();
      floatA.setValue(0);
      floatB.setValue(0);
      return;
    }
    const loopA = Animated.loop(
      Animated.sequence([
        Animated.timing(floatA, {
          toValue: 1,
          duration: 1900,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(floatA, {
          toValue: 0,
          duration: 1900,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    );
    const loopB = Animated.loop(
      Animated.sequence([
        Animated.timing(floatB, {
          toValue: 1,
          duration: 2300,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(floatB, {
          toValue: 0,
          duration: 2300,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    );
    loopA.start();
    loopB.start();
    return () => {
      loopA.stop();
      loopB.stop();
    };
  }, [animate, floatA, floatB]);

  const hoodieY = floatA.interpolate({ inputRange: [0, 1], outputRange: [3, -6] });
  const teeY = floatB.interpolate({ inputRange: [0, 1], outputRange: [-4, 5] });
  const fabY = floatA.interpolate({ inputRange: [0, 1], outputRange: [-3, 4] });
  const spoolY = floatB.interpolate({ inputRange: [0, 1], outputRange: [4, -4] });

  return (
    <Pressable onPress={onPress} style={styles.slidePress}>
      <LinearGradient
        colors={['#EFE7FF', '#E1D0FF', '#F3ECFF']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.slideGradient}
      >
        <View style={styles.floatingStageLeft}>
          <View style={styles.floatingPodiumRing} />
          <Animated.View
            style={[
              styles.floatItemHoodie,
              { transform: [{ translateY: hoodieY }, { rotate: '-8deg' }] },
            ]}
          >
            <Image source={assets.hoodie} style={styles.containImage} resizeMode="contain" />
          </Animated.View>
          <Animated.View
            style={[
              styles.floatItemTee,
              { transform: [{ translateY: teeY }, { rotate: '6deg' }] },
            ]}
          >
            <Image source={assets.tshirt} style={styles.containImage} resizeMode="contain" />
          </Animated.View>
          <Animated.View
            style={[styles.floatItemFabrics, { transform: [{ translateY: fabY }] }]}
          >
            <Image source={assets.fabrics} style={styles.containImage} resizeMode="contain" />
          </Animated.View>
          <Animated.View
            style={[
              styles.floatItemSpool,
              { transform: [{ translateY: spoolY }, { rotate: '7deg' }] },
            ]}
          >
            <Image source={assets.spool} style={styles.containImage} resizeMode="contain" />
          </Animated.View>
        </View>

        <View style={styles.rightTextCol}>
          <Text numberOfLines={3} style={styles.heroTitleMediumDark}>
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
      </LinearGradient>
    </Pressable>
  );
});

const SlideSlidingCollection = memo(function SlideSlidingCollection({
  banner,
  animate,
  onPress,
}: {
  banner: PromotionalBanner;
  animate: boolean;
  onPress: () => void;
}) {
  const slideX = useRef(new Animated.Value(0)).current;
  const models = PROMOTIONAL_BANNER_ASSETS['new-collection'];
  const doubledModels = [...models, ...models];
  const cardWidth = 62;
  const gap = 8;
  const trackDistance = (cardWidth + gap) * models.length;

  useEffect(() => {
    if (!animate) {
      slideX.stopAnimation();
      slideX.setValue(0);
      return;
    }
    slideX.setValue(0);
    const loop = Animated.loop(
      Animated.timing(slideX, {
        toValue: -trackDistance,
        duration: 9500,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [animate, slideX, trackDistance]);

  return (
    <Pressable onPress={onPress} style={styles.slidePress}>
      <LinearGradient
        colors={['#F9F6FF', '#ECE2FF', '#DECEFF']}
        start={{ x: 0, y: 0.2 }}
        end={{ x: 1, y: 0.8 }}
        style={styles.slideGradient}
      >
        <View style={styles.leftTextColCompact}>
          <Text numberOfLines={3} style={styles.heroTitleMediumDark}>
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
              { transform: [{ translateX: slideX }] },
            ]}
          >
            {doubledModels.map((img, idx) => (
              <View key={idx} style={styles.collectionModelCard}>
                <Image source={img} style={styles.coverImage} resizeMode="cover" />
              </View>
            ))}
          </Animated.View>
        </View>
      </LinearGradient>
    </Pressable>
  );
});

const SlideStitchingManufacturing = memo(function SlideStitchingManufacturing({
  banner,
  animate,
  onPress,
}: {
  banner: PromotionalBanner;
  animate: boolean;
  onPress: () => void;
}) {
  const stitchProgress = useRef(new Animated.Value(0)).current;
  const hero = PROMOTIONAL_BANNER_ASSETS.manufacturing.sewingHero;

  useEffect(() => {
    if (!animate) {
      stitchProgress.stopAnimation();
      stitchProgress.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(stitchProgress, {
          toValue: 1,
          duration: 1800,
          easing: Easing.linear,
          useNativeDriver: true,
        }),
        Animated.timing(stitchProgress, {
          toValue: 0,
          duration: 0,
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [animate, stitchProgress]);

  const seamShift = stitchProgress.interpolate({ inputRange: [0, 1], outputRange: [0, 26] });
  const needlePulse = stitchProgress.interpolate({
    inputRange: [0, 0.25, 0.5, 0.75, 1],
    outputRange: [0, -2, 0, -2, 0],
  });

  return (
    <Pressable onPress={onPress} style={styles.slidePress}>
      <View style={styles.manufacturingContainer}>
        <Animated.Image
          source={hero}
          resizeMode="cover"
          style={[
            styles.manufacturingBgImage,
            { transform: [{ translateY: needlePulse }] },
          ]}
        />
        <LinearGradient
          colors={['rgba(29, 10, 74, 0.10)', 'rgba(67, 17, 173, 0.72)', 'rgba(41, 10, 110, 0.94)']}
          locations={[0.05, 0.45, 0.85]}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={styles.manufacturingScrim}
        />

        {/* Animated stitch dashed line matching diagonal sewing path */}
        <Animated.View
          pointerEvents="none"
          style={[
            styles.stitchSeamLine,
            { transform: [{ rotate: '19deg' }, { translateX: seamShift }] },
          ]}
        >
          {Array.from({ length: 12 }).map((_, idx) => (
            <View key={idx} style={styles.stitchDash} />
          ))}
        </Animated.View>

        <View style={styles.manufacturingTextCol}>
          <Text numberOfLines={3} style={styles.heroTitleLight}>
            {banner.title}
          </Text>
          {!!banner.subtitle && (
            <Text numberOfLines={2} style={styles.heroSubtitleLight}>
              {banner.subtitle}
            </Text>
          )}
          <View style={styles.ctaPillEmerald}>
            <Text style={styles.ctaTextLight}>{banner.ctaLabel}</Text>
            <MaterialCommunityIcons name="arrow-right" size={14} color="#FFFFFF" />
          </View>
        </View>
      </View>
    </Pressable>
  );
});

const SlideCards3DShowcase = memo(function SlideCards3DShowcase({
  banner,
  animate,
  onPress,
}: {
  banner: PromotionalBanner;
  animate: boolean;
  onPress: () => void;
}) {
  const tiltAnim = useRef(new Animated.Value(0)).current;
  const cards = PROMOTIONAL_BANNER_ASSETS['trending-products'];

  useEffect(() => {
    if (!animate) {
      tiltAnim.stopAnimation();
      tiltAnim.setValue(0.5);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(tiltAnim, {
          toValue: 1,
          duration: 2100,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(tiltAnim, {
          toValue: 0,
          duration: 2100,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [animate, tiltAnim]);

  return (
    <Pressable onPress={onPress} style={styles.slidePress}>
      <LinearGradient
        colors={['#FAF8FF', '#EFE7FF', '#E2D3FF']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.slideGradient}
      >
        <View style={styles.cards3dStageLeft}>
          <View style={styles.cards3dRow}>
            {cards.map((card, index) => {
              const even = index % 2 === 0;
              const rotateY = tiltAnim.interpolate({
                inputRange: [0, 1],
                outputRange: even ? ['-11deg', '9deg'] : ['9deg', '-11deg'],
              });
              const translateY = tiltAnim.interpolate({
                inputRange: [0, 1],
                outputRange: even ? [-4, 4] : [4, -4],
              });
              const baseAngle = `${(index - 1.5) * 4}deg`;
              return (
                <Animated.View
                  key={card.label}
                  style={[
                    styles.miniCard3D,
                    {
                      transform: [
                        { perspective: 600 },
                        { translateY },
                        { rotateZ: baseAngle },
                        { rotateY },
                      ],
                    },
                  ]}
                >
                  <Image source={card.image} style={styles.miniCardImg} resizeMode="contain" />
                  <Text numberOfLines={1} style={styles.miniCardLabel}>
                    {card.label}
                  </Text>
                </Animated.View>
              );
            })}
          </View>
        </View>

        <View style={styles.rightTextColCompact}>
          <Text numberOfLines={3} style={styles.heroTitleMediumDark}>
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
      <View style={styles.manufacturingContainer}>
        {banner.imageUrl ? (
          <Image
            source={{ uri: resolveRemoteImageUrl(banner.imageUrl) }}
            style={styles.manufacturingBgImage}
            resizeMode="cover"
          />
        ) : null}
        <LinearGradient
          colors={['rgba(24, 14, 58, 0.85)', 'rgba(91, 19, 236, 0.55)', 'rgba(24, 14, 58, 0.20)']}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={styles.manufacturingScrim}
        />
        <View style={styles.leftTextColWide}>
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

  const shouldAnimate = isScreenActive && appForeground && !reduceMotion && !isDragging;

  useEffect(() => {
    if (!shouldAnimate || banners.length <= 1) return;
    const timer = setInterval(() => {
      setActiveIndex((prev) => {
        const next = (prev + 1) % banners.length;
        listRef.current?.scrollToOffset({
          offset: next * cardWidth,
          animated: true,
        });
        return next;
      });
    }, AUTO_SLIDE_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [shouldAnimate, banners.length, cardWidth]);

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
      const slideActive = shouldAnimate && activeIndex === index;
      const onPress = () => onPressBanner(item);

      return (
        <View style={{ width: cardWidth, height: bannerHeight }}>
          {item.imageUrl ? (
            <SlideRemoteGeneric banner={item} onPress={onPress} />
          ) : item.animationType === 'FABRIC_TO_FASHION' ? (
            <SlideFabricToFashion banner={item} animate={slideActive} onPress={onPress} />
          ) : item.animationType === 'FLOATING_PRODUCTS' ? (
            <SlideFloatingProducts banner={item} animate={slideActive} onPress={onPress} />
          ) : item.animationType === 'SLIDING_COLLECTION' ? (
            <SlideSlidingCollection banner={item} animate={slideActive} onPress={onPress} />
          ) : item.animationType === 'STITCHING_MANUFACTURING' ? (
            <SlideStitchingManufacturing banner={item} animate={slideActive} onPress={onPress} />
          ) : item.animationType === 'CARDS_3D_SHOWCASE' ? (
            <SlideCards3DShowcase banner={item} animate={slideActive} onPress={onPress} />
          ) : (
            <SlideRemoteGeneric banner={item} onPress={onPress} />
          )}
        </View>
      );
    },
    [cardWidth, bannerHeight, shouldAnimate, activeIndex, onPressBanner],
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
  slideGradient: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  glowHaloRight: {
    position: 'absolute',
    right: -20,
    top: -15,
    width: 190,
    height: 190,
    borderRadius: 95,
    backgroundColor: 'rgba(255,255,255,0.52)',
  },
  leftTextColWide: {
    width: '52%',
    justifyContent: 'center',
    gap: 5,
    zIndex: 2,
  },
  leftTextColCompact: {
    width: '41%',
    justifyContent: 'center',
    gap: 5,
    zIndex: 2,
  },
  rightTextCol: {
    width: '44%',
    justifyContent: 'center',
    alignItems: 'flex-start',
    paddingLeft: 8,
    gap: 5,
    zIndex: 2,
  },
  rightTextColCompact: {
    width: '42%',
    justifyContent: 'center',
    alignItems: 'flex-start',
    paddingLeft: 6,
    gap: 5,
    zIndex: 2,
  },
  heroTitleDark: {
    fontFamily: 'Inter',
    fontSize: 19,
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
    fontSize: 17,
    lineHeight: 21,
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
    shadowOpacity: 0.28,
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
  visualStageRight: {
    width: '48%',
    height: '100%',
    position: 'relative',
    justifyContent: 'center',
    alignItems: 'center',
  },
  fabricRollWrap: {
    position: 'absolute',
    left: -6,
    bottom: 4,
    width: 82,
    height: 76,
    zIndex: 2,
  },
  transformArrowBadge: {
    position: 'absolute',
    left: 24,
    top: 32,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: 'rgba(255,255,255,0.85)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 3,
  },
  hoodieHeroWrap: {
    position: 'absolute',
    right: -4,
    top: 2,
    width: 118,
    height: 136,
    zIndex: 1,
  },
  containImage: {
    width: '100%',
    height: '100%',
  },
  coverImage: {
    width: '100%',
    height: '100%',
  },
  floatingStageLeft: {
    width: '56%',
    height: '100%',
    position: 'relative',
    justifyContent: 'center',
  },
  floatingPodiumRing: {
    position: 'absolute',
    left: 6,
    right: 4,
    bottom: 6,
    height: 28,
    borderRadius: 999,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.82)',
    backgroundColor: 'rgba(255,255,255,0.28)',
  },
  floatItemHoodie: {
    position: 'absolute',
    left: -4,
    top: 10,
    width: 84,
    height: 98,
    zIndex: 2,
  },
  floatItemTee: {
    position: 'absolute',
    left: 62,
    top: 2,
    width: 72,
    height: 82,
    zIndex: 1,
  },
  floatItemFabrics: {
    position: 'absolute',
    left: 72,
    bottom: 6,
    width: 78,
    height: 70,
    zIndex: 3,
  },
  floatItemSpool: {
    position: 'absolute',
    right: 0,
    top: 16,
    width: 46,
    height: 54,
    zIndex: 2,
  },
  collectionViewport: {
    width: '59%',
    height: 132,
    overflow: 'hidden',
    justifyContent: 'center',
    paddingLeft: 4,
  },
  collectionTrack: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  collectionModelCard: {
    width: 62,
    height: 118,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#E9DEFF',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    shadowColor: '#2B1F51',
    shadowOpacity: 0.14,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
    elevation: 3,
  },
  manufacturingContainer: {
    flex: 1,
    position: 'relative',
    justifyContent: 'center',
    backgroundColor: '#2A0F68',
  },
  manufacturingBgImage: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    width: '100%',
    height: '100%',
  },
  manufacturingScrim: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  stitchSeamLine: {
    position: 'absolute',
    left: -18,
    bottom: 24,
    width: 240,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    opacity: 0.9,
  },
  stitchDash: {
    width: 12,
    height: 2.5,
    borderRadius: 2,
    backgroundColor: '#FFFFFF',
  },
  manufacturingTextCol: {
    alignSelf: 'flex-end',
    width: '54%',
    paddingRight: 16,
    paddingVertical: 10,
    gap: 5,
    zIndex: 2,
  },
  cards3dStageLeft: {
    width: '58%',
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
  },
  cards3dRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  miniCard3D: {
    width: 44,
    height: 76,
    borderRadius: 9,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5DAF8',
    paddingVertical: 4,
    paddingHorizontal: 3,
    alignItems: 'center',
    justifyContent: 'space-between',
    shadowColor: '#3B1E7A',
    shadowOpacity: 0.14,
    shadowRadius: 5,
    shadowOffset: { width: 0, height: 3 },
    elevation: 3,
  },
  miniCardImg: {
    width: 34,
    height: 46,
  },
  miniCardLabel: {
    fontFamily: 'Inter',
    fontSize: 7.2,
    fontWeight: '700',
    color: '#1F1B2E',
    textAlign: 'center',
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
