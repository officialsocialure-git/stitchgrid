import { ui } from '@/theme/ui';
import React,{useCallback,useEffect,useRef,useState} from 'react';
import * as SecureStore from 'expo-secure-store';
import {ActivityIndicator,Alert,Image,KeyboardAvoidingView,LayoutAnimation,Platform,Pressable,ScrollView,StyleSheet,Text,TextInput,UIManager,View} from 'react-native';
import type {ScrollViewInstance} from 'react-native';
import {MaterialCommunityIcons} from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system/legacy';
import {API_BASE_URL,apiGet,apiPost,apiRequest} from '@/services/api';
import {AppHeader} from '@/components/layout/AppHeader';
import {AppBottomNav} from '@/components/navigation/AppBottomNav';
import {useRouter} from 'expo-router';
import {useKeyboardVisible} from '@/hooks/useKeyboardVisible';
import {clearSession} from '@/services/auth/sessionService';

const PURPLE = ui.accent;
if (Platform.OS === 'android') UIManager.setLayoutAnimationEnabledExperimental?.(true);
type OrgProfile={id:string;name:string;legalName?:string|null;businessType?:string|null;taxId?:string|null;city?:string|null;country?:string|null;address?:string|null;serviceableRegions?:string|null;verificationStatus:string;businessMedia?:{id?:string;mediaType:string;url:string;fileName?:string|null}[];supplierProfile?:{description?:string|null;yearsInBusiness?:number|null;productionCapacity?:number|null;categories?:{id:string;category:string}[]}|null};
export default function OrganizationSettingsScreen(){
 const router=useRouter();
 const confirmBuyerLogout=()=>Alert.alert('Logout','Are you sure you want to logout from STITCHGRID?',[
  {text:'Cancel',style:'cancel'},
  {text:'Logout',style:'destructive',onPress:async()=>{
   try{
    await clearSession();
    router.replace('/' as any);
   }catch{Alert.alert('Logout failed','Please try again.');}
  }},
 ]);
 const scrollRef=useRef<ScrollViewInstance>(null);
 const [organizationSectionY,setOrganizationSectionY]=useState(0);
 const keyboardVisible=useKeyboardVisible();

 const navigate=(section:string)=>section==='home'
  ? router.replace(`/workspace?role=${navRole}` as any)
  : router.replace({pathname:navRole==='SUPPLIER'?'/supplier/[section]':'/buyer/[section]',params:{section}} as any);
 const [profile,setProfile]=useState<OrgProfile|null>(null);const [role,setRole]=useState('BUYER');const [orgId,setOrgId]=useState('');
 const navRole=role === 'SUPPLIER' ? 'SUPPLIER' : 'BUYER';
 const openBuyerWorkspaceItem=(section:string)=>{
  if(section==='home'){router.replace('/workspace?role=BUYER' as any);return;}
  if(section==='organization-settings'){scrollRef.current?.scrollTo({y:organizationSectionY,animated:true});return;}
  router.push({pathname:'/buyer/[section]',params:{section}} as any);
 };
 const [name,setName]=useState('');const [legalName,setLegalName]=useState('');const [taxId,setTaxId]=useState('');const [city,setCity]=useState('');const [country,setCountry]=useState('India');const [address,setAddress]=useState('');const [serviceableRegions,setServiceableRegions]=useState('');
 const [description,setDescription]=useState('');const [years,setYears]=useState('');const [capacity,setCapacity]=useState('');const [categories,setCategories]=useState('');const [loading,setLoading]=useState(true);const [saving,setSaving]=useState(false);const [uploadingLogo,setUploadingLogo]=useState(false);const [expandedField,setExpandedField]=useState<string|null>(null);const [error,setError]=useState('');const [success,setSuccess]=useState('');
 const load=useCallback(async()=>{
  setLoading(true);setError('');
  try{const raw=await SecureStore.getItemAsync('sg_membership');if(!raw)throw new Error('Your organization session was not found. Please sign in again.');
   const m=JSON.parse(raw);const id=m.organizationId||m.organization?.id;if(!id)throw new Error('Organization ID is missing. Please sign in again.');
   setRole(m.role||'BUYER');setOrgId(id);
   const data=await apiGet<OrgProfile>(`/organization-profile?organizationId=${encodeURIComponent(id)}`);
   let businessMedia=data.businessMedia||[];
   try{const gallery=await apiGet<{id:string;mediaType:string;url:string;fileName?:string|null}[]>(`/business-gallery?organizationId=${encodeURIComponent(id)}`);if(Array.isArray(gallery))businessMedia=gallery;}catch(galleryError){console.warn('Unable to load organization gallery:',galleryError);}
   setProfile({...data,businessMedia});setName(data.name||'');setLegalName(data.legalName||'');setTaxId(data.taxId||'');setCity(data.city||'');setCountry(data.country||'India');setAddress(data.address||'');setServiceableRegions(data.serviceableRegions||'');
   setDescription(data.supplierProfile?.description||'');setYears(data.supplierProfile?.yearsInBusiness!=null?String(data.supplierProfile.yearsInBusiness):'');setCapacity(data.supplierProfile?.productionCapacity!=null?String(data.supplierProfile.productionCapacity):'');setCategories((data.supplierProfile?.categories||[]).map(c=>c.category).join(', '));
  }catch(e){setError(e instanceof Error?e.message:'Unable to load organization profile.');}finally{setLoading(false);}
 },[]);
 useEffect(()=>{void load();},[load]);
 const save=async()=>{
  if(!orgId)return;if(name.trim().length<2){Alert.alert('Check company name','Company name must contain at least 2 characters.');return;}
  setSaving(true);setError('');setSuccess('');
  try{const updated=await apiRequest<OrgProfile>('/organization-profile',{method:'PUT',body:{organizationId:orgId,name:name.trim(),legalName:legalName.trim(),taxId:taxId.trim(),city:city.trim(),country:country.trim(),address:address.trim(),...(role==='SUPPLIER'?{serviceableRegions:serviceableRegions.trim()}:{}) ,...(role==='SUPPLIER'?{description:description.trim(),yearsInBusiness:years===''?undefined:Number(years),productionCapacity:capacity===''?undefined:Number(capacity),categories:categories.split(',').map(x=>x.trim()).filter(Boolean)}:{})}});
   setProfile(previous=>({...updated,businessMedia:updated.businessMedia||previous?.businessMedia}));setSuccess('Organization profile saved successfully.');
   const raw=await SecureStore.getItemAsync('sg_membership');if(raw){const m=JSON.parse(raw);m.organization={...(m.organization||{}),id:orgId,name:updated.name};await SecureStore.setItemAsync('sg_membership',JSON.stringify(m));}
  }catch(e){setError(e instanceof Error?e.message:'Unable to save organization profile.');}finally{setSaving(false);}
 };
 const chooseCompanyLogo=async()=>{
  try{
   const permission=await ImagePicker.requestMediaLibraryPermissionsAsync();
   if(!permission.granted){Alert.alert('Permission required','Allow photo library access to add your company logo.');return;}
   const result=await ImagePicker.launchImageLibraryAsync({mediaTypes:['images'],allowsEditing:true,aspect:[1,1],quality:0.82});
   if(result.canceled||!result.assets?.[0])return;
   const asset=result.assets[0];
   if(asset.fileSize&&asset.fileSize>10*1024*1024){Alert.alert('Image too large','Please select an image smaller than 10 MB.');return;}
   setUploadingLogo(true);setError('');setSuccess('');
   const base64=await FileSystem.readAsStringAsync(asset.uri,{encoding:FileSystem.EncodingType.Base64});
   const mimeType=asset.mimeType||'image/jpeg';
   const extension=mimeType==='image/png'?'png':mimeType==='image/webp'?'webp':mimeType==='image/heic'?'heic':'jpg';
   const uploaded=await apiPost<{url:string;filename?:string}>('/upload',{filename:asset.fileName||`company-logo-${Date.now()}.${extension}`,data:`data:${mimeType};base64,${base64}`,label:'COMPANY_LOGO'},90000);
   const url=uploaded.url.startsWith('http')?uploaded.url:`${API_BASE_URL.replace('/api','')}${uploaded.url.startsWith('/')?'':'/'}${uploaded.url}`;
   const media=await apiPost<{id:string;url:string;mediaType:string;fileName?:string|null}>('/business-gallery',{organizationId:orgId,mediaType:'COMPANY_LOGO',url,fileName:uploaded.filename||asset.fileName||'company-logo'});
   setProfile(previous=>previous?{...previous,businessMedia:[...(previous.businessMedia||[]).filter(item=>item.mediaType!=='COMPANY_LOGO'),media]}:previous);
   setSuccess('Company logo updated successfully.');
   setTimeout(()=>{void load();},250);
  }catch(e){setError(e instanceof Error?e.message:'Unable to upload company logo.');}
  finally{setUploadingLogo(false);}
 };
 const renderBuyerField=(field:string,label:string,icon:string,value:string,onChange:(value:string)=>void,placeholder:string,multiline=false)=>(
  <View style={s.buyerFieldBlock}>
   <View style={s.buyerFieldRow}>
    <MaterialCommunityIcons name={icon as any} size={28} color={PURPLE}/>
    <View style={s.buyerFieldCopy}><Text style={s.buyerFieldLabel}>{label}</Text><Text numberOfLines={expandedField===field?2:1} style={[s.buyerFieldValue,!value&&s.buyerFieldPlaceholder]}>{value||placeholder}</Text></View>
    <Pressable accessibilityRole="button" accessibilityLabel={`Edit ${label}`} hitSlop={12} onPress={()=>{
     LayoutAnimation.configureNext({duration:220,update:{type:LayoutAnimation.Types.easeInEaseOut},create:{type:LayoutAnimation.Types.easeInEaseOut,property:LayoutAnimation.Properties.opacity},delete:{type:LayoutAnimation.Types.easeInEaseOut,property:LayoutAnimation.Properties.opacity}});
     setExpandedField(current=>current===field?null:field);
    }} style={s.buyerExpandButton}><MaterialCommunityIcons name={expandedField===field?'chevron-up':'chevron-right'} size={27} color="#697386"/></Pressable>
   </View>
   {expandedField===field&&<View style={s.buyerInputWrap}><TextInput value={value} onChangeText={onChange} placeholder={placeholder} placeholderTextColor="#8A91A0" multiline={multiline} textAlignVertical={multiline?'top':'center'} style={[s.buyerFieldInput,multiline&&s.buyerMultilineInput]}/><Pressable onPress={()=>{LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);setExpandedField(null);}} style={s.buyerFieldDone}><Text style={s.buyerFieldDoneText}>Done</Text></Pressable></View>}
  </View>
 );
 const Field=({label,value,onChange,placeholder,editable=true}:{label:string;value:string;onChange:(v:string)=>void;placeholder:string;editable?:boolean})=><View style={s.field}><Text style={s.label}>{label}</Text><TextInput accessibilityLabel={label} value={value} onChangeText={onChange} placeholder={placeholder} placeholderTextColor={ui.muted} editable={editable} style={[s.input,!editable&&s.readOnly]}/></View>;
 return <KeyboardAvoidingView style={s.screen} behavior={Platform.OS==='ios'?'padding':undefined}>
  <AppHeader
    isBack
    role={role === 'SUPPLIER' ? 'SUPPLIER' : 'BUYER'}
    activeSection="organization-settings"
    title={role === 'SUPPLIER' ? 'Factory Settings' : 'My Profile'}
    showLogo
  />
  <ScrollView ref={scrollRef} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
  {role==='SUPPLIER'&&<Text style={s.heading}>Company Profile & Factory Settings</Text>}
  {role==='SUPPLIER'&&<Text style={s.subheading}>Manage your factory details, production capacities, GST verification, and manufacturing capabilities.</Text>}
  {role==='BUYER'&&<View style={s.buyerHero}>
   <Pressable accessibilityRole="button" accessibilityLabel="Add or change company logo" onPress={()=>void chooseCompanyLogo()} disabled={uploadingLogo} style={s.buyerLogoWrap}>{uploadingLogo?<ActivityIndicator color={PURPLE}/>:profile?.businessMedia?.find(media=>media.mediaType==='COMPANY_LOGO')?.url?<Image source={{uri:profile.businessMedia.find(media=>media.mediaType==='COMPANY_LOGO')!.url}} style={s.buyerLogo} resizeMode="contain" onError={()=>{setProfile(previous=>previous?{...previous,businessMedia:(previous.businessMedia||[]).filter(media=>media.mediaType!=='COMPANY_LOGO')}:previous);setError('Company logo could not be loaded. Please upload it again.');}}/>:<MaterialCommunityIcons name="storefront-outline" size={54} color={PURPLE}/>}<View style={s.buyerLogoCamera}><MaterialCommunityIcons name="camera" size={15} color="#FFFFFF"/></View></Pressable>
   <View style={s.buyerHeroCopy}><View style={s.buyerHeroTitleRow}><Text numberOfLines={2} style={s.buyerHeroTitle}>{name||'Your Company'}</Text><View style={s.buyerRoleBadge}><MaterialCommunityIcons name="account-outline" size={15} color={PURPLE}/><Text style={s.buyerRoleText}>Buyer</Text></View></View><Text style={s.buyerHeroSubtitle}>Enterprise Buyer Account</Text><View style={s.buyerVerified}><MaterialCommunityIcons name="check-circle" size={18} color="#16804A"/><Text style={s.buyerVerifiedText}>{profile?.verificationStatus==='APPROVED'?'Verified':profile?.verificationStatus||'Pending'}</Text></View></View>
   <MaterialCommunityIcons name="shopping-outline" size={70} color="rgba(255,255,255,0.22)" style={s.buyerHeroWatermark}/>
  </View>}
  {role==='BUYER'&&<View style={s.buyerWorkspaceCard}>
   <View style={s.buyerWorkspaceHeading}>
    <View style={{flex:1}}>
     <Text style={s.buyerWorkspaceTitle}>Buyer Workspace</Text>
     <Text style={s.buyerWorkspaceSubtitle}>Manage your complete buying activities</Text>
    </View>
   </View>
   <View style={s.buyerWorkspaceGrid}>
    {[
     {label:'Home',icon:'home-outline',section:'home'},
     {label:'My Requests',icon:'file-document-outline',section:'requests'},
     {label:'My Offers',icon:'swap-horizontal',section:'offers'},
     {label:'My Orders',icon:'archive-outline',section:'orders'},
     {label:'Order Tracking',icon:'factory',section:'tracking'},
     {label:'Samples',icon:'hanger',section:'samples'},
     {label:'Chats',icon:'message-text-outline',section:'chat'},
     {label:'Organization Settings',icon:'cog-outline',section:'organization-settings'},
    ].map(item=><Pressable key={item.section} accessibilityRole="button" onPress={()=>openBuyerWorkspaceItem(item.section)} style={({pressed})=>[s.buyerWorkspaceItem,pressed&&{opacity:0.72}]}>
     <MaterialCommunityIcons name={item.icon as any} size={25} color={PURPLE}/>
     <Text numberOfLines={2} style={s.buyerWorkspaceItemText}>{item.label}</Text>
     <MaterialCommunityIcons name="chevron-right" size={18} color="#9298A5" style={s.buyerWorkspaceChevron}/>
    </Pressable>)}
   </View>
  </View>}
  {role==='BUYER'&&<View style={s.buyerProfileCard} onLayout={event=>setOrganizationSectionY(event.nativeEvent.layout.y)}>
   <View style={s.buyerCardHeading}><MaterialCommunityIcons name="domain" size={30} color={PURPLE}/><View style={{flex:1}}><Text style={s.buyerCardTitle}>Organization Profile & Compliance</Text><Text style={s.buyerCardSubtitle}>Manage your enterprise details, verification and locations.</Text></View></View>
   <View style={s.buyerCardBody}>
    <View style={s.buyerVerification}><View style={{flex:1}}><Text style={s.buyerVerificationTitle}>Verification Status</Text><Text style={s.buyerVerificationSub}>{profile?.verificationStatus==='APPROVED'?'Enterprise identity verified':profile?.verificationStatus==='REJECTED'?'Verification needs attention':'Pending identity & GST verification'}</Text></View><View style={[s.buyerApprovedBadge,profile?.verificationStatus!=='APPROVED'&&s.buyerPendingBadge]}><MaterialCommunityIcons name={profile?.verificationStatus==='APPROVED'?'check-circle':'clock'} size={18} color={profile?.verificationStatus==='APPROVED'?'#16804A':'#596579'}/><Text style={s.buyerApprovedText}>{profile?.verificationStatus==='APPROVED'?'Approved':profile?.verificationStatus||'Pending'}</Text></View></View>
    <View style={s.buyerRows}>
     {renderBuyerField('name','Organization / Company Name','domain',name,setName,'Enter company name')}
     {renderBuyerField('legalName','Legal Name','card-account-details-outline',legalName,setLegalName,'Registered legal name (optional)')}
     {renderBuyerField('taxId','GSTIN / Tax Identification','file-document-outline',taxId,setTaxId,'e.g. 29AAAAA0000A1Z5')}
     {renderBuyerField('city','Primary Operating City','map-marker-outline',city,setCity,'e.g. Mumbai, Tirupur, Noida')}
     {renderBuyerField('country','Country','earth',country,setCountry,'Country')}
     {renderBuyerField('address','Registered Address / Factory Location','factory',address,setAddress,'Enter registered or factory address',true)}
    </View>
    {success!==''&&<View style={s.success}><MaterialCommunityIcons name="check-circle" size={18} color="#16804A"/><Text style={s.successText}>{success}</Text></View>}
    {!!error&&<Text style={s.error}>{error}</Text>}
    <Pressable disabled={saving} onPress={()=>void save()} style={[s.buyerSave,saving&&{opacity:.6}]}>{saving?<ActivityIndicator color="#fff"/>:<MaterialCommunityIcons name="content-save" size={24} color="#fff"/>}<Text style={s.buyerSaveText}>{saving?'Saving Changes...':'Save Changes'}</Text></Pressable>
   </View>
  </View>}
  {role==='BUYER'&&<Pressable accessibilityRole="button" onPress={confirmBuyerLogout} style={s.buyerLogoutButton}>
   <MaterialCommunityIcons name="logout" size={19} color="#C62828"/>
   <Text style={s.buyerLogoutText}>Log Out</Text>
  </Pressable>}
  {role==='SUPPLIER'&&(loading?<View style={s.state}><ActivityIndicator color={PURPLE}/><Text style={s.muted}>Loading organization profile...</Text></View>:<>
   <View style={s.card}><View style={s.statusRow}><View style={{flex:1}}><Text style={s.sectionTitle}>Verification Status</Text><Text style={s.statusDesc}>{profile?.verificationStatus==='APPROVED'?'Enterprise identity verified':profile?.verificationStatus==='REJECTED'?'Verification needs attention':'Pending identity & GST verification'}</Text></View><View style={[s.badge,profile?.verificationStatus==='APPROVED'&&s.approved]}><MaterialCommunityIcons name={profile?.verificationStatus==='APPROVED'?'check-circle':'clock'} size={18} color={profile?.verificationStatus==='APPROVED'?'#16804A':'#596579'}/><Text style={s.badgeText}>{profile?.verificationStatus||'PENDING'}</Text></View></View>
    <View style={s.separator}/>
    <Field label="ORGANIZATION / COMPANY NAME" value={name} onChange={setName} placeholder="Enter company name"/>
    <Field label="LEGAL NAME" value={legalName} onChange={setLegalName} placeholder="Registered legal name (optional)"/>
    <Field label="GSTIN / TAX IDENTIFICATION" value={taxId} onChange={setTaxId} placeholder="e.g. 29AAAAA0000A1Z5"/>
    <Field label="PRIMARY OPERATING CITY" value={city} onChange={setCity} placeholder="e.g. Mumbai, Tirupur, Noida"/>
    <Field label="COUNTRY" value={country} onChange={setCountry} placeholder="Country"/>
    <Field label="REGISTERED ADDRESS / FACTORY LOCATION" value={address} onChange={setAddress} placeholder="Enter registered or factory address"/>
    {role==='SUPPLIER'&&<Field label="SERVICEABLE REGIONS" value={serviceableRegions} onChange={setServiceableRegions} placeholder="e.g. Delhi NCR, UP, Haryana, Pan-India"/>}
    {role==='SUPPLIER'&&(<><View style={s.separator}/><Text style={s.sectionTitle}>Manufacturing Capabilities</Text>
     <Field label="YEARS IN BUSINESS" value={years} onChange={setYears} placeholder="e.g. 12"/>
     <Field label="MONTHLY PRODUCTION CAPACITY (PCS)" value={capacity} onChange={setCapacity} placeholder="e.g. 50000"/>
     <Field label="FACTORY BIO / EQUIPMENT & SPECIALIZATIONS" value={description} onChange={setDescription} placeholder="Describe machinery, facilities and specialization"/>
     <Field label="GARMENT CATEGORIES & CAPABILITIES (COMMA SEPARATED)" value={categories} onChange={setCategories} placeholder="Knits, Denim, Hoodies, Shirts"/>
    </>)}
    {success!==''&&<View style={s.success}><MaterialCommunityIcons name="check-circle" size={18} color="#16804A"/><Text style={s.successText}>{success}</Text></View>}
    {!!error&&<Text style={s.error}>{error}</Text>}
    <Pressable disabled={saving} onPress={()=>void save()} style={[s.save,saving&&{opacity:.6}]}>{saving?<ActivityIndicator color="#fff"/>:<MaterialCommunityIcons name="content-save" size={22} color="#fff"/>}<Text style={s.saveText}>{saving?'Saving Changes...':'Save Changes'}</Text></Pressable>
   </View>
  </>)}
 </ScrollView>
 {!keyboardVisible && <AppBottomNav role={navRole} activeSection="organization-settings" onNavigate={navigate} />}
 </KeyboardAvoidingView>;
}
const s=StyleSheet.create({
 screen:{flex:1,backgroundColor:ui.canvas},
 content:{paddingHorizontal:12,paddingTop:12,paddingBottom:22,gap:10,width:'100%',maxWidth:840,alignSelf:'center'},
 heading:{fontSize:16,lineHeight:21,fontWeight:'700',color:'#142033'},
 subheading:{fontSize:12,lineHeight:18,color:ui.muted,marginBottom:1},
 card:{backgroundColor:ui.surface,borderRadius:14,borderWidth:1,borderColor:ui.border,padding:12,gap:11},
 statusRow:{flexDirection:'row',alignItems:'center',gap:8},
 sectionTitle:{fontSize:14,fontWeight:'700',color:ui.ink},
 statusDesc:{fontSize:11,lineHeight:16,color:ui.muted,marginTop:3},
 badge:{flexDirection:'row',alignItems:'center',gap:4,paddingHorizontal:8,paddingVertical:6,borderRadius:30,backgroundColor:'#E5EDFF'},
 approved:{backgroundColor:'#E8F8EF'},
 badgeText:{fontSize:10,fontWeight:'700',color:'#4B5563'},
 separator:{height:1,backgroundColor:'#E9EAF0',marginVertical:1},
 field:{gap:5},
 label:{fontSize:10,fontWeight:'700',color:'#596273'},
 input:{height:39,borderWidth:1,borderColor:'#E2E4E9',borderRadius:9,paddingHorizontal:11,fontSize:13,color:ui.ink,backgroundColor:ui.surface},
 readOnly:{backgroundColor:'#F0F3FF'},
 save:{minHeight:44,alignSelf:'flex-end',backgroundColor:ui.accent,borderRadius:10,paddingHorizontal:18,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:8},
 saveText:{fontSize:13,fontWeight:'700',color:ui.surface},
 state:{minHeight:180,alignItems:'center',justifyContent:'center',gap:10},
 muted:{fontSize:12,color:ui.muted},
 error:{color:'#B42318',fontSize:12},
 success:{flexDirection:'row',alignItems:'center',gap:8,backgroundColor:'#ECFDF3',padding:10,borderRadius:10},
 successText:{flex:1,color:'#167447',fontSize:12,fontWeight:'600'},
 buyerHero:{minHeight:150,borderRadius:18,overflow:'hidden',backgroundColor:'#7C22D5',flexDirection:'row',alignItems:'center',padding:16,gap:13,position:'relative'},
 buyerLogoWrap:{width:86,height:86,borderRadius:50,backgroundColor:'#FFFFFF',alignItems:'center',justifyContent:'center',overflow:'hidden',borderWidth:2,borderColor:'rgba(255,255,255,0.75)'},
 buyerLogo:{width:'82%',height:'82%'},
 buyerLogoCamera:{position:'absolute',right:0,bottom:0,width:28,height:28,borderRadius:14,backgroundColor:'#351080',alignItems:'center',justifyContent:'center',borderWidth:2,borderColor:'#FFFFFF'},
 buyerHeroCopy:{flex:1,zIndex:2,gap:6},
 buyerHeroTitleRow:{flexDirection:'row',alignItems:'center',flexWrap:'wrap',gap:7},
 buyerHeroTitle:{fontSize:19,lineHeight:24,fontWeight:'800',color:'#FFFFFF',flexShrink:1},
 buyerRoleBadge:{flexDirection:'row',alignItems:'center',gap:3,backgroundColor:'#EBDFFF',paddingHorizontal:8,paddingVertical:4,borderRadius:20},
 buyerRoleText:{fontSize:11,fontWeight:'800',color:'#5D16B7'},
 buyerHeroSubtitle:{fontSize:13,color:'#FFFFFF',fontWeight:'500'},
 buyerVerified:{alignSelf:'flex-start',flexDirection:'row',alignItems:'center',gap:6,backgroundColor:'#E5F8EC',paddingHorizontal:11,paddingVertical:6,borderRadius:20,marginTop:3},
 buyerVerifiedText:{fontSize:12,fontWeight:'800',color:'#167447'},
 buyerHeroWatermark:{position:'absolute',right:9,bottom:9},
 buyerWorkspaceCard:{backgroundColor:'#FFFFFF',borderRadius:18,borderWidth:1,borderColor:'#E7E2F0',padding:15,elevation:1},
 buyerWorkspaceHeading:{marginBottom:13},
 buyerWorkspaceTitle:{fontSize:18,fontWeight:'800',color:'#17172C'},
 buyerWorkspaceSubtitle:{fontSize:12,lineHeight:18,color:'#737B89',marginTop:3},
 buyerWorkspaceGrid:{flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between',rowGap:10},
 buyerWorkspaceItem:{width:'48.5%',minHeight:88,borderRadius:13,borderWidth:1,borderColor:'#EAE5F2',backgroundColor:'#FFFFFF',paddingHorizontal:11,paddingVertical:11,justifyContent:'space-between',gap:7},
 buyerWorkspaceItemText:{fontSize:12.5,lineHeight:17,fontWeight:'700',color:'#202033',paddingRight:12},
 buyerWorkspaceChevron:{position:'absolute',right:8,bottom:9},
 buyerProfileCard:{backgroundColor:'#FFFFFF',borderRadius:18,borderWidth:1,borderColor:'#E7E2F0',overflow:'hidden',elevation:1},
 buyerCardHeading:{minHeight:82,paddingHorizontal:17,paddingVertical:13,flexDirection:'row',alignItems:'center',gap:13,borderBottomWidth:1,borderBottomColor:'#ECEAF1'},
 buyerCardTitle:{fontSize:17,lineHeight:22,fontWeight:'800',color:'#15162B'},
 buyerCardSubtitle:{fontSize:12,lineHeight:18,color:'#697386',marginTop:3},
 buyerCardBody:{paddingHorizontal:14,paddingTop:12,paddingBottom:14},
 buyerVerification:{minHeight:82,borderRadius:15,backgroundColor:'#F4EFFB',paddingHorizontal:15,paddingVertical:12,flexDirection:'row',alignItems:'center',gap:8,marginBottom:12},
 buyerVerificationTitle:{fontSize:15,fontWeight:'800',color:'#17172C'},
 buyerVerificationSub:{fontSize:12,color:'#697386',marginTop:4},
 buyerApprovedBadge:{flexDirection:'row',alignItems:'center',gap:5,paddingHorizontal:11,paddingVertical:8,borderRadius:24,backgroundColor:'#DDF5E7'},
 buyerPendingBadge:{backgroundColor:'#EEF1F6'},
 buyerApprovedText:{fontSize:12,fontWeight:'800',color:'#167447'},
 buyerRows:{borderTopWidth:1,borderTopColor:'#EAE8EF'},
 buyerFieldBlock:{borderBottomWidth:1,borderBottomColor:'#EAE8EF'},
 buyerFieldRow:{minHeight:75,flexDirection:'row',alignItems:'center',gap:13,paddingVertical:9},
 buyerFieldCopy:{flex:1,gap:5},
 buyerFieldLabel:{fontSize:13,fontWeight:'800',color:'#17172C'},
 buyerFieldValue:{fontSize:12,color:'#596273'},
 buyerFieldPlaceholder:{color:'#8A91A0'},
 buyerExpandButton:{width:34,height:42,alignItems:'center',justifyContent:'center'},
 buyerInputWrap:{paddingLeft:41,paddingRight:4,paddingBottom:12,gap:8},
 buyerFieldInput:{fontSize:13,color:'#25283A',paddingVertical:9,paddingHorizontal:11,minHeight:42,borderWidth:1,borderColor:'#DCD5E9',borderRadius:10,backgroundColor:'#FBFAFE'},
 buyerMultilineInput:{minHeight:86,paddingTop:10},
 buyerFieldDone:{alignSelf:'flex-end',minWidth:72,minHeight:34,paddingHorizontal:14,borderRadius:9,backgroundColor:ui.accent,alignItems:'center',justifyContent:'center'},
 buyerFieldDoneText:{fontSize:12,fontWeight:'800',color:'#FFFFFF'},
 buyerSave:{minHeight:56,marginTop:17,borderRadius:13,backgroundColor:ui.accent,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:12},
 buyerSaveText:{fontSize:16,fontWeight:'800',color:'#FFFFFF'},
 buyerLogoutButton:{minHeight:48,marginTop:2,marginBottom:8,borderRadius:12,borderWidth:1,borderColor:'#F1CACA',backgroundColor:'#FFF8F8',flexDirection:'row',alignItems:'center',justifyContent:'center',gap:9},
 buyerLogoutText:{fontSize:14,fontWeight:'800',color:'#C62828'}
});
