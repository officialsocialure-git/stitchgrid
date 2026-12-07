import React from 'react';
import { useLocalSearchParams } from 'expo-router';
import BuyerWishlistScreen from '@/features/buyer/sourcing/BuyerWishlistScreen';

export default function BuyerWishlistRoute() {
  const params = useLocalSearchParams<{ guest?: string }>();
  return <BuyerWishlistScreen guestMode={params.guest === '1'} />;
}
