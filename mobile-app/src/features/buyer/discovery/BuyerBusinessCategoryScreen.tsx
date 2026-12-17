import React from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { AppHeader } from '@/components/layout/AppHeader';
import { AppBottomNav } from '@/components/navigation/AppBottomNav';
import { ui } from '@/theme/ui';

type CategoryItem = { id: string; label: string; icon: string; tint: string; color: string; image?: any };

const FABRIC_CATEGORIES: CategoryItem[] = [
  { id: 'denim', label: 'Denim', icon: 'texture', tint: '#E6F0FC', color: '#2463A8', image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486942/stitchgrid/static/mobile/mobile/categories/fabrics/denim.png" } },
  { id: 'cotton', label: 'Cotton', icon: 'leaf', tint: '#F2F5E8', color: '#638044', image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486941/stitchgrid/static/mobile/mobile/categories/fabrics/cotton.png" } },
  { id: 'knitted', label: 'Knitted', icon: 'layers', tint: '#E9DCCB', color: '#5C5852', image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486944/stitchgrid/static/mobile/mobile/categories/fabrics/knitted.png" } },
  { id: 'polyester', label: 'Polyester', icon: 'layers-triple', tint: '#EAF0FA', color: '#5C5852', image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486947/stitchgrid/static/mobile/mobile/categories/fabrics/polyester.png" } },
  { id: 'linen', label: 'Linen', icon: 'flower-outline', tint: '#E9DCCB', color: '#5C5852', image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486945/stitchgrid/static/mobile/mobile/categories/fabrics/linen.png" } },
  { id: 'silk', label: 'Silk', icon: 'waves', tint: '#F8EAF2', color: '#A34F78', image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486847/stitchgrid/static/frontend/frontend/categories/fabrics/silk.png" } },
  { id: 'woven', label: 'Woven', icon: 'grid', tint: '#E8F6EF', color: '#008F55', image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486850/stitchgrid/static/frontend/frontend/categories/fabrics/woven.png" } },
  { id: 'fleece', label: 'Fleece', icon: 'cloud-outline', tint: '#FDFCF8', color: '#6E685F', image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486943/stitchgrid/static/mobile/mobile/categories/fabrics/Fleece.png" } },
  { id: 'rayon', label: 'Rayon / Viscose', icon: 'water-outline', tint: '#EAF2F8', color: '#5C5852', image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486948/stitchgrid/static/mobile/mobile/categories/fabrics/rayon.png" } },
  { id: 'wool', label: 'Wool', icon: 'weather-windy', tint: '#E9DCCB', color: '#5C5852', image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486849/stitchgrid/static/frontend/frontend/categories/fabrics/wool.png" } },
  { id: 'nylon', label: 'Nylon', icon: 'shield-outline', tint: '#E9DCCB', color: '#5C5852', image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486843/stitchgrid/static/frontend/frontend/categories/fabrics/nylon.png" } },
  { id: 'blended', label: 'Blended Fabric', icon: 'texture-box', tint: '#FDFCF8', color: '#5C5852', image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486940/stitchgrid/static/mobile/mobile/categories/fabrics/blended%20fabric.png" } },
];

const TRIM_CATEGORIES: CategoryItem[] = [
  { id: 'zippers', label: 'Zippers', icon: 'link-variant', tint: '#E9DCCB', color: '#17181C', image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486959/stitchgrid/static/mobile/mobile/categories/trims/zippers.png" } },
  { id: 'buttons', label: 'Buttons', icon: 'button-pointer', tint: '#FFF2DD', color: '#A96C1B', image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486950/stitchgrid/static/mobile/mobile/categories/trims/buttons.png" } },
  { id: 'threads', label: 'Threads', icon: 'needle', tint: '#FBEAF0', color: '#C75B82', image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486957/stitchgrid/static/mobile/mobile/categories/trims/threads.png" } },
  { id: 'labels', label: 'Labels & Tags', icon: 'tag-outline', tint: '#EAF0FA', color: '#5C5852', image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797487152/stitchgrid/static/mobile/mobile/categories/trims/labels-and-tags.png" } },
  { id: 'elastic', label: 'Elastic Bands', icon: 'waves', tint: '#FDFCF8', color: '#5C5852', image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486952/stitchgrid/static/mobile/mobile/categories/trims/Elastic%20bands.png" } },
  { id: 'laces', label: 'Laces & Ribbons', icon: 'ribbon', tint: '#FBEAF0', color: '#B65B83', image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797487153/stitchgrid/static/mobile/mobile/categories/trims/laces-and-ribbons.png" } },
  { id: 'drawstrings', label: 'Drawstrings', icon: 'link', tint: '#E9DCCB', color: '#5C5852', image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486951/stitchgrid/static/mobile/mobile/categories/trims/drawstrings.png" } },
  { id: 'buckles', label: 'Buckles & Fasteners', icon: 'paperclip', tint: '#E9DCCB', color: '#5C5852', image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797487149/stitchgrid/static/mobile/mobile/categories/trims/buckles-and-fasteners.png" } },
  { id: 'hooks', label: 'Hooks & Eyelets', icon: 'link-variant', tint: '#E8F6EF', color: '#008F55', image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797487151/stitchgrid/static/mobile/mobile/categories/trims/hooks-and-eyelets.png" } },
  { id: 'patches', label: 'Patches & Badges', icon: 'shape-outline', tint: '#FDFCF8', color: '#5C5852', image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797487154/stitchgrid/static/mobile/mobile/categories/trims/patches-and-badges.png" } },
  { id: 'interlining', label: 'Interlining', icon: 'layers-outline', tint: '#E9DCCB', color: '#5C5852', image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486954/stitchgrid/static/mobile/mobile/categories/trims/Interlining.png" } },
  { id: 'velcro', label: 'Velcro', icon: 'view-grid-outline', tint: '#EAF2F8', color: '#5C5852', image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486958/stitchgrid/static/mobile/mobile/categories/trims/velcro.png" } },
];

export default function BuyerBusinessCategoryScreen({ category }: { category: 'Fabrics' | 'Trims' }) {
  const router = useRouter();
  const isFabric = category === 'Fabrics';
  const items = isFabric ? FABRIC_CATEGORIES : TRIM_CATEGORIES;
  const title = isFabric ? 'Explore Fabric Categories' : 'Explore Trims Categories';
  const subtitle = isFabric
    ? 'Browse fabric types and discover suppliers offering the materials you need.'
    : 'Browse garment trims and accessories from suppliers across STITCHGRID.';

  const openCategory = (label: string) => router.push({
    pathname: '/buyer/products',
    params: { category: label, businessCategory: category },
  } as any);

  return (
    <View style={s.screen}>
      <AppHeader role="BUYER" isBack showLogo />
      <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
        <View style={s.heading}>
          <Text style={s.title}>{title}</Text>
          <Text style={s.subtitle}>{subtitle}</Text>
        </View>
        <View style={s.grid}>
          {items.map(item => (
            <Pressable
              key={item.id}
              style={({ pressed }) => [s.card, pressed && s.cardPressed]}
              onPress={() => openCategory(item.label)}
              accessibilityRole="button"
              accessibilityLabel={`Browse ${item.label} ${category.toLowerCase()}`}
            >
              <View style={[s.artwork, { backgroundColor: item.tint }]}>
                {item.image
                  ? <Image source={item.image} style={s.categoryImage} resizeMode="contain" />
                  : <MaterialCommunityIcons name={item.icon as any} size={42} color={item.color} />}
              </View>
              <Text style={s.label} numberOfLines={2}>{item.label}</Text>
            </Pressable>
          ))}
        </View>
      </ScrollView>
      <AppBottomNav role="BUYER" activeSection="home" onNavigate={section => {
        if (section === 'home') router.replace('/workspace?role=BUYER' as any);
        else router.push({ pathname: '/buyer/[section]', params: { section } } as any);
      }} />
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: ui.canvas },
  content: { padding: 16, paddingBottom: 28, gap: 17, maxWidth: 840, width: '100%', alignSelf: 'center' },
  heading: { gap: 5 },
  title: { fontSize: 19, fontWeight: '900', color: ui.ink },
  subtitle: { fontSize: 12, lineHeight: 18, color: ui.muted },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 13 },
  card: { width: '31.8%', minHeight: 150, backgroundColor: ui.surface, borderRadius: 15, borderWidth: 1, borderColor: '#E9DCCB', padding: 8, alignItems: 'center', justifyContent: 'center', gap: 9, shadowColor: '#B87409', shadowOpacity: .045, shadowRadius: 5, shadowOffset: { width: 0, height: 2 }, elevation: 1 },
  cardPressed: { opacity: .78, transform: [{ scale: .97 }] },
  artwork: { width: '100%', height: 104, borderRadius: 11, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  categoryImage: { width: '100%', height: '100%' },
  label: { fontSize: 12, fontWeight: '800', color: ui.ink, textAlign: 'center', minHeight: 30 },
});
