import { ui } from '@/theme/ui';
import { ListSkeleton } from '@/components/Skeleton';
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, Image, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as SecureStore from 'expo-secure-store';
import * as ImagePicker from 'expo-image-picker';
import { useFocusEffect, useRouter } from 'expo-router';
import { apiGet, apiPost, apiRequest, API_BASE_URL } from '@/services/api';
import { AppHeader } from '@/components/layout/AppHeader';
import { AppBottomNav } from '@/components/navigation/AppBottomNav';
import { SafeAreaView } from 'react-native-safe-area-context';

type Upload = { url: string };
type FabricItem = {
  id: string; name: string; itemType: string; description?: string | null;
  moq?: number | null; gsm?: number | null; material?: string | null; unitPrice?: number | string | null; maxUnitPrice?: number | string | null;
  currency?: string; imageUrl?: string | null; images?: { id: string; imageUrl: string; sortOrder: number }[];
  colors?: string | null; fabricDetails?: Record<string, any> | null; productDetails?: Record<string, any> | null; priceTiers?: { minQuantity: number; unitPrice: number | string }[];
  offer?: { discountType: 'PERCENTAGE' | 'FIXED'; discountValue: number | string; startsAt: string; endsAt: string; minQuantity?: number | null; message?: string | null; isActive: boolean } | null;
};
const PURPLE = ui.accent;
const FABRIC_CATEGORIES = ['Cotton', 'Polyester', 'Linen', 'Denim', 'Rayon / Viscose', 'Silk', 'Wool', 'Blended Fabric', 'Knitted Fabric', 'Woven Fabric', 'Non-woven Fabric', 'Fleece', 'Terry', 'Rib', 'Nylon', 'Spandex / Elastane', 'Other'];
const CONSTRUCTIONS = ['Knitted', 'Woven', 'Non-woven'];
const FABRIC_COLORS = [{name:'Black',hex:'#171717'},{name:'White',hex:'#FFFFFF'},{name:'Red',hex:'#E53935'},{name:'Blue',hex:'#2563EB'},{name:'Navy',hex:'#172554'},{name:'Green',hex:'#16A34A'},{name:'Yellow',hex:'#FACC15'},{name:'Pink',hex:'#EC4899'},{name:'Purple',hex:'#9333EA'},{name:'Orange',hex:'#F97316'},{name:'Brown',hex:'#8B5E3C'},{name:'Grey',hex:'#9CA3AF'},{name:'Beige',hex:'#D6C2A1'},{name:'Maroon',hex:'#7F1D1D'},{name:'Cream',hex:'#FFF1D6'},{name:'Teal',hex:'#0D9488'}];
const imageUrl = (url?: string | null) => !url ? '' : url.startsWith('data:') || /^https?:\/\//i.test(url) ? url : `${API_BASE_URL.replace(/\/api\/?$/, '')}${url.startsWith('/') ? '' : '/'}${url}`;
const localDateInput = (value?: string) => { const date = value ? new Date(value) : new Date(); return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`; };
const blank = () => ({
  name: '', category: '', customCategory: '', description: '', composition: '', construction: '', gsm: '',
  width: '', yarnCount: '', weaveKnitType: '', stretchability: 'Non-stretch', finish: '', pattern: '',
  price: '', maxPrice: '', currency: 'INR', priceUnit: 'Meter', moq: '', bulkPricing: '',
  sampleAvailable: false, samplePrice: '', leadTime: '', stockType: 'READY_STOCK', availableQuantity: '',
  colours: '', customization: false, customDyeing: false, customPrinting: false, privateLabel: false, notes: '',
  offerEnabled: false, offerDiscountType: 'PERCENTAGE', offerDiscountValue: '', offerStartDate: localDateInput(), offerEndDate: '', offerMinQuantity: '', offerMessage: '',
});
type FormState = ReturnType<typeof blank>;
type FabricPriceTier = { minQuantity: string; unitPrice: string; priceUnit: 'Meter' | 'Kg' | 'Yard' };
type FabricAttribute = { name: string; value: string };
type FabricDeliveryTier = { minQuantity: string; leadTimeDays: string; negotiable: boolean };
type FabricA1Tile = { key: string; image: string | null };
const A1_MAX_IMAGES = 20;
const a1PhotoSpec = (position: number) => position % 3 === 0
  ? { aspect: [1, 1] as [number, number], size: '1200 × 1200 px', layout: 'Full width' }
  : { aspect: [3, 2] as [number, number], size: '600 × 400 px', layout: 'Half width' };
const newA1Tile = (): FabricA1Tile => ({ key: `a1-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, image: null });
const newFabricAttribute = (): FabricAttribute => ({ name: '', value: '' });
const newFabricDeliveryTier = (): FabricDeliveryTier => ({ minQuantity: '', leadTimeDays: '', negotiable: false });
const newPriceTier = (): FabricPriceTier => ({ minQuantity: '', unitPrice: '', priceUnit: 'Meter' });

