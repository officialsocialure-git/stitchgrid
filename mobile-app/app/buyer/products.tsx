import React from 'react';
import { View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { AppHeader } from '@/components/layout/AppHeader';
import { AppBottomNav } from '@/components/navigation/AppBottomNav';
import BuyerProductMarketplaceScreen from '@/features/buyer/discovery/BuyerProductMarketplaceScreen';

export default function BuyerProductsRoute() {
  const router = useRouter();
  const params = useLocalSearchParams<{ guest?: string; categorySlug?: string }>();
  const isGuest = params.guest === '1';
  const isCategoryListing = Boolean(params.categorySlug && params.categorySlug !== 'all-categories');

  return (
    <View style={{ flex: 1, backgroundColor: '#F8F7FC' }}>
      {!isCategoryListing ? (
        <AppHeader
          role="BUYER"
          showLogo
          showCart
          buyerHomeHeader
          guestMode={isGuest}
        />
      ) : null}

      <BuyerProductMarketplaceScreen guestMode={isGuest} marketplaceListingMode />
      <AppBottomNav
        role="BUYER"
        activeSection="home"
        guestMode={isGuest}
        onNavigate={section => {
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
