import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator, Alert, DeviceEventEmitter, Image, Modal, Pressable, ScrollView, Share, StyleSheet, Text, TextInput, View,
} from 'react-native';
import type { ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as SecureStore from 'expo-secure-store';
import { AppHeader } from '@/components/layout/AppHeader';
import { apiGet, apiPost, API_BASE_URL } from '@/services/api';
import { ui } from '@/theme/ui';
import { DetailSkeleton } from '@/components/Skeleton';
import { getWishlistIds, toggleWishlistProduct } from '@/services/wishlist/wishlistService';
import { addGuestCartItem, type CartVariantSelections } from '@/services/marketplace/cartService';

type Media = { id: string; mediaType: string; url: string; sortOrder: number };
type Review = { id: string; rating: number; comment?: string | null; createdAt: string; reviewerName: string };
type ProductReview = Review & { photoUrls?: string[] | null };
type ProductCard = {
  id: string; name: string; itemType: string; businessCategory?: string | null;
  imageUrl?: string | null; images?: { imageUrl: string; sortOrder?: number }[];
  moq?: number | null; unitPrice?: number | string | null; maxUnitPrice?: number | string | null;
  currency?: string; material?: string | null; gsm?: number | null;
  fabricDetails?: Record<string, any> | null; trimDetails?: Record<string, any> | null;
  priceTiers?: { minQuantity: number; maxQuantity?: number | null; unitPrice: number | string }[];
  offer?: { discountType: 'PERCENTAGE' | 'FIXED'; discountValue: number | string; startsAt: string; endsAt: string; minQuantity?: number | null; message?: string | null; isActive: boolean } | null;
  supplierProfile?: { organization?: { id: string; name: string; city?: string | null; country?: string | null; verificationStatus?: string } };
};
type Product = ProductCard & {
  supplierBusinessMedia?: Media[];
  description?: string | null; gender?: string | null; sizes?: string | null; colors?: string | null;
  customization?: boolean; manufacturingType?: string | null; productDetails?: Record<string, any> | null;
  images?: { id?: string; imageUrl: string; sortOrder: number }[];
  supplierProfile?: {
    id: string; organizationId: string; description?: string | null; yearsInBusiness?: number | null;
    productionCapacity?: number | null; minimumOrderQuantity?: number | null;
    fabricMinimumOrderQuantity?: number | null; sampleDevelopment?: boolean;
    machineryEquipment?: any; fabricManufacturingCapabilities?: any; trimManufacturingCapabilities?: any;
    workforceResources?: { id: string; resource: string; availability: string; headcount?: number | null }[];
    capabilities?: { id: string; capabilityGroup: string; value: string }[];
    certifications?: { id: string; name: string; issuer?: string | null; status: string }[];
    organization?: {
      id: string; name: string; city?: string | null; country?: string | null; address?: string | null;
      businessType?: string | null; verificationStatus: string; businessMedia?: Media[];
    };
  };
  productRating?: { average: number | null; count: number; breakdown: { rating: number; count: number }[] };
  productReviews?: ProductReview[];
  supplierRating?: { average: number | null; count: number; breakdown: { rating: number; count: number }[] };
  supplierReviews?: Review[];
  moreFromVendor?: ProductCard[];
  relatedProducts?: ProductCard[];
};

type Tab = 'Overview' | 'Details' | 'Supplier';
const P = ui.accent;
const imageUrl = (value?: string | null) => !value ? '' : /^https?:\/\//i.test(value)
  ? value : `${API_BASE_URL.replace(/\/api\/?$/, '')}${value.startsWith('/') ? '' : '/'}${value}`;
const money = (value: number | string | null | undefined, currency = 'INR') => {
  if (value == null || value === '') return 'Price on request';
  const amount = Number(value);
  return Number.isFinite(amount) ? `${currency === 'INR' ? '₹' : currency + ' '}${amount.toLocaleString('en-IN', { maximumFractionDigits: 2 })}` : 'Price on request';
};
const listValue = (value?: string | null) => (value || '').split(',').map(v => v.trim()).filter(Boolean);
const present = (value: unknown) => value !== null && value !== undefined && value !== '';
const pluralizeUnit = (unit: string, count: number) => {
  if (count === 1 || unit === 'kg') return unit;
  return unit.endsWith('s') ? unit : `${unit}s`;
};

export default function BuyerProductDetailsScreen({ guestMode = false }: { guestMode?: boolean }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { productId } = useLocalSearchParams<{ productId: string }>();
  const [item, setItem] = useState<Product | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeImage, setActiveImage] = useState('');
  const [tab, setTab] = useState<Tab>('Overview');
  const [selectedSize, setSelectedSize] = useState('');
  const [selectedColor, setSelectedColor] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [buyerOrgId, setBuyerOrgId] = useState('');
  const [reviewModal, setReviewModal] = useState(false);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [reviewBusy, setReviewBusy] = useState(false);
  const [factoryGalleryOpen, setFactoryGalleryOpen] = useState(false);
  const [selectedFactoryPhoto, setSelectedFactoryPhoto] = useState<Media | null>(null);
  const [supplierBusinessMedia, setSupplierBusinessMedia] = useState<Media[]>([]);
  const [titleExpanded, setTitleExpanded] = useState(false);
  const [keyAttributesModalOpen, setKeyAttributesModalOpen] = useState(false);
  const [galleryWidth, setGalleryWidth] = useState(0);
  const [cartBusy, setCartBusy] = useState(false);
  const cartBusyRef = React.useRef(false);
  const [cartDone, setCartDone] = useState(false);
  const cartDoneTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const [variantSheetOpen, setVariantSheetOpen] = useState(false);
  const [variantColor, setVariantColor] = useState('');
  const [variantSizeQuantities, setVariantSizeQuantities] = useState<Record<string, number>>({});
  const [variantTrimSize, setVariantTrimSize] = useState('');
  const [variantFinish, setVariantFinish] = useState('');
  const [variantQuantity, setVariantQuantity] = useState(0);
  const [isWishlisted, setIsWishlisted] = useState(false);
  const wishlistBusyRef = React.useRef(false);
  const [relatedFeed, setRelatedFeed] = useState<ProductCard[]>([]);
  const [relatedPage, setRelatedPage] = useState(0);
  const [relatedHasMore, setRelatedHasMore] = useState(true);
  const [relatedLoading, setRelatedLoading] = useState(false);
  const [vendorFeed, setVendorFeed] = useState<ProductCard[]>([]);
  const [vendorPage, setVendorPage] = useState(0);
  const [vendorHasMore, setVendorHasMore] = useState(true);
  const [vendorLoading, setVendorLoading] = useState(false);
  const vendorLoadingRef = React.useRef(false);
  const relatedLoadingRef = React.useRef(false);
  const scrollRef = React.useRef<ScrollViewInstance | null>(null);
  const galleryScrollRef = React.useRef<ScrollViewInstance | null>(null);
  const [pricePanelY, setPricePanelY] = useState(0);

  const load = useCallback(async () => {
    if (!productId) return;
    setLoading(true); setError('');
    setSupplierBusinessMedia([]);
    try {
      const [product, membershipRaw] = await Promise.all([
        apiGet<Product>(`/products/${encodeURIComponent(String(productId))}`),
        SecureStore.getItemAsync('sg_membership'),
      ]);
      setItem(product);
      setKeyAttributesModalOpen(false);
      // Prefer the explicit gallery payload returned by the product API; keep the
      // nested organization media as a backward-compatible fallback.
      const productGallery = Array.isArray(product.supplierBusinessMedia) ? product.supplierBusinessMedia : [];
      const embeddedBusinessMedia = product.supplierProfile?.organization?.businessMedia || [];
      const mediaById = new Map([...embeddedBusinessMedia, ...productGallery].map(media => [media.id, media]));
      setSupplierBusinessMedia([...mediaById.values()]);
      setActiveImage(product.imageUrl || product.images?.[0]?.imageUrl || '');
      setSelectedSize(listValue(product.sizes)[0] || '');
      setSelectedColor(listValue(product.colors)[0] || '');
      setQuantity(Math.max(1, Number(product.moq) || 1));
      if (membershipRaw) {
        const membership = JSON.parse(membershipRaw);
        setBuyerOrgId(membership.organizationId || membership.organization?.id || '');
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load product details.');
    } finally { setLoading(false); }
  }, [productId]);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    if (!item?.id) return;
    let active = true;
    getWishlistIds(guestMode).then(ids => {
      if (active) setIsWishlisted(ids.includes(item.id));
    }).catch(() => {
      if (active) setIsWishlisted(false);
    });
    return () => { active = false; };
  }, [item?.id, guestMode]);

  const loadRelatedPage = useCallback(async (page: number, reset = false) => {
    if (!item || relatedLoadingRef.current) return;
    relatedLoadingRef.current = true;
    setRelatedLoading(true);
    try {
      const params = new URLSearchParams({
        businessCategory: item.businessCategory || 'Garments',
        page: String(page),
        limit: '12',
        sort: 'NEWEST',
      });
      const result = await apiGet<{ items?: ProductCard[]; total?: number; pages?: number }>(`/products?${params.toString()}`);
      const fetched = (Array.isArray(result?.items) ? result.items : []).filter(product => product.id !== item.id);
      setRelatedFeed(previous => {
        const base = reset ? [] : previous;
        const seen = new Set(base.map(product => product.id));
        return [...base, ...fetched.filter(product => !seen.has(product.id))];
      });
      setRelatedPage(page);
      setRelatedHasMore(page < Number(result?.pages || 0) && fetched.length > 0);
    } catch {
      // Keep already loaded recommendations visible if a later page fails.
      setRelatedHasMore(false);
    } finally {
      relatedLoadingRef.current = false;
      setRelatedLoading(false);
    }
  }, [item]);

  useEffect(() => {
    if (!item?.id) return;
    setRelatedFeed([]);
    setRelatedPage(0);
    setRelatedHasMore(true);
    void loadRelatedPage(1, true);
  }, [item?.id, loadRelatedPage]);

  const loadVendorPage = useCallback(async (page: number, reset = false) => {
    const supplierProfileId = item?.supplierProfile?.id;
    if (!supplierProfileId || vendorLoadingRef.current) return;
    vendorLoadingRef.current = true;
    setVendorLoading(true);
    try {
      const params = new URLSearchParams({
        supplierProfileId,
        page: String(page),
        limit: '12',
        sort: 'NEWEST',
      });
      const result = await apiGet<{ items?: ProductCard[]; total?: number; pages?: number }>(`/products?${params.toString()}`);
      const fetched = (Array.isArray(result?.items) ? result.items : []).filter(product => product.id !== item?.id);
      setVendorFeed(previous => {
        const base = reset ? [] : previous;
        const seen = new Set(base.map(product => product.id));
        return [...base, ...fetched.filter(product => !seen.has(product.id))];
      });
      setVendorPage(page);
      setVendorHasMore(page < Number(result?.pages || 0) && fetched.length > 0);
    } catch {
      setVendorHasMore(false);
    } finally {
      vendorLoadingRef.current = false;
      setVendorLoading(false);
    }
  }, [item]);

  useEffect(() => {
    if (!item?.supplierProfile?.id) return;
    setVendorFeed([]);
    setVendorPage(0);
    setVendorHasMore(true);
    void loadVendorPage(1, true);
  }, [item?.id, item?.supplierProfile?.id, loadVendorPage]);

  const org = item?.supplierProfile?.organization;
  const supplier = item?.supplierProfile;
  const images = useMemo(() => {
    if (!item) return [];
    return [...new Set([item.imageUrl, ...(item.images || []).sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)).map(x => x.imageUrl)].filter((v): v is string => !!v))];
  }, [item]);
  useEffect(() => {
    if (galleryWidth > 0 && images.length > 0) {
      galleryScrollRef.current?.scrollTo({ x: Math.max(0, images.indexOf(activeImage)) * galleryWidth, animated: false });
    }
  }, [item?.id, galleryWidth]);
  useEffect(() => () => {
    if (cartDoneTimer.current) clearTimeout(cartDoneTimer.current);
  }, []);
  const sizes = listValue(item?.sizes);
  const colors = listValue(item?.colors);
  const productCategory = item?.businessCategory === 'Fabrics' ? 'Fabrics' : item?.businessCategory === 'Trims' ? 'Trims' : 'Garments';
  const fabricColors = Array.isArray(item?.fabricDetails?.colours) ? item.fabricDetails.colours.map(String) : listValue(item?.fabricDetails?.colours || item?.colors);
  const trimColors = Array.isArray(item?.trimDetails?.colors) ? item.trimDetails.colors.map(String) : listValue(item?.trimDetails?.colors || item?.colors);
  const trimSizes = listValue(item?.trimDetails?.size);
  const trimFinishes = listValue(item?.trimDetails?.finish);
  const variantColors = productCategory === 'Fabrics' ? fabricColors : productCategory === 'Trims' ? trimColors : colors;
  const variantMinQty = Math.max(1, Number(item?.moq) || 1);
  const variantUnitPrice = Number(item?.unitPrice) || 0;
  const variantTotalQty = productCategory === 'Garments'
    ? Object.values(variantSizeQuantities).reduce((sum, value) => sum + Math.max(0, Number(value) || 0), 0)
    : Math.max(0, Number(variantQuantity) || 0);
  const variantTier = [...(item?.priceTiers || [])].filter(tier => Number(tier.minQuantity) <= variantTotalQty).sort((a, b) => Number(b.minQuantity) - Number(a.minQuantity))[0];
  const variantAppliedUnitPrice = variantTier ? Number(variantTier.unitPrice) : variantUnitPrice;
  const unit = item?.businessCategory === 'Fabrics'
    ? String(item.fabricDetails?.priceUnit || 'meter').toLowerCase()
    : item?.businessCategory === 'Trims' ? String(item.trimDetails?.priceUnit || 'piece').toLowerCase() : 'piece';
  const activeOffer = item?.offer && item.offer.isActive && Date.now() >= new Date(item.offer.startsAt).getTime() && Date.now() <= new Date(item.offer.endsAt).getTime() ? item.offer : null;
  const offerDiscountLabel = activeOffer ? (activeOffer.discountType === 'PERCENTAGE' ? `${Number(activeOffer.discountValue)}% off` : `${money(activeOffer.discountValue, item?.currency)} off`) : '';
  const offerEndLabel = activeOffer ? new Date(activeOffer.endsAt).toLocaleDateString('en-US', { day: 'numeric', month: 'short' }) : '';
  const discountedUnitPrice = (originalPrice: number | string, tierMinQuantity: number) => {
    const original = Number(originalPrice);
    if (!activeOffer || !Number.isFinite(original) || original <= 0 || (activeOffer.minQuantity != null && tierMinQuantity < Number(activeOffer.minQuantity))) return null;
    const discount = Number(activeOffer.discountValue);
    const discounted = activeOffer.discountType === 'PERCENTAGE' ? original * (1 - discount / 100) : original - discount;
    return discounted > 0 ? Math.round((discounted + Number.EPSILON) * 100) / 100 : null;
  };
  const variantDiscountedUnitPrice = variantTotalQty > 0 ? discountedUnitPrice(variantAppliedUnitPrice, variantTotalQty) : null;
  const variantTotalPrice = variantTotalQty * (variantDiscountedUnitPrice ?? variantAppliedUnitPrice);
  const offerQuantityNote = activeOffer?.minQuantity ? ` on ${Number(activeOffer.minQuantity).toLocaleString('en-IN')}+ ${pluralizeUnit(unit, Number(activeOffer.minQuantity))}` : '';
  const offerBannerText = activeOffer
    ? activeOffer.message?.trim()
      ? `${offerDiscountLabel} ends ${offerEndLabel} · ${activeOffer.message.trim()}`
      : `${offerDiscountLabel}${offerQuantityNote} ends ${offerEndLabel}`
    : '';
  const offerBadgeSummary = activeOffer
    ? activeOffer.minQuantity
      ? `${offerDiscountLabel} | Orders ${Number(activeOffer.minQuantity).toLocaleString('en-IN')}+ ${pluralizeUnit(unit, Number(activeOffer.minQuantity))}`
      : `${offerDiscountLabel} | Lowest prices`
    : '';
  const minPrice = item?.unitPrice != null ? Number(item.unitPrice) : null;
  const maxPrice = item?.maxUnitPrice != null ? Number(item.maxUnitPrice) : minPrice;
  const displayedPriceTiers = (() => {
    const tiers = item?.priceTiers || [];
    if (!tiers.length) return [];
    const offerMin = activeOffer?.minQuantity ? Number(activeOffer.minQuantity) : null;
    if (!offerMin) return tiers.slice(0, 5).map(tier => ({ ...tier, discountedPrice: discountedUnitPrice(tier.unitPrice, Number(tier.minQuantity)) }));
    let sourceIndex = -1;
    tiers.forEach((tier, index) => { if (Number(tier.minQuantity) <= offerMin) sourceIndex = index; });
    if (sourceIndex < 0) return tiers.slice(0, 5).map(tier => ({ ...tier, discountedPrice: discountedUnitPrice(tier.unitPrice, Number(tier.minQuantity)) }));
    const sourceTier = tiers[sourceIndex];
    if (Number(sourceTier.minQuantity) === offerMin) return tiers.slice(0, 5).map(tier => ({ ...tier, discountedPrice: discountedUnitPrice(tier.unitPrice, Number(tier.minQuantity)) }));
    if (sourceTier.maxQuantity != null && offerMin > Number(sourceTier.maxQuantity)) return tiers.slice(0, 5).map(tier => ({ ...tier, discountedPrice: null }));
    const nextTier = tiers[sourceIndex + 1];
    return [
      ...tiers.slice(0, sourceIndex).map(tier => ({ ...tier, discountedPrice: null })),
      { ...sourceTier, maxQuantity: offerMin - 1, discountedPrice: null },
      { ...sourceTier, minQuantity: offerMin, maxQuantity: nextTier ? Number(nextTier.minQuantity) - 1 : sourceTier.maxQuantity ?? null, discountedPrice: discountedUnitPrice(sourceTier.unitPrice, offerMin) },
      ...tiers.slice(sourceIndex + 1, 5).map(tier => ({ ...tier, discountedPrice: discountedUnitPrice(tier.unitPrice, Number(tier.minQuantity)) }))
    ].slice(0, 5);
  })();
  const reviews = item?.supplierReviews || [];
  const rating = item?.productRating?.average;
  const supplierRating = item?.supplierRating?.average;
  const productReviews = item?.productReviews || [];
  const media = supplierBusinessMedia.length ? supplierBusinessMedia : supplier?.organization?.businessMedia || [];
  const companyLogo = media.find(m => String(m.mediaType).toUpperCase() === 'COMPANY_LOGO');
  const factoryMedia = media.filter(m => ['FACTORY_PHOTO', 'WORK_PROCESS', 'COMPANY_PHOTO', 'COVER_PHOTO'].includes(String(m.mediaType).toUpperCase()));
  // Match the Public Supplier Profile Factory tab: company, factory and work-process photos.
  const factoryPhotos = media
    .filter(m => ['FACTORY_PHOTO', 'COMPANY_PHOTO', 'WORK_PROCESS'].includes(String(m.mediaType).toUpperCase()) && typeof m.url === 'string' && m.url.trim())
    .sort((a, b) => (Number(a.sortOrder) || 0) - (Number(b.sortOrder) || 0));
  const factoryPhotoRows = useMemo(() => {
    const photos = factoryPhotos.slice(0, 4);
    const rows: { type: 'full' | 'pair'; photos: typeof photos }[] = [];
    let index = 0;
    while (index < photos.length) {
      if (index % 3 === 0 || index === photos.length - 1) {
        rows.push({ type: 'full', photos: [photos[index]] });
        index += 1;
      } else {
        rows.push({ type: 'pair', photos: photos.slice(index, index + 2) });
        index += 2;
      }
    }
    return rows;
  }, [factoryPhotos]);
  const verified = org?.verificationStatus === 'APPROVED';
  const a1Content = item?.productDetails?.a1Content;
  const a1GalleryImages = a1Content?.heroImageUrl
    ? [a1Content.heroImageUrl, ...(Array.isArray(a1Content.tiles) ? a1Content.tiles.filter((tile: any) => tile?.imageUrl).map((tile: any) => tile.imageUrl) : [])].slice(0, 20)
    : [];
  const showA1Content = a1GalleryImages.length > 0;
  const a1GalleryRows = useMemo(() => {
    const rows: { type: 'full' | 'pair'; images: string[] }[] = [];
    let index = 0;
    while (index < a1GalleryImages.length) {
      if (index % 3 === 0 || index === a1GalleryImages.length - 1) {
        rows.push({ type: 'full', images: [a1GalleryImages[index]] });
        index += 1;
      } else {
        rows.push({ type: 'pair', images: [a1GalleryImages[index], a1GalleryImages[index + 1]] });
        index += 2;
      }
    }
    return rows;
  }, [a1GalleryImages]);

  const submitProductReview = async () => {
    if (!item || !buyerOrgId) {
      Alert.alert('Buyer sign-in required', 'Please sign in with your buyer organization before submitting a review.');
      return;
    }
    setReviewBusy(true);
    try {
      await apiPost(`/products/${encodeURIComponent(item.id)}/reviews`, {
        buyerOrgId, rating: reviewRating, comment: reviewComment.trim(), photoUrls: [],
      });
      setReviewModal(false);
      setReviewComment('');
      setReviewRating(5);
      await load();
      Alert.alert('Review submitted', 'Thank you. Your verified product review has been saved.');
    } catch (e) {
      Alert.alert('Unable to submit review', e instanceof Error ? e.message : 'A completed order is required to review this product.');
    } finally { setReviewBusy(false); }
  };

  const sendInquiry = () => {
    if (!item) return;
    if (guestMode || !buyerOrgId) {
      Alert.alert('Sign in required', 'Please sign in with your buyer organization to start an order.', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Sign in', onPress: () => router.push('/login' as any) },
      ]);
      return;
    }
    router.push({
      pathname: '/buyer/post-rfq',
      params: {
        supplierName: org?.name || 'Supplier', supplierOrgId: org?.id || '',
        productId: item.id, productName: item.name,
        productCategory: item.businessCategory || '', productMaterial: item.material || '',
        quantity: String(quantity), size: selectedSize, color: selectedColor,
      },
    } as any);
  };

  const openProduct = (product: ProductCard) => router.push({ pathname: '/buyer/product/[productId]', params: { productId: product.id, ...(guestMode ? { guest: '1' } : {}) } } as any);
  const openSupplier = () => {
    if (org?.id) router.push({ pathname: '/buyer/supplier/[organizationId]', params: { organizationId: org.id } } as any);
  };

  const toggleProductWishlist = async () => {
    if (!item || wishlistBusyRef.current) return;
    const wasWishlisted = isWishlisted;
    const nextWishlisted = !wasWishlisted;
    wishlistBusyRef.current = true;
    setIsWishlisted(nextWishlisted);
    try {
      const ids = await toggleWishlistProduct(item.id, wasWishlisted, guestMode);
      setIsWishlisted(ids.includes(item.id));
    } catch (e) {
      setIsWishlisted(wasWishlisted);
      Alert.alert('Wishlist unavailable', e instanceof Error ? e.message : 'Please try again.');
    } finally {
      wishlistBusyRef.current = false;
    }
  };

  const shareProduct = async () => {
    if (!item) return;
    try {
      await Share.share({
        message: `${item.name} by ${org?.name || 'STITCHGRID Supplier'}`,
      });
    } catch {
      // Ignore user-cancelled share sheets.
    }
  };

  const openVariantSheet = () => {
    if (!item) return;
    setVariantColor(variantColors[0] || '');
    setVariantSizeQuantities({});
    setVariantQuantity(0);
    setVariantTrimSize(trimSizes[0] || item.trimDetails?.size || '');
    setVariantFinish(trimFinishes[0] || item.trimDetails?.finish || '');
    setVariantSheetOpen(true);
  };

  const addToCart = async () => {
    if (!item || cartBusyRef.current) return;
    const selectedLines = productCategory === 'Garments'
      ? sizes.filter(size => Number(variantSizeQuantities[size]) > 0).map(size => ({
          variantKey: JSON.stringify({ color: variantColor, size }),
          attributes: { ...(variantColor ? { color: variantColor } : {}), size },
          quantity: Math.floor(Number(variantSizeQuantities[size]) || 0),
          unitPrice: variantDiscountedUnitPrice ?? variantAppliedUnitPrice,
        }))
      : [{
          variantKey: JSON.stringify(productCategory === 'Fabrics'
            ? { color: variantColor, purchaseType: 'By ' + unit }
            : { color: variantColor, size: variantTrimSize, finish: variantFinish }),
          attributes: {
            ...(variantColor ? { color: variantColor } : {}),
            ...(productCategory === 'Fabrics'
              ? { purchaseType: 'By ' + unit }
              : { ...(variantTrimSize ? { size: variantTrimSize } : {}), ...(variantFinish ? { finish: variantFinish } : {}) }),
          },
          quantity: Math.floor(Number(variantQuantity) || 0),
          unitPrice: variantDiscountedUnitPrice ?? variantAppliedUnitPrice,
        }].filter(line => line.quantity > 0);

    const selectedTotal = selectedLines.reduce((sum, line) => sum + line.quantity, 0);
    if (variantColors.length && !variantColor) {
      Alert.alert('Select a colour', 'Choose an available colour before adding this product.');
      return;
    }
    if (productCategory === 'Garments' && !sizes.length) {
      Alert.alert('Variants unavailable', 'The supplier has not configured garment sizes for this product.');
      return;
    }
    if (selectedTotal < variantMinQty) {
      Alert.alert('Minimum order quantity', 'Select at least ' + variantMinQty + ' ' + pluralizeUnit(unit, variantMinQty) + ' to continue.');
      return;
    }
    if (productCategory === 'Trims' && trimSizes.length > 1 && !variantTrimSize) {
      Alert.alert('Select a size', 'Choose a trim size before adding this product.');
      return;
    }

    cartBusyRef.current = true;
    setCartBusy(true);
    setCartDone(false);
    if (cartDoneTimer.current) clearTimeout(cartDoneTimer.current);
    const variantSelections: CartVariantSelections = {
      category: productCategory,
      unit,
      ...(productCategory === 'Fabrics' ? { purchaseType: 'By ' + unit } : {}),
      lines: selectedLines,
    };
    try {
      if (guestMode || !buyerOrgId) {
        await addGuestCartItem({
          catalogItemId: item.id,
          quantity: selectedTotal,
          variantSelections,
          product: {
            id: item.id,
            name: item.name,
            businessCategory: item.businessCategory,
            itemType: item.itemType,
            imageUrl: item.imageUrl,
            images: item.images,
            unitPrice: item.unitPrice,
            maxUnitPrice: item.maxUnitPrice,
            currency: item.currency,
            moq: item.moq,
            material: item.material,
            gsm: item.gsm,
            gender: item.gender,
            colors: item.colors,
            sizes: item.sizes,
            fabricDetails: item.fabricDetails,
            trimDetails: item.trimDetails,
            priceTiers: item.priceTiers,
            offer: item.offer,
            supplierProfile: item.supplierProfile?.organization
              ? { organization: item.supplierProfile.organization }
              : undefined,
          },
        });
      } else {
        const savedCartItem = await apiPost<{ id?: string; variantSelections?: CartVariantSelections }>('/cart/items', {
          buyerOrgId,
          catalogItemId: item.id,
          quantity: selectedTotal,
          variantSelections,
        });
        if (!savedCartItem?.variantSelections?.lines?.length) {
          throw new Error('The server did not save the selected sizes and quantities. Please try again after the latest backend is deployed.');
        }
      }
      setVariantSheetOpen(false);
      DeviceEventEmitter.emit('stitchgrid:cart-updated');
      setCartDone(true);
      cartDoneTimer.current = setTimeout(() => setCartDone(false), 1500);
    } catch (e) {
      Alert.alert('Unable to add to cart', e instanceof Error ? e.message : 'Please try again.');
    } finally {
      cartBusyRef.current = false;
      setCartBusy(false);
    }
  };

  const renderInfiniteRelatedProducts = () => (
    <View style={s.relatedFeedSection}>
      <View style={s.sectionHead}>
        <Text style={s.panelTitle}>Related Products</Text>
        {!!relatedFeed.length && <Text style={s.count}>{relatedFeed.length}</Text>}
      </View>
      {!!relatedFeed.length ? <View style={s.relatedFeedGrid}>
        {relatedFeed.map(product => {
          const photo = product.imageUrl || product.images?.[0]?.imageUrl;
          const price = product.unitPrice != null
            ? `${money(product.unitPrice, product.currency)}${product.maxUnitPrice != null && Number(product.maxUnitPrice) !== Number(product.unitPrice) ? ` – ${money(product.maxUnitPrice, product.currency)}` : ''}`
            : 'Price on request';
          return <Pressable key={product.id} style={s.relatedFeedCard} onPress={() => openProduct(product)}>
            {photo ? <Image source={{ uri: imageUrl(photo) }} style={s.relatedFeedImage} resizeMode="cover" /> : <View style={s.relatedFeedPlaceholder}><MaterialCommunityIcons name="image-outline" size={28} color="#8F877D"/></View>}
            <Text numberOfLines={2} style={s.relatedName}>{product.name}</Text>
            <Text numberOfLines={1} style={s.relatedPrice}>{price}</Text>
            <Text style={s.relatedMoq}>MOQ: {product.moq || 'On request'} {product.businessCategory === 'Fabrics' ? 'm' : 'pcs'}</Text>
            {!!product.supplierProfile?.organization?.name && <Text numberOfLines={1} style={s.vendorName}>{product.supplierProfile.organization.name}</Text>}
          </Pressable>;
        })}
      </View> : relatedLoading ? <View style={s.relatedFeedLoading}><ActivityIndicator color={P}/><Text style={s.muted}>Loading products...</Text></View> : <Text style={s.emptyInline}>No related products are available yet.</Text>}
      {relatedLoading && !!relatedFeed.length && <View style={s.relatedFeedLoading}><ActivityIndicator color={P}/><Text style={s.muted}>Loading more products...</Text></View>}
      {!relatedLoading && !!relatedFeed.length && !relatedHasMore && <Text style={s.relatedFeedEnd}>You've reached the end</Text>}
    </View>
  );

  const renderVendorProducts = () => {
    if (!item?.supplierProfile?.id) return null;
    return (
      <View style={s.relatedFeedSection}>
        <View style={s.sectionHead}>
          <Text style={s.panelTitle}>More Products from Vendor</Text>
          {!!vendorFeed.length && <Text style={s.count}>{vendorFeed.length}</Text>}
        </View>
        {!!vendorFeed.length ? <View style={s.relatedFeedGrid}>
          {vendorFeed.map(product => {
            const photo = product.imageUrl || product.images?.[0]?.imageUrl;
            const price = product.unitPrice != null
              ? `${money(product.unitPrice, product.currency)}${product.maxUnitPrice != null && Number(product.maxUnitPrice) !== Number(product.unitPrice) ? ` – ${money(product.maxUnitPrice, product.currency)}` : ''}`
              : 'Price on request';
            return (
              <Pressable key={product.id} style={s.relatedFeedCard} onPress={() => openProduct(product)}>
                {photo ? <Image source={{ uri: imageUrl(photo) }} style={s.vendorFeedImage} resizeMode="cover" /> : <View style={s.relatedFeedPlaceholder}><MaterialCommunityIcons name="image-outline" size={28} color="#8F877D"/></View>}
                <Text numberOfLines={2} style={s.relatedName}>{product.name}</Text>
                <Text numberOfLines={1} style={s.relatedPrice}>{price}</Text>
                <Text style={s.relatedMoq}>MOQ: {product.moq || 'On request'} {product.businessCategory === 'Fabrics' ? 'm' : 'pcs'}</Text>
                {!!product.supplierProfile?.organization?.name && <Text numberOfLines={1} style={s.vendorName}>{product.supplierProfile.organization.name}</Text>}
              </Pressable>
            );
          })}
        </View> : vendorLoading ? <View style={s.relatedFeedLoading}><ActivityIndicator color={P}/><Text style={s.muted}>Loading vendor products...</Text></View> : <Text style={s.emptyInline}>No additional products from this vendor yet.</Text>}
        {vendorLoading && !!vendorFeed.length && <View style={s.relatedFeedLoading}><ActivityIndicator color={P}/><Text style={s.muted}>Loading more vendor products...</Text></View>}
        {!vendorLoading && !!vendorFeed.length && !vendorHasMore && <Text style={s.relatedFeedEnd}>You've reached the end</Text>}
      </View>
    );
  };

  const renderSpecRows = (rows: [string, unknown][]) => rows.filter(([, value]) => present(value) && value !== '').map(([label, value]) => (
    <View key={label} style={s.specRow}><Text style={s.specLabel}>{label}</Text><Text style={s.specValue}>{String(value)}</Text></View>
  ));

  const production = item?.businessCategory === 'Fabrics'
    ? supplier?.fabricManufacturingCapabilities?.production
    : item?.businessCategory === 'Trims'
      ? supplier?.trimManufacturingCapabilities?.production
      : null;
  const factory = item?.businessCategory === 'Fabrics'
    ? supplier?.fabricManufacturingCapabilities?.factory
    : item?.businessCategory === 'Trims'
      ? supplier?.trimManufacturingCapabilities?.factory
      : null;
  const capabilityCertifications = item?.businessCategory === 'Fabrics'
    ? supplier?.fabricManufacturingCapabilities?.certifications
    : item?.businessCategory === 'Trims'
      ? supplier?.trimManufacturingCapabilities?.certifications
      : [];
  const keyAttributes = [
    ['Place of Origin', [org?.city, org?.country].filter(Boolean).join(', ')],
    ['Material', item?.material || item?.fabricDetails?.composition || item?.trimDetails?.material],
    ['Season', item?.productDetails?.season],
    ['Style', item?.productDetails?.style || item?.itemType],
    ['Gauge', item?.productDetails?.gauge || item?.fabricDetails?.gauge],
    ['Thickness', item?.productDetails?.thickness || item?.trimDetails?.thickness],
    ['GSM', item?.gsm || item?.fabricDetails?.gsm],
    ['Gender / Fit', item?.gender || item?.productDetails?.fitType],
    ['Neck Type', item?.productDetails?.neckType],
    ['Sleeve Style', item?.productDetails?.sleeveStyle],
    ['Pattern Type', item?.productDetails?.patternType],
    ['Fabric Construction', item?.fabricDetails?.construction],
    ['Weave / Knit', item?.fabricDetails?.weaveKnitType],
    ['Width', item?.fabricDetails?.width || item?.trimDetails?.width],
    ['Yarn Count', item?.fabricDetails?.yarnCount],
    ['Finish', item?.fabricDetails?.finish || item?.trimDetails?.finish],
    ['Manufacturing Type', item?.manufacturingType],
    ['Available Sizes', item?.sizes],
    ['Available Colours', item?.colors],
    ...(Array.isArray(item?.productDetails?.customAttributes)
      ? item.productDetails.customAttributes
          .filter((attribute: any) => attribute && typeof attribute.name === 'string' && typeof attribute.value === 'string' && attribute.name.trim() && attribute.value.trim())
          .map((attribute: any) => [attribute.name.trim(), attribute.value.trim()] as [string, unknown])
      : []),
  ].filter(([, value]) => present(value) && value !== '') as [string, unknown][];
  const deliveryTerms = item?.productDetails?.deliveryTerms;
  const deliveryTiers = Array.isArray(deliveryTerms?.tiers) ? deliveryTerms.tiers.filter((tier: any) => Number(tier.minQuantity) > 0 && (tier.negotiable || Number(tier.leadTimeDays) > 0)).slice(0, 4) : [];
  const selectGalleryImage = (photo: string, index: number) => {
    setActiveImage(photo);
    if (galleryWidth > 0) {
      galleryScrollRef.current?.scrollTo({ x: index * galleryWidth, animated: true });
    }
  };

  return <View style={s.screen}>
    <AppHeader
      role="BUYER"
      isBack
      title="Product Details"
      showLogo
      showCart
      guestMode={guestMode}
      onBack={() => router.back()}
    />
    {loading ? <ScrollView contentContainerStyle={s.content}><DetailSkeleton /></ScrollView>
    : !item ? <View style={s.state}><MaterialCommunityIcons name="alert-circle-outline" size={36} color="#B42318"/><Text style={s.error}>{error || 'Product not found.'}</Text><Pressable style={s.retry} onPress={() => void load()}><Text style={s.retryText}>Try again</Text></Pressable></View>
    : <>
      <ScrollView ref={scrollRef} showsVerticalScrollIndicator={false} contentContainerStyle={s.content} scrollEventThrottle={250} onScroll={({ nativeEvent }) => { const { contentOffset, contentSize, layoutMeasurement } = nativeEvent; const remaining = contentSize.height - (contentOffset.y + layoutMeasurement.height); if (remaining < 650 && item && (tab === 'Overview' || tab === 'Supplier')) { if (relatedHasMore && !relatedLoading) void loadRelatedPage(relatedPage + 1); if (vendorHasMore && !vendorLoading) void loadVendorPage(vendorPage + 1); } }}> 
        {tab !== 'Overview' && (
          <View style={s.tabs}>
            {(['Overview', 'Details', 'Supplier'] as Tab[]).map(tabKey => (
              <Pressable key={tabKey} onPress={() => setTab(tabKey)} style={[s.tab, tab === tabKey && s.tabActive]}>
                <Text style={[s.tabText, tab === tabKey && s.tabTextActive]}>{tabKey}</Text>
              </Pressable>
            ))}
          </View>
        )}
        {tab === 'Overview' && <>
          <View style={s.gallery} onLayout={event => setGalleryWidth(event.nativeEvent.layout.width)}>
            {images.length > 0 && galleryWidth > 0 ? (
              <ScrollView
                ref={galleryScrollRef}
                style={{ width: '100%', height: '100%' }}
                horizontal
                pagingEnabled
                nestedScrollEnabled
                directionalLockEnabled
                showsHorizontalScrollIndicator={false}
                decelerationRate="fast"
                scrollEventThrottle={16}
                onMomentumScrollEnd={event => {
                  const nextIndex = Math.max(0, Math.min(images.length - 1, Math.round(event.nativeEvent.contentOffset.x / galleryWidth)));
                  if (images[nextIndex] && images[nextIndex] !== activeImage) setActiveImage(images[nextIndex]);
                }}
              >
                {images.map((photo, index) => (
                  <View key={`${photo}-${index}`} style={{ width: galleryWidth, height: '100%', alignItems: 'center', justifyContent: 'center' }}>
                    <Image source={{ uri: imageUrl(photo) }} style={s.heroImage} resizeMode="contain"/>
                  </View>
                ))}
              </ScrollView>
            ) : <MaterialCommunityIcons name="tshirt-crew-outline" size={70} color="#8F877D"/>}
            <View style={s.galleryActions}>
              <Pressable onPress={() => void toggleProductWishlist()} style={s.offerActionButton} accessibilityRole="button" accessibilityLabel={isWishlisted ? 'Remove from wishlist' : 'Add to wishlist'}>
                <MaterialCommunityIcons name={isWishlisted ? 'heart' : 'heart-outline'} size={19} color={isWishlisted ? '#E11D48' : '#17181C'}/>
              </Pressable>
              <Pressable onPress={() => void shareProduct()} style={s.offerActionButton} accessibilityRole="button" accessibilityLabel="Share product">
                <MaterialCommunityIcons name="share-variant-outline" size={18} color="#17181C"/>
              </Pressable>
            </View>
          </View>
          {!!activeOffer && <View style={s.offerBanner}>
            <Pressable
              style={s.offerBannerMain}
              onPress={() => scrollRef.current?.scrollTo({ y: Math.max(0, pricePanelY - 12), animated: true })}
              accessibilityRole="button"
              accessibilityLabel={offerBannerText}
            >
              <View style={s.offerBadge}>
                <MaterialCommunityIcons name="tag" size={14} color="#FFFFFF" style={s.offerTagIcon} />
                <Text style={s.offerBadgeText}>SALE</Text>
              </View>
              <View style={s.offerMessageWrap}>
                <Text numberOfLines={1} ellipsizeMode="tail" style={s.offerMessage}>{offerBannerText}</Text>
              </View>
            </Pressable>
          </View>}
          {!!images.length && <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.thumbnails}>
            {images.map((photo, index) => <Pressable key={photo + index} onPress={() => selectGalleryImage(photo, index)} style={[s.thumbnail, activeImage === photo && s.thumbnailActive]}><Image source={{ uri: imageUrl(photo) }} style={s.thumbnailImage} resizeMode="contain"/></Pressable>)}
          </ScrollView>}
          <View style={s.titleBlock}>
            <Pressable style={s.titleRow} onPress={() => setTitleExpanded(value => !value)}>
              <Text numberOfLines={titleExpanded ? undefined : 2} style={s.productName}>{item.name}</Text>
              <MaterialCommunityIcons name={titleExpanded ? 'chevron-up' : 'chevron-down'} size={21} color="#17181C" style={s.titleChevron}/>
            </Pressable>
            {titleExpanded && (
              <Text style={s.productSub}>{item.itemType} · {item.businessCategory || 'Product'}{item.gender ? ` · ${item.gender}` : ''}</Text>
            )}
            <Pressable onPress={() => setTab('Supplier')} style={s.storeReviewsLinkWrap}>
              <Text style={s.storeReviewsLink}>
                See store reviews ({item.supplierRating?.count ?? item.productRating?.count ?? 0})
              </Text>
            </Pressable>
          </View>
          <View style={s.pricePanel} onLayout={event => setPricePanelY(event.nativeEvent.layout.y)}>
            {!!activeOffer && <View style={s.pricePanelHeader}>
              <View style={s.priceOfferBadge}>
                <Text numberOfLines={1} style={s.priceOfferBadgeText}>{offerBadgeSummary}</Text>
              </View>
            </View>}
            <View style={s.pricePanelContent}>
              {displayedPriceTiers.length ? (() => {
                const rowTiers = displayedPriceTiers.slice(0, 3);
                return rowTiers.map((tier, index) => {
                  const discounted = tier.discountedPrice;
                  const minQty = Number(tier.minQuantity);
                  const nextTier = displayedPriceTiers[index + 1];
                  const derivedMax = tier.maxQuantity != null
                    ? Number(tier.maxQuantity)
                    : nextTier && Number(nextTier.minQuantity) - 1 >= minQty
                      ? Number(nextTier.minQuantity) - 1
                      : null;
                  const moqLabel = index === 0 && (derivedMax == null || minQty === 1 || rowTiers.length > 1)
                    ? `Min. order: ${minQty.toLocaleString('en-IN')} ${pluralizeUnit(unit, minQty)}`
                    : derivedMax != null
                      ? `${minQty.toLocaleString('en-IN')}–${derivedMax.toLocaleString('en-IN')} ${pluralizeUnit(unit, derivedMax)}`
                      : `≥${minQty.toLocaleString('en-IN')} ${pluralizeUnit(unit, minQty)}`;
                  const isFirst = index === 0;
                  const isLast = index === rowTiers.length - 1;
                  return (
                    <View
                      key={`${tier.minQuantity}-${index}`}
                      style={[
                        s.priceTier,
                        isFirst && s.priceTierFirst,
                        isLast && s.priceTierLast,
                      ]}
                    >
                      <View style={s.tierPriceRow}>
                        <Text
                          numberOfLines={1}
                          adjustsFontSizeToFit
                          minimumFontScale={0.78}
                          style={s.price}
                        >
                          {money(discounted ?? tier.unitPrice, item.currency)}
                        </Text>
                        {discounted != null && (
                          <Text
                            numberOfLines={1}
                            adjustsFontSizeToFit
                            minimumFontScale={0.78}
                            style={s.originalPrice}
                          >
                            {money(tier.unitPrice, item.currency)}
                          </Text>
                        )}
                      </View>
                      <Text
                        numberOfLines={1}
                        adjustsFontSizeToFit
                        minimumFontScale={0.85}
                        style={s.priceCaption}
                      >
                        {moqLabel}
                      </Text>
                    </View>
                  );
                });
              })() : (() => {
                const base = minPrice;
                const offerStartQuantity = Math.max(Number(item.moq) || 1, Number(activeOffer?.minQuantity) || 1);
                const discounted = base != null ? discountedUnitPrice(base, offerStartQuantity) : null;
                return (
                  <View style={[s.priceTier, s.priceTierFirst, s.priceTierLast]}>
                    <View style={s.tierPriceRow}>
                      <Text style={s.price}>
                        {discounted != null ? money(discounted, item.currency) : base != null ? money(base, item.currency) : 'Price on request'}
                        {discounted == null && maxPrice != null && maxPrice !== minPrice ? ` – ${money(maxPrice, item.currency)}` : ''}
                      </Text>
                      {discounted != null && (
                        <Text style={s.originalPrice}>{money(base, item.currency)}</Text>
                      )}
                    </View>
                    <Text style={s.priceCaption}>
                      {activeOffer?.minQuantity
                        ? `Min. order: ${offerStartQuantity.toLocaleString('en-IN')} ${pluralizeUnit(unit, offerStartQuantity)}`
                        : item.moq
                          ? `Min. order: ${Number(item.moq).toLocaleString('en-IN')} ${pluralizeUnit(unit, Number(item.moq))}`
                          : `Per ${unit}`}
                    </Text>
                  </View>
                );
              })()}
            </View>
          </View>
          <Pressable style={s.supplierQuickCard} onPress={openSupplier}>
            <View style={s.supplierQuickMark}>
              {companyLogo ? (
                <Image source={{ uri: imageUrl(companyLogo.url) }} style={s.supplierLogo} resizeMode="contain"/>
              ) : (
                <MaterialCommunityIcons name="storefront-outline" size={21} color={P}/>
              )}
            </View>
            <View style={s.supplierQuickInfo}>
              <Text numberOfLines={1} style={s.supplierQuickName}>
                Supplier: {org?.name || 'Verified Supplier'}
              </Text>
              <View style={s.supplierYearsBadge}>
                <Text style={s.supplierYearsText}>
                  {supplier?.yearsInBusiness
                    ? `${supplier.yearsInBusiness} yr${supplier.yearsInBusiness === 1 ? '' : 's'} on Stitchgrid`
                    : verified
                      ? 'Verified on Stitchgrid'
                      : 'STITCHGRID Partner'}
                </Text>
              </View>
            </View>
            <MaterialCommunityIcons name="chevron-right" size={20} color="#17181C"/>
          </Pressable>
          {item.businessCategory === 'Trims' && <View style={s.trimQuickSpecs}>
            <View style={s.trimQuickHeader}><MaterialCommunityIcons name="tag-outline" size={20} color={P}/><Text style={s.trimQuickTitle}>Trim Specifications</Text><Pressable onPress={() => setTab('Details')}><Text style={s.trimViewDetails}>View details</Text></Pressable></View>
            <View style={s.trimQuickGrid}>{renderSpecRows([['Material', item.trimDetails?.material || item.material], ['Size', item.trimDetails?.size], ['Finish', item.trimDetails?.finish], ['Price unit', item.trimDetails?.priceUnit]])}</View>
            {!!listValue(Array.isArray(item.trimDetails?.colors) ? item.trimDetails.colors.join(',') : item.colors).length && <View style={s.trimColorRow}><Text style={s.trimColorLabel}>Colours</Text><View style={s.trimColorChips}>{listValue(Array.isArray(item.trimDetails?.colors) ? item.trimDetails.colors.join(',') : item.colors).map(color=><View key={color} style={s.trimColorChip}><Text style={s.trimColorChipText}>{color}</Text></View>)}</View></View>}
          </View>}
          {!!supplier?.certifications?.length && <View style={s.certificationRow}>
            {supplier.certifications.slice(0, 3).map(cert => <View key={cert.id} style={s.certificationChip}>
              <MaterialCommunityIcons name="check-decagram" size={16} color="#008F55"/>
              <Text numberOfLines={1} style={s.certificationText}>{cert.name}</Text>
            </View>)}
          </View>}
          {!!item.description?.trim() && <View style={s.descriptionPanel}>
            <View style={s.descriptionHeading}>
              <View style={s.descriptionTitleWrap}><MaterialCommunityIcons name="text-box-outline" size={19} color={P}/><Text style={s.descriptionTitle}>Product Description</Text></View>
            </View>
            <Text style={s.descriptionBody}>{item.description.trim()}</Text>
          </View>}
          {!!colors.length && <View style={s.panel}><Text style={s.panelTitle}>Select Colour</Text><View style={s.chipWrap}>{colors.map(color => <Pressable key={color} onPress={() => setSelectedColor(color)} style={[s.optionChip, selectedColor === color && s.optionSelected]}><Text style={[s.optionText, selectedColor === color && s.optionTextSelected]}>{color}</Text></Pressable>)}</View></View>}
          {!!sizes.length && <View style={s.sizeSection}><View style={s.sectionHead}><Text style={s.panelTitle}>Select Size</Text></View><View style={s.chipWrap}>{sizes.map(size => <Pressable key={size} onPress={() => setSelectedSize(size)} style={[s.optionChip, selectedSize === size && s.optionSelected]}><Text style={[s.optionText, selectedSize === size && s.optionTextSelected]}>{size}</Text></Pressable>)}</View></View>}
          <View style={s.orderProtection}>
            <View style={s.orderProtectionHeading}>
              <Text style={s.orderProtectionTitle}>STITCHGRID Order Protection</Text>
            </View>
            <Text style={s.orderProtectionSubtitle}>Support for your order, payment and product-related concerns.</Text>
            <View style={s.protectionBenefits}>
              <View style={s.protectionBenefit}>
                <MaterialCommunityIcons name="shield-check-outline" size={23} color="#008F55"/>
                <Text style={s.protectionBenefitText}>Secure{ '\n' }payments</Text>
              </View>
              <View style={s.protectionBenefit}>
                <MaterialCommunityIcons name="cash-refund" size={23} color="#008F55"/>
                <Text style={s.protectionBenefitText}>Payment{ '\n' }assistance</Text>
              </View>
              <View style={s.protectionBenefit}>
                <MaterialCommunityIcons name="clock-time-four-outline" size={23} color="#008F55"/>
                <Text style={s.protectionBenefitText}>Order{ '\n' }support</Text>
              </View>
              <View style={[s.protectionBenefit, s.protectionBenefitLast]}>
                <MaterialCommunityIcons name="lock-outline" size={23} color="#008F55"/>
                <Text style={s.protectionBenefitText}>Data{ '\n' }privacy</Text>
              </View>
            </View>
            <Text style={s.paymentMethodsNote}>Payment options and applicable protections are confirmed at checkout.</Text>
          </View>
          {!!keyAttributes.length && <View style={s.keyAttributesSection}>
            <Pressable
              style={s.keyAttributesHeading}
              onPress={() => keyAttributes.length > 10 && setKeyAttributesModalOpen(true)}
              disabled={keyAttributes.length <= 10}
              accessibilityRole="button"
              accessibilityLabel="View all key attributes"
            >
              <Text style={s.panelTitle}>Key attributes</Text>
              {keyAttributes.length > 10 && <MaterialCommunityIcons name="chevron-right" size={22} color="#17181C"/>}
            </Pressable>
            <View style={s.keyAttributesGrid}>
              {keyAttributes.slice(0, 10).map(([label, value], index, visibleAttributes) => <View key={`${label}-${index}`} style={[
                s.keyAttributeCell,
                index % 2 === 0 && s.keyAttributeCellLeft,
                index < visibleAttributes.length - (visibleAttributes.length % 2 === 0 ? 2 : 1) && s.keyAttributeCellBottom,
              ]}>
                <Text numberOfLines={2} style={s.keyAttributeValue}>{Array.isArray(value) ? value.join(', ') : String(value)}</Text>
                <Text numberOfLines={2} style={s.keyAttributeLabel}>{label}</Text>
              </View>)}
            </View>
          </View>}
          {!!deliveryTiers.length && <View style={s.deliveryPanel}>
            <View style={s.deliveryHeading}><Text style={s.deliveryTitle}>Deliver to {String(deliveryTerms.destination || 'IN').toUpperCase()}</Text></View>
            <Text style={s.deliveryCaption}>Lead time</Text>
            <View style={s.deliveryTierRow}>
              {deliveryTiers.map((tier: any, index: number) => <View key={`${tier.minQuantity}-${index}`} style={[s.deliveryTier, index === deliveryTiers.length - 1 && s.deliveryTierLast]}>
                <Text numberOfLines={2} style={s.deliveryDays}>{tier.negotiable ? 'To be negotiable' : `${Number(tier.leadTimeDays)} days`}</Text>
                <Text style={s.deliveryQuantity}>{Number(tier.minQuantity).toLocaleString('en-IN')}+ {unit}</Text>
              </View>)}
            </View>
            {!!deliveryTerms.shippingNote?.trim() && <Text style={s.deliveryNote}>{deliveryTerms.shippingNote}</Text>}
          </View>}
          <View style={s.supplierCompanySection}>
            <View style={s.companyIdentity}>
              <View style={s.companyLogoWrap}>
                {companyLogo ? <Image source={{ uri: imageUrl(companyLogo.url) }} style={s.companyLogo} resizeMode="contain"/> : <MaterialCommunityIcons name="factory" size={32} color="#008F55"/>}
              </View>
              <View style={s.companyIdentityText}>
                <Text numberOfLines={2} style={s.companyName}>{org?.name || 'Supplier company'}</Text>
                <Text numberOfLines={2} style={s.companyType}>{org?.businessType || 'Manufacturer / Supplier'}</Text>
                {!!supplier?.yearsInBusiness && <Text style={s.companyMeta}>{supplier.yearsInBusiness} years in business</Text>}
                <Text style={s.companyLocation}><MaterialCommunityIcons name="map-marker-outline" size={13} color="#5C5852"/> Located in {org?.country || 'Location not provided'}</Text>
              </View>
              {verified && <View style={s.companyVerifiedBadge}>
                <MaterialCommunityIcons name="check-circle" size={13} color="#008F55"/>
                <Text style={s.companyVerifiedText}>Verified</Text>
              </View>}
            </View>
            <View style={s.companyOverview}>
              <View style={s.companyOverviewHeading}>
                <Text style={s.companyOverviewTitle}>Company overview</Text>
                <MaterialCommunityIcons name="information-outline" size={14} color="#5C5852"/>
              </View>
              <View style={s.companyStats}>
                <View style={s.companyStat}>
                  <Text style={s.companyStatValue}>{supplier?.yearsInBusiness != null ? `${Number(supplier.yearsInBusiness).toLocaleString('en-IN')} yrs` : '—'}</Text>
                  <Text style={s.companyStatLabel}>Years in business</Text>
                </View>
                <View style={s.companyStat}>
                  <Text style={s.companyStatValue}>{supplierRating != null ? Number(supplierRating).toFixed(1) : 'New'}</Text>
                  <Text style={s.companyStatLabel}>Supplier rating</Text>
                </View>
              </View>
            </View>
            <View style={s.companyActions}>
              <Pressable style={s.companyActionButton} onPress={() => {
                if (!org?.id) return;
                router.push({ pathname: '/buyer/supplier/[organizationId]', params: { organizationId: org.id, initialTab: 'Products' } } as any);
              }}>
                <Text style={s.companyActionText}>More products</Text>
              </Pressable>
              <Pressable style={s.companyActionButton} onPress={openSupplier}>
                <Text style={s.companyActionText}>Company profile</Text>
              </Pressable>
            </View>
          </View>
          {showA1Content && <View style={s.a1Gallery}>
            <View style={s.a1GalleryGrid}>
              {a1GalleryRows.map((row, rowIndex) => (
                <View key={`a1-row-${rowIndex}`} style={s.a1GalleryRow}>
                  {row.images.map((photoUrl, colIndex) => (
                    <View
                      key={`a1-tile-${rowIndex}-${colIndex}`}
                      style={[s.a1GalleryImageWrap, { width: row.type === 'full' ? '100%' : '49.5%' }]}
                    >
                      <Image
                        source={{ uri: imageUrl(photoUrl) }}
                        style={[s.a1GalleryImage, { aspectRatio: row.type === 'full' ? 1 : 1.5 }]}
                        resizeMode="cover"
                      />
                    </View>
                  ))}
                </View>
              ))}
            </View>
          </View>}
          <View style={s.factorySnippetSection}>
            <View style={s.factorySnippetHeader}>
              <View style={s.factorySnippetTitleWrap}>
                <MaterialCommunityIcons name="factory" size={21} color={P}/>
                <Text style={s.factorySnippetTitle}>Factory Snippet</Text>
              </View>
            </View>
            {!!factoryPhotos.length ? <View style={s.factorySnippetGrid}>
              {factoryPhotoRows.map((row, rowIndex) => <View key={`factory-row-${rowIndex}`} style={s.factorySnippetRow}>
                {row.photos.map(photo => <Pressable key={photo.id} style={[s.factorySnippetPhotoWrap, { width: row.type === 'full' ? '100%' : '50%', aspectRatio: row.type === 'full' ? 2 : 1.5 }]} onPress={() => { setSelectedFactoryPhoto(photo); setFactoryGalleryOpen(true); }}>
                  <Image source={{ uri: imageUrl(photo.url) }} style={s.factorySnippetPhoto} resizeMode="cover"/>
                </Pressable>)}
              </View>)}
            </View> : <Text style={s.factorySnippetEmptyText}>Factory photos will appear here when the supplier adds them to their business gallery.</Text>}
          </View>
          {renderInfiniteRelatedProducts()}
          {renderVendorProducts()}
        </>}

        {tab === 'Details' && <>
          <View style={s.panel}>
            <View style={s.sectionTitleRow}><MaterialCommunityIcons name="text-box-outline" size={21} color={P}/><Text style={s.panelTitle}>Product Description</Text></View>
            <Text style={s.description}>{item.description || 'The supplier has not added a product description yet.'}</Text>
            {!!item.customization && <View style={s.featureBadge}><MaterialCommunityIcons name="check-circle" size={16} color="#008F55"/><Text style={s.featureText}>Customization available</Text></View>}
          </View>
          {!!item.productDetails?.customizationOptions?.length && <View style={s.panel}>
            <Text style={s.panelTitle}>Customization Options</Text>
            <View style={s.chipWrap}>{item.productDetails.customizationOptions.map((option: string) => <View key={option} style={s.certChip}><MaterialCommunityIcons name="check-circle-outline" size={15} color={P}/><Text style={s.optionText}>{option}</Text></View>)}</View>
          </View>}
          {!!item.priceTiers?.length && <View style={s.panel}>
            <Text style={s.panelTitle}>Bulk Pricing</Text>
            {item.priceTiers.map((tier, index) => <View key={index} style={s.specRow}><Text style={s.specLabel}>{tier.minQuantity}{tier.maxQuantity ? ` – ${tier.maxQuantity}` : '+'} {unit}</Text><Text style={s.specValue}>{money(tier.unitPrice, item.currency)} / {unit}</Text></View>)}
          </View>}
          <View style={s.panel}>
            <View style={s.sectionTitleRow}><MaterialCommunityIcons name="factory" size={21} color={P}/><Text style={s.panelTitle}>Manufacturing / Production</Text></View>
            {renderSpecRows([
              ['Production capacity', production?.monthlyCapacity ? `${Number(production.monthlyCapacity).toLocaleString('en-IN')} ${production.capacityUnit || 'pcs'} / month` : supplier?.productionCapacity ? `${Number(supplier.productionCapacity).toLocaleString('en-IN')} pcs / month` : null],
              ['Daily capacity', production?.dailyCapacity ? `${Number(production.dailyCapacity).toLocaleString('en-IN')} ${production.capacityUnit || ''}` : null],
              ['Sample development', production?.sampleDevelopmentDays ? `${production.sampleDevelopmentDays} days` : item.productDetails?.sampleLeadTimeDays ? `${item.productDetails.sampleLeadTimeDays} days` : supplier?.sampleDevelopment ? 'Available' : null],
              ['Production lead time', production?.productionLeadTimeDays ? `${production.productionLeadTimeDays} days` : item.productDetails?.productionLeadTimeDays ? `${item.productDetails.productionLeadTimeDays} days` : null],
              ['Minimum order quantity', production?.minimumOrderQuantity || supplier?.minimumOrderQuantity || item.moq],
              ['Maximum order quantity', production?.maximumOrderQuantity],
              ['Years in business', supplier?.yearsInBusiness],
              ['Factory area', factory?.areaSqFt ? `${Number(factory.areaSqFt).toLocaleString('en-IN')} sq ft` : null],
              ['Production lines', factory?.productionLines], ['Factory employees', factory?.employees],
            ])}
            {!production && !supplier?.productionCapacity && !supplier?.minimumOrderQuantity && <Text style={s.emptyInline}>Production details have not been provided by this supplier yet.</Text>}
          </View>
          {!!factoryMedia.length && <View style={s.panel}>
            <Text style={s.panelTitle}>Company Strength & Factory</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.rail}>
              {factoryMedia.map(photo => <Image key={photo.id} source={{ uri: imageUrl(photo.url) }} style={s.factoryImage} resizeMode="cover"/>)}
            </ScrollView>
          </View>}
          {!!(supplier?.certifications?.length || capabilityCertifications?.length) && <View style={s.panel}>
            <View style={s.sectionTitleRow}><MaterialCommunityIcons name="certificate-outline" size={21} color={P}/><Text style={s.panelTitle}>Verified Certifications</Text></View>
            <View style={s.chipWrap}>
              {[...(supplier?.certifications || []).map(c => c.name), ...(capabilityCertifications || [])].filter((v, i, a) => !!v && a.indexOf(v) === i).map(value => <View key={value} style={s.certChip}><MaterialCommunityIcons name="check-decagram" size={16} color="#008F55"/><Text style={s.optionText}>{value}</Text></View>)}
            </View>
          </View>}
          {!!supplier?.machineryEquipment?.length && <View style={s.panel}>
            <Text style={s.panelTitle}>Machinery & Equipment</Text>
            {supplier.machineryEquipment.map((machine: any, index: number) => <View key={`${machine.equipment || 'machine'}-${index}`} style={s.specRow}><Text style={s.specLabel}>{machine.equipment || 'Equipment'}</Text><Text style={s.specValue}>{machine.available ? 'Available' : 'Not available'}{machine.quantity ? ` · ${machine.quantity} units` : ''}</Text></View>)}
          </View>}
          {!!supplier?.workforceResources?.length && <View style={s.panel}>
            <Text style={s.panelTitle}>Workforce & Resources</Text>
            {supplier.workforceResources.map(row => <View key={row.id} style={s.specRow}><Text style={s.specLabel}>{row.resource}</Text><Text style={s.specValue}>{row.availability.replace(/_/g, ' ')}{row.headcount ? ` · ${row.headcount}` : ''}</Text></View>)}
          </View>}
          {item.businessCategory === 'Trims' && <View style={s.panel}>
            <View style={s.sectionTitleRow}><MaterialCommunityIcons name="tag-outline" size={21} color={P}/><Text style={s.panelTitle}>Trim Specifications</Text></View>
            {renderSpecRows([
              ['Material', item.trimDetails?.material || item.material],
              ['Size / Dimensions', item.trimDetails?.size],
              ['Width', item.trimDetails?.width],
              ['Thickness', item.trimDetails?.thickness],
              ['Finish', item.trimDetails?.finish],
              ['Shape / Design', item.trimDetails?.shape],
              ['Price Unit', item.trimDetails?.priceUnit],
              ['Available Colours', Array.isArray(item.trimDetails?.colors) ? item.trimDetails.colors.join(', ') : item.colors],
              ['Available Quantity', item.trimDetails?.availableQuantity],
              ['Sample Price', item.trimDetails?.samplePrice != null ? money(item.trimDetails.samplePrice, item.currency) : null],
              ['Additional Notes', item.trimDetails?.notes],
            ])}
            {!item.trimDetails && <Text style={s.emptyInline}>The supplier has not added trim specifications yet.</Text>}
          </View>}
          {!!(item.fabricDetails || item.trimDetails) && <View style={s.panel}>
            <Text style={s.panelTitle}>Availability & Customization</Text>
            {renderSpecRows([
              ['Stock type', item.fabricDetails?.stockType || item.trimDetails?.stockType],
              ['Lead time', item.fabricDetails?.leadTime || item.trimDetails?.leadTime],
              ['Sample available', (item.fabricDetails?.sampleAvailable ?? item.trimDetails?.sampleAvailable) === true ? 'Yes' : (item.fabricDetails?.sampleAvailable ?? item.trimDetails?.sampleAvailable) === false ? 'No' : null],
              ['Custom dyeing', item.fabricDetails?.customDyeing ? 'Available' : null],
              ['Custom printing', item.fabricDetails?.customPrinting || item.trimDetails?.printing ? 'Available' : null],
              ['Custom colours', item.trimDetails?.customColours ? 'Available' : null],
              ['Custom logo', item.trimDetails?.customLogo ? 'Available' : null],
              ['Packaging', item.trimDetails?.packaging],
            ])}
          </View>}
          {!!(item.productDetails?.packaging || item.productDetails?.shippingMethods?.length || item.productDetails?.deliveryTimeDays) && <View style={s.panel}>
            <View style={s.sectionTitleRow}><MaterialCommunityIcons name="truck-delivery-outline" size={21} color={P}/><Text style={s.panelTitle}>Packaging & Shipping</Text></View>
            {renderSpecRows([
              ['Packaging', item.productDetails?.packaging],
              ['Shipping methods', Array.isArray(item.productDetails?.shippingMethods) ? item.productDetails.shippingMethods.join(', ') : null],
              ['Estimated delivery', item.productDetails?.deliveryTimeDays ? `${item.productDetails.deliveryTimeDays} days` : null],
            ])}
          </View>}
        </>}

        {tab === 'Supplier' && <>
          <Pressable style={s.supplierHero} onPress={openSupplier}>
            <View style={s.supplierMarkLarge}>{companyLogo ? <Image source={{uri:imageUrl(companyLogo.url)}} style={s.supplierLogoLarge} resizeMode="contain"/> : <MaterialCommunityIcons name="factory" size={30} color={P}/>}</View>
            <View style={{ flex: 1 }}>
              <View style={s.verifiedLine}><Text style={s.verifiedText}>{verified ? 'Verified Supplier' : 'Supplier'}</Text>{verified ? <MaterialCommunityIcons name="check-decagram" size={17} color="#1677E8"/> : null}</View>
              <Text style={s.supplierName}>{org?.name || 'Supplier profile'}</Text>
              <Text style={s.muted}>{org?.businessType || 'Garment Manufacturer'} · {[org?.city, org?.country].filter(Boolean).join(', ')}</Text>
              <Text style={s.ratingText}>★ {supplierRating != null ? Number(supplierRating).toFixed(1) : '—'} · {item.supplierRating?.count || 0} supplier reviews</Text>
            </View>
            <MaterialCommunityIcons name="chevron-right" size={23} color={P}/>
          </Pressable>
          <View style={s.panel}>
            <View style={s.sectionHead}><Text style={s.panelTitle}>Company Overview</Text><Pressable onPress={openSupplier}><Text style={s.inlineLinkText}>Company profile ›</Text></Pressable></View>
            <View style={s.statsGrid}>
              {[
                ['Experience', supplier?.yearsInBusiness != null ? `${supplier.yearsInBusiness}+ yrs` : '—'],
                ['Capacity', supplier?.productionCapacity ? `${Number(supplier.productionCapacity).toLocaleString('en-IN')}/mo` : '—'],
                ['MOQ', supplier?.minimumOrderQuantity ? String(supplier.minimumOrderQuantity) : item.moq ? String(item.moq) : '—'],
                ['Location', org?.city || '—'],
              ].map(([label, value]) => <View key={label} style={s.stat}><Text style={s.statValue}>{value}</Text><Text style={s.statLabel}>{label}</Text></View>)}
            </View>
            {!!supplier?.description && <Text style={s.description}>{supplier.description}</Text>}
          </View>
          {!!factoryMedia.length && <View style={s.panel}>
            <Text style={s.panelTitle}>Factory & Company Media</Text>
            <View style={s.mediaGrid}>{factoryMedia.slice(0, 6).map(photo => <Image key={photo.id} source={{ uri: imageUrl(photo.url) }} style={s.mediaGridImage} resizeMode="cover"/>)}</View>
          </View>}
          {!!reviews.length && <View style={s.panel}>
            <Text style={s.panelTitle}>Supplier Reviews ({item.supplierRating?.count || 0})</Text>
            {reviews.slice(0, 3).map(review => <View key={review.id} style={s.reviewItem}>
              <View style={s.sectionHead}><Text style={s.reviewName}>{review.reviewerName}</Text><Text style={s.stars}>{'★'.repeat(Math.max(0, Math.min(5, review.rating)))}</Text></View>
              {!!review.comment && <Text style={s.description}>{review.comment}</Text>}
              <Text style={s.muted}>{new Date(review.createdAt).toLocaleDateString()}</Text>
            </View>)}
          </View>}
          {renderInfiniteRelatedProducts()}
          {renderVendorProducts()}
        </>}
      </ScrollView>
      <Modal visible={keyAttributesModalOpen} transparent animationType="slide" statusBarTranslucent onRequestClose={() => setKeyAttributesModalOpen(false)}>
        <View style={s.keyAttributesModalOverlay}>
          <Pressable style={s.keyAttributesModalBackdrop} onPress={() => setKeyAttributesModalOpen(false)} accessibilityRole="button" accessibilityLabel="Close key attributes" />
          <View style={[s.keyAttributesModalSheet, { paddingBottom: Math.max(insets.bottom, 16) }]}>
            <View style={s.keyAttributesModalHandle} />
            <View style={s.keyAttributesModalHeader}>
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={s.keyAttributesModalTitle}>Key attributes</Text>
                <Text style={s.keyAttributesModalSubtitle}>{keyAttributes.length} product specifications</Text>
              </View>
              <Pressable style={s.keyAttributesModalClose} onPress={() => setKeyAttributesModalOpen(false)} accessibilityRole="button" accessibilityLabel="Close">
                <MaterialCommunityIcons name="close" size={21} color="#17181C" />
              </Pressable>
            </View>
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={s.keyAttributesModalContent}>
              <View style={s.keyAttributesGrid}>
                {keyAttributes.map(([label, value], index, allAttributes) => <View key={`modal-${label}-${index}`} style={[
                  s.keyAttributeCell,
                  index % 2 === 0 && s.keyAttributeCellLeft,
                  index < allAttributes.length - (allAttributes.length % 2 === 0 ? 2 : 1) && s.keyAttributeCellBottom,
                ]}>
                  <Text style={s.keyAttributeValue}>{Array.isArray(value) ? value.join(', ') : String(value)}</Text>
                  <Text style={s.keyAttributeLabel}>{label}</Text>
                </View>)}
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>
      <Modal visible={reviewModal} transparent animationType="slide" onRequestClose={() => setReviewModal(false)}>
        <View style={s.reviewOverlay}>
          <View style={s.reviewModalCard}>
            <View style={s.sectionHead}><Text style={s.panelTitle}>Review this Product</Text><Pressable onPress={() => setReviewModal(false)}><MaterialCommunityIcons name="close" size={22} color="#5C5852"/></Pressable></View>
            <Text style={s.muted}>Only buyers with a completed order can submit a verified review.</Text>
            <View style={s.reviewStarsPicker}>{[1,2,3,4,5].map(value => <Pressable key={value} onPress={() => setReviewRating(value)}><MaterialCommunityIcons name={value <= reviewRating ? 'star' : 'star-outline'} size={30} color="#F28A00"/></Pressable>)}</View>
            <TextInput value={reviewComment} onChangeText={setReviewComment} placeholder="Share your product experience…" multiline maxLength={3000} style={s.reviewInput}/>
            <Pressable style={[s.submitReviewButton, reviewBusy && { opacity: 0.6 }]} onPress={() => void submitProductReview()} disabled={reviewBusy}>
              {reviewBusy ? <ActivityIndicator color="#fff"/> : <Text style={s.inquiryText}>Submit Review</Text>}
            </Pressable>
          </View>
        </View>
      </Modal>
      <Modal visible={factoryGalleryOpen} transparent animationType="fade" onRequestClose={() => { setFactoryGalleryOpen(false); setSelectedFactoryPhoto(null); }}>
        <View style={s.factoryModalOverlay}>
          <View style={s.factoryModalCard}>
            <View style={s.factoryModalHeader}>
              <View style={{ flex: 1 }}>
                <Text style={s.factoryModalTitle}>{selectedFactoryPhoto ? 'Factory Photo' : 'Factory Snippet'}</Text>
                <Text style={s.factoryModalSubtitle}>{selectedFactoryPhoto ? 'Supplier-uploaded factory image' : `${factoryPhotos.length} factory ${factoryPhotos.length === 1 ? 'photo' : 'photos'}`}</Text>
              </View>
              <Pressable onPress={() => { if (selectedFactoryPhoto) setSelectedFactoryPhoto(null); else setFactoryGalleryOpen(false); }} style={s.factoryModalClose}>
                <MaterialCommunityIcons name={selectedFactoryPhoto ? 'arrow-left' : 'close'} size={22} color="#17181C"/>
              </Pressable>
            </View>
            {selectedFactoryPhoto ? <Image source={{ uri: imageUrl(selectedFactoryPhoto.url) }} style={s.factoryModalFullImage} resizeMode="contain"/> : <ScrollView contentContainerStyle={s.factoryModalGrid} showsVerticalScrollIndicator={false}>
              {factoryPhotos.map(photo => <Pressable key={photo.id} style={s.factoryModalPhotoWrap} onPress={() => setSelectedFactoryPhoto(photo)}>
                <Image source={{ uri: imageUrl(photo.url) }} style={s.factoryModalPhoto} resizeMode="cover"/>
              </Pressable>)}
            </ScrollView>}
          </View>
        </View>
      </Modal>
      <Modal visible={variantSheetOpen} transparent animationType="slide" onRequestClose={() => setVariantSheetOpen(false)}>
        <View style={s.variantBackdrop}>
          <Pressable style={s.variantDismissArea} onPress={() => setVariantSheetOpen(false)} />
          <View style={[s.variantSheet, { paddingBottom: Math.max(insets.bottom, 10) }]}>
            <View style={s.variantHandle} />
            <View style={s.variantHeader}>
              <Text style={s.variantTitle}>{productCategory === 'Garments' ? 'Select Variant' : productCategory === 'Fabrics' ? 'Select Fabric Option' : 'Select Trim Option'}</Text>
              <Pressable onPress={() => setVariantSheetOpen(false)} hitSlop={10}><MaterialCommunityIcons name="close" size={23} color="#17181C" /></Pressable>
            </View>
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={s.variantContent}>
              <View style={s.variantProductRow}>
                {item?.imageUrl ? <Image source={{ uri: imageUrl(item.imageUrl) }} style={s.variantProductImage} resizeMode="cover" /> : <View style={s.variantProductImage}><MaterialCommunityIcons name="image-outline" size={28} color="#8F877D" /></View>}
                <View style={{ flex: 1, gap: 3 }}>
                  <Text numberOfLines={2} style={s.variantProductName}>{item?.name}</Text>
                  <Text style={s.variantPrice}>{money(item?.unitPrice, item?.currency)} / {unit}</Text>
                  <Text style={s.variantMoq}>MOQ: {variantMinQty.toLocaleString('en-IN')} {pluralizeUnit(unit, variantMinQty)}</Text>
                </View>
              </View>

              {!!variantColors.length && <>
                <Text style={s.variantSectionTitle}>{productCategory === 'Fabrics' ? 'Shade / Color' : 'Color'}</Text>
                <View style={s.variantOptionWrap}>
                  {variantColors.map(color => <Pressable key={color} onPress={() => setVariantColor(color)} style={[s.variantColorOption, variantColor === color && s.variantOptionSelected]}>
                    <Text numberOfLines={1} style={[s.variantOptionText, variantColor === color && s.variantOptionTextSelected]}>{color}</Text>
                    {variantColor === color && <MaterialCommunityIcons name="check-circle" size={15} color={P} />}
                  </Pressable>)}
                </View>
              </>}

              {productCategory === 'Garments' ? <>
                <Text style={s.variantSectionTitle}>Size & Quantity ({unit})</Text>
                {sizes.map(size => <View key={size} style={s.variantSizeRow}>
                  <Text style={s.variantSizeLabel}>{size}</Text>
                  <Text style={s.variantUnitPrice}>{money(item?.unitPrice, item?.currency)} / {unit}</Text>
                  <View style={s.variantCounter}>
                    <Pressable onPress={() => setVariantSizeQuantities(old => ({ ...old, [size]: Math.max(0, (Number(old[size]) || 0) - 1) }))} style={s.variantCounterButton}><MaterialCommunityIcons name="minus" size={17} color="#17181C" /></Pressable>
                    <TextInput value={variantSizeQuantities[size] ? String(variantSizeQuantities[size]) : ''} placeholder="0" keyboardType="number-pad" onChangeText={value => setVariantSizeQuantities(old => ({ ...old, [size]: Math.min(100000, Math.max(0, Math.floor(Number(value.replace(/[^0-9]/g, '')) || 0))) }))} style={s.variantCounterInput} />
                    <Pressable onPress={() => setVariantSizeQuantities(old => ({ ...old, [size]: Math.min(100000, (Number(old[size]) || 0) + 1) }))} style={s.variantCounterButton}><MaterialCommunityIcons name="plus" size={17} color="#17181C" /></Pressable>
                  </View>
                </View>)}
              </> : <>
                {productCategory === 'Fabrics' ? <>
                  <Text style={s.variantSectionTitle}>Purchase Unit</Text>
                  <View style={s.variantPurchaseType}><View style={s.variantPurchaseActive}><Text style={s.variantPurchaseActiveText}>By {unit}</Text></View></View>
                  <Text style={s.variantSectionTitle}>Quantity ({unit})</Text>
                </> : <>
                  {!!trimSizes.length && <>
                    <Text style={s.variantSectionTitle}>Size</Text>
                    <View style={s.variantOptionWrap}>{trimSizes.map(value => <Pressable key={value} onPress={() => setVariantTrimSize(value)} style={[s.variantChip, variantTrimSize === value && s.variantOptionSelected]}><Text style={[s.variantOptionText, variantTrimSize === value && s.variantOptionTextSelected]}>{value}</Text></Pressable>)}</View>
                  </>}
                  {!!trimFinishes.length && <>
                    <Text style={s.variantSectionTitle}>Finish</Text>
                    <View style={s.variantOptionWrap}>{trimFinishes.map(value => <Pressable key={value} onPress={() => setVariantFinish(value)} style={[s.variantChip, variantFinish === value && s.variantOptionSelected]}><Text style={[s.variantOptionText, variantFinish === value && s.variantOptionTextSelected]}>{value}</Text></Pressable>)}</View>
                  </>}
                  <Text style={s.variantSectionTitle}>Quantity ({unit})</Text>
                </>}
                <View style={s.variantQuantityRow}>
                  <Text style={s.variantMoq}>Minimum {variantMinQty.toLocaleString('en-IN')} {pluralizeUnit(unit, variantMinQty)}</Text>
                  <View style={s.variantCounter}>
                    <Pressable onPress={() => setVariantQuantity(value => Math.max(0, value - 1))} style={s.variantCounterButton}><MaterialCommunityIcons name="minus" size={17} color="#17181C" /></Pressable>
                    <TextInput value={variantQuantity ? String(variantQuantity) : ''} placeholder="0" keyboardType="number-pad" onChangeText={value => setVariantQuantity(Math.min(100000, Math.max(0, Math.floor(Number(value.replace(/[^0-9]/g, '')) || 0))))} style={s.variantCounterInput} />
                    <Pressable onPress={() => setVariantQuantity(value => Math.min(100000, value + 1))} style={s.variantCounterButton}><MaterialCommunityIcons name="plus" size={17} color="#17181C" /></Pressable>
                  </View>
                </View>
              </>}
            </ScrollView>
            <View style={s.variantFooter}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={s.variantTotalLabel}>Total: {variantTotalQty.toLocaleString('en-IN')} {pluralizeUnit(unit, variantTotalQty)}</Text>
                <Text style={s.variantTotalPrice}>{money(variantTotalPrice, item?.currency)}</Text>
              </View>
              <Pressable style={[s.variantAddButton, (cartBusy || variantTotalQty < variantMinQty) && { opacity: 0.55 }]} onPress={() => void addToCart()} disabled={cartBusy || variantTotalQty < variantMinQty}>
                {cartBusy ? <ActivityIndicator color="#fff" /> : <><MaterialCommunityIcons name="cart-plus" size={19} color="#fff" /><Text style={s.variantAddButtonText}>Add to Cart</Text></>}
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
      <View style={[s.bottomActions, { paddingBottom: Math.max(insets.bottom, 10) }]}>
        <Pressable style={s.addCartAction} onPress={openVariantSheet} disabled={cartBusy} accessibilityRole="button" accessibilityLabel={cartDone ? 'Done' : 'Add to cart'}>
          {cartDone ? <MaterialCommunityIcons name="check-circle" size={19} color="#008F55"/> : !cartBusy ? <MaterialCommunityIcons name="cart-plus" size={19} color={P}/> : null}
          <Text style={[s.addCartText, cartDone && { color: '#008F55' }]}>{cartDone ? 'Done' : cartBusy ? 'Adding...' : 'Add to Cart'}</Text>
        </Pressable>
        <Pressable style={s.inquiryButton} onPress={sendInquiry} accessibilityRole="button" accessibilityLabel="Order now">
          <Text style={s.inquiryText}>Order Now</Text>
        </Pressable>
      </View>
    </>}
  </View>;
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#FFFFFF' },
  content: { padding: 13, paddingBottom: 104, gap: 11 },
  tabs: { flexDirection: 'row', backgroundColor: '#FDFCF8', borderRadius: 24, padding: 4, gap: 4 },
  tab: { flex: 1, minHeight: 39, alignItems: 'center', justifyContent: 'center', borderRadius: 21 },
  tabActive: { backgroundColor: P },
  tabText: { color: '#17181C', fontSize: 13, fontWeight: '800' },
  tabTextActive: { color: '#fff' },
  gallery: { height: 390, marginHorizontal: -13, marginTop: -13, backgroundColor: '#E9DCCB', overflow: 'hidden', alignItems: 'center', justifyContent: 'center', position: 'relative' },
  galleryActions: { position: 'absolute', right: 12, bottom: 12, flexDirection: 'row', alignItems: 'center', gap: 6 },
  heroImage: { width: '100%', height: '100%' },
   galleryActionButton: { width: 38, height: 38, borderRadius: 19, backgroundColor: 'rgba(255,255,255,0.94)', alignItems: 'center', justifyContent: 'center', shadowColor: '#000', shadowOpacity: 0.1, shadowRadius: 5, shadowOffset: { width: 0, height: 2 }, elevation: 2 },
  imageCount: { position: 'absolute', bottom: 10, right: 12, backgroundColor: 'rgba(20,20,26,0.72)', borderRadius: 14, paddingHorizontal: 10, paddingVertical: 4 },
  imageCountText: { color: '#FFFFFF', fontSize: 11, fontWeight: '700' },
  offerBanner: { minHeight: 40, borderRadius: 8, backgroundColor: '#FFE7EE', flexDirection: 'row', alignItems: 'center', overflow: 'hidden', marginTop: 1 },
 offerBannerMain: { flex: 1, minWidth: 0, height: 40, flexDirection: 'row', alignItems: 'center' },
 offerActions: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 6 },
 offerActionButton: { width: 30, height: 30, borderRadius: 15, backgroundColor: 'rgba(255,255,255,0.94)', alignItems: 'center', justifyContent: 'center' },
  offerBadge: { height: '100%', paddingHorizontal: 14, backgroundColor: '#F51042', borderRadius: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 },
  offerTagIcon: { transform: [{ rotate: '-25deg' }] },
  offerBadgeText: { color: '#FFFFFF', fontSize: 14, fontWeight: '900', letterSpacing: 0.3 },
  offerMessageWrap: { flex: 1, minWidth: 0, paddingHorizontal: 11, justifyContent: 'center' },
  offerMessage: { color: '#17181C', fontSize: 13, fontWeight: '700' },
  offerChevron: { marginRight: 10 },
  thumbnails: { gap: 9, paddingVertical: 5 },
  thumbnail: { width: 68, height: 68, borderRadius: 8, borderWidth: 1, borderColor: '#E9DCCB', overflow: 'hidden', backgroundColor: '#FDFCF8' },
  thumbnailActive: { borderWidth: 2, borderColor: P },
  thumbnailImage: { width: '100%', height: '100%', resizeMode: 'cover' },
  moreThumbCard: { height: 68, paddingHorizontal: 12, borderRadius: 8, backgroundColor: '#FDFCF8', borderWidth: 1, borderColor: '#E9DCCB', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 2 },
  moreThumbText: { color: '#17181C', fontSize: 12.5, fontWeight: '700', textDecorationLine: 'underline' },
  titleBlock: { gap: 5 },
  titleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  productName: { flex: 1, color: '#17181C', fontSize: 16.5, lineHeight: 22, fontWeight: '500' },
  titleChevron: { marginTop: 2 },
  productSub: { color: '#5C5852', fontSize: 12, fontWeight: '600' },
  storeReviewsLinkWrap: { alignSelf: 'flex-start', paddingVertical: 2 },
  storeReviewsLink: { color: '#17181C', fontSize: 12.5, fontWeight: '500', textDecorationLine: 'underline' },
  ratingLine: { flexDirection: 'row', alignItems: 'center', gap: 7, flexWrap: 'wrap' },
  stars: { color: '#F28A00', fontSize: 17, letterSpacing: 1 },
  ratingText: { color: '#17181C', fontSize: 11, fontWeight: '700' },
  verticalDivider: { width: 1, height: 15, backgroundColor: '#E9DCCB', marginHorizontal: 2 },
  pricePanel: { flexDirection: 'column', backgroundColor: '#FDFCF8', borderRadius: 12, paddingHorizontal: 13, paddingVertical: 13, gap: 11 },
  pricePanelHeader: { flexDirection: 'row', alignItems: 'center' },
  priceOfferBadge: { alignSelf: 'flex-start', backgroundColor: '#DE1B28', borderRadius: 4, paddingHorizontal: 8, paddingVertical: 3.5 },
  priceOfferBadgeText: { color: '#FFFFFF', fontSize: 11.5, fontWeight: '700', letterSpacing: 0.1 },
  pricePanelContent: { flexDirection: 'row', alignItems: 'stretch' },
  priceTier: { flex: 1, minWidth: 0, alignItems: 'flex-start', justifyContent: 'center', borderRightWidth: 1, borderRightColor: '#E9DCCB', paddingHorizontal: 7 },
  priceTierFirst: { paddingLeft: 0 },
  priceTierLast: { borderRightWidth: 0, paddingRight: 0 },
  tierPriceRow: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'nowrap', gap: 3, maxWidth: '100%' },
  supplierQuickCard: { flexDirection: 'row', alignItems: 'center', gap: 11, backgroundColor: '#FFFFFF', borderRadius: 12, borderWidth: 1, borderColor: '#E9DCCB', padding: 12 },
  supplierQuickMark: { width: 40, height: 40, borderRadius: 10, backgroundColor: '#FDFCF8', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  supplierQuickInfo: { flex: 1, minWidth: 0, gap: 4 },
  supplierQuickName: { color: '#17181C', fontSize: 13.5, fontWeight: '700' },
  supplierYearsBadge: { alignSelf: 'flex-start', backgroundColor: '#FDFCF8', borderRadius: 4, paddingHorizontal: 7, paddingVertical: 2.5 },
  supplierYearsText: { color: '#B87409', fontSize: 11, fontWeight: '600' },
  trimQuickSpecs: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E9DCCB', borderRadius: 14, padding: 13, marginTop: 13, gap: 8 },
  trimQuickHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  trimQuickTitle: { flex: 1, color: '#17181C', fontSize: 14, fontWeight: '900' },
  trimViewDetails: { color: P, fontSize: 11, fontWeight: '800' },
  trimQuickGrid: { gap: 0 },
  trimColorRow: { gap: 7, paddingTop: 8 },
  trimColorLabel: { color: '#5C5852', fontSize: 11, fontWeight: '700' },
  trimColorChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  trimColorChip: { backgroundColor: '#FDFCF8', borderRadius: 20, paddingHorizontal: 10, paddingVertical: 6 },
  trimColorChipText: { color: '#17181C', fontSize: 11, fontWeight: '700' }, 
  price: { color: '#17181C', fontSize: 22, fontWeight: '900', letterSpacing: -0.3 },
  originalPrice: { color: '#6E685F', fontSize: 14, fontWeight: '500', textDecorationLine: 'line-through', letterSpacing: -0.2, flexShrink: 1 },
  priceCaption: { color: '#3F3D39', fontSize: 12.5, fontWeight: '500', marginTop: 4 },
  certificationRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  certificationChip: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: '#F0F8FF', borderRadius: 9, paddingHorizontal: 9, paddingVertical: 7, maxWidth: '48%' },
  certificationText: { color: '#008F55', fontSize: 10, fontWeight: '800', flexShrink: 1 },
  supplierStrip: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#fff', padding: 12, borderRadius: 13, borderWidth: 1, borderColor: '#E9DCCB' },
  sizeSection: { backgroundColor: '#fff', borderRadius: 13, borderWidth: 1, borderColor: '#E9DCCB', padding: 13, gap: 10 },
  orderProtection: { backgroundColor: '#fff', borderRadius: 12, padding: 12, gap: 9, borderTopWidth: 1, borderTopColor: '#E9DCCB', borderBottomWidth: 1, borderBottomColor: '#E9DCCB' },
  orderProtectionHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  orderProtectionTitle: { color: '#17181C', fontSize: 15, fontWeight: '900' },
  orderProtectionSubtitle: { color: '#5C5852', fontSize: 10, lineHeight: 15 },
  protectionBenefits: { flexDirection: 'row', backgroundColor: '#FDFCF8', borderRadius: 10, paddingVertical: 11, paddingHorizontal: 3 },
  protectionBenefit: { flex: 1, minHeight: 62, alignItems: 'center', justifyContent: 'center', gap: 7, borderRightWidth: 1, borderRightColor: '#E9DCCB', paddingHorizontal: 3 },
  protectionBenefitLast: { borderRightWidth: 0 },
  protectionBenefitText: { color: '#17181C', fontSize: 9, lineHeight: 12, textAlign: 'center' },
  paymentMethodsNote: { color: '#6E685F', fontSize: 9, lineHeight: 13 },
  keyAttributesSection: { backgroundColor: '#fff', borderRadius: 10, padding: 11, gap: 9 },
  keyAttributesHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  keyAttributesGrid: { flexDirection: 'row', flexWrap: 'wrap', backgroundColor: '#FDFCF8', borderRadius: 9, overflow: 'hidden' },
  keyAttributeCell: { width: '50%', minHeight: 68, paddingHorizontal: 13, paddingVertical: 10, justifyContent: 'center' },
  keyAttributeCellLeft: { borderRightWidth: 1, borderRightColor: '#E9DCCB' },
  keyAttributeCellBottom: { borderBottomWidth: 1, borderBottomColor: '#E9DCCB' },
  keyAttributesModalOverlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(23, 24, 28, 0.42)' },
  keyAttributesModalBackdrop: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
  keyAttributesModalSheet: { maxHeight: '82%', minHeight: '42%', backgroundColor: '#FFFFFF', borderTopLeftRadius: 22, borderTopRightRadius: 22, paddingTop: 10, paddingHorizontal: 16, gap: 13 },
  keyAttributesModalHandle: { alignSelf: 'center', width: 42, height: 4, borderRadius: 3, backgroundColor: '#E9DCCB' },
  keyAttributesModalHeader: { flexDirection: 'row', alignItems: 'center', paddingBottom: 11, borderBottomWidth: 1, borderBottomColor: '#E9DCCB' },
  keyAttributesModalTitle: { color: '#17181C', fontSize: 18, fontWeight: '900' },
  keyAttributesModalSubtitle: { color: '#5C5852', fontSize: 11, fontWeight: '500' },
  keyAttributesModalClose: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#FDFCF8', alignItems: 'center', justifyContent: 'center' },
  keyAttributesModalContent: { paddingBottom: 8 },
  deliveryPanel: { backgroundColor: '#fff', borderRadius: 10, padding: 12, gap: 10, borderTopWidth: 5, borderTopColor: '#FDFCF8', borderBottomWidth: 5, borderBottomColor: '#FDFCF8' },
  deliveryHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  deliveryTitle: { color: '#17181C', fontSize: 14, fontWeight: '900' },
  deliveryCaption: { color: '#3F3D39', fontSize: 10, marginTop: 1 },
  deliveryTierRow: { flexDirection: 'row', backgroundColor: '#FDFCF8', borderRadius: 8, paddingVertical: 12, paddingHorizontal: 5 },
  deliveryTier: { flex: 1, minWidth: 0, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3, borderRightWidth: 1, borderRightColor: '#E9DCCB', gap: 6 },
  deliveryTierLast: { borderRightWidth: 0 },
  deliveryDays: { color: '#008F55', fontSize: 13, fontWeight: '900', textAlign: 'center' },
  deliveryQuantity: { color: '#5C5852', fontSize: 10, textAlign: 'center' },
  deliveryNote: { color: '#17181C', fontSize: 10, lineHeight: 15 },
  supplierCompanySection: { backgroundColor: '#FDFCF8', borderRadius: 10, padding: 11, gap: 10, borderTopWidth: 5, borderTopColor: '#FDFCF8', borderBottomWidth: 5, borderBottomColor: '#FDFCF8' },
  companyIdentity: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  companyLogoWrap: { width: 53, height: 53, borderRadius: 7, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E9DCCB', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  companyLogo: { width: '92%', height: '92%' },
  companyIdentityText: { flex: 1, minWidth: 0, gap: 3 },
  companyName: { color: '#17181C', fontSize: 14, fontWeight: '900', textDecorationLine: 'underline' },
  companyType: { color: '#17181C', fontSize: 11, fontWeight: '700' },
  companyMeta: { color: '#3F3D39', fontSize: 10 },
  companyLocation: { color: '#3F3D39', fontSize: 10, marginTop: 1 },
  companyVerifiedBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 4, borderWidth: 1, borderColor: '#B6E0CB', borderRadius: 12, backgroundColor: '#E8F6EF' },
  companyVerifiedText: { color: '#008F55', fontSize: 11, fontWeight: '800' },
  companyOverview: { backgroundColor: '#FFFFFF', borderRadius: 9, padding: 10, gap: 9 },
  companyOverviewHeading: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  companyOverviewTitle: { color: '#17181C', fontSize: 12, fontWeight: '900' },
  companyStats: { flexDirection: 'row', gap: 12 },
  companyStat: { flex: 1, gap: 4 },
  companyStatValue: { color: '#17181C', fontSize: 15, fontWeight: '900' },
  companyStatLabel: { color: '#5C5852', fontSize: 10 },
  companyActions: { flexDirection: 'row', gap: 9 },
  companyActionButton: { flex: 1, minHeight: 38, borderRadius: 22, borderWidth: 1, borderColor: '#17181C', backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 7 },
  companyActionText: { color: '#17181C', fontSize: 11, fontWeight: '800' },
  a1ContentSection: { backgroundColor: '#FDFCF8', borderRadius: 14, borderWidth: 1, borderColor: '#F8E0C8', padding: 10, gap: 10 },
  a1ContentHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 7, paddingHorizontal: 2 },
  a1ContentTitleWrap: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  a1ContentTitle: { color: P, fontSize: 19, fontWeight: '900' },
  a1ContentTagline: { color: '#5C5852', backgroundColor: '#F8E0C8', borderRadius: 18, paddingHorizontal: 9, paddingVertical: 6, fontSize: 8, fontWeight: '800' },
  a1Gallery: { marginHorizontal: -13, marginTop: 0, marginBottom: 0, padding: 0, borderRadius: 0, overflow: 'hidden', backgroundColor: '#FFFFFF' },
  a1GalleryGrid: { width: '100%', gap: 2, backgroundColor: '#FFFFFF' },
  a1GalleryRow: { width: '100%', flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
  a1GalleryImageWrap: { overflow: 'hidden', backgroundColor: '#FFFFFF', padding: 0, margin: 0 },
  a1GalleryImage: { width: '100%' },
  a1EmptyText: { color: '#5C5852', fontSize: 11, lineHeight: 17, backgroundColor: '#FFFFFF', borderRadius: 9, padding: 12 },
  factorySnippetSection: { backgroundColor: 'transparent', borderRadius: 0, borderWidth: 0, borderColor: 'transparent', padding: 0, gap: 9 }, 
  factorySnippetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  factorySnippetTitleWrap: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  factorySnippetTitle: { color: '#17181C', fontSize: 17, fontWeight: '900' },
  factorySnippetCount: { color: P, backgroundColor: '#FDFCF8', borderRadius: 14, paddingHorizontal: 9, paddingVertical: 5, fontSize: 9, fontWeight: '800' },
  factorySnippetSubtitle: { color: '#5C5852', fontSize: 10 },
  factorySnippetEmptyText: { color: '#5C5852', fontSize: 11, lineHeight: 17, backgroundColor: '#FDFCF8', borderRadius: 9, padding: 12 },
  factorySnippetGrid: { flexDirection: 'column', gap: 0 },
  factorySnippetRow: { width: '100%', flexDirection: 'row', justifyContent: 'flex-start', alignItems: 'flex-start', gap: 0 },
  factorySnippetPhotoWrap: { borderRadius: 0, overflow: 'hidden', backgroundColor: '#FDFCF8' },
  factorySnippetPhoto: { width: '100%', height: '100%' },
  factorySnippetViewAll: { minHeight: 38, borderRadius: 20, borderWidth: 1, borderColor: '#E9DCCB', backgroundColor: '#FDFCF8', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 },
  factorySnippetViewAllText: { color: P, fontSize: 11, fontWeight: '900' },
  factoryModalOverlay: { flex: 1, backgroundColor: 'rgba(23, 24, 28,0.72)', justifyContent: 'center', padding: 14 },
  factoryModalCard: { maxHeight: '82%', minHeight: 260, backgroundColor: '#FFFFFF', borderRadius: 16, padding: 12, gap: 11 },
  factoryModalHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  factoryModalTitle: { color: '#17181C', fontSize: 16, fontWeight: '900' },
  factoryModalSubtitle: { color: '#5C5852', fontSize: 10, marginTop: 2 },
  factoryModalClose: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#FDFCF8', alignItems: 'center', justifyContent: 'center' },
  factoryModalGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingBottom: 4 },
  factoryModalPhotoWrap: { width: '48.5%', aspectRatio: 1, borderRadius: 9, overflow: 'hidden', backgroundColor: '#FDFCF8' },
  factoryModalPhoto: { width: '100%', height: '100%' },
  factoryModalFullImage: { width: '100%', height: 420, backgroundColor: '#17181C', borderRadius: 10 },
  keyAttributeValue: { color: '#17181C', fontSize: 12, fontWeight: '700' },
  keyAttributeLabel: { color: '#6E685F', fontSize: 10, marginTop: 4 },
  supplierMark: { width: 45, height: 45, borderRadius: 11, backgroundColor: '#FDFCF8', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  supplierLogo: { width: '90%', height: '90%' },
  verifiedLine: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  verifiedText: { color: '#1677E8', fontSize: 12, fontWeight: '900' },
  supplierName: { color: '#17181C', fontSize: 13, fontWeight: '900', marginTop: 2 },
  descriptionPanel: { backgroundColor: '#fff', borderRadius: 13, borderWidth: 1, borderColor: '#E9DCCB', padding: 13, gap: 9 },
  descriptionHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  descriptionTitleWrap: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  descriptionTitle: { color: '#17181C', fontSize: 14, fontWeight: '900' },
  descriptionBody: { color: '#3F3D39', fontSize: 12, lineHeight: 19 },
  descriptionToggle: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 3, paddingTop: 2 },
  descriptionToggleText: { color: P, fontSize: 11, fontWeight: '900' },
  muted: { color: '#5C5852', fontSize: 11, marginTop: 3 },
  quickSpecs: { backgroundColor: '#fff', borderRadius: 12, borderWidth: 1, borderColor: '#E9DCCB', paddingHorizontal: 12, paddingVertical: 5 },
  panel: { backgroundColor: '#fff', borderRadius: 13, borderWidth: 1, borderColor: '#E9DCCB', padding: 13, gap: 9 },
  panelTitle: { color: '#17181C', fontSize: 14, fontWeight: '900' },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  relatedFeedSection: { backgroundColor: '#FFFFFF', borderRadius: 13, borderWidth: 1, borderColor: '#E9DCCB', padding: 12, gap: 10 },
  relatedFeedGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10 },
  relatedFeedCard: { width: '49%', backgroundColor: 'transparent', borderRadius: 0, borderWidth: 0, padding: 0, gap: 5 },
  relatedFeedImage: { width: '100%', aspectRatio: 0.85, minHeight: 150, borderRadius: 6, backgroundColor: '#FDFCF8' },
  vendorFeedImage: { width: '100%', aspectRatio: 0.85, minHeight: 150, borderRadius: 6, backgroundColor: '#FDFCF8' },
  relatedFeedPlaceholder: { width: '100%', aspectRatio: 0.85, minHeight: 150, borderRadius: 6, backgroundColor: '#FDFCF8', alignItems: 'center', justifyContent: 'center' },
  relatedFeedLoading: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  relatedFeedEnd: { color: '#6E685F', fontSize: 10, textAlign: 'center', paddingVertical: 8 },
  sectionTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  specRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, paddingVertical: 7, borderBottomWidth: 1, borderBottomColor: '#FDFCF8' },
  specLabel: { flex: 1, color: '#5C5852', fontSize: 11 },
  specValue: { flex: 1, color: '#17181C', fontSize: 11, fontWeight: '800', textAlign: 'right' },
  inlineLink: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 7 },
  inlineLinkText: { color: P, fontSize: 11, fontWeight: '900' },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  optionChip: { paddingHorizontal: 13, paddingVertical: 9, borderRadius: 10, backgroundColor: '#FDFCF8', borderWidth: 1, borderColor: '#E9DCCB' },
  optionSelected: { backgroundColor: '#FDFCF8', borderColor: P },
  optionText: { color: '#17181C', fontSize: 11, fontWeight: '700' },
  optionTextSelected: { color: P },
  quantityControl: { flexDirection: 'row', alignItems: 'center', gap: 16, backgroundColor: '#FDFCF8', borderRadius: 20, paddingHorizontal: 10, paddingVertical: 5 },
  quantityText: { minWidth: 25, textAlign: 'center', color: '#17181C', fontWeight: '900' },
  description: { color: '#3F3D39', fontSize: 12, lineHeight: 19 },
  featureBadge: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#E8F6EF', borderRadius: 8, padding: 9 },
  featureText: { color: '#008F55', fontSize: 11, fontWeight: '800' },
  emptyInline: { color: '#6E685F', fontSize: 11, lineHeight: 17 },
  factoryImage: { width: 230, height: 132, borderRadius: 10, backgroundColor: '#FDFCF8' },
  rail: { gap: 9, paddingVertical: 2 },
  certChip: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: '#E8F6EF', borderRadius: 9, paddingHorizontal: 9, paddingVertical: 8 },
  supplierHero: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#EEF6FF', borderRadius: 13, padding: 12, borderWidth: 1, borderColor: '#D9EAFE' },
  supplierMarkLarge: { width: 58, height: 58, borderRadius: 12, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  supplierLogoLarge: { width: '90%', height: '90%' },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 1, backgroundColor: '#E9DCCB', borderRadius: 9, overflow: 'hidden' },
  stat: { width: '49.8%', minHeight: 60, backgroundColor: '#fff', padding: 9, justifyContent: 'center' },
  statValue: { color: '#17181C', fontSize: 14, fontWeight: '900' },
  statLabel: { color: '#5C5852', fontSize: 10, marginTop: 3 },
  mediaGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  mediaGridImage: { width: '31.5%', height: 88, borderRadius: 8, backgroundColor: '#FDFCF8' },
  reviewSummary: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 5 },
  reviewScore: { color: '#17181C', fontSize: 29, fontWeight: '900' },
  breakdownRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  breakdownTrack: { flex: 1, height: 7, borderRadius: 5, backgroundColor: '#E9DCCB', overflow: 'hidden' },
  breakdownFill: { height: '100%', backgroundColor: P, borderRadius: 5 },
  reviewItem: { borderTopWidth: 1, borderTopColor: '#FDFCF8', paddingTop: 9, gap: 5 },
  reviewPhoto: { width: 82, height: 72, borderRadius: 8, backgroundColor: '#FDFCF8' },
  writeReviewButton: { marginLeft: 'auto', backgroundColor: '#FDFCF8', paddingHorizontal: 10, paddingVertical: 8, borderRadius: 9 },
  writeReviewText: { color: P, fontSize: 10, fontWeight: '900' },
  reviewOverlay: { flex: 1, backgroundColor: 'rgba(23, 24, 28,.48)', justifyContent: 'flex-end' },
  reviewModalCard: { backgroundColor: '#fff', borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 18, gap: 13 },
  reviewStarsPicker: { flexDirection: 'row', justifyContent: 'center', gap: 12, paddingVertical: 6 },
  reviewInput: { minHeight: 105, borderWidth: 1, borderColor: '#E9DCCB', borderRadius: 11, padding: 12, color: '#17181C', textAlignVertical: 'top', fontSize: 13 },
  submitReviewButton: { height: 46, borderRadius: 23, backgroundColor: P, alignItems: 'center', justifyContent: 'center' },
  reviewName: { color: '#17181C', fontSize: 11, fontWeight: '900' },
  count: { color: '#6E685F', fontSize: 10, fontWeight: '700' },
  relatedCard: { width: 142, backgroundColor: '#FDFCF8', borderRadius: 10, borderWidth: 1, borderColor: '#E9DCCB', padding: 7, gap: 4 },
  relatedImage: { width: '100%', height: 105, borderRadius: 7, backgroundColor: '#FDFCF8' },
  relatedPlaceholder: { height: 105, borderRadius: 7, backgroundColor: '#FDFCF8', alignItems: 'center', justifyContent: 'center' },
  relatedName: { color: '#17181C', fontSize: 11, fontWeight: '800', minHeight: 28 },
  relatedPrice: { color: '#17181C', fontSize: 11, fontWeight: '900' },
  relatedMoq: { color: '#5C5852', fontSize: 9 },
  vendorName: { color: P, fontSize: 9, fontWeight: '800' },
  bottomActions: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingTop: 10, backgroundColor: '#FFFFFF', borderTopWidth: 1, borderTopColor: '#E9DCCB' },
  addCartAction: { flex: 1, height: 48, borderRadius: 12, borderWidth: 1.4, borderColor: P, backgroundColor: '#FFFFFF', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 },
  addCartText: { color: '#17181C', fontSize: 13, fontWeight: '800' },
  inquiryButton: { flex: 1, height: 48, borderRadius: 12, backgroundColor: P, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  inquiryText: { color: '#FFFFFF', fontSize: 13.5, fontWeight: '800' },
  state: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, padding: 24 },
  error: { color: '#B42318', fontSize: 13, textAlign: 'center' },
  retry: { backgroundColor: P, borderRadius: 10, paddingHorizontal: 20, paddingVertical: 10 },
  retryText: { color: '#fff', fontWeight: '800' },
  variantBackdrop: { flex: 1, backgroundColor: 'rgba(16,14,26,0.48)', justifyContent: 'flex-end' },
  variantDismissArea: { flex: 1 },
  variantSheet: { maxHeight: '86%', backgroundColor: '#FFFFFF', borderTopLeftRadius: 22, borderTopRightRadius: 22, paddingHorizontal: 16, paddingTop: 8 },
  variantHandle: { width: 42, height: 4, borderRadius: 3, backgroundColor: '#E9DCCB', alignSelf: 'center', marginBottom: 12 },
  variantHeader: { minHeight: 42, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: '#E9DCCB', paddingBottom: 10 },
  variantTitle: { fontSize: 17, fontWeight: '800', color: '#17181C' },
  variantContent: { paddingTop: 13, paddingBottom: 14, gap: 9 },
  variantProductRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: '#E9DCCB' },
  variantProductImage: { width: 76, height: 76, borderRadius: 9, backgroundColor: '#FDFCF8', alignItems: 'center', justifyContent: 'center' },
  variantProductName: { fontSize: 14, fontWeight: '800', color: '#17181C' },
  variantPrice: { fontSize: 14, fontWeight: '800', color: P },
  variantMoq: { fontSize: 12, color: '#5C5852' },
  variantSectionTitle: { fontSize: 14, fontWeight: '800', color: '#17181C', marginTop: 7 },
  variantOptionWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  variantColorOption: { minHeight: 38, paddingHorizontal: 11, borderRadius: 9, borderWidth: 1, borderColor: '#E9DCCB', backgroundColor: '#FFFFFF', flexDirection: 'row', alignItems: 'center', gap: 5, maxWidth: '48%' },
  variantChip: { minHeight: 38, minWidth: 58, paddingHorizontal: 13, borderRadius: 9, borderWidth: 1, borderColor: '#E9DCCB', alignItems: 'center', justifyContent: 'center' },
  variantOptionSelected: { borderColor: P, backgroundColor: '#FDFCF8' },
  variantOptionText: { fontSize: 12, color: '#17181C', fontWeight: '600' },
  variantOptionTextSelected: { color: P, fontWeight: '800' },
  variantSizeRow: { minHeight: 43, flexDirection: 'row', alignItems: 'center', gap: 8, borderBottomWidth: 1, borderBottomColor: '#FDFCF8' },
  variantSizeLabel: { width: 52, fontSize: 13, fontWeight: '800', color: '#17181C' },
  variantUnitPrice: { flex: 1, fontSize: 11, color: '#5C5852' },
  variantCounter: { height: 34, minWidth: 108, borderWidth: 1, borderColor: '#E9DCCB', borderRadius: 9, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#FFFFFF' },
  variantCounterButton: { width: 34, height: 32, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FDFCF8', borderRadius: 8 },
  variantCounterValue: { minWidth: 30, textAlign: 'center', fontSize: 13, fontWeight: '800', color: '#17181C' },
  variantCounterInput: { minWidth: 34, maxWidth: 54, height: 32, padding: 0, textAlign: 'center', fontSize: 13, fontWeight: '800', color: '#17181C' },
  variantPurchaseType: { flexDirection: 'row' },
  variantPurchaseActive: { minHeight: 39, paddingHorizontal: 15, borderWidth: 1.2, borderColor: P, borderRadius: 9, backgroundColor: '#FDFCF8', alignItems: 'center', justifyContent: 'center' },
  variantPurchaseActiveText: { fontSize: 12, color: P, fontWeight: '800' },
  variantQuantityRow: { minHeight: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  variantFooter: { minHeight: 74, flexDirection: 'row', alignItems: 'center', gap: 12, borderTopWidth: 1, borderTopColor: '#E9DCCB', paddingTop: 10 },
  variantTotalLabel: { fontSize: 12, color: '#17181C', fontWeight: '700' },
  variantTotalPrice: { fontSize: 20, color: P, fontWeight: '900' },
  variantAddButton: { minWidth: 155, height: 48, paddingHorizontal: 15, borderRadius: 11, backgroundColor: P, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 },
  variantAddButtonText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
});