export default function SupplierFabricProductsPortfolioScreen() {
  const router = useRouter();
  const [orgId, setOrgId] = useState('');
  const [items, setItems] = useState<FabricItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState<FabricItem | null>(null);
  const [form, setForm] = useState<FormState>(blank);
  const [photos, setPhotos] = useState<string[]>([]);
  const [categoryOpen, setCategoryOpen] = useState(false);
  const [priceTiers, setPriceTiers] = useState<FabricPriceTier[]>([newPriceTier(), newPriceTier()]);
  const [unitDropdown, setUnitDropdown] = useState<number | null>(null);
  const [customColor, setCustomColor] = useState('');
  const [attributes, setAttributes] = useState<FabricAttribute[]>([newFabricAttribute()]);
  const [deliveryDestination, setDeliveryDestination] = useState('IN');
  const [deliveryTiers, setDeliveryTiers] = useState<FabricDeliveryTier[]>([newFabricDeliveryTier()]);
  const [a1HeroImage, setA1HeroImage] = useState<string | null>(null);
  const [a1Tiles, setA1Tiles] = useState<FabricA1Tile[]>([]);
  const set = (key: keyof FormState, value: any) => setForm(old => ({ ...old, [key]: value }));

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const raw = await SecureStore.getItemAsync('sg_membership');
      if (!raw) throw new Error('Supplier session not found. Please sign in again.');
      const membership = JSON.parse(raw);
      const id = membership.organizationId || membership.organization?.id;
      if (!id || membership.role !== 'SUPPLIER') throw new Error('An active supplier account is required.');
      setOrgId(id);
      const rows = await apiGet<FabricItem[]>(`/catalog-items?organizationId=${encodeURIComponent(id)}&businessCategory=Fabrics`);
      setItems(Array.isArray(rows) ? rows : []);
    } catch (e) { Alert.alert('Unable to load fabric products', e instanceof Error ? e.message : 'Please try again.'); }
    finally { setLoading(false); }
  }, []);
  useFocusEffect(useCallback(() => { void load(); return undefined; }, [load]));

  const openNew = () => { setEditing(null); setForm(blank()); setPhotos([]); setPriceTiers([newPriceTier(), newPriceTier()]); setCategoryOpen(false); setUnitDropdown(null); setCustomColor(''); setAttributes([newFabricAttribute()]); setDeliveryDestination('IN'); setDeliveryTiers([newFabricDeliveryTier()]); setA1HeroImage(null); setA1Tiles([]); setModal(true); };
  const openEdit = (item: FabricItem) => {
    const d = item.fabricDetails || {};
    setEditing(item);
    setForm({
      ...blank(), name: item.name || '', category: item.itemType || '', description: item.description || '',
      composition: d.composition || item.material || '', construction: d.construction || '',
      gsm: String(d.gsm ?? item.gsm ?? ''), width: d.width || '', yarnCount: d.yarnCount || '',
      weaveKnitType: d.weaveKnitType || '', stretchability: d.stretchability || 'Non-stretch',
      finish: d.finish || '', pattern: d.pattern || '', price: String(item.unitPrice ?? ''),
      maxPrice: String(item.maxUnitPrice ?? item.unitPrice ?? ''), currency: item.currency || 'INR',
      priceUnit: d.priceUnit || 'Meter', moq: String(item.moq ?? ''), bulkPricing: (d.bulkPricing || item.priceTiers || []).map((x: any) => `${x.minQuantity}:${x.unitPrice}`).join(', '),
      sampleAvailable: !!d.sampleAvailable, samplePrice: String(d.samplePrice ?? ''), leadTime: d.leadTime || '',
      stockType: d.stockType || 'READY_STOCK', availableQuantity: String(d.availableQuantity ?? ''),
      colours: (d.colours || (item.colors || '').split(',').filter(Boolean)).join(', '),
      customization: !!d.customization, customDyeing: !!d.customDyeing, customPrinting: !!d.customPrinting,
      privateLabel: !!d.privateLabel, notes: d.notes || '',
      offerEnabled: Boolean(item.offer), offerDiscountType: item.offer?.discountType || 'PERCENTAGE', offerDiscountValue: item.offer ? String(item.offer.discountValue) : '',
      offerStartDate: item.offer?.startsAt ? localDateInput(item.offer.startsAt) : localDateInput(),
      offerEndDate: item.offer?.endsAt ? localDateInput(item.offer.endsAt) : '', offerMinQuantity: item.offer?.minQuantity ? String(item.offer.minQuantity) : '', offerMessage: item.offer?.message || '',
    });
    const savedTiers = (item.priceTiers || []).map((tier: any) => ({
      minQuantity: String(tier.minQuantity ?? ''), unitPrice: String(tier.unitPrice ?? ''),
      priceUnit: (d.bulkPricing || []).find((x: any) => Number(x.minQuantity) === Number(tier.minQuantity))?.priceUnit || d.priceUnit || 'Meter',
    }));
    setPriceTiers(savedTiers.length ? savedTiers : [newPriceTier(), newPriceTier()]);
    setCustomColor('');
    const savedAttributes = Array.isArray(d.additionalAttributes) ? d.additionalAttributes : [];
    setAttributes(savedAttributes.length ? savedAttributes.map((attribute: any) => ({ name: String(attribute.name || ''), value: String(attribute.value || '') })) : [newFabricAttribute()]);
    const savedDelivery = item.fabricDetails?.deliveryTerms || item.fabricDetails?.productDetails?.deliveryTerms || {};
    setDeliveryDestination(typeof savedDelivery.destination === 'string' ? savedDelivery.destination : 'IN');
    const savedDeliveryTiers = Array.isArray(savedDelivery.tiers) ? savedDelivery.tiers.map((tier: any) => ({ minQuantity: String(tier.minQuantity ?? ''), leadTimeDays: String(tier.leadTimeDays ?? ''), negotiable: Boolean(tier.negotiable) })) : [];
    setDeliveryTiers(savedDeliveryTiers.length ? savedDeliveryTiers : [newFabricDeliveryTier()]);
    const savedA1 = item.productDetails?.a1Content || {};
    setA1HeroImage(typeof savedA1.heroImageUrl === 'string' ? savedA1.heroImageUrl : null);
    const savedA1Tiles = Array.isArray(savedA1.tiles) ? savedA1.tiles : [];
    setA1Tiles(savedA1Tiles.filter((tile: any) => typeof tile?.imageUrl === 'string').slice(0, A1_MAX_IMAGES - 1).map((tile: any, index: number) => ({ key: typeof tile.key === 'string' ? tile.key : `a1-saved-${index}`, image: tile.imageUrl })));
    setPhotos([...(item.imageUrl ? [item.imageUrl] : []), ...(item.images || []).sort((a,b) => a.sortOrder-b.sortOrder).map(x => x.imageUrl)].filter(Boolean));
    setCategoryOpen(false);
    setUnitDropdown(null);
    setModal(true);
  };

  const selectedColors = form.colours.split(',').map(value => value.trim()).filter(Boolean);
  const toggleColor = (color: string) => set('colours', selectedColors.includes(color) ? selectedColors.filter(value => value !== color).join(', ') : [...selectedColors, color].join(', '));
  const addCustomColor = () => {
    const value = customColor.trim();
    if (!value) return;
    if (selectedColors.some(color => color.toLowerCase() === value.toLowerCase())) { Alert.alert('Already added', 'This color is already selected.'); return; }
    set('colours', [...selectedColors, value].join(', ')); setCustomColor('');
  };

  const pickPhotos = async () => {
    if (photos.length >= 8) { Alert.alert('Photo limit', 'You can upload up to 8 product images.'); return; }
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) { Alert.alert('Permission required', 'Allow photo library access to select fabric photos.'); return; }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'], allowsEditing: false, quality: 0.82, base64: true,
      allowsMultipleSelection: true, selectionLimit: 8 - photos.length,
    });
    if (!result.canceled) {
      const selected = result.assets.filter(a => !!a.base64).map(a => `data:${a.mimeType || 'image/jpeg'};base64,${a.base64}`);
      setPhotos(old => [...old, ...selected].slice(0, 8));
    }
  };
  const pickMainPhoto = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) { Alert.alert('Permission required', 'Allow photo library access to choose the main fabric photo.'); return; }
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.88, base64: true });
    const asset = !result.canceled ? result.assets[0] : null;
    if (!asset?.base64) return;
    const mainPhoto = `data:${asset.mimeType || 'image/jpeg'};base64,${asset.base64}`;
    setPhotos(current => [mainPhoto, ...current.slice(1)]);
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

  const save = async () => {
    const category = form.category === 'Other' ? form.customCategory.trim() : form.category;
    if (photos.length === 0) { Alert.alert('Product images required', 'Upload at least one fabric product image.'); return; }
    if (form.name.trim().length < 2 || category.length < 2 || !form.description.trim()) { Alert.alert('Required fields', 'Enter product name, select a fabric category and add a product description.'); return; }
    if (priceTiers.length === 0 || priceTiers.some(tier => !tier.minQuantity.trim() || !tier.unitPrice.trim())) { Alert.alert('Pricing required', 'Complete the minimum quantity and price for every pricing tier.'); return; }
    const tiers = priceTiers.map(tier => ({ minQuantity: Number(tier.minQuantity), unitPrice: Number(tier.unitPrice) }));
    if (tiers.some(tier => !Number.isInteger(tier.minQuantity) || tier.minQuantity <= 0 || !Number.isFinite(tier.unitPrice) || tier.unitPrice <= 0)) { Alert.alert('Invalid pricing', 'Enter a valid positive quantity and unit price in every tier.'); return; }
    if (tiers.some((tier, index) => index > 0 && tier.minQuantity <= tiers[index - 1].minQuantity)) { Alert.alert('Bulk pricing order', 'Each next tier must have a higher minimum quantity than the previous tier.'); return; }
    if (form.gsm.trim() && (!Number.isInteger(Number(form.gsm)) || Number(form.gsm) <= 0 || Number(form.gsm) > 2000)) { Alert.alert('Invalid GSM', 'Enter a whole-number GSM between 1 and 2000.'); return; }
    if (form.sampleAvailable && form.samplePrice.trim() && (!Number.isFinite(Number(form.samplePrice)) || Number(form.samplePrice) <= 0)) { Alert.alert('Invalid sample price', 'Enter a valid sample price or leave it blank.'); return; }
    if (form.availableQuantity.trim() && (!Number.isFinite(Number(form.availableQuantity)) || Number(form.availableQuantity) <= 0)) { Alert.alert('Invalid available quantity', 'Enter a quantity greater than zero or leave it blank.'); return; }
    const enteredDeliveryTiers = deliveryTiers.filter(tier => tier.minQuantity.trim() || tier.leadTimeDays.trim() || tier.negotiable);
    if (enteredDeliveryTiers.some(tier => !tier.minQuantity.trim() || (!tier.negotiable && !tier.leadTimeDays.trim()))) { Alert.alert('Incomplete delivery tier', 'Enter both minimum quantity and lead time, or mark the lead time as negotiable.'); return; }
    const normalizedDeliveryTiers = enteredDeliveryTiers.map(tier => ({ minQuantity: Number(tier.minQuantity), ...(tier.negotiable ? { negotiable: true } : { leadTimeDays: Number(tier.leadTimeDays) }) }));
    if (normalizedDeliveryTiers.some(tier => !Number.isInteger(tier.minQuantity) || tier.minQuantity <= 0 || ('leadTimeDays' in tier && (!Number.isInteger(tier.leadTimeDays) || tier.leadTimeDays <= 0)))) { Alert.alert('Invalid delivery details', 'Minimum quantities and lead-time days must be positive whole numbers.'); return; }
    if (normalizedDeliveryTiers.some((tier, index) => index > 0 && tier.minQuantity <= normalizedDeliveryTiers[index - 1].minQuantity)) { Alert.alert('Check delivery quantities', 'Each next delivery tier must have a higher minimum quantity.'); return; }
    if (!/^[A-Za-z]{2,3}$/.test(deliveryDestination.trim())) { Alert.alert('Invalid country code', 'Enter a valid 2- or 3-letter country code, such as IN.'); return; }
    if (form.offerEnabled) {
      const discount = Number(form.offerDiscountValue);
      const start = new Date(`${form.offerStartDate}T00:00:00.000Z`); const end = new Date(`${form.offerEndDate}T23:59:59.999Z`);
      if (!Number.isFinite(discount) || discount <= 0 || (form.offerDiscountType === 'PERCENTAGE' && discount >= 100)) { Alert.alert('Invalid offer discount', 'Enter a valid discount value. Percentage discount must be less than 100%.'); return; }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(form.offerStartDate) || !/^\d{4}-\d{2}-\d{2}$/.test(form.offerEndDate) || Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) { Alert.alert('Invalid offer dates', 'Enter valid dates and make sure the end date is after the start date.'); return; }
      if (form.offerMinQuantity.trim() && (!Number.isInteger(Number(form.offerMinQuantity)) || Number(form.offerMinQuantity) <= 0)) { Alert.alert('Invalid offer MOQ', 'Enter a positive whole-number quantity or leave it blank.'); return; }
    }
    const a1TileDrafts = a1Tiles.filter(tile => Boolean(tile.image));
    if (a1Tiles.some(tile => !tile.image)) { Alert.alert('A1 photo missing', 'Upload a photo in every added A1 slot or remove the empty slot.'); return; }
    const hasA1Content = Boolean(a1HeroImage || a1TileDrafts.length);
    if (hasA1Content && !a1HeroImage) { Alert.alert('A1 banner required', 'Upload the main A1 banner image before saving A1 photos.'); return; }
    setBusy(true);
    try {
      const uploaded: string[] = [];
      for (let i = 0; i < photos.length; i++) {
        const photo = photos[i];
        if (photo.startsWith('data:')) {
          const result = await apiPost<Upload>('/upload', { filename: `fabric-${Date.now()}-${i + 1}.jpg`, data: photo, label: 'PRODUCT_PORTFOLIO' });
          if (!result.url) throw new Error('An image upload did not return a URL.');
          uploaded.push(result.url.startsWith('/') ? imageUrl(result.url) : result.url);
        } else uploaded.push(imageUrl(photo));
      }
      const uploadA1Photo = async (uri: string, suffix: string) => {
        if (!uri.startsWith('data:')) return imageUrl(uri);
        const result = await apiPost<Upload>('/upload', { filename: `fabric-a1-${Date.now()}-${suffix}.jpg`, data: uri, label: 'PRODUCT_PORTFOLIO' });
        if (!result.url) throw new Error('A1 image upload did not return a file URL.');
        return imageUrl(result.url);
      };
      let a1HeroImageUrl: string | null = null;
      if (hasA1Content && a1HeroImage) a1HeroImageUrl = await uploadA1Photo(a1HeroImage, 'hero');
      const a1UploadedTiles: { key: string; imageUrl: string }[] = [];
      for (const tile of a1TileDrafts) {
        if (!tile.image) continue;
        const image = await uploadA1Photo(tile.image, tile.key);
        a1UploadedTiles.push({ key: tile.key, imageUrl: image });
      }
      const a1Content = hasA1Content ? { heroImageUrl: a1HeroImageUrl, tiles: a1UploadedTiles } : null;
      const details = {
        composition: form.composition.trim(), construction: form.construction, gsm: form.gsm.trim() ? Number(form.gsm) : null,
        width: form.width.trim(), yarnCount: form.yarnCount.trim(), weaveKnitType: form.weaveKnitType.trim(),
        stretchability: form.stretchability, finish: form.finish.trim(), pattern: form.pattern.trim(),
        priceUnit: priceTiers[0]?.priceUnit || 'Meter', bulkPricing: priceTiers.map(tier => ({ minQuantity: Number(tier.minQuantity), unitPrice: Number(tier.unitPrice), priceUnit: tier.priceUnit })), sampleAvailable: form.sampleAvailable,
        samplePrice: form.samplePrice.trim() ? Number(form.samplePrice) : null, leadTime: form.leadTime.trim(),
        stockType: form.stockType, availableQuantity: form.availableQuantity.trim() ? Number(form.availableQuantity) : null,
        colours: form.colours.split(',').map(x => x.trim()).filter(Boolean),
        customization: form.customization, customDyeing: form.customDyeing, customPrinting: form.customPrinting,
        privateLabel: form.privateLabel, notes: form.notes.trim(),
        additionalAttributes: attributes.filter(attribute => attribute.name.trim() && attribute.value.trim()).map(attribute => ({ name: attribute.name.trim(), value: attribute.value.trim() })),
        deliveryTerms: {
          destination: deliveryDestination.trim().toUpperCase(),
          tiers: normalizedDeliveryTiers,
        },
      };
      const payload = {
        name: form.name.trim(), itemType: category, businessCategory: 'Fabrics',
        description: form.description.trim(), moq: tiers[0].minQuantity, unitPrice: Math.min(...tiers.map(tier => tier.unitPrice)),
        maxUnitPrice: Math.max(...tiers.map(tier => tier.unitPrice)), currency: form.currency,
        material: form.composition.trim() || undefined, gsm: form.gsm.trim() ? Number(form.gsm) : undefined,
        colors: details.colours, imageUrl: uploaded[0], additionalImageUrls: uploaded.slice(1),
        customization: form.customization || form.customDyeing || form.customPrinting || form.privateLabel,
        priceTiers: tiers,
        offer: form.offerEnabled ? { discountType: form.offerDiscountType as 'PERCENTAGE'|'FIXED', discountValue: Number(form.offerDiscountValue), startsAt: new Date(`${form.offerStartDate}T00:00:00`).toISOString(), endsAt: new Date(`${form.offerEndDate}T23:59:59.999`).toISOString(), ...(form.offerMinQuantity.trim() ? { minQuantity: Number(form.offerMinQuantity) } : {}), ...(form.offerMessage.trim() ? { message: form.offerMessage.trim() } : {}), isActive: true } : null,
        fabricDetails: details,
        productDetails: { ...(editing?.productDetails || {}), deliveryTerms: details.deliveryTerms, a1Content },
      };
      if (editing) await apiRequest(`/catalog-items/${encodeURIComponent(editing.id)}`, { method: 'PATCH', body: payload });
      else await apiPost('/catalog-items', { organizationId: orgId, ...payload });
      setModal(false); setEditing(null); setForm(blank()); setPhotos([]); setPriceTiers([newPriceTier(), newPriceTier()]); setA1HeroImage(null); setA1Tiles([]); await load();
      Alert.alert('Saved', editing ? 'Fabric product updated successfully.' : 'Fabric product added successfully.');
    } catch (e) { Alert.alert('Unable to save fabric product', e instanceof Error ? e.message : 'Please try again.'); }
    finally { setBusy(false); }
  };

  const remove = (item: FabricItem) => Alert.alert('Remove fabric product?', `Remove ${item.name} from your portfolio?`, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Remove', style: 'destructive', onPress: async () => {
      setBusy(true); try { await apiRequest(`/catalog-items/${encodeURIComponent(item.id)}`, { method: 'DELETE' }); setItems(old => old.filter(x => x.id !== item.id)); }
      catch (e) { Alert.alert('Delete failed', e instanceof Error ? e.message : 'Please try again.'); } finally { setBusy(false); }
    } },
  ]);

  const field = (label: string, key: keyof FormState, placeholder: string, opts: { numeric?: boolean; multiline?: boolean } = {}) => (
    <View style={s.field}><Text style={s.label}>{label}</Text><TextInput value={String(form[key] ?? '')} onChangeText={v => set(key, v)} placeholder={placeholder}
      keyboardType={opts.numeric ? 'decimal-pad' : 'default'} multiline={opts.multiline}
      style={[s.input, opts.multiline && { minHeight: 76, textAlignVertical: 'top' }]} /></View>
  );
  const choice = (label: string, key: keyof FormState, values: string[]) => (
    <View style={s.field}><Text style={s.label}>{label}</Text><View style={s.choices}>{values.map(value =>
      <Pressable key={value} onPress={() => set(key, value)} style={[s.choice, form[key] === value && s.choiceActive]}>
        <Text style={[s.choiceText, form[key] === value && s.choiceTextActive]}>{value === 'READY_STOCK' ? 'Ready Stock' : value === 'MADE_TO_ORDER' ? 'Made to Order' : value}</Text>
      </Pressable>)}</View></View>
  );
  const toggle = (label: string, key: keyof FormState) => (
    <Pressable onPress={() => set(key, !form[key])} style={s.toggle}><MaterialCommunityIcons name={form[key] ? 'checkbox-marked' : 'checkbox-blank-outline'} size={21} color={form[key] ? PURPLE : '#98A2B3'}/><Text style={s.toggleText}>{label}</Text></Pressable>
  );

  return <View style={s.screen}>
    <AppHeader role="SUPPLIER" title="Fabrics Products & Portfolio" activeSection="profile" showLogo />
    {loading ? <View style={s.content}><ListSkeleton count={3} variant="stacked" /></View> :
      <ScrollView contentContainerStyle={s.content}>
        <Pressable style={s.add} onPress={openNew} disabled={busy}><MaterialCommunityIcons name="plus" size={18} color="#fff"/><Text style={s.addText}>Add Fabric Product</Text></Pressable>
        <Text style={s.hint}>Showcase each fabric separately with its own images, specifications, pricing and availability.</Text>
        {items.map(item => <Pressable key={item.id} style={s.card} onPress={() => openEdit(item)} disabled={busy}>
          <Image source={{ uri: imageUrl(item.imageUrl || item.images?.[0]?.imageUrl) }} style={s.cardImage}/>
          <View style={{ flex: 1, gap: 4 }}><Text style={s.cardName}>{item.name}</Text><Text style={s.muted}>{item.itemType}</Text>
            <Text style={s.price}>{item.currency || 'INR'} {Number(item.unitPrice || 0).toLocaleString('en-IN')} / {(item.fabricDetails?.priceUnit || 'Meter')}</Text>
            <Text style={s.muted}>MOQ: {item.moq || '—'} · {item.fabricDetails?.construction || 'Fabric'}</Text></View>
          <View style={s.cardActions}>
            <Pressable onPress={() => openEdit(item)} hitSlop={10} accessibilityRole="button" accessibilityLabel={`Edit ${item.name}`}><MaterialCommunityIcons name="pencil-outline" size={19} color={PURPLE}/></Pressable>
            <Pressable onPress={() => remove(item)} hitSlop={10} accessibilityRole="button" accessibilityLabel={`Delete ${item.name}`}><MaterialCommunityIcons name="delete-outline" size={21} color="#B42318"/></Pressable>
          </View>
        </Pressable>)}
        {!items.length && <View style={s.empty}><MaterialCommunityIcons name="image-multiple-outline" size={38} color="#A7A0B5"/><Text style={s.emptyTitle}>No fabric products yet</Text><Text style={s.muted}>Add your first fabric product to build your portfolio.</Text></View>}
      </ScrollView>}
    <AppBottomNav role="SUPPLIER" activeSection="profile" onNavigate={section => {
      if (section === 'home') router.replace('/workspace?role=SUPPLIER' as any);
      else router.push({ pathname: '/supplier/[section]', params: { section: section === 'profile' ? 'business-profile' : section } } as any);
    }}/>
    <Modal visible={modal} animationType="slide" presentationStyle="fullScreen" onRequestClose={() => setModal(false)}>
      <SafeAreaView style={s.formScreen} edges={['top', 'bottom']}>
        <View style={s.formHeader}>
          <View style={s.brandMark}><MaterialCommunityIcons name="hanger" size={20} color={PURPLE}/></View>
          <View style={{ flex: 1 }}><Text style={s.brandText}>STITCHGRID</Text><Text style={s.brandSub}>{editing ? 'Edit Fabric Product' : 'Add New Product'}</Text></View>
          <Pressable onPress={() => setModal(false)} style={s.closeForm}><MaterialCommunityIcons name="close" size={24} color="#1B1730"/></Pressable>
        </View>
        <ScrollView contentContainerStyle={s.formContent} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <View style={s.formTitleRow}><Text style={s.formTitle}>{editing ? 'Edit Fabric Product' : 'Add New Product'}</Text><Text style={s.stepText}>Step 1 of 2</Text></View>

          <View style={s.sectionCard}>
            <View style={s.sectionHeading}><View style={s.stepCircle}><Text style={s.stepNumber}>1</Text></View><View style={{ flex: 1 }}><Text style={s.sectionTitle}>Basic Product Information</Text><Text style={s.sectionSubtitle}>Add the essential details about your fabric product.</Text></View><Text style={s.requiredBadge}>Required</Text></View>
            <Text style={s.fieldLabel}>Product Photos <Text style={s.required}>*</Text></Text>
            <View style={s.photoColumns}>
              <View style={{ flex: 1 }}>
                <Text style={s.photoLabel}>Main Photo (Cover Image) <Text style={s.required}>*</Text></Text>
                <Text style={s.photoSizeHint}>Size: 1200 × 1200 px  •  1:1 square</Text>
                <Pressable style={s.mainPhotoBox} onPress={() => void pickMainPhoto()}>
                  {photos[0] ? <Image source={{ uri: imageUrl(photos[0]) }} style={s.mainPhoto}/> : <View style={s.photoPlaceholder}><MaterialCommunityIcons name="camera-plus-outline" size={28} color={PURPLE}/><Text style={s.photoAction}>Choose Main Photo</Text></View>}
                  {!!photos[0] && <View style={s.mainTag}><Text style={s.mainTagText}>MAIN</Text></View>}
                </Pressable>
              </View>
              <View style={{ flex: 1.25 }}>
                <Text style={s.photoLabel}>Additional Photos (Up to 7)</Text>
                <Text style={s.photoSizeHint}>Size: 1200 × 1200 px  •  1:1 square</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.additionalPhotoRow}>
                  {photos.slice(1).map((uri, index) => <View key={index} style={s.extraPhotoBox}><Image source={{ uri: imageUrl(uri) }} style={s.extraPhoto}/><Pressable style={s.photoRemove} onPress={() => setPhotos(current => current.filter((_, i) => i !== index + 1))}><MaterialCommunityIcons name="delete-outline" size={14} color="#344054"/></Pressable></View>)}
                  {photos.length < 8 && <Pressable style={s.addPhotoBox} onPress={() => void pickPhotos()}><MaterialCommunityIcons name="plus-circle-outline" size={22} color={PURPLE}/><Text style={s.addPhotoText}>Add Photos</Text></Pressable>}
                </ScrollView>
              </View>
            </View>
            {field('Product / Fabric Name *', 'name', 'e.g. Premium Cotton Single Jersey')}
            <View style={s.fieldRow}>
              <View style={{ flex: 1 }}>
                <Text style={s.fieldLabel}>Category <Text style={s.required}>*</Text></Text>
                <View style={s.readonlyField}><MaterialCommunityIcons name="tag-outline" size={17} color={PURPLE}/><Text style={s.readonlyText}>Fabrics</Text></View>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={s.fieldLabel}>Subcategory <Text style={s.required}>*</Text></Text>
                <Pressable style={s.dropdownField} onPress={() => setCategoryOpen(value => !value)}>
                  <Text numberOfLines={1} style={[s.dropdownValue, !form.category && { color: '#9892A5' }]}>{form.category || 'Select fabric category'}</Text>
                  <MaterialCommunityIcons name={categoryOpen ? 'chevron-up' : 'chevron-down'} size={19} color="#625B72"/>
                </Pressable>
                {categoryOpen && <View style={s.dropdownOptions}>{FABRIC_CATEGORIES.map(option => <Pressable key={option} style={s.dropdownOption} onPress={() => { set('category', option); setCategoryOpen(false); }}><Text style={[s.dropdownOptionText, form.category === option && { color: PURPLE, fontWeight: '900' }]}>{option}</Text>{form.category === option && <MaterialCommunityIcons name="check" size={17} color={PURPLE}/>}</Pressable>)}</View>}
              </View>
            </View>
            {form.category === 'Other' && field('Custom Fabric Category *', 'customCategory', 'Enter fabric category')}
            {field('Description *', 'description', 'Describe the fabric, material, finish and intended use...', { multiline: true })}
          </View>

          <View style={s.sectionCard}>
            <View style={s.sectionHeading}><View style={s.stepCircle}><Text style={s.stepNumber}>2</Text></View><View style={{ flex: 1 }}><Text style={s.sectionTitle}>Pricing & Bulk Orders</Text><Text style={s.sectionSubtitle}>Set quantity-based pricing for your fabric product.</Text></View><Text style={s.requiredBadge}>Required</Text></View>
            <View style={s.bulkHeading}><MaterialCommunityIcons name="layers-outline" size={22} color={PURPLE}/><Text style={s.bulkTitle}>Bulk Pricing (Quantity-Based Pricing) <Text style={s.required}>*</Text></Text></View>
            <Text style={s.bulkDescription}>Add price tiers for different order quantities. Buyers see the best price based on quantity.</Text>
            <View style={s.tierColumnLabels}><Text style={[s.tierColumnLabel,{flex:1.55}]}>Minimum Quantity (MOQ)</Text><Text style={[s.tierColumnLabel,{flex:1.15}]}>Price per Unit (₹)</Text><View style={{width:35}}/></View>
            {priceTiers.map((tier,index) => <View key={index} style={s.tierRow}>
              <View style={s.tierBadge}><Text style={s.tierBadgeText}>Tier {index+1}</Text></View>
              <View style={s.quantityUnitWrap}>
                <TextInput value={tier.minQuantity} onChangeText={value => setPriceTiers(current => current.map((row,i) => i === index ? {...row,minQuantity:value.replace(/[^0-9]/g,'')} : row))} placeholder="100" keyboardType="number-pad" style={s.quantityInput}/>
                <Pressable style={s.unitSelect} onPress={() => setUnitDropdown(current => current === index ? null : index)}><Text style={s.unitText}>{tier.priceUnit}</Text><MaterialCommunityIcons name={unitDropdown === index ? 'chevron-up' : 'chevron-down'} size={15} color="#343047"/></Pressable>
                {unitDropdown === index && <View style={s.unitMenu}>{(['Meter','Kg','Yard'] as const).map(unit => <Pressable key={unit} style={s.unitOption} onPress={() => {setPriceTiers(current => current.map((row,i) => i === index ? {...row,priceUnit:unit} : row));setUnitDropdown(null);}}><Text style={[s.unitOptionText,tier.priceUnit === unit && {color:PURPLE,fontWeight:'900'}]}>{unit}</Text>{tier.priceUnit === unit && <MaterialCommunityIcons name="check" size={14} color={PURPLE}/>}</Pressable>)}</View>}
              </View>
              <TextInput value={tier.unitPrice} onChangeText={value => setPriceTiers(current => current.map((row,i) => i === index ? {...row,unitPrice:value.replace(/[^0-9.]/g,'')} : row))} placeholder="180.00" keyboardType="decimal-pad" style={s.tierPriceInput}/>
              <Pressable style={s.deleteTierButton} disabled={priceTiers.length === 1} onPress={() => setPriceTiers(current => current.filter((_,i) => i !== index))}><MaterialCommunityIcons name="trash-can-outline" size={19} color={priceTiers.length === 1 ? '#C7C2D0' : '#667085'}/></Pressable>
            </View>)}
            <Pressable style={[s.addTierButton,priceTiers.length >= 5 && {opacity:0.45}]} disabled={priceTiers.length >= 5} onPress={() => setPriceTiers(current => [...current,newPriceTier()])}><MaterialCommunityIcons name="plus-circle-outline" size={22} color={PURPLE}/><Text style={s.addTierText}>Add Another Price Tier</Text><Text style={s.addTierHint}>(Up to 5 tiers)</Text></Pressable>
          </View>

          <View style={s.sectionCard}>
            <View style={s.colorSectionHeading}><MaterialCommunityIcons name="tag-outline" size={23} color={PURPLE}/><View style={{flex:1}}><Text style={s.sectionTitle}>Product Offer</Text><Text style={s.sectionSubtitle}>Optional promotion for this fabric. You can add or change it later.</Text></View><Text style={s.requiredBadge}>Optional</Text></View>
            {toggle('Enable Product Offer', 'offerEnabled')}
            {form.offerEnabled && <>
              <View style={s.field}><Text style={s.label}>Discount Type</Text><View style={s.choices}>{[{label:'Percentage (%)',value:'PERCENTAGE'},{label:'Fixed Amount (₹)',value:'FIXED'}].map(option=><Pressable key={option.value} onPress={()=>set('offerDiscountType',option.value)} style={[s.choice,form.offerDiscountType===option.value&&s.choiceActive]}><Text style={[s.choiceText,form.offerDiscountType===option.value&&s.choiceTextActive]}>{option.label}</Text></Pressable>)}</View></View>
              {field('Discount Value *', 'offerDiscountValue', 'e.g. 10', { numeric: true })}
              {field('Offer Start Date (YYYY-MM-DD) *', 'offerStartDate', '2026-12-01')}
              {field('Offer End Date (YYYY-MM-DD) *', 'offerEndDate', '2026-12-31')}
              {field('Minimum Quantity (Optional)', 'offerMinQuantity', 'e.g. 100', { numeric: true })}
              {field('Offer Message (Optional)', 'offerMessage', 'e.g. Year-end offer on this fabric')}
            </>}
          </View>

          <View style={s.sectionCard}>
            <View style={s.colorSectionHeading}><MaterialCommunityIcons name="palette-outline" size={23} color={PURPLE}/><View style={{flex:1}}><Text style={s.sectionTitle}>Available Colors</Text><Text style={s.sectionSubtitle}>Select all colors available for this fabric.</Text></View></View>
            <View style={s.colorGrid}>{FABRIC_COLORS.map(color => {
              const active = selectedColors.some(value => value.toLowerCase() === color.name.toLowerCase());
              return <Pressable key={color.name} onPress={() => toggleColor(color.name)} style={[s.colorChip,active && s.colorChipActive]}>
                <View style={[s.colorSwatch,{backgroundColor:color.hex},color.name === 'White' && {borderColor:'#C9C5D1'}]}/>
                <Text style={[s.colorChipText,active && s.colorChipTextActive]}>{color.name}</Text>
                {active && <MaterialCommunityIcons name="check-circle" size={14} color={PURPLE}/>}
              </Pressable>;
            })}</View>
            <View style={s.customColorRow}><TextInput value={customColor} onChangeText={setCustomColor} placeholder="Add custom color (e.g. Sky Blue)" style={s.customColorInput}/><Pressable style={s.customColorButton} onPress={addCustomColor}><MaterialCommunityIcons name="plus" size={18} color="#fff"/><Text style={s.customColorButtonText}>Add</Text></Pressable></View>
            {selectedColors.filter(color => !FABRIC_COLORS.some(option => option.name.toLowerCase() === color.toLowerCase())).length > 0 && <View style={s.customColorList}>{selectedColors.filter(color => !FABRIC_COLORS.some(option => option.name.toLowerCase() === color.toLowerCase())).map(color => <Pressable key={color} onPress={() => toggleColor(color)} style={s.customColorTag}><Text style={s.customColorTagText}>{color}</Text><MaterialCommunityIcons name="close-circle" size={14} color={PURPLE}/></Pressable>)}</View>}
          </View>

          <View style={s.sectionCard}>
            <View style={s.colorSectionHeading}><MaterialCommunityIcons name="playlist-edit" size={23} color={PURPLE}/><View style={{flex:1}}><Text style={s.sectionTitle}>Additional Product Attributes</Text><Text style={s.sectionSubtitle}>Add fabric-specific specifications and their values.</Text></View></View>
            <Text style={s.attributeExamples}>Examples: Fabric Finish – Anti-Pilling, Knit Type – Single Jersey, Shrinkage – 3%, Color Fastness – Grade 4.</Text>
            {attributes.map((attribute,index) => <View key={index} style={s.attributeCard}>
              <View style={s.attributeCardHeader}><Text style={s.attributeBadge}>Attribute {index+1}</Text>{attributes.length > 1 && <Pressable onPress={() => setAttributes(current => current.filter((_,i) => i !== index))} hitSlop={8}><MaterialCommunityIcons name="trash-can-outline" size={19} color="#B42318"/></Pressable>}</View>
              <View style={s.attributeFields}><View style={{flex:1}}><Text style={s.attributeLabel}>Attribute Name</Text><TextInput value={attribute.name} onChangeText={value => setAttributes(current => current.map((row,i) => i === index ? {...row,name:value} : row))} placeholder="e.g. Fabric Finish" style={s.attributeInput}/></View><View style={{flex:1}}><Text style={s.attributeLabel}>Attribute Value</Text><TextInput value={attribute.value} onChangeText={value => setAttributes(current => current.map((row,i) => i === index ? {...row,value} : row))} placeholder="e.g. Anti-Pilling" style={s.attributeInput}/></View></View>
            </View>)}
            <Pressable style={[s.addTierButton,attributes.length >= 30 && {opacity:0.45}]} disabled={attributes.length >= 30} onPress={() => setAttributes(current => [...current,newFabricAttribute()])}><MaterialCommunityIcons name="plus-circle-outline" size={22} color={PURPLE}/><Text style={s.addTierText}>Add Another Attribute</Text><Text style={s.addTierHint}>(Up to 30)</Text></Pressable>
          </View>

          <View style={s.sectionCard}>
            <View style={s.colorSectionHeading}><MaterialCommunityIcons name="truck-delivery-outline" size={23} color={PURPLE}/><View style={{flex:1}}><Text style={s.sectionTitle}>Delivery & Lead Time</Text><Text style={s.sectionSubtitle}>Set quantity-wise delivery estimates for buyers.</Text></View></View>
            <Text style={s.attributeLabel}>Deliver to (Country Code)</Text>
            <TextInput value={deliveryDestination} onChangeText={value => setDeliveryDestination(value.toUpperCase().replace(/[^A-Z]/g, '').slice(0,3))} placeholder="IN" autoCapitalize="characters" maxLength={3} style={s.attributeInput}/>
            <Text style={s.deliveryHelper}>Add up to 4 quantity-based lead-time tiers. Leave this section empty if delivery is arranged case by case.</Text>
            {deliveryTiers.map((tier,index) => <View key={index} style={s.attributeCard}>
              <View style={s.attributeCardHeader}><Text style={s.attributeBadge}>Tier {index+1}</Text>{deliveryTiers.length > 1 && <Pressable onPress={() => setDeliveryTiers(current => current.filter((_,i) => i !== index))} hitSlop={8}><MaterialCommunityIcons name="delete-outline" size={19} color="#667085"/></Pressable>}</View>
              <View style={s.attributeFields}>
                <View style={{flex:1}}><Text style={s.attributeLabel}>Minimum Quantity</Text><TextInput value={tier.minQuantity} onChangeText={value => setDeliveryTiers(current => current.map((row,i) => i === index ? {...row,minQuantity:value.replace(/[^0-9]/g,'')} : row))} keyboardType="number-pad" placeholder="e.g. 1" style={s.attributeInput}/></View>
                <View style={{flex:1}}><Text style={s.attributeLabel}>Lead Time (Days)</Text><TextInput value={tier.leadTimeDays} onChangeText={value => setDeliveryTiers(current => current.map((row,i) => i === index ? {...row,leadTimeDays:value.replace(/[^0-9]/g,'')} : row))} keyboardType="number-pad" placeholder={tier.negotiable ? 'Negotiable' : 'e.g. 7'} editable={!tier.negotiable} style={[s.attributeInput,tier.negotiable && {backgroundColor:'#F4F1F8',color:'#8A8497'}]}/></View>
              </View>
              <Pressable style={s.deliveryNegotiable} onPress={() => setDeliveryTiers(current => current.map((row,i) => i === index ? {...row,negotiable:!row.negotiable,leadTimeDays:''} : row))}><MaterialCommunityIcons name={tier.negotiable ? 'checkbox-marked' : 'checkbox-blank-outline'} size={20} color={tier.negotiable ? PURPLE : '#858095'}/><Text style={s.deliveryNegotiableText}>Lead time to be negotiated</Text></Pressable>
            </View>)}
            {deliveryTiers.length < 4 && <Pressable style={s.addTierButton} onPress={() => setDeliveryTiers(current => [...current,newFabricDeliveryTier()])}><MaterialCommunityIcons name="plus-circle-outline" size={22} color={PURPLE}/><Text style={s.addTierText}>Add Delivery Tier</Text><Text style={s.addTierHint}>(Up to 4 tiers)</Text></Pressable>}
          </View>

          <View style={s.sectionCard}>
            <View style={s.colorSectionHeading}>
              <MaterialCommunityIcons name="view-dashboard-outline" size={23} color={PURPLE}/>
              <View style={{flex:1}}><Text style={s.sectionTitle}>A1 Content</Text><Text style={s.sectionSubtitle}>Create a visual product story for this product page. This section is optional.</Text></View>
              <Text style={s.requiredBadge}>Optional</Text>
            </View>
            <View style={{gap:8}}>
              <View style={s.attributeCardHeader}><Text style={s.label}>Photo 1 · Full width</Text><View style={s.a1HeaderActions}><Text style={s.attributeBadge}>1200 × 1200 px</Text>{!!a1HeroImage && <Pressable onPress={() => setA1HeroImage(null)} style={s.a1RemoveButton}><MaterialCommunityIcons name="delete-outline" size={14} color="#B42318"/><Text style={s.a1RemoveText}>Remove</Text></Pressable>}</View></View>
              <Text style={s.deliveryHelper}>Square main photo in the repeating 1–2–1 gallery. JPG / PNG / WEBP, up to 10 MB.</Text>
              <Pressable style={s.a1HeroUpload} onPress={() => void pickA1Image()}>{a1HeroImage ? <Image source={{uri:imageUrl(a1HeroImage)}} style={s.a1HeroPreview} resizeMode="cover"/> : <View style={s.a1UploadPlaceholder}><MaterialCommunityIcons name="image-plus" size={30} color={PURPLE}/><Text style={s.addTierText}>Upload Main A1 Image</Text><Text style={s.deliveryHelper}>1200 × 1200 px recommended</Text></View>}{!!a1HeroImage && <View style={s.a1ImageEdit}><MaterialCommunityIcons name="camera" size={15} color="#fff"/><Text style={s.a1ImageEditText}>Change</Text></View>}</Pressable>
            </View>
            <View style={{gap:8}}>
              <Text style={s.label}>More Gallery Photos</Text>
              <Text style={s.deliveryHelper}>Photos follow a repeating full-width, two-column pattern. Upload up to 20 photos including the main image.</Text>
              {a1Tiles.map((tile,index) => {
                const spec = a1PhotoSpec(index + 1);
                return <View key={tile.key} style={s.attributeCard}>
                  <View style={s.attributeCardHeader}><Text style={s.attributeBadge}>Photo {index+2} · {spec.layout}</Text><View style={s.a1HeaderActions}><Text style={s.a1TileSize}>{spec.size}</Text><Pressable onPress={() => removeA1Photo(tile.key)} style={s.a1RemoveButton}><MaterialCommunityIcons name="delete-outline" size={14} color="#B42318"/><Text style={s.a1RemoveText}>Remove</Text></Pressable></View></View>
                  <Pressable style={[s.a1TileUpload, { aspectRatio: spec.aspect[0] / spec.aspect[1] }]} onPress={() => void pickA1Image(tile.key)}>{tile.image ? <Image source={{uri:imageUrl(tile.image)}} style={s.a1TilePreview} resizeMode="cover"/> : <View style={s.a1TilePlaceholder}><MaterialCommunityIcons name="image-plus" size={24} color={PURPLE}/><Text style={s.addTierText}>Upload photo · {spec.size}</Text></View>}</Pressable>
                </View>;
              })}
              <Pressable style={s.a1AddPhotoButton} onPress={addA1PhotoSlot} disabled={a1Tiles.length >= A1_MAX_IMAGES - 1}><MaterialCommunityIcons name="plus-circle-outline" size={19} color={PURPLE}/><Text style={s.a1AddPhotoText}>Add another A1 photo</Text></Pressable>
            </View>
          </View>
        </ScrollView>
        <View style={s.formFooter}>
          <Pressable style={s.backButton} onPress={() => setModal(false)}><Text style={s.backButtonText}>Cancel</Text></Pressable>
          <Pressable style={[s.saveButton, busy && { opacity: 0.65 }]} onPress={() => void save()} disabled={busy}>{busy ? <ActivityIndicator color="#fff"/> : <><Text style={s.saveButtonText}>{editing ? 'Update Product' : 'Save Product'}</Text><MaterialCommunityIcons name="arrow-right" size={18} color="#fff"/></>}</Pressable>
        </View>
      </SafeAreaView>
    </Modal>
  </View>;
}

