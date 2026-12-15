import { ui } from '@/theme/ui';
import { DetailSkeleton } from '@/components/Skeleton';
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Image, Modal, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { AppHeader } from '@/components/layout/AppHeader';
import { AppBottomNav } from '@/components/navigation/AppBottomNav';
import { apiGet, apiPost, apiRequest, API_BASE_URL } from '@/services/api';
import * as SecureStore from 'expo-secure-store';

type ProductLink = { imageUrl: string; productId: string };
type CatalogProduct = { id: string; name: string; imageUrl?: string | null; moderationStatus: string; isActive: boolean; businessCategory?: string | null; itemType?: string };
type Collection = { id: string; name?: string; description?: string | null; imageUrl: string; images?: string[] | null; imageNames?: string[] | null; productLinks?: ProductLink[] | null; isActive: boolean; status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'HIDDEN'; moderationNote?: string | null };
type Upload = { url: string; filename: string };
const purple = ui.accent;
const mediaUrl = (url?: string | null) => !url ? '' : url.startsWith('http') || url.startsWith('data:') ? url : `${API_BASE_URL.replace('/api', '')}${url.startsWith('/') ? '' : '/'}${url}`;

export default function SupplierTrendyCollectionScreen() {
  const router = useRouter();
  const [item, setItem] = useState<Collection | null>(null);
  const [photos, setPhotos] = useState<string[]>([]);
  const [imageNames, setImageNames] = useState<string[]>([]);
  const [products, setProducts] = useState<CatalogProduct[]>([]);
  const [productLinks, setProductLinks] = useState<ProductLink[]>([]);
  const [productPickerIndex, setProductPickerIndex] = useState<number | null>(null);
  const [isActive, setIsActive] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const [data, membershipRaw] = await Promise.all([
        apiGet<Collection | null>('/trendy-collections/mine'),
        SecureStore.getItemAsync('sg_membership'),
      ]);
      const images = data?.images?.length ? data.images.slice(0, 3) : data?.imageUrl ? [data.imageUrl] : [];
      setItem(data);
      setPhotos(images);
      setImageNames(images.map((_, index) => String(data?.imageNames?.[index] || `Collection ${index + 1}`)));
      setProductLinks(Array.isArray(data?.productLinks) ? data!.productLinks!.filter(link => images.includes(link.imageUrl)) : []);
      setIsActive(!!data?.isActive);
      if (membershipRaw) {
        const membership = JSON.parse(membershipRaw);
        const organizationId = membership.organizationId || membership.organization?.id;
        if (organizationId) {
          const rows = await apiGet<CatalogProduct[]>(`/catalog-items?organizationId=${encodeURIComponent(organizationId)}`);
          setProducts(Array.isArray(rows) ? rows.filter(product => product.isActive && product.moderationStatus === 'APPROVED') : []);
        }
      }
    } catch (e) { setError(e instanceof Error ? e.message : 'Unable to load your collection.'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const choosePhotos = async (mode: 'add' | 'replace', replaceIndex?: number) => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) { Alert.alert('Permission required', 'Allow photo library access to choose collection images.'); return; }
    const remaining = Math.max(0, 3 - photos.length);
    if (mode === 'add' && remaining === 0) {
      Alert.alert('Maximum 3 images', 'You can upload up to 3 photos for one collection.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: mode === 'add',
      selectionLimit: mode === 'add' ? remaining : 1,
      quality: 0.82,
      base64: true,
    });
    if (result.canceled) return;
    const selected = result.assets.filter(asset => !!asset.base64)
      .map(asset => `data:${asset.mimeType || 'image/jpeg'};base64,${asset.base64}`);
    if (!selected.length) return;
    if (mode === 'replace' && typeof replaceIndex === 'number') {
      setPhotos(current => current.map((photo, index) => index === replaceIndex ? selected[0] : photo));
      setProductLinks(current => current.filter(link => link.imageUrl !== photos[replaceIndex]));
      return;
    }
    setPhotos(current => [...current, ...selected].slice(0, 3));
    setImageNames(current => [...current, ...selected.map(() => '')].slice(0, 3));
    if (result.assets.length > remaining) {
      Alert.alert('Maximum 3 images', `Only ${remaining} more image(s) can be added.`);
    }
  };

  const removePhoto = (index: number) => {
    Alert.alert('Remove image?', 'This image will be removed from your collection when you save.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => {
        const removedPhoto = photos[index];
        setPhotos(current => current.filter((_, photoIndex) => photoIndex !== index));
        setImageNames(current => current.filter((_, photoIndex) => photoIndex !== index));
        setProductLinks(current => current.filter(link => link.imageUrl !== removedPhoto));
      }},
    ]);
  };

  const save = async () => {
    if (!photos.length) {
      if (!item) { Alert.alert('No collection images', 'Add an image if you want to create a Trendy Collection.'); return; }
      setSaving(true);
      try {
        await apiRequest('/trendy-collections/mine', { method: 'DELETE' });
        setItem(null);
        setProductLinks([]);
        setIsActive(false);
        Alert.alert('Collection removed', 'Your Trendy Collection has been removed and will no longer appear to buyers.');
      } catch (e) { Alert.alert('Unable to remove collection', e instanceof Error ? e.message : 'Please try again.'); }
      finally { setSaving(false); }
      return;
    }
    if (imageNames.length !== photos.length || imageNames.some(name => name.trim().length < 3 || name.trim().length > 25)) {
      Alert.alert('Add a name for every image', 'Each image needs a name between 3 and 25 characters.');
      return;
    }
    const missingLinks = photos.filter(photo => !productLinks.some(link => link.imageUrl === photo && link.productId));
    if (missingLinks.length) { Alert.alert('Link every image to a product', 'Select one existing approved product for each collection image before saving.'); return; }
    if (new Set(productLinks.map(link => link.productId)).size !== photos.length) { Alert.alert('Different products required', 'Each collection image must link to a different product.'); return; }
    setSaving(true);
    try {
      const images: string[] = [];
      for (let index = 0; index < photos.length; index += 1) {
        const photo = photos[index];
        if (!photo.startsWith('data:')) {
          images.push(photo);
          continue;
        }
        const uploaded = await apiPost<Upload>('/upload', {
          filename: `trendy-collection-${Date.now()}-${index + 1}.jpg`,
          data: photo, label: 'TRENDY_COLLECTION',
        }, 120000);
        images.push(uploaded.url);
      }
      const saved = await apiRequest<Collection>('/trendy-collections/mine', {
        method: 'PUT',
        body: { imageUrl: images[0], images, imageNames: imageNames.map(name => name.trim()), productLinks: images.map((image, index) => ({ imageUrl: image, productId: productLinks.find(link => link.imageUrl === photos[index])!.productId })), isActive },
        timeoutMs: 180000,
      });
      setItem(saved);
      setPhotos(saved.images?.length ? saved.images.slice(0, 3) : [saved.imageUrl]);
      setImageNames((saved.images?.length ? saved.images.slice(0, 3) : [saved.imageUrl]).map((_, index) => String(saved.imageNames?.[index] || '')));
      setProductLinks(Array.isArray(saved.productLinks) ? saved.productLinks : []);
      setIsActive(!!saved.isActive);
      Alert.alert('Collection submitted', saved.status === 'PENDING'
        ? 'Your collection images have been sent for admin review. They will appear to buyers after approval.'
        : 'Your collection images have been saved.');
    } catch (e) { Alert.alert('Unable to save collection', e instanceof Error ? e.message : 'Please try again.'); }
    finally { setSaving(false); }
  };

  const toggleActive = async (value: boolean) => {
    if (!item || item.status !== 'APPROVED') { Alert.alert('Approval required', 'Your collection must be approved by an admin before you can publish it.'); return; }
    setSaving(true);
    try {
      const persistedImages = item.images?.length ? item.images.slice(0, 3) : [item.imageUrl];
      const persistedLinks = persistedImages.map((image, index) => ({ imageUrl: image, productId: productLinks.find(link => link.imageUrl === photos[index])?.productId || item.productLinks?.find(link => link.imageUrl === image)?.productId || '' })).filter(link => link.productId);
      if (imageNames.length !== persistedImages.length || imageNames.some(name => name.trim().length < 3 || name.trim().length > 25)) { Alert.alert('Add image names first', 'Every image needs a name between 3 and 25 characters.'); return; }
      if (persistedLinks.length !== persistedImages.length) { Alert.alert('Link products first', 'Link an approved product to every collection image before publishing.'); return; }
      const saved = await apiRequest<Collection>('/trendy-collections/mine', {
        method: 'PUT', body: { imageUrl: persistedImages[0], images: persistedImages, imageNames: persistedImages.map((_, index) => imageNames[index].trim()), productLinks: persistedLinks, isActive: value },
      });
      setItem(saved); setIsActive(saved.isActive);
    } catch (e) { Alert.alert('Unable to update status', e instanceof Error ? e.message : 'Please try again.'); }
    finally { setSaving(false); }
  };

  const displayedImages = photos.map(mediaUrl);
  const statusLabel = item?.status === 'APPROVED' ? 'Approved' : item?.status === 'REJECTED' ? 'Rejected' : item?.status === 'HIDDEN' ? 'Hidden by admin' : item ? 'Pending admin review' : 'Not submitted';
  const statusColor = item?.status === 'APPROVED' ? '#008F55' : item?.status === 'REJECTED' || item?.status === 'HIDDEN' ? '#B42318' : '#9A6708';

  return <View style={s.screen}>
    <AppHeader role="SUPPLIER" title="Trendy Collection" activeSection="profile" showLogo />
    {loading ? <ScrollView contentContainerStyle={s.content}><DetailSkeleton /></ScrollView> :
      <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
        {!!error && <View style={s.error}><Text style={s.errorText}>{error}</Text><Pressable onPress={() => void load()}><Text style={s.retry}>Retry</Text></Pressable></View>}
        <View style={s.card}>
          <View style={s.cardHead}><Text style={s.cardTitle}>Collection Gallery</Text><Text style={s.optional}>{displayedImages.length}/3 images</Text></View>
          <View style={s.gallery}>
            {displayedImages.map((uri,index)=><View key={`${index}-${uri.slice(-24)}`} style={[s.thumbWrap,index === 0 && s.coverThumb]}>
              <Image source={{uri}} style={s.thumb} resizeMode="cover"/>
              <View style={s.number}><Text style={s.numberText}>{index+1}</Text></View>
              <Pressable style={s.removePhoto} onPress={() => removePhoto(index)} disabled={saving} accessibilityRole="button" accessibilityLabel={`Remove image ${index + 1}`}>
                <MaterialCommunityIcons name="close" size={15} color="#fff"/>
              </Pressable>
              {index === 0 && <View style={s.coverBadge}><MaterialCommunityIcons name="crown" size={10} color="#fff"/><Text style={s.coverBadgeText}>Front · Cover</Text></View>}
              <TextInput
                value={imageNames[index] || ''}
                onChangeText={value => setImageNames(current => current.map((name, nameIndex) => nameIndex === index ? value : name))}
                placeholder="Image name (3–25 chars)"
                placeholderTextColor="#5C5852"
                maxLength={25}
                editable={!saving}
                style={s.imageNameInput}
              />
              <Pressable style={s.replacePhoto} onPress={() => void choosePhotos('replace',index)} disabled={saving}>
                <MaterialCommunityIcons name="refresh" size={13} color="#fff"/><Text style={s.changeText}>Replace</Text>
              </Pressable>
              <Pressable style={s.linkProductButton} onPress={() => setProductPickerIndex(index)} disabled={saving}>
                <MaterialCommunityIcons name="link-variant" size={12} color="#fff"/>
                <Text style={s.changeText} numberOfLines={1}>{products.find(product => product.id === productLinks.find(link => link.imageUrl === photos[index])?.productId)?.name || 'Link Product'}</Text>
              </Pressable>
            </View>)}
            {displayedImages.length < 3 && <Pressable style={s.addPhoto} onPress={() => void choosePhotos('add')} disabled={saving}>
              <MaterialCommunityIcons name="plus-circle-outline" size={27} color={purple}/>
              <Text style={s.addPhotoText}>Add Images</Text>
              <Text style={s.addPhotoHint}>Up to {3-displayedImages.length} more</Text>
            </Pressable>}
            {!displayedImages.length && <Text style={s.hint}>No collection images added. You can keep this section empty or add up to 3 images.</Text>}
          </View>
          {item && <View style={s.statusBox}><View style={{flex:1}}><Text style={s.statusTitle}>Admin review status</Text><Text style={[s.statusValue,{color:statusColor}]}>{statusLabel}</Text>{!!item.moderationNote && <Text style={s.moderationNote}>{item.moderationNote}</Text>}</View><MaterialCommunityIcons name={item.status === 'APPROVED' ? 'check-decagram' : 'clock-outline'} size={22} color={statusColor}/></View>}
          <View style={s.activeRow}><View style={{flex:1}}><Text style={s.statusTitle}>Publish collection</Text><Text style={s.mutedSmall}>{item?.status === 'APPROVED' ? 'Show or hide your approved collection on the buyer home page.' : 'Available after admin approval.'}</Text></View><Switch value={isActive} onValueChange={toggleActive} disabled={saving || item?.status !== 'APPROVED'} trackColor={{false:'#E9DCCB',true:'#E9DCCB'}} thumbColor={isActive ? purple : '#FDFCF8'}/></View>
          <Pressable style={[s.save,saving && {opacity:0.65}]} onPress={() => void save()} disabled={saving}>{saving ? <ActivityIndicator color="#fff"/> : <><MaterialCommunityIcons name="cloud-upload-outline" size={17} color="#fff"/><Text style={s.saveText}>{!photos.length && item ? 'Remove Collection' : item ? 'Save Gallery' : 'Submit Collection'}</Text></>}</Pressable>
        </View>
        <Text style={s.footnote}>Maximum 3 images per supplier. New or edited galleries require admin approval before appearing publicly.</Text>
      </ScrollView>}
    <Modal visible={productPickerIndex !== null} transparent animationType="slide" onRequestClose={() => setProductPickerIndex(null)}>
      <View style={s.modalBackdrop}>
        <View style={s.productPicker}>
          <View style={s.pickerHeader}><Text style={s.pickerTitle}>Link an Existing Product</Text><Pressable onPress={() => setProductPickerIndex(null)}><MaterialCommunityIcons name="close" size={23} color="#17181C"/></Pressable></View>
          <Text style={s.pickerHint}>Choose a different approved product for this collection image.</Text>
          <ScrollView style={{maxHeight:420}} keyboardShouldPersistTaps="handled">
            {products.filter(product => !productLinks.some(link => link.productId === product.id && link.imageUrl !== photos[productPickerIndex ?? -1])).map(product => (
              <Pressable key={product.id} style={s.productOption} onPress={() => {
                if (productPickerIndex === null) return;
                const imageUrl = photos[productPickerIndex];
                setProductLinks(current => [...current.filter(link => link.imageUrl !== imageUrl && link.productId !== product.id), { imageUrl, productId: product.id }]);
                setProductPickerIndex(null);
              }}>
                {!!product.imageUrl && <Image source={{uri:mediaUrl(product.imageUrl)}} style={s.productOptionImage}/>}
                <View style={{flex:1}}><Text style={s.productOptionName}>{product.name}</Text><Text style={s.productOptionMeta}>{product.businessCategory || product.itemType || 'Catalog product'}</Text></View>
                <MaterialCommunityIcons name="chevron-right" size={20} color="#6E685F"/>
              </Pressable>
            ))}
            {!products.length && <Text style={s.pickerEmpty}>No approved products found. Add and get a product approved in Product & Portfolio first.</Text>}
          </ScrollView>
        </View>
      </View>
    </Modal>
    <AppBottomNav role="SUPPLIER" activeSection="profile" onNavigate={section => { if(section === 'home') router.replace('/workspace?role=SUPPLIER' as any); else router.push({pathname:'/supplier/[section]',params:{section:section === 'profile' ? 'business-profile' : section}} as any); }}/>
  </View>;
}

