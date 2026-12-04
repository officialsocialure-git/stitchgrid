import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { AppHeader } from '@/components/layout/AppHeader';
import { AppBottomNav } from '@/components/navigation/AppBottomNav';
import BuyerProductMarketplaceScreen from '@/features/buyer/discovery/BuyerProductMarketplaceScreen';

const PURPLE = '#5B13EC';

export default function BuyerProductsRoute() {
  const router = useRouter();
  const [marketplaceView, setMarketplaceView] = useState<'products' | 'manufacturers'>('products');

  const switchToManufacturers = () => {
    router.replace('/workspace?role=BUYER' as any);
  };

  return (
    <View style={{ flex: 1, backgroundColor: '#F8F7FC' }}>
      <AppHeader role="BUYER" isBack title="Products" showCart onBack={() => router.back()} />

      <View
        accessibilityRole="tablist"
        style={{
          width: '100%',
          minHeight: 52,
          marginTop: 10,
          marginBottom: 8,
          padding: 4,
          borderRadius: 999,
          backgroundColor: '#EEEAF7',
          borderWidth: 1,
          borderColor: '#E4DDF1',
          flexDirection: 'row',
          alignItems: 'center',
          gap: 4,
        }}
      >
        <Pressable
          accessibilityRole="tab"
          accessibilityState={{ selected: marketplaceView === 'products' }}
          onPress={() => setMarketplaceView('products')}
          style={{
            flex: 1,
            minHeight: 42,
            borderRadius: 999,
            backgroundColor: marketplaceView === 'products' ? PURPLE : 'transparent',
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 7,
            paddingHorizontal: 8,
          }}
        >
          <MaterialCommunityIcons name="cube-outline" size={18} color={marketplaceView === 'products' ? '#FFFFFF' : '#303746'} />
          <Text style={{ color: marketplaceView === 'products' ? '#FFFFFF' : '#303746', fontSize: 14, fontWeight: '700' }}>Products</Text>
        </Pressable>

        <Pressable
          accessibilityRole="tab"
          accessibilityState={{ selected: marketplaceView === 'manufacturers' }}
          onPress={switchToManufacturers}
          style={{
            flex: 1,
            minHeight: 42,
            borderRadius: 999,
            backgroundColor: marketplaceView === 'manufacturers' ? PURPLE : 'transparent',
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 7,
            paddingHorizontal: 8,
          }}
        >
          <MaterialCommunityIcons name="factory" size={18} color={marketplaceView === 'manufacturers' ? '#FFFFFF' : '#303746'} />
          <Text style={{ color: marketplaceView === 'manufacturers' ? '#FFFFFF' : '#303746', fontSize: 14, fontWeight: '700' }}>Manufacturers</Text>
        </Pressable>
      </View>

      <BuyerProductMarketplaceScreen />
      <AppBottomNav
        role="BUYER"
        activeSection="home"
        onNavigate={section => {
          if (section === 'home') router.replace('/workspace?role=BUYER' as any);
          else if (section === 'rfq') router.push('/buyer/post-rfq' as any);
          else if (section === 'cart') router.push('/buyer/cart' as any);
          else router.push({ pathname: '/buyer/[section]', params: { section } } as any);
        }}
      />
    </View>
  );
}
