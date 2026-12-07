import { ui } from '@/theme/ui';
import { DetailSkeleton } from '@/components/Skeleton';
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Dimensions, Image, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as SecureStore from 'expo-secure-store';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { apiGet, apiPost, API_BASE_URL } from '@/services/api';
import { AppHeader } from '@/components/layout/AppHeader';
import { AppBottomNav } from '@/components/navigation/AppBottomNav';
import CreateRfqModal from '@/features/buyer/sourcing/CreateRfqModal';

type Tab = 'Overview' | 'Products' | 'Capabilities' | 'Factory' | 'Reviews';
type Media = { id: string; mediaType: string; url: string; sortOrder: number };
type Catalog = { id: string; name: string; itemType: string; businessCategory?: string | null; imageUrl?: string | null; images?: { id: string; imageUrl: string; sortOrder: number }[] };
type Certificate = { id: string; name: string; issuer?: string | null; category?: string | null; status: string };
type WorkforceResource = { id: string; resource: string; availability: 'IN_HOUSE' | 'OUTSOURCED' | 'NOT_AVAILABLE'; headcount?: number | null };
type PublicProfile = {
  id: string; name: string; businessType?: string | null; city?: string | null; country?: string | null;
  trendyCollection?: { id: string; name: string; description?: string | null; imageUrl: string } | null;
  address?: string | null; verificationStatus: string;
  supplierProfile?: {
    description?: string | null; yearsInBusiness?: number | null; productionCapacity?: number | null;
    minimumOrderQuantity?: number | null; fabricMinimumOrderQuantity?: number | null; sampleDevelopment?: boolean;
    categories: { id: string; category: string; imageUrl?: string | null }[];
    capabilities: { id: string; capabilityGroup: string; value: string }[];
    workforceResources?: WorkforceResource[];
    trimManufacturingCapabilities?: {
      expertise: string[]; processes: string[];
      production: { dailyCapacity?: number | null; monthlyCapacity?: number | null; capacityUnit: 'PCS' | 'SETS' | 'METERS'; minimumOrderQuantity?: number | null; maximumOrderQuantity?: number | null; productionLeadTimeDays?: number | null; sampleDevelopmentDays?: number | null };
      machinery: { equipment: string; available: boolean; quantity?: number | null }[];
      quality: string[]; certifications: string[]; customization: string[];
      workforce: { role: string; availability: 'IN_HOUSE' | 'OUTSOURCED' | 'NOT_AVAILABLE'; headcount?: number | null }[];
      factory: { areaSqFt?: number | null; productionLines?: number | null; employees?: number | null; experienceYears?: number | null };
    } | null;
    fabricManufacturingCapabilities?: {
      expertise: string[]; processes: string[];
      production: { dailyCapacity?: number | null; monthlyCapacity?: number | null; capacityUnit: 'METERS' | 'KG'; minimumOrderQuantity?: number | null; maximumOrderQuantity?: number | null; productionLeadTimeDays?: number | null; sampleDevelopmentDays?: number | null };
      machinery: { equipment: string; available: boolean; quantity?: number | null }[];
      quality: string[]; certifications: string[]; customization: string[];
      workforce?: { role: string; availability: 'IN_HOUSE' | 'OUTSOURCED' | 'NOT_AVAILABLE'; headcount?: number | null }[];
      factory: { areaSqFt?: number | null; productionLines?: number | null; employees?: number | null; experienceYears?: number | null };
    } | null;
    catalogItems: Catalog[]; certifications: Certificate[];
  } | null;
  businessMedia: Media[];
  publicRating: { average: number | null; count: number; breakdown: { rating: number; count: number }[] };
  publicReviews: { id: string; rating: number; comment?: string | null; createdAt: string; reviewerName: string }[];
  supplierTestimonials?: { id: string; customerName: string; rating: number; comment: string; createdAt: string }[];
};
const TABS: Tab[] = ['Overview', 'Products', 'Capabilities', 'Factory', 'Reviews'];
const PRODUCT_CATEGORY_ORDER = ['Garments', 'Fabrics', 'Trims', 'Sampling'] as const;
const P = ui.accent;
const mediaUrl = (url?: string | null) => !url ? '' : url.startsWith('http') ? url : `${API_BASE_URL.replace('/api', '')}${url.startsWith('/') ? '' : '/'}${url}`;
const getProductCategory = (item: Catalog) => {
  const value = (item.businessCategory || item.itemType || '').trim().toLowerCase();
  return PRODUCT_CATEGORY_ORDER.find(category => category.toLowerCase() === value) || '';
};

