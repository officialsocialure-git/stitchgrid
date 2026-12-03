import { ui } from '@/theme/ui';
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Image, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as SecureStore from 'expo-secure-store';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { apiGet, apiPost, apiRequest, API_BASE_URL } from '@/services/api';
import { AppHeader } from '@/components/layout/AppHeader';
import { AppBottomNav } from '@/components/navigation/AppBottomNav';

type Upload = { url: string };
type FabricItem = {
  id: string; name: string; itemType: string; description?: string | null;
  moq?: number | null; gsm?: number | null; material?: string | null; unitPrice?: number | string | null; maxUnitPrice?: number | string | null;
  currency?: string; imageUrl?: string | null; images?: { id: string; imageUrl: string; sortOrder: number }[];
  colors?: string | null; fabricDetails?: Record<string, any> | null; priceTiers?: { minQuantity: number; unitPrice: number | string }[];
};
const PURPLE = ui.accent;
const FABRIC_CATEGORIES = ['Cotton', 'Polyester', 'Linen', 'Denim', 'Rayon / Viscose', 'Silk', 'Wool', 'Blended Fabric', 'Knitted Fabric', 'Woven Fabric', 'Non-woven Fabric', 'Fleece', 'Terry', 'Rib', 'Nylon', 'Spandex / Elastane', 'Other'];
const CONSTRUCTIONS = ['Knitted', 'Woven', 'Non-woven'];
const imageUrl = (url?: string | null) => !url ? '' : /^https?:\/\//i.test(url) ? url : `${API_BASE_URL.replace(/\/api\/?$/, '')}${url.startsWith('/') ? '' : '/'}${url}`;
const blank = () => ({
  name: '', category: '', customCategory: '', description: '', composition: '', construction: '', gsm: '',
  width: '', yarnCount: '', weaveKnitType: '', stretchability: 'Non-stretch', finish: '', pattern: '',
  price: '', maxPrice: '', currency: 'INR', priceUnit: 'Meter', moq: '', bulkPricing: '',
  sampleAvailable: false, samplePrice: '', leadTime: '', stockType: 'READY_STOCK', availableQuantity: '',
  colours: '', customization: false, customDyeing: false, customPrinting: false, privateLabel: false, notes: '',
});
type FormState = ReturnType<typeof blank>;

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
  const set = (key: keyof FormState, value: any) => setForm(old => ({ ...old, [key]: value }));

  const load = useCallback(async () => {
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
  useEffect(() => { void load(); }, [load]);

  const openNew = () => { setEditing(null); setForm(blank()); setPhotos([]); setModal(true); };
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
    });
    setPhotos([...(item.imageUrl ? [item.imageUrl] : []), ...(item.images || []).sort((a,b) => a.sortOrder-b.sortOrder).map(x => x.imageUrl)].filter(Boolean));
    setModal(true);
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

  const save = async () => {
    const category = form.category === 'Other' ? form.customCategory.trim() : form.category;
    if (photos.length === 0) { Alert.alert('Product images required', 'Upload at least one fabric product image.'); return; }
    if (form.name.trim().length < 2 || category.length < 2) { Alert.alert('Required fields', 'Enter product name and select a fabric category.'); return; }
    if (!form.moq.trim() || !/^\d+$/.test(form.moq) || Number(form.moq) <= 0) { Alert.alert('Invalid MOQ', 'Enter a valid minimum order quantity.'); return; }
    if (!form.price.trim() || !Number.isFinite(Number(form.price)) || Number(form.price) <= 0 || (form.maxPrice.trim() && Number(form.maxPrice) < Number(form.price))) { Alert.alert('Invalid price', 'Enter a valid price range.'); return; }
    const tiers = form.bulkPricing.split(',').map(x => x.trim()).filter(Boolean).map(x => { const [minQuantity, unitPrice] = x.split(':').map(Number); return { minQuantity, unitPrice }; });
    if (tiers.some(x => !Number.isInteger(x.minQuantity) || x.minQuantity <= 0 || !Number.isFinite(x.unitPrice) || x.unitPrice <= 0)) { Alert.alert('Bulk pricing format', 'Use format: 500:150, 1000:135'); return; }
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
      const details = {
        composition: form.composition.trim(), construction: form.construction, gsm: form.gsm.trim() ? Number(form.gsm) : null,
        width: form.width.trim(), yarnCount: form.yarnCount.trim(), weaveKnitType: form.weaveKnitType.trim(),
        stretchability: form.stretchability, finish: form.finish.trim(), pattern: form.pattern.trim(),
        priceUnit: form.priceUnit, bulkPricing: tiers, sampleAvailable: form.sampleAvailable,
        samplePrice: form.samplePrice.trim() ? Number(form.samplePrice) : null, leadTime: form.leadTime.trim(),
        stockType: form.stockType, availableQuantity: form.availableQuantity.trim() ? Number(form.availableQuantity) : null,
        colours: form.colours.split(',').map(x => x.trim()).filter(Boolean),
        customization: form.customization, customDyeing: form.customDyeing, customPrinting: form.customPrinting,
        privateLabel: form.privateLabel, notes: form.notes.trim(),
      };
      const payload = {
        name: form.name.trim(), itemType: category, businessCategory: 'Fabrics',
        description: form.description.trim() || undefined, moq: Number(form.moq), unitPrice: Number(form.price),
        maxUnitPrice: form.maxPrice.trim() ? Number(form.maxPrice) : Number(form.price), currency: form.currency,
        material: form.composition.trim() || undefined, gsm: form.gsm.trim() ? Number(form.gsm) : undefined,
        colors: details.colours, imageUrl: uploaded[0], additionalImageUrls: uploaded.slice(1),
        customization: form.customization || form.customDyeing || form.customPrinting,
        priceTiers: tiers,
        fabricDetails: details,
      };
      if (editing) await apiRequest(`/catalog-items/${encodeURIComponent(editing.id)}`, { method: 'PATCH', body: payload });
      else await apiPost('/catalog-items', { organizationId: orgId, ...payload });
      setModal(false); setEditing(null); setForm(blank()); setPhotos([]); await load();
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
        <Text style={[s.choiceText, form[key] === value && s.choiceTextActive]}>{value}</Text>
      </Pressable>)}</View></View>
  );
  const toggle = (label: string, key: keyof FormState) => (
    <Pressable onPress={() => set(key, !form[key])} style={s.toggle}><MaterialCommunityIcons name={form[key] ? 'checkbox-marked' : 'checkbox-blank-outline'} size={21} color={form[key] ? PURPLE : '#98A2B3'}/><Text style={s.toggleText}>{label}</Text></Pressable>
  );

  return <View style={s.screen}>
    <AppHeader role="SUPPLIER" title="Fabrics Products & Portfolio" activeSection="profile" showLogo />
    {loading ? <View style={s.center}><ActivityIndicator color={PURPLE}/><Text style={s.muted}>Loading fabric products…</Text></View> :
      <ScrollView contentContainerStyle={s.content}>
        <Pressable style={s.add} onPress={openNew} disabled={busy}><MaterialCommunityIcons name="plus" size={18} color="#fff"/><Text style={s.addText}>Add Fabric Product</Text></Pressable>
        <Text style={s.hint}>Showcase each fabric separately with its own images, specifications, pricing and availability.</Text>
        {items.map(item => <Pressable key={item.id} style={s.card} onPress={() => openEdit(item)} disabled={busy}>
          <Image source={{ uri: imageUrl(item.imageUrl || item.images?.[0]?.imageUrl) }} style={s.cardImage}/>
          <View style={{ flex: 1, gap: 4 }}><Text style={s.cardName}>{item.name}</Text><Text style={s.muted}>{item.itemType}</Text>
            <Text style={s.price}>{item.currency || 'INR'} {Number(item.unitPrice || 0).toLocaleString('en-IN')} / {(item.fabricDetails?.priceUnit || 'Meter')}</Text>
            <Text style={s.muted}>MOQ: {item.moq || '—'} · {item.fabricDetails?.construction || 'Fabric'}</Text></View>
          <Pressable onPress={() => remove(item)} hitSlop={10}><MaterialCommunityIcons name="delete-outline" size={21} color="#B42318"/></Pressable>
        </Pressable>)}
        {!items.length && <View style={s.empty}><MaterialCommunityIcons name="image-multiple-outline" size={38} color="#A7A0B5"/><Text style={s.emptyTitle}>No fabric products yet</Text><Text style={s.muted}>Add your first fabric product to build your portfolio.</Text></View>}
      </ScrollView>}
    <AppBottomNav role="SUPPLIER" activeSection="profile" onNavigate={section => {
      if (section === 'home') router.replace('/workspace?role=SUPPLIER' as any);
      else router.push({ pathname: '/supplier/[section]', params: { section: section === 'profile' ? 'business-profile' : section } } as any);
    }}/>
    <Modal visible={modal} transparent animationType="slide" onRequestClose={() => setModal(false)}>
      <View style={s.backdrop}><View style={s.sheet}>
        <View style={s.modalHead}><Text style={s.modalTitle}>{editing ? 'Edit Fabric Product' : 'Add Fabric Product'}</Text><Pressable onPress={() => setModal(false)}><MaterialCommunityIcons name="close" size={23} color="#667085"/></Pressable></View>
        <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <Text style={s.section}>01 · PRODUCT IMAGES & PORTFOLIO</Text>
          <Text style={s.helper}>Upload up to 8 images. The first image will be your main product photo.</Text>
          <View style={s.photoGrid}>{photos.map((uri, i) => <View key={i} style={s.photoWrap}><Image source={{ uri: imageUrl(uri) }} style={s.photo}/><Pressable style={s.photoRemove} onPress={() => setPhotos(old => old.filter((_, index) => index !== i))}><MaterialCommunityIcons name="close" size={13} color="#344054"/></Pressable>{i === 0 && <Text style={s.mainTag}>MAIN</Text>}</View>)}
            {photos.length < 8 && <Pressable style={s.addPhoto} onPress={() => void pickPhotos()}><MaterialCommunityIcons name="camera-plus-outline" size={25} color={PURPLE}/><Text style={s.addPhotoText}>Add photos</Text></Pressable>}</View>
          <Text style={s.section}>02 · BASIC PRODUCT INFORMATION</Text>
          {field('PRODUCT / FABRIC NAME *', 'name', 'e.g. Premium Cotton Single Jersey')}
          <Text style={s.label}>FABRIC CATEGORY *</Text>
          <View style={s.choices}>{FABRIC_CATEGORIES.map(value => <Pressable key={value} onPress={() => set('category', value)} style={[s.choice, form.category === value && s.choiceActive]}><Text style={[s.choiceText, form.category === value && s.choiceTextActive]}>{value}</Text></Pressable>)}</View>
          {form.category === 'Other' && field('CUSTOM FABRIC CATEGORY *', 'customCategory', 'Enter fabric category')}
          {field('PRODUCT DESCRIPTION', 'description', 'Describe the fabric and its uses…', { multiline: true })}
          <Text style={s.section}>03 · FABRIC SPECIFICATIONS</Text>
          {field('FABRIC COMPOSITION', 'composition', 'e.g. 100% Cotton / 65% Polyester, 35% Cotton')}
          {choice('FABRIC CONSTRUCTION', 'construction', CONSTRUCTIONS)}
          {field('GSM', 'gsm', 'e.g. 180', { numeric: true })}
          {field('WIDTH', 'width', 'e.g. 60 inches / 150 cm')}
          {field('YARN COUNT', 'yarnCount', 'e.g. 30s / 40s')}
          {field('WEAVE / KNIT TYPE', 'weaveKnitType', 'e.g. Single Jersey, Twill, Poplin')}
          {choice('STRETCHABILITY', 'stretchability', ['Non-stretch', '2-way stretch', '4-way stretch'])}
          {field('FABRIC FINISH', 'finish', 'e.g. Bio-wash, Brushed, Mercerized')}
          {field('COLOUR / PATTERN', 'pattern', 'e.g. Solid, Printed, Striped')}
          <Text style={s.section}>04 · PRICING & ORDER DETAILS</Text>
          {choice('PRICE UNIT', 'priceUnit', ['Meter', 'Kg', 'Yard'])}
          <View style={s.rowFields}>{field('MIN PRICE *', 'price', 'e.g. 180', { numeric: true })}{field('MAX PRICE', 'maxPrice', 'e.g. 220', { numeric: true })}</View>
          {choice('CURRENCY', 'currency', ['INR', 'USD', 'EUR'])}
          {field('MINIMUM ORDER QUANTITY (MOQ) *', 'moq', 'e.g. 100', { numeric: true })}
          {field('BULK PRICING (OPTIONAL)', 'bulkPricing', '500:150, 1000:135')}
          <Text style={s.helper}>Format: minimum quantity:unit price. Price unit follows the selection above.</Text>
          {toggle('Sample available', 'sampleAvailable')}
          {form.sampleAvailable && field('SAMPLE PRICE (OPTIONAL)', 'samplePrice', 'e.g. 500', { numeric: true })}
          {field('PRODUCTION LEAD TIME', 'leadTime', 'e.g. 7–10 days')}
          <Text style={s.section}>05 · AVAILABILITY & ADDITIONAL DETAILS</Text>
          {choice('AVAILABILITY', 'stockType', ['READY_STOCK', 'MADE_TO_ORDER'])}
          {field('AVAILABLE QUANTITY', 'availableQuantity', 'e.g. 5000', { numeric: true })}
          {field('AVAILABLE COLOURS', 'colours', 'Black, White, Navy (comma separated)')}
          {toggle('Customization available', 'customization')}
          {toggle('Custom dyeing', 'customDyeing')}
          {toggle('Custom printing', 'customPrinting')}
          {toggle('Private label support', 'privateLabel')}
          {field('ADDITIONAL NOTES', 'notes', 'Any other product details…', { multiline: true })}
          <Pressable style={[s.save, busy && { opacity: 0.65 }]} onPress={() => void save()} disabled={busy}>{busy ? <ActivityIndicator color="#fff"/> : <Text style={s.saveText}>{editing ? 'Update Fabric Product' : 'Save Fabric Product'}</Text>}</Pressable>
        </ScrollView>
      </View></View>
    </Modal>
  </View>;
}

