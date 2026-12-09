import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Image,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';

const BRAND_PURPLE = '#5B13EC';
const CARD_HEIGHT = 84;
const CARD_GAP = 9;
const SCROLL_SPEED_PX_PER_SEC = 26;

export type TrendingCreatorItem = {
  id: string;
  productId: string;
  name?: string | null;
  imageUrl: string;
  images?: string[] | null;
  organization: {
    id: string;
    name: string;
    city?: string | null;
  };
};

type MarqueeRowProps = {
  items: TrendingCreatorItem[];
  direction: 'ltr' | 'rtl';
  cardWidth: number;
  containerWidth: number;
  isScreenActive: boolean;
  resolveImageUrl: (value?: string | null) => string;
  onPressCreator: (creator: TrendingCreatorItem) => void;
};

function wrapOffset(value: number, cycleWidth: number): number {
  if (cycleWidth <= 0) return 0;
  // Normalize into [-cycleWidth, 0)
  const mod = ((value % cycleWidth) + cycleWidth) % cycleWidth;
  return mod === 0 ? -cycleWidth : mod - cycleWidth;
}

const AutoScrollCreatorRow = memo(function AutoScrollCreatorRow({
  items,
  direction,
  cardWidth,
  containerWidth,
  isScreenActive,
  resolveImageUrl,
  onPressCreator,
}: MarqueeRowProps) {
  const step = cardWidth + CARD_GAP;
  const baseWidth = Math.max(step, items.length * step);
  const repeatsPerCycle = Math.max(1, Math.ceil((containerWidth + 48) / baseWidth));
  const cycleItems = useMemo(() => {
    const chunk: TrendingCreatorItem[] = [];
    for (let i = 0; i < repeatsPerCycle; i += 1) {
      chunk.push(...items);
    }
    return chunk;
  }, [items, repeatsPerCycle]);

  const cycleWidth = cycleItems.length * step;
  const initialOffset = direction === 'ltr' ? -cycleWidth : 0;

  const translateX = useRef(new Animated.Value(initialOffset)).current;
  const currentOffsetRef = useRef<number>(initialOffset);
  const dragStartOffsetRef = useRef<number>(initialOffset);
  const activeAnimRef = useRef<Animated.CompositeAnimation | null>(null);
  const resumeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [isPaused, setIsPaused] = useState(false);

  useEffect(() => {
    const id = translateX.addListener(({ value }) => {
      currentOffsetRef.current = value;
    });
    return () => {
      translateX.removeListener(id);
    };
  }, [translateX]);

  const stopMotion = useCallback(() => {
    if (resumeTimerRef.current) {
      clearTimeout(resumeTimerRef.current);
      resumeTimerRef.current = null;
    }
    if (activeAnimRef.current) {
      activeAnimRef.current.stop();
      activeAnimRef.current = null;
    }
    translateX.stopAnimation();
  }, [translateX]);

  const startLoopFromCurrent = useCallback(() => {
    if (!isScreenActive || isPaused || cycleWidth <= 0) return;

    const fullDuration = Math.max(2500, Math.round((cycleWidth / SCROLL_SPEED_PX_PER_SEC) * 1000));
    const cur = currentOffsetRef.current;

    if (direction === 'ltr') {
      // Moves rightward from -cycleWidth toward 0
      const normalized = cur >= 0 ? -cycleWidth : cur < -cycleWidth ? wrapOffset(cur, cycleWidth) : cur;
      translateX.setValue(normalized);
      const remainingDist = Math.abs(0 - normalized);
      const firstDuration = Math.max(
        120,
        Math.round((remainingDist / SCROLL_SPEED_PX_PER_SEC) * 1000),
      );

      const finishFirstHalf = Animated.timing(translateX, {
        toValue: 0,
        duration: firstDuration,
        easing: Easing.linear,
        useNativeDriver: true,
      });

      const continuousLoop = Animated.loop(
        Animated.sequence([
          Animated.timing(translateX, {
            toValue: -cycleWidth,
            duration: 0,
            useNativeDriver: true,
          }),
          Animated.timing(translateX, {
            toValue: 0,
            duration: fullDuration,
            easing: Easing.linear,
            useNativeDriver: true,
          }),
        ]),
      );

      const sequence = Animated.sequence([finishFirstHalf, continuousLoop]);
      activeAnimRef.current = sequence;
      sequence.start();
    } else {
      // Moves leftward from 0 toward -cycleWidth
      const normalized = cur <= -cycleWidth ? 0 : cur > 0 ? wrapOffset(cur, cycleWidth) : cur;
      translateX.setValue(normalized);
      const remainingDist = Math.max(0, cycleWidth + normalized);
      const firstDuration = Math.max(
        120,
        Math.round((remainingDist / SCROLL_SPEED_PX_PER_SEC) * 1000),
      );

      const finishFirstHalf = Animated.timing(translateX, {
        toValue: -cycleWidth,
        duration: firstDuration,
        easing: Easing.linear,
        useNativeDriver: true,
      });

      const continuousLoop = Animated.loop(
        Animated.sequence([
          Animated.timing(translateX, {
            toValue: 0,
            duration: 0,
            useNativeDriver: true,
          }),
          Animated.timing(translateX, {
            toValue: -cycleWidth,
            duration: fullDuration,
            easing: Easing.linear,
            useNativeDriver: true,
          }),
        ]),
      );

      const sequence = Animated.sequence([finishFirstHalf, continuousLoop]);
      activeAnimRef.current = sequence;
      sequence.start();
    }
  }, [cycleWidth, direction, isPaused, isScreenActive, translateX]);

  useEffect(() => {
    const resetVal = direction === 'ltr' ? -cycleWidth : 0;
    currentOffsetRef.current = resetVal;
    translateX.setValue(resetVal);
  }, [cycleWidth, direction, translateX]);

  useEffect(() => {
    stopMotion();
    if (isScreenActive && !isPaused) {
      startLoopFromCurrent();
    }
    return () => {
      stopMotion();
    };
  }, [isPaused, isScreenActive, startLoopFromCurrent, stopMotion]);

  const scheduleResume = useCallback(() => {
    if (resumeTimerRef.current) clearTimeout(resumeTimerRef.current);
    resumeTimerRef.current = setTimeout(() => {
      setIsPaused(false);
    }, 650);
  }, []);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => false,
        onMoveShouldSetPanResponder: (_evt, gs) =>
          Math.abs(gs.dx) > 6 && Math.abs(gs.dx) > Math.abs(gs.dy) * 1.1,
        onPanResponderGrant: () => {
          stopMotion();
          setIsPaused(true);
          dragStartOffsetRef.current = currentOffsetRef.current;
        },
        onPanResponderMove: (_evt, gs) => {
          const next = wrapOffset(dragStartOffsetRef.current + gs.dx, cycleWidth);
          currentOffsetRef.current = next;
          translateX.setValue(next);
        },
        onPanResponderRelease: () => {
          scheduleResume();
        },
        onPanResponderTerminate: () => {
          scheduleResume();
        },
      }),
    [cycleWidth, scheduleResume, stopMotion, translateX],
  );

  // Render two identical cycles side-by-side for a 0px seamless infinite loop
  const trackItems = useMemo(() => [...cycleItems, ...cycleItems], [cycleItems]);

  return (
    <View style={styles.marqueeClip} {...panResponder.panHandlers}>
      <Animated.View
        style={[
          styles.marqueeTrack,
          { transform: [{ translateX }] },
        ]}
      >
        {trackItems.map((creator, idx) => {
          const displayName = creator.organization?.name || creator.name || 'Creator';
          const photoUri = resolveImageUrl(creator.imageUrl);
          return (
            <Pressable
              key={`${direction}-${creator.id}-${idx}`}
              onPressIn={() => {
                stopMotion();
                setIsPaused(true);
              }}
              onPressOut={() => {
                scheduleResume();
              }}
              onPress={() => onPressCreator(creator)}
              style={[styles.creatorCard, { width: cardWidth }]}
              accessibilityRole="button"
              accessibilityLabel={`View ${displayName}`}
            >
              {photoUri ? (
                <Image
                  source={{ uri: photoUri }}
                  style={styles.creatorImage}
                  resizeMode="cover"
                />
              ) : null}
              <LinearGradient
                colors={[
                  'rgba(32, 29, 40, 0.84)',
                  'rgba(32, 29, 40, 0.56)',
                  'rgba(32, 29, 40, 0.10)',
                ]}
                locations={[0, 0.52, 1]}
                start={{ x: 0, y: 0.5 }}
                end={{ x: 1, y: 0.5 }}
                style={styles.cardScrim}
              />
              <View style={styles.cardOverlayContent}>
                <Text numberOfLines={2} style={styles.creatorName}>
                  {displayName}
                </Text>
                <View style={styles.viewLinkRow}>
                  <Text style={styles.viewText}>View</Text>
                  <MaterialCommunityIcons
                    name="arrow-right"
                    size={12}
                    color="#E9D8FF"
                  />
                </View>
              </View>
            </Pressable>
          );
        })}
      </Animated.View>
    </View>
  );
});