export default function BuyerSupplierProfileScreen() {
  const router = useRouter();
  const { organizationId, initialTab } = useLocalSearchParams<{ organizationId: string; initialTab?: string }>();
  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [tab, setTab] = useState<Tab>(initialTab === 'Products' ? 'Products' : 'Overview');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [rfqOpen, setRfqOpen] = useState(false);
  const [selectedProductImages, setSelectedProductImages] = useState<string[]>([]);
  const [selectedProductCategory, setSelectedProductCategory] = useState<string>('');
  const [selectedCapabilityCategory, setSelectedCapabilityCategory] = useState<string>('');
  const [buyerOrgId, setBuyerOrgId] = useState('');

  const load = useCallback(async () => {
    if (!organizationId) return;
    setLoading(true); setError('');
    try {
      const [data, membershipRaw] = await Promise.all([
        apiGet<PublicProfile>(`/suppliers/${encodeURIComponent(String(organizationId))}/profile`),
        SecureStore.getItemAsync('sg_membership'),
      ]);
      if (membershipRaw) {
        const membership = JSON.parse(membershipRaw);
        if (membership.role !== 'BUYER') throw new Error('Please sign in with a buyer account.');
        setBuyerOrgId(membership.organizationId || membership.organization?.id || '');
      }
      setProfile(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load supplier profile.');
    } finally { setLoading(false); }
  }, [organizationId]);

  useEffect(() => { void load(); }, [load]);

  const startChat = async () => {
    if (!profile || !buyerOrgId) {
      Alert.alert('Unable to start chat', 'Your buyer organization could not be identified. Please sign in again.');
      return;
    }
    try {
      const conversation = await apiPost<{ id: string }>('/conversations', {
        buyerOrgId, supplierOrgId: profile.id,
      });
      router.push({ pathname: '/buyer/[section]', params: { section: 'chat', conversationId: conversation.id } } as any);
    } catch (e) {
      Alert.alert('Chat unavailable', e instanceof Error ? e.message : 'Please try again.');
    }
  };

  const media = profile?.businessMedia || [];
  const cover = media.find(m => m.mediaType === 'COVER_PHOTO') || media.find(m => m.mediaType === 'COMPANY_PHOTO');
  const logo = media.find(m => m.mediaType === 'COMPANY_LOGO');
  const products = profile?.supplierProfile?.catalogItems || [];
  const categories = profile?.supplierProfile?.categories || [];
  const capabilities = profile?.supplierProfile?.capabilities || [];
  const availableProductCategories = PRODUCT_CATEGORY_ORDER.filter(category => products.some(item => getProductCategory(item) === category));
  const visibleProducts = products.filter(item => getProductCategory(item) === selectedProductCategory);
  const availableCapabilityCategories = PRODUCT_CATEGORY_ORDER.filter(category =>
    products.some(item => getProductCategory(item) === category) ||
    categories.some(item => item.category.trim().toLowerCase() === category.toLowerCase()) ||
    (category === 'Garments' && (!!profile?.supplierProfile?.productionCapacity || !!profile?.supplierProfile?.minimumOrderQuantity || !!profile?.supplierProfile?.workforceResources?.length)) ||
    (category === 'Fabrics' && !!profile?.supplierProfile?.fabricManufacturingCapabilities) ||
    (category === 'Trims' && !!profile?.supplierProfile?.trimManufacturingCapabilities) ||
    (category === 'Sampling' && !!profile?.supplierProfile?.sampleDevelopment)
  );

  useEffect(() => {
    if (availableProductCategories.length === 0) {
      setSelectedProductCategory('');
    } else if (!availableProductCategories.includes(selectedProductCategory as typeof PRODUCT_CATEGORY_ORDER[number])) {
      setSelectedProductCategory(availableProductCategories[0]);
    }
  }, [availableProductCategories.join('|'), selectedProductCategory]);

  useEffect(() => {
    if (availableCapabilityCategories.length === 0) {
      setSelectedCapabilityCategory('');
    } else if (!availableCapabilityCategories.includes(selectedCapabilityCategory as typeof PRODUCT_CATEGORY_ORDER[number])) {
      setSelectedCapabilityCategory(availableCapabilityCategories[0]);
    }
  }, [availableCapabilityCategories.join('|'), selectedCapabilityCategory]);

  return <View style={s.screen}>
    <AppHeader role="BUYER" isBack onBack={() => router.back()} title="Public Profile Preview" showLogo />
    {loading ? <ScrollView contentContainerStyle={s.content}><DetailSkeleton /></ScrollView>
    : error || !profile ? <View style={s.state}><MaterialCommunityIcons name="cloud-alert-outline" size={36} color="#98A2B3"/><Text style={s.errorTitle}>Couldn't load supplier profile</Text><Text style={s.muted}>{error || 'Supplier profile not found.'}</Text><Pressable style={s.retry} onPress={() => void load()}><Text style={s.retryText}>Try again</Text></Pressable></View>
    : <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={s.content}>
      <View style={s.hero}>
        {cover ? <Image source={{ uri: mediaUrl(cover.url) }} style={s.cover}/> : <View style={s.coverFallback}><MaterialCommunityIcons name="factory" size={44} color="#A99BCB"/><Text style={s.coverBrand}>STITCHGRID</Text><Text style={s.coverTagline}>Connect • Source • Produce • Deliver</Text></View>}
        <View style={s.profileIdentity}>
          {logo ? <Image source={{ uri: mediaUrl(logo.url) }} style={s.logo}/> : <View style={s.logoFallback}><MaterialCommunityIcons name="factory" size={25} color={P}/></View>}
          <View style={s.profileIdentityDetails}>
            <View style={s.nameRow}>
              <Text numberOfLines={2} style={s.name}>{profile.name}</Text>
              {profile.verificationStatus === 'APPROVED' && <MaterialCommunityIcons name="check-decagram" size={19} color={P}/>}
            </View>
            <Text style={s.type}>{profile.businessType || 'Garment Manufacturer'}</Text>
            <View style={[s.verified, profile.verificationStatus === 'APPROVED' ? s.verifiedApproved : s.verifiedPending]}>
              <MaterialCommunityIcons name="check-circle" size={13} color={profile.verificationStatus === 'APPROVED' ? '#16804A' : '#9A6700'}/>
              <Text style={[s.verifiedText,{color:profile.verificationStatus === 'APPROVED' ? '#16804A' : '#9A6700'}]}>{profile.verificationStatus === 'APPROVED' ? 'Verified Supplier' : 'Verification pending'}</Text>
            </View>
          </View>
        </View>
        <View style={s.profileMetaRow}>
          <Text style={s.meta}><MaterialCommunityIcons name="map-marker-outline" size={15} color="#667085"/> {profile.city || 'Location not added'}{profile.country ? `, ${profile.country}` : ''}</Text>
          <View style={s.metaDivider}/>
          <View style={s.ratingLine}><Text style={s.rating}>★ {profile.supplierTestimonials?.length ? (profile.supplierTestimonials.reduce((sum, item) => sum + item.rating, 0) / profile.supplierTestimonials.length).toFixed(1) : (profile.publicRating?.average != null ? profile.publicRating.average.toFixed(1) : '—')}</Text><Text style={s.mutedSmall}>({profile.supplierTestimonials?.length ? `${profile.supplierTestimonials.length} testimonials` : `${profile.publicRating?.count || 0} verified reviews`})</Text></View>
        </View>
        <View style={s.actions}>
          <Pressable style={s.primary} onPress={() => setRfqOpen(true)}><MaterialCommunityIcons name="send" size={16} color="#fff"/><Text style={s.primaryText}>Send Direct RFQ</Text></Pressable>
          <Pressable style={s.secondary} onPress={() => void startChat()}><MaterialCommunityIcons name="message-text-outline" size={16} color={P}/><Text style={s.secondaryText}>Message</Text></Pressable>
        </View>
      </View>
      <View style={s.statsStrip}>
        <View style={s.statCard}><MaterialCommunityIcons name="calendar-month-outline" size={24} color={P}/><Text style={s.statLabel}>Experience</Text><Text style={s.statValue}>{profile.supplierProfile?.yearsInBusiness != null ? `${profile.supplierProfile.yearsInBusiness}+ Yrs` : '—'}</Text></View>
        <View style={s.statCard}><MaterialCommunityIcons name="layers-outline" size={24} color={P}/><Text style={s.statLabel}>Capacity</Text><Text style={s.statValue}>{profile.supplierProfile?.productionCapacity ? `${Number(profile.supplierProfile.productionCapacity).toLocaleString('en-IN')}/mo` : profile.supplierProfile?.trimManufacturingCapabilities?.production.monthlyCapacity ? `${Number(profile.supplierProfile.trimManufacturingCapabilities.production.monthlyCapacity).toLocaleString('en-IN')}/mo` : profile.supplierProfile?.fabricManufacturingCapabilities?.production.monthlyCapacity ? `${Number(profile.supplierProfile.fabricManufacturingCapabilities.production.monthlyCapacity).toLocaleString('en-IN')}/mo` : '—'}</Text></View>
        <View style={s.statCard}><MaterialCommunityIcons name="cube-outline" size={24} color={P}/><Text style={s.statLabel}>Low MOQ</Text><Text style={s.statValue}>{profile.supplierProfile?.minimumOrderQuantity ? `${Number(profile.supplierProfile.minimumOrderQuantity).toLocaleString('en-IN')} pcs` : profile.supplierProfile?.trimManufacturingCapabilities?.production.minimumOrderQuantity ? `${Number(profile.supplierProfile.trimManufacturingCapabilities.production.minimumOrderQuantity).toLocaleString('en-IN')} pcs` : profile.supplierProfile?.fabricManufacturingCapabilities?.production.minimumOrderQuantity ? `${Number(profile.supplierProfile.fabricManufacturingCapabilities.production.minimumOrderQuantity).toLocaleString('en-IN')}` : '—'}</Text></View>
      </View>
      <ScrollView horizontal style={s.tabsScroll} contentContainerStyle={s.tabs} showsHorizontalScrollIndicator={false}>
        {TABS.map(item => <Pressable key={item} onPress={() => setTab(item)} style={[s.tab,tab===item&&s.activeTab]}><Text style={[s.tabText,tab===item&&s.activeTabText]}>{item}</Text></Pressable>)}
      </ScrollView>
      <View style={s.section}>
        {tab === 'Overview' && <>
          <View style={s.aboutCard}>
            <View style={s.aboutHeading}>
              <View style={s.aboutIcon}><MaterialCommunityIcons name="file-document-outline" size={19} color={P}/></View>
              <Text style={s.aboutTitle}>About the Manufacturer</Text>
            </View>
            <Text style={s.description}>{profile.supplierProfile?.description || 'Company description has not been added yet.'}</Text>
            <View style={s.aboutDivider}/>
            <View style={s.specializationHeading}>
              <MaterialCommunityIcons name="layers-triple-outline" size={21} color={P}/>
              <Text style={s.aboutTitle}>Core Specializations</Text>
            </View>
            <View style={s.chips}>
              {[...capabilities.filter(c => c.capabilityGroup === 'FABRIC').map(c => c.value),
                ...(profile.supplierProfile?.trimManufacturingCapabilities?.expertise || []),
                ...(profile.supplierProfile?.fabricManufacturingCapabilities?.expertise || [])]
                .filter((value, index, all) => !!value && all.indexOf(value) === index)
                .map(value => <Text key={value} style={s.specializationChip}>{value}</Text>)}
              {!capabilities.some(c => c.capabilityGroup === 'FABRIC') && !profile.supplierProfile?.trimManufacturingCapabilities?.expertise.length && !profile.supplierProfile?.fabricManufacturingCapabilities?.expertise.length && <Text style={s.emptyInline}>Specializations have not been added yet.</Text>}
            </View>
          </View>
          {!!profile.trendyCollection && <View style={s.trendyFeature}><Text style={s.sectionTitle}>TRENDY COLLECTION</Text><Image source={{uri:mediaUrl(profile.trendyCollection.imageUrl)}} style={s.trendyFeatureImage} resizeMode="cover"/><Text style={s.trendyFeatureName}>Featured Collection</Text></View>}
          <Pressable style={s.sectionLink} onPress={() => setTab('Products')}><Text style={s.sectionTitle}>PRODUCTS & CATALOG</Text><Text style={s.link}>View all</Text></Pressable>
          <View style={s.productGrid}>{products.slice(0,4).map(item => <View key={item.id} style={s.product}><Pressable onPress={() => setSelectedProductImages([item.imageUrl, ...(item.images || []).map(image => image.imageUrl)].filter(Boolean).map(url => mediaUrl(url)))}>{item.imageUrl ? <Image source={{uri:mediaUrl(item.imageUrl)}} style={s.productImage} resizeMode="contain"/> : <View style={s.productFallback}><MaterialCommunityIcons name="tshirt-crew-outline" size={28} color="#A9A2B6"/></View>}</Pressable><Text numberOfLines={1} style={s.productName}>{item.name}</Text><Text style={s.productType}>{item.itemType}</Text></View>)}</View>
        </>}
        {tab === 'Products' && <>
          <Text style={s.sectionTitle}>PRODUCTS ({products.length})</Text>
          {!!availableProductCategories.length && <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.productCategoryTabs}>
            {availableProductCategories.map(category => {
              const count = products.filter(item => getProductCategory(item) === category).length;
              const active = selectedProductCategory === category;
              const icon = category === 'Garments' ? 'tshirt-crew-outline' : category === 'Fabrics' ? 'layers-outline' : category === 'Trims' ? 'button-pointer' : 'scissors-cutting';
              return <Pressable key={category} onPress={() => setSelectedProductCategory(category)} style={[s.productCategoryTab, active && s.productCategoryTabActive]}>
                <MaterialCommunityIcons name={icon as any} size={17} color={active ? '#FFFFFF' : P}/>
                <Text style={[s.productCategoryTabText, active && s.productCategoryTabTextActive]}>{category} ({count})</Text>
              </Pressable>;
            })}
          </ScrollView>}
          {!!selectedProductCategory && <Text style={s.selectedProductCategoryTitle}>{selectedProductCategory} ({visibleProducts.length})</Text>}
          <View style={s.productGrid}>{visibleProducts.map(item => <View key={item.id} style={s.product}><Pressable onPress={() => setSelectedProductImages([item.imageUrl, ...(item.images || []).map(image => image.imageUrl)].filter(Boolean).map(url => mediaUrl(url)))}>{item.imageUrl ? <Image source={{uri:mediaUrl(item.imageUrl)}} style={s.productImage} resizeMode="contain"/> : <View style={s.productFallback}><MaterialCommunityIcons name="tshirt-crew-outline" size={28} color="#A9A2B6"/></View>}</Pressable><Text numberOfLines={1} style={s.productName}>{item.name}</Text><Text style={s.productType}>{item.itemType}</Text></View>)}</View>
          {!products.length && <Text style={s.empty}>No products have been added yet.</Text>}
          {!!products.length && !visibleProducts.length && <Text style={s.empty}>No products available in this category.</Text>}
        </>}
        {tab === 'Capabilities' && <>
          <Text style={s.sectionTitle}>MANUFACTURING CAPABILITIES</Text>
          {!!availableCapabilityCategories.length && <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.productCategoryTabs}>
            {availableCapabilityCategories.map(category => {
              const active = selectedCapabilityCategory === category;
              const icon = category === 'Garments' ? 'tshirt-crew-outline' : category === 'Fabrics' ? 'layers-outline' : category === 'Trims' ? 'button-pointer' : 'scissors-cutting';
              return <Pressable key={category} onPress={() => setSelectedCapabilityCategory(category)} style={[s.productCategoryTab, active && s.productCategoryTabActive]}>
                <MaterialCommunityIcons name={icon as any} size={17} color={active ? '#FFFFFF' : P}/>
                <Text style={[s.productCategoryTabText, active && s.productCategoryTabTextActive]}>{category}</Text>
              </Pressable>;
            })}
          </ScrollView>}
          {!!selectedCapabilityCategory && <Text style={s.selectedProductCategoryTitle}>{selectedCapabilityCategory} Capabilities</Text>}
          {selectedCapabilityCategory === 'Garments' && <>
          <View style={s.capGrid}>{categories.map(c=><View key={c.id} style={s.capCard}>{c.imageUrl ? <Image source={{uri:mediaUrl(c.imageUrl)}} style={s.capImage} resizeMode="contain"/> : <View style={s.capImageFallback}><MaterialCommunityIcons name="image-outline" size={25} color={P}/></View>}<Text style={s.capText}>{c.category}</Text></View>)}</View>
          <View style={s.infoCard}>
            <Text style={s.statLabel}>Production Capacity</Text><Text style={s.statValue}>{profile.supplierProfile?.productionCapacity ? `${Number(profile.supplierProfile.productionCapacity).toLocaleString('en-IN')} pcs / month` : 'Not provided'}</Text>
            <Text style={s.statLabel}>Minimum Order Quantity – Pieces (PCS)</Text><Text style={s.statValue}>{profile.supplierProfile?.minimumOrderQuantity ? `${Number(profile.supplierProfile.minimumOrderQuantity).toLocaleString('en-IN')} pcs` : 'Not provided'}</Text>
            <Text style={s.statLabel}>Minimum Order Quantity – Fabric (Meters)</Text><Text style={s.statValue}>{profile.supplierProfile?.fabricMinimumOrderQuantity ? `${Number(profile.supplierProfile.fabricMinimumOrderQuantity).toLocaleString('en-IN')} meters` : 'Not provided'}</Text>
            <Text style={s.statLabel}>Sample Development</Text><Text style={s.statValue}>{profile.supplierProfile?.sampleDevelopment ? 'Available' : 'Not available'}</Text>
          </View>
          </>}
          {selectedCapabilityCategory === 'Trims' && !!profile.supplierProfile?.trimManufacturingCapabilities && <View style={s.fabricCapabilityCard}>
            <Text style={s.fabricCardTitle}>TRIMS MANUFACTURING CAPABILITIES</Text>
            {profile.supplierProfile.trimManufacturingCapabilities.expertise.length > 0 && <><Text style={s.fabricLabel}>TRIMS EXPERTISE</Text><View style={s.chips}>{profile.supplierProfile.trimManufacturingCapabilities.expertise.map(v=><Text key={v} style={s.chip}>{v}</Text>)}</View></>}
            {profile.supplierProfile.trimManufacturingCapabilities.processes.length > 0 && <><Text style={s.fabricLabel}>MANUFACTURING PROCESSES</Text><View style={s.chips}>{profile.supplierProfile.trimManufacturingCapabilities.processes.map(v=><Text key={v} style={s.chip}>{v}</Text>)}</View></>}
            <Text style={s.fabricLabel}>PRODUCTION CAPACITY</Text>
            <Text style={s.fabricDetail}>Daily: {profile.supplierProfile.trimManufacturingCapabilities.production.dailyCapacity ?? '—'} {profile.supplierProfile.trimManufacturingCapabilities.production.capacityUnit.toLowerCase()} · Monthly: {profile.supplierProfile.trimManufacturingCapabilities.production.monthlyCapacity ?? '—'} {profile.supplierProfile.trimManufacturingCapabilities.production.capacityUnit.toLowerCase()}</Text>
            <Text style={s.fabricDetail}>MOQ: {profile.supplierProfile.trimManufacturingCapabilities.production.minimumOrderQuantity ?? '—'} · Maximum: {profile.supplierProfile.trimManufacturingCapabilities.production.maximumOrderQuantity ?? '—'}</Text>
            <Text style={s.fabricDetail}>Bulk lead time: {profile.supplierProfile.trimManufacturingCapabilities.production.productionLeadTimeDays ?? '—'} days · Sample: {profile.supplierProfile.trimManufacturingCapabilities.production.sampleDevelopmentDays ?? '—'} days</Text>
            {profile.supplierProfile.trimManufacturingCapabilities.quality.length > 0 && <><Text style={s.fabricLabel}>QUALITY CONTROL & TESTING</Text><View style={s.chips}>{profile.supplierProfile.trimManufacturingCapabilities.quality.map(v=><Text key={v} style={s.chip}>{v}</Text>)}</View></>}
            {profile.supplierProfile.trimManufacturingCapabilities.certifications.length > 0 && <><Text style={s.fabricLabel}>CERTIFICATIONS & COMPLIANCE</Text><View style={s.chips}>{profile.supplierProfile.trimManufacturingCapabilities.certifications.map(v=><Text key={v} style={s.chip}>{v}</Text>)}</View></>}
            {profile.supplierProfile.trimManufacturingCapabilities.customization.length > 0 && <><Text style={s.fabricLabel}>CUSTOMIZATION</Text><View style={s.chips}>{profile.supplierProfile.trimManufacturingCapabilities.customization.map(v=><Text key={v} style={s.chip}>{v}</Text>)}</View></>}
            {profile.supplierProfile.trimManufacturingCapabilities.machinery.some(v=>v.available) && <><Text style={s.fabricLabel}>AVAILABLE MACHINERY</Text>{profile.supplierProfile.trimManufacturingCapabilities.machinery.filter(v=>v.available).map(v=><Text key={v.equipment} style={s.fabricDetail}>• {v.equipment}{v.quantity != null ? ' · '+v.quantity+' units' : ''}</Text>)}</>}
            {profile.supplierProfile.trimManufacturingCapabilities.workforce.some(v=>v.availability!=='NOT_AVAILABLE') && <><Text style={s.fabricLabel}>WORKFORCE</Text>{profile.supplierProfile.trimManufacturingCapabilities.workforce.filter(v=>v.availability!=='NOT_AVAILABLE').map(v=><Text key={v.role} style={s.fabricDetail}>• {v.role} · {v.availability==='IN_HOUSE'?'In-house':'Outsourced'}{v.headcount!=null?' · '+v.headcount+' people':''}</Text>)}</>}
            <Text style={s.fabricLabel}>FACTORY INFORMATION</Text>
            <Text style={s.fabricDetail}>Area: {profile.supplierProfile.trimManufacturingCapabilities.factory.areaSqFt ?? '—'} sq. ft. · Production lines: {profile.supplierProfile.trimManufacturingCapabilities.factory.productionLines ?? '—'}</Text>
            <Text style={s.fabricDetail}>Employees: {profile.supplierProfile.trimManufacturingCapabilities.factory.employees ?? '—'} · Experience: {profile.supplierProfile.trimManufacturingCapabilities.factory.experienceYears ?? '—'} years</Text>
          </View>}
          {selectedCapabilityCategory === 'Fabrics' && !!profile.supplierProfile?.fabricManufacturingCapabilities && <View style={s.fabricCapabilityCard}>
            <Text style={s.fabricCardTitle}>FABRIC MANUFACTURING CAPABILITIES</Text>
            {profile.supplierProfile.fabricManufacturingCapabilities.expertise.length > 0 && <><Text style={s.fabricLabel}>FABRIC EXPERTISE</Text><View style={s.chips}>{profile.supplierProfile.fabricManufacturingCapabilities.expertise.map(v=><Text key={v} style={s.chip}>{v}</Text>)}</View></>}
            {profile.supplierProfile.fabricManufacturingCapabilities.processes.length > 0 && <><Text style={s.fabricLabel}>MANUFACTURING PROCESSES</Text><View style={s.chips}>{profile.supplierProfile.fabricManufacturingCapabilities.processes.map(v=><Text key={v} style={s.chip}>{v}</Text>)}</View></>}
            <Text style={s.fabricLabel}>PRODUCTION CAPACITY</Text>
            <Text style={s.fabricDetail}>Daily: {profile.supplierProfile.fabricManufacturingCapabilities.production.dailyCapacity ?? '—'} {profile.supplierProfile.fabricManufacturingCapabilities.production.capacityUnit.toLowerCase()} · Monthly: {profile.supplierProfile.fabricManufacturingCapabilities.production.monthlyCapacity ?? '—'} {profile.supplierProfile.fabricManufacturingCapabilities.production.capacityUnit.toLowerCase()}</Text>
            <Text style={s.fabricDetail}>MOQ: {profile.supplierProfile.fabricManufacturingCapabilities.production.minimumOrderQuantity ?? '—'} · Maximum: {profile.supplierProfile.fabricManufacturingCapabilities.production.maximumOrderQuantity ?? '—'}</Text>
            <Text style={s.fabricDetail}>Bulk lead time: {profile.supplierProfile.fabricManufacturingCapabilities.production.productionLeadTimeDays ?? '—'} days · Sample: {profile.supplierProfile.fabricManufacturingCapabilities.production.sampleDevelopmentDays ?? '—'} days</Text>
            {profile.supplierProfile.fabricManufacturingCapabilities.quality.length > 0 && <><Text style={s.fabricLabel}>QUALITY CONTROL & TESTING</Text><View style={s.chips}>{profile.supplierProfile.fabricManufacturingCapabilities.quality.map(v=><Text key={v} style={s.chip}>{v}</Text>)}</View></>}
            {profile.supplierProfile.fabricManufacturingCapabilities.certifications.length > 0 && <><Text style={s.fabricLabel}>CERTIFICATIONS</Text><View style={s.chips}>{profile.supplierProfile.fabricManufacturingCapabilities.certifications.map(v=><Text key={v} style={s.chip}>{v}</Text>)}</View></>}
            {profile.supplierProfile.fabricManufacturingCapabilities.customization.length > 0 && <><Text style={s.fabricLabel}>CUSTOMIZATION</Text><View style={s.chips}>{profile.supplierProfile.fabricManufacturingCapabilities.customization.map(v=><Text key={v} style={s.chip}>{v}</Text>)}</View></>}
            {profile.supplierProfile.fabricManufacturingCapabilities.machinery.some(v=>v.available) && <><Text style={s.fabricLabel}>AVAILABLE MACHINERY</Text>{profile.supplierProfile.fabricManufacturingCapabilities.machinery.filter(v=>v.available).map(v=><Text key={v.equipment} style={s.fabricDetail}>• {v.equipment}{v.quantity != null ? ' · '+v.quantity+' units' : ''}</Text>)}</>}
            {!!profile.supplierProfile.fabricManufacturingCapabilities.workforce?.some(v=>v.availability!=='NOT_AVAILABLE') && <><Text style={s.fabricLabel}>WORKFORCE</Text>{profile.supplierProfile.fabricManufacturingCapabilities.workforce?.filter(v=>v.availability!=='NOT_AVAILABLE').map(v=><Text key={v.role} style={s.fabricDetail}>• {v.role} · {v.availability==='IN_HOUSE'?'In-house':'Outsourced'}{v.headcount!=null?' · '+v.headcount+' people':''}</Text>)}</>}
            <Text style={s.fabricLabel}>FACTORY INFORMATION</Text>
            <Text style={s.fabricDetail}>Area: {profile.supplierProfile.fabricManufacturingCapabilities.factory.areaSqFt ?? '—'} sq. ft. · Production lines: {profile.supplierProfile.fabricManufacturingCapabilities.factory.productionLines ?? '—'}</Text>
            <Text style={s.fabricDetail}>Employees: {profile.supplierProfile.fabricManufacturingCapabilities.factory.employees ?? '—'} · Experience: {profile.supplierProfile.fabricManufacturingCapabilities.factory.experienceYears ?? '—'} years</Text>
          </View>}
          {selectedCapabilityCategory === 'Fabrics' && <>
            <Text style={s.sectionTitle}>FABRIC EXPERTISE</Text><View style={s.chips}>{capabilities.filter(c=>c.capabilityGroup==='FABRIC').map(c=><Text key={c.id} style={s.chip}>{c.value}</Text>)}</View>
            <Text style={s.sectionTitle}>ADDITIONAL CAPABILITIES</Text><View style={s.chips}>{capabilities.filter(c=>c.capabilityGroup==='SERVICE').map(c=><Text key={c.id} style={s.chip}>{c.value}</Text>)}</View>
          </>}
          {selectedCapabilityCategory === 'Garments' && !!profile.supplierProfile?.workforceResources?.length && (() => {
            const resources = profile.supplierProfile!.workforceResources!;
            const totalSize = resources.reduce((sum, item) => sum + (item.headcount ?? 0), 0);
            const activeTeams = resources.filter(item => item.availability !== 'NOT_AVAILABLE').length;
            const inHouseTeams = resources.filter(item => item.availability === 'IN_HOUSE').length;
            const roleIcons: Record<string, string> = { 'Cutting Masters': 'content-cut', 'Pattern Masters': 'chess-queen', 'Sampling Team': 'layers-outline', 'Stitching Operators': 'sewing-machine', 'Embroidery Team': 'flower-outline', 'Printing Team': 'printer-outline', 'Quality Inspectors': 'shield-check-outline', 'Production Supervisors': 'hard-hat' };
            return <View style={s.workforcePreviewCard}>
              <View style={s.workforcePreviewHeader}><View style={s.workforceHeaderIcon}><MaterialCommunityIcons name="account-group-outline" size={23} color="#FFFFFF"/></View><View style={{flex:1}}><Text style={s.workforceHeaderTitle}>Workforce & Team Availability</Text><Text style={s.workforceHeaderSubtitle}>Skilled teams and current availability for your production needs.</Text></View></View>
              <View style={s.workforcePreviewBody}>
                <View style={s.workforceSummary}><View style={s.workforceSummaryIcon}><MaterialCommunityIcons name="account-multiple-outline" size={22} color={P}/></View><View style={{flex:1}}><Text style={s.workforceSummaryLabel}>Total Team Size <Text style={s.workforceOptional}>(Optional)</Text></Text><Text style={s.workforceSummaryHint}>Approximate number of team members</Text></View><View style={s.workforceTotalValue}><MaterialCommunityIcons name="account-group-outline" size={18} color={P}/><Text style={s.workforceSummaryValue}>{totalSize.toLocaleString('en-IN')}</Text></View></View>
                <View style={s.workforceGrid}>{resources.map(item => {
                  const isHome = item.availability === 'IN_HOUSE'; const isOut = item.availability === 'OUTSOURCED';
                  return <View key={item.id || item.resource} style={s.workforceTile}>
                    <View style={s.workforceTileTop}><View style={s.workforceRoleIcon}><MaterialCommunityIcons name={(roleIcons[item.resource] || 'account-hard-hat-outline') as any} size={19} color={P}/></View><Text numberOfLines={2} style={s.workforceTileRole}>{item.resource}</Text></View>
                    <View style={s.workforceTileBottom}><Text style={s.workforceTileCount}>{item.headcount != null ? `Team size: ${item.headcount}` : 'Team size: —'}</Text><View style={[s.workforceStatusBadge,isHome?s.workforceStatusHome:isOut?s.workforceStatusOut:s.workforceStatusUnavailable]}><Text style={[s.workforceStatusText,isHome?s.workforceStatusHomeText:isOut?s.workforceStatusOutText:s.workforceStatusUnavailableText]}>{isHome?'In-house':isOut?'Outsourced':'Not available'}</Text></View></View>
                  </View>;
                })}</View>
                <View style={s.workforceFootStats}><Text style={s.workforceFootText}>{activeTeams} of {resources.length} teams active</Text><Text style={s.workforceFootText}>{inHouseTeams} in-house teams</Text></View>
              </View>
            </View>;
          })()}
          {selectedCapabilityCategory === 'Sampling' && <>
            <View style={s.infoCard}>
              <Text style={s.statLabel}>Sample Development</Text>
              <Text style={s.statValue}>{profile.supplierProfile?.sampleDevelopment ? 'Available' : 'Contact supplier for sample development details'}</Text>
              {!!profile.supplierProfile?.minimumOrderQuantity && <><Text style={s.statLabel}>Minimum Order Quantity</Text><Text style={s.statValue}>{Number(profile.supplierProfile.minimumOrderQuantity).toLocaleString('en-IN')} pcs</Text></>}
            </View>
            {categories.filter(item => item.category.toLowerCase().includes('sampl')).map(item => <View key={item.id} style={s.infoCard}><Text style={s.statValue}>{item.category}</Text></View>)}
          </>}
          {!availableCapabilityCategories.length && <Text style={s.empty}>No manufacturing capabilities have been added yet.</Text>}
        </>}
        {tab === 'Factory' && <>
          <Text style={s.sectionTitle}>FACTORY & INFRASTRUCTURE</Text>
          <View style={s.factoryGrid}>{media.filter(m=>['FACTORY_PHOTO','WORK_PROCESS','COMPANY_PHOTO'].includes(m.mediaType)).map(m=><Image key={m.id} source={{uri:mediaUrl(m.url)}} style={s.factoryImage}/>)}</View>
          {!media.some(m=>['FACTORY_PHOTO','WORK_PROCESS','COMPANY_PHOTO'].includes(m.mediaType)) && <Text style={s.empty}>Factory photos will appear here when added by the supplier.</Text>}
          <Text style={s.sectionTitle}>CERTIFICATIONS</Text>
          <View style={s.certificateGrid}>{(profile.supplierProfile?.certifications||[]).map(c=><View key={c.id} style={s.certificate}><MaterialCommunityIcons name="certificate-outline" size={22} color="#1479B8"/><Text style={s.productName}>{c.name}</Text><Text style={s.productType}>{c.category||c.issuer||'Verified'}</Text></View>)}</View>
          {!(profile.supplierProfile?.certifications||[]).length && <Text style={s.empty}>No verified certifications available.</Text>}
        </>}
        {tab === 'Reviews' && <>
          <View style={s.reviewSummary}><Text style={s.reviewBig}>★ {profile.supplierTestimonials?.length ? (profile.supplierTestimonials.reduce((sum, item) => sum + item.rating, 0) / profile.supplierTestimonials.length).toFixed(1) : (profile.publicRating?.average != null ? profile.publicRating.average.toFixed(1) : '—')}/5</Text><Text style={s.mutedSmall}>Based on {profile.supplierTestimonials?.length ? `${profile.supplierTestimonials.length} supplier testimonials` : `${profile.publicRating?.count||0} verified buyer reviews`}</Text></View>
          {[5,4,3,2,1].map(star=>{const testimonials=profile.supplierTestimonials||[];const total=testimonials.length||profile.publicRating?.count||0;const count=testimonials.length?testimonials.filter(item=>item.rating===star).length:(profile.publicRating?.breakdown?.find(r=>r.rating===star)?.count||0);return <View key={star} style={s.ratingRow}><Text style={s.mutedSmall}>{star} ★</Text><View style={s.bar}><View style={[s.barFill,{width:total?`${count/total*100}%`:'0%'}]}/></View><Text style={s.mutedSmall}>{total?Math.round(count/total*100):0}%</Text></View>})}
          <Text style={s.sectionTitle}>VERIFIED BUYER REVIEWS</Text>
          {(profile.publicReviews||[]).map(review=><View key={review.id} style={s.reviewCard}><Text style={s.productName}>{review.reviewerName}</Text><Text style={s.reviewStars}>{'★'.repeat(review.rating)}{'☆'.repeat(5-review.rating)}</Text><Text style={s.description}>{review.comment||'Buyer left a rating without a comment.'}</Text><Text style={s.productType}>{new Date(review.createdAt).toLocaleDateString()}</Text></View>)}
          {!(profile.publicReviews||[]).length&&<Text style={s.empty}>No verified buyer reviews yet.</Text>}
          {!!profile.supplierTestimonials?.length && <>
            <Text style={s.sectionTitle}>SUPPLIER-PROVIDED TESTIMONIALS</Text>
            {profile.supplierTestimonials.map(item=><View key={item.id} style={s.reviewCard}><Text style={s.productName}>{item.customerName}</Text><Text style={s.reviewStars}>{'★'.repeat(item.rating)}{'☆'.repeat(5-item.rating)}</Text><Text style={s.description}>{item.comment}</Text><View style={s.testimonialSource}><MaterialCommunityIcons name="account-edit-outline" size={12} color="#6941C6"/><Text style={s.testimonialSourceText}>Supplier-provided testimonial · {new Date(item.createdAt).toLocaleDateString()}</Text></View></View>)}
          </>}
        </>}
      </View>
    </ScrollView>}
    <CreateRfqModal visible={rfqOpen} onClose={()=>setRfqOpen(false)} onSuccess={()=>{setRfqOpen(false);router.push({pathname:'/buyer/[section]',params:{section:'requests'}} as any);}} supplierOrgId={profile?.id} supplierName={profile?.name}/>
    <AppBottomNav role="BUYER" activeSection="home" onNavigate={section => {
      if (section === 'home') router.replace('/workspace?role=BUYER' as any);
      else if (section === 'profile') router.push('/buyer/profile' as any);
      else if (section === 'orders' || section === 'chat') router.push({ pathname: '/buyer/[section]', params: { section } } as any);
    }} />
    <Modal visible={selectedProductImages.length>0} transparent animationType="fade" onRequestClose={()=>setSelectedProductImages([])}>
      <View style={{flex:1,backgroundColor:'rgba(0,0,0,0.94)',justifyContent:'center',alignItems:'center',paddingVertical:40}}>
        <Pressable onPress={()=>setSelectedProductImages([])} style={{position:'absolute',top:48,right:22,zIndex:2,width:42,height:42,borderRadius:22,backgroundColor:'rgba(255,255,255,0.18)',alignItems:'center',justifyContent:'center'}}><MaterialCommunityIcons name="close" size={28} color="#FFFFFF"/></Pressable>
        <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} style={{width:'100%'}} contentContainerStyle={{alignItems:'center'}}>{selectedProductImages.map((uri,index)=><View key={`${uri}-${index}`} style={{width:Dimensions.get('window').width,height:'100%',justifyContent:'center',alignItems:'center',paddingHorizontal:12}}><Image source={{uri}} style={{width:'100%',height:'85%'}} resizeMode="contain"/><Text style={{color:'#FFFFFF',fontSize:13,marginTop:10}}>{index+1} / {selectedProductImages.length}</Text></View>)}</ScrollView>
      </View>
    </Modal>
  </View>;
}

