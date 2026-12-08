import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as SecureStore from 'expo-secure-store';
import { apiGet } from '@/services/api';
import {
  calculateCartSummary,
  formatInr,
  getGuestCart,
  resolveCartImageUrl,
  type CartItemDisplayRow,
} from '@/services/marketplace/cartService';
import {
  formatFullAddress,
  getSelectedAddress,
  type BuyerDeliveryAddress,
} from '@/services/marketplace/addressService';
import {
  CHECKOUT_GREEN,
  CHECKOUT_PURPLE,
  CheckoutStepperHeader,
} from '@/features/buyer/sourcing/components/CheckoutStepperHeader';

type PaymentOptionId = 'ONLINE' | 'PARTIAL_COD' | 'COD';

const PAYMENT_OPTIONS: {
  id: PaymentOptionId;
  title: string;
  subtitle: string;
  badge: string;
  ctaLabel: string;
  icon: React.ComponentProps<typeof MaterialCommunityIcons>['name'];
  iconColor: string;
  backendNote?: string;
}[] = [
  {
    id: 'ONLINE',
    title: 'Pay Online',
    subtitle: 'UPI / Cards / NetBanking (via PO Milestone Gateway)',
    badge: 'Supported via PO Milestones',
    ctaLabel: 'Proceed to Request Quote',
    icon: 'credit-card-check-outline',
    iconColor: '#059669',
  },
  {
    id: 'PARTIAL_COD',
    title: 'Partial COD',
    subtitle: 'Milestone advance + balance upon delivery inspection',
    badge: 'Supplier Quotation Term',
    ctaLabel: 'Request Quote (Partial COD)',
    icon: 'shield-half-full',
    iconColor: CHECKOUT_PURPLE,
    backendNote:
      'Partial COD is agreed per supplier quotation via milestone split plans. Continuing creates supplier RFQs.',
  },
  {
    id: 'COD',
    title: 'Cash on Delivery',
    subtitle: 'Cash / UPI accepted on final delivery',
    badge: 'Direct COD Checkout Unsupported',
    ctaLabel: 'Request Quote (COD Preference)',
    icon: 'cash-multiple',
    iconColor: '#0D9448',
    backendNote:
      'Direct consumer Cash on Delivery checkout is not supported on the current backend. Continuing submits your RFQ with COD noted.',
  },
];