const s = StyleSheet.create({
  screen:{flex:1,backgroundColor:ui.canvas},content:{padding:14,paddingBottom:26,gap:12,maxWidth:840,width:'100%',alignSelf:'center'},
  add:{height:44,alignSelf:'stretch',borderRadius:10,backgroundColor:PURPLE,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:8},addText:{color:'#fff',fontSize:14,fontWeight:'900'},
  hint:{fontSize:12,color:'#87909F',textAlign:'center',lineHeight:18},card:{backgroundColor:'#fff',borderRadius:13,padding:10,borderWidth:1,borderColor:'#E7E7EF',flexDirection:'row',alignItems:'center',gap:11},
  cardImage:{width:86,height:86,borderRadius:9,backgroundColor:'#F1F2F6'},cardName:{fontSize:14,fontWeight:'900',color:'#263044'},price:{fontSize:12,fontWeight:'900',color:PURPLE},muted:{fontSize:11,color:'#87909F'},
  empty:{alignItems:'center',padding:34,gap:9,backgroundColor:'#fff',borderRadius:14},emptyTitle:{fontSize:16,fontWeight:'900',color:'#263044'},center:{flex:1,alignItems:'center',justifyContent:'center',gap:8},
  backdrop:{flex:1,backgroundColor:'rgba(15,23,42,.48)',justifyContent:'flex-end'},sheet:{backgroundColor:'#fff',borderTopLeftRadius:20,borderTopRightRadius:20,padding:16,maxHeight:'94%'},
  modalHead:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',marginBottom:12},modalTitle:{fontSize:18,fontWeight:'900',color:'#202B3C'},
  section:{fontSize:12,fontWeight:'900',color:PURPLE,marginTop:17,marginBottom:7,letterSpacing:.35},helper:{fontSize:11,color:'#87909F',lineHeight:16,marginBottom:8},
  field:{flex:1,marginBottom:9},label:{fontSize:10,fontWeight:'900',color:'#667085',marginBottom:5},input:{borderWidth:1,borderColor:'#E1E4EA',borderRadius:9,paddingHorizontal:11,paddingVertical:10,fontSize:13,color:'#263044',minHeight:42},
  choices:{flexDirection:'row',flexWrap:'wrap',gap:7,marginBottom:10},choice:{borderWidth:1,borderColor:'#E1E4EA',borderRadius:18,paddingHorizontal:11,paddingVertical:8,backgroundColor:'#fff'},choiceActive:{backgroundColor:'#F1EAFF',borderColor:PURPLE},choiceText:{fontSize:11,color:'#475467',fontWeight:'700'},choiceTextActive:{color:PURPLE,fontWeight:'900'},
  rowFields:{flexDirection:'row',gap:9},toggle:{flexDirection:'row',alignItems:'center',gap:8,paddingVertical:7},toggleText:{fontSize:12,color:'#344054',fontWeight:'700'},
  photoGrid:{flexDirection:'row',flexWrap:'wrap',gap:8,marginBottom:7},photoWrap:{width:76,height:86,borderRadius:9,overflow:'hidden',backgroundColor:'#F1F2F6'},photo:{width:'100%',height:'100%'},photoRemove:{position:'absolute',right:3,top:3,backgroundColor:'#fff',borderRadius:12,padding:3},mainTag:{position:'absolute',left:3,bottom:3,backgroundColor:PURPLE,color:'#fff',fontSize:8,fontWeight:'900',paddingHorizontal:5,paddingVertical:3,borderRadius:4},
  addPhoto:{width:76,height:86,borderRadius:9,borderWidth:1,borderStyle:'dashed',borderColor:'#C8B6F4',backgroundColor:'#FAF8FF',alignItems:'center',justifyContent:'center',gap:4},addPhotoText:{fontSize:9,color:PURPLE,fontWeight:'800'},
  save:{height:47,backgroundColor:PURPLE,borderRadius:10,alignItems:'center',justifyContent:'center',marginTop:17,marginBottom:12},saveText:{color:'#fff',fontSize:14,fontWeight:'900'},
});
