import React, { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Image, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as SecureStore from 'expo-secure-store';
import * as ImagePicker from 'expo-image-picker';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { apiGet, apiPost, apiRequest, API_BASE_URL } from '@/services/api';
import { AppHeader } from '@/components/layout/AppHeader';
import { AppBottomNav } from '@/components/navigation/AppBottomNav';
import { ui } from '@/theme/ui';
import { ProductGridSkeleton } from '@/components/Skeleton';
import { SafeAreaView } from 'react-native-safe-area-context';

type PriceTierInput = { key: string; minQuantity: string; unitPrice: string };
type CustomAttributeInput = { key: string; name: string; value: string };
type DeliveryTierInput = { key: string; minQuantity: string; leadTimeDays: string; negotiable: boolean };
type A1TileInput = { key: string; image: string | null };
const A1_MAX_IMAGES = 20;
const a1PhotoSpec = (position: number) => position % 3 === 0
  ? { aspect: [1, 1] as [number, number], size: '1200 × 1200 px', layout: 'Full width' }
  : { aspect: [3, 2] as [number, number], size: '600 × 400 px', layout: 'Half width' };
const newA1Tile = (): A1TileInput => ({ key: `a1-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, image: null });
type Product = {
  id: string; name: string; itemType: string; businessCategory?: string | null;
  imageUrl?: string | null; material?: string | null; images?: { id: string; imageUrl: string; sortOrder: number }[];
  moderationStatus: string; moderationNote?: string | null; description?: string | null; trimDetails?: Record<string, any> | null;
  moq?: number | null; unitPrice?: number | string | null; maxUnitPrice?: number | string | null;
  currency?: string; colors?: string | null; productDetails?: Record<string, any> | null; sizes?: string | string[] | null;
  priceTiers?: { id?: string; minQuantity: number; maxQuantity?: number | null; unitPrice: number | string }[];
  offer?: { discountType: 'PERCENTAGE' | 'FIXED'; discountValue: number | string; startsAt: string; endsAt: string; minQuantity?: number | null; message?: string | null; isActive: boolean } | null;
};
type Upload = { url: string; filename: string };
const purple = ui.accent;
const GARMENT_TYPES = ['T-Shirts', 'Shirts', 'Polo T-Shirts', 'Sweaters & Pullovers', 'Hoodies', 'Sweatshirts', 'Jackets', 'Jeans', 'Trousers', 'Cargo Pants', 'Shorts', 'Dresses', 'Skirts', 'Ethnic Wear', 'Tracksuits', 'Other'];
const SAMPLING_TYPES = ['Proto Sample', 'Fit Sample', 'Size Set Sample', 'Pre-Production Sample', 'Production Sample', 'Counter Sample', 'Development Sample', 'Pattern Sample', 'Other'];
const imageUrl = (url?: string | null) => !url ? '' : url.startsWith('data:') || /^https?:\/\//i.test(url) ? url : `${API_BASE_URL.replace(/\/api\/?$/, '')}${url.startsWith('/') ? '' : '/'}${url}`;
const localDateInput = (value?: string) => { const date = value ? new Date(value) : new Date(); return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`; };
const newTier = (): PriceTierInput => ({ key: `${Date.now()}-${Math.random()}`, minQuantity: '', unitPrice: '' });
const newDeliveryTier = (): DeliveryTierInput => ({ key: `delivery-${Date.now()}-${Math.random()}`, minQuantity: '', leadTimeDays: '', negotiable: false });

export default function SupplierProductsPortfolioScreen({ categoryOverride }: { categoryOverride?: string } = {}) {
  const router = useRouter();
  const { category } = useLocalSearchParams<{ category?: string }>();
  const businessCategory = categoryOverride || (typeof category === 'string' ? category : '');
  const [orgId, setOrgId] = useState('');
  const [items, setItems] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<Product | null>(null);

  const [name, setName] = useState('');
  const [subCategory, setSubCategory] = useState('');
  const [subCategoryOpen, setSubCategoryOpen] = useState(false);
  const [trimCustomType, setTrimCustomType] = useState('');
  const [description, setDescription] = useState('');
  const [photo, setPhoto] = useState<string | null>(null);
  const [extraPhotos, setExtraPhotos] = useState<string[]>([]);
  const [priceTiers, setPriceTiers] = useState<PriceTierInput[]>([newTier(), newTier()]);
  const [selectedSizes, setSelectedSizes] = useState<string[]>([]);
  const [customSize, setCustomSize] = useState('');
  const [trimMaterial, setTrimMaterial] = useState('');
  const [trimDimension, setTrimDimension] = useState('');
  const [trimWidth, setTrimWidth] = useState('');
  const [trimThickness, setTrimThickness] = useState('');
  const [trimFinish, setTrimFinish] = useState('');
  const [trimShape, setTrimShape] = useState('');
  const [trimUnit, setTrimUnit] = useState('Piece');
  const [trimColors, setTrimColors] = useState('');
  const [trimCustomColours, setTrimCustomColours] = useState(false);
  const [trimCustomSize, setTrimCustomSize] = useState(false);
  const [trimCustomLogo, setTrimCustomLogo] = useState(false);
  const [trimPrinting, setTrimPrinting] = useState(false);
  const [trimPrivateLabel, setTrimPrivateLabel] = useState(false);
  const [trimStockType, setTrimStockType] = useState<'READY_STOCK' | 'MADE_TO_ORDER'>('MADE_TO_ORDER');
  const [trimAvailableQuantity, setTrimAvailableQuantity] = useState('');
  const [trimSampleAvailable, setTrimSampleAvailable] = useState(true);
  const [trimSamplePrice, setTrimSamplePrice] = useState('');
  const [trimLeadTime, setTrimLeadTime] = useState('');
  const [trimPackaging, setTrimPackaging] = useState('');
  const [trimNotes, setTrimNotes] = useState('');
  const [customAttributes, setCustomAttributes] = useState<CustomAttributeInput[]>([{ key: 'attribute-1', name: '', value: '' }]);
  const [deliveryDestination, setDeliveryDestination] = useState('IN');
  const [deliveryTiers, setDeliveryTiers] = useState<DeliveryTierInput[]>([newDeliveryTier()]);
  const [shippingNote, setShippingNote] = useState('Shipping fee and delivery date to be negotiated. Chat with supplier now.');
  const [a1HeroImage, setA1HeroImage] = useState<string | null>(null);
  const [a1Tiles, setA1Tiles] = useState<A1TileInput[]>([]);
  const [offerEnabled, setOfferEnabled] = useState(false);
  const [offerDiscountType, setOfferDiscountType] = useState<'PERCENTAGE' | 'FIXED'>('PERCENTAGE');
  const [offerDiscountValue, setOfferDiscountValue] = useState('');
  const [offerStartDate, setOfferStartDate] = useState(localDateInput());
  const [offerEndDate, setOfferEndDate] = useState('');
  const [offerMinQuantity, setOfferMinQuantity] = useState('');
  const [offerMessage, setOfferMessage] = useState('');
  const standardSizes = ['S', 'M', 'L', 'XL', '2XL', '3XL', '4XL'];

  const categoryOptions = useMemo(() => businessCategory === 'Garments' ? GARMENT_TYPES : businessCategory === 'Sampling' ? SAMPLING_TYPES : businessCategory === 'Trims' ? ['Buttons', 'Zippers', 'Labels & Tags', 'Elastic Bands', 'Laces & Ribbons', 'Drawstrings & Cords', 'Buckles & Fasteners', 'Hooks & Eyelets', 'Patches & Badges', 'Interlining & Fusing', 'Velcro / Hook & Loop', 'Other'] : [], [businessCategory]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const raw = await SecureStore.getItemAsync('sg_membership');
      if (!raw) throw new Error('Supplier session not found');
      const membership = JSON.parse(raw);
      const id = membership.organizationId || membership.organization?.id;
      if (!id || membership.role !== 'SUPPLIER') throw new Error('Active supplier account required');
      setOrgId(id);
      const rows = await apiGet<Product[]>(`/catalog-items?organizationId=${encodeURIComponent(id)}${businessCategory ? '&businessCategory=' + encodeURIComponent(businessCategory) : ''}`);
      setItems(Array.isArray(rows) ? rows : []);
    } catch (error) {
      Alert.alert('Unable to load products', error instanceof Error ? error.message : 'Please try again');
    } finally { setLoading(false); }
  }, [businessCategory]);

  useFocusEffect(useCallback(() => { void load(); return undefined; }, [load]));

  const resetForm = () => {
    setEditingItem(null);
    setName('');
    setSubCategory('');
    setSubCategoryOpen(false);
    setTrimCustomType('');
    setDescription('');
    setPhoto(null);
    setExtraPhotos([]);
    setPriceTiers([newTier(), newTier()]);
    setSelectedSizes([]);
    setCustomSize('');
    setTrimMaterial(''); setTrimDimension(''); setTrimWidth(''); setTrimThickness(''); setTrimFinish(''); setTrimShape(''); setTrimUnit('Piece'); setTrimColors('');
    setTrimCustomColours(false); setTrimCustomSize(false); setTrimCustomLogo(false); setTrimPrinting(false); setTrimPrivateLabel(false); setTrimStockType('MADE_TO_ORDER'); setTrimAvailableQuantity(''); setTrimSampleAvailable(true); setTrimSamplePrice(''); setTrimLeadTime(''); setTrimPackaging(''); setTrimNotes('');
    setCustomAttributes([{ key: `attribute-${Date.now()}`, name: '', value: '' }]);
    setDeliveryDestination('IN');
    setDeliveryTiers([newDeliveryTier()]);
    setShippingNote('Shipping fee and delivery date to be negotiated. Chat with supplier now.');
    setA1HeroImage(null);
    setA1Tiles([]);
    setOfferEnabled(false); setOfferDiscountType('PERCENTAGE'); setOfferDiscountValue(''); setOfferStartDate(localDateInput()); setOfferEndDate(''); setOfferMinQuantity(''); setOfferMessage('');
  };

  const openCreate = () => { resetForm(); setFormOpen(true); };

  const openEdit = (item: Product) => {
    setEditingItem(item);
    setName(item.name);
    setSubCategory(businessCategory === 'Trims' && !['Buttons', 'Zippers', 'Labels & Tags', 'Elastic Bands', 'Laces & Ribbons', 'Drawstrings & Cords', 'Buckles & Fasteners', 'Hooks & Eyelets', 'Patches & Badges', 'Interlining & Fusing', 'Velcro / Hook & Loop'].includes(item.itemType) ? 'Other' : item.itemType);
    setTrimCustomType(businessCategory === 'Trims' && !['Buttons', 'Zippers', 'Labels & Tags', 'Elastic Bands', 'Laces & Ribbons', 'Drawstrings & Cords', 'Buckles & Fasteners', 'Hooks & Eyelets', 'Patches & Badges', 'Interlining & Fusing', 'Velcro / Hook & Loop'].includes(item.itemType) ? item.itemType : '');
    const savedTrim = item.trimDetails || {};
    setTrimMaterial(String(savedTrim.material || item.material || '')); setTrimDimension(String(savedTrim.size || '')); setTrimWidth(String(savedTrim.width || '')); setTrimThickness(String(savedTrim.thickness || '')); setTrimFinish(String(savedTrim.finish || '')); setTrimShape(String(savedTrim.shape || '')); setTrimUnit(String(savedTrim.priceUnit || 'Piece')); setTrimColors(Array.isArray(savedTrim.colors) ? savedTrim.colors.join(', ') : typeof item.colors === 'string' ? item.colors : '');
    setTrimCustomColours(Boolean(savedTrim.customColours)); setTrimCustomSize(Boolean(savedTrim.customSize)); setTrimCustomLogo(Boolean(savedTrim.customLogo)); setTrimPrinting(Boolean(savedTrim.printing)); setTrimPrivateLabel(Boolean(savedTrim.privateLabel)); setTrimStockType(savedTrim.stockType === 'READY_STOCK' ? 'READY_STOCK' : 'MADE_TO_ORDER'); setTrimAvailableQuantity(String(savedTrim.availableQuantity ?? '')); setTrimSampleAvailable(savedTrim.sampleAvailable !== false); setTrimSamplePrice(String(savedTrim.samplePrice ?? '')); setTrimLeadTime(String(savedTrim.leadTime || '')); setTrimPackaging(String(savedTrim.packaging || '')); setTrimNotes(String(savedTrim.notes || ''));
    setDescription(item.description || '');
    setPhoto(item.imageUrl || null);
    setExtraPhotos((item.images || []).sort((a, b) => a.sortOrder - b.sortOrder).map(image => image.imageUrl));
    const tiers = (item.priceTiers || []).map(tier => ({ key: tier.id || `${tier.minQuantity}-${tier.unitPrice}`, minQuantity: String(tier.minQuantity), unitPrice: String(tier.unitPrice) }));
    setPriceTiers(tiers.length ? tiers : [{ key: 'tier-1', minQuantity: String(item.moq || ''), unitPrice: String(item.unitPrice || '') }]);
    const savedSizes = Array.isArray(item.sizes) ? item.sizes : typeof item.sizes === 'string' ? item.sizes.split(',').map(value => value.trim()).filter(Boolean) : [];
    setSelectedSizes(savedSizes);
    setCustomSize('');
    const savedAttributes = Array.isArray(item.productDetails?.customAttributes)
      ? item.productDetails.customAttributes
          .filter((attribute: any) => attribute && typeof attribute.name === 'string' && typeof attribute.value === 'string')
          .map((attribute: any, index: number) => ({ key: `saved-${index}-${Date.now()}`, name: attribute.name, value: attribute.value }))
      : [];
    setCustomAttributes(savedAttributes.length ? savedAttributes : [{ key: `attribute-${Date.now()}`, name: '', value: '' }]);
    const savedDelivery = item.productDetails?.deliveryTerms || {};
    setDeliveryDestination(typeof savedDelivery.destination === 'string' ? savedDelivery.destination : 'IN');
    const savedDeliveryTiers = Array.isArray(savedDelivery.tiers) ? savedDelivery.tiers.map((tier: any, index: number) => ({ key: `delivery-saved-${index}-${Date.now()}`, minQuantity: String(tier.minQuantity ?? ''), leadTimeDays: String(tier.leadTimeDays ?? ''), negotiable: Boolean(tier.negotiable) })) : [];
    setDeliveryTiers(savedDeliveryTiers.length ? savedDeliveryTiers : [newDeliveryTier()]);
    setShippingNote(typeof savedDelivery.shippingNote === 'string' ? savedDelivery.shippingNote : 'Shipping fee and delivery date to be negotiated. Chat with supplier now.');
    const savedA1 = item.productDetails?.a1Content || {};
    setA1HeroImage(typeof savedA1.heroImageUrl === 'string' ? savedA1.heroImageUrl : null);
    const savedTiles = Array.isArray(savedA1.tiles) ? savedA1.tiles : [];
    setA1Tiles(savedTiles.filter((tile: any) => typeof tile?.imageUrl === 'string').slice(0, A1_MAX_IMAGES - 1).map((tile: any, index: number) => ({ key: typeof tile.key === 'string' ? tile.key : `a1-saved-${index}`, image: tile.imageUrl })));
    setOfferEnabled(Boolean(item.offer)); setOfferDiscountType(item.offer?.discountType || 'PERCENTAGE'); setOfferDiscountValue(item.offer ? String(item.offer.discountValue) : '');
    setOfferStartDate(item.offer?.startsAt ? localDateInput(item.offer.startsAt) : localDateInput());
    setOfferEndDate(item.offer?.endsAt ? localDateInput(item.offer.endsAt) : '');
    setOfferMinQuantity(item.offer?.minQuantity ? String(item.offer.minQuantity) : ''); setOfferMessage(item.offer?.message || '');
    setFormOpen(true);
  };

  const pickMainPhoto = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) { Alert.alert('Permission required', 'Allow photo library access to choose a product photo.'); return; }
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.88, base64: true });
    if (!result.canceled && result.assets[0]?.base64) setPhoto(`data:${result.assets[0].mimeType || 'image/jpeg'};base64,${result.assets[0].base64}`);
  };

  const pickAdditionalPhotos = async () => {
    if (extraPhotos.length >= 8) { Alert.alert('Photo limit', 'You can add up to 8 additional photos.'); return; }
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) { Alert.alert('Permission required', 'Allow photo library access to choose product photos.'); return; }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'], allowsEditing: false, quality: 0.82, base64: true,
      allowsMultipleSelection: true, selectionLimit: 8 - extraPhotos.length,
    });
    if (!result.canceled) {
      const selected = result.assets.filter(asset => !!asset.base64).map(asset => `data:${asset.mimeType || 'image/jpeg'};base64,${asset.base64}`);
      setExtraPhotos(current => [...current, ...selected].slice(0, 8));
    }
  };

  const pickA1Image = async (tileKey?: string) => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) { Alert.alert('Permission required', 'Allow photo library access to upload A1 Content images.'); return; }
    const tileIndex = tileKey ? a1Tiles.findIndex(tile => tile.key === tileKey) : -1;
    const aspect = tileIndex < 0 ? [1, 1] as [number, number] : a1PhotoSpec(tileIndex + 1).aspect;
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'], allowsEditing: true, aspect, quality: 0.88, base64: true,
    });
    const asset = !result.canceled ? result.assets[0] : null;
    if (!asset?.base64) return;
    const uri = `data:${asset.mimeType || 'image/jpeg'};base64,${asset.base64}`;
    if (tileKey) setA1Tiles(current => current.map(tile => tile.key === tileKey ? { ...tile, image: uri } : tile));
    else setA1HeroImage(uri);
  };
  const addA1PhotoSlot = () => {
    if (a1Tiles.length >= A1_MAX_IMAGES - 1) { Alert.alert('Photo limit', `A1 Content supports up to ${A1_MAX_IMAGES} images.`); return; }
    setA1Tiles(current => [...current, newA1Tile()]);
  };
  const removeA1Photo = (tileKey: string) => setA1Tiles(current => current.filter(tile => tile.key !== tileKey));

  const updateTier = (key: string, field: 'minQuantity' | 'unitPrice', value: string) => {
    setPriceTiers(current => current.map(tier => tier.key === key ? { ...tier, [field]: value.replace(/[^0-9.]/g, '') } : tier));
  };

  const uploadPhoto = async (uri: string, suffix: string) => {
    if (!uri.startsWith('data:')) return imageUrl(uri);
    const result = await apiPost<Upload>('/upload', { filename: `product-${Date.now()}-${suffix}.jpg`, data: uri, label: 'PRODUCT_PORTFOLIO' });
    if (!result.url) throw new Error('Image upload did not return a file URL.');
    return imageUrl(result.url);
  };

  const save = async () => {
    const finalSubCategory = businessCategory === 'Trims' && subCategory === 'Other' ? trimCustomType.trim() : subCategory.trim();
    if (!businessCategory) { Alert.alert('Business category required', 'Select a business category in your supplier profile before adding a product.'); return; }
    if (!photo) { Alert.alert('Main photo required', 'Please upload a main product photo.'); return; }
    if (name.trim().length < 2) { Alert.alert('Product name required', 'Enter a product name with at least 2 characters.'); return; }
    if (!finalSubCategory) { Alert.alert('Category required', 'Select a product subcategory.'); return; }
    if (businessCategory === 'Trims' && !['Piece', 'Meter', 'Set', 'Roll', 'Pair'].includes(trimUnit)) { Alert.alert('Invalid price unit', 'Select a valid trims price unit.'); return; }
    if (businessCategory === 'Trims' && trimColors.split(',').filter(value => value.trim()).length > 40) { Alert.alert('Colour limit', 'You can add up to 40 colours.'); return; }
    if (businessCategory === 'Trims' && trimAvailableQuantity.trim() && (!Number.isFinite(Number(trimAvailableQuantity)) || Number(trimAvailableQuantity) <= 0)) { Alert.alert('Invalid available quantity', 'Enter a quantity greater than zero or leave it blank.'); return; }
    if (businessCategory === 'Trims' && trimSampleAvailable && trimSamplePrice.trim() && (!Number.isFinite(Number(trimSamplePrice)) || Number(trimSamplePrice) <= 0)) { Alert.alert('Invalid sample price', 'Enter a sample price greater than zero or leave it blank.'); return; }
    if (!description.trim()) { Alert.alert('Description required', 'Add a short product description.'); return; }
    if (!priceTiers.length || priceTiers.length > 5) { Alert.alert('Pricing required', 'Add between 1 and 5 quantity-based price tiers.'); return; }
    const normalizedTiers = priceTiers.map(tier => ({ minQuantity: Number(tier.minQuantity), unitPrice: Number(tier.unitPrice) }));
    if (normalizedTiers.some(tier => !Number.isInteger(tier.minQuantity) || tier.minQuantity <= 0 || !Number.isFinite(tier.unitPrice) || tier.unitPrice <= 0)) {
      Alert.alert('Invalid bulk pricing', 'Each tier needs a valid whole-number quantity and a price greater than zero.'); return;
    }
    if (normalizedTiers.some((tier, index) => index > 0 && tier.minQuantity <= normalizedTiers[index - 1].minQuantity)) {
      Alert.alert('Check tier quantities', 'Each next price tier must have a higher minimum quantity than the previous tier.'); return;
    }
    if (offerEnabled) {
      const discount = Number(offerDiscountValue);
      const start = new Date(`${offerStartDate}T00:00:00.000Z`);
      const end = new Date(`${offerEndDate}T23:59:59.999Z`);
      if (!Number.isFinite(discount) || discount <= 0 || (offerDiscountType === 'PERCENTAGE' && discount >= 100)) { Alert.alert('Invalid offer discount', 'Enter a valid discount value. Percentage discount must be less than 100%.'); return; }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(offerStartDate) || !/^\d{4}-\d{2}-\d{2}$/.test(offerEndDate) || Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) { Alert.alert('Invalid offer dates', 'Enter valid dates and make sure the end date is after the start date.'); return; }
      if (offerMinQuantity.trim() && (!Number.isInteger(Number(offerMinQuantity)) || Number(offerMinQuantity) <= 0)) { Alert.alert('Invalid offer MOQ', 'Enter a positive whole-number quantity or leave it blank.'); return; }
    }
    const enteredAttributes = customAttributes.map(attribute => ({ name: attribute.name.trim(), value: attribute.value.trim() }));
    const incompleteAttribute = enteredAttributes.some(attribute => Boolean(attribute.name) !== Boolean(attribute.value));
    if (incompleteAttribute) { Alert.alert('Incomplete attribute', 'For each custom attribute, enter both its name and value, or leave both fields empty.'); return; }
    const validAttributes = enteredAttributes.filter(attribute => attribute.name && attribute.value);
    const enteredDeliveryTiers = deliveryTiers.filter(tier => tier.minQuantity.trim() || tier.leadTimeDays.trim() || tier.negotiable);
    if (enteredDeliveryTiers.some(tier => !tier.minQuantity.trim() || (!tier.negotiable && !tier.leadTimeDays.trim()))) { Alert.alert('Incomplete delivery tier', 'Enter both minimum quantity and lead time, or mark the lead time as negotiable.'); return; }
    const normalizedDeliveryTiers = enteredDeliveryTiers.map(tier => ({ minQuantity: Number(tier.minQuantity), ...(tier.negotiable ? { negotiable: true } : { leadTimeDays: Number(tier.leadTimeDays) }) }));
    if (normalizedDeliveryTiers.some(tier => !Number.isInteger(tier.minQuantity) || tier.minQuantity <= 0 || ('leadTimeDays' in tier && (!Number.isInteger(tier.leadTimeDays) || tier.leadTimeDays <= 0)))) { Alert.alert('Invalid delivery details', 'Minimum quantities and lead-time days must be positive whole numbers.'); return; }
    if (normalizedDeliveryTiers.some((tier, index) => index > 0 && tier.minQuantity <= normalizedDeliveryTiers[index - 1].minQuantity)) { Alert.alert('Check delivery quantities', 'Each next delivery tier must have a higher minimum quantity.'); return; }
    if (validAttributes.length > 30) { Alert.alert('Attribute limit', 'You can add up to 30 custom attributes.'); return; }
    const attributeNames = validAttributes.map(attribute => attribute.name.toLocaleLowerCase());
    if (new Set(attributeNames).size !== attributeNames.length) { Alert.alert('Duplicate attribute', 'Each custom attribute name must be unique.'); return; }
    const a1TileDrafts = a1Tiles.filter(tile => Boolean(tile.image));
    if (a1Tiles.some(tile => !tile.image)) { Alert.alert('A1 photo missing', 'Upload a photo in every added A1 slot or remove the empty slot.'); return; }
    const hasA1Content = Boolean(a1HeroImage || a1TileDrafts.length);
    if (hasA1Content && !a1HeroImage) {
      Alert.alert('A1 banner required', 'Upload the main A1 banner image before saving A1 photos.');
      return;
    }
    setBusy(true);
    try {
      const mainImageUrl = await uploadPhoto(photo, 'main');
      const additionalImageUrls: string[] = [];
      for (let index = 0; index < extraPhotos.length; index += 1) additionalImageUrls.push(await uploadPhoto(extraPhotos[index], String(index + 1)));
      let a1HeroImageUrl: string | null = null;
      if (hasA1Content && a1HeroImage) a1HeroImageUrl = await uploadPhoto(a1HeroImage, 'a1-hero');
      const a1UploadedTiles: { key: string; imageUrl: string }[] = [];
      for (const tile of a1TileDrafts) {
        if (!tile.image) continue;
        const image = await uploadPhoto(tile.image, `a1-${tile.key}`);
        a1UploadedTiles.push({ key: tile.key, imageUrl: image });
      }
      const firstTier = normalizedTiers[0];
      const payload = {
        name: name.trim(),
        itemType: finalSubCategory,
        businessCategory: businessCategory || undefined,
        description: description.trim(),
        moq: firstTier.minQuantity,
        unitPrice: firstTier.unitPrice,
        maxUnitPrice: firstTier.unitPrice,
        currency: 'INR',
        imageUrl: mainImageUrl,
        additionalImageUrls,
        material: businessCategory === 'Trims' ? trimMaterial.trim() || undefined : undefined,
        colors: businessCategory === 'Trims' ? trimColors.split(',').map(value => value.trim()).filter(Boolean) : [],
        priceTiers: normalizedTiers,
        offer: offerEnabled ? { discountType: offerDiscountType, discountValue: Number(offerDiscountValue), startsAt: new Date(`${offerStartDate}T00:00:00`).toISOString(), endsAt: new Date(`${offerEndDate}T23:59:59.999`).toISOString(), ...(offerMinQuantity.trim() ? { minQuantity: Number(offerMinQuantity) } : {}), ...(offerMessage.trim() ? { message: offerMessage.trim() } : {}), isActive: true } : null,
        sizes: businessCategory === 'Garments' ? selectedSizes : [],
        customization: businessCategory === 'Trims' ? Boolean(trimCustomColours || trimCustomSize || trimCustomLogo || trimPrinting || trimPrivateLabel) : false,
        ...(businessCategory === 'Trims' ? { trimDetails: { ...(editingItem?.trimDetails || {}), material: trimMaterial.trim(), size: trimDimension.trim(), width: trimWidth.trim(), thickness: trimThickness.trim(), finish: trimFinish.trim(), shape: trimShape.trim(), priceUnit: trimUnit, colors: trimColors.split(',').map(value => value.trim()).filter(Boolean), customColours: trimCustomColours, customSize: trimCustomSize, customLogo: trimCustomLogo, printing: trimPrinting, privateLabel: trimPrivateLabel, stockType: trimStockType, availableQuantity: trimAvailableQuantity.trim() ? Number(trimAvailableQuantity) : undefined, sampleAvailable: trimSampleAvailable, samplePrice: trimSamplePrice.trim() ? Number(trimSamplePrice) : undefined, leadTime: trimLeadTime.trim() || undefined, packaging: trimPackaging.trim() || undefined, notes: trimNotes.trim() || undefined } } : {}),
        productDetails: {
          ...(editingItem?.productDetails || {}),
          customAttributes: validAttributes,
          deliveryTerms: {
            destination: deliveryDestination.trim().toUpperCase() || 'IN',
            tiers: normalizedDeliveryTiers,
            shippingNote: shippingNote.trim(),
          },
          a1Content: hasA1Content ? {
            heroImageUrl: a1HeroImageUrl,
            tiles: a1UploadedTiles,
          } : null,
        },
      };
      if (editingItem) await apiRequest(`/catalog-items/${encodeURIComponent(editingItem.id)}`, { method: 'PATCH', body: payload });
      else await apiPost<Product>('/catalog-items', { organizationId: orgId, ...payload });
      setFormOpen(false);
      resetForm();
      await load();
      Alert.alert('Saved successfully', editingItem ? 'Your product has been updated.' : 'Your product is now available in your portfolio.');
    } catch (error) {
      Alert.alert('Unable to save product', error instanceof Error ? error.message : 'Please try again.');
    } finally { setBusy(false); }
  };

  const remove = (item: Product) => Alert.alert('Remove product?', `Remove ${item.name} from your portfolio?`, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Remove', style: 'destructive', onPress: async () => {
      setBusy(true);
      try { await apiRequest(`/catalog-items/${encodeURIComponent(item.id)}`, { method: 'DELETE' }); setItems(current => current.filter(row => row.id !== item.id)); }
      catch (error) { Alert.alert('Delete failed', error instanceof Error ? error.message : 'Please try again'); }
      finally { setBusy(false); }
    } },
  ]);

  const toggleSize = (size: string) => setSelectedSizes(current => current.includes(size) ? current.filter(value => value !== size) : [...current, size]);
  const addCustomSize = () => {
    const value = customSize.trim().toUpperCase();
    if (value && !selectedSizes.includes(value)) setSelectedSizes(current => [...current, value]);
    setCustomSize('');
  };
  const updateCustomAttribute = (key: string, field: 'name' | 'value', value: string) => {
    setCustomAttributes(current => current.map(attribute => attribute.key === key ? { ...attribute, [field]: value } : attribute));
  };
  const addCustomAttribute = () => {
    if (customAttributes.length >= 30) { Alert.alert('Attribute limit', 'You can add up to 30 custom attributes.'); return; }
    setCustomAttributes(current => [...current, { key: `attribute-${Date.now()}-${current.length}`, name: '', value: '' }]);
  };
  const updateDeliveryTier = (key: string, field: 'minQuantity' | 'leadTimeDays', value: string) => setDeliveryTiers(current => current.map(tier => tier.key === key ? { ...tier, [field]: value.replace(/[^0-9]/g, '') } : tier));
  const addDeliveryTier = () => { if (deliveryTiers.length < 4) setDeliveryTiers(current => [...current, newDeliveryTier()]); };

  return <View style={s.screen}>
    <AppHeader role="SUPPLIER" title={businessCategory ? `${businessCategory} Products & Portfolio` : 'Products & Portfolio'} activeSection="profile" showLogo />
    {loading ? <View style={s.content}><ProductGridSkeleton count={4} /></View> :
      <ScrollView contentContainerStyle={s.content}>
        <Pressable style={s.addButton} onPress={openCreate} disabled={busy}>
          <MaterialCommunityIcons name="plus" color="#fff" size={18}/><Text style={s.addButtonText}>Add Product</Text>
        </Pressable>
        <Text style={s.hint}>Add and manage your products. Published changes appear in the buyer marketplace.</Text>
        <View style={s.grid}>
          {items.map(item => <Pressable key={item.id} style={s.productCard} onPress={() => openEdit(item)} disabled={busy}>
            <View style={s.productImageWrap}>
              {item.imageUrl ? <Image source={{ uri: imageUrl(item.imageUrl) }} style={s.productImage}/> : <MaterialCommunityIcons name="image-outline" size={36} color="#A7A0B5"/>}
              <View style={s.productActions}>
                <Pressable style={s.actionButton} onPress={() => openEdit(item)} disabled={busy} accessibilityRole="button" accessibilityLabel={`Edit ${item.name}`}><MaterialCommunityIcons name="pencil-outline" size={16} color={purple}/></Pressable>
                <Pressable style={s.actionButton} onPress={() => remove(item)} disabled={busy} accessibilityRole="button" accessibilityLabel={`Delete ${item.name}`}><MaterialCommunityIcons name="delete-outline" size={16} color="#B42318"/></Pressable>
              </View>
            </View>
            <Text numberOfLines={1} style={s.productName}>{item.name}</Text>
            <Text style={s.productMeta}>{item.itemType}</Text>
            <Text style={s.productMeta}>MOQ: {item.moq || '—'} {businessCategory === 'Trims' ? (item.trimDetails?.priceUnit || 'Piece').toLowerCase() : 'pcs'}</Text>
            <Text style={s.productPrice}>₹{Number(item.unitPrice || 0).toLocaleString('en-IN')} / {businessCategory === 'Trims' ? String(item.trimDetails?.priceUnit || 'Piece').toLowerCase() : 'piece'}</Text>
          </Pressable>)}
        </View>
        {!items.length && <View style={s.empty}><MaterialCommunityIcons name="image-multiple-outline" size={38} color="#A7A0B5"/><Text style={s.muted}>No products added yet.</Text><Text style={s.emptyHint}>Tap Add Product to publish your first listing.</Text></View>}
      </ScrollView>}
    <AppBottomNav role="SUPPLIER" activeSection="profile" onNavigate={section => {
      if (section === 'home') router.replace('/workspace?role=SUPPLIER' as any);
      else router.push({ pathname: '/supplier/[section]', params: { section: section === 'profile' ? 'business-profile' : section } } as any);
    }}/>

    <Modal visible={formOpen} animationType="slide" presentationStyle="fullScreen" onRequestClose={() => setFormOpen(false)}>
      <SafeAreaView style={s.formScreen} edges={['top', 'bottom']}>
        <View style={s.formHeader}>
          <View style={s.brandMark}><MaterialCommunityIcons name={businessCategory === 'Trims' ? 'tag-outline' : 'hanger'} size={20} color={purple}/></View>
          <View style={{ flex: 1 }}><Text style={s.brandText}>STITCHGRID</Text><Text style={s.brandSub}>Add {businessCategory === 'Trims' ? 'Trim' : 'New Product'}</Text></View>
          <Pressable onPress={() => setFormOpen(false)} style={s.closeForm}><MaterialCommunityIcons name="close" size={24} color="#1B1730"/></Pressable>
        </View>
        <ScrollView contentContainerStyle={s.formContent} keyboardShouldPersistTaps="handled">
          <View style={s.formTitleRow}><Text style={s.formTitle}>Add {businessCategory === 'Trims' ? 'Trim' : 'New Product'}</Text><Text style={s.stepText}>Step 1 of 2</Text></View>
          <View style={s.sectionCard}>
            <View style={s.sectionHeading}><View style={s.stepCircle}><Text style={s.stepNumber}>1</Text></View><View style={{ flex: 1 }}><Text style={s.sectionTitle}>Basic Product Information</Text><Text style={s.sectionSubtitle}>Add the essential details about your {businessCategory === 'Trims' ? 'trim' : 'product'}.</Text></View><Text style={s.requiredBadge}>Required</Text></View>
            <Text style={s.fieldLabel}>{businessCategory === 'Trims' ? 'Product Photos' : 'Product Photos'} <Text style={s.required}>*</Text></Text>
            <View style={s.photoColumns}>
              <View style={{ flex: 1 }}>
                <Text style={s.photoLabel}>Main Photo (Cover Image) <Text style={s.required}>*</Text></Text>
                <Text style={s.photoSizeHint}>Size: 1200 × 1200 px  •  1:1 square</Text>
                <Pressable style={s.mainPhotoBox} onPress={() => void pickMainPhoto()}>
                  {photo ? <Image source={{ uri: imageUrl(photo) }} style={s.mainPhoto}/> : <View style={s.photoPlaceholder}><MaterialCommunityIcons name="camera-plus-outline" size={28} color={purple}/><Text style={s.photoAction}>Choose Main Photo</Text></View>}
                  {!!photo && <View style={s.mainTag}><Text style={s.mainTagText}>MAIN</Text></View>}
                </Pressable>
              </View>
              <View style={{ flex: 1.25 }}>
                <Text style={s.photoLabel}>Additional Photos (Up to 8)</Text>
                <Text style={s.photoSizeHint}>Size: 1200 × 1200 px  •  1:1 square</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.additionalPhotoRow}>
                  {extraPhotos.map((uri, index) => <View key={`${index}-${uri.slice(0, 16)}`} style={s.extraPhotoBox}><Image source={{ uri: imageUrl(uri) }} style={s.extraPhoto}/><Pressable style={s.photoRemove} onPress={() => setExtraPhotos(current => current.filter((_, i) => i !== index))}><MaterialCommunityIcons name="delete-outline" size={14} color="#344054"/></Pressable></View>)}
                  {extraPhotos.length < 8 && <Pressable style={s.addPhotoBox} onPress={() => void pickAdditionalPhotos()}><MaterialCommunityIcons name="plus-circle-outline" size={22} color={purple}/><Text style={s.addPhotoText}>Add Photos</Text></Pressable>}
                </ScrollView>
              </View>
            </View>
            <Text style={s.fieldLabel}>Product Name <Text style={s.required}>*</Text></Text>
            <TextInput value={name} onChangeText={setName} placeholder={businessCategory === 'Trims' ? 'e.g. Premium Metal Zipper' : "e.g. Men's Cable Knit Sweater – Premium Cotton Pullover"} maxLength={120} style={s.input}/>
            <View style={s.fieldRow}>
              <View style={{ flex: 1 }}>
                <Text style={s.fieldLabel}>Category <Text style={s.required}>*</Text></Text>
                <View style={s.readonlyField}><MaterialCommunityIcons name="tag-outline" size={17} color={purple}/><Text style={s.readonlyText}>{businessCategory || 'Select from Business Categories'}</Text></View>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={s.fieldLabel}>Subcategory <Text style={s.required}>*</Text></Text>
                {categoryOptions.length ? <>
                  <Pressable style={s.dropdownField} onPress={() => setSubCategoryOpen(value => !value)}>
                    <Text numberOfLines={1} style={[s.dropdownValue, !subCategory && { color: '#9892A5' }]}>{subCategory || (businessCategory === 'Trims' ? 'Select trims category' : businessCategory === 'Sampling' ? 'Select sample type' : 'Select garment subcategory')}</Text>
                    <MaterialCommunityIcons name={subCategoryOpen ? 'chevron-up' : 'chevron-down'} size={19} color="#625B72"/>
                  </Pressable>
                  {subCategoryOpen && <View style={s.dropdownOptions}>{categoryOptions.map(option => <Pressable key={option} style={s.dropdownOption} onPress={() => { setSubCategory(option); if (option !== 'Other') setTrimCustomType(''); setSubCategoryOpen(false); }}><Text style={[s.dropdownOptionText, subCategory === option && { color: purple, fontWeight: '900' }]}>{option}</Text>{subCategory === option && <MaterialCommunityIcons name="check" size={17} color={purple}/>}</Pressable>)}</View>}
                  {businessCategory === 'Trims' && subCategory === 'Other' && <TextInput value={trimCustomType} onChangeText={setTrimCustomType} placeholder="Enter custom trims category" style={s.input}/>}
                </> : <TextInput value={subCategory} onChangeText={setSubCategory} placeholder="Enter product subcategory" style={s.input}/>}
              </View>
            </View>
            <Text style={s.fieldLabel}>Description <Text style={s.required}>*</Text></Text>
            <TextInput value={description} onChangeText={setDescription} placeholder={businessCategory === 'Trims' ? 'Describe the trim, material, finish and intended use...' : 'Describe the product, material, finish and intended use...'} multiline maxLength={4000} style={[s.input, s.descriptionInput]}/>
          </View>

          <View style={s.sectionCard}>
            <View style={s.sectionHeading}><View style={s.stepCircle}><Text style={s.stepNumber}>2</Text></View><View style={{ flex: 1 }}><Text style={s.sectionTitle}>Pricing & Bulk Orders</Text><Text style={s.sectionSubtitle}>Set quantity-based pricing for your {businessCategory === 'Trims' ? 'trim' : 'product'}.</Text></View><Text style={s.requiredBadge}>Required</Text></View>
            <View style={s.pricingTitleRow}><MaterialCommunityIcons name="layers-outline" size={20} color={purple}/><Text style={s.fieldLabel}>Bulk Pricing (Quantity-Based Pricing) <Text style={s.required}>*</Text></Text></View>
            <Text style={s.helperText}>Add price tiers for different order quantities. Buyers see the best price based on quantity.</Text>
            {priceTiers.map((tier, index) => <View key={tier.key} style={s.tierRow}>
              <Text style={s.tierBadge}>Tier {index + 1}</Text>
              <View style={s.tierField}><Text style={s.tierLabel}>Minimum Quantity (MOQ)</Text><View style={s.tierInputWrap}><TextInput value={tier.minQuantity} onChangeText={value => updateTier(tier.key, 'minQuantity', value)} keyboardType="number-pad" placeholder="100" style={s.tierInput}/><Text style={s.piecesSuffix}>{businessCategory === 'Trims' ? trimUnit.toLowerCase() + 's' : 'pieces'}</Text></View></View>
              <View style={s.tierField}><Text style={s.tierLabel}>Price per {businessCategory === 'Trims' ? trimUnit : 'Piece'} (₹)</Text><TextInput value={tier.unitPrice} onChangeText={value => updateTier(tier.key, 'unitPrice', value)} keyboardType="decimal-pad" placeholder="1,696.43" style={s.tierInput}/></View>
              {priceTiers.length > 1 && <Pressable style={s.removeTier} onPress={() => setPriceTiers(current => current.filter(row => row.key !== tier.key))}><MaterialCommunityIcons name="delete-outline" size={18} color="#667085"/></Pressable>}
            </View>)}
            {priceTiers.length < 5 && <Pressable style={s.addTierButton} onPress={() => setPriceTiers(current => [...current, newTier()])}><MaterialCommunityIcons name="plus-circle-outline" size={21} color={purple}/><Text style={s.addTierText}>Add Another Price Tier</Text><Text style={s.tierLimit}>(Up to 5 tiers)</Text></Pressable>}
          </View>

          <View style={s.sectionCard}>
            <View style={s.sectionHeading}><View style={s.stepCircle}><MaterialCommunityIcons name="tag-outline" size={17} color={purple}/></View><View style={{flex:1}}><Text style={s.sectionTitle}>Product Offer</Text><Text style={s.sectionSubtitle}>Optional promotion for this product. You can add or change it later.</Text></View><Text style={s.requiredBadge}>Optional</Text></View>
            <Pressable style={s.negotiableToggle} onPress={() => setOfferEnabled(value => !value)}><MaterialCommunityIcons name={offerEnabled ? 'checkbox-marked' : 'checkbox-blank-outline'} size={20} color={offerEnabled ? purple : '#858095'}/><Text style={s.deliveryNegotiableText}>Enable Product Offer</Text></Pressable>
            {offerEnabled && <>
              <Text style={s.fieldLabel}>Discount Type</Text><View style={s.sizeOptions}>{[{label:'Percentage (%)',value:'PERCENTAGE'},{label:'Fixed Amount (₹)',value:'FIXED'}].map(option=><Pressable key={option.value} onPress={() => setOfferDiscountType(option.value as 'PERCENTAGE'|'FIXED')} style={[s.sizeChip,offerDiscountType===option.value&&s.sizeChipActive]}><Text style={[s.sizeChipText,offerDiscountType===option.value&&s.sizeChipTextActive]}>{option.label}</Text></Pressable>)}</View>
              <Text style={s.fieldLabel}>Discount Value *</Text><TextInput value={offerDiscountValue} onChangeText={value=>setOfferDiscountValue(value.replace(/[^0-9.]/g,''))} keyboardType="decimal-pad" placeholder={offerDiscountType==='PERCENTAGE'?'e.g. 10':'e.g. 25'} style={s.input}/>
              <View style={s.fieldRow}><View style={{flex:1}}><Text style={s.fieldLabel}>Start Date (YYYY-MM-DD) *</Text><TextInput value={offerStartDate} onChangeText={setOfferStartDate} placeholder="2026-12-01" style={s.input}/></View><View style={{flex:1}}><Text style={s.fieldLabel}>End Date (YYYY-MM-DD) *</Text><TextInput value={offerEndDate} onChangeText={setOfferEndDate} placeholder="2026-12-31" style={s.input}/></View></View>
              <Text style={s.fieldLabel}>Minimum Quantity (Optional)</Text><TextInput value={offerMinQuantity} onChangeText={value=>setOfferMinQuantity(value.replace(/[^0-9]/g,''))} keyboardType="number-pad" placeholder="e.g. 100" style={s.input}/>
              <Text style={s.fieldLabel}>Offer Message (Optional)</Text><TextInput value={offerMessage} onChangeText={setOfferMessage} maxLength={180} placeholder="e.g. Year-end offer on this product" style={s.input}/>
            </>}
          </View>

          {businessCategory === 'Trims' ? <View style={s.sectionCard}>
            <View style={s.sizeHeading}><MaterialCommunityIcons name="tag-outline" size={21} color={purple}/><View style={{ flex: 1 }}><Text style={s.sectionTitle}>Trim Specifications</Text><Text style={s.sectionSubtitle}>Add material, dimensions, finish and colour details.</Text></View></View>
            <Text style={s.fieldLabel}>Material</Text><TextInput value={trimMaterial} onChangeText={setTrimMaterial} placeholder="e.g. Zinc Alloy, Polyester, Nylon" style={s.input}/>
            <Text style={s.fieldLabel}>Size / Dimensions</Text><TextInput value={trimDimension} onChangeText={setTrimDimension} placeholder="e.g. 5 inch, 20 mm" style={s.input}/>
            <View style={s.fieldRow}><View style={{flex:1}}><Text style={s.fieldLabel}>Width</Text><TextInput value={trimWidth} onChangeText={setTrimWidth} placeholder="e.g. 10 mm" style={s.input}/></View><View style={{flex:1}}><Text style={s.fieldLabel}>Thickness</Text><TextInput value={trimThickness} onChangeText={setTrimThickness} placeholder="e.g. 2 mm" style={s.input}/></View></View>
            <Text style={s.fieldLabel}>Finish</Text><TextInput value={trimFinish} onChangeText={setTrimFinish} placeholder="e.g. Matte, Glossy, Antique Silver" style={s.input}/>
            <Text style={s.fieldLabel}>Shape / Design</Text><TextInput value={trimShape} onChangeText={setTrimShape} placeholder="e.g. Round, Flat, Custom" style={s.input}/>
            <Text style={s.fieldLabel}>Price Unit</Text><View style={s.sizeOptions}>{['Piece','Meter','Set','Roll','Pair'].map(value=><Pressable key={value} onPress={()=>setTrimUnit(value)} style={[s.sizeChip,trimUnit===value&&s.sizeChipActive]}><Text style={[s.sizeChipText,trimUnit===value&&s.sizeChipTextActive]}>{value}</Text></Pressable>)}</View>
            <Text style={s.fieldLabel}>Available Colours (comma separated)</Text><TextInput value={trimColors} onChangeText={setTrimColors} placeholder="Black, Silver, Gold" style={s.input}/>
          </View> : <View style={s.sectionCard}>
            <View style={s.sizeHeading}><MaterialCommunityIcons name="tape-measure" size={21} color={purple}/><View style={{ flex: 1 }}><Text style={s.sectionTitle}>Size</Text><Text style={s.sectionSubtitle}>Select the available sizes for this product.</Text></View></View>
            <View style={s.sizeOptions}>{standardSizes.map(size=>{const active=selectedSizes.includes(size);return <Pressable key={size} onPress={()=>toggleSize(size)} style={[s.sizeChip,active&&s.sizeChipActive]}><MaterialCommunityIcons name={active?'checkbox-marked':'checkbox-blank-outline'} size={17} color={active?purple:'#858095'}/><Text style={[s.sizeChipText,active&&s.sizeChipTextActive]}>{size}</Text></Pressable>;})}{selectedSizes.filter(size=>!standardSizes.includes(size)).map(size=><Pressable key={size} onPress={()=>toggleSize(size)} style={[s.sizeChip,s.sizeChipActive]}><MaterialCommunityIcons name="checkbox-marked" size={17} color={purple}/><Text style={s.sizeChipTextActive}>{size}</Text></Pressable>)}</View>
            <View style={s.customSizeRow}><TextInput value={customSize} onChangeText={setCustomSize} onSubmitEditing={addCustomSize} returnKeyType="done" placeholder="Add custom size (e.g. 5XL, Free Size)" style={[s.input,s.customSizeInput]}/><Pressable onPress={addCustomSize} style={s.addCustomSizeButton} disabled={!customSize.trim()}><MaterialCommunityIcons name="plus" size={19} color="#fff"/><Text style={s.addCustomSizeText}>Add</Text></Pressable></View>
          </View>}

          {businessCategory === 'Trims' && <View style={s.sectionCard}>
            <View style={s.sizeHeading}><MaterialCommunityIcons name="cog-outline" size={21} color={purple}/><View style={{flex:1}}><Text style={s.sectionTitle}>Customization & Availability</Text><Text style={s.sectionSubtitle}>Set trim customization options, stock and sample details.</Text></View></View>
            {[['Custom Colours',trimCustomColours,setTrimCustomColours],['Custom Size',trimCustomSize,setTrimCustomSize],['Custom Logo / Branding',trimCustomLogo,setTrimCustomLogo],['Printing / Embossing',trimPrinting,setTrimPrinting],['Private Label Support',trimPrivateLabel,setTrimPrivateLabel]].map(([label,value,setter]:any)=><Pressable key={label} onPress={()=>setter((current:boolean)=>!current)} style={s.negotiableToggle}><MaterialCommunityIcons name={value?'checkbox-marked':'checkbox-blank-outline'} size={19} color={value?purple:'#858095'}/><Text style={s.deliveryNegotiableText}>{label}</Text></Pressable>)}
            <Text style={s.fieldLabel}>Stock Availability</Text><View style={s.sizeOptions}>{[{label:'Ready Stock',value:'READY_STOCK'},{label:'Made to Order',value:'MADE_TO_ORDER'}].map(option=><Pressable key={option.value} onPress={()=>setTrimStockType(option.value as 'READY_STOCK'|'MADE_TO_ORDER')} style={[s.sizeChip,trimStockType===option.value&&s.sizeChipActive]}><Text style={[s.sizeChipText,trimStockType===option.value&&s.sizeChipTextActive]}>{option.label}</Text></Pressable>)}</View>
            <Text style={s.fieldLabel}>Available Quantity ({trimUnit})</Text><TextInput value={trimAvailableQuantity} onChangeText={value=>setTrimAvailableQuantity(value.replace(/[^0-9.]/g,''))} keyboardType="decimal-pad" placeholder="e.g. 5000" style={s.input}/>
            <Pressable onPress={()=>setTrimSampleAvailable(value=>!value)} style={s.negotiableToggle}><MaterialCommunityIcons name={trimSampleAvailable?'checkbox-marked':'checkbox-blank-outline'} size={19} color={trimSampleAvailable?purple:'#858095'}/><Text style={s.deliveryNegotiableText}>Sample Available</Text></Pressable>
            {trimSampleAvailable && <TextInput value={trimSamplePrice} onChangeText={value=>setTrimSamplePrice(value.replace(/[^0-9.]/g,''))} keyboardType="decimal-pad" placeholder="Sample price (optional)" style={s.input}/>}
            <Text style={s.fieldLabel}>Production Lead Time</Text><TextInput value={trimLeadTime} onChangeText={setTrimLeadTime} placeholder="e.g. 7–10 days" style={s.input}/>
            <Text style={s.fieldLabel}>Packaging Details</Text><TextInput value={trimPackaging} onChangeText={setTrimPackaging} placeholder="e.g. 100 pieces per packet" style={s.input}/>
            <Text style={s.fieldLabel}>Additional Notes</Text><TextInput value={trimNotes} onChangeText={setTrimNotes} multiline placeholder="Any other product information" style={[s.input,s.descriptionInput]}/>
          </View>}

          <View style={s.sectionCard}>
            <View style={s.sizeHeading}>
              <MaterialCommunityIcons name="playlist-edit" size={21} color={purple}/>
              <View style={{ flex: 1 }}>
                <Text style={s.sectionTitle}>Additional Product Attributes</Text>
                <Text style={s.sectionSubtitle}>Add specifications that are unique to this {businessCategory === 'Trims' ? 'trim' : 'product'}.</Text>
              </View>
            </View>
            <Text style={s.helperText}>{businessCategory === 'Trims' ? 'Examples: Material – Zinc Alloy, Finish – Antique Silver, Size – 20 mm.' : 'Examples: Fabric Finish – Anti-Pilling, Knit Type – Cable Knit, Neck Type – Polo.'}</Text>
            {customAttributes.map((attribute, index) => <View key={attribute.key} style={s.attributeRow}>
              <View style={s.attributeHeading}>
                <Text style={s.tierBadge}>Attribute {index + 1}</Text>
                {customAttributes.length > 1 && <Pressable onPress={() => setCustomAttributes(current => current.filter(row => row.key !== attribute.key))} style={s.removeTier}><MaterialCommunityIcons name="delete-outline" size={18} color="#667085"/></Pressable>}
              </View>
              <View style={s.attributeFields}>
                <View style={s.attributeField}><Text style={s.tierLabel}>Attribute Name</Text><TextInput value={attribute.name} onChangeText={value => updateCustomAttribute(attribute.key, 'name', value)} placeholder="e.g. Fabric Finish" maxLength={80} style={s.input}/></View>
                <View style={s.attributeField}><Text style={s.tierLabel}>Attribute Value</Text><TextInput value={attribute.value} onChangeText={value => updateCustomAttribute(attribute.key, 'value', value)} placeholder="e.g. Anti-Pilling" maxLength={250} style={s.input}/></View>
              </View>
            </View>)}
            <Pressable style={s.addTierButton} onPress={addCustomAttribute}>
              <MaterialCommunityIcons name="plus-circle-outline" size={21} color={purple}/><Text style={s.addTierText}>Add Another Attribute</Text><Text style={s.tierLimit}>(Up to 30)</Text>
            </Pressable>
          </View>

          <View style={s.sectionCard}>
            <View style={s.sizeHeading}>
              <MaterialCommunityIcons name="truck-delivery-outline" size={21} color={purple}/>
              <View style={{ flex: 1 }}>
                <Text style={s.sectionTitle}>Delivery & Lead Time</Text>
                <Text style={s.sectionSubtitle}>Set quantity-wise delivery estimates for buyers.</Text>
              </View>
            </View>
            <Text style={s.fieldLabel}>Deliver to (Country Code)</Text>
            <TextInput value={deliveryDestination} onChangeText={setDeliveryDestination} placeholder="IN" autoCapitalize="characters" maxLength={3} style={s.input}/>
            <Text style={s.helperText}>Add up to 4 quantity-based lead-time tiers. Leave this section empty if delivery is arranged case by case.</Text>
            {deliveryTiers.map((tier, index) => <View key={tier.key} style={s.deliveryTierCard}>
              <View style={s.attributeHeading}><Text style={s.tierBadge}>Tier {index + 1}</Text>{deliveryTiers.length > 1 && <Pressable style={s.removeTier} onPress={() => setDeliveryTiers(current => current.filter(row => row.key !== tier.key))}><MaterialCommunityIcons name="delete-outline" size={18} color="#667085"/></Pressable>}</View>
              <View style={s.attributeFields}>
                <View style={s.attributeField}><Text style={s.tierLabel}>Minimum Quantity</Text><TextInput value={tier.minQuantity} onChangeText={value => updateDeliveryTier(tier.key, 'minQuantity', value)} keyboardType="number-pad" placeholder="e.g. 1" style={s.input}/></View>
                <View style={s.attributeField}><Text style={s.tierLabel}>Lead Time (Days)</Text><TextInput value={tier.leadTimeDays} onChangeText={value => updateDeliveryTier(tier.key, 'leadTimeDays', value)} keyboardType="number-pad" placeholder={tier.negotiable ? 'Negotiable' : 'e.g. 7'} editable={!tier.negotiable} style={[s.input, tier.negotiable && { backgroundColor: '#F4F1F8', color: '#8A8497' }]}/></View>
              </View>
              <Pressable style={s.negotiableToggle} onPress={() => setDeliveryTiers(current => current.map(row => row.key === tier.key ? { ...row, negotiable: !row.negotiable, leadTimeDays: '' } : row))}>
                <MaterialCommunityIcons name={tier.negotiable ? 'checkbox-marked' : 'checkbox-blank-outline'} size={18} color={tier.negotiable ? purple : '#858095'}/>
                <Text style={s.deliveryNegotiableText}>Lead time to be negotiated</Text>
              </Pressable>
            </View>)}
            {deliveryTiers.length < 4 && <Pressable style={s.addTierButton} onPress={addDeliveryTier}><MaterialCommunityIcons name="plus-circle-outline" size={21} color={purple}/><Text style={s.addTierText}>Add Delivery Tier</Text><Text style={s.tierLimit}>(Up to 4 tiers)</Text></Pressable>}
            <Text style={s.fieldLabel}>Shipping Fee & Delivery Note</Text>
            <TextInput value={shippingNote} onChangeText={setShippingNote} placeholder="e.g. Shipping fee and delivery date to be negotiated. Chat with supplier now." multiline maxLength={500} style={[s.input, s.descriptionInput]}/>
          </View>

          <View style={s.sectionCard}>
            <View style={s.sizeHeading}>
              <MaterialCommunityIcons name="view-dashboard-outline" size={21} color={purple}/>
              <View style={{ flex: 1 }}>
                <Text style={s.sectionTitle}>A1 Content</Text>
                <Text style={s.sectionSubtitle}>Create a visual product story for this product page. This section is optional.</Text>
              </View>
              <Text style={s.requiredBadge}>Optional</Text>
            </View>
            <View style={s.a1UploadBlock}>
              <View style={s.attributeHeading}>
                <Text style={s.fieldLabel}>Photo 1 · Full width</Text>
                <View style={s.a1HeaderActions}>
                  <Text style={s.tierBadge}>1200 × 1200 px</Text>
                  {!!a1HeroImage && <Pressable onPress={() => setA1HeroImage(null)} style={s.a1RemoveButton}><MaterialCommunityIcons name="delete-outline" size={14} color="#B42318"/><Text style={s.a1RemoveText}>Remove</Text></Pressable>}
                </View>
              </View>
              <Text style={s.helperText}>Square main photo for the repeating 1–2–1 gallery. JPG / PNG / WEBP, up to 10 MB.</Text>
              <Pressable style={s.a1HeroUpload} onPress={() => void pickA1Image()}>
                {a1HeroImage ? <Image source={{ uri: imageUrl(a1HeroImage) }} style={s.a1HeroPreview} resizeMode="cover"/> : <View style={s.a1UploadPlaceholder}><MaterialCommunityIcons name="image-plus" size={30} color={purple}/><Text style={s.photoAction}>Upload Main A1 Image</Text><Text style={s.a1SizeHint}>1200 × 1200 px recommended</Text></View>}
                {!!a1HeroImage && <View style={s.a1ImageEdit}><MaterialCommunityIcons name="camera" size={15} color="#fff"/><Text style={s.a1ImageEditText}>Change</Text></View>}
              </Pressable>
            </View>
            <View style={s.a1UploadBlock}>
              <Text style={s.fieldLabel}>More Gallery Photos</Text>
              <Text style={s.helperText}>Photos follow a repeating full-width, two-column pattern. Upload up to 20 photos including the main image.</Text>
              {a1Tiles.map((tile, index) => {
                const spec = a1PhotoSpec(index + 1);
                return <View key={tile.key} style={s.a1TileEditor}>
                  <View style={s.attributeHeading}>
                    <Text style={s.tierBadge}>Photo {index + 2} · {spec.layout}</Text>
                    <View style={s.a1HeaderActions}>
                      <Text style={s.a1TileSize}>{spec.size}</Text>
                      <Pressable onPress={() => removeA1Photo(tile.key)} style={s.a1RemoveButton}><MaterialCommunityIcons name="delete-outline" size={14} color="#B42318"/><Text style={s.a1RemoveText}>Remove</Text></Pressable>
                    </View>
                  </View>
                  <Pressable style={[s.a1TileUpload, { aspectRatio: spec.aspect[0] / spec.aspect[1] }]} onPress={() => void pickA1Image(tile.key)}>
                    {tile.image ? <Image source={{ uri: imageUrl(tile.image) }} style={s.a1TilePreview} resizeMode="cover"/> : <View style={s.a1TilePlaceholder}><MaterialCommunityIcons name="image-plus" size={24} color={purple}/><Text style={s.photoAction}>Upload photo · {spec.size}</Text></View>}
                  </Pressable>
                </View>;
              })}
              <Pressable style={s.a1AddPhotoButton} onPress={addA1PhotoSlot} disabled={a1Tiles.length >= A1_MAX_IMAGES - 1}>
                <MaterialCommunityIcons name="plus-circle-outline" size={19} color={purple}/><Text style={s.a1AddPhotoText}>Add another A1 photo</Text>
              </Pressable>
            </View>
          </View>
        </ScrollView>
        <View style={s.formFooter}>
          <Pressable style={s.backButton} onPress={() => setFormOpen(false)}><Text style={s.backButtonText}>Cancel</Text></Pressable>
          <Pressable style={[s.saveButton, busy && { opacity: 0.65 }]} onPress={() => void save()} disabled={busy}>{busy ? <ActivityIndicator color="#fff"/> : <><Text style={s.saveButtonText}>{editingItem ? 'Update Product' : 'Save Product'}</Text><MaterialCommunityIcons name="arrow-right" size={18} color="#fff"/></>}</Pressable>
        </View>
      </SafeAreaView>
    </Modal>
  </View>;
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: ui.canvas },
  content: { padding: 14, paddingBottom: 28, gap: 12, maxWidth: 900, width: '100%', alignSelf: 'center' },
  addButton: { height: 44, borderRadius: 12, backgroundColor: purple, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, alignSelf: 'center', paddingHorizontal: 22 },
  addButtonText: { color: '#fff', fontSize: 14, fontWeight: '900' },
  hint: { color: '#7B7689', fontSize: 12, textAlign: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  productCard: { width: '48%', backgroundColor: '#fff', borderRadius: 14, borderWidth: 1, borderColor: '#E7E1F2', padding: 8, gap: 4 },
  productImageWrap: { height: 140, borderRadius: 10, backgroundColor: '#F1EFF5', overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  productImage: { width: '100%', height: '100%', resizeMode: 'cover' },
  productActions: { position: 'absolute', top: 6, right: 6, flexDirection: 'row', gap: 5 },
  actionButton: { width: 28, height: 28, borderRadius: 14, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  productName: { color: '#18152B', fontSize: 13, fontWeight: '900' },
  productMeta: { color: '#777185', fontSize: 11 },
  productPrice: { color: '#24113F', fontSize: 12, fontWeight: '900' },
  empty: { alignItems: 'center', padding: 34, gap: 8 },
  emptyHint: { color: '#9892A5', fontSize: 11 },
  muted: { color: '#777185', fontSize: 12 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8 },

  formScreen: { flex: 1, backgroundColor: '#F8F6FF' },
  formHeader: { minHeight: 66, paddingHorizontal: 14, paddingTop: 8, paddingBottom: 8, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#E8E2F4', flexDirection: 'row', alignItems: 'center', gap: 8 },
  brandMark: { width: 34, height: 34, borderRadius: 10, backgroundColor: '#F1E9FF', alignItems: 'center', justifyContent: 'center' },
  brandText: { color: purple, fontSize: 15, fontWeight: '900', letterSpacing: -0.4 },
  brandSub: { color: '#27213D', fontSize: 11, fontWeight: '800' },
  draftButton: { flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1, borderColor: purple, borderRadius: 20, paddingHorizontal: 9, paddingVertical: 7 },
  draftText: { color: purple, fontSize: 10, fontWeight: '900' },
  closeForm: { padding: 4 },
  formContent: { padding: 13, paddingBottom: 24, gap: 12 },
  formTitleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 2 },
  formTitle: { color: '#171329', fontSize: 21, fontWeight: '900' },
  stepText: { color: purple, fontSize: 11, fontWeight: '800' },
  sectionCard: { backgroundColor: '#fff', borderRadius: 17, padding: 13, borderWidth: 1, borderColor: '#E6DFF3', gap: 9, shadowColor: '#6B35C9', shadowOpacity: 0.06, shadowRadius: 8, elevation: 2 },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', gap: 9, marginBottom: 3 },
  stepCircle: { width: 31, height: 31, borderRadius: 16, backgroundColor: purple, alignItems: 'center', justifyContent: 'center' },
  stepNumber: { color: '#fff', fontWeight: '900', fontSize: 15 },
  sectionTitle: { color: '#171329', fontSize: 15, fontWeight: '900' },
  sectionSubtitle: { color: '#777185', fontSize: 10, marginTop: 2 },
  requiredBadge: { color: purple, backgroundColor: '#F0E7FF', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 12, fontSize: 9, fontWeight: '900' },
  fieldLabel: { color: '#211B35', fontSize: 12, fontWeight: '900' },
  required: { color: '#E04444' },
  photoColumns: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  photoLabel: { color: '#343047', fontSize: 10, fontWeight: '800', marginBottom: 6 },
  photoSizeHint: { color: '#5B13EC', backgroundColor: '#F1EAFF', fontSize: 9, lineHeight: 13, fontWeight: '800', paddingHorizontal: 5, paddingVertical: 4, borderRadius: 5, marginTop: -2, marginBottom: 7, overflow: 'hidden' },
  mainPhotoBox: { height: 128, borderWidth: 1, borderColor: '#CBB5FF', borderRadius: 11, overflow: 'hidden', backgroundColor: '#F8F5FF' },
  mainPhoto: { width: '100%', height: '100%', resizeMode: 'cover' },
  photoPlaceholder: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 5 },
  photoAction: { color: purple, fontSize: 10, fontWeight: '900' },
  mainTag: { position: 'absolute', top: 6, left: 6, backgroundColor: purple, borderRadius: 5, paddingHorizontal: 6, paddingVertical: 3 },
  mainTagText: { color: '#fff', fontSize: 8, fontWeight: '900' },
  additionalPhotoRow: { gap: 6, paddingRight: 2 },
  extraPhotoBox: { width: 65, height: 128, borderRadius: 9, overflow: 'hidden', backgroundColor: '#F1EFF5', borderWidth: 1, borderColor: '#E5E0ED' },
  extraPhoto: { width: '100%', height: '100%', resizeMode: 'cover' },
  photoRemove: { position: 'absolute', top: 4, right: 4, width: 21, height: 21, borderRadius: 11, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  addPhotoBox: { width: 70, height: 128, borderRadius: 9, borderWidth: 1, borderStyle: 'dashed', borderColor: '#B99AFF', backgroundColor: '#FBF9FF', alignItems: 'center', justifyContent: 'center', gap: 5 },
  addPhotoText: { color: purple, fontSize: 9, fontWeight: '900', textAlign: 'center' },
  input: { minHeight: 42, borderWidth: 1, borderColor: '#D8D2E5', borderRadius: 9, paddingHorizontal: 10, paddingVertical: 9, backgroundColor: '#fff', color: '#201B31', fontSize: 12 },
  fieldRow: { flexDirection: 'row', gap: 9 },
  readonlyField: { minHeight: 42, borderWidth: 1, borderColor: '#D8D2E5', borderRadius: 9, backgroundColor: '#FAF9FC', paddingHorizontal: 9, flexDirection: 'row', alignItems: 'center', gap: 6 },
  readonlyText: { color: '#343047', fontSize: 11, fontWeight: '800' },
  dropdownField: { minHeight: 42, borderWidth: 1, borderColor: '#D8D2E5', borderRadius: 9, backgroundColor: '#fff', paddingHorizontal: 9, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 5 },
  dropdownValue: { flex: 1, color: '#343047', fontSize: 10, fontWeight: '800' },
  dropdownOptions: { maxHeight: 180, borderWidth: 1, borderColor: '#E3DDEE', borderRadius: 9, backgroundColor: '#fff', marginTop: 4, overflow: 'hidden' },
  dropdownOption: { minHeight: 36, paddingHorizontal: 10, paddingVertical: 7, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#ECE8F2', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  dropdownOptionText: { color: '#504B60', fontSize: 11, fontWeight: '700' },
  descriptionInput: { minHeight: 76, textAlignVertical: 'top' },
  pricingTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  helperText: { color: '#777185', fontSize: 10, marginTop: -5, marginLeft: 27 },
  tierRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 6, marginTop: 4 },
  tierBadge: { color: purple, backgroundColor: '#F0E7FF', borderRadius: 7, paddingHorizontal: 7, paddingVertical: 8, fontSize: 9, fontWeight: '900', overflow: 'hidden' },
  tierField: { flex: 1, gap: 4 },
  tierLabel: { color: '#3B354C', fontSize: 9, fontWeight: '800' },
  tierInputWrap: { minHeight: 40, borderWidth: 1, borderColor: '#D8D2E5', borderRadius: 8, flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', overflow: 'hidden' },
  tierInput: { minHeight: 40, borderWidth: 1, borderColor: '#D8D2E5', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 7, backgroundColor: '#fff', color: '#201B31', fontSize: 11, flex: 1 },
  piecesSuffix: { color: '#504B60', backgroundColor: '#F1EFF6', paddingHorizontal: 7, paddingVertical: 11, fontSize: 9 },
  removeTier: { width: 30, height: 40, borderRadius: 8, borderWidth: 1, borderColor: '#E5E0ED', alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff' },
  addTierButton: { minHeight: 48, borderWidth: 1, borderStyle: 'dashed', borderColor: '#B99AFF', borderRadius: 10, backgroundColor: '#FBF9FF', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, flexWrap: 'wrap', padding: 7 },
  addTierText: { color: purple, fontSize: 11, fontWeight: '900' },
  sizeHeading: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  sizeOptions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  sizeChip: { minWidth: 58, minHeight: 40, paddingHorizontal: 10, borderRadius: 10, borderWidth: 1, borderColor: '#E2DDED', backgroundColor: '#FAF9FD', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  sizeChipActive: { borderColor: purple, backgroundColor: '#F2EAFF' },
  sizeChipText: { color: '#383348', fontSize: 12, fontWeight: '800' },
  sizeChipTextActive: { color: purple, fontSize: 12, fontWeight: '900' },
  customSizeRow: { flexDirection: 'row', gap: 8, marginTop: 4 },
  customSizeInput: { flex: 1 },
  addCustomSizeButton: { minWidth: 72, borderRadius: 9, backgroundColor: purple, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 3, paddingHorizontal: 10 },
  addCustomSizeText: { color: '#fff', fontSize: 11, fontWeight: '900' },
  attributeRow: { borderWidth: 1, borderColor: '#ECE7F4', borderRadius: 10, padding: 9, gap: 8, backgroundColor: '#FCFBFF' },
  attributeHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  attributeFields: { flexDirection: 'row', gap: 8 },
  attributeField: { flex: 1, gap: 5 },
  tierLimit: { color: '#777185', fontSize: 9 },
  deliveryTierCard: { borderWidth: 1, borderColor: '#ECE7F4', borderRadius: 10, padding: 9, gap: 8, backgroundColor: '#FCFBFF' },
  negotiableToggle: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingVertical: 3 },
  deliveryNegotiableText: { color: '#504B60', fontSize: 10, fontWeight: '700' },
  a1UploadBlock: { gap: 8, marginTop: 4 },
  a1HeaderActions: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  a1RemoveButton: { flexDirection: 'row', alignItems: 'center', gap: 2, paddingHorizontal: 5, paddingVertical: 3 },
  a1RemoveText: { color: '#B42318', fontSize: 9, fontWeight: '800' },
  a1HeroUpload: { width: '100%', aspectRatio: 1, minHeight: 130, borderWidth: 1, borderColor: '#B99AFF', borderStyle: 'dashed', borderRadius: 12, backgroundColor: '#FBF9FF', overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  a1HeroPreview: { width: '100%', height: '100%' },
  a1UploadPlaceholder: { alignItems: 'center', justifyContent: 'center', gap: 5 },
  a1SizeHint: { color: '#777185', fontSize: 9 },
  a1ImageEdit: { position: 'absolute', right: 8, bottom: 8, backgroundColor: 'rgba(25,18,45,0.78)', borderRadius: 16, paddingHorizontal: 9, paddingVertical: 6, flexDirection: 'row', alignItems: 'center', gap: 4 },
  a1ImageEditText: { color: '#fff', fontSize: 9, fontWeight: '900' },
  a1TileEditor: { borderWidth: 1, borderColor: '#ECE7F4', borderRadius: 11, padding: 10, gap: 7, backgroundColor: '#FCFBFF' },
  a1TileSize: { color: '#777185', fontSize: 9, fontWeight: '800' },
  a1TileUpload: { width: '100%', aspectRatio: 3 / 2, minHeight: 105, borderWidth: 1, borderStyle: 'dashed', borderColor: '#C9B4F4', borderRadius: 9, backgroundColor: '#F8F5FF', overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  a1TilePreview: { width: '100%', height: '100%' },
  a1TilePlaceholder: { alignItems: 'center', justifyContent: 'center', gap: 5 },
  a1AddPhotoButton: { minHeight: 42, borderWidth: 1, borderStyle: 'dashed', borderColor: '#B99AFF', borderRadius: 10, backgroundColor: '#FBF9FF', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 },
  a1AddPhotoText: { color: purple, fontSize: 11, fontWeight: '900' },
  formFooter: { minHeight: 65, flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 13, paddingBottom: 8, paddingTop: 7, borderTopWidth: 1, borderTopColor: '#E6E0EF', backgroundColor: '#fff' },
  backButton: { flex: 0.8, height: 44, borderWidth: 1, borderColor: purple, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  backButtonText: { color: '#211B35', fontSize: 13, fontWeight: '900' },
  saveButton: { flex: 1.2, height: 44, borderRadius: 23, backgroundColor: purple, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 },
  saveButtonText: { color: '#fff', fontSize: 13, fontWeight: '900' },
});
