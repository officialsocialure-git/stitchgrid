import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, View, type ViewStyle } from 'react-native';

const BASE = '#E9E5F0';

export function SkeletonBlock({ width = '100%', height = 14, radius = 8, style }: {
  width?: number | `${number}%`;
  height?: number;
  radius?: number;
  style?: ViewStyle;
}) {
  const opacity = useRef(new Animated.Value(0.62)).current;
  useEffect(() => {
    const animation = Animated.loop(Animated.sequence([
      Animated.timing(opacity, { toValue: 1, duration: 720, useNativeDriver: true }),
      Animated.timing(opacity, { toValue: 0.62, duration: 720, useNativeDriver: true }),
    ]));
    animation.start();
    return () => animation.stop();
  }, [opacity]);
  return <Animated.View accessibilityLabel="Loading" style={[{ width, height, borderRadius: radius, backgroundColor: BASE, opacity }, style]} />;
}

export function ProductGridSkeleton({ count = 6 }: { count?: number }) {
  return <View style={s.grid}>{Array.from({ length: count }, (_, i) => (
    <View key={i} style={s.productCard}>
      <SkeletonBlock height={142} radius={14} />
      <SkeletonBlock width="82%" height={13} />
      <SkeletonBlock width="56%" height={11} />
      <SkeletonBlock width="68%" height={12} />
    </View>
  ))}</View>;
}

export function ListSkeleton({ count = 4, variant = 'horizontal' }: { count?: number; variant?: 'horizontal' | 'stacked' }) {
  return <View style={s.list}>{Array.from({ length: count }, (_, i) => (
    <View key={i} style={[s.listCard, variant === 'stacked' && s.stacked]}>
      <SkeletonBlock width={variant === 'stacked' ? '100%' : 76} height={variant === 'stacked' ? 112 : 76} radius={12} />
      <View style={s.listCopy}>
        <SkeletonBlock width="48%" height={12} />
        <SkeletonBlock width="86%" height={15} />
        <SkeletonBlock width="66%" height={11} />
        <View style={s.inline}><SkeletonBlock width="28%" height={22} radius={12} /><SkeletonBlock width="28%" height={22} radius={12} /></View>
      </View>
    </View>
  ))}</View>;
}

export function DashboardSkeleton() {
  return <View style={s.dashboard}>
    <SkeletonBlock height={174} radius={20} />
    <View style={s.stats}>{[1, 2, 3, 4].map(i => <View key={i} style={s.stat}><SkeletonBlock height={54} radius={13}/><SkeletonBlock width="70%" height={11}/></View>)}</View>
    <SkeletonBlock width="46%" height={18} />
    <ListSkeleton count={3} />
  </View>;
}

export function DetailSkeleton() {
  return <View style={s.detail}>
    <SkeletonBlock height={250} radius={18} />
    <SkeletonBlock width="72%" height={21} />
    <SkeletonBlock width="45%" height={14} />
    <View style={s.inline}><SkeletonBlock width="30%" height={34} radius={10}/><SkeletonBlock width="30%" height={34} radius={10}/><SkeletonBlock width="30%" height={34} radius={10}/></View>
    <SkeletonBlock height={86} radius={14}/>
    <SkeletonBlock width="55%" height={18}/>
    <ListSkeleton count={2}/>
  </View>;
}

const s = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, paddingBottom: 20 },
  productCard: { width: '47.5%', gap: 9, padding: 9, borderRadius: 16, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#F0EDF4' },
  list: { gap: 12, paddingBottom: 16 },
  listCard: { flexDirection: 'row', gap: 12, padding: 12, borderRadius: 16, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#F0EDF4' },
  stacked: { flexDirection: 'column' },
  listCopy: { flex: 1, gap: 9, justifyContent: 'center' },
  inline: { flexDirection: 'row', gap: 9, alignItems: 'center' },
  dashboard: { gap: 17, paddingBottom: 20 },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  stat: { width: '48%', gap: 7 },
  detail: { gap: 15, paddingBottom: 24 },
});
