import { ui } from '@/theme/ui';
import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import SupplierDashboard from '@/features/supplier/dashboard/SupplierDashboard';
import SupplierRequestsScreen from '@/features/supplier/sourcing/SupplierRequestsScreen';
import SupplierMyOffersScreen from '@/features/supplier/sourcing/SupplierMyOffersScreen';
import SupplierOfferDetailsScreen from '@/features/supplier/sourcing/SupplierOfferDetailsScreen';
import SupplierMyOrdersScreen from '@/features/supplier/orders/SupplierMyOrdersScreen';
import BuyerOrderTrackingScreen from '@/features/shared/orders/OrderTrackingScreen';
import BuyerSamplesScreen from '@/features/shared/samples/SamplesScreen';
import BuyerNotificationsScreen from '@/features/shared/notifications/NotificationsScreen';
import BuyerChatScreen from '@/features/shared/chat/ChatScreen';
import OrganizationSettingsScreen from '@/features/shared/settings/OrganizationSettingsScreen';
import SupplierAccountSettingsScreen from '@/features/supplier/profile/SupplierAccountSettingsScreen';
import SupplierBusinessProfileScreen from '@/features/supplier/profile/SupplierBusinessProfileScreen';
import SupplierBusinessCategoriesScreen from '@/features/supplier/profile/SupplierBusinessCategoriesScreen';
import SupplierCategoryManagementScreen from '@/features/supplier/profile/SupplierCategoryManagementScreen';
import SupplierTrendyCollectionScreen from '@/features/supplier/catalog/SupplierTrendyCollectionScreen';
import SupplierReelsScreen from '@/features/supplier/catalog/SupplierReelsScreen';
import SupplierViralTrendsScreen from '@/features/supplier/catalog/SupplierViralTrendsScreen';
import SupplierBusinessGalleryScreen from '@/features/supplier/profile/SupplierBusinessGalleryScreen';
import SupplierProductsPortfolioScreen from '@/features/supplier/catalog/SupplierProductsPortfolioScreen';
import SupplierFabricProductsPortfolioScreen from '@/features/supplier/catalog/SupplierFabricProductsPortfolioScreen';
import SupplierCertificationsScreen from '@/features/supplier/profile/SupplierCertificationsScreen';
import SupplierReviewsManagementScreen from '@/features/supplier/profile/SupplierReviewsManagementScreen';
import SupplierCompanyInformationScreen from '@/features/supplier/profile/SupplierCompanyInformationScreen';
import SupplierManufacturingCapabilitiesScreen from '@/features/supplier/capabilities/SupplierManufacturingCapabilitiesScreen';
import SupplierFabricManufacturingCapabilitiesScreen from '@/features/supplier/capabilities/SupplierFabricManufacturingCapabilitiesScreen';
import SupplierTrimsManufacturingCapabilitiesScreen from '@/features/supplier/capabilities/SupplierTrimsManufacturingCapabilitiesScreen';
import SupplierPaymentsScreen from '@/features/supplier/payments/SupplierPaymentsScreen';
import { AppHeader } from '@/components/layout/AppHeader';

const labels: Record<string, string> = {
  requests: 'Buyer Requests',
  offers: 'My Offers',
  orders: 'My Orders',
  tracking: 'Tracking',
  samples: 'Samples',
  chat: 'Chats',
  payments: 'Payments',
};

export default function SupplierSectionScreen() {
  const { section, category } = useLocalSearchParams<{ section?: string; category?: string }>();
  if (section === 'notifications') return <BuyerNotificationsScreen />;
  if (section === 'chat') return <BuyerChatScreen />;
  if (section === 'business-profile') return <SupplierBusinessProfileScreen />;
  if (section === 'business-categories') return <SupplierBusinessCategoriesScreen />;
  if (section === 'supplier-category-management') return <SupplierCategoryManagementScreen />;
  if (section === 'trendy-collection') return <SupplierTrendyCollectionScreen />;
  if (section === 'supplier-reels') return <SupplierReelsScreen />;
  if (section === 'viral-trends') return <SupplierViralTrendsScreen />;
  if (section === 'business-gallery') return <SupplierBusinessGalleryScreen />;
  if (section === 'catalog') return <SupplierProductsPortfolioScreen />;
  if (section === 'fabric-catalog') return <SupplierFabricProductsPortfolioScreen />;
  if (section === 'trims-catalog') return <SupplierProductsPortfolioScreen categoryOverride="Trims" />;
  if (section === 'business-certifications') return <SupplierCertificationsScreen />;
  if (section === 'supplier-reviews') return <SupplierReviewsManagementScreen />;
  if (section === 'company-information') return <SupplierCompanyInformationScreen />;
  if (section === 'manufacturing-capabilities' && category === 'Fabrics') return <SupplierFabricManufacturingCapabilitiesScreen />;
  if (section === 'manufacturing-capabilities' && category === 'Trims') return <SupplierTrimsManufacturingCapabilitiesScreen />;
  if (section === 'manufacturing-capabilities') return <SupplierManufacturingCapabilitiesScreen />;
  if (section === 'organization-settings' || section === 'profile') return <OrganizationSettingsScreen />;
  if (section === 'account-settings') return <SupplierAccountSettingsScreen />;
  if (section === 'home' || !section) return <SupplierDashboard />;
  if (section === 'requests') return <SupplierRequestsScreen />;
  if (section === 'offers') return <SupplierMyOffersScreen />;
  if (section === 'offer-details') return <SupplierOfferDetailsScreen />;
  if (section === 'orders') return <SupplierMyOrdersScreen />;
  if (section === 'tracking') return <BuyerOrderTrackingScreen />;
  if (section === 'samples') return <BuyerSamplesScreen />;
  if (section === 'payments' || section === 'payment-history') return <SupplierPaymentsScreen />;

  const title = labels[section] || 'Supplier Workspace';
  return (
    <View style={{ flex: 1, backgroundColor: '#F7F8FC' }}>
      <AppHeader isBack role="SUPPLIER" title={title} showLogo={false} />
      <View style={styles.container}>
        <Text style={styles.brand}>STITCHGRID</Text>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.note}>This section is not available in the mobile app yet. Your requests, offers and orders are still available from the workspace.</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: ui.canvas, alignItems: 'center', justifyContent: 'center', padding: 28 },
  brand: { color: ui.accent, fontSize: 24, fontWeight: '700' },
  title: { marginTop: 18, color: '#24212A', fontSize: 20, fontWeight: '700' },
  note: { marginTop: 10, color: '#77717D', fontSize: 14, textAlign: 'center', lineHeight: 21 },
});