const s=StyleSheet.create({
 screen:{flex:1,backgroundColor:ui.canvas},state:{flex:1,alignItems:'center',justifyContent:'center',padding:28,gap:10},muted:{fontSize:12,color:'#7A8494',textAlign:'center'},errorTitle:{fontSize:16,fontWeight:'800',color:ui.ink},retry:{backgroundColor:P,paddingHorizontal:18,paddingVertical:10,borderRadius:9},retryText:{color:'#fff',fontWeight:'800'},content:{padding:12,paddingBottom:30,gap:0},
 hero:{backgroundColor:'#fff',borderRadius:16,borderWidth:1,borderColor:'#E6E7EB',overflow:'hidden',paddingBottom:13,marginBottom:0},cover:{height:150,width:'100%',resizeMode:'cover'},coverFallback:{height:150,backgroundColor:'#ECECF2',alignItems:'center',justifyContent:'center'},coverBrand:{fontSize:25,fontWeight:'900',color:'#172B55',marginTop:4},coverTagline:{fontSize:12,fontWeight:'700',color:'#475467',marginTop:2},identity:{flexDirection:'row',alignItems:'center',gap:12,paddingHorizontal:14,marginTop:-25},logo:{width:66,height:66,borderRadius:14,borderWidth:3,borderColor:'#fff',backgroundColor:'#F4EEFF'},logoFallback:{width:66,height:66,borderRadius:14,borderWidth:3,borderColor:'#fff',backgroundColor:'#F4EEFF',alignItems:'center',justifyContent:'center'},name:{fontSize:20,fontWeight:'900',color:'#172033'},verified:{flexDirection:'row',alignItems:'center',gap:4,marginTop:2},verifiedText:{fontSize:12,fontWeight:'800'},type:{fontSize:13,color:'#596579',marginTop:3},meta:{fontSize:13,color:'#667085',paddingHorizontal:15,marginTop:9},ratingLine:{flexDirection:'row',alignItems:'center',gap:7,paddingHorizontal:15,marginTop:7},rating:{fontSize:16,fontWeight:'900',color:'#A56A00'},mutedSmall:{fontSize:12,color:'#667085'},orders:{fontSize:12,fontWeight:'800',color:'#253044'},actions:{flexDirection:'row',gap:9,paddingHorizontal:13,marginTop:12},primary:{flex:1,minHeight:43,backgroundColor:P,borderRadius:9,alignItems:'center',justifyContent:'center',flexDirection:'row',gap:6},primaryText:{color:'#fff',fontWeight:'800',fontSize:14},secondary:{flex:1,minHeight:43,borderRadius:9,borderWidth:1,borderColor:P,alignItems:'center',justifyContent:'center',flexDirection:'row',gap:6},secondaryText:{color:P,fontWeight:'800',fontSize:14},
 tabsScroll:{height:46,flexGrow:0,flexShrink:0,backgroundColor:'#fff',borderBottomWidth:1,borderBottomColor:'#ECEEF3'},tabs:{minHeight:46,paddingHorizontal:5,alignItems:'center',gap:15},tab:{height:46,justifyContent:'center',borderBottomWidth:2,borderBottomColor:'transparent',paddingHorizontal:4},activeTab:{borderBottomColor:P},tabText:{fontSize:13,color:'#667085',fontWeight:'700'},activeTabText:{color:P},section:{paddingTop:15,gap:12},trendyFeature:{backgroundColor:'#fff',borderWidth:1,borderColor:'#E8E1F3',borderRadius:13,padding:10,gap:8},trendyFeatureImage:{width:'100%',height:190,borderRadius:9,backgroundColor:'#F5F1FA'},trendyFeatureName:{fontSize:15,fontWeight:'900',color:'#253044'},sectionTitle:{fontSize:14,fontWeight:'900',color:'#253044'},productCategoryTabs:{gap:8,paddingVertical:2,paddingRight:4},productCategoryTab:{minHeight:40,paddingHorizontal:13,borderRadius:22,backgroundColor:'#fff',borderWidth:1,borderColor:'#E6E0F2',flexDirection:'row',alignItems:'center',justifyContent:'center',gap:7},productCategoryTabActive:{backgroundColor:P,borderColor:P},productCategoryTabText:{fontSize:12,fontWeight:'800',color:'#253044'},productCategoryTabTextActive:{color:'#fff'},selectedProductCategoryTitle:{fontSize:15,fontWeight:'900',color:'#253044',marginTop:2},description:{fontSize:14,lineHeight:18,color:'#4B5565'},stats:{flexDirection:'row',gap:8},stat:{flex:1,backgroundColor:'#fff',borderWidth:1,borderColor:'#E7E7EF',borderRadius:10,padding:11,gap:4},statLabel:{fontSize:12,color:'#8992A0'},statValue:{fontSize:15,fontWeight:'900',color:'#253044'},sectionLink:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',marginTop:4},link:{fontSize:13,color:P,fontWeight:'800'},productGrid:{flexDirection:'row',flexWrap:'wrap',gap:10,justifyContent:'space-between'},product:{width:'48%',backgroundColor:'#fff',borderWidth:1,borderColor:'#E7E7EF',borderRadius:12,padding:8},productImage:{height:175,width:'100%',borderRadius:8,backgroundColor:'#F7F7FA'},productFallback:{height:175,backgroundColor:'#F5F3F9',alignItems:'center',justifyContent:'center',borderRadius:8},productName:{fontSize:13,fontWeight:'800',color:'#253044',marginTop:5},productType:{fontSize:12,color:'#7B8494',marginTop:2},empty:{fontSize:14,color:'#8992A0',paddingVertical:14},capGrid:{flexDirection:'row',flexWrap:'wrap',gap:10,justifyContent:'space-between'},capCard:{width:'48%',backgroundColor:'#fff',borderWidth:1,borderColor:'#E7E7EF',borderRadius:12,overflow:'hidden',paddingBottom:9,gap:7},capImage:{width:'100%',height:175,backgroundColor:'#F7F7FA'},capImageFallback:{width:'100%',height:175,backgroundColor:'#F5F1FF',alignItems:'center',justifyContent:'center'},capText:{fontSize:12,color:'#253044',fontWeight:'800',textAlign:'center',paddingHorizontal:4},infoCard:{backgroundColor:'#fff',borderWidth:1,borderColor:'#E7E7EF',borderRadius:11,padding:13,gap:6},chips:{flexDirection:'row',flexWrap:'wrap',gap:7},chip:{backgroundColor:'#F2EDFF',color:P,paddingHorizontal:10,paddingVertical:7,borderRadius:20,fontSize:12,fontWeight:'800'},factoryGrid:{flexDirection:'row',flexWrap:'wrap',gap:8},factoryImage:{width:'48%',height:115,borderRadius:10,resizeMode:'cover'},certificateGrid:{flexDirection:'row',flexWrap:'wrap',gap:8},certificate:{width:'48%',backgroundColor:'#fff',borderWidth:1,borderColor:'#E7E7EF',borderRadius:10,padding:11,gap:4},workforcePreviewCard:{backgroundColor:'#fff',borderRadius:17,overflow:'hidden',borderWidth:1,borderColor:'#E9E2FF',marginTop:8,shadowColor:'#5B21B6',shadowOpacity:0.08,shadowRadius:9,elevation:2},workforcePreviewHeader:{minHeight:68,backgroundColor:'#5B20D6',flexDirection:'row',alignItems:'center',paddingHorizontal:13,paddingVertical:11,gap:10},workforceHeaderIcon:{width:42,height:42,borderRadius:14,backgroundColor:'rgba(255,255,255,0.18)',alignItems:'center',justifyContent:'center'},workforceHeaderTitle:{color:'#fff',fontSize:16,fontWeight:'900'},workforceHeaderSubtitle:{color:'#EEE7FF',fontSize:13,marginTop:4},workforcePreviewBody:{padding:9,gap:9},workforceSummary:{minHeight:72,backgroundColor:'#fff',borderRadius:12,padding:10,flexDirection:'row',alignItems:'center',gap:9},workforceSummaryIcon:{width:36,height:36,borderRadius:11,backgroundColor:'#F3EDFF',alignItems:'center',justifyContent:'center'},workforceSummaryLabel:{color:'#222B3C',fontSize:13,fontWeight:'900'},workforceOptional:{color:'#8992A0',fontSize:11,fontWeight:'500'},workforceSummaryHint:{color:'#8992A0',fontSize:11,marginTop:3},workforceTotalValue:{width:112,minHeight:42,borderRadius:10,borderWidth:1.5,borderColor:'#6424D6',flexDirection:'row',alignItems:'center',justifyContent:'center',gap:9,backgroundColor:'#fff'},workforceSummaryValue:{color:'#21113E',fontSize:19,fontWeight:'900',marginTop:0},workforceGrid:{flexDirection:'row',flexWrap:'wrap',gap:7},workforceTile:{width:'48.8%',minHeight:74,borderRadius:12,borderWidth:1,borderColor:'#EEE8FF',backgroundColor:'#fff',padding:8,justifyContent:'space-between',gap:6},workforceTileTop:{flexDirection:'row',alignItems:'center',gap:6},workforceRoleIcon:{width:30,height:30,borderRadius:10,backgroundColor:'#F3EDFF',alignItems:'center',justifyContent:'center'},workforceTileRole:{flex:1,color:'#222B3C',fontSize:12,fontWeight:'900'},workforceTileBottom:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:3},workforceTileCount:{color:'#737B8C',fontSize:10,fontWeight:'700',flexShrink:1},workforceStatusBadge:{borderRadius:12,paddingHorizontal:6,paddingVertical:5},workforceStatusText:{fontSize:9,fontWeight:'900'},workforceStatusHome:{backgroundColor:'#D9F8E5'},workforceStatusHomeText:{color:'#13733D'},workforceStatusOut:{backgroundColor:'#FFF0C2'},workforceStatusOutText:{color:'#925500'},workforceStatusUnavailable:{backgroundColor:'#FFE1E3'},workforceStatusUnavailableText:{color:'#B4232C'},workforceFootStats:{flexDirection:'row',justifyContent:'space-between',paddingHorizontal:4,paddingTop:2},workforceFootText:{color:'#6D55A8',fontSize:10,fontWeight:'800'},reviewSummary:{alignItems:'center',padding:15,backgroundColor:'#fff',borderRadius:12,borderWidth:1,borderColor:'#E7E7EF'},reviewBig:{fontSize:27,fontWeight:'900',color:'#D18B00'},ratingRow:{flexDirection:'row',alignItems:'center',gap:8},bar:{flex:1,height:7,backgroundColor:'#E9E7EF',borderRadius:9,overflow:'hidden'},barFill:{height:7,backgroundColor:P,borderRadius:9},reviewCard:{backgroundColor:'#fff',borderWidth:1,borderColor:'#E7E7EF',borderRadius:10,padding:12,gap:5},reviewStars:{color:'#E0A000',fontSize:13},testimonialSource:{alignSelf:'flex-start',backgroundColor:'#F1EAFE',borderRadius:18,paddingHorizontal:8,paddingVertical:4,flexDirection:'row',alignItems:'center',gap:4},testimonialSourceText:{color:'#6941C6',fontSize:8,fontWeight:'800'},fabricCapabilityCard:{backgroundColor:'#fff',borderWidth:1,borderColor:'#E7E7EF',borderRadius:13,padding:13,gap:9},fabricCardTitle:{fontSize:14,fontWeight:'900',color:'#253044'},fabricLabel:{fontSize:11,fontWeight:'900',color:'#667085',marginTop:3},fabricDetail:{fontSize:12,lineHeight:18,color:'#475467'},profileIdentity:{flexDirection:'row',alignItems:'center',gap:12,paddingHorizontal:14,paddingTop:14,paddingBottom:8},profileIdentityDetails:{flex:1,gap:4},nameRow:{flexDirection:'row',alignItems:'center',gap:5,flexWrap:'wrap'},verifiedApproved:{alignSelf:'flex-start',backgroundColor:'#E4FBEF',paddingHorizontal:9,paddingVertical:4,borderRadius:16},verifiedPending:{alignSelf:'flex-start',backgroundColor:'#FFF4D6',paddingHorizontal:9,paddingVertical:4,borderRadius:16},profileMetaRow:{flexDirection:'row',alignItems:'center',paddingHorizontal:14,marginTop:5,marginBottom:3,gap:10,flexWrap:'wrap'},metaDivider:{width:1,height:22,backgroundColor:'#D8D3E4'},statsStrip:{flexDirection:'row',gap:8,marginTop:12,marginBottom:12,padding:3},statCard:{flex:1,minHeight:112,backgroundColor:'#FFFFFF',borderWidth:1,borderColor:'#ECE7F7',borderRadius:17,alignItems:'center',justifyContent:'center',paddingHorizontal:4,paddingVertical:10,gap:5,shadowColor:'#5B13EC',shadowOpacity:0.06,shadowRadius:7,elevation:1},aboutCard:{backgroundColor:'#FFFFFF',borderWidth:1,borderColor:'#E8E2F5',borderRadius:18,padding:15,gap:13,shadowColor:'#5B13EC',shadowOpacity:0.05,shadowRadius:8,elevation:1},aboutHeading:{flexDirection:'row',alignItems:'center',gap:10},aboutIcon:{width:38,height:38,borderRadius:13,backgroundColor:'#F1EAFE',alignItems:'center',justifyContent:'center'},aboutTitle:{fontSize:16,fontWeight:'900',color:'#172033',flexShrink:1},aboutDivider:{height:1,backgroundColor:'#ECE8F3',marginVertical:2},specializationHeading:{flexDirection:'row',alignItems:'center',gap:9},specializationChip:{backgroundColor:'#F0EAFE',color:'#32116F',paddingHorizontal:12,paddingVertical:9,borderRadius:15,fontSize:12,fontWeight:'700'},emptyInline:{fontSize:12,color:'#8992A0'}
});