const s=StyleSheet.create({
 screen:{flex:1,backgroundColor:ui.canvas},content:{padding:14,paddingBottom:28,gap:13,maxWidth:840,width:'100%',alignSelf:'center'},
 linkProductButton:{position:'absolute',left:6,right:6,bottom:42,minHeight:27,borderRadius:7,backgroundColor:'rgba(214,139,14,0.92)',paddingHorizontal:5,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:4},
 removePhoto:{position:'absolute',top:6,right:6,width:25,height:25,borderRadius:13,backgroundColor:'rgba(190,24,93,0.95)',alignItems:'center',justifyContent:'center',zIndex:2},
 modalBackdrop:{flex:1,backgroundColor:'rgba(16,24,40,0.45)',justifyContent:'flex-end'},productPicker:{backgroundColor:'#fff',borderTopLeftRadius:22,borderTopRightRadius:22,padding:18,paddingBottom:28},pickerHeader:{flexDirection:'row',alignItems:'center',justifyContent:'space-between'},pickerTitle:{fontSize:17,fontWeight:'900',color:'#17181C'},pickerHint:{fontSize:12,color:'#6E685F',marginTop:5,marginBottom:12},productOption:{minHeight:66,borderBottomWidth:1,borderBottomColor:'#FDFCF8',flexDirection:'row',alignItems:'center',gap:12,paddingVertical:9},productOptionImage:{width:48,height:48,borderRadius:8,backgroundColor:'#FDFCF8'},productOptionName:{fontSize:13,fontWeight:'800',color:'#17181C'},productOptionMeta:{fontSize:11,color:'#6E685F',marginTop:3},pickerEmpty:{padding:18,textAlign:'center',fontSize:12,color:'#6E685F'},
 center:{flex:1,alignItems:'center',justifyContent:'center',gap:9},intro:{backgroundColor:'#FDFCF8',borderRadius:13,padding:13,flexDirection:'row',alignItems:'center',gap:11},introIcon:{width:42,height:42,borderRadius:12,backgroundColor:'#fff',alignItems:'center',justifyContent:'center'},title:{fontSize:15,fontWeight:'900',color:'#17181C'},muted:{fontSize:11,color:'#6E685F',lineHeight:17},mutedSmall:{fontSize:10,color:'#6E685F',lineHeight:15,marginTop:3},
 card:{backgroundColor:'#fff',borderRadius:14,borderWidth:1,borderColor:'#E9DCCB',padding:13,gap:10},cardHead:{flexDirection:'row',alignItems:'center',justifyContent:'space-between'},cardTitle:{fontSize:14,fontWeight:'900',color:'#17181C'},optional:{fontSize:10,color:'#6E685F'},imageSizeNotice:{fontSize:11,fontWeight:'800',color:'#E32636',marginTop:-5,marginBottom:1},gallery:{flexDirection:'row',flexWrap:'wrap',gap:8,alignItems:'flex-start'},thumbWrap:{width:'48%',aspectRatio:4/5,borderRadius:10,overflow:'hidden',backgroundColor:'#FDFCF8',borderWidth:1,borderColor:'#E9DCCB',position:'relative'},coverThumb:{borderWidth:2,borderColor:purple},thumb:{width:'100%',height:'100%'},number:{position:'absolute',top:6,left:6,width:22,height:22,borderRadius:12,backgroundColor:'rgba(0,0,0,0.68)',alignItems:'center',justifyContent:'center'},numberText:{fontSize:11,color:'#fff',fontWeight:'900'},coverBadge:{position:'absolute',top:6,left:32,backgroundColor:purple,borderRadius:10,paddingHorizontal:6,paddingVertical:4,flexDirection:'row',alignItems:'center',gap:3},coverBadgeText:{fontSize:8,fontWeight:'900',color:'#fff'},imageNameInput:{position:'absolute',left:6,right:6,bottom:76,height:30,borderRadius:7,backgroundColor:'rgba(255,255,255,0.96)',paddingHorizontal:8,paddingVertical:0,fontSize:10,fontWeight:'700',color:'#17181C',borderWidth:1,borderColor:'#E9DCCB'},replacePhoto:{position:'absolute',bottom:6,left:6,right:6,minHeight:29,borderRadius:7,backgroundColor:'rgba(23, 24, 28,0.86)',flexDirection:'row',alignItems:'center',justifyContent:'center',gap:4},changeText:{fontSize:10,fontWeight:'800',color:'#fff'},addPhoto:{width:'48%',aspectRatio:4/5,borderRadius:10,borderWidth:1.5,borderStyle:'dashed',borderColor:purple,backgroundColor:'#FDFCF8',alignItems:'center',justifyContent:'center',padding:5,gap:5},addPhotoText:{fontSize:11,fontWeight:'900',color:purple,textAlign:'center'},addPhotoHint:{fontSize:9,color:'#6E685F',textAlign:'center'},hint:{fontSize:10,color:'#6E685F'},statusBox:{backgroundColor:'#FDFCF8',borderRadius:10,padding:11,flexDirection:'row',alignItems:'center',borderWidth:1,borderColor:'#E9DCCB'},statusTitle:{fontSize:12,fontWeight:'800',color:'#17181C'},statusValue:{fontSize:11,fontWeight:'800',marginTop:3},moderationNote:{fontSize:10,color:'#6E685F',marginTop:4},activeRow:{flexDirection:'row',alignItems:'center',paddingVertical:7,borderTopWidth:1,borderTopColor:'#FDFCF8'},save:{height:45,backgroundColor:purple,borderRadius:10,alignItems:'center',justifyContent:'center',flexDirection:'row',gap:8,marginTop:2},saveText:{fontSize:12,fontWeight:'900',color:'#fff'},footnote:{fontSize:10,color:'#6E685F',lineHeight:15,textAlign:'center',paddingHorizontal:8},error:{backgroundColor:'#FEF3F2',padding:12,borderRadius:9},errorText:{fontSize:11,color:'#B42318'},retry:{fontSize:11,color:purple,fontWeight:'900',marginTop:5}
});
