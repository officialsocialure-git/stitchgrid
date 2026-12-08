import React,{useCallback,useEffect,useMemo,useState} from "react";
import {ActivityIndicator,Alert,DeviceEventEmitter,Image,Modal,Pressable,ScrollView,StyleSheet,Text,TextInput,View} from "react-native";
import {useRouter} from "expo-router";
import {MaterialCommunityIcons} from "@expo/vector-icons";
import {useSafeAreaInsets} from "react-native-safe-area-context";
import * as SecureStore from "expo-secure-store";
import {AppBottomNav} from "@/components/navigation/AppBottomNav";
import {AppHeader} from "@/components/layout/AppHeader";
import {apiGet,apiPatch,apiRequest,API_BASE_URL} from "@/services/api";
import {ui} from "@/theme/ui";
import { ListSkeleton } from "@/components/Skeleton";
import { getGuestCart, updateGuestCartVariantSelections, removeGuestCartItem, clearGuestCart, type CartVariantSelections, type CartVariantLine } from "@/services/marketplace/cartService";
type Product={id:string;name:string;itemType:string;businessCategory?:string|null;imageUrl?:string|null;images?:{imageUrl:string;sortOrder:number}[];moq?:number|null;unitPrice?:number|string|null;maxUnitPrice?:number|string|null;material?:string|null;gsm?:number|null;gender?:string|null;colors?:string|null;sizes?:string|null;fabricDetails?:Record<string,any>|null;trimDetails?:Record<string,any>|null;priceTiers?:{minQuantity:number;unitPrice:number|string}[];isActive?:boolean;supplierProfile?:{organization:{id:string;name:string;city?:string|null;country?:string|null;verificationStatus?:string}}};
type Row={id:string;quantity:number;catalogItem:Product;variantSelections?:CartVariantSelections|null};
type CartData={items:Row[]};
const img=(v?:string|null)=>!v?"":v.startsWith("http")?v:API_BASE_URL.replace("/api","")+(v.startsWith("/")?"":"/")+v;
const cash=(v:number)=>"₹"+v.toLocaleString("en-IN");
export default function BuyerCartScreen(){
 const router=useRouter(),insets=useSafeAreaInsets();
 const [org,setOrg]=useState(""),[items,setItems]=useState<Row[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState(""),[busy,setBusy]=useState(""),[clearing,setClearing]=useState(false),[guestCart,setGuestCart]=useState(false);
 const [editRow,setEditRow]=useState<Row|null>(null),[editLines,setEditLines]=useState<CartVariantLine[]>([]),[editBusy,setEditBusy]=useState(false);
 const editProduct=editRow?.catalogItem;
 const editCategory=editRow?.variantSelections?.category||(editProduct?.businessCategory==="Fabrics"?"Fabrics":editProduct?.businessCategory==="Trims"?"Trims":"Garments");
 const editUnit=editRow?.variantSelections?.unit||(editCategory==="Fabrics"?"meters":"pieces");
 const editTotal=editLines.reduce((sum,line)=>sum+Math.max(0,Number(line.quantity)||0),0);
 const editPrice=Number(editProduct?.unitPrice)||0;
 const editLineLabel=(line:CartVariantLine)=>{const a=line.attributes||{};if(editCategory==="Garments")return a.size||"Selected size";if(editCategory==="Fabrics")return [a.shade||a.color,a.purchaseType].filter(Boolean).join(" · ")||"Selected shade";return [a.size,a.finish||a.color].filter(Boolean).join(" · ")||"Selected trim option";};
 const openEdit=(row:Row)=>{const lines=(row.variantSelections?.lines||[]).map(line=>({...line,attributes:{...line.attributes}}));if(!lines.length){Alert.alert("Variant details unavailable","This cart item has no saved variant breakdown. Please add the product again and select its variants.");return;}setEditRow(row);setEditLines(lines);};
 const load=useCallback(async()=>{setLoading(true);setError("");try{const [raw,token]=await Promise.all([SecureStore.getItemAsync("sg_membership"),SecureStore.getItemAsync("sg_token")]);const member=raw?JSON.parse(raw):null;const id=member?.organizationId||member?.organization?.id;if(!id||!token){setGuestCart(true);const guestRows=await getGuestCart();setItems(guestRows.map(row=>({id:row.catalogItemId,quantity:row.quantity,catalogItem:row.product,variantSelections:row.variantSelections})));return;}setGuestCart(false);setOrg(id);const data=await apiGet<CartData>("/cart?organizationId="+encodeURIComponent(id));setItems(Array.isArray(data?.items)?data.items:[]);}catch(e){setError(e instanceof Error?e.message:"Unable to load cart.");}finally{setLoading(false);}},[]);
 useEffect(()=>{void load();},[load]);
 const qty=useMemo(()=>items.reduce((n,x)=>n+x.quantity,0),[items]);
 const range=(p:Product)=>{const tiers=(p.priceTiers||[]).map(x=>Number(x.unitPrice)).filter(x=>x>0);const low=p.unitPrice!=null?Number(p.unitPrice):tiers.length?Math.min(...tiers):0;const high=p.maxUnitPrice!=null?Number(p.maxUnitPrice):tiers.length?Math.max(...tiers):low;return low?low===high?cash(low):cash(low)+" – "+cash(high):"Price on request";};
 const setEditLineQuantity=(index:number,value:number)=>setEditLines(old=>old.map((line,i)=>i===index?{...line,quantity:Math.max(0,Math.min(100000,Math.floor(value)||0))}:line));
 const saveEdit=async()=>{if(!editRow||editBusy)return;const lines=editLines.filter(line=>Number(line.quantity)>0).map(line=>({...line,quantity:Math.floor(Number(line.quantity)||0)}));const total=lines.reduce((sum,line)=>sum+line.quantity,0);const min=Math.max(Number(editRow.catalogItem.moq)||1,1);if(total<min){Alert.alert("Minimum order quantity","Select at least "+min+" "+editUnit+" to continue.");return;}if(total>100000){Alert.alert("Quantity limit","Maximum quantity is 100,000.");return;}const selections:CartVariantSelections={...(editRow.variantSelections||{category:editRow.catalogItem.businessCategory==="Fabrics"?"Fabrics":editRow.catalogItem.businessCategory==="Trims"?"Trims":"Garments",unit:editUnit,lines:[]}),lines};setEditBusy(true);try{let updated:Row;if(guestCart){await updateGuestCartVariantSelections(editRow.id,selections);updated={...editRow,quantity:total,variantSelections:selections};}else{updated=await apiPatch<Row>("/cart/items/"+encodeURIComponent(editRow.id),{buyerOrgId:org,quantity:total,variantSelections:selections});}setItems(old=>old.map(row=>row.id===editRow.id?updated:row));setEditRow(null);setEditLines([]);DeviceEventEmitter.emit("stitchgrid:cart-updated");}catch(e){Alert.alert("Unable to update cart",e instanceof Error?e.message:"Please try again.");}finally{setEditBusy(false);}};
 const remove=async(row:Row)=>{if(busy===row.id)return;setBusy(row.id);try{if(guestCart)await removeGuestCartItem(row.id);else await apiRequest("/cart/items/"+encodeURIComponent(row.id)+"?organizationId="+encodeURIComponent(org),{method:"DELETE"});setItems(old=>old.filter(x=>x.id!==row.id));DeviceEventEmitter.emit("stitchgrid:cart-updated");}catch(e){Alert.alert("Unable to remove",e instanceof Error?e.message:"Please try again.");}finally{setBusy("");}};
 const clear=()=>Alert.alert("Clear all items?","All products will be removed from your cart.",[{text:"Cancel",style:"cancel"},{text:"Clear All",style:"destructive",onPress:async()=>{setClearing(true);try{if(guestCart)await clearGuestCart();else await apiRequest("/cart?organizationId="+encodeURIComponent(org),{method:"DELETE"});setItems([]);DeviceEventEmitter.emit("stitchgrid:cart-updated");}catch(e){Alert.alert("Unable to clear cart",e instanceof Error?e.message:"Please try again.");}finally{setClearing(false);}}}]);
 return <View style={s.screen}>
  <AppHeader role="BUYER" guestMode={guestCart} showLogo showCart buyerHomeHeader />
  <View style={[s.header,{paddingTop:8}]}><Pressable onPress={()=>router.back()}><MaterialCommunityIcons name="arrow-left" size={27} color="#151827"/></Pressable><Text style={s.title}>My Cart ({items.length})</Text><Pressable disabled={!items.length||clearing} onPress={clear}><Text style={[s.clear,(!items.length||clearing)&&{opacity:.35}]}>Clear All</Text></Pressable></View>
  {loading?<ScrollView contentContainerStyle={s.list}><ListSkeleton count={3} variant="stacked" /></ScrollView>:error?<View style={s.center}><Text style={s.error}>{error}</Text><Pressable onPress={()=>void load()}><Text style={s.link}>Try Again</Text></Pressable></View>:!items.length?<View style={s.center}><MaterialCommunityIcons name="cart-outline" size={62} color="#C5C7D0"/><Text style={s.emptyTitle}>Your cart is empty</Text><Text style={s.muted}>Explore supplier products and add items to request quotations.</Text><Pressable style={s.shop} onPress={()=>router.push("/buyer/products" as any)}><Text style={s.shopText}>Explore Products</Text></Pressable></View>:<>
   <ScrollView contentContainerStyle={s.list} showsVerticalScrollIndicator={false}>
    {items.map(row=>{const p=row.catalogItem,orgInfo=p.supplierProfile?.organization,photo=p.imageUrl||p.images?.[0]?.imageUrl,unit=row.variantSelections?.unit||"pieces",variantLines=row.variantSelections?.lines||[];return <Pressable key={row.id} style={s.card} onPress={()=>openEdit(row)} disabled={busy===row.id} accessibilityRole="button" accessibilityLabel={"Edit variants and quantities for "+p.name}>
      <View style={s.photo}>{photo?<Image source={{uri:img(photo)}} style={s.image}/>:<MaterialCommunityIcons name="tshirt-crew-outline" size={40} color="#999"/>}</View>
      <View style={s.detail}>
       <View style={s.nameRow}><Text numberOfLines={2} style={s.product}>{p.name}</Text><Pressable style={s.editIconButton} onPress={()=>openEdit(row)} accessibilityRole="button" accessibilityLabel="Edit product quantities"><MaterialCommunityIcons name="pencil" size={17} color={ui.accent}/></Pressable><Pressable onPress={()=>remove(row)} disabled={busy===row.id}><MaterialCommunityIcons name="close" size={22} color="#171B2A"/></Pressable></View>
       <Text numberOfLines={1} style={s.meta}>{[p.material,p.gsm?p.gsm+" GSM":null,p.gender].filter(Boolean).join(" | ")||p.itemType}</Text>
       {orgInfo?<View style={s.supplierRow}><MaterialCommunityIcons name="check-circle" size={17} color={ui.accent}/><Text numberOfLines={1} style={s.supplier}>{orgInfo.name}</Text><MaterialCommunityIcons name="check-circle" size={16} color={ui.accent}/></View>:<Text style={s.meta}>Guest cart · Saved on this device</Text>}
       {!!variantLines.length&&<View style={s.variantChips}>{variantLines.filter(line=>line.quantity>0).map((line,index)=><View key={line.variantKey||String(index)} style={s.variantChip}><Text style={s.variantChipText}>{Object.values(line.attributes||{}).join(" · ")} × {line.quantity}</Text></View>)}</View>}
       <View style={s.bottom}><Text style={s.cartQty}>{row.quantity.toLocaleString("en-IN")} {unit}</Text><View style={{flex:1}}/><Text numberOfLines={1} style={s.price}>{range(p)}<Text style={s.per}> /{unit}</Text></Text></View>
      </View>
     </Pressable>})}
   </ScrollView>
   <View style={[s.footer,{paddingBottom:Math.max(insets.bottom,8)+7}]}>
    <View style={s.summary}><View style={s.summaryIcon}><MaterialCommunityIcons name="package-variant-closed" size={51} color={ui.accent}/></View><View style={{flex:1,gap:4}}><Text style={s.summaryTitle}>{items.length} Items Selected</Text><Text style={s.summaryDesc}>Request a quote from suppliers for these products.</Text><Text style={s.summaryQty}>{qty.toLocaleString("en-IN")} units in total</Text></View></View>
    <Pressable style={s.rfq} onPress={()=>guestCart?Alert.alert("Sign in to continue","Your guest cart is saved on this device. Sign in to submit an RFQ.",[{text:"Cancel",style:"cancel"},{text:"Sign in",onPress:()=>router.push("/login" as any)}]):router.push("/buyer/cart-rfq" as any)}><MaterialCommunityIcons name="file-document-outline" size={21} color="#fff"/><Text style={s.rfqText}>{guestCart?"Sign in to Request Quote":"Request Quote (RFQ)"}</Text><MaterialCommunityIcons name="arrow-right" size={22} color="#fff"/></Pressable>
   </View>
  </>}
  <Modal visible={!!editRow} transparent animationType="slide" onRequestClose={()=>setEditRow(null)}>
   <View style={s.editBackdrop}>
    <Pressable style={s.editDismiss} onPress={()=>setEditRow(null)}/>
    <View style={[s.editSheet,{paddingBottom:Math.max(insets.bottom,10)}]}>
     <View style={s.editHandle}/>
     <View style={s.editHeader}><Text style={s.editTitle}>Edit Quantity</Text><Pressable onPress={()=>setEditRow(null)} hitSlop={10}><MaterialCommunityIcons name="close" size={24} color="#171B2A"/></Pressable></View>
     {editRow&&<View style={s.editProductRow}>
      <View style={s.editProductPhoto}>{(editRow.catalogItem.imageUrl||editRow.catalogItem.images?.[0]?.imageUrl)?<Image source={{uri:img(editRow.catalogItem.imageUrl||editRow.catalogItem.images?.[0]?.imageUrl)}} style={s.editProductImage}/>:<MaterialCommunityIcons name="image-outline" size={28} color="#A6A0B2"/>}</View>
      <View style={{flex:1,gap:5}}><Text numberOfLines={2} style={s.editProductName}>{editRow.catalogItem.name}</Text><Text style={s.editProductMeta}>{editRow.variantSelections?.lines?.[0]?.attributes?.color ? "Color: "+editRow.variantSelections.lines[0].attributes.color : editRow.catalogItem.material||editRow.catalogItem.itemType}</Text></View>
     </View>}
     <ScrollView style={s.editScroll} contentContainerStyle={s.editScrollContent} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
      <Text style={s.editSectionTitle}>{editCategory==="Garments"?"Selected Sizes & Quantity":editCategory==="Fabrics"?"Selected Shades & Quantity":"Selected Trim Options & Quantity"} ({editUnit})</Text>
      {editLines.map((line,index)=><View key={line.variantKey||String(index)} style={s.editLine}>
       <View style={{flex:1,gap:3}}><Text style={s.editLineTitle}>{editLineLabel(line)}</Text>{editCategory==="Fabrics"&&<Text style={s.editLineHint}>{editRow?.variantSelections?.purchaseType||"Purchase quantity"}</Text>}</View>
       <View style={s.editCounter}>
        <Pressable style={s.editCounterButton} onPress={()=>setEditLineQuantity(index,line.quantity-1)}><MaterialCommunityIcons name="minus" size={18} color="#252239"/></Pressable>
        <TextInput value={String(line.quantity||0)} onChangeText={value=>setEditLineQuantity(index,Number(value.replace(/[^0-9]/g,""))||0)} keyboardType="number-pad" style={s.editCounterInput}/>
        <Pressable style={s.editCounterButton} onPress={()=>setEditLineQuantity(index,line.quantity+1)}><MaterialCommunityIcons name="plus" size={18} color="#252239"/></Pressable>
       </View>
      </View>)}
      <Text style={s.editHelper}>Only the variants you previously selected are shown.</Text>
     </ScrollView>
     <View style={s.editTotals}>
      <View style={s.editTotalRow}><Text style={s.editTotalLabel}>Total Quantity</Text><Text style={s.editTotalValue}>{editTotal.toLocaleString("en-IN")} {editUnit}</Text></View>
      <View style={s.editTotalRow}><Text style={s.editTotalLabel}>Estimated Total</Text><Text style={s.editTotalPrice}>{cash(editLines.reduce((sum,line)=>sum+(Number(line.quantity)||0)*(Number(line.unitPrice)||editPrice),0))}</Text></View>
     </View>
     <View style={s.editActions}>
      <Pressable style={s.cancelButton} onPress={()=>setEditRow(null)} disabled={editBusy}><Text style={s.cancelButtonText}>Cancel</Text></Pressable>
      <Pressable style={[s.updateButton,editBusy&&{opacity:.65}]} onPress={()=>void saveEdit()} disabled={editBusy}>{editBusy?<ActivityIndicator color="#fff"/>:<Text style={s.updateButtonText}>Update</Text>}</Pressable>
     </View>
    </View>
   </View>
  </Modal>
  <AppBottomNav role="BUYER" activeSection="cart" onNavigate={section=>{if(section==="home")router.replace("/workspace?role=BUYER" as any);else if(section!=="cart")router.push({pathname:"/buyer/[section]",params:{section}} as any);}}/>
 </View>;
}
const s=StyleSheet.create({
 screen:{flex:1,backgroundColor:"#fff"},header:{minHeight:64,flexDirection:"row",alignItems:"center",paddingHorizontal:18,paddingBottom:12,gap:13},title:{flex:1,fontSize:23,fontWeight:"900",color:"#171B2A"},clear:{fontSize:15,fontWeight:"800",color:ui.accent},
 list:{paddingHorizontal:14,paddingTop:8,paddingBottom:15,gap:12},card:{minHeight:150,flexDirection:"row",alignItems:"center",padding:10,borderRadius:18,borderWidth:1,borderColor:"#E8E7ED",backgroundColor:"#fff",gap:11,elevation:1,shadowColor:"#101828",shadowOpacity:.05,shadowRadius:5,shadowOffset:{width:0,height:2}},
 photo:{width:108,height:124,borderRadius:13,backgroundColor:"#F2F2F4",overflow:"hidden",alignItems:"center",justifyContent:"center"},image:{width:"100%",height:"100%",resizeMode:"contain"},detail:{flex:1,minWidth:0,gap:5},nameRow:{flexDirection:"row",alignItems:"flex-start",gap:5},product:{flex:1,fontSize:15,fontWeight:"900",color:"#151827",lineHeight:19},meta:{fontSize:13,color:"#606A7B"},supplierRow:{flexDirection:"row",alignItems:"center",gap:5},supplier:{fontSize:13,fontWeight:"800",color:"#171B2A",flexShrink:1},variantSummary:{gap:2,paddingVertical:3},variantSummaryText:{fontSize:10,color:"#625B70",fontWeight:"600"},
 bottom:{flexDirection:"row",alignItems:"center",gap:7,marginTop:4},counter:{minWidth:112,height:35,borderWidth:1,borderColor:"#E3E2E8",borderRadius:11,flexDirection:"row",alignItems:"center",justifyContent:"space-around",paddingHorizontal:4},quantityInput:{minWidth:42,maxWidth:54,paddingVertical:0,paddingHorizontal:2,textAlign:"center",fontSize:15,fontWeight:"900",color:"#171B2A"},pcs:{fontSize:12,color:"#171B2A"},price:{flex:1,fontSize:12,fontWeight:"900",color:"#171B2A",textAlign:"right"},per:{fontSize:10,fontWeight:"500",color:"#171B2A"},
 footer:{paddingHorizontal:14,paddingTop:10,gap:11,borderTopWidth:1,borderTopColor:"#F0EFF3",backgroundColor:"#fff"},summary:{minHeight:100,backgroundColor:"#F5ECFF",borderRadius:18,borderWidth:1,borderColor:"#E8D9FF",padding:13,flexDirection:"row",alignItems:"center",gap:13},summaryIcon:{width:70,alignItems:"center",justifyContent:"center",borderRightWidth:1,borderRightColor:"#DCC8F7",paddingRight:9},summaryTitle:{fontSize:17,fontWeight:"900",color:"#171B2A"},summaryDesc:{fontSize:13,lineHeight:18,color:"#444B5B"},summaryQty:{fontSize:11,color:"#6B6476",fontWeight:"700"},rfq:{height:55,borderRadius:13,backgroundColor:ui.accent,flexDirection:"row",alignItems:"center",justifyContent:"center",gap:11},rfqText:{fontSize:16,fontWeight:"900",color:"#fff"},
 center:{flex:1,alignItems:"center",justifyContent:"center",padding:28,gap:12},emptyTitle:{fontSize:19,fontWeight:"900",color:"#171B2A"},muted:{fontSize:13,color:"#77808D",textAlign:"center"},error:{fontSize:13,color:"#B42318",textAlign:"center"},link:{color:ui.accent,fontWeight:"800"},shop:{paddingHorizontal:22,paddingVertical:12,borderRadius:11,backgroundColor:ui.accent},shopText:{fontSize:14,color:"#fff",fontWeight:"800"},
 editIconButton:{width:32,height:32,borderRadius:10,backgroundColor:"#F3EBFF",alignItems:"center",justifyContent:"center"},
 variantChips:{flexDirection:"row",flexWrap:"wrap",gap:6,paddingVertical:3},variantChip:{paddingHorizontal:9,paddingVertical:5,borderRadius:8,backgroundColor:"#F3EBFF"},variantChipText:{fontSize:11,fontWeight:"800",color:"#4B16B5"},cartQty:{fontSize:13,fontWeight:"900",color:ui.accent},
 editBackdrop:{flex:1,backgroundColor:"rgba(15,13,26,0.42)",justifyContent:"flex-end"},editDismiss:{flex:1},editSheet:{maxHeight:"82%",backgroundColor:"#fff",borderTopLeftRadius:24,borderTopRightRadius:24,paddingHorizontal:18,paddingTop:9},editHandle:{width:42,height:4,borderRadius:4,backgroundColor:"#C9C6D0",alignSelf:"center",marginBottom:13},editHeader:{minHeight:44,flexDirection:"row",alignItems:"center",justifyContent:"space-between",borderBottomWidth:1,borderBottomColor:"#F0EDF4",paddingBottom:10},editTitle:{fontSize:19,fontWeight:"900",color:"#171B2A"},
 editProductRow:{flexDirection:"row",alignItems:"center",gap:12,paddingVertical:14,borderBottomWidth:1,borderBottomColor:"#F1EFF4"},editProductPhoto:{width:76,height:76,borderRadius:12,backgroundColor:"#F3F2F5",overflow:"hidden",alignItems:"center",justifyContent:"center"},editProductImage:{width:"100%",height:"100%",resizeMode:"contain"},editProductName:{fontSize:14,fontWeight:"900",color:"#171B2A"},editProductMeta:{fontSize:12,color:"#6D6878"},
 editScroll:{flexGrow:0},editScrollContent:{paddingTop:14,paddingBottom:12,gap:8},editSectionTitle:{fontSize:14,fontWeight:"900",color:"#211D30",marginBottom:3},editLine:{minHeight:58,flexDirection:"row",alignItems:"center",gap:12,borderBottomWidth:1,borderBottomColor:"#F0EDF3",paddingVertical:7},editLineTitle:{fontSize:14,fontWeight:"800",color:"#242033"},editLineHint:{fontSize:11,color:"#817B8D"},editHelper:{fontSize:11,color:"#746D80",backgroundColor:"#F5ECFF",borderRadius:9,paddingHorizontal:10,paddingVertical:9},editCounter:{height:40,minWidth:126,borderWidth:1,borderColor:"#E6E2EC",borderRadius:11,flexDirection:"row",alignItems:"center",justifyContent:"space-between"},editCounterButton:{width:38,height:38,alignItems:"center",justifyContent:"center",backgroundColor:"#F7F6F9",borderRadius:9},editCounterInput:{minWidth:42,padding:0,textAlign:"center",fontSize:15,fontWeight:"900",color:"#171B2A"},
 editTotals:{marginTop:10,padding:14,borderRadius:14,backgroundColor:"#F5ECFF",gap:10},editTotalRow:{flexDirection:"row",alignItems:"center",justifyContent:"space-between"},editTotalLabel:{fontSize:13,fontWeight:"800",color:"#29243A"},editTotalValue:{fontSize:14,fontWeight:"900",color:ui.accent},editTotalPrice:{fontSize:18,fontWeight:"900",color:ui.accent},
 editActions:{flexDirection:"row",gap:10,paddingTop:14},cancelButton:{flex:1,height:50,borderWidth:1,borderColor:"#DAD6E2",borderRadius:12,alignItems:"center",justifyContent:"center"},cancelButtonText:{fontSize:15,fontWeight:"800",color:"#171B2A"},updateButton:{flex:1,height:50,borderRadius:12,backgroundColor:ui.accent,alignItems:"center",justifyContent:"center"},updateButtonText:{fontSize:15,fontWeight:"900",color:"#fff"}
});
