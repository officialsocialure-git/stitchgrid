import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, Image, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { apiGet } from '@/services/api';
import { getWishlistIds, removeWishlistProduct } from '@/services/wishlist/wishlistService';
import { API_BASE_URL } from '@/services/api';
import { AppHeader } from '@/components/layout/AppHeader';
import { AppBottomNav } from '@/components/navigation/AppBottomNav';
import { ProductGridSkeleton } from '@/components/Skeleton';
import { ui } from '@/theme/ui';

type FavoriteProduct = {
  id: string;
  name: string;
  imageUrl?: string | null;
  images?: { imageUrl: string }[];
  unitPrice?: number | string | null;
  maxUnitPrice?: number | string | null;
  currency?: string;
  moq?: number | null;
  businessCategory?: string | null;
  fabricDetails?: Record<string, any> | null;
  trimDetails?: Record<string, any> | null;
  productDetails?: Record<string, any> | null;
  supplierProfile?: { organization?: { id?: string; name?: string; city?: string | null; country?: string | null; verificationStatus?: string } };
};

const imageUrl = (value?: string | null) => !value ? '' : /^https?:\/\//i.test(value) ? value : `${API_BASE_URL.replace(/\/api\/?$/, '')}${value.startsWith('/') ? '' : '/'}${value}`;
const money = (value?: number | string | null) => value == null || value === '' ? 'Price on request' : `₹${Number(value).toLocaleString('en-IN')}`;

