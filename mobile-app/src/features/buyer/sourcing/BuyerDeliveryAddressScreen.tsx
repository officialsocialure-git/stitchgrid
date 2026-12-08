import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  formatFullAddress,
  listSavedAddresses,
  markDefaultBuyerAddress,
  removeBuyerAddress,
  setSelectedAddressId,
  type BuyerDeliveryAddress,
} from '@/services/marketplace/addressService';
import {
  CHECKOUT_PURPLE,
  CheckoutStepperHeader,
  TrustSecurityBanner,
} from '@/features/buyer/sourcing/components/CheckoutStepperHeader';

export default function BuyerDeliveryAddressScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ returnTo?: string; guest?: string }>();
  const returnTo = typeof params.returnTo === 'string' ? params.returnTo : '';
  const isGuest = params.guest === '1';

  const [addresses, setAddresses] = useState<BuyerDeliveryAddress[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const result = await listSavedAddresses();
      setAddresses(result.addresses);
      setSelectedId(result.selectedId);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load saved addresses.');
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const handleSelect = async (id: string) => {
    setSelectedId(id);
    await setSelectedAddressId(id);
  };

  const handleRemove = (addr: BuyerDeliveryAddress) => {
    Alert.alert(
      'Remove address?',
      `Remove delivery address for ${addr.fullName}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: async () => {
            setBusyId(addr.id);
            try {
              const updated = await removeBuyerAddress(addr.id);
              setAddresses(updated);
              const refreshed = await listSavedAddresses();
              setSelectedId(refreshed.selectedId);
            } catch (e) {
              Alert.alert(
                'Unable to remove address',
                e instanceof Error ? e.message : 'Please try again.',
              );
            } finally {
              setBusyId('');
            }
          },
        },
      ],
    );
  };

  const handleSetDefault = async (addr: BuyerDeliveryAddress) => {
    setBusyId(addr.id);
    try {
      const updated = await markDefaultBuyerAddress(addr.id);
      setAddresses(updated);
      await handleSelect(addr.id);
    } catch (e) {
      Alert.alert(
        'Unable to set default',
        e instanceof Error ? e.message : 'Please try again.',
      );
    } finally {
      setBusyId('');
    }
  };

  const selectedAddress = addresses.find(a => a.id === selectedId) || null;

  const handleContinue = () => {
    if (!selectedAddress) {
      Alert.alert('Select Address', 'Please select or add a delivery address to continue.');
      return;
    }
    if (returnTo === 'payment') {
      router.replace((isGuest ? '/buyer/payment-method?guest=1' : '/buyer/payment-method') as any);
    } else {
      router.push((isGuest ? '/buyer/payment-method?guest=1' : '/buyer/payment-method') as any);
    }
  };

  return (
    <View style={styles.screen}>
      <CheckoutStepperHeader
        title="Delivery Address"
        currentStep={2}
        variant="flow"
        guestMode={isGuest}
      />

      {loading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="small" color={CHECKOUT_PURPLE} />
          <Text style={styles.mutedText}>Loading saved addresses...</Text>
        </View>
      ) : error ? (
        <View style={styles.centerBox}>
          <Text style={styles.errorText}>{error}</Text>
          <Pressable onPress={() => void load()} style={styles.retryBtn}>
            <Text style={styles.retryBtnText}>Try Again</Text>
          </Pressable>
        </View>
      ) : (
        <>
          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
          >
            <Pressable
              style={styles.addNewBtn}
              onPress={() =>
                router.push({
                  pathname: '/buyer/add-address',
                  params: {
                    ...(returnTo ? { returnTo } : {}),
                    ...(isGuest ? { guest: '1' } : {}),
                  },
                } as any)
              }
              accessibilityRole="button"
              accessibilityLabel="Add New Address"
            >
              <MaterialCommunityIcons name="plus" size={18} color={CHECKOUT_PURPLE} />
              <Text style={styles.addNewBtnText}>Add New Address</Text>
            </Pressable>

            {addresses.length === 0 ? (
              <View style={styles.emptyCard}>
                <MaterialCommunityIcons
                  name="map-marker-plus-outline"
                  size={44}
                  color={CHECKOUT_PURPLE}
                />
                <Text style={styles.emptyTitle}>No saved delivery addresses</Text>
                <Text style={styles.emptySubtitle}>
                  Add your factory, warehouse, or office address to continue checkout and RFQ delivery.
                </Text>
              </View>
            ) : (
              addresses.map(addr => {
                const isSelected = addr.id === selectedId;
                const isBusy = busyId === addr.id;
                return (
                  <Pressable
                    key={addr.id}
                    onPress={() => void handleSelect(addr.id)}
                    style={[
                      styles.addressCard,
                      isSelected && styles.addressCardSelected,
                    ]}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: isSelected }}
                    accessibilityLabel={`Delivery address for ${addr.fullName}`}
                  >
                    <View style={styles.cardBodyRow}>
                      <View style={styles.cardDetailsCol}>
                        <View style={styles.nameBadgeRow}>
                          <Text style={styles.nameText}>{addr.fullName}</Text>
                          {addr.isDefault ? (
                            <View style={styles.defaultBadge}>
                              <Text style={styles.defaultBadgeText}>Default</Text>
                            </View>
                          ) : null}
                        </View>
                        <Text style={styles.phoneText}>{addr.phone}</Text>
                        <Text style={styles.fullAddressText}>
                          {formatFullAddress(addr)}
                        </Text>

                        {!addr.isDefault ? (
                          <Pressable
                            onPress={() => void handleSetDefault(addr)}
                            disabled={isBusy}
                            style={styles.makeDefaultLink}
                          >
                            <Text style={styles.makeDefaultText}>Set as Default</Text>
                          </Pressable>
                        ) : null}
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

                    <View style={styles.cardActionBar}>
                      <Pressable
                        onPress={() => handleRemove(addr)}
                        disabled={isBusy}
                        style={styles.cardActionHalf}
                        accessibilityRole="button"
                        accessibilityLabel={`Remove address for ${addr.fullName}`}
                      >
                        <MaterialCommunityIcons
                          name="trash-can-outline"
                          size={15}
                          color="#DC2626"
                        />
                        <Text style={styles.removeActionText}>Remove</Text>
                      </Pressable>

                      <View style={styles.verticalDivider} />

                      <Pressable
                        onPress={() =>
                          router.push({
                            pathname: '/buyer/add-address',
                            params: {
                              editId: addr.id,
                              ...(returnTo ? { returnTo } : {}),
                              ...(isGuest ? { guest: '1' } : {}),
                            },
                          } as any)
                        }
                        disabled={isBusy}
                        style={styles.cardActionHalf}
                        accessibilityRole="button"
                        accessibilityLabel={`Edit address for ${addr.fullName}`}
                      >
                        <MaterialCommunityIcons
                          name="pencil-outline"
                          size={15}
                          color={CHECKOUT_PURPLE}
                        />
                        <Text style={styles.editActionText}>Edit</Text>
                      </Pressable>
                    </View>
                  </Pressable>
                );
              })
            )}
          </ScrollView>

          <View style={styles.bottomSection}>
            <TrustSecurityBanner />
            <View
              style={[
                styles.bottomBtnWrap,
                { paddingBottom: Math.max(insets.bottom, 12) },
              ]}
            >
              <Pressable
                style={[
                  styles.continueBtn,
                  !selectedAddress && styles.continueBtnDisabled,
                ]}
                onPress={handleContinue}
                disabled={!selectedAddress}
                accessibilityRole="button"
                accessibilityLabel="Continue to Payment Method"
              >
                <Text style={styles.continueBtnText}>Continue</Text>
                <MaterialCommunityIcons name="arrow-right" size={18} color="#FFFFFF" />
              </Pressable>
            </View>
          </View>
        </>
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
  listContent: {
    padding: 16,
    paddingBottom: 24,
    gap: 12,
  },
  addNewBtn: {
    height: 46,
    borderRadius: 10,
    backgroundColor: '#F5F0FE',
    borderWidth: 1,
    borderColor: '#EAE1FA',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  addNewBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: CHECKOUT_PURPLE,
  },
  emptyCard: {
    marginTop: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    backgroundColor: '#FAFAFE',
    padding: 24,
    alignItems: 'center',
    gap: 8,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#111827',
  },
  emptySubtitle: {
    fontSize: 13,
    lineHeight: 19,
    color: '#6B7280',
    textAlign: 'center',
  },
  addressCard: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
  },
  addressCardSelected: {
    borderWidth: 1.5,
    borderColor: CHECKOUT_PURPLE,
  },
  cardBodyRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    padding: 14,
    gap: 12,
  },
  cardDetailsCol: {
    flex: 1,
    gap: 4,
  },
  nameBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  nameText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#111827',
  },
  defaultBadge: {
    backgroundColor: '#F3EBFF',
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  defaultBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: CHECKOUT_PURPLE,
  },
  phoneText: {
    fontSize: 13.5,
    fontWeight: '600',
    color: '#1F2937',
  },
  fullAddressText: {
    marginTop: 2,
    fontSize: 13,
    lineHeight: 18,
    color: '#4B5563',
  },
  makeDefaultLink: {
    marginTop: 4,
    alignSelf: 'flex-start',
  },
  makeDefaultText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: CHECKOUT_PURPLE,
  },
  radioOuter: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: '#D1D5DB',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  radioOuterActive: {
    borderColor: CHECKOUT_PURPLE,
  },
  radioInner: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: CHECKOUT_PURPLE,
  },
  cardActionBar: {
    height: 40,
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
    backgroundColor: '#FFFFFF',
  },
  cardActionHalf: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  verticalDivider: {
    width: 1,
    backgroundColor: '#E5E7EB',
  },
  removeActionText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#DC2626',
  },
  editActionText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: CHECKOUT_PURPLE,
  },
  bottomSection: {
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#F1EFF6',
  },
  bottomBtnWrap: {
    paddingHorizontal: 16,
    paddingTop: 10,
  },
  continueBtn: {
    height: 48,
    borderRadius: 10,
    backgroundColor: CHECKOUT_PURPLE,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  continueBtnDisabled: {
    opacity: 0.45,
  },
  continueBtnText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