const s = StyleSheet.create({
  screen:{flex:1,backgroundColor:ui.canvas},content:{padding:14,paddingBottom:26,gap:12,maxWidth:840,width:'100%',alignSelf:'center'},
  add:{height:44,alignSelf:'stretch',borderRadius:10,backgroundColor:PURPLE,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:8},addText:{color:'#fff',fontSize:14,fontWeight:'900'},
  hint:{fontSize:12,color:'#87909F',textAlign:'center',lineHeight:18},card:{backgroundColor:'#fff',borderRadius:13,padding:10,borderWidth:1,borderColor:'#E7E7EF',flexDirection:'row',alignItems:'center',gap:11},
  cardImage:{width:86,height:86,borderRadius:9,backgroundColor:'#F1F2F6'},cardName:{fontSize:14,fontWeight:'900',color:'#263044'},price:{fontSize:12,fontWeight:'900',color:PURPLE},muted:{fontSize:11,color:'#87909F'},cardActions:{alignItems:'center',justifyContent:'center',gap:12,paddingHorizontal:3},
  empty:{alignItems:'center',padding:34,gap:9,backgroundColor:'#fff',borderRadius:14},emptyTitle:{fontSize:16,fontWeight:'900',color:'#263044'},center:{flex:1,alignItems:'center',justifyContent:'center',gap:8},
  formScreen:{flex:1,backgroundColor:'#F8F6FF'},formHeader:{minHeight:66,paddingHorizontal:14,paddingVertical:8,backgroundColor:'#fff',borderBottomWidth:1,borderBottomColor:'#E8E2F4',flexDirection:'row',alignItems:'center',gap:8},
  brandMark:{width:38,height:38,borderRadius:11,backgroundColor:'#F1E9FF',alignItems:'center',justifyContent:'center'},brandText:{color:PURPLE,fontSize:16,fontWeight:'900',letterSpacing:-.4},brandSub:{color:'#27213D',fontSize:11,fontWeight:'800'},closeForm:{padding:5},
  formContent:{padding:13,paddingBottom:24,gap:12},formTitleRow:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',paddingHorizontal:2},formTitle:{color:'#171329',fontSize:21,fontWeight:'900'},stepText:{color:PURPLE,fontSize:11,fontWeight:'800'},
  sectionCard:{backgroundColor:'#fff',borderRadius:17,padding:13,borderWidth:1,borderColor:'#E6DFF3',gap:9,shadowColor:'#6B35C9',shadowOpacity:.06,shadowRadius:8,elevation:2},
  sectionHeading:{flexDirection:'row',alignItems:'center',gap:9,marginBottom:3},stepCircle:{width:31,height:31,borderRadius:16,backgroundColor:PURPLE,alignItems:'center',justifyContent:'center'},stepNumber:{color:'#fff',fontWeight:'900',fontSize:15},
  sectionTitle:{color:'#171329',fontSize:15,fontWeight:'900'},sectionSubtitle:{color:'#777185',fontSize:10,marginTop:2},requiredBadge:{color:PURPLE,backgroundColor:'#F0E7FF',paddingHorizontal:8,paddingVertical:4,borderRadius:12,fontSize:9,fontWeight:'900'},
  field:{flex:1,marginBottom:3},fieldLabel:{color:'#211B35',fontSize:12,fontWeight:'900'},label:{color:'#211B35',fontSize:12,fontWeight:'900',marginBottom:5},required:{color:'#E04444'},
  photoColumns:{flexDirection:'row',gap:10,alignItems:'flex-start'},photoLabel:{color:'#343047',fontSize:10,fontWeight:'800',marginBottom:6},photoSizeHint:{color:'#5B13EC',backgroundColor:'#F1EAFF',fontSize:9,lineHeight:13,fontWeight:'800',paddingHorizontal:5,paddingVertical:4,borderRadius:5,marginTop:-2,marginBottom:7,overflow:'hidden'},mainPhotoBox:{height:128,borderWidth:1,borderColor:'#CBB5FF',borderRadius:11,overflow:'hidden',backgroundColor:'#F8F5FF'},
  mainPhoto:{width:'100%',height:'100%',resizeMode:'cover'},photoPlaceholder:{flex:1,alignItems:'center',justifyContent:'center',gap:5},photoAction:{color:PURPLE,fontSize:10,fontWeight:'900'},
  mainTag:{position:'absolute',top:6,left:6,backgroundColor:PURPLE,borderRadius:5,paddingHorizontal:6,paddingVertical:3},mainTagText:{color:'#fff',fontSize:8,fontWeight:'900'},
  additionalPhotoRow:{gap:6,paddingRight:2},extraPhotoBox:{width:65,height:128,borderRadius:9,overflow:'hidden',backgroundColor:'#F1EFF5',borderWidth:1,borderColor:'#E5E0ED'},extraPhoto:{width:'100%',height:'100%',resizeMode:'cover'},
  photoRemove:{position:'absolute',top:4,right:4,width:21,height:21,borderRadius:11,backgroundColor:'#fff',alignItems:'center',justifyContent:'center'},addPhotoBox:{width:70,height:128,borderRadius:9,borderWidth:1,borderStyle:'dashed',borderColor:'#B99AFF',backgroundColor:'#FBF9FF',alignItems:'center',justifyContent:'center',gap:5},addPhotoText:{color:PURPLE,fontSize:9,fontWeight:'900',textAlign:'center'},
  input:{minHeight:42,borderWidth:1,borderColor:'#D8D2E5',borderRadius:9,paddingHorizontal:10,paddingVertical:9,backgroundColor:'#fff',color:'#201B31',fontSize:12},fieldRow:{flexDirection:'row',gap:9},
  readonlyField:{minHeight:42,borderWidth:1,borderColor:'#D8D2E5',borderRadius:9,backgroundColor:'#FAF9FC',paddingHorizontal:9,flexDirection:'row',alignItems:'center',gap:6},readonlyText:{color:'#343047',fontSize:11,fontWeight:'800'},
  dropdownField:{minHeight:42,borderWidth:1,borderColor:'#D8D2E5',borderRadius:9,backgroundColor:'#fff',paddingHorizontal:9,flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:5},dropdownValue:{flex:1,color:'#343047',fontSize:10,fontWeight:'800'},
  dropdownOptions:{maxHeight:180,borderWidth:1,borderColor:'#E3DDEE',borderRadius:9,backgroundColor:'#fff',marginTop:4,overflow:'hidden'},dropdownOption:{minHeight:36,paddingHorizontal:10,paddingVertical:7,borderBottomWidth:StyleSheet.hairlineWidth,borderBottomColor:'#ECE8F2',flexDirection:'row',alignItems:'center',justifyContent:'space-between'},dropdownOptionText:{color:'#504B60',fontSize:11,fontWeight:'700'},
  descriptionInput:{minHeight:76,textAlignVertical:'top'},helperText:{color:'#777185',fontSize:10,marginTop:-3,marginLeft:2,lineHeight:15},
  bulkHeading:{flexDirection:'row',alignItems:'center',gap:9,marginTop:4},bulkTitle:{color:'#211B35',fontSize:13,fontWeight:'900',flexShrink:1},bulkDescription:{color:'#777185',fontSize:11,lineHeight:17,marginLeft:30,marginTop:-2},
  tierColumnLabels:{flexDirection:'row',alignItems:'center',gap:6,paddingLeft:65,marginTop:5},tierColumnLabel:{fontSize:9,color:'#343047',fontWeight:'900'},
  tierRow:{flexDirection:'row',alignItems:'center',gap:5,minHeight:46},tierBadge:{width:55,minHeight:34,borderRadius:9,backgroundColor:'#F1E8FF',alignItems:'center',justifyContent:'center'},tierBadgeText:{fontSize:10,color:PURPLE,fontWeight:'900'},
  quantityUnitWrap:{flex:1.55,minHeight:42,borderWidth:1,borderColor:'#D8D2E5',borderRadius:9,backgroundColor:'#fff',flexDirection:'row',alignItems:'center',position:'relative',overflow:'visible'},
  quantityInput:{flex:1,minWidth:0,height:40,paddingHorizontal:8,color:'#201B31',fontSize:12},unitSelect:{minWidth:63,height:40,paddingHorizontal:5,borderLeftWidth:1,borderLeftColor:'#D8D2E5',backgroundColor:'#F8F7FA',borderTopRightRadius:8,borderBottomRightRadius:8,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:1},unitText:{fontSize:10,color:'#343047',fontWeight:'700'},
  unitMenu:{position:'absolute',top:42,right:0,zIndex:20,elevation:8,minWidth:82,backgroundColor:'#fff',borderWidth:1,borderColor:'#E2DCEC',borderRadius:8,overflow:'hidden'},unitOption:{minHeight:34,paddingHorizontal:9,flexDirection:'row',alignItems:'center',justifyContent:'space-between'},unitOptionText:{fontSize:11,color:'#343047'},
  tierPriceInput:{flex:1.15,minWidth:0,height:42,borderWidth:1,borderColor:'#D8D2E5',borderRadius:9,paddingHorizontal:9,backgroundColor:'#fff',color:'#201B31',fontSize:12},deleteTierButton:{width:35,height:42,borderWidth:1,borderColor:'#E1DFE8',borderRadius:9,alignItems:'center',justifyContent:'center',backgroundColor:'#fff'},
  addTierButton:{minHeight:48,borderWidth:1,borderStyle:'dashed',borderColor:'#B99AFF',borderRadius:11,backgroundColor:'#FCFAFF',flexDirection:'row',alignItems:'center',justifyContent:'center',gap:7,marginTop:3,paddingHorizontal:7},addTierText:{fontSize:11,color:PURPLE,fontWeight:'900'},addTierHint:{fontSize:9,color:'#625B72'},
  colorSectionHeading:{flexDirection:'row',alignItems:'center',gap:10,marginBottom:4},colorGrid:{flexDirection:'row',flexWrap:'wrap',gap:8},colorChip:{minWidth:91,minHeight:40,paddingHorizontal:9,paddingVertical:7,borderWidth:1,borderColor:'#E2DFE9',borderRadius:10,backgroundColor:'#fff',flexDirection:'row',alignItems:'center',gap:6},colorChipActive:{borderColor:PURPLE,backgroundColor:'#F6F0FF'},colorSwatch:{width:17,height:17,borderRadius:9,borderWidth:1,borderColor:'rgba(0,0,0,0.08)'},colorChipText:{fontSize:10,color:'#4B4658',fontWeight:'700'},colorChipTextActive:{color:PURPLE,fontWeight:'900'},
  customColorRow:{flexDirection:'row',alignItems:'center',gap:8,marginTop:5},customColorInput:{flex:1,minHeight:43,borderWidth:1,borderColor:'#D8D2E5',borderRadius:9,paddingHorizontal:10,backgroundColor:'#fff',color:'#201B31',fontSize:12},customColorButton:{height:43,paddingHorizontal:14,borderRadius:9,backgroundColor:PURPLE,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:4},customColorButtonText:{color:'#fff',fontSize:11,fontWeight:'900'},customColorList:{flexDirection:'row',flexWrap:'wrap',gap:7},customColorTag:{flexDirection:'row',alignItems:'center',gap:5,paddingHorizontal:9,paddingVertical:6,borderRadius:16,backgroundColor:'#F1E8FF'},customColorTagText:{fontSize:10,color:PURPLE,fontWeight:'800'},
  attributeExamples:{fontSize:10,color:'#777185',lineHeight:15,marginLeft:28},
  deliveryHelper:{fontSize:10,color:'#777185',lineHeight:15,marginLeft:28,marginTop:-2},
  a1HeaderActions:{flexDirection:'row',alignItems:'center',gap:7},a1RemoveButton:{flexDirection:'row',alignItems:'center',gap:3,paddingHorizontal:6,paddingVertical:4,borderRadius:7,backgroundColor:'#FFF1F0'},a1RemoveText:{fontSize:9,color:'#B42318',fontWeight:'800'},
  a1HeroUpload:{width:'100%',aspectRatio:1,minHeight:130,borderWidth:1,borderStyle:'dashed',borderColor:'#B99AFF',borderRadius:13,backgroundColor:'#FCFAFF',overflow:'hidden',alignItems:'center',justifyContent:'center'},a1HeroPreview:{width:'100%',height:'100%'},a1UploadPlaceholder:{flex:1,alignItems:'center',justifyContent:'center',gap:7},a1ImageEdit:{position:'absolute',right:9,bottom:9,backgroundColor:'rgba(30,20,50,0.78)',borderRadius:16,paddingHorizontal:9,paddingVertical:6,flexDirection:'row',alignItems:'center',gap:4},a1ImageEditText:{color:'#fff',fontSize:10,fontWeight:'800'},a1TileSize:{fontSize:9,color:'#625B72',fontWeight:'800'},a1TileUpload:{width:'100%',aspectRatio:3/2,minHeight:100,borderWidth:1,borderStyle:'dashed',borderColor:'#B99AFF',borderRadius:11,backgroundColor:'#FCFAFF',overflow:'hidden',alignItems:'center',justifyContent:'center'},a1TilePreview:{width:'100%',height:'100%'},a1TilePlaceholder:{flex:1,alignItems:'center',justifyContent:'center',gap:6},a1AddPhotoButton:{minHeight:42,borderWidth:1,borderStyle:'dashed',borderColor:'#B99AFF',borderRadius:10,backgroundColor:'#FBF9FF',flexDirection:'row',alignItems:'center',justifyContent:'center',gap:7},a1AddPhotoText:{color:PURPLE,fontSize:11,fontWeight:'900'}, 
  deliveryNegotiable:{flexDirection:'row',alignItems:'center',gap:8,paddingTop:3},deliveryNegotiableText:{fontSize:11,color:'#344054',fontWeight:'700'},attributeCard:{borderWidth:1,borderColor:'#E4DFEC',borderRadius:12,padding:10,gap:9,backgroundColor:'#FCFBFE'},attributeCardHeader:{flexDirection:'row',alignItems:'center',justifyContent:'space-between'},attributeBadge:{alignSelf:'flex-start',backgroundColor:'#F1E8FF',color:PURPLE,fontSize:10,fontWeight:'900',paddingHorizontal:9,paddingVertical:6,borderRadius:8},attributeFields:{flexDirection:'row',gap:8},attributeLabel:{fontSize:9,color:'#343047',fontWeight:'900',marginBottom:5},attributeInput:{minHeight:42,borderWidth:1,borderColor:'#D8D2E5',borderRadius:9,paddingHorizontal:9,backgroundColor:'#fff',color:'#201B31',fontSize:11},
  choices:{flexDirection:'row',flexWrap:'wrap',gap:7,marginBottom:4},choice:{borderWidth:1,borderColor:'#E1E4EA',borderRadius:18,paddingHorizontal:11,paddingVertical:8,backgroundColor:'#fff'},choiceActive:{backgroundColor:'#F1EAFF',borderColor:PURPLE},choiceText:{fontSize:11,color:'#475467',fontWeight:'700'},choiceTextActive:{color:PURPLE,fontWeight:'900'},
  toggle:{flexDirection:'row',alignItems:'center',gap:8,paddingVertical:7},toggleText:{fontSize:12,color:'#344054',fontWeight:'700'},
  formFooter:{minHeight:65,flexDirection:'row',alignItems:'center',gap:9,paddingHorizontal:13,paddingBottom:8,paddingTop:7,borderTopWidth:1,borderTopColor:'#E6E0EF',backgroundColor:'#fff'},
  backButton:{height:47,flex:1,borderWidth:1.3,borderColor:PURPLE,borderRadius:25,alignItems:'center',justifyContent:'center'},backButtonText:{color:'#171329',fontSize:14,fontWeight:'900'},
  saveButton:{height:47,flex:1.45,backgroundColor:PURPLE,borderRadius:25,alignItems:'center',justifyContent:'center',flexDirection:'row',gap:8},saveButtonText:{color:'#fff',fontSize:14,fontWeight:'900'},
});