export default function BuyerPaymentMethodScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [selectedOption, setSelectedOption] = useState<PaymentOptionId>('ONLINE');
  const [items, setItems] = useState<CartItemDisplayRow[]>([]);
  const [address, setAddress] = useState<BuyerDeliveryAddress | null>(null);
  const [guestMode, setGuestMode] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [raw, token, selectedAddr] = await Promise.all([
        SecureStore.getItemAsync('sg_membership'),
        SecureStore.getItemAsync('sg_token'),
        getSelectedAddress(),
      ]);
      setAddress(selectedAddr);

      const member = raw ? JSON.parse(raw) : null;
      const orgId = member?.organizationId || member?.organization?.id;
      if (!orgId || !token) {
        setGuestMode(true);
        const guestRows = await getGuestCart();
        setItems(
          guestRows.map(row => ({
            id: row.catalogItemId,
            quantity: row.quantity,
            catalogItem: row.product,
            variantSelections: row.variantSelections,
          })),
        );
      } else {
        setGuestMode(false);
        const cartRes = await apiGet<{ items: CartItemDisplayRow[] }>(
          `/cart?organizationId=${encodeURIComponent(orgId)}`,
        );
        setItems(Array.isArray(cartRes?.items) ? cartRes.items : []);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load checkout summary.');
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadData();
    }, [loadData]),
  );

  const summary = useMemo(() => calculateCartSummary(items), [items]);

  const handleProceed = (option: PaymentOptionId) => {
    if (!items.length) {
      Alert.alert('Cart is empty', 'Add products before submitting a sourcing request.');
      return;
    }
    if (!address) {
      Alert.alert(
        'Delivery address required',
        'Select or add a delivery address before continuing.',
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Select Address',
            onPress: () =>
              router.push(
                (guestMode
                  ? '/buyer/delivery-address?returnTo=payment&guest=1'
                  : '/buyer/delivery-address?returnTo=payment') as any,
              ),
          },
        ],
      );
      return;
    }

    if (guestMode) {
      Alert.alert(
        'Sign in required to submit RFQ',
        'Your cart and delivery address are saved safely on this device. Sign in to submit your quotation request to verified suppliers.',
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Sign In', onPress: () => router.push('/login' as any) },
        ],
      );
      return;
    }

    const formattedAddress = formatFullAddress(address);
    router.push({
      pathname: '/buyer/cart-rfq',
      params: {
        deliveryLocation: formattedAddress,
        paymentPreference: option,
        recipientName: address.fullName,
        recipientPhone: address.phone,
      },
    } as any);
  };

  return (
    <View style={styles.screen}>
      <CheckoutStepperHeader
        title="Payment Method"
        currentStep={3}
        variant="flow"
        guestMode={guestMode}
      />

      {loading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="small" color={CHECKOUT_PURPLE} />
          <Text style={styles.mutedText}>Preparing checkout summary...</Text>
        </View>
      ) : error ? (
        <View style={styles.centerBox}>
          <Text style={styles.errorText}>{error}</Text>
          <Pressable onPress={() => void loadData()} style={styles.retryBtn}>
            <Text style={styles.retryBtnText}>Try Again</Text>
          </Pressable>
        </View>
      ) : (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={[
            styles.content,
            { paddingBottom: Math.max(insets.bottom, 16) + 12 },
          ]}
          showsVerticalScrollIndicator={false}
        >
          <Text style={styles.sectionTitle}>Payment Options</Text>

          {PAYMENT_OPTIONS.map(option => {
            const isSelected = selectedOption === option.id;
            return (
              <View key={option.id} style={styles.optionOuter}>
                <View style={styles.badgeTabWrap}>
                  <View style={styles.greenPill}>
                    <Text style={styles.greenPillText}>{option.badge}</Text>
                  </View>
                </View>

                <Pressable
                  onPress={() => setSelectedOption(option.id)}
                  style={[
                    styles.optionCard,
                    isSelected && styles.optionCardSelected,
                  ]}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: isSelected }}
                  accessibilityLabel={option.title}
                >
                  <View style={styles.optionTopRow}>
                    <View style={styles.optionIconBox}>
                      <MaterialCommunityIcons
                        name={option.icon}
                        size={20}
                        color={option.iconColor}
                      />
                    </View>

                    <View style={styles.optionTextCol}>
                      <Text style={styles.optionTitle}>{option.title}</Text>
                      <Text style={styles.optionSubtitle}>{option.subtitle}</Text>
                    </View>

                    <View style={styles.optionPriceCol}>
                      {summary.discountAmount > 0 && option.id === 'ONLINE' ? (
                        <Text style={styles.optionStrikePrice}>
                          {formatInr(summary.totalMrp)}
                        </Text>
                      ) : null}
                      <Text
                        style={[
                          styles.optionPrice,
                          isSelected && { color: CHECKOUT_PURPLE },
                        ]}
                      >
                        {formatInr(summary.netAmount)}
                      </Text>
                    </View>

                    <View
                      style={[
                        styles.radioOuter,
                        isSelected && styles.radioOuterActive,
                      ]}
                    >
                      {isSelected ? <View style={styles.radioInner} /> : null}
                    </View>
                  </View>

                  {isSelected ? (
                    <View style={styles.expandedActionWrap}>
                      {option.backendNote ? (
                        <Text style={styles.backendNoteText}>{option.backendNote}</Text>
                      ) : null}
                      <Pressable
                        onPress={() => handleProceed(option.id)}
                        style={styles.payNowBtn}
                        accessibilityRole="button"
                        accessibilityLabel={option.ctaLabel}
                      >
                        <Text style={styles.payNowBtnText}>
                          {guestMode ? 'Sign in to Request Quote' : option.ctaLabel}
                        </Text>
                      </Pressable>
                    </View>
                  ) : null}
                </Pressable>
              </View>
            );
          })}

          {/* Delivery Address Summary Card */}
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionTitle}>Delivery Address</Text>
            <Pressable
              onPress={() =>
                router.push(
                  (guestMode
                    ? '/buyer/delivery-address?returnTo=payment&guest=1'
                    : '/buyer/delivery-address?returnTo=payment') as any,
                )
              }
              hitSlop={8}
              style={styles.changeBtn}
            >
              <Text style={styles.changeBtnText}>Change</Text>
              <MaterialCommunityIcons
                name="chevron-right-circle"
                size={15}
                color={CHECKOUT_PURPLE}
              />
            </Pressable>
          </View>

          {address ? (
            <View style={styles.addressCard}>
              <View style={styles.addressTopRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.addrName}>{address.fullName}</Text>
                  <Text style={styles.addrPhone}>{address.phone}</Text>
                </View>
                <View style={styles.deliveryBadgePill}>
                  <MaterialCommunityIcons name="truck-fast-outline" size={13} color="#FFFFFF" />
                  <Text style={styles.deliveryBadgeText}>
                    {address.isDefault ? 'Default Address' : 'Selected'}
                  </Text>
                </View>
              </View>
              <Text style={styles.addrLineText}>{formatFullAddress(address)}</Text>
            </View>
          ) : (
            <Pressable
              style={styles.missingAddrCard}
              onPress={() =>
                router.push(
                  (guestMode
                    ? '/buyer/delivery-address?returnTo=payment&guest=1'
                    : '/buyer/delivery-address?returnTo=payment') as any,
                )
              }
            >
              <MaterialCommunityIcons
                name="map-marker-plus-outline"
                size={20}
                color={CHECKOUT_PURPLE}
              />
              <Text style={styles.missingAddrText}>
                No delivery address selected. Tap to choose or add an address.
              </Text>
            </Pressable>
          )}

          {/* Product Thumbnails Strip */}
          {items.length > 0 ? (
            <View style={styles.thumbsStrip}>
              {items.slice(0, 3).map(row => {
                const photo = row.catalogItem.imageUrl || row.catalogItem.images?.[0]?.imageUrl;
                return (
                  <View key={row.id} style={styles.thumbTile}>
                    {photo ? (
                      <Image
                        source={{ uri: resolveCartImageUrl(photo) }}
                        style={styles.thumbImg}
                        resizeMode="contain"
                      />
                    ) : (
                      <MaterialCommunityIcons
                        name="tshirt-crew-outline"
                        size={24}
                        color="#9CA3AF"
                      />
                    )}
                  </View>
                );
              })}
              <Pressable
                onPress={() => router.replace('/buyer/cart' as any)}
                style={styles.viewAllTile}
                accessibilityRole="button"
                accessibilityLabel="View all cart items"
              >
                <View style={styles.viewAllCircle}>
                  <MaterialCommunityIcons name="arrow-right" size={14} color="#FFFFFF" />
                </View>
                <Text style={styles.viewAllText}>View All</Text>
              </Pressable>
            </View>
          ) : null}

          {/* Price Details Breakdown */}
          <View style={styles.priceCard}>
            <Text style={styles.priceCardHeading}>
              Price Details ({summary.itemCount} {summary.itemCount === 1 ? 'Item' : 'Items'})
            </Text>

            <View style={styles.priceRow}>
              <Text style={styles.priceLabel}>Total MRP</Text>
              <Text style={styles.priceValue}>{formatInr(summary.totalMrp)}</Text>
            </View>

            <View style={styles.priceRow}>
              <Text style={styles.priceLabel}>Discount</Text>
              <Text
                style={
                  summary.discountAmount > 0 ? styles.priceGreenValue : styles.priceValue
                }
              >
                {summary.discountAmount > 0
                  ? `-${formatInr(summary.discountAmount)}`
                  : '₹0.00'}
              </Text>
            </View>

            <View style={styles.priceRow}>
              <Text style={styles.priceLabel}>Shipping Charges</Text>
              <Text style={styles.priceGreenValue}>Quoted in RFQ</Text>
            </View>

            <View style={styles.priceRow}>
              <Text style={styles.priceLabel}>Platform Fee</Text>
              <View style={styles.inlineFreeRow}>
                <Text style={styles.priceStrike}>₹0.00</Text>
                <Text style={styles.priceGreenValue}>FREE</Text>
              </View>
            </View>

            <View style={styles.divider} />

            <View style={styles.priceRow}>
              <Text style={styles.netLabel}>Net Amount</Text>
              <View style={styles.inlineFreeRow}>
                {summary.discountAmount > 0 ? (
                  <Text style={styles.priceStrike}>{formatInr(summary.totalMrp)}</Text>
                ) : null}
                <Text style={styles.netValue}>{formatInr(summary.netAmount)}</Text>
              </View>
            </View>

            {summary.discountAmount > 0 ? (
              <View style={styles.savingsBar}>
                <MaterialCommunityIcons name="tag" size={14} color={CHECKOUT_GREEN} />
                <Text style={styles.savingsBarText}>
                  You&apos;re saving {formatInr(summary.discountAmount)} on this order
                </Text>
              </View>
            ) : null}
          </View>

          {/* Bottom B2B Trust Footer */}
          <View style={styles.footerSocialStrip}>
            <MaterialCommunityIcons name="shield-check" size={16} color={CHECKOUT_PURPLE} />
            <Text style={styles.footerSocialText}>
              Trusted B2B sourcing · Verified STITCHGRID suppliers
            </Text>
          </View>
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  centerBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 10,
  },
  mutedText: {
    fontSize: 13,
    color: '#6B7280',
  },
  errorText: {
    fontSize: 13.5,
    color: '#B91C1C',
    textAlign: 'center',
  },
  retryBtn: {
    backgroundColor: CHECKOUT_PURPLE,
    paddingHorizontal: 18,
    paddingVertical: 9,
    borderRadius: 8,
  },
  retryBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  scroll: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 16,
    paddingTop: 12,
    gap: 11,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  sectionTitle: {
    fontSize: 14.5,
    fontWeight: '800',
    color: '#111827',
  },
  optionOuter: {
    marginTop: 4,
  },
  badgeTabWrap: {
    alignItems: 'center',
    marginBottom: -9,
    zIndex: 2,
  },
  greenPill: {
    backgroundColor: CHECKOUT_GREEN,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 3,
  },
  greenPillText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  optionCard: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    backgroundColor: '#FFFFFF',
    padding: 12,
    paddingTop: 15,
    gap: 10,
  },
  optionCardSelected: {
    borderWidth: 1.5,
    borderColor: CHECKOUT_PURPLE,
    backgroundColor: '#FCFAFF',
  },
  optionTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  optionIconBox: {
    width: 34,
    height: 34,
    borderRadius: 8,
    backgroundColor: '#F3F4F6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionTextCol: {
    flex: 1,
    minWidth: 0,
  },
  optionTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#111827',
  },
  optionSubtitle: {
    marginTop: 1,
    fontSize: 11,
    color: '#6B7280',
  },
  optionPriceCol: {
    alignItems: 'flex-end',
  },
  optionStrikePrice: {
    fontSize: 10.5,
    color: '#9CA3AF',
    textDecorationLine: 'line-through',
  },
  optionPrice: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#111827',
  },
  radioOuter: {
    width: 19,
    height: 19,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: '#D1D5DB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioOuterActive: {
    borderColor: CHECKOUT_PURPLE,
  },
  radioInner: {
    width: 9.5,
    height: 9.5,
    borderRadius: 5,
    backgroundColor: CHECKOUT_PURPLE,
  },
  expandedActionWrap: {
    gap: 8,
    paddingTop: 2,
  },
  backendNoteText: {
    fontSize: 11,
    lineHeight: 15.5,
    color: '#4B5563',
    backgroundColor: '#F5F0FE',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  payNowBtn: {
    height: 44,
    borderRadius: 9,
    backgroundColor: CHECKOUT_PURPLE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  payNowBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  changeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  changeBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: CHECKOUT_PURPLE,
  },
  addressCard: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    backgroundColor: '#FFFFFF',
    padding: 12,
    gap: 4,
  },
  addressTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  addrName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#111827',
  },
  addrPhone: {
    fontSize: 13,
    fontWeight: '600',
    color: '#1F2937',
    marginTop: 1,
  },
  deliveryBadgePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: CHECKOUT_GREEN,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  deliveryBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  addrLineText: {
    marginTop: 4,
    fontSize: 12.5,
    lineHeight: 17.5,
    color: '#4B5563',
  },
  missingAddrCard: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#DDD6FE',
    backgroundColor: '#F5F0FE',
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  missingAddrText: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: '600',
    color: '#4B16B5',
  },
  thumbsStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    marginTop: 2,
  },
  thumbTile: {
    width: 56,
    height: 60,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    backgroundColor: '#F8F7FC',
    padding: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumbImg: {
    width: '100%',
    height: '100%',
  },
  viewAllTile: {
    width: 58,
    height: 60,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E9DDFE',
    backgroundColor: '#F5F0FE',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  viewAllCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: CHECKOUT_PURPLE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  viewAllText: {
    fontSize: 10,
    fontWeight: '700',
    color: CHECKOUT_PURPLE,
  },
  priceCard: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    backgroundColor: '#FFFFFF',
    padding: 14,
    gap: 7,
  },
  priceCardHeading: {
    fontSize: 14,
    fontWeight: '800',
    color: '#111827',
    marginBottom: 2,
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  priceLabel: {
    fontSize: 12.5,
    color: '#4B5563',
    fontWeight: '500',
  },
  priceValue: {
    fontSize: 12.5,
    color: '#111827',
    fontWeight: '600',
  },
  priceGreenValue: {
    fontSize: 12.5,
    color: CHECKOUT_GREEN,
    fontWeight: '700',
  },
  inlineFreeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  priceStrike: {
    fontSize: 11.5,
    color: '#9CA3AF',
    textDecorationLine: 'line-through',
  },
  divider: {
    height: 1,
    backgroundColor: '#F1F5F9',
    marginVertical: 3,
  },
  netLabel: {
    fontSize: 14,
    fontWeight: '800',
    color: '#111827',
  },
  netValue: {
    fontSize: 15,
    fontWeight: '900',
    color: '#111827',
  },
  savingsBar: {
    marginTop: 4,
    borderRadius: 8,
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 10,
    paddingVertical: 7,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  savingsBarText: {
    fontSize: 12,
    fontWeight: '600',
    color: CHECKOUT_GREEN,
  },
  footerSocialStrip: {
    backgroundColor: '#F5F0FE',
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  footerSocialText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#4B5563',
  },
});
