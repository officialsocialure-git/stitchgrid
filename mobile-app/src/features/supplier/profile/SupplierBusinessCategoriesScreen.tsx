import { ui } from '@/theme/ui';
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as SecureStore from 'expo-secure-store';
import { useRouter } from 'expo-router';
import { apiGet, apiRequest } from '@/services/api';
import { AppHeader } from '@/components/layout/AppHeader';

const PURPLE = ui.accent;
const OPTIONS = [
  { name: 'Garments', description: 'Manufacturing of finished garments (T-shirts, Shirts, Dresses, etc.)', icon: 'tshirt-crew-outline' },
  { name: 'Fabrics', description: 'Manufacturing or sourcing of fabrics (Cotton, Denim, Polyester, etc.)', icon: 'texture-box' },
  { name: 'Sampling', description: 'Sample development and pattern making (Proto, Fit, Size Set, etc.)', icon: 'tshirt-v' },
  { name: 'Trims', description: 'Supply of garment accessories (Buttons, Zippers, Labels, Threads, etc.)', icon: 'circle-outline' },
] as const;

type ProfileResponse = { supplierProfile?: { businessCategories?: { category: string }[] } | null };

export default function SupplierBusinessCategoriesScreen() {
  const router = useRouter();
  const [organizationId, setOrganizationId] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const raw = await SecureStore.getItemAsync('sg_membership');
      if (!raw) throw new Error('Supplier session not found. Please sign in again.');
      const membership = JSON.parse(raw);
      const id = membership.organizationId || membership.organization?.id;
      if (!id || membership.role !== 'SUPPLIER') throw new Error('An active supplier account is required.');
      setOrganizationId(id);
      const profile = await apiGet<ProfileResponse>(`/organization-profile?organizationId=${encodeURIComponent(id)}`);
      setSelected((profile.supplierProfile?.businessCategories || []).map(item => item.category).filter(name => OPTIONS.some(option => option.name === name)));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load business categories.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const toggle = (category: string) => setSelected(current =>
    current.includes(category) ? current.filter(item => item !== category) : [...current, category]
  );

  const save = async () => {
    if (!organizationId) return Alert.alert('Session expired', 'Please sign in again.');
    if (!selected.length) return Alert.alert('Select a business category', 'Choose at least one category your company works in.');
    setSaving(true);
    try {
      await apiRequest('/organization-profile', { method: 'PUT', body: { organizationId, businessCategories: selected } });
      router.replace({ pathname: '/supplier/[section]', params: { section: 'supplier-category-management' } } as any);
    } catch (e) {
      Alert.alert('Save failed', e instanceof Error ? e.message : 'Unable to save business categories.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={s.screen}>
      <AppHeader role="SUPPLIER" title="Business Categories" isBack showLogo />
      {loading ? <View style={s.center}><ActivityIndicator size="large" color={PURPLE}/><Text style={s.muted}>Loading business categories…</Text></View> :
        <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
          <Text style={s.heading}>Business Categories</Text>
          <Text style={s.subtitle}>Select all business types your company works in.</Text>
          {!!error && <Text style={s.error}>{error}</Text>}
          <View style={s.list}>
            {OPTIONS.map(option => {
              const active = selected.includes(option.name);
              return <Pressable key={option.name} onPress={() => toggle(option.name)} style={[s.option, active && s.optionActive]}>
                <View style={s.icon}><MaterialCommunityIcons name={option.icon as any} size={25} color={PURPLE}/></View>
                <View style={s.copy}><Text style={s.name}>{option.name}</Text><Text style={s.description}>{option.description}</Text></View>
                <MaterialCommunityIcons name={active ? 'checkbox-marked' : 'checkbox-blank-outline'} size={22} color={active ? PURPLE : '#A8AFBC'}/>
              </Pressable>;
            })}
          </View>
          <Pressable onPress={() => void save()} disabled={saving} style={[s.save, saving && { opacity: .65 }]}>
            {saving ? <ActivityIndicator color="#fff"/> : <Text style={s.saveText}>Save & Continue</Text>}
          </Pressable>
        </ScrollView>
      }
    </View>
  );
}

const s = StyleSheet.create({
  screen:{flex:1,backgroundColor:ui.canvas}, content:{padding:16,paddingBottom:30,gap:14,maxWidth:840,width:'100%',alignSelf:'center'},
  heading:{fontSize:22,fontWeight:'900',color:'#202B3C'}, subtitle:{fontSize:14,lineHeight:21,color:'#667085',marginTop:-8},
  list:{gap:11,marginTop:8}, option:{minHeight:96,backgroundColor:'#fff',borderWidth:1,borderColor:'#E7E2F3',borderRadius:17,padding:13,flexDirection:'row',alignItems:'center',gap:12},
  optionActive:{borderColor:PURPLE,backgroundColor:'#FCFAFF'}, icon:{width:54,height:54,borderRadius:17,backgroundColor:'#F2EDFF',alignItems:'center',justifyContent:'center'},
  copy:{flex:1,gap:4}, name:{fontSize:15,fontWeight:'900',color:'#202B3C'}, description:{fontSize:12,lineHeight:17,color:'#596579'},
  save:{height:50,backgroundColor:PURPLE,borderRadius:13,alignItems:'center',justifyContent:'center',marginTop:16}, saveText:{color:'#fff',fontSize:15,fontWeight:'900'},
  center:{flex:1,alignItems:'center',justifyContent:'center',gap:9},muted:{fontSize:13,color:'#87909F'},error:{color:'#B42318',fontSize:12}
});
