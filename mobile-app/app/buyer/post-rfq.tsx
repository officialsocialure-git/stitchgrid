import React, { useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import CreateRfqModal from '@/features/buyer/sourcing/CreateRfqModal';
import { AppHeader } from '@/components/layout/AppHeader';

export default function PostRfqScreen() {
  const router = useRouter();
  const { supplierName, supplierOrgId, productId, productName, productCategory, productMaterial } = useLocalSearchParams<{ supplierName?: string; supplierOrgId?: string; productId?: string; productName?: string; productCategory?: string; productMaterial?: string }>();
  const [modalVisible, setModalVisible] = useState(true);

  return (
    <View style={{ flex: 1, backgroundColor: '#F7F8FC' }}>
      <AppHeader
        isBack
        role="BUYER"
        title={supplierName ? `RFQ for ${supplierName}` : 'Post New Request'}
        showLogo={false}
        onBack={() => router.back()}
      />
      <CreateRfqModal
        visible={modalVisible}
        supplierOrgId={supplierOrgId}
        supplierName={supplierName}
        productId={productId}
        productName={productName}
        productCategory={productCategory}
        productMaterial={productMaterial}
        onClose={() => {
          setModalVisible(false);
          router.back();
        }}
        onSuccess={() => {
          setModalVisible(false);
          router.replace({ pathname: '/buyer/[section]', params: { section: 'requests' } } as any);
        }}
      />
    </View>
  );
}
