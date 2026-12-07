import React from 'react';
import { View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { AppHeader } from '@/components/layout/AppHeader';
import { AppBottomNav } from '@/components/navigation/AppBottomNav';
import BuyerCategoriesScreen from '@/features/buyer/discovery/BuyerCategoriesScreen';

export default function BuyerCategoriesRoute() {
  const router = useRouter();
  const params = useLocalSearchParams<{ tab?: string; guest?: string }>();
  const isGuest = params.guest === '1';

  return (
    <View style={{ flex: 1, backgroundColor: '#FFFFFF' }}>
      <AppHeader
        role="BUYER"
        showLogo
        showCart
        buyerHomeHeader
        guestMode={isGuest}
      />

      <BuyerCategoriesScreen
        initialTab={typeof params.tab === 'string' ? params.tab : undefined}
        guestMode={isGuest}
      />

      <AppBottomNav
        role="BUYER"
        activeSection="categories"
        guestMode={isGuest}
        onNavigate={section => {
          if (section === 'categories') return;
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
