import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  DeviceEventEmitter,
  Image,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import type { ScrollViewInstance } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as SecureStore from 'expo-secure-store';
import { apiGet, apiPatch, apiRequest } from '@/services/api';
import { ListSkeleton } from '@/components/Skeleton';
import {
  calculateCartSummary,
  calculateRowPricing,
  clearGuestCart,
  computeOfferDiscountedUnitPrice,
  formatInr,
  getAppliedTierUnitPrice,
  getGuestCart,
  removeGuestCartItem,
  resolveCartImageUrl,
  updateGuestCartVariantSelections,
  type CartItemDisplayRow,
  type CartVariantLine,
  type CartVariantSelections,
} from '@/services/marketplace/cartService';
import {
  CHECKOUT_GREEN,
  CHECKOUT_PURPLE,
  CheckoutStepperHeader,
} from '@/features/buyer/sourcing/components/CheckoutStepperHeader';

type CartData = { items: CartItemDisplayRow[] };

export default function BuyerCartScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const scrollRef = useRef<ScrollViewInstance>(null);
  const priceDetailsYRef = useRef(0);

  const [org, setOrg] = useState('');
  const [items, setItems] = useState<CartItemDisplayRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState('');
  const [clearing, setClearing] = useState(false);
  const [guestCart, setGuestCart] = useState(false);

  const [editRow, setEditRow] = useState<CartItemDisplayRow | null>(null);
  const [editLines, setEditLines] = useState<CartVariantLine[]>([]);
  const [editBusy, setEditBusy] = useState(false);

  const load = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    setError('');
    try {
      const [raw, token] = await Promise.all([
        SecureStore.getItemAsync('sg_membership'),
        SecureStore.getItemAsync('sg_token'),
      ]);
      const member = raw ? JSON.parse(raw) : null;
      const id = member?.organizationId || member?.organization?.id;
      if (!id || !token) {
        setGuestCart(true);
        setOrg('');
        const guestRows = await getGuestCart();
        setItems(
          guestRows.map(row => ({
            id: row.catalogItemId,
            quantity: row.quantity,
            catalogItem: row.product,
            variantSelections: row.variantSelections,
          })),
        );
        return;
      }
      setGuestCart(false);
      setOrg(id);
      const data = await apiGet<CartData>(`/cart?organizationId=${encodeURIComponent(id)}`);
      setItems(Array.isArray(data?.items) ? data.items : []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load cart.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useFocusEffect(
    useCallback(() => {
      void load(true);
    }, [load]),
  );

  const summary = useMemo(() => calculateCartSummary(items), [items]);

  const editProduct = editRow?.catalogItem;
  const editCategory: 'Garments' | 'Fabrics' | 'Trims' =
    editRow?.variantSelections?.category ||
    (editProduct?.businessCategory === 'Fabrics'
      ? 'Fabrics'
      : editProduct?.businessCategory === 'Trims'
        ? 'Trims'
        : 'Garments');
  const editUnit =
    editRow?.variantSelections?.unit ||
    (editCategory === 'Fabrics'
      ? String(editProduct?.fabricDetails?.priceUnit || 'meters')
      : editCategory === 'Trims'
        ? String(editProduct?.trimDetails?.priceUnit || 'pieces')
        : 'pieces');
  const editTotalQty = editLines.reduce(
    (sum, line) => sum + Math.max(0, Number(line.quantity) || 0),
    0,
  );
  const editUnitPrice = useMemo(() => {
    if (!editProduct) return 0;
    const base = getAppliedTierUnitPrice(
      editProduct,
      Math.max(editTotalQty, 1),
      editLines.find(line => Number(line.unitPrice) > 0)?.unitPrice,
    );
    return computeOfferDiscountedUnitPrice(base, editProduct.offer).finalUnitPrice;
  }, [editLines, editProduct, editTotalQty]);

  const formatVariantChipLabel = (
    category: string,
    line: CartVariantLine,
    purchaseType?: string,
  ) => {
    const a = line.attributes || {};
    if (category === 'Garments') {
      const prefix = [a.color, a.size].filter(Boolean).join(' · ') || 'Selected variant';
      return `${prefix} × ${line.quantity}`;
    }
    if (category === 'Fabrics') {
      const label =
        [a.shade || a.color, a.purchaseType || purchaseType].filter(Boolean).join(' · ') ||
        'Selected shade';
      return `${label} × ${line.quantity}`;
    }
    const trimLabel =
      [a.size, a.finish || a.color, a.pack || purchaseType].filter(Boolean).join(' · ') ||
      'Selected option';
    return `${trimLabel} × ${line.quantity}`;
  };

  const editLineTitle = (line: CartVariantLine) => {
    const a = line.attributes || {};
    if (editCategory === 'Garments') {
      return [a.color, a.size || 'Selected size'].filter(Boolean).join(' · ');
    }
    if (editCategory === 'Fabrics') {
      return [a.shade || a.color, a.purchaseType].filter(Boolean).join(' · ') || 'Selected shade';
    }
    return [a.size, a.finish || a.color].filter(Boolean).join(' · ') || 'Selected trim option';
  };

  const openEdit = (row: CartItemDisplayRow) => {
    const existingLines = (row.variantSelections?.lines || []).map(line => ({
      ...line,
      attributes: { ...(line.attributes || {}) },
    }));
    if (!existingLines.length) {
      // Legacy fallback: allow single generic line edit only when product had no variant breakdown
      setEditRow(row);
      setEditLines([
        {
          variantKey: 'default',
          attributes: {},
          quantity: row.quantity,
          unitPrice: Number(row.catalogItem.unitPrice) || 0,
        },
      ]);
      return;
    }
    setEditRow(row);
    setEditLines(existingLines);
  };

  const persistRowSelections = async (
    row: CartItemDisplayRow,
    selections: CartVariantSelections,
    newTotal: number,
  ) => {
    let updated: CartItemDisplayRow;
    if (guestCart) {
      await updateGuestCartVariantSelections(row.id, selections);
      updated = { ...row, quantity: newTotal, variantSelections: selections };
    } else {
      updated = await apiPatch<CartItemDisplayRow>(
        `/cart/items/${encodeURIComponent(row.id)}`,
        {
          buyerOrgId: org,
          quantity: newTotal,
          variantSelections: selections,
        },
      );
    }
    setItems(old => old.map(item => (item.id === row.id ? updated : item)));
    DeviceEventEmitter.emit('stitchgrid:cart-updated');
  };

  const handleInlineStep = async (row: CartItemDisplayRow, delta: number) => {
    if (busyId === row.id) return;
    const activeLines = (row.variantSelections?.lines || []).filter(line => line.quantity > 0);
    // For multi-variant products, open the variant modal so users never lose variant breakdown
    if (activeLines.length !== 1) {
      openEdit(row);
      return;
    }

    const line = activeLines[0];
    const min = Math.max(Number(row.catalogItem.moq) || 1, 1);
    const nextQty = line.quantity + delta;
    if (nextQty < min) {
      Alert.alert(
        'Minimum order quantity',
        `Minimum order quantity for ${row.catalogItem.name} is ${min} ${row.variantSelections?.unit || 'pieces'}. Tap X to remove the item instead.`,
      );
      return;
    }
    if (nextQty > 100000) {
      Alert.alert('Quantity limit', 'Maximum quantity per item is 100,000.');
      return;
    }

    const nextSelections: CartVariantSelections = {
      category:
        row.variantSelections?.category ||
        (row.catalogItem.businessCategory === 'Fabrics'
          ? 'Fabrics'
          : row.catalogItem.businessCategory === 'Trims'
            ? 'Trims'
            : 'Garments'),
      unit: row.variantSelections?.unit || 'pieces',
      ...(row.variantSelections?.purchaseType
        ? { purchaseType: row.variantSelections.purchaseType }
        : {}),
      lines: [{ ...line, quantity: nextQty }],
    };

    setBusyId(row.id);
    try {
      await persistRowSelections(row, nextSelections, nextQty);
    } catch (e) {
      Alert.alert(
        'Unable to update quantity',
        e instanceof Error ? e.message : 'Please try again.',
      );
    } finally {
      setBusyId('');
    }
  };

  const setEditLineQuantity = (index: number, value: number) => {
    setEditLines(old =>
      old.map((line, i) =>
        i === index
          ? { ...line, quantity: Math.max(0, Math.min(100000, Math.floor(value) || 0)) }
          : line,
      ),
    );
  };

  const saveEdit = async () => {
    if (!editRow || editBusy) return;
    const cleanedLines = editLines
      .filter(line => Number(line.quantity) > 0)
      .map(line => ({ ...line, quantity: Math.floor(Number(line.quantity) || 0) }));
    const total = cleanedLines.reduce((sum, line) => sum + line.quantity, 0);
    const min = Math.max(Number(editRow.catalogItem.moq) || 1, 1);
    if (total < min) {
      Alert.alert(
        'Minimum order quantity',
        `Select at least ${min} ${editUnit} to continue.`,
      );
      return;
    }
    if (total > 100000) {
      Alert.alert('Quantity limit', 'Maximum quantity is 100,000.');
      return;
    }

    const selections: CartVariantSelections = {
      ...(editRow.variantSelections || {
        category: editCategory,
        unit: editUnit,
        lines: [],
      }),
      lines: cleanedLines,
    };

    setEditBusy(true);
    try {
      await persistRowSelections(editRow, selections, total);
      setEditRow(null);
      setEditLines([]);
    } catch (e) {
      Alert.alert(
        'Unable to update cart',
        e instanceof Error ? e.message : 'Please try again.',
      );
    } finally {
      setEditBusy(false);
    }
  };

  const remove = async (row: CartItemDisplayRow) => {
    if (busyId === row.id) return;
    setBusyId(row.id);
    try {
      if (guestCart) {
        await removeGuestCartItem(row.id);
      } else {
        await apiRequest(
          `/cart/items/${encodeURIComponent(row.id)}?organizationId=${encodeURIComponent(org)}`,
          { method: 'DELETE' },
        );
      }
      setItems(old => old.filter(item => item.id !== row.id));
      DeviceEventEmitter.emit('stitchgrid:cart-updated');
    } catch (e) {
      Alert.alert('Unable to remove', e instanceof Error ? e.message : 'Please try again.');
    } finally {
      setBusyId('');
    }
  };

  const clear = () => {
    Alert.alert('Clear all items?', 'All products will be removed from your cart.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Clear All',
        style: 'destructive',
        onPress: async () => {
          setClearing(true);
          try {
            if (guestCart) {
              await clearGuestCart();
            } else {
              await apiRequest(`/cart?organizationId=${encodeURIComponent(org)}`, {
                method: 'DELETE',
              });
            }
            setItems([]);
            DeviceEventEmitter.emit('stitchgrid:cart-updated');
          } catch (e) {
            Alert.alert(
              'Unable to clear cart',
              e instanceof Error ? e.message : 'Please try again.',
            );
          } finally {
            setClearing(false);
          }
        },
      },
    ]);
  };

  const handleContinue = () => {
    if (!items.length) return;
    router.push((guestCart ? '/buyer/delivery-address?guest=1' : '/buyer/delivery-address') as any);
  };

  const scrollToPriceDetails = () => {
    scrollRef.current?.scrollTo({
      y: Math.max(0, priceDetailsYRef.current - 12),
      animated: true,
    });
  };

  return (
    <View style={styles.screen}>
      <CheckoutStepperHeader
        title={`My Cart (${items.length})`}
        currentStep={1}
        variant="cart"
        rightLabel={items.length ? 'Clear All' : undefined}
        rightDisabled={!items.length || clearing}
        onRightPress={clear}
        guestMode={guestCart}
      />

      {loading ? (
        <ScrollView contentContainerStyle={styles.listContent}>
          <ListSkeleton count={3} variant="stacked" />
        </ScrollView>
      ) : error ? (
        <View style={styles.centerBox}>
          <MaterialCommunityIcons name="alert-circle-outline" size={42} color="#DC2626" />
          <Text style={styles.errorText}>{error}</Text>
          <Pressable onPress={() => void load()} style={styles.primaryPill}>
            <Text style={styles.primaryPillText}>Try Again</Text>
          </Pressable>
        </View>
      ) : !items.length ? (
        <View style={styles.centerBox}>
          <MaterialCommunityIcons name="cart-outline" size={64} color="#C4B5FD" />
          <Text style={styles.emptyTitle}>Your cart is empty</Text>
          <Text style={styles.emptySubtitle}>
            Explore garments, fabrics, and trims from verified STITCHGRID suppliers.
          </Text>
          <Pressable
            style={styles.primaryPill}
            onPress={() =>
              router.push((guestCart ? '/buyer/products?guest=1' : '/buyer/products') as any)
            }
          >
            <Text style={styles.primaryPillText}>Explore Products</Text>
          </Pressable>
        </View>
      ) : (
        <>
          <ScrollView
            ref={scrollRef}
            style={styles.scroll}
            contentContainerStyle={styles.listContent}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={() => {
                  setRefreshing(true);
                  void load(true);
                }}
                tintColor={CHECKOUT_PURPLE}
                colors={[CHECKOUT_PURPLE]}
              />
            }
            showsVerticalScrollIndicator={false}
          >
            {items.map(row => {
              const p = row.catalogItem;
              const orgInfo = p.supplierProfile?.organization;
              const photo = p.imageUrl || p.images?.[0]?.imageUrl;
              const rowPricing = calculateRowPricing(row);
              const category =
                row.variantSelections?.category || p.businessCategory || p.itemType || 'Garments';
              const variantLines = (row.variantSelections?.lines || []).filter(
                line => Number(line.quantity) > 0,
              );
              const isBusy = busyId === row.id;

              return (
                <View key={row.id} style={styles.productCard}>
                  <View style={styles.cardTopBody}>
                    <Pressable
                      style={styles.thumbBox}
                      onPress={() =>
                        router.push({
                          pathname: '/buyer/product/[productId]',
                          params: { productId: p.id, ...(guestCart ? { guest: '1' } : {}) },
                        } as any)
                      }
                    >
                      {photo ? (
                        <Image
                          source={{ uri: resolveCartImageUrl(photo) }}
                          style={styles.thumbImage}
                          resizeMode="contain"
                        />
                      ) : (
                        <MaterialCommunityIcons
                          name="tshirt-crew-outline"
                          size={34}
                          color="#9CA3AF"
                        />
                      )}
                    </Pressable>

                    <View style={styles.cardInfoCol}>
                      <View style={styles.cardTitleRow}>
                        <Text numberOfLines={2} style={styles.productTitle}>
                          {p.name}
                        </Text>
                        <View style={styles.cardActionIcons}>
                          <Pressable
                            style={styles.editCircleBtn}
                            onPress={() => openEdit(row)}
                            disabled={isBusy}
                            hitSlop={6}
                            accessibilityRole="button"
                            accessibilityLabel={`Edit variants for ${p.name}`}
                          >
                            <MaterialCommunityIcons
                              name="pencil"
                              size={14}
                              color={CHECKOUT_PURPLE}
                            />
                          </Pressable>
                          <Pressable
                            onPress={() => remove(row)}
                            disabled={isBusy}
                            hitSlop={8}
                            style={styles.removeBtn}
                            accessibilityRole="button"
                            accessibilityLabel={`Remove ${p.name}`}
                          >
                            <MaterialCommunityIcons name="close" size={18} color="#374151" />
                          </Pressable>
                        </View>
                      </View>

                      <Text numberOfLines={1} style={styles.categorySubtitle}>
                        {p.itemType || category}
                        {p.material ? ` · ${p.material}` : ''}
                      </Text>

                      {/* Variant breakdown chips */}
                      {variantLines.length > 0 ? (
                        <View style={styles.variantRow}>
                          {variantLines.map((line, index) => (
                            <Pressable
                              key={line.variantKey || String(index)}
                              onPress={() => openEdit(row)}
                              style={styles.variantChip}
                            >
                              <Text style={styles.variantChipText}>
                                {formatVariantChipLabel(
                                  category,
                                  line,
                                  row.variantSelections?.purchaseType,
                                )}
                              </Text>
                            </Pressable>
                          ))}
                        </View>
                      ) : null}

                      {/* Inline Qty Control */}
                      <View style={styles.qtyControlRow}>
                        <Text style={styles.qtyPrefix}>Qty :</Text>
                        <View style={styles.qtyPill}>
                          <Pressable
                            onPress={() => void handleInlineStep(row, -1)}
                            disabled={isBusy}
                            style={styles.qtyStepBtn}
                            hitSlop={4}
                          >
                            <MaterialCommunityIcons name="minus" size={14} color="#374151" />
                          </Pressable>
                          <Pressable onPress={() => openEdit(row)}>
                            <Text style={styles.qtyValueText}>
                              {row.quantity.toLocaleString('en-IN')}
                            </Text>
                          </Pressable>
                          <Pressable
                            onPress={() => void handleInlineStep(row, 1)}
                            disabled={isBusy}
                            style={styles.qtyStepBtn}
                            hitSlop={4}
                          >
                            <MaterialCommunityIcons name="plus" size={14} color={CHECKOUT_PURPLE} />
                          </Pressable>
                        </View>
                        <Text style={styles.unitLabel}>{rowPricing.unit}</Text>
                      </View>

                      {/* Computed Line Price */}
                      <View style={styles.priceLineRow}>
                        <Text style={styles.linePriceText}>
                          {rowPricing.netTotal > 0
                            ? formatInr(rowPricing.netTotal)
                            : 'Price on request'}
                        </Text>
                        {rowPricing.discountTotal > 0 ? (
                          <Text style={styles.strikePriceText}>
                            {formatInr(rowPricing.baseTotal)}
                          </Text>
                        ) : null}
                      </View>
                    </View>
                  </View>

                  {/* Card Bottom Trust Strip */}
                  <View style={styles.cardFooterStrip}>
                    <View style={styles.cardFooterBadge}>
                      <MaterialCommunityIcons
                        name="file-document-outline"
                        size={14}
                        color={CHECKOUT_PURPLE}
                      />
                      <Text style={styles.cardFooterText}>RFQ / Quote Request</Text>
                    </View>
                    <View style={[styles.cardFooterBadge, { maxWidth: '50%' }]}>
                      <MaterialCommunityIcons
                        name="shield-check"
                        size={14}
                        color={CHECKOUT_PURPLE}
                      />
                      <Text style={styles.cardFooterText} numberOfLines={1}>
                        {orgInfo?.name || 'Verified Suppliers'}
                      </Text>
                    </View>
                  </View>
                </View>
              );
            })}

            {/* Price Details Card */}
            <View
              style={styles.priceDetailsCard}
              onLayout={event => {
                priceDetailsYRef.current = event.nativeEvent.layout.y;
              }}
            >
              <Text style={styles.priceDetailsHeading}>
                Price Details ({summary.itemCount} {summary.itemCount === 1 ? 'Item' : 'Items'})
              </Text>
              <View style={styles.priceRow}>
                <Text style={styles.priceRowLabel}>Total Quantity</Text>
                <Text style={styles.priceRowValueBold}>{summary.unitSummary}</Text>
              </View>
              <View style={styles.priceRow}>
                <Text style={styles.priceRowLabel}>Total MRP</Text>
                <Text style={styles.priceRowValue}>{formatInr(summary.totalMrp)}</Text>
              </View>
              {summary.discountAmount > 0 ? (
                <View style={styles.priceRow}>
                  <Text style={styles.priceRowLabel}>Offer Discount</Text>
                  <Text style={styles.priceRowDiscount}>
                    -{formatInr(summary.discountAmount)}
                  </Text>
                </View>
              ) : null}
              <View style={styles.priceDivider} />
              <View style={styles.priceRow}>
                <Text style={styles.priceTotalLabel}>Estimated Total</Text>
                <Text style={styles.priceTotalValue}>{formatInr(summary.netAmount)}</Text>
              </View>
              {summary.discountAmount > 0 ? (
                <View style={styles.savingsPill}>
                  <MaterialCommunityIcons name="tag" size={14} color={CHECKOUT_GREEN} />
                  <Text style={styles.savingsPillText}>
                    You&apos;re saving {formatInr(summary.discountAmount)} on this order
                  </Text>
                </View>
              ) : null}
            </View>
          </ScrollView>

          {/* Sticky Bottom Bar */}
          <View
            style={[
              styles.stickyBottomBar,
              { paddingBottom: Math.max(insets.bottom, 10) },
            ]}
          >
            <View style={styles.stickyTotalCol}>
              <Text style={styles.stickyTotalAmount}>{formatInr(summary.netAmount)}</Text>
              <Pressable onPress={scrollToPriceDetails} hitSlop={6}>
                <Text style={styles.viewDetailsLink}>View Price Details</Text>
              </Pressable>
            </View>
            <Pressable
              style={styles.continueBtn}
              onPress={handleContinue}
              accessibilityRole="button"
              accessibilityLabel="Continue to delivery address"
            >
              <Text style={styles.continueBtnText}>Continue</Text>
              <MaterialCommunityIcons name="arrow-right" size={18} color="#FFFFFF" />
            </Pressable>
          </View>
        </>
      )}

      {/* Edit Variants & Quantity Modal */}
      <Modal
        visible={Boolean(editRow)}
        transparent
        animationType="slide"
        onRequestClose={() => setEditRow(null)}
      >
        <View style={styles.editBackdrop}>
          <Pressable style={styles.editDismiss} onPress={() => setEditRow(null)} />
          <View style={[styles.editSheet, { paddingBottom: Math.max(insets.bottom, 14) }]}>
            <View style={styles.editHandle} />
            <View style={styles.editHeader}>
              <Text style={styles.editTitle}>Edit Variants & Quantity</Text>
              <Pressable onPress={() => setEditRow(null)} hitSlop={10}>
                <MaterialCommunityIcons name="close" size={22} color="#171B2A" />
              </Pressable>
            </View>

            {editRow ? (
              <View style={styles.editProductRow}>
                <View style={styles.editProductPhoto}>
                  {editRow.catalogItem.imageUrl || editRow.catalogItem.images?.[0]?.imageUrl ? (
                    <Image
                      source={{
                        uri: resolveCartImageUrl(
                          editRow.catalogItem.imageUrl ||
                            editRow.catalogItem.images?.[0]?.imageUrl,
                        ),
                      }}
                      style={styles.thumbImage}
                      resizeMode="contain"
                    />
                  ) : (
                    <MaterialCommunityIcons name="image-outline" size={26} color="#9CA3AF" />
                  )}
                </View>
                <View style={{ flex: 1, gap: 4 }}>
                  <Text numberOfLines={2} style={styles.editProductName}>
                    {editRow.catalogItem.name}
                  </Text>
                  <Text style={styles.editProductMeta}>
                    MOQ: {Math.max(Number(editRow.catalogItem.moq) || 1, 1)} {editUnit} · Unit:{' '}
                    {editUnit}
                  </Text>
                </View>
              </View>
            ) : null}

            <ScrollView
              style={styles.editScroll}
              contentContainerStyle={styles.editScrollContent}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              <Text style={styles.editSectionTitle}>
                {editCategory === 'Garments'
                  ? `Selected Sizes & Quantity (${editUnit})`
                  : editCategory === 'Fabrics'
                    ? `Selected Shades & Quantity (${editUnit})`
                    : `Selected Trim Options & Quantity (${editUnit})`}
              </Text>
              {editLines.map((line, index) => (
                <View key={line.variantKey || String(index)} style={styles.editLine}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={styles.editLineTitle}>{editLineTitle(line)}</Text>
                    {editCategory === 'Fabrics' && editRow?.variantSelections?.purchaseType ? (
                      <Text style={styles.editLineHint}>
                        {editRow.variantSelections.purchaseType}
                      </Text>
                    ) : null}
                  </View>
                  <View style={styles.editCounter}>
                    <Pressable
                      style={styles.editCounterButton}
                      onPress={() => setEditLineQuantity(index, line.quantity - 1)}
                    >
                      <MaterialCommunityIcons name="minus" size={16} color="#252239" />
                    </Pressable>
                    <TextInput
                      value={String(line.quantity || 0)}
                      onChangeText={value =>
                        setEditLineQuantity(index, Number(value.replace(/[^0-9]/g, '')) || 0)
                      }
                      keyboardType="number-pad"
                      style={styles.editCounterInput}
                    />
                    <Pressable
                      style={styles.editCounterButton}
                      onPress={() => setEditLineQuantity(index, line.quantity + 1)}
                    >
                      <MaterialCommunityIcons name="plus" size={16} color={CHECKOUT_PURPLE} />
                    </Pressable>
                  </View>
                </View>
              ))}
              <Text style={styles.editHelper}>
                Only your previously selected variants are shown so quantities remain accurate.
              </Text>
            </ScrollView>

            <View style={styles.editTotals}>
              <View style={styles.editTotalRow}>
                <Text style={styles.editTotalLabel}>Total Quantity</Text>
                <Text style={styles.editTotalValue}>
                  {editTotalQty.toLocaleString('en-IN')} {editUnit}
                </Text>
              </View>
              <View style={styles.editTotalRow}>
                <Text style={styles.editTotalLabel}>Estimated Subtotal</Text>
                <Text style={styles.editTotalPrice}>
                  {formatInr(Number((editTotalQty * editUnitPrice).toFixed(2)))}
                </Text>
              </View>
            </View>

            <View style={styles.editActions}>
              <Pressable
                style={styles.cancelButton}
                onPress={() => setEditRow(null)}
                disabled={editBusy}
              >
                <Text style={styles.cancelButtonText}>Cancel</Text>
              </Pressable>
              <Pressable
                style={[styles.updateButton, editBusy && { opacity: 0.65 }]}
                onPress={() => void saveEdit()}
                disabled={editBusy}
              >
                {editBusy ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.updateButtonText}>Update</Text>
                )}
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#F9FAFB',
  },
  scroll: {
    flex: 1,
  },
  listContent: {
    padding: 14,
    paddingBottom: 22,
    gap: 12,
  },
  centerBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 28,
    gap: 10,
    backgroundColor: '#FFFFFF',
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#111827',
  },
  emptySubtitle: {
    fontSize: 13,
    lineHeight: 19,
    color: '#6B7280',
    textAlign: 'center',
  },
  errorText: {
    fontSize: 13.5,
    color: '#B91C1C',
    textAlign: 'center',
  },
  primaryPill: {
    marginTop: 6,
    backgroundColor: CHECKOUT_PURPLE,
    paddingHorizontal: 22,
    paddingVertical: 11,
    borderRadius: 10,
  },
  primaryPillText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '700',
  },
  productCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    overflow: 'hidden',
  },
  cardTopBody: {
    flexDirection: 'row',
    padding: 12,
    gap: 12,
  },
  thumbBox: {
    width: 84,
    height: 88,
    borderRadius: 10,
    backgroundColor: '#F8F7FC',
    borderWidth: 1,
    borderColor: '#EFEBF8',
    padding: 4,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  thumbImage: {
    width: '100%',
    height: '100%',
  },
  cardInfoCol: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  cardTitleRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  productTitle: {
    flex: 1,
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '700',
    color: '#111827',
  },
  cardActionIcons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  editCircleBtn: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#F3EBFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  removeBtn: {
    padding: 2,
  },
  categorySubtitle: {
    fontSize: 11.5,
    color: '#6B7280',
    fontWeight: '500',
  },
  variantRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
    marginTop: 2,
  },
  variantChip: {
    backgroundColor: '#F5F0FE',
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderWidth: 1,
    borderColor: '#E9DDFE',
  },
  variantChipText: {
    fontSize: 10.5,
    fontWeight: '600',
    color: '#4B16B5',
  },
  qtyControlRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginTop: 4,
  },
  qtyPrefix: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#111827',
  },
  qtyPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F5F0FE',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E6DCFA',
    height: 28,
    paddingHorizontal: 3,
    gap: 8,
  },
  qtyStepBtn: {
    width: 22,
    height: 22,
    borderRadius: 6,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  qtyValueText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#111827',
    minWidth: 20,
    textAlign: 'center',
  },
  unitLabel: {
    fontSize: 11,
    color: '#6B7280',
    fontWeight: '500',
  },
  priceLineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 3,
  },
  linePriceText: {
    fontSize: 15.5,
    fontWeight: '800',
    color: CHECKOUT_PURPLE,
  },
  strikePriceText: {
    fontSize: 12,
    color: '#9CA3AF',
    textDecorationLine: 'line-through',
  },
  cardFooterStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FAF8FE',
    borderTopWidth: 1,
    borderTopColor: '#F1EFF6',
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 8,
  },
  cardFooterBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  cardFooterText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#374151',
  },
  priceDetailsCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    padding: 14,
    gap: 8,
  },
  priceDetailsHeading: {
    fontSize: 14.5,
    fontWeight: '800',
    color: '#111827',
    marginBottom: 2,
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  priceRowLabel: {
    fontSize: 13,
    color: '#4B5563',
    fontWeight: '500',
  },
  priceRowValue: {
    fontSize: 13,
    color: '#111827',
    fontWeight: '600',
  },
  priceRowValueBold: {
    fontSize: 13,
    color: '#111827',
    fontWeight: '700',
  },
  priceRowDiscount: {
    fontSize: 13,
    color: CHECKOUT_GREEN,
    fontWeight: '700',
  },
  priceDivider: {
    height: 1,
    backgroundColor: '#F1F5F9',
    marginVertical: 4,
  },
  priceTotalLabel: {
    fontSize: 14.5,
    fontWeight: '800',
    color: '#111827',
  },
  priceTotalValue: {
    fontSize: 15.5,
    fontWeight: '800',
    color: '#111827',
  },
  savingsPill: {
    marginTop: 4,
    backgroundColor: '#ECFDF5',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  savingsPillText: {
    fontSize: 12,
    fontWeight: '600',
    color: CHECKOUT_GREEN,
  },
  stickyBottomBar: {
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
    paddingHorizontal: 16,
    paddingTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 14,
  },
  stickyTotalCol: {
    justifyContent: 'center',
  },
  stickyTotalAmount: {
    fontSize: 18,
    fontWeight: '900',
    color: '#111827',
  },
  viewDetailsLink: {
    fontSize: 12,
    fontWeight: '700',
    color: CHECKOUT_PURPLE,
    marginTop: 1,
  },
  continueBtn: {
    flex: 1,
    maxWidth: 210,
    height: 46,
    borderRadius: 10,
    backgroundColor: CHECKOUT_PURPLE,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  continueBtnText: {
    fontSize: 14.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  editBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(17, 24, 39, 0.45)',
    justifyContent: 'flex-end',
  },
  editDismiss: {
    flex: 1,
  },
  editSheet: {
    maxHeight: '82%',
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingHorizontal: 16,
    paddingTop: 10,
  },
  editHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#D1D5DB',
    alignSelf: 'center',
    marginBottom: 12,
  },
  editHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
    paddingBottom: 10,
  },
  editTitle: {
    fontSize: 17.5,
    fontWeight: '800',
    color: '#111827',
  },
  editProductRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  editProductPhoto: {
    width: 64,
    height: 64,
    borderRadius: 10,
    backgroundColor: '#F8F7FC',
    borderWidth: 1,
    borderColor: '#EDE9FE',
    padding: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  editProductName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#111827',
  },
  editProductMeta: {
    fontSize: 12,
    color: '#6B7280',
  },
  editScroll: {
    flexGrow: 0,
  },
  editScrollContent: {
    paddingTop: 12,
    paddingBottom: 10,
    gap: 8,
  },
  editSectionTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#1F2937',
  },
  editLine: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
    paddingVertical: 6,
  },
  editLineTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#111827',
  },
  editLineHint: {
    fontSize: 11,
    color: '#6B7280',
  },
  editHelper: {
    fontSize: 11.5,
    color: '#5B4B7C',
    backgroundColor: '#F5F0FE',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  editCounter: {
    height: 36,
    minWidth: 116,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 9,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 3,
  },
  editCounterButton: {
    width: 32,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F9FAFB',
    borderRadius: 7,
  },
  editCounterInput: {
    minWidth: 40,
    padding: 0,
    textAlign: 'center',
    fontSize: 14,
    fontWeight: '800',
    color: '#111827',
  },
  editTotals: {
    marginTop: 8,
    padding: 12,
    borderRadius: 12,
    backgroundColor: '#F5F0FE',
    gap: 6,
  },
  editTotalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  editTotalLabel: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#374151',
  },
  editTotalValue: {
    fontSize: 13.5,
    fontWeight: '800',
    color: CHECKOUT_PURPLE,
  },
  editTotalPrice: {
    fontSize: 16,
    fontWeight: '900',
    color: CHECKOUT_PURPLE,
  },
  editActions: {
    flexDirection: 'row',
    gap: 10,
    paddingTop: 12,
  },
  cancelButton: {
    flex: 1,
    height: 46,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelButtonText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#374151',
  },
  updateButton: {
    flex: 1,
    height: 46,
    borderRadius: 10,
    backgroundColor: CHECKOUT_PURPLE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  updateButtonText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
