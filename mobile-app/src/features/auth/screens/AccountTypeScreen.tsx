import React, { useState } from 'react';
import {
  Image,
  ImageBackground,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { STITCHGRID_LOGO } from '@/theme/assets';

const WELCOME_BG = { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486784/stitchgrid/static/frontend/frontend/auth/welcome-bg.jpg" };
const BUYER_ART = { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486782/stitchgrid/static/frontend/frontend/auth/role-buyer.jpg" };
const SUPPLIER_ART = { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486783/stitchgrid/static/frontend/frontend/auth/role-supplier.jpg" };

type AccountType = 'BUYER' | 'SUPPLIER';

export default function AccountTypeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const compact = height < 740;
  const [selectedType, setSelectedType] = useState<AccountType | null>(null);

  const continueToRegistration = () => {
    if (!selectedType) return;
    router.push({ pathname: '/register', params: { type: selectedType } });
  };

  return (
    <ImageBackground source={WELCOME_BG} style={styles.screen} imageStyle={styles.bgImage} resizeMode="cover">
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingTop: Math.max(insets.top, 12) + (compact ? 4 : 8),
            paddingBottom: Math.max(insets.bottom, 16) + (compact ? 14 : 24),
          },
        ]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        bounces={false}
      >
        <View style={[styles.container, { maxWidth: Math.min(width - 28, 460) }]}>
          <View style={styles.topRow}>
            <Pressable
              onPress={() => router.back()}
              style={({ pressed }) => [styles.backBtn, pressed && styles.pressed]}
              accessibilityRole="button"
              accessibilityLabel="Go back"
            >
              <MaterialCommunityIcons name="arrow-left" size={20} color="#17181C" />
            </Pressable>
            <Image
              source={STITCHGRID_LOGO}
              style={[styles.logo, compact && { height: 48 }]}
              resizeMode="contain"
              accessibilityLabel="STITCHGRID - The Garment Manufacturing Network"
            />
            <View style={styles.backSpacer} />
          </View>

          <View style={[styles.headerBlock, compact && { marginTop: 10, marginBottom: 14 }]}>
            <Text style={[styles.title, compact && { fontSize: 22 }]}>Create Your Account</Text>
            <Text style={styles.subtitle}>Join STITCHGRID as a Buyer or Supplier</Text>
          </View>

          <View style={[styles.cardsStack, compact && { gap: 12 }]}>
            <Pressable
              onPress={() => setSelectedType('BUYER')}
              style={({ pressed }) => [
                styles.roleCard,
                selectedType === 'BUYER' && styles.roleCardSelected,
                pressed && styles.pressed,
              ]}
              accessibilityRole="radio"
              accessibilityState={{ selected: selectedType === 'BUYER' }}
              accessibilityLabel="Select Buyer role"
            >
              <View style={styles.cardRow}>
                <Image
                  source={BUYER_ART}
                  style={[styles.artImage, compact && { width: 92, height: 92 }]}
                  resizeMode="contain"
                />
                <View style={styles.cardContent}>
                  <View style={styles.cardTitleRow}>
                    <Text style={styles.cardTitle}>Buyer</Text>
                    <View style={[styles.radioOuter, selectedType === 'BUYER' && styles.radioOuterSelected]}>
                      {selectedType === 'BUYER' && <View style={styles.radioInner} />}
                    </View>
                  </View>
                  <Text style={styles.cardDescription}>
                    Source garments, fabrics, trims and manufacturing from verified suppliers.
                  </Text>
                  <View style={styles.featurePill}>
                    <MaterialCommunityIcons name="cart-outline" size={14} color="#D68B0E" />
                    <Text numberOfLines={1} adjustsFontSizeToFit style={styles.featureText}>
                      Buy  |  Request Quotes  |  Manage Orders
                    </Text>
                  </View>
                </View>
              </View>
            </Pressable>

            <Pressable
              onPress={() => setSelectedType('SUPPLIER')}
              style={({ pressed }) => [
                styles.roleCard,
                selectedType === 'SUPPLIER' && styles.roleCardSelected,
                pressed && styles.pressed,
              ]}
              accessibilityRole="radio"
              accessibilityState={{ selected: selectedType === 'SUPPLIER' }}
              accessibilityLabel="Select Supplier role"
            >
              <View style={styles.cardRow}>
                <Image
                  source={SUPPLIER_ART}
                  style={[styles.artImage, compact && { width: 92, height: 92 }]}
                  resizeMode="contain"
                />
                <View style={styles.cardContent}>
                  <View style={styles.cardTitleRow}>
                    <Text style={styles.cardTitle}>Supplier</Text>
                    <View style={[styles.radioOuter, selectedType === 'SUPPLIER' && styles.radioOuterSelected]}>
                      {selectedType === 'SUPPLIER' && <View style={styles.radioInner} />}
                    </View>
                  </View>
                  <Text style={styles.cardDescription}>
                    Showcase your manufacturing capabilities, receive RFQs, and grow your business.
                  </Text>
                  <View style={styles.featurePill}>
                    <MaterialCommunityIcons name="cube-outline" size={14} color="#D68B0E" />
                    <Text numberOfLines={1} adjustsFontSizeToFit style={styles.featureText}>
                      Get RFQs  |  Share Quotes  |  Win Orders
                    </Text>
                  </View>
                </View>
              </View>
            </Pressable>
          </View>

          <Pressable
            onPress={continueToRegistration}
            disabled={!selectedType}
            style={({ pressed }) => [
              styles.continueBtn,
              compact && { height: 48, marginTop: 18 },
              !selectedType && styles.continueBtnDisabled,
              pressed && selectedType && styles.pressed,
            ]}
            accessibilityRole="button"
            accessibilityState={{ disabled: !selectedType }}
            accessibilityLabel="Continue"
          >
            <Text style={styles.continueBtnText}>Continue</Text>
            <MaterialCommunityIcons name="arrow-right" size={20} color="#FFFFFF" />
          </Pressable>
        </View>
      </ScrollView>
    </ImageBackground>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#FFFFFF' },
  bgImage: { width: '100%', height: '100%' },
  scrollContent: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14 },
  container: { width: '100%', alignItems: 'center' },
  topRow: { width: '100%', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E9DCCB',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#17181C',
    shadowOpacity: 0.08,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  backSpacer: { width: 38 },
  logo: { flex: 1, maxWidth: 230, height: 54 },
  headerBlock: { marginTop: 18, marginBottom: 20, alignItems: 'center' },
  title: { fontSize: 24, fontWeight: '800', color: '#17181C', letterSpacing: -0.4, textAlign: 'center' },
  subtitle: { marginTop: 5, fontSize: 13.5, color: '#3F3D39', textAlign: 'center' },
  cardsStack: { width: '100%', gap: 16 },
  roleCard: {
    width: '100%',
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1.2,
    borderColor: '#E9DCCB',
    padding: 14,
    shadowColor: '#17181C',
    shadowOpacity: 0.08,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  roleCardSelected: {
    borderWidth: 2,
    borderColor: '#D68B0E',
    backgroundColor: '#FDFCF8',
    shadowOpacity: 0.14,
  },
  cardRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  artImage: { width: 104, height: 104, flexShrink: 0, borderRadius: 14 },
  cardContent: { flex: 1, minWidth: 0, gap: 6 },
  cardTitleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  cardTitle: { fontSize: 19, fontWeight: '800', color: '#17181C' },
  radioOuter: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.8,
    borderColor: '#6E685F',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
  },
  radioOuterSelected: { borderColor: '#D68B0E' },
  radioInner: { width: 12, height: 12, borderRadius: 6, backgroundColor: '#D68B0E' },
  cardDescription: { fontSize: 12.5, lineHeight: 17.5, color: '#3F3D39' },
  featurePill: {
    marginTop: 2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FDFCF8',
    borderWidth: 1,
    borderColor: '#F8E0C8',
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  featureText: { flex: 1, fontSize: 10.5, fontWeight: '600', color: '#17181C' },
  continueBtn: {
    width: '100%',
    height: 52,
    marginTop: 26,
    borderRadius: 999,
    backgroundColor: '#D68B0E',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    shadowColor: '#D68B0E',
    shadowOpacity: 0.28,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 5,
  },
  continueBtnDisabled: { opacity: 0.48 },
  continueBtnText: { fontSize: 16.5, fontWeight: '700', color: '#FFFFFF' },
  pressed: { opacity: 0.86, transform: [{ scale: 0.99 }] },
});
