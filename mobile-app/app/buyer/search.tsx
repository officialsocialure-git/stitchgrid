import React from 'react';
import { SafeAreaView, StatusBar } from 'react-native';
import BuyerSearchScreen from '@/features/buyer/discovery/BuyerSearchScreen';

export default function BuyerSearchRoute() {
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#FFFFFF' }}>
      <StatusBar barStyle="dark-content" />
      <BuyerSearchScreen />
    </SafeAreaView>
  );
}
