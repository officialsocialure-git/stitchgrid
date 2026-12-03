import { ui } from '@/theme/ui';
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as SecureStore from 'expo-secure-store';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { apiGet } from '@/services/api';
import { AppHeader } from '@/components/layout/AppHeader';
import { AppBottomNav } from '@/components/navigation/AppBottomNav';

const PURPLE = ui.accent;

type ProfileResponse = { supplierProfile?: { businessCategories?: { category: string }[] } | null };

export default function SupplierCategoryManagementScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ category?: string }>();
  const [categories, setCategories] = useState<string[]>([]);
  const [active, setActive] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const raw = await SecureStore.getItemAsync('sg_membership');
      if (!raw) throw new Error('Supplier session not found. Please sign in again.');
      const membership = JSON.parse(raw);
      const id = membership.organizationId || membership.organization?.id;
      if (!id || membership.role !== 'SUPPLIER') throw new Error('An active supplier account is required.');
      const profile = await apiGet<ProfileResponse>(`/organization-profile?organizationId=${encodeURIComponent(id)}`);
      const names = (profile.supplierProfile?.businessCategories || []).map(item => item.category);
      setCategories(names);
      setActive(current => names.includes(params.category || '') ? (params.category as string) : names.includes(current) ? current : names[0] || '');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load selected categories.');
    } finally { setLoading(false); }
  }, [params.category]);

  useEffect(() => { void load(); }, [load]);

  const navigate = (section: string) => {
    if (section === 'home') router.replace('/workspace?role=SUPPLIER' as any);
    else router.replace({ pathname: '/supplier/[section]', params: { section: section === 'profile' ? 'business-profile' : section } } as any);
  };

  const open = (section: 'catalog' | 'manufacturing-capabilities') => {
    const target = section === 'catalog' && active === 'Fabrics' ? 'fabric-catalog' : section === 'catalog' && active === 'Trims' ? 'trims-catalog' : section;
    router.push({ pathname: '/supplier/[section]', params: { section: target, category: active } } as any);
  };


  return (
    <View style={s.screen}>
      <AppHeader role="SUPPLIER" title="Manufacturing Capabilities" isBack showLogo/>
      {loading ? <View style={s.center}><ActivityIndicator size="large" color={PURPLE}/><Text style={s.muted}>Loading your categories…</Text></View> :
        <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
          <Text style={s.heading}>Manufacturing Capabilities</Text>
          <Text style={s.subtitle}>Add your category-wise products and production details.</Text>
          {!!error && <Text style={s.error}>{error}</Text>}
          {!categories.length ? <View style={s.empty}><MaterialCommunityIcons name="shape-outline" size={35} color={PURPLE}/><Text style={s.emptyTitle}>No business categories selected</Text><Text style={s.muted}>Select at least one business category to continue.</Text><Pressable style={s.emptyButton} onPress={() => router.replace({ pathname:'/supplier/[section]',params:{section:'business-categories'} } as any)}><Text style={s.emptyButtonText}>Select Categories</Text></Pressable></View> :
            <>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.tabs}>
                {categories.map(category => <Pressable key={category} onPress={() => setActive(category)} style={[s.tab, active === category && s.tabActive]}><Text style={[s.tabText, active === category && s.tabTextActive]}>{category}</Text></Pressable>)}
              </ScrollView>
              <Pressable onPress={() => open('catalog')} style={({pressed})=>[s.card,pressed&&s.pressed]}>
                <View style={s.cardIcon}><MaterialCommunityIcons name="cube-outline" size={29} color={PURPLE}/></View>
                <View style={s.cardCopy}><Text style={s.cardTitle}>Products & Portfolio</Text><Text style={s.cardSubtitle}>Showcase your {active.toLowerCase()} products, categories and previous work</Text></View>
                <MaterialCommunityIcons name="chevron-right" size={25} color="#667085"/>
              </Pressable>
              <Pressable onPress={() => open('manufacturing-capabilities')} style={({pressed})=>[s.card,pressed&&s.pressed]}>
                <View style={s.cardIcon}><MaterialCommunityIcons name="cog-outline" size={29} color={PURPLE}/></View>
                <View style={s.cardCopy}><Text style={s.cardTitle}>Manufacturing Capabilities</Text><Text style={s.cardSubtitle}>Manage {active.toLowerCase()} capacity, MOQ, services and production details</Text></View>
                <MaterialCommunityIcons name="chevron-right" size={25} color="#667085"/>
              </Pressable>
            </>
          }
        </ScrollView>
      }
      <AppBottomNav role="SUPPLIER" activeSection="profile" onNavigate={navigate}/>
    </View>
  );
}

const s=StyleSheet.create({
 screen:{flex:1,backgroundColor:ui.canvas},content:{padding:15,paddingBottom:28,gap:14,maxWidth:840,width:'100%',alignSelf:'center'},
 heading:{fontSize:22,fontWeight:'900',color:'#202B3C'},subtitle:{fontSize:14,lineHeight:20,color:'#667085',marginTop:-8},
 tabs:{gap:7,paddingVertical:5},tab:{minWidth:90,paddingHorizontal:17,paddingVertical:11,borderRadius:24,backgroundColor:'#fff',borderWidth:1,borderColor:'#E8E3F2',alignItems:'center'},tabActive:{backgroundColor:PURPLE,borderColor:PURPLE},tabText:{fontSize:13,fontWeight:'800',color:'#344054'},tabTextActive:{color:'#fff'},
 card:{minHeight:105,backgroundColor:'#fff',borderRadius:17,borderWidth:1,borderColor:'#E8E3F2',padding:14,flexDirection:'row',alignItems:'center',gap:12},pressed:{opacity:.75,transform:[{scale:.99}]},cardIcon:{width:62,height:62,borderRadius:20,backgroundColor:'#F2EDFF',alignItems:'center',justifyContent:'center'},cardCopy:{flex:1,gap:5},cardTitle:{fontSize:16,fontWeight:'900',color:'#202B3C'},cardSubtitle:{fontSize:12,lineHeight:17,color:'#596579'},
 center:{flex:1,alignItems:'center',justifyContent:'center',gap:9},muted:{fontSize:13,color:'#87909F'},error:{color:'#B42318',fontSize:12},empty:{alignItems:'center',padding:28,gap:9,backgroundColor:'#fff',borderRadius:16},emptyTitle:{fontSize:16,fontWeight:'900',color:'#202B3C'},emptyButton:{backgroundColor:PURPLE,paddingHorizontal:18,paddingVertical:11,borderRadius:10,marginTop:5},emptyButtonText:{color:'#fff',fontWeight:'800',fontSize:13}
});