export default function BuyerWishlistScreen({ guestMode = false }: { guestMode?: boolean }) {
  const router = useRouter();
  const [items, setItems] = useState<FavoriteProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [removingId, setRemovingId] = useState('');

  const loadWishlist = useCallback(async (refresh = false) => {
    if (refresh) setRefreshing(true); else setLoading(true);
    try {
      const ids = await getWishlistIds(guestMode);
      const products = await Promise.all(ids.map(async id => {
        try { return await apiGet<FavoriteProduct>(`/products/${encodeURIComponent(id)}`); }
        catch { return null; }
      }));
      setItems(products.filter((item): item is FavoriteProduct => Boolean(item?.id)));
    } catch (error) {
      Alert.alert('Wishlist unavailable', error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [guestMode]);

  useFocusEffect(useCallback(() => { void loadWishlist(); }, [loadWishlist]));

  const removeFavorite = async (id: string) => {
    const previous = items;
    setItems(current => current.filter(item => item.id !== id));
    setRemovingId(id);
    try { await removeWishlistProduct(id, guestMode); }
    catch (error) {
      setItems(previous);
      Alert.alert('Could not update wishlist', error instanceof Error ? error.message : 'Please try again.');
    } finally { setRemovingId(''); }
  };

  const renderProduct = (product: FavoriteProduct) => {
    const org = product.supplierProfile?.organization;
    const photo = product.imageUrl || product.images?.[0]?.imageUrl;
    const price = money(product.unitPrice);
    const maxPrice = product.maxUnitPrice != null ? `–${money(product.maxUnitPrice).replace('₹', '')}` : '';
    const isVerified = org?.verificationStatus === 'APPROVED';
    const stockType = product.fabricDetails?.stockType || product.trimDetails?.stockType || product.productDetails?.stockType;
    const stockLabel = String(stockType || '').toUpperCase() === 'READY_STOCK' ? 'In Stock' : 'Available on request';
    const unit = product.businessCategory === 'Fabrics' ? 'metres' : 'pcs';
    return <View key={product.id} style={s.card}>
      <Pressable style={s.photoWrap} onPress={() => router.push({ pathname: '/buyer/product/[productId]', params: { productId: product.id } } as any)}>
        {photo ? <Image source={{ uri: imageUrl(photo) }} style={s.photo} resizeMode="cover" /> : <View style={s.noPhoto}><MaterialCommunityIcons name="image-outline" size={34} color="#A3A3A3"/></View>}
        <View style={s.stock}><View style={s.stockDot}/><Text style={s.stockText}>{stockLabel}</Text></View>
      </Pressable>
      <View style={s.info}>
        <Text numberOfLines={1} style={s.productName}>{product.name}</Text>
        <View style={s.supplierRow}>
          <Text numberOfLines={1} style={s.supplierName}>{org?.name || 'Supplier'}</Text>
          {isVerified ? <><MaterialCommunityIcons name="check-decagram" size={14} color="#10A765"/><Text style={s.verified}>Verified supplier</Text></> : null}
        </View>
        <Text numberOfLines={1} style={s.price}>{price}{maxPrice ? <Text style={s.priceRange}>{maxPrice}</Text> : null}<Text style={s.unit}> / {product.businessCategory === 'Fabrics' ? 'metre' : 'piece'}</Text></Text>
        <View style={s.metaRow}>
          <MaterialCommunityIcons name="package-variant-closed" size={15} color="#4B5563"/>
          <Text numberOfLines={1} style={s.metaText}>MOQ {product.moq ? Number(product.moq).toLocaleString('en-IN') : 'On request'} {unit}</Text>
          <View style={s.metaDivider}/>
          <MaterialCommunityIcons name="map-marker-outline" size={16} color="#4B5563"/>
          <Text numberOfLines={1} style={s.metaText}>{org?.city || org?.country || 'India'}</Text>
        </View>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${product.name} from wishlist`} style={s.heart} onPress={() => void removeFavorite(product.id)} disabled={removingId === product.id}>
        {removingId === product.id ? <ActivityIndicator size="small" color="#F43F5E"/> : <MaterialCommunityIcons name="heart" size={22} color="#F43F5E"/>}
      </Pressable>
    </View>;
  };

  return <View style={s.screen}>
    <AppHeader role="BUYER" showLogo showCart guestMode={guestMode} />
    <View style={s.pageHeader}>
      <Pressable onPress={() => router.back()} style={s.back} accessibilityRole="button" accessibilityLabel="Go back"><MaterialCommunityIcons name="arrow-left" size={25} color="#111827"/></Pressable>
      <Text style={s.title}>My Wishlist</Text>
    </View>
    <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void loadWishlist(true)} tintColor={ui.accent} colors={[ui.accent]}/>}>
      <View style={s.syncBanner}>
        <MaterialCommunityIcons name="sync" size={30} color={ui.accent}/>
        <View style={s.syncCopy}><Text style={s.syncTitle}>{guestMode ? 'Your saved items are stored on this device' : 'Saved items stay in sync across your devices'}</Text><Text style={s.syncSubtitle}>{guestMode ? 'Log in to sync your wishlist across devices.' : 'Your wishlist is automatically updated.'}</Text></View>
        {guestMode ? <Pressable onPress={() => router.push('/login' as any)}><Text style={s.loginLink}>Log in</Text></Pressable> : null}
      </View>
      <View style={s.countRow}><Text style={s.count}>{items.length} saved items</Text><View style={s.sort}><Text style={s.sortText}>Recently added</Text><MaterialCommunityIcons name="chevron-down" size={18} color="#374151"/></View></View>
      {loading ? <ProductGridSkeleton count={4}/> : items.length ? <View style={s.grid}>{items.map(renderProduct)}</View> :
        <View style={s.empty}><MaterialCommunityIcons name="heart-outline" size={46} color="#A78BFA"/><Text style={s.emptyTitle}>Your wishlist is empty</Text><Text style={s.emptyText}>Save products from the marketplace and they’ll appear here.</Text><Pressable style={s.exploreButton} onPress={() => router.replace(guestMode ? '/buyer/products?guest=1' as any : '/buyer/products' as any)}><Text style={s.exploreText}>Explore Products</Text></Pressable></View>}
    </ScrollView>
    <AppBottomNav role="BUYER" activeSection="wishlist" guestMode={guestMode} onNavigate={section => {
      if (guestMode) {
        if (section === 'home') router.replace('/buyer/products?guest=1' as any);
        else router.push('/login' as any);
        return;
      }
      if (section === 'home') router.replace('/workspace?role=BUYER' as any);
      else if (section === 'categories') router.push('/buyer/categories' as any);
      else if (section === 'orders') router.push({ pathname: '/buyer/[section]', params: { section: 'orders' } } as any);
      else if (section === 'chat') router.push({ pathname: '/buyer/[section]', params: { section: 'chat' } } as any);
      else if (section === 'profile') router.push('/buyer/profile' as any);
    }}/>
  </View>;
}

const s = StyleSheet.create({
  screen:{flex:1,backgroundColor:'#FFFFFF'},
  pageHeader:{height:58,flexDirection:'row',alignItems:'center',paddingHorizontal:16,borderBottomWidth:1,borderBottomColor:'#F0EDF5',gap:12},
  back:{width:30,height:42,alignItems:'flex-start',justifyContent:'center'},
  title:{fontSize:20,fontWeight:'800',color:'#111827'},
  content:{paddingHorizontal:16,paddingTop:16,paddingBottom:24,gap:18},
  syncBanner:{minHeight:76,borderRadius:16,backgroundColor:'#F2E9FF',paddingHorizontal:15,paddingVertical:12,flexDirection:'row',alignItems:'center',gap:13},
  syncCopy:{flex:1,gap:4},
  syncTitle:{fontSize:13,fontWeight:'800',color:'#21133E'},
  syncSubtitle:{fontSize:12,color:'#625879'},
  loginLink:{fontSize:12,fontWeight:'800',color:ui.accent,paddingHorizontal:4},
  countRow:{flexDirection:'row',alignItems:'center',justifyContent:'space-between'},
  count:{fontSize:16,fontWeight:'800',color:'#111827'},
  sort:{height:38,minWidth:142,borderWidth:1,borderColor:'#E5E1EC',borderRadius:13,paddingHorizontal:12,flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8},
  sortText:{fontSize:12,color:'#202536',fontWeight:'600'},
  grid:{flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between',rowGap:14},
  card:{width:'48.6%',borderRadius:17,borderWidth:1,borderColor:'#E8E5ED',backgroundColor:'#FFFFFF',overflow:'hidden'},
  photoWrap:{height:174,backgroundColor:'#F4F2F7'},
  photo:{width:'100%',height:'100%'},
  noPhoto:{flex:1,alignItems:'center',justifyContent:'center'},
  stock:{position:'absolute',left:9,bottom:9,backgroundColor:'#10A765',borderRadius:14,paddingHorizontal:9,paddingVertical:5,flexDirection:'row',alignItems:'center',gap:5},
  stockDot:{width:6,height:6,borderRadius:3,backgroundColor:'#FFFFFF'},
  stockText:{fontSize:10,fontWeight:'800',color:'#FFFFFF'},
  info:{paddingHorizontal:10,paddingTop:8,paddingBottom:10,gap:5},
  productName:{fontSize:13,fontWeight:'800',color:'#111827'},
  supplierRow:{flexDirection:'row',alignItems:'center',gap:4},
  supplierName:{fontSize:10,color:'#4B5563',maxWidth:'54%'},
  verified:{fontSize:9,color:'#10A765',fontWeight:'700',flexShrink:1},
  price:{fontSize:15,fontWeight:'900',color:ui.accent},
  priceRange:{fontSize:13,fontWeight:'800',color:ui.accent},
  unit:{fontSize:10,fontWeight:'500',color:'#111827'},
  metaRow:{flexDirection:'row',alignItems:'center',gap:4},
  metaText:{fontSize:9,color:'#374151',flexShrink:1},
  metaDivider:{height:16,width:1,backgroundColor:'#D1D5DB',marginHorizontal:3},
  heart:{position:'absolute',right:9,top:9,width:34,height:34,borderRadius:17,backgroundColor:'#FFFFFF',alignItems:'center',justifyContent:'center'},
  empty:{alignItems:'center',paddingVertical:60,paddingHorizontal:22,gap:10},
  emptyTitle:{fontSize:18,fontWeight:'800',color:'#111827'},
  emptyText:{fontSize:13,color:'#6B7280',textAlign:'center',lineHeight:19},
  exploreButton:{marginTop:8,backgroundColor:ui.accent,borderRadius:12,paddingHorizontal:20,paddingVertical:12},
  exploreText:{color:'#FFFFFF',fontWeight:'800',fontSize:13},
});
