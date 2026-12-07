import BuyerProductDetailsScreen from '@/features/buyer/discovery/BuyerProductDetailsScreen';
import { useLocalSearchParams } from 'expo-router';

export default function BuyerProductDetailsRoute() {
  const params = useLocalSearchParams<{ guest?: string }>();
  return <BuyerProductDetailsScreen guestMode={params.guest === '1'} />;
}