type SectionProps = {
  creators: TrendingCreatorItem[];
  loading: boolean;
  error: string;
  isScreenActive: boolean;
  resolveImageUrl: (value?: string | null) => string;
  onPressCreator: (creator: TrendingCreatorItem) => void;
  onPressViewAll: () => void;
  onRetry: () => void;
};

export const TrendingCreatorsSection = memo(function TrendingCreatorsSection({
  creators,
  loading,
  error,
  isScreenActive,
  resolveImageUrl,
  onPressCreator,
  onPressViewAll,
  onRetry,
}: SectionProps) {
  const { width: screenWidth } = useWindowDimensions();
  const containerWidth = Math.max(280, Math.min(screenWidth, 900) - 24);
  const cardWidth = Math.max(128, Math.min(168, Math.floor((containerWidth - 16) / 2.45)));

  const { upperRow, lowerRow } = useMemo(() => {
    if (creators.length <= 1) {
      return { upperRow: creators, lowerRow: [] as TrendingCreatorItem[] };
    }
    const splitIndex = Math.ceil(creators.length / 2);
    return {
      upperRow: creators.slice(0, splitIndex),
      lowerRow: creators.slice(splitIndex),
    };
  }, [creators]);

  return (
    <View style={styles.sectionWrapper}>
      <View style={styles.headerRow}>
        <View style={styles.headingLeft}>
          <MaterialCommunityIcons name="fire" size={23} color={BRAND_PURPLE} />
          <Text style={styles.sectionTitle}>Trending Creators</Text>
        </View>
        <Pressable
          onPress={onPressViewAll}
          hitSlop={8}
          style={styles.viewAllBtn}
          accessibilityRole="button"
          accessibilityLabel="View all trending creators"
        >
          <Text style={styles.viewAllText}>View All</Text>
          <MaterialCommunityIcons name="arrow-right" size={16} color={BRAND_PURPLE} />
        </Pressable>
      </View>

      {loading ? (
        <View style={styles.skeletonWrap}>
          {[0, 1].map(rowIdx => (
            <View key={rowIdx} style={styles.skeletonRow}>
              {[0, 1, 2].map(colIdx => (
                <View
                  key={colIdx}
                  style={[styles.skeletonCard, { width: cardWidth }]}
                />
              ))}
            </View>
          ))}
        </View>
      ) : error ? (
        <View style={styles.stateBox}>
          <MaterialCommunityIcons
            name="alert-circle-outline"
            size={20}
            color="#B91C1C"
          />
          <Text style={styles.errorText} numberOfLines={2}>
            {error}
          </Text>
          <Pressable onPress={onRetry} style={styles.retryPill}>
            <Text style={styles.retryPillText}>Retry</Text>
          </Pressable>
        </View>
      ) : creators.length === 0 ? (
        <View style={styles.emptyBox}>
          <MaterialCommunityIcons
            name="image-multiple-outline"
            size={19}
            color="#8B819B"
          />
          <Text style={styles.emptyText}>
            Approved supplier creator collections will appear here.
          </Text>
        </View>
      ) : (
        <View style={styles.rowsContainer}>
          <AutoScrollCreatorRow
            items={upperRow}
            direction="ltr"
            cardWidth={cardWidth}
            containerWidth={containerWidth}
            isScreenActive={isScreenActive}
            resolveImageUrl={resolveImageUrl}
            onPressCreator={onPressCreator}
          />
          {lowerRow.length > 0 ? (
            <AutoScrollCreatorRow
              items={lowerRow}
              direction="rtl"
              cardWidth={cardWidth}
              containerWidth={containerWidth}
              isScreenActive={isScreenActive}
              resolveImageUrl={resolveImageUrl}
              onPressCreator={onPressCreator}
            />
          ) : null}
        </View>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  sectionWrapper: {
    marginTop: 4,
    marginBottom: 4,
    gap: 10,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  headingLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  sectionTitle: {
    fontSize: 17.5,
    fontWeight: '800',
    color: '#111827',
    letterSpacing: -0.2,
  },
  viewAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingVertical: 4,
  },
  viewAllText: {
    fontSize: 13,
    fontWeight: '700',
    color: BRAND_PURPLE,
  },
  rowsContainer: {
    gap: 10,
  },
  marqueeClip: {
    width: '100%',
    height: CARD_HEIGHT,
    overflow: 'hidden',
  },
  marqueeTrack: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: CARD_GAP,
  },
  creatorCard: {
    height: CARD_HEIGHT,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#C9C4BE',
    position: 'relative',
    justifyContent: 'center',
  },
  creatorImage: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    width: '100%',
    height: '100%',
  },
  cardScrim: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  cardOverlayContent: {
    width: '64%',
    paddingLeft: 10,
    paddingRight: 4,
    justifyContent: 'center',
    gap: 4,
  },
  creatorName: {
    color: '#FFFFFF',
    fontSize: 11.5,
    lineHeight: 14.5,
    fontWeight: '700',
    textShadowColor: 'rgba(0, 0, 0, 0.35)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  viewLinkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  viewText: {
    color: '#FFFFFF',
    fontSize: 10.5,
    fontWeight: '600',
  },
  skeletonWrap: {
    gap: 10,
    overflow: 'hidden',
  },
  skeletonRow: {
    flexDirection: 'row',
    gap: CARD_GAP,
  },
  skeletonCard: {
    height: CARD_HEIGHT,
    borderRadius: 12,
    backgroundColor: '#EFEBF7',
  },
  stateBox: {
    minHeight: 56,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#FECACA',
    backgroundColor: '#FEF2F2',
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  errorText: {
    flex: 1,
    fontSize: 12,
    color: '#991B1B',
    fontWeight: '600',
  },
  retryPill: {
    backgroundColor: BRAND_PURPLE,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  retryPillText: {
    color: '#FFFFFF',
    fontSize: 11.5,
    fontWeight: '700',
  },
  emptyBox: {
    minHeight: 54,
    borderRadius: 12,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#DDD5EA',
    backgroundColor: '#FAF8FD',
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  emptyText: {
    flex: 1,
    fontSize: 12,
    color: '#6B7280',
  },
});
