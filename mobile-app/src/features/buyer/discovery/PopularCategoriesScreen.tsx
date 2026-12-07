import { ui } from '@/theme/ui';
import { ProductGridSkeleton } from '@/components/Skeleton';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { AppHeader } from '@/components/layout/AppHeader';
import { AppBottomNav } from '@/components/navigation/AppBottomNav';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { getMarketplaceCategoryImage } from '@/constants';
import { fetchMarketplaceCategories } from '@/services';
import type { MarketplaceCategory } from '@/types';
import { POPULAR_CATEGORIES } from './popularCategories';

export default function PopularCategoriesScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ guest?: string }>();
  const isGuest = params.guest === '1';

  const [supplierSourcing, setSupplierSourcing] = useState<MarketplaceCategory[]>([]);
  const [productGarment, setProductGarment] = useState<MarketplaceCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadAllCategories = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetchMarketplaceCategories();
      setSupplierSourcing(Array.isArray(res?.supplierSourcing) ? res.supplierSourcing : []);
      setProductGarment(Array.isArray(res?.productGarment) ? res.productGarment : []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load complete category directory.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAllCategories();
  }, [loadAllCategories]);

  const handleCategoryPress = (cat: MarketplaceCategory) => {
    const nextParams: Record<string, string> = {
      categorySlug: cat.slug,
      category: cat.name,
      categoryGroup: cat.categoryGroup,
      ...(isGuest ? { guest: '1' } : {}),
    };
    if (cat.filterType === 'BUSINESS_CATEGORY' && cat.filterValue) {
      nextParams.businessCategory = cat.filterValue;
    }
    router.push({ pathname: '/buyer/products', params: nextParams } as any);
  };

  return (
    <View style={s.screen}>
      <AppHeader
        role="BUYER"
        title="All Categories"
        activeSection="home"
        showLogo
        showCart={!isGuest}
        guestMode={isGuest}
      />
      <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
        <View style={s.heading}>
          <Text style={s.title}>Complete STITCHGRID Categories</Text>
          <Text style={s.subtitle}>
            Browse all sourcing services, fabrics, trims, and apparel categories across verified manufacturers.
          </Text>
        </View>

        {loading ? (
          <ProductGridSkeleton count={6} />
        ) : error ? (
          <View style={s.stateWrap}>
            <Text style={s.subtitle}>{error}</Text>
            <Pressable onPress={() => void loadAllCategories()} style={s.retryBtn}>
              <Text style={s.retryText}>Retry</Text>
            </Pressable>
          </View>
        ) : (
          <>
            {supplierSourcing.length > 0 ? (
              <View style={s.sectionBlock}>
                <Text style={s.sectionTitle}>Supplier &amp; Sourcing Categories</Text>
                <View style={s.grid}>
                  {supplierSourcing.map((cat) => {
                    const img = getMarketplaceCategoryImage(cat.slug, cat.imageRef);
                    return (
                      <Pressable
                        key={cat.id}
                        style={s.card}
                        onPress={() => handleCategoryPress(cat)}
                      >
                        <View style={s.artwork}>
                          {img ? (
                            <Image source={img} style={s.artworkImage} resizeMode="contain" />
                          ) : (
                            <MaterialCommunityIcons name="shape-outline" size={32} color={ui.accent} />
                          )}
                        </View>
                        <Text style={s.label} numberOfLines={2}>
                          {cat.name}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ) : null}

            {productGarment.length > 0 ? (
              <View style={s.sectionBlock}>
                <Text style={s.sectionTitle}>Product &amp; Garment Categories</Text>
                <View style={s.grid}>
                  {productGarment.map((cat) => {
                    const img = getMarketplaceCategoryImage(cat.slug, cat.imageRef);
                    return (
                      <Pressable
                        key={cat.id}
                        style={s.card}
                        onPress={() => handleCategoryPress(cat)}
                      >
                        <View style={s.artwork}>
                          {img ? (
                            <Image source={img} style={s.artworkImage} resizeMode="contain" />
                          ) : (
                            <MaterialCommunityIcons name="hanger" size={32} color={ui.accent} />
                          )}
                        </View>
                        <Text style={s.label} numberOfLines={2}>
                          {cat.name}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ) : null}

            {supplierSourcing.length === 0 && productGarment.length === 0 ? (
              <View style={s.grid}>
                {POPULAR_CATEGORIES.map((item) => (
                  <Pressable
                    key={item.id}
                    style={s.card}
                    onPress={() =>
                      router.push({
                        pathname: '/buyer/products',
                        params: {
                          category: item.label,
                          businessCategory: 'Garments',
                          ...(isGuest ? { guest: '1' } : {}),
                        },
                      } as any)
                    }
                  >
                    <View style={s.artwork}>
                      {item.image ? (
                        <Image source={item.image} style={s.artworkImage} resizeMode="contain" />
                      ) : (
                        <MaterialCommunityIcons name={item.icon as any} size={35} color={ui.accent} />
                      )}
                    </View>
                    <Text style={s.label} numberOfLines={2}>
                      {item.label}
                    </Text>
                  </Pressable>
                ))}
              </View>
            ) : null}
          </>
        )}
      </ScrollView>
      <AppBottomNav
        role="BUYER"
        activeSection="home"
        guestMode={isGuest}
        onNavigate={(section) => {
          if (isGuest) {
            if (section === 'home') router.replace('/buyer/products?guest=1' as any);
            else router.push('/login' as any);
            return;
          }
          if (section === 'home') router.replace('/workspace?role=BUYER' as any);
          else if (section === 'rfq') router.push('/buyer/post-rfq' as any);
          else if (section === 'cart') router.push('/buyer/cart' as any);
          else router.push({ pathname: '/buyer/[section]', params: { section } } as any);
        }}
      />
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: ui.canvas },
  content: { padding: 16, paddingBottom: 28, gap: 18, maxWidth: 840, width: '100%', alignSelf: 'center' },
  heading: { gap: 5 },
  title: { fontSize: 19, fontWeight: '900', color: ui.ink },
  subtitle: { fontSize: 12, lineHeight: 18, color: ui.muted },
  sectionBlock: { gap: 12 },
  sectionTitle: { fontSize: 15.5, fontWeight: '800', color: ui.ink },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12 },
  card: {
    width: '31.8%',
    minHeight: 142,
    backgroundColor: ui.surface,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: '#E8E6EF',
    padding: 8,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  artwork: {
    width: '100%',
    height: 90,
    borderRadius: 11,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    padding: 6,
  },
  artworkImage: { width: '100%', height: '100%' },
  label: { fontSize: 12, fontWeight: '700', color: ui.ink, textAlign: 'center', minHeight: 28 },
  stateWrap: { paddingVertical: 40, alignItems: 'center', gap: 10 },
  retryBtn: { backgroundColor: ui.accent, paddingHorizontal: 16, paddingVertical: 8, borderRadius: 999 },
  retryText: { color: '#FFFFFF', fontWeight: '700', fontSize: 12.5 },
});
