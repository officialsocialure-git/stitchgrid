import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  Easing,
  FlatList,
  Image,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import {
  apiGet,
  API_BASE_URL,
  fetchMarketplaceCategories,
  fetchPromotionalBanners,
} from '@/services';
import { useRealtimeRefresh } from '@/hooks';
import CreateRfqModal from '@/features/buyer/sourcing/CreateRfqModal';
import { DualCategorySection } from '@/features/buyer/discovery/components/DualCategorySection';
import { PromotionalCarousel } from '@/features/buyer/discovery/components/PromotionalCarousel';
import {
  TrendingCreatorsSection,
  type TrendingCreatorItem,
} from '@/features/buyer/discovery/components/TrendingCreatorsSection';
import type { MarketplaceCategory, PromotionalBanner } from '@/types';
import { ui } from '@/theme/ui';
import { ProductGridSkeleton } from '@/components/Skeleton';
import { getWishlistIds, toggleWishlistProduct } from '@/services/wishlist/wishlistService';

type Product = {
  id: string;
  name: string;
  itemType: string;
  description?: string | null;
  imageUrl?: string | null;
  images?: { imageUrl: string; sortOrder?: number }[];
  moq?: number | null;
  unitPrice?: number | string | null;
  maxUnitPrice?: number | string | null;
  currency?: string;
  gender?: string | null;
  material?: string | null;
  gsm?: number | null;
  customization?: boolean;
  businessCategory?: string | null;
  fabricDetails?: Record<string, any> | null;
  trimDetails?: Record<string, any> | null;
  productDetails?: Record<string, any> | null;
  priceTiers?: { minQuantity: number; maxQuantity?: number | null; unitPrice: number | string }[];
  supplierProfile?: {
    organization: {
      id: string;
      name: string;
      city?: string | null;
      country?: string | null;
      businessType?: string | null;
      verificationStatus: string;
    };
  };
};

type QuickFilter = 'ALL' | 'NEWEST' | 'POPULAR' | 'LOW_MOQ' | 'PRICE_LOW' | 'PRICE_HIGH';

const SUBCATEGORY_OPTIONS: Record<string, string[]> = {
  Garments: [
    'T-Shirts',
    'Shirts',
    'Polo T-Shirts',
    'Hoodies',
    'Sweatshirts',
    'Dresses',
    'Tops',
    'Jeans',
    'Trousers',
    'Shorts',
    'Skirts',
    'Co-ord Sets',
    'Jackets',
    'Tracksuits',
    'Activewear',
    'Kidswear',
    'Ethnic Wear',
    'Uniforms',
  ],
  Fabrics: [
    'Cotton',
    'Denim',
    'Knitted',
    'Polyester',
    'Linen',
    'Silk',
    'Woven',
    'Fleece',
    'Rayon / Viscose',
    'Wool',
    'Nylon',
    'Blended Fabric',
  ],
  Trims: [
    'Buttons',
    'Zippers',
    'Threads',
    'Labels & Tags',
    'Elastic Bands',
    'Laces & Ribbons',
    'Drawstrings',
    'Buckles & Fasteners',
    'Hooks & Eyelets',
    'Patches & Badges',
    'Interlining',
    'Velcro',
  ],
  Sampling: [
    'Proto Sample',
    'Fit Sample',
    'Size Set Sample',
    'Pre-Production Sample',
    'Production Sample',
    'Counter Sample',
    'Development Sample',
    'Pattern Sample',
  ],
};

const POPULAR_SUBCATEGORIES = [
  'T-Shirts',
  'Hoodies',
  'Shirts',
  'Dresses',
  'Jeans',
  'Cotton',
  'Denim',
  'Knitted',
  'Zippers',
  'Buttons',
  'Labels & Tags',
  'Proto Sample',
];

const GARMENT_CATEGORY_SLUGS = [
  'mens-wear', 'womens-wear', 'kids-wear', 't-shirts', 'shirts', 'hoodies-and-sweatshirts',
  'jackets-and-coats', 'jeans-and-denim-wear', 'dresses-and-kurtis', 'sportswear-and-activewear',
  'uniforms-and-workwear', 'innerwear-and-loungewear', 'ethnic-wear', 'casual-wear', 'formal-wear',
  'winter-wear', 'nightwear', 'baby-clothing', 'bags-and-backpacks', 'caps-and-hats', 'socks',
  'scarves-and-stoles', 'towels-and-bath-linen', 'bedsheets-and-home-furnishing',
];
const FABRIC_CATEGORY_SLUGS = ['denim', 'knitted-fabrics', 'woven-fabrics'];
const TRIM_CATEGORY_SLUGS = ['labels-and-tags', 'buttons-and-zippers', 'laces-and-ribbons'];

function supportsCustomization(product: Product): boolean {
  if (product.customization) return true;
  const f = product.fabricDetails;
  if (f && (f.customization || f.customDyeing || f.customPrinting || f.privateLabel)) {
    return true;
  }
  const t = product.trimDetails;
  if (t && (t.customColours || t.customSize || t.customLogo || t.printing || t.privateLabel)) {
    return true;
  }
  return Boolean(product.productDetails?.customization);
}

function isReadyStockProduct(product: Product): boolean {
  const stockType =
    product.fabricDetails?.stockType ||
    product.trimDetails?.stockType ||
    product.productDetails?.stockType;
  return String(stockType || '').toUpperCase() === 'READY_STOCK';
}

const resolveImageUrl = (value?: string | null) =>
  !value
    ? ''
    : /^https?:\/\//i.test(value)
      ? value
      : `${API_BASE_URL.replace(/\/api\/?$/, '')}${value.startsWith('/') ? '' : '/'}${value}`;

function formatNumber(value: number) {
  return Number.isInteger(value)
    ? value.toLocaleString('en-IN')
    : value.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function computeProductPriceInfo(product: Product) {
  const tierPrices = (product.priceTiers || [])
    .map((t) => Number(t.unitPrice))
    .filter((v) => v > 0);
  const low =
    product.unitPrice != null
      ? Number(product.unitPrice)
      : tierPrices.length
        ? Math.min(...tierPrices)
        : 0;
  const high =
    product.maxUnitPrice != null
      ? Number(product.maxUnitPrice)
      : tierPrices.length
        ? Math.max(...tierPrices)
        : low;
  const unit =
    product.businessCategory === 'Fabrics'
      ? String(product.fabricDetails?.priceUnit || 'meter').toLowerCase()
      : product.businessCategory === 'Trims'
        ? String(product.trimDetails?.priceUnit || 'pc').toLowerCase()
        : 'pc';
  const price = low
    ? low === high
      ? `₹${formatNumber(low)}`
      : `₹${formatNumber(low)} – ₹${formatNumber(high)}`
    : 'Price on request';
  return { price, unit, hasPrice: low > 0 };
}

function computeProductHighlightBadge(product: Product, customizationOnly: boolean) {
  const stockType =
    product.fabricDetails?.stockType ||
    product.trimDetails?.stockType ||
    product.productDetails?.stockType;
  const leadTime = product.fabricDetails?.leadTime || product.trimDetails?.leadTime;
  const customizable = supportsCustomization(product);
  if (customizationOnly && customizable) {
    return {
      tone: 'amber' as const,
      icon: 'star-four-points' as const,
      label: 'Customization supported',
    };
  }
  if (stockType === 'READY_STOCK') {
    return {
      tone: 'green' as const,
      icon: 'shield-check' as const,
      label: leadTime ? `Ready · ${String(leadTime)}` : 'Ready Stock Available',
    };
  }
  if (leadTime) {
    return {
      tone: 'green' as const,
      icon: 'shield-check' as const,
      label: `Lead time: ${String(leadTime)}`,
    };
  }
  if ((product.priceTiers?.length || 0) > 0) {
    return {
      tone: 'amber' as const,
      icon: 'tag-outline' as const,
      label: `Bulk pricing (${product.priceTiers!.length} tiers)`,
    };
  }
  if (customizable) {
    return {
      tone: 'amber' as const,
      icon: 'star-four-points' as const,
      label: 'Custom branding available',
    };
  }
  return {
    tone: 'amber' as const,
    icon: 'star-four-points' as const,
    label: 'Request instant quote',
  };
}

type MarketplaceProductCardProps = {
  product: Product;
  isSaved: boolean;
  customizationOnly: boolean;
  onOpenProduct: (productId: string) => void;
  onToggleFavorite: (productId: string) => void;
  onRequestQuote: (product: Product) => void;
};

const MemoMarketplaceProductCard = memo(function MarketplaceProductCard({
  product,
  isSaved,
  customizationOnly,
  onOpenProduct,
  onToggleFavorite,
  onRequestQuote,
}: MarketplaceProductCardProps) {
  const org = product.supplierProfile?.organization;
  const photo = product.imageUrl || product.images?.[0]?.imageUrl;
  const price = computeProductPriceInfo(product);
  const isFabric = product.businessCategory === 'Fabrics';
  const moqUnit = isFabric
    ? String(product.fabricDetails?.priceUnit || 'meters').toLowerCase()
    : product.businessCategory === 'Trims'
      ? String(product.trimDetails?.priceUnit || 'pcs').toLowerCase()
      : 'pcs';
  const details =
    product.businessCategory === 'Trims'
      ? [
          product.material,
          product.trimDetails?.size ? `Size: ${product.trimDetails.size}` : null,
          product.trimDetails?.finish,
        ]
          .filter(Boolean)
          .join('  |  ')
      : [
          product.material || product.fabricDetails?.composition,
          product.gsm
            ? `${product.gsm} GSM`
            : product.fabricDetails?.gsm
              ? `${product.fabricDetails.gsm} GSM`
              : product.fabricDetails?.width || product.itemType,
        ]
          .filter(Boolean)
          .join('  |  ');

  const highlight = computeProductHighlightBadge(product, customizationOnly);
  const locationLabel = [org?.city, org?.country || 'India'].filter(Boolean).join(', ');

  return (
    <View style={styles.productCard}>
      <View style={styles.productPhotoWrap}>
        <Pressable style={styles.productPhoto} onPress={() => onOpenProduct(product.id)}>
          {photo ? (
            <Image
              source={{ uri: resolveImageUrl(photo) }}
              style={styles.productImage}
              resizeMode="cover"
            />
          ) : (
            <View style={styles.noPhoto}>
              <MaterialCommunityIcons name="image-outline" size={34} color="#8F877D" />
            </View>
          )}
        </Pressable>
        <Pressable
          style={styles.heartButton}
          onPress={() => onToggleFavorite(product.id)}
          accessibilityRole="button"
          accessibilityLabel={isSaved ? 'Remove from wishlist' : 'Add to wishlist'}
          hitSlop={8}
        >
          <MaterialCommunityIcons
            name={isSaved ? 'heart' : 'heart-outline'}
            size={21}
            color={isSaved ? '#F43F5E' : '#3F3D39'}
          />
        </Pressable>
      </View>

      <Pressable style={styles.productInfo} onPress={() => onOpenProduct(product.id)}>
        <Text numberOfLines={1} style={styles.productName}>
          {product.name}
        </Text>
        {!!details && (
          <Text numberOfLines={1} style={styles.productMeta}>
            {details}
          </Text>
        )}
        <Text numberOfLines={1} style={styles.productPrice}>
          {price.price}
          {price.hasPrice ? <Text style={styles.priceUnit}> / {price.unit}</Text> : null}
        </Text>
        <Text numberOfLines={1} style={styles.productMoq}>
          MOQ: {product.moq ? `${product.moq.toLocaleString('en-IN')} ${moqUnit}` : 'On request'}
        </Text>

        <View style={styles.supplierLocationRow}>
          <View style={styles.supplierLeft}>
            <MaterialCommunityIcons name="factory" size={12} color="#3F3D39" />
            <Text numberOfLines={1} style={styles.supplierName}>
              {org?.name || 'Verified Supplier'}
            </Text>
            {org?.verificationStatus === 'APPROVED' ? (
              <MaterialCommunityIcons name="check-decagram" size={12.5} color={ui.accent} />
            ) : null}
          </View>
          {!!locationLabel && (
            <View style={styles.locationRight}>
              <MaterialCommunityIcons name="map-marker" size={11.5} color="#3F3D39" />
              <Text numberOfLines={1} style={styles.locationText}>
                {locationLabel}
              </Text>
            </View>
          )}
        </View>
      </Pressable>

      <Pressable
        style={[
          styles.cardHighlightBar,
          highlight.tone === 'green' ? styles.cardHighlightBarGreen : styles.cardHighlightBarAmber,
        ]}
        onPress={() => onRequestQuote(product)}
      >
        <View style={styles.cardHighlightLeft}>
          <MaterialCommunityIcons
            name={highlight.icon}
            size={13.5}
            color={highlight.tone === 'green' ? '#008F55' : '#F97316'}
          />
          <Text
            numberOfLines={1}
            style={[
              styles.cardHighlightText,
              highlight.tone === 'green' ? styles.cardHighlightTextGreen : styles.cardHighlightTextAmber,
            ]}
          >
            {highlight.label}
          </Text>
        </View>
        <MaterialCommunityIcons
          name="chevron-right"
          size={15}
          color={highlight.tone === 'green' ? '#008F55' : '#C2590A'}
        />
      </Pressable>
    </View>
  );
});

export default function BuyerProductMarketplaceScreen({
  guestMode = false,
  marketplaceListingMode = false,
}: {
  guestMode?: boolean;
  marketplaceListingMode?: boolean;
}) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width: screenWidth } = useWindowDimensions();
  const params = useLocalSearchParams<{
    category?: string;
    businessCategory?: string;
    categorySlug?: string;
    categoryGroup?: string;
    sort?: string;
    campaign?: string;
    collection?: string;
    q?: string;
    customization?: string;
    hasPriceTiers?: string;
    supplierProfileId?: string;
    gender?: string;
    stockType?: string;
    favorites?: string;
    openFilters?: string;
  }>();
  const paramSearch = typeof params.q === 'string' ? params.q : '';
  const paramCategory = typeof params.category === 'string' ? params.category : '';
  const paramBusinessCategory =
    typeof params.businessCategory === 'string' ? params.businessCategory : '';
  const paramCategorySlug =
    typeof params.categorySlug === 'string' ? params.categorySlug : '';
  const paramSort = typeof params.sort === 'string' ? params.sort : '';
  const paramCampaign = typeof params.campaign === 'string' ? params.campaign : '';
  const paramCollection = typeof params.collection === 'string' ? params.collection : '';
  const paramCustomization = params.customization === 'true';
  const paramHasPriceTiers = params.hasPriceTiers === 'true';
  const paramSupplierProfileId =
    typeof params.supplierProfileId === 'string' ? params.supplierProfileId : '';
  const paramGender = typeof params.gender === 'string' ? params.gender : '';
  const paramStockType = typeof params.stockType === 'string' ? params.stockType : '';
  const paramFavoritesOnly = params.favorites === '1' || params.favorites === 'true';
  const paramOpenFilters = params.openFilters === '1';

  const [supplierSourcingCategories, setSupplierSourcingCategories] = useState<MarketplaceCategory[]>([]);
  const [productGarmentCategories, setProductGarmentCategories] = useState<MarketplaceCategory[]>([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [categoriesError, setCategoriesError] = useState('');
  const [promotionalBanners, setPromotionalBanners] = useState<PromotionalBanner[]>([]);
  const [bannersLoading, setBannersLoading] = useState(true);
  const [trendingCollections, setTrendingCollections] = useState<TrendingCreatorItem[]>([]);
  const [trendingLoading, setTrendingLoading] = useState(true);
  const [trendingError, setTrendingError] = useState('');
  const [bannersError, setBannersError] = useState('');
  const [isScreenFocused, setIsScreenFocused] = useState(true);
  const [selectedCategorySlug, setSelectedCategorySlug] = useState(paramCategorySlug);
  const [favoritesOnly, setFavoritesOnly] = useState(paramFavoritesOnly);
  const [selectedCategoryLabel, setSelectedCategoryLabel] = useState(
    paramCategorySlug && paramCategorySlug !== 'all-categories' ? paramCategory : '',
  );

  const [items, setItems] = useState<Product[]>([]);
  const [total, setTotal] = useState(0);
  const [locations, setLocations] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMoreProducts, setHasMoreProducts] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState(paramSearch);
  const [searchSuggestions, setSearchSuggestions] = useState<string[]>([]);
  const [searchSuggestionsVisible, setSearchSuggestionsVisible] = useState(false);
  const suggestionRequestId = useRef(0);
  const searchPlaceholders = [
    'Denim',
    'Trims & Buttons',
    'Cargos',
    'Jackets',
    'Best Deals',
  ];
  const [placeholderIndex, setPlaceholderIndex] = useState(0);
  const placeholderTranslateY = useRef(new Animated.Value(-6)).current;
  const placeholderOpacity = useRef(new Animated.Value(0)).current;
  const [debouncedSearch, setDebouncedSearch] = useState(paramSearch);
  const [businessCategory, setBusinessCategory] = useState(paramBusinessCategory);
  const [subcategory, setSubcategory] = useState(paramCategory);
  const [gender, setGender] = useState('All');
  const [quickFilter, setQuickFilter] = useState<QuickFilter>('ALL');
  const [customizationOnly, setCustomizationOnly] = useState(paramCustomization);
  const [readyStockOnly, setReadyStockOnly] = useState(false);
  const [bulkPricingOnly, setBulkPricingOnly] = useState(paramHasPriceTiers);
  const [supplierProfileFilter, setSupplierProfileFilter] = useState(paramSupplierProfileId);
  const [rfqOpen, setRfqOpen] = useState(false);
  const [city, setCity] = useState('');
  const [moq, setMoq] = useState('');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [supplierType, setSupplierType] = useState('');
  const [material, setMaterial] = useState('');
  const [sizeFilter, setSizeFilter] = useState('');
  const [gsmFilter, setGsmFilter] = useState('');
  const [finishFilter, setFinishFilter] = useState('');
  const [brandFilter, setBrandFilter] = useState('');
  const [minReviewRating, setMinReviewRating] = useState('');
  const [minDiscount, setMinDiscount] = useState('');
  const [tagFilter, setTagFilter] = useState('');
  const [activeFilterTab, setActiveFilterTab] = useState('Price');
  const [categoryFilterSearch, setCategoryFilterSearch] = useState('');
  const [filterOpen, setFilterOpen] = useState(false);
  const filterSnapshotRef = useRef<any>(null);
  const [sortOpen, setSortOpen] = useState(false);
  const [favoriteIds, setFavoriteIds] = useState<string[]>([]);
  // Prevent an older, slower API response from overwriting the latest category/filter results.
  const productsRequestId = useRef(0);
  const productsPageRef = useRef(1);
  // A fresh feed seed gives each app session/device a different recommended product window.
  const feedSeedRef = useRef(`${Date.now()}-${Math.random().toString(36).slice(2, 12)}`);

  useEffect(() => {
    if (paramCategorySlug) {
      setSelectedCategorySlug(paramCategorySlug);
      if (paramCategorySlug === 'all-categories') {
        setSelectedCategoryLabel('');
        setBusinessCategory('');
        setSubcategory('');
      } else {
        setSelectedCategoryLabel(paramCategory || paramCategorySlug);
        setSubcategory('');
        const businessMap: Record<string, string> = {
          garments: 'Garments',
          fabrics: 'Fabrics',
          trims: 'Trims',
          sampling: 'Sampling',
        };
        setBusinessCategory(businessMap[paramCategorySlug] || '');
      }
      return;
    }
    if (paramBusinessCategory) setBusinessCategory(paramBusinessCategory);
  }, [paramCategorySlug, paramCategory, paramBusinessCategory]);

  useEffect(() => {
    if (!paramCategorySlug && paramCategory) setSubcategory(paramCategory);
  }, [paramCategory, paramCategorySlug]);

  useEffect(() => {
    if (paramSearch) {
      setSearch(paramSearch);
      setDebouncedSearch(paramSearch);
    }
  }, [paramSearch]);

  useEffect(() => {
    setCustomizationOnly(paramCustomization);
  }, [paramCustomization]);

  useEffect(() => {
    setBulkPricingOnly(paramHasPriceTiers);
  }, [paramHasPriceTiers]);

  useEffect(() => {
    setSupplierProfileFilter(paramSupplierProfileId);
  }, [paramSupplierProfileId]);

  useEffect(() => {
    if (paramSort && ['NEWEST', 'LOW_MOQ', 'POPULAR', 'PRICE_LOW', 'PRICE_HIGH'].includes(paramSort)) {
      setQuickFilter(paramSort as QuickFilter);
    }
  }, [paramSort]);

  useEffect(() => {
    if (paramGender && ['Men', 'Women', 'Kids', 'Unisex'].includes(paramGender)) {
      setGender(paramGender);
    }
  }, [paramGender]);

  useEffect(() => {
    if (paramStockType === 'READY_STOCK') {
      setReadyStockOnly(true);
    }
  }, [paramStockType]);

  useEffect(() => {
    setFavoritesOnly(paramFavoritesOnly);
  }, [paramFavoritesOnly]);

  useEffect(() => {
    if (paramOpenFilters) setFilterOpen(true);
  }, [paramOpenFilters]);

  useFocusEffect(
    useCallback(() => {
      setIsScreenFocused(true);
      return () => setIsScreenFocused(false);
    }, []),
  );

  const loadTrendingCollections = useCallback(async () => {
    setTrendingLoading(true);
    setTrendingError('');
    try {
      const seed = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const collected: TrendingCreatorItem[] = [];
      const seen = new Set<string>();
      let page = 1;
      let hasMore = true;

      while (hasMore && page <= 10) {
        const result = await apiGet<{
          items?: TrendingCreatorItem[];
          hasMore?: boolean;
        }>(`/trendy-collections?page=${page}&limit=24&seed=${encodeURIComponent(seed)}`);
        const pageItems = Array.isArray(result?.items) ? result.items : [];
        for (const item of pageItems) {
          if (item?.id && !seen.has(item.id)) {
            seen.add(item.id);
            collected.push(item);
          }
        }
        hasMore = Boolean(result?.hasMore) && pageItems.length > 0;
        page += 1;
      }

      setTrendingCollections(collected);
    } catch (e) {
      setTrendingError(
        e instanceof Error ? e.message : 'Unable to load trending creators.',
      );
      setTrendingCollections([]);
    } finally {
      setTrendingLoading(false);
    }
  }, []);

  useEffect(() => { void loadTrendingCollections(); }, [loadTrendingCollections]);

  const loadPromotionalBanners = useCallback(async () => {
    setBannersLoading(true);
    setBannersError('');
    try {
      const result = await fetchPromotionalBanners();
      setPromotionalBanners(Array.isArray(result?.banners) ? result.banners : []);
    } catch (e) {
      setBannersError(
        e instanceof Error ? e.message : 'Unable to load promotional banners.',
      );
    } finally {
      setBannersLoading(false);
    }
  }, []);

  const loadMarketplaceCategories = useCallback(async () => {
    setCategoriesLoading(true);
    setCategoriesError('');
    try {
      const result = await fetchMarketplaceCategories();
      setSupplierSourcingCategories(
        Array.isArray(result?.supplierSourcing) ? result.supplierSourcing : [],
      );
      setProductGarmentCategories(
        Array.isArray(result?.productGarment) ? result.productGarment : [],
      );
    } catch (e) {
      setCategoriesError(
        e instanceof Error ? e.message : 'Unable to load marketplace categories.',
      );
    } finally {
      setCategoriesLoading(false);
    }
  }, []);

  const loadFavorites = useCallback(async () => {
    try {
      setFavoriteIds(await getWishlistIds(guestMode));
    } catch {
      // Keep the last known wishlist state when a refresh fails.
    }
  }, [guestMode]);

  useFocusEffect(
    useCallback(() => {
      void loadFavorites();
    }, [loadFavorites]),
  );

  const loadLocations = useCallback(async () => {
    try {
      const result = await apiGet<{ locations: string[] }>('/products/filters');
      setLocations(Array.isArray(result?.locations) ? result.locations : []);
    } catch {
      setLocations([]);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
    }, 280);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    const term = search.trim();
    const requestId = ++suggestionRequestId.current;
    if (term.length < 2) {
      setSearchSuggestions([]);
      setSearchSuggestionsVisible(false);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const result = await apiGet<{ suggestions: string[] }>(
          `/products/search-suggestions?q=${encodeURIComponent(term)}&limit=7`,
        );
        if (requestId !== suggestionRequestId.current) return;
        setSearchSuggestions(Array.isArray(result?.suggestions) ? result.suggestions : []);
        setSearchSuggestionsVisible(true);
      } catch {
        if (requestId === suggestionRequestId.current) {
          setSearchSuggestions([]);
          setSearchSuggestionsVisible(false);
        }
      }
    }, 180);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    if (search.length > 0) return;
    const timer = setInterval(() => {
      setPlaceholderIndex((current) => (current + 1) % searchPlaceholders.length);
    }, 3500);
    return () => clearInterval(timer);
  }, [search]);

  useEffect(() => {
    if (search.length > 0) return;
    placeholderTranslateY.setValue(12);
    placeholderOpacity.setValue(0);
    Animated.parallel([
      Animated.timing(placeholderTranslateY, {
        toValue: 0,
        duration: 480,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(placeholderOpacity, {
        toValue: 1,
        duration: 480,
        useNativeDriver: true,
      }),
    ]).start();
  }, [placeholderIndex, search, placeholderTranslateY, placeholderOpacity]);

  const loadProducts = useCallback(
    async (isRefresh = false, requestedPage = 1) => {
      const requestId = ++productsRequestId.current;
      if (requestedPage === 1) productsPageRef.current = 1;
      if (requestedPage > 1) setLoadingMore(true);
      else if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError('');
      try {
        const query = new URLSearchParams();
        if (debouncedSearch.trim()) query.set('q', debouncedSearch.trim());
        if (selectedCategorySlug && selectedCategorySlug !== 'all-categories') {
          query.set('categorySlug', selectedCategorySlug);
        }
        if (businessCategory) query.set('businessCategory', businessCategory);
        if (subcategory) {
          if (selectedCategorySlug && selectedCategorySlug !== 'all-categories') query.set('subcategory', subcategory);
          else query.set('category', subcategory);
        }
        if (gender !== 'All') query.set('gender', gender);
        if (city) query.set('city', city);
        if (moq) {
          const [min, max] = moq.split('-');
          query.set('minMoq', min.replace('+', ''));
          if (max) query.set('maxMoq', max);
        }
        if (minPrice) query.set('minPrice', minPrice);
        if (maxPrice) query.set('maxPrice', maxPrice);
        if (supplierType) query.set('supplierType', supplierType);
        if (material) query.set('material', material);
        if (sizeFilter) query.set('size', sizeFilter);
        if (gsmFilter) query.set('gsm', gsmFilter);
        if (finishFilter) query.set('finish', finishFilter);
        if (brandFilter.trim()) query.set('brand', brandFilter.trim());
        if (minReviewRating) query.set('minReviewRating', minReviewRating);
        if (minDiscount) query.set('minDiscount', minDiscount);
        if (tagFilter.trim()) query.set('tag', tagFilter.trim());

        if (quickFilter === 'NEWEST') query.set('sort', 'NEWEST');
        else if (quickFilter === 'LOW_MOQ') query.set('sort', 'LOW_MOQ');
        else if (quickFilter === 'POPULAR') query.set('sort', 'POPULAR');
        else if (quickFilter === 'PRICE_LOW') query.set('sort', 'PRICE_LOW');
        else if (quickFilter === 'PRICE_HIGH') query.set('sort', 'PRICE_HIGH');
        else query.set('sort', 'RECOMMENDED');

        if (customizationOnly) query.set('customization', 'true');
        if (readyStockOnly) query.set('stockType', 'READY_STOCK');
        if (bulkPricingOnly) query.set('hasPriceTiers', 'true');
        if (supplierProfileFilter) query.set('supplierProfileId', supplierProfileFilter);
        if (quickFilter === 'ALL') query.set('feedSeed', feedSeedRef.current);
        query.set('page', String(requestedPage));
        query.set('limit', '60');

        const result = await apiGet<{ items: Product[]; total: number }>(
          `/products?${query.toString()}`,
        );
        const fetched = Array.isArray(result?.items) ? result.items : [];
        const filtered = fetched.filter((item) => {
          if (businessCategory && item.businessCategory !== businessCategory) return false;
          if (customizationOnly && !supportsCustomization(item)) return false;
          if (readyStockOnly && !isReadyStockProduct(item)) return false;
          if (favoritesOnly && !favoriteIds.includes(item.id)) return false;
          return true;
        });
        const ordered = filtered;
        if (requestId !== productsRequestId.current) return;
        setItems(current => {
          if (requestedPage === 1) return ordered;
          const seen = new Set(current.map(product => product.id));
          return [...current, ...ordered.filter(product => !seen.has(product.id))];
        });
        setTotal(Number(result?.total) || 0);
        setHasMoreProducts(fetched.length === 60);
        productsPageRef.current = requestedPage;
      } catch (e) {
        if (requestId !== productsRequestId.current) return;
        setError(e instanceof Error ? e.message : 'Unable to load marketplace products.');
        if (requestedPage === 1) {
          setItems([]);
          setTotal(0);
          setHasMoreProducts(false);
        }
      } finally {
        if (requestId === productsRequestId.current) {
          if (requestedPage === 1) setLoading(false);
          setRefreshing(false);
          setLoadingMore(false);
        }
      }
    },
    [
      debouncedSearch,
      selectedCategorySlug,
      businessCategory,
      subcategory,
      gender,
      city,
      moq,
      minPrice,
      maxPrice,
      supplierType,
      material,
      sizeFilter,
      gsmFilter,
      finishFilter,
      brandFilter,
      minReviewRating,
      minDiscount,
      tagFilter,
      quickFilter,
      customizationOnly,
      readyStockOnly,
      bulkPricingOnly,
      supplierProfileFilter,
      favoritesOnly,
      favoriteIds,
    ],
  );

  useEffect(() => {
    void loadMarketplaceCategories();
    void loadPromotionalBanners();
    void loadLocations();
    void loadFavorites();
  }, [loadMarketplaceCategories, loadPromotionalBanners, loadLocations, loadFavorites, guestMode]);

  useEffect(() => {
    if (!filterOpen) void loadProducts();
  }, [loadProducts, filterOpen]);

  useRealtimeRefresh(
    () => {
      void loadMarketplaceCategories();
      void loadPromotionalBanners();
      void loadTrendingCollections();
      void loadProducts(true);
    },
    ['catalog:updated', 'catalog:moderated', 'supplier:updated'],
  );

  const toggleFavorite = useCallback(
    async (productId: string) => {
      let wasSaved = false;
      setFavoriteIds((current) => {
        wasSaved = current.includes(productId);
        return wasSaved ? current.filter((id) => id !== productId) : [...current, productId];
      });
      try {
        const updatedIds = await toggleWishlistProduct(productId, wasSaved, guestMode);
        setFavoriteIds(updatedIds);
      } catch (e) {
        setFavoriteIds((current) =>
          wasSaved ? [...current, productId] : current.filter((id) => id !== productId),
        );
        Alert.alert(
          'Wishlist unavailable',
          e instanceof Error ? e.message : 'Please try again.',
        );
      }
    },
    [guestMode],
  );

  const favoriteIdSet = useMemo(() => new Set(favoriteIds), [favoriteIds]);

  const handleOpenProduct = useCallback(
    (productId: string) => {
      router.push({
        pathname: '/buyer/product/[productId]',
        params: { productId, ...(guestMode ? { guest: '1' } : {}) },
      } as any);
    },
    [guestMode, router],
  );

  const handleToggleFavorite = useCallback(
    (productId: string) => {
      void toggleFavorite(productId);
    },
    [toggleFavorite],
  );

  const handleRequestQuote = useCallback(
    (product: Product) => {
      if (guestMode) {
        router.push('/login' as any);
        return;
      }
      const org = product.supplierProfile?.organization;
      router.push({
        pathname: '/buyer/post-rfq',
        params: {
          supplierName: org?.name || 'Supplier',
          supplierOrgId: org?.id,
          productId: product.id,
          productName: product.name,
          productCategory: product.businessCategory || '',
          productMaterial: product.material || '',
        },
      } as any);
    },
    [guestMode, router],
  );

  const chooseNearMe = async () => {
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== 'granted') {
        Alert.alert(
          'Location permission',
          'Allow location access or select a supplier city manually.',
        );
        return;
      }
      const position = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      const places = await Location.reverseGeocodeAsync({
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
      });
      const currentCity = places[0]?.city || places[0]?.district || places[0]?.subregion;
      if (!currentCity) throw new Error('Could not identify your city.');
      setCity(currentCity);
      setFilterOpen(false);
    } catch (e) {
      Alert.alert(
        'Location unavailable',
        e instanceof Error ? e.message : 'Select a city from the location list.',
      );
    }
  };

  const chooseImageSearch = () => {
    router.push({
      pathname: '/buyer/search',
      params: { tab: 'IMAGE', ...(guestMode ? { guest: '1' } : {}) },
    } as any);
  };

  const clearFilters = () => {
    setCategoryFilterSearch('');
    setActiveFilterTab('Category');
    setCity('');
    setMoq('');
    setMinPrice('');
    setMaxPrice('');
    setSupplierType('');
    setMaterial('');
    setSizeFilter('');
    setGsmFilter('');
    setFinishFilter('');
    setBrandFilter('');
    setMinReviewRating('');
    setMinDiscount('');
    setTagFilter('');
    setGender('All');
    setQuickFilter('ALL');
    setCustomizationOnly(false);
    setReadyStockOnly(false);
    setFavoritesOnly(false);
    setBulkPricingOnly(false);
    setSupplierProfileFilter('');
    setSearch('');
    setDebouncedSearch('');
    setBusinessCategory('');
    setSubcategory('');
    setSelectedCategorySlug('');
    setSelectedCategoryLabel('');
  };

  const clearCategoryFilters = useCallback(() => {
    setCategoryFilterSearch('');
    setCity('');
    setMoq('');
    setMinPrice('');
    setMaxPrice('');
    setSupplierType('');
    setMaterial('');
    setSizeFilter('');
    setGsmFilter('');
    setFinishFilter('');
    setBrandFilter('');
    setMinReviewRating('');
    setMinDiscount('');
    setTagFilter('');
    setGender('All');
    setSubcategory('');
    setCustomizationOnly(false);
    setReadyStockOnly(false);
    setBulkPricingOnly(false);
  }, []);

  const openCategoryFilters = (tab?: string) => {
    filterSnapshotRef.current = {
      city, moq, minPrice, maxPrice, supplierType, material, sizeFilter, gsmFilter,
      finishFilter, brandFilter, minReviewRating, minDiscount, tagFilter, gender, customizationOnly, readyStockOnly, bulkPricingOnly, subcategory,
    };
    setActiveFilterTab(tab || categoryFilterTabs[0] || 'Price');
    setFilterOpen(true);
  };

  const discardCategoryFilters = () => {
    const snapshot = filterSnapshotRef.current;
    if (snapshot) {
      setCity(snapshot.city);
      setMoq(snapshot.moq);
      setMinPrice(snapshot.minPrice);
      setMaxPrice(snapshot.maxPrice);
      setSupplierType(snapshot.supplierType);
      setMaterial(snapshot.material);
      setSizeFilter(snapshot.sizeFilter);
      setGsmFilter(snapshot.gsmFilter);
      setFinishFilter(snapshot.finishFilter);
      setBrandFilter(snapshot.brandFilter);
      setMinReviewRating(snapshot.minReviewRating);
      setMinDiscount(snapshot.minDiscount);
      setTagFilter(snapshot.tagFilter);
      setGender(snapshot.gender);
      setCustomizationOnly(snapshot.customizationOnly);
      setReadyStockOnly(snapshot.readyStockOnly);
      setBulkPricingOnly(snapshot.bulkPricingOnly);
      setSubcategory(snapshot.subcategory);
    }
    filterSnapshotRef.current = null;
    setFilterOpen(false);
  };

  const applyCategoryFilters = () => {
    const min = Number(minPrice);
    const max = Number(maxPrice);
    if (minPrice && maxPrice && min > max) {
      Alert.alert('Invalid price range', 'Minimum price cannot be greater than maximum price.');
      return;
    }
    filterSnapshotRef.current = null;
    setFilterOpen(false);
  };

  const handleSelectDualCategory = useCallback(
    (category: MarketplaceCategory) => {
      if (category.slug === 'all-categories' && !marketplaceListingMode) {
        router.push((guestMode ? '/buyer/categories?guest=1' : '/buyer/categories') as any);
        return;
      }

      if (!marketplaceListingMode) {
        router.push({
          pathname: '/buyer/products',
          params: {
            categorySlug: category.slug,
            category: category.name,
            categoryGroup: category.categoryGroup,
            ...(guestMode ? { guest: '1' } : {}),
          },
        } as any);
        return;
      }

      if (category.slug === 'all-categories') {
        clearFilters();
        setSelectedCategorySlug('all-categories');
        setSelectedCategoryLabel('');
        router.setParams({
          categorySlug: 'all-categories',
          category: category.name,
          categoryGroup: category.categoryGroup,
        } as any);
        return;
      }

      const isTogglingOff = selectedCategorySlug === category.slug;
      if (isTogglingOff) {
        clearCategoryFilters();
        setSelectedCategorySlug('all-categories');
        setSelectedCategoryLabel('');
        setBusinessCategory('');
        setSubcategory('');
        router.setParams({
          categorySlug: 'all-categories',
          category: 'All Categories',
          categoryGroup: 'SUPPLIER_SOURCING',
        } as any);
        return;
      }

      setSelectedCategorySlug(category.slug);
      setSelectedCategoryLabel(category.name);
      setSubcategory('');
      setSearch('');
      setDebouncedSearch('');
      setGender('All');
      setCity('');
      setMoq('');
      setMinPrice('');
      setMaxPrice('');
      setSupplierType('');
      setMaterial('');
      setSizeFilter('');
      setGsmFilter('');
      setFinishFilter('');
      setBrandFilter('');
      setMinReviewRating('');
      setMinDiscount('');
      setTagFilter('');
      setQuickFilter('ALL');
      if (category.filterType === 'BUSINESS_CATEGORY' && category.filterValue) {
        setBusinessCategory(category.filterValue);
      } else {
        setBusinessCategory('');
      }

      router.setParams({
        categorySlug: category.slug,
        category: category.name,
        categoryGroup: category.categoryGroup,
      } as any);
    },
    [marketplaceListingMode, router, guestMode, selectedCategorySlug, clearCategoryFilters],
  );

  const handlePressBanner = useCallback(
    (banner: PromotionalBanner) => {
      const destination = banner.ctaDestination || '/buyer/products';
      const bannerParams: Record<string, string> = {
        ...(banner.ctaParams || {}),
        ...(guestMode ? { guest: '1' } : {}),
      };

      if (!marketplaceListingMode || destination !== '/buyer/products') {
        router.push({
          pathname: destination as any,
          params: bannerParams,
        } as any);
        return;
      }

      if (bannerParams.categorySlug) {
        setSelectedCategorySlug(bannerParams.categorySlug);
        setSelectedCategoryLabel(
          bannerParams.categorySlug === 'all-categories'
            ? ''
            : bannerParams.category || banner.title,
        );
        const businessMap: Record<string, string> = {
          garments: 'Garments',
          fabrics: 'Fabrics',
          trims: 'Trims',
          sampling: 'Sampling',
        };
        setBusinessCategory(businessMap[bannerParams.categorySlug] || '');
      } else {
        setSelectedCategorySlug('');
        setSelectedCategoryLabel('');
        setBusinessCategory('');
      }
      if (bannerParams.sort && ['NEWEST', 'LOW_MOQ', 'POPULAR', 'SALE'].includes(bannerParams.sort)) {
        setQuickFilter(bannerParams.sort as QuickFilter);
      } else {
        setQuickFilter('ALL');
      }
      setSubcategory('');
      router.setParams(bannerParams as any);
    },
    [marketplaceListingMode, router, guestMode],
  );

  const hasCategoryOrFilter = Boolean(
    city ||
      moq ||
      minPrice ||
      maxPrice ||
      sizeFilter ||
      gsmFilter ||
      finishFilter ||
      brandFilter ||
      minReviewRating ||
      minDiscount ||
      tagFilter ||
      supplierType ||
      subcategory ||
      debouncedSearch.trim() ||
      supplierProfileFilter ||
      (selectedCategorySlug && selectedCategorySlug !== 'all-categories') ||
      gender !== 'All',
  );
  const hasAdvancedFilters = Boolean(
    hasCategoryOrFilter || customizationOnly || readyStockOnly || bulkPricingOnly,
  );
  const isGarmentCategory = businessCategory === 'Garments' || GARMENT_CATEGORY_SLUGS.includes(selectedCategorySlug);
  const isFabricCategory = businessCategory === 'Fabrics' || FABRIC_CATEGORY_SLUGS.includes(selectedCategorySlug);
  const isTrimCategory = businessCategory === 'Trims' || TRIM_CATEGORY_SLUGS.includes(selectedCategorySlug);
  const modalSubcategories = useMemo(() => {
    const filterCategory = businessCategory || (isGarmentCategory ? 'Garments' : isFabricCategory ? 'Fabrics' : isTrimCategory ? 'Trims' : '');
    return filterCategory ? SUBCATEGORY_OPTIONS[filterCategory] || [] : POPULAR_SUBCATEGORIES;
  }, [businessCategory, isGarmentCategory, isFabricCategory, isTrimCategory]);
  const activeCategoryTitle = useMemo(() => {
    if (selectedCategoryLabel) return selectedCategoryLabel;
    const labels: Record<string, string> = {
      garments: 'Garments', fabrics: 'Fabrics', trims: 'Trims', sampling: 'Sampling',
      'mens-wear': "Men's Wear", 'womens-wear': "Women's Wear", 'kids-wear': 'Kids Wear',
      't-shirts': 'T-Shirts', shirts: 'Shirts', 'hoodies-and-sweatshirts': 'Hoodies & Sweatshirts',
      'jackets-and-coats': 'Jackets & Coats', 'jeans-and-denim-wear': 'Jeans & Denim Wear',
      'dresses-and-kurtis': 'Dresses & Kurtis', 'sportswear-and-activewear': 'Sportswear & Activewear',
      'uniforms-and-workwear': 'Uniforms & Workwear', 'innerwear-and-loungewear': 'Innerwear & Loungewear',
      'ethnic-wear': 'Ethnic Wear', 'casual-wear': 'Casual Wear', 'formal-wear': 'Formal Wear',
      'winter-wear': 'Winter Wear', nightwear: 'Nightwear', 'baby-clothing': 'Baby Clothing',
      denim: 'Denim', 'knitted-fabrics': 'Knitted Fabrics', 'woven-fabrics': 'Woven Fabrics',
      'labels-and-tags': 'Labels & Tags', 'buttons-and-zippers': 'Buttons & Zippers',
      'laces-and-ribbons': 'Laces & Ribbons',
    };
    return labels[selectedCategorySlug] || selectedCategorySlug.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
  }, [selectedCategoryLabel, selectedCategorySlug]);
  const categoryFilterTabs = useMemo(() => {
    const common = ['Price', 'Rating', 'Brand', 'Category', 'Discount', 'Tags', 'MOQ', 'Supplier', 'Location', 'Customization'];
    if (isGarmentCategory) {
      return ['Price', 'Rating', 'Brand', 'Category', 'Discount', 'Gender', 'Size', 'Tags', 'MOQ', 'Supplier', 'Location', 'Customization'];
    }
    if (isFabricCategory) {
      return ['Price', 'Rating', 'Brand', 'Category', 'Discount', 'Material', 'GSM', 'Tags', 'MOQ', 'Supplier', 'Location', 'Customization'];
    }
    if (isTrimCategory) {
      return ['Price', 'Rating', 'Brand', 'Category', 'Discount', 'Material', 'Size', 'Finish', 'Tags', 'MOQ', 'Supplier', 'Location', 'Customization'];
    }
    if (businessCategory === 'Sampling') return ['Price', 'Rating', 'Brand', 'Category', 'Discount', 'Tags', 'MOQ', 'Supplier', 'Location'];
    return common;
  }, [businessCategory, selectedCategorySlug]);

  const categories = useMemo(
    () =>
      [
        { name: 'Garments' },
        { name: 'Fabrics' },
        { name: 'Trims' },
        { name: 'Sampling' },
      ] as const,
    [],
  );

  const selectBusinessCategory = (category: string) => {
    // Toggle off when tapping the active category; otherwise start a fresh
    // category browse without stale search, subcategory, or advanced filters.
    const nextCategory = businessCategory === category ? '' : category;
    setBusinessCategory(nextCategory);
    setSubcategory('');
    setSelectedCategorySlug(nextCategory ? nextCategory.toLowerCase() : '');
    setSelectedCategoryLabel(nextCategory);
    setSearch('');
    setDebouncedSearch('');
    setGender('All');
    setCity('');
    setMoq('');
    setMinPrice('');
    setMaxPrice('');
    setSupplierType('');
    setQuickFilter('ALL');
  };

  const renderProduct = useCallback(
    ({ item: product }: { item: Product }) => (
      <MemoMarketplaceProductCard
        product={product}
        isSaved={favoriteIdSet.has(product.id)}
        customizationOnly={customizationOnly}
        onOpenProduct={handleOpenProduct}
        onToggleFavorite={handleToggleFavorite}
        onRequestQuote={handleRequestQuote}
      />
    ),
    [
      customizationOnly,
      favoriteIdSet,
      handleOpenProduct,
      handleRequestQuote,
      handleToggleFavorite,
    ],
  );

  const keyExtractorProduct = useCallback((product: Product) => product.id, []);

  const handleRefreshFeed = useCallback(() => {
    feedSeedRef.current = `${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
    void loadProducts(true);
  }, [loadProducts]);

  const handleEndReached = useCallback(() => {
    if (hasMoreProducts && !loadingMore && !loading) {
      void loadProducts(false, productsPageRef.current + 1);
    }
  }, [hasMoreProducts, loadProducts, loading, loadingMore]);

  return (
    <View style={styles.screen}>
      {selectedCategorySlug && selectedCategorySlug !== 'all-categories' ? (
        <View style={[styles.categoryListingHeader, { paddingTop: insets.top, minHeight: 58 + insets.top }]}>
          <Pressable onPress={() => router.canGoBack() ? router.back() : clearFilters()} style={styles.categoryBackButton} accessibilityRole="button" accessibilityLabel="Go back">
            <MaterialCommunityIcons name="arrow-left" size={25} color="#17181C" />
          </Pressable>
          <Text numberOfLines={1} style={styles.categoryListingTitle}>{activeCategoryTitle} Category</Text>
          <Pressable onPress={() => router.push({ pathname: '/buyer/search', params: guestMode ? { guest: '1' } : undefined } as any)} style={styles.categorySearchButton} accessibilityRole="button" accessibilityLabel="Search products">
            <MaterialCommunityIcons name="magnify" size={22} color="#17181C" />
          </Pressable>
        </View>
      ) : null}
      <FlatList
        style={{ flex: 1, minHeight: 0 }}
        data={loading || error ? [] : items}
        keyExtractor={keyExtractorProduct}
        renderItem={renderProduct}
        numColumns={2}
        columnWrapperStyle={styles.productGridRow}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        windowSize={7}
        initialNumToRender={6}
        maxToRenderPerBatch={6}
        updateCellsBatchingPeriod={50}
        removeClippedSubviews={Platform.OS === 'android'}
        onEndReached={handleEndReached}
        onEndReachedThreshold={0.45}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefreshFeed}
            tintColor={ui.accent}
            colors={[ui.accent]}
          />
        }
        ListHeaderComponent={
          <View style={styles.listHeaderWrap}>
        {!selectedCategorySlug || selectedCategorySlug === 'all-categories' ? (
        <View style={styles.searchActionsRow}>
          <View style={styles.searchBar}>
            <MaterialCommunityIcons name="magnify" size={21} color="#17181C" />
            <Pressable
              style={{ flex: 1, minWidth: 0, height: '100%', justifyContent: 'center' }}
              onPress={() =>
                router.push({
                  pathname: '/buyer/search',
                  params: guestMode ? { guest: '1' } : undefined,
                } as any)
              }
              accessibilityRole="button"
              accessibilityLabel="Open product, supplier and category search"
            >
              <Text style={[styles.searchInput, { color: search ? '#17181C' : '#6E685F' }]} numberOfLines={1}>
                {search || 'Search for products, suppliers, categories...'}
              </Text>
            </Pressable>
            {!!search && (
              <Pressable
                onPress={() => setSearch('')}
                accessibilityRole="button"
                accessibilityLabel="Clear search"
              >
                <MaterialCommunityIcons name="close-circle" size={18} color="#6E685F" />
              </Pressable>
            )}
          </View>
          <Pressable
            onPress={() => void chooseImageSearch()}
            style={styles.imageSearchButton}
            accessibilityRole="button"
            accessibilityLabel="Search using an image"
          >
            <MaterialCommunityIcons name="image-search-outline" size={23} color="#17181C" />
          </Pressable>
        </View>
        ) : null}

        {(!selectedCategorySlug || selectedCategorySlug === 'all-categories') && searchSuggestionsVisible && searchSuggestions.length > 0 ? (
          <View style={{ backgroundColor: '#FFFFFF', borderRadius: 12, borderWidth: 1, borderColor: '#E9DCCB', marginTop: -7, overflow: 'hidden' }}>
            {searchSuggestions.map((suggestion, index) => (
              <Pressable
                key={`${suggestion}-${index}`}
                onPress={() => {
                  setSearch(suggestion);
                  setSearchSuggestionsVisible(false);
                }}
                style={{ minHeight: 42, paddingHorizontal: 13, flexDirection: 'row', alignItems: 'center', gap: 10, borderBottomWidth: index === searchSuggestions.length - 1 ? 0 : 1, borderBottomColor: '#FDFCF8' }}
              >
                <MaterialCommunityIcons name="magnify" size={16} color="#6E685F" />
                <Text style={{ color: '#17181C', fontSize: 13, flex: 1 }}>{suggestion}</Text>
                <MaterialCommunityIcons name="arrow-up-left" size={15} color="#8F877D" />
              </Pressable>
            ))}
          </View>
        ) : null}

        {!selectedCategorySlug || selectedCategorySlug === 'all-categories' ? (
          <DualCategorySection
            supplierSourcing={supplierSourcingCategories}
            productGarment={productGarmentCategories}
            selectedSlug={selectedCategorySlug || 'all-categories'}
            loading={categoriesLoading}
            error={categoriesError}
            onSelectCategory={handleSelectDualCategory}
            onRetry={() => void loadMarketplaceCategories()}
          />
        ) : null}

        {selectedCategorySlug && selectedCategorySlug !== 'all-categories' ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categoryFilterBar}>
            <Pressable style={styles.categoryFilterChip} onPress={() => openCategoryFilters(categoryFilterTabs[0] || 'Price')}>
              <MaterialCommunityIcons name="tune-variant" size={15} color={ui.accent} />
              <Text style={styles.categoryFilterChipText}>Filters</Text>
            </Pressable>
            <Pressable style={styles.categoryFilterChip} onPress={() => setSortOpen(true)}>
              <MaterialCommunityIcons name="sort" size={15} color="#D68B0E" />
              <Text style={styles.categoryFilterChipText}>Sort By</Text>
              <MaterialCommunityIcons name="chevron-down" size={15} color="#3F3D39" />
            </Pressable>
            <Pressable style={styles.categoryFilterChip} onPress={() => openCategoryFilters('Price')}>
              <MaterialCommunityIcons name="currency-inr" size={15} color="#008F55" />
              <Text style={styles.categoryFilterChipText}>Price</Text>
              <MaterialCommunityIcons name="chevron-down" size={15} color="#3F3D39" />
            </Pressable>
            <Pressable style={styles.categoryFilterChip} onPress={() => openCategoryFilters('Rating')}>
              <MaterialCommunityIcons name="star" size={15} color="#E5A000" />
              <Text style={styles.categoryFilterChipText}>Rating</Text>
              <MaterialCommunityIcons name="chevron-down" size={15} color="#3F3D39" />
            </Pressable>
            {isGarmentCategory ? (
              <Pressable style={styles.categoryFilterChip} onPress={() => openCategoryFilters('Gender')}>
                <MaterialCommunityIcons name="gender-male-female" size={15} color="#D68B0E" />
                <Text style={styles.categoryFilterChipText}>Gender</Text>
                <MaterialCommunityIcons name="chevron-down" size={15} color="#3F3D39" />
              </Pressable>
            ) : null}
          </ScrollView>
        ) : null}

        {!marketplaceListingMode ||
        (!paramCategorySlug &&
          !paramSort &&
          !paramCampaign &&
          !paramCollection &&
          !paramSearch &&
          !paramCustomization &&
          !paramHasPriceTiers &&
          !paramSupplierProfileId) ? (
          <PromotionalCarousel
            banners={promotionalBanners}
            loading={bannersLoading}
            error={bannersError}
            isScreenActive={isScreenFocused}
            onPressBanner={handlePressBanner}
            onRetry={() => void loadPromotionalBanners()}
          />
        ) : null}

        {!paramCategorySlug && !paramSearch ? (
          <TrendingCreatorsSection
            creators={trendingCollections}
            loading={trendingLoading}
            error={trendingError}
            isScreenActive={isScreenFocused}
            resolveImageUrl={resolveImageUrl}
            onPressCreator={collection =>
              router.push({
                pathname: '/buyer/product/[productId]',
                params: { productId: collection.productId, ...(guestMode ? { guest: '1' } : {}) },
              } as any)
            }
            onPressViewAll={() => router.push((guestMode ? '/buyer/trendy-collections?guest=1' : '/buyer/trendy-collections') as any)}
            onRetry={() => void loadTrendingCollections()}
          />
        ) : null}

        {!paramCategorySlug && !paramSearch ? (
          <View style={styles.homeQuickFilters}>
            <Pressable style={styles.homeQuickFilterItem} onPress={() => setSortOpen(true)}>
              <MaterialCommunityIcons name="sort" size={17} color="#17181C" />
              <Text style={styles.homeQuickFilterText}>Sort</Text>
            </Pressable>
            <View style={styles.homeQuickFilterDivider} />
            <Pressable style={styles.homeQuickFilterItem} onPress={() => Alert.alert('Choose category', 'Browse products by category.', [
              { text: 'All Categories', onPress: () => { setBusinessCategory(''); setSubcategory(''); } },
              { text: 'Garments', onPress: () => setBusinessCategory('Garments') },
              { text: 'Fabrics', onPress: () => setBusinessCategory('Fabrics') },
              { text: 'Trims', onPress: () => setBusinessCategory('Trims') },
              { text: 'Sampling', onPress: () => setBusinessCategory('Sampling') },
              { text: 'Cancel', style: 'cancel' },
            ])}>
              <Text style={styles.homeQuickFilterText}>Category</Text>
              <MaterialCommunityIcons name="chevron-down" size={16} color="#17181C" />
            </Pressable>
            <View style={styles.homeQuickFilterDivider} />
            <Pressable style={styles.homeQuickFilterItem} onPress={() => Alert.alert('Choose gender', 'Filter garment products by gender.', [
              { text: 'All', onPress: () => setGender('All') },
              { text: 'Men', onPress: () => setGender('Men') },
              { text: 'Women', onPress: () => setGender('Women') },
              { text: 'Kids', onPress: () => setGender('Kids') },
              { text: 'Unisex', onPress: () => setGender('Unisex') },
              { text: 'Cancel', style: 'cancel' },
            ])}>
              <Text style={styles.homeQuickFilterText}>Gender</Text>
              <MaterialCommunityIcons name="chevron-down" size={16} color="#17181C" />
            </Pressable>
            <View style={styles.homeQuickFilterDivider} />
            <Pressable style={styles.homeQuickFilterItem} onPress={() => setFilterOpen(true)}>
              <MaterialCommunityIcons name="tune-variant" size={16} color="#17181C" />
              <Text style={styles.homeQuickFilterText}>Filters</Text>
            </Pressable>
          </View>
        ) : null}

        {hasAdvancedFilters ? (
          <View style={styles.activeFiltersRow}>
            {!!debouncedSearch.trim() && (
              <Pressable
                style={styles.activeFilterPill}
                onPress={() => {
                  setSearch('');
                  setDebouncedSearch('');
                }}
              >
                <Text style={styles.activeFilterText}>“{debouncedSearch.trim()}”</Text>
                <MaterialCommunityIcons name="close-circle" size={14} color={ui.accent} />
              </Pressable>
            )}
            {bulkPricingOnly && (
              <Pressable
                style={styles.activeFilterPill}
                onPress={() => setBulkPricingOnly(false)}
              >
                <Text style={styles.activeFilterText}>Bulk Order Pricing</Text>
                <MaterialCommunityIcons name="close-circle" size={14} color={ui.accent} />
              </Pressable>
            )}
            {!!supplierProfileFilter && (
              <Pressable
                style={styles.activeFilterPill}
                onPress={() => setSupplierProfileFilter('')}
              >
                <Text style={styles.activeFilterText}>Selected Supplier</Text>
                <MaterialCommunityIcons name="close-circle" size={14} color={ui.accent} />
              </Pressable>
            )}
            {customizationOnly && (
              <Pressable
                style={styles.activeFilterPill}
                onPress={() => setCustomizationOnly(false)}
              >
                <Text style={styles.activeFilterText}>Fast Customization</Text>
                <MaterialCommunityIcons name="close-circle" size={14} color={ui.accent} />
              </Pressable>
            )}
            {readyStockOnly && (
              <Pressable
                style={styles.activeFilterPill}
                onPress={() => setReadyStockOnly(false)}
              >
                <Text style={styles.activeFilterText}>Ready Stock</Text>
                <MaterialCommunityIcons name="close-circle" size={14} color={ui.accent} />
              </Pressable>
            )}
            {!!selectedCategorySlug && selectedCategorySlug !== 'all-categories' && (
              <Pressable
                style={styles.activeFilterPill}
                onPress={() => {
                  setSelectedCategorySlug('');
                  setSelectedCategoryLabel('');
                  setBusinessCategory('');
                }}
              >
                <Text style={styles.activeFilterText}>
                  {selectedCategoryLabel || selectedCategorySlug}
                </Text>
                <MaterialCommunityIcons name="close-circle" size={14} color={ui.accent} />
              </Pressable>
            )}
            {!!subcategory && (
              <Pressable
                style={styles.activeFilterPill}
                onPress={() => setSubcategory('')}
              >
                <Text style={styles.activeFilterText}>{subcategory}</Text>
                <MaterialCommunityIcons name="close-circle" size={14} color={ui.accent} />
              </Pressable>
            )}
            {!!city && (
              <Pressable style={styles.activeFilterPill} onPress={() => setCity('')}>
                <Text style={styles.activeFilterText}>{city}</Text>
                <MaterialCommunityIcons name="close-circle" size={14} color={ui.accent} />
              </Pressable>
            )}
            {!!moq && (
              <Pressable style={styles.activeFilterPill} onPress={() => setMoq('')}>
                <Text style={styles.activeFilterText}>MOQ {moq}</Text>
                <MaterialCommunityIcons name="close-circle" size={14} color={ui.accent} />
              </Pressable>
            )}
            {(!!minPrice || !!maxPrice) && (
              <Pressable
                style={styles.activeFilterPill}
                onPress={() => {
                  setMinPrice('');
                  setMaxPrice('');
                }}
              >
                <Text style={styles.activeFilterText}>
                  ₹{minPrice || '0'}–{maxPrice || '∞'}
                </Text>
                <MaterialCommunityIcons name="close-circle" size={14} color={ui.accent} />
              </Pressable>
            )}
            {!!supplierType && (
              <Pressable style={styles.activeFilterPill} onPress={() => setSupplierType('')}>
                <Text style={styles.activeFilterText}>{supplierType}</Text>
                <MaterialCommunityIcons name="close-circle" size={14} color={ui.accent} />
              </Pressable>
            )}
            {!!brandFilter && (
              <Pressable style={styles.activeFilterPill} onPress={() => setBrandFilter('')}>
                <Text style={styles.activeFilterText}>Brand: {brandFilter}</Text>
                <MaterialCommunityIcons name="close-circle" size={14} color={ui.accent} />
              </Pressable>
            )}
            {!!minReviewRating && (
              <Pressable style={styles.activeFilterPill} onPress={() => setMinReviewRating('')}>
                <Text style={styles.activeFilterText}>{minReviewRating}★+ reviews</Text>
                <MaterialCommunityIcons name="close-circle" size={14} color={ui.accent} />
              </Pressable>
            )}
            {!!minDiscount && (
              <Pressable style={styles.activeFilterPill} onPress={() => setMinDiscount('')}>
                <Text style={styles.activeFilterText}>{minDiscount}%+ discount</Text>
                <MaterialCommunityIcons name="close-circle" size={14} color={ui.accent} />
              </Pressable>
            )}
            {!!tagFilter && (
              <Pressable style={styles.activeFilterPill} onPress={() => setTagFilter('')}>
                <Text style={styles.activeFilterText}>Tag: {tagFilter}</Text>
                <MaterialCommunityIcons name="close-circle" size={14} color={ui.accent} />
              </Pressable>
            )}
            <Pressable style={styles.clearAllInline} onPress={selectedCategorySlug && selectedCategorySlug !== 'all-categories' ? clearCategoryFilters : clearFilters}>
              <Text style={styles.clearAllInlineText}>Reset all</Text>
            </Pressable>
          </View>
        ) : null}
          </View>
        }
        ListEmptyComponent={
          loading ? (
            <ProductGridSkeleton count={6} />
          ) : error ? (
            <View style={styles.state}>
              <MaterialCommunityIcons name="cloud-alert-outline" size={32} color="#8F877D" />
              <Text style={styles.stateTitle}>Couldn't load products</Text>
              <Text style={styles.stateText}>{error}</Text>
              <Pressable onPress={() => void loadProducts()}>
                <Text style={styles.retry}>Try again</Text>
              </Pressable>
            </View>
          ) : (
            <View style={styles.state}>
              <MaterialCommunityIcons name="package-variant" size={36} color="#8F877D" />
              <Text style={styles.stateTitle}>
                {customizationOnly && readyStockOnly
                  ? 'No customizable ready-stock products found'
                  : customizationOnly
                    ? 'No customizable products found'
                    : readyStockOnly
                      ? 'No ready stock products found'
                      : businessCategory
                        ? `No ${businessCategory} products found`
                        : 'No products found'}
              </Text>
              <Text style={styles.stateText}>
                {customizationOnly || readyStockOnly || businessCategory
                  ? 'No approved products match your current filters.'
                  : 'Try another search or clear your filters.'}
              </Text>
              <Pressable onPress={clearFilters}>
                <Text style={styles.retry}>Clear filters</Text>
              </Pressable>
            </View>
          )
        }
        ListFooterComponent={
          !loading && !error && hasMoreProducts ? (
            <Pressable
              style={styles.loadMoreButton}
              onPress={() => {
                if (!loadingMore) void loadProducts(false, productsPageRef.current + 1);
              }}
              disabled={loadingMore}
            >
              {loadingMore ? (
                <ActivityIndicator size="small" color={ui.accent} />
              ) : (
                <Text style={styles.loadMoreText}>Load More Products</Text>
              )}
            </Pressable>
          ) : undefined
        }
      />

      <Modal
        visible={filterOpen}
        transparent={false}
        animationType="slide"
        onRequestClose={discardCategoryFilters}
      >
        <View style={styles.filterOverlay}>
          <View style={styles.filterSheet}>
            <View style={styles.sheetHeader}>
              <Pressable onPress={discardCategoryFilters} style={styles.filterBackButton}>
                <MaterialCommunityIcons name="arrow-left" size={24} color="#17181C" />
              </Pressable>
              <Text style={styles.sheetTitle}>Filters</Text>
              <Pressable onPress={clearCategoryFilters}>
                <Text style={styles.clearFiltersHeader}>Clear Filters</Text>
              </Pressable>
            </View>

            <View style={styles.advancedFilterBody}>
              <ScrollView style={styles.filterTabs} showsVerticalScrollIndicator={false}>
                {categoryFilterTabs.map((tab) => (
                  <Pressable key={tab} onPress={() => setActiveFilterTab(tab)}
                    style={[styles.filterTab, activeFilterTab === tab && styles.filterTabActive]}>
                    <Text style={[styles.filterTabText, activeFilterTab === tab && styles.filterTabTextActive]}>{tab}</Text>
                  </Pressable>
                ))}
              </ScrollView>
              <ScrollView style={styles.filterTabContent} showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingBottom: 14 }}>
                {activeFilterTab === 'Product Type' ? <>
                  <Text style={styles.filterSectionTitle}>Product Type</Text>
                  <View style={styles.wrapOptions}>
                    {['Garments', 'Fabrics', 'Trims', 'Sampling'].map(value => (
                      <Pressable key={value} onPress={() => { if (businessCategory !== value) setSubcategory(''); setBusinessCategory(businessCategory === value ? '' : value); }}
                        style={[styles.optionChip, businessCategory === value && styles.optionChipActive]}>
                        <Text style={[styles.optionText, businessCategory === value && styles.optionTextActive]}>{value}</Text>
                        {businessCategory === value ? <MaterialCommunityIcons name="check-circle" size={14} color={ui.accent} /> : null}
                      </Pressable>
                    ))}
                  </View>
                </> : null}
                {activeFilterTab === 'Category' ? <>
                  <Text style={styles.filterSectionTitle}>Category</Text>
                  <View style={styles.filterSearchBox}>
                    <MaterialCommunityIcons name="magnify" size={18} color="#6E685F" />
                    <TextInput value={categoryFilterSearch} onChangeText={setCategoryFilterSearch} placeholder="Search category" placeholderTextColor="#6E685F" style={styles.filterSearchInput} />
                    {!!categoryFilterSearch && <Pressable onPress={() => setCategoryFilterSearch('')}><MaterialCommunityIcons name="close-circle" size={17} color="#6E685F" /></Pressable>}
                  </View>
                  <ScrollView nestedScrollEnabled showsVerticalScrollIndicator={false} style={styles.categoryOptionsList}>
                    <Pressable onPress={() => setSubcategory('')} style={styles.filterCheckRow}>
                      <MaterialCommunityIcons name={!subcategory ? 'checkbox-marked' : 'checkbox-blank-outline'} size={21} color={!subcategory ? ui.accent : '#6E685F'} />
                      <Text style={styles.categoryOptionText}>All Categories</Text>
                    </Pressable>
                    {modalSubcategories.filter(label => label.toLowerCase().includes(categoryFilterSearch.trim().toLowerCase())).map(label => (
                      <Pressable key={label} onPress={() => setSubcategory(current => current === label ? '' : label)} style={styles.filterCheckRow}>
                        <MaterialCommunityIcons name={subcategory === label ? 'checkbox-marked' : 'checkbox-blank-outline'} size={21} color={subcategory === label ? ui.accent : '#6E685F'} />
                        <Text style={styles.categoryOptionText}>{label}</Text>
                      </Pressable>
                    ))}
                  </ScrollView>
                </> : null}
                {activeFilterTab === 'Rating' ? <>
                  <Text style={styles.filterSectionTitle}>Minimum Product Review Rating</Text>
                  <Text style={styles.filterHelpText}>Show products with at least one review at or above the selected rating.</Text>
                  <View style={styles.wrapOptions}>
                    {[
                      { label: 'Any rating', value: '' },
                      { label: '3★ & above', value: '3' },
                      { label: '4★ & above', value: '4' },
                      { label: '5★ only', value: '5' },
                    ].map(option => (
                      <Pressable key={option.label} onPress={() => setMinReviewRating(option.value)} style={[styles.optionChip, minReviewRating === option.value && styles.optionChipActive]}>
                        <Text style={[styles.optionText, minReviewRating === option.value && styles.optionTextActive]}>{option.label}</Text>
                      </Pressable>
                    ))}
                  </View>
                </> : null}
                {activeFilterTab === 'Brand' ? <>
                  <Text style={styles.filterSectionTitle}>Supplier / Brand</Text>
                  <TextInput value={brandFilter} onChangeText={setBrandFilter} placeholder="Search supplier or brand name" placeholderTextColor="#6E685F" style={styles.priceInput} />
                </> : null}
                {activeFilterTab === 'Tags' ? <>
                  <Text style={styles.filterSectionTitle}>Product Tags / Keywords</Text>
                  <TextInput value={tagFilter} onChangeText={setTagFilter} placeholder="Search tags, material or product keywords" placeholderTextColor="#6E685F" style={styles.priceInput} />
                </> : null}
                {activeFilterTab === 'Discount' ? <>
                  <Text style={styles.filterSectionTitle}>Minimum Active Discount</Text>
                  <View style={styles.wrapOptions}>
                    {[
                      { label: 'Any discount', value: '' },
                      { label: '10% & above', value: '10' },
                      { label: '20% & above', value: '20' },
                      { label: '30% & above', value: '30' },
                      { label: '50% & above', value: '50' },
                    ].map(option => (
                      <Pressable key={option.label} onPress={() => setMinDiscount(option.value)} style={[styles.optionChip, minDiscount === option.value && styles.optionChipActive]}>
                        <Text style={[styles.optionText, minDiscount === option.value && styles.optionTextActive]}>{option.label}</Text>
                      </Pressable>
                    ))}
                  </View>
                </> : null}
                {activeFilterTab === 'Size' ? <>
                  <Text style={styles.filterSectionTitle}>{isTrimCategory ? 'Trim Size' : 'Available Sizes'}</Text>
                  {isGarmentCategory ? (
                    <View style={styles.wrapOptions}>
                      {['XS', 'S', 'M', 'L', 'XL', '2XL', '3XL', '4XL'].map(value => (
                        <Pressable key={value} onPress={() => setSizeFilter(sizeFilter === value ? '' : value)} style={[styles.optionChip, sizeFilter === value && styles.optionChipActive]}>
                          <Text style={[styles.optionText, sizeFilter === value && styles.optionTextActive]}>{value}</Text>
                        </Pressable>
                      ))}
                    </View>
                  ) : (
                    <TextInput value={sizeFilter} onChangeText={setSizeFilter} placeholder="Enter trim size" placeholderTextColor="#6E685F" style={styles.priceInput} />
                  )}
                </> : null}
                {activeFilterTab === 'GSM' ? <>
                  <Text style={styles.filterSectionTitle}>Fabric GSM</Text>
                  <Text style={styles.filterHelpText}>Enter the exact GSM value to match product specifications.</Text>
                  <TextInput value={gsmFilter} onChangeText={value => setGsmFilter(value.replace(/[^0-9]/g, ''))} keyboardType="number-pad" placeholder="e.g. 180" placeholderTextColor="#6E685F" style={styles.priceInput} />
                </> : null}
                {activeFilterTab === 'Finish' ? <>
                  <Text style={styles.filterSectionTitle}>Finish / Color Finish</Text>
                  <View style={styles.wrapOptions}>
                    {['Matte', 'Glossy', 'Antique', 'Gold', 'Silver', 'Nickel', 'Black'].map(value => (
                      <Pressable key={value} onPress={() => setFinishFilter(finishFilter === value ? '' : value)} style={[styles.optionChip, finishFilter === value && styles.optionChipActive]}>
                        <Text style={[styles.optionText, finishFilter === value && styles.optionTextActive]}>{value}</Text>
                      </Pressable>
                    ))}
                  </View>
                </> : null}
                {activeFilterTab === 'Gender' ? <>
                  <Text style={styles.filterSectionTitle}>Gender</Text>
                  <ScrollView nestedScrollEnabled showsVerticalScrollIndicator={false} style={styles.categoryOptionsList}>
                    {['All', 'Men', 'Women', 'Girls', 'Boys', 'Unisex'].map(value => (
                      <Pressable key={value} onPress={() => setGender(value)} style={styles.filterCheckRow}>
                        <MaterialCommunityIcons name={gender === value ? 'checkbox-marked' : 'checkbox-blank-outline'} size={21} color={gender === value ? ui.accent : '#6E685F'} />
                        <Text style={styles.categoryOptionText}>{value}</Text>
                      </Pressable>
                    ))}
                  </ScrollView>
                </> : null}
                {activeFilterTab === 'MOQ' ? <>
                  <Text style={styles.filterSectionTitle}>MOQ (Minimum Order Quantity)</Text>
                  <View style={styles.moqRangeInputs}>
                    <View style={styles.moqInputWrap}><Text style={styles.filterHelpText}>Minimum Qty</Text><TextInput value={moq.split('-')[0] || ''} onChangeText={v => setMoq(v ? `${v}-${moq.split('-')[1] || ''}` : '')} keyboardType="number-pad" placeholder="e.g. 100" style={styles.priceInput} /></View>
                    <View style={styles.moqInputWrap}><Text style={styles.filterHelpText}>Maximum Qty</Text><TextInput value={moq.includes('-') ? moq.split('-')[1] : ''} onChangeText={v => setMoq(v ? `${moq.split('-')[0] || '1'}-${v}` : (moq.split('-')[0] || ''))} keyboardType="number-pad" placeholder="e.g. 5000" style={styles.priceInput} /></View>
                  </View>
                  <Text style={styles.filterHelpText}>Quick select</Text>
                  <View style={styles.filterCheckboxList}>
                    {['', '1-100', '101-500', '501-1000', '1001-5000', '5001-10000', '10000+'].map(value => (
                      <Pressable key={value || 'any'} onPress={() => setMoq(value)} style={styles.filterCheckRow}>
                        <MaterialCommunityIcons name={moq === value ? 'checkbox-marked' : 'checkbox-blank-outline'} size={21} color={moq === value ? ui.accent : '#6E685F'} />
                        <Text style={styles.categoryOptionText}>{value || 'Any MOQ'}</Text>
                      </Pressable>
                    ))}
                  </View>
                </> : null}
                {activeFilterTab === 'Price' ? <>
                  <Text style={styles.filterSectionTitle}>Price Range (Per {isFabricCategory ? 'Meter / Roll' : isTrimCategory ? 'Unit / Pack' : 'Piece'})</Text>
                  <Text style={styles.filterHelpText}>Filter products by their listed unit price.</Text>
                  <View style={styles.priceRangeLabels}>
                    <Text style={styles.priceFieldLabel}>Minimum price</Text>
                    <Text style={styles.priceFieldLabel}>Maximum price</Text>
                  </View>
                  <View style={styles.priceInputs}>
                    <TextInput keyboardType="numeric" value={minPrice} onChangeText={value => setMinPrice(value.replace(/[^0-9]/g, ''))} placeholder="e.g. ₹100" placeholderTextColor="#6E685F" style={styles.priceInput} />
                    <Text style={styles.toText}>to</Text>
                    <TextInput keyboardType="numeric" value={maxPrice} onChangeText={value => setMaxPrice(value.replace(/[^0-9]/g, ''))} placeholder="e.g. ₹2,000" placeholderTextColor="#6E685F" style={styles.priceInput} />
                  </View>
                  <Text style={styles.priceHint}>Enter your expected unit price.</Text>
                  <Text style={styles.priceQuickTitle}>Quick select</Text>
                  <View style={styles.filterCheckboxList}>
                    {[
                      { label: 'Under ₹100', min: '', max: '100' },
                      { label: '₹100 – ₹300', min: '100', max: '300' },
                      { label: '₹300 – ₹500', min: '300', max: '500' },
                      { label: '₹500 – ₹1,000', min: '500', max: '1000' },
                      { label: '₹1,000 – ₹2,000', min: '1000', max: '2000' },
                      { label: 'Above ₹2,000', min: '2000', max: '' },
                    ].map(option => {
                      const selected = minPrice === option.min && maxPrice === option.max;
                      return (
                        <Pressable key={option.label} onPress={() => { setMinPrice(option.min); setMaxPrice(option.max); }} style={styles.filterCheckRow}>
                          <MaterialCommunityIcons name={selected ? 'checkbox-marked' : 'checkbox-blank-outline'} size={21} color={selected ? ui.accent : '#6E685F'} />
                          <Text style={styles.categoryOptionText}>{option.label}</Text>
                        </Pressable>
                      );
                    })}
                  </View>
                  <View style={styles.priceInfoNote}>
                    <MaterialCommunityIcons name="information-outline" size={17} color="#5C5852" />
                    <Text style={styles.filterHelpText}>Prices are in INR (₹); units follow each product listing.</Text>
                  </View>
                </> : null}
                {activeFilterTab === 'Supplier' ? <>
                  <Text style={styles.filterSectionTitle}>Supplier Type</Text>
                  <View style={styles.filterCheckboxList}>
                    {['', 'Manufacturer', 'Garment', 'Fabric', 'Trims', 'Sampling'].map(value => (
                      <Pressable key={value || 'all'} onPress={() => setSupplierType(value)} style={styles.filterCheckRow}>
                        <MaterialCommunityIcons name={supplierType === value ? 'checkbox-marked' : 'checkbox-blank-outline'} size={21} color={supplierType === value ? ui.accent : '#6E685F'} />
                        <Text style={styles.categoryOptionText}>{value || 'All suppliers'}</Text>
                      </Pressable>
                    ))}
                  </View>
                </> : null}
                {activeFilterTab === 'Location' ? <>
                  <Text style={styles.filterSectionTitle}>Supplier Location</Text>
                  <TextInput value={city} onChangeText={setCity} placeholder="Search city (e.g. Noida, Surat, Delhi)" style={styles.priceInput} />
                  <View style={styles.wrapOptions}>
                    {locations.map(place => <Pressable key={place} onPress={() => setCity(place)} style={[styles.optionChip, city === place && styles.optionChipActive]}><Text style={[styles.optionText, city === place && styles.optionTextActive]}>{place}</Text></Pressable>)}
                  </View>
                  <Pressable onPress={chooseNearMe} style={styles.nearMe}><MaterialCommunityIcons name="crosshairs-gps" size={18} color={ui.accent} /><Text style={styles.nearMeText}>Use my location</Text></Pressable>
                </> : null}
                {activeFilterTab === 'Material' ? <>
                  <Text style={styles.filterSectionTitle}>{isTrimCategory ? 'Trim Material' : 'Fabric & Material'}</Text>
                  <View style={styles.filterCheckboxList}>
                    {(isTrimCategory
                      ? ['Metal', 'Brass', 'Zinc Alloy', 'Plastic', 'Nylon', 'Polyester', 'Cotton', 'Rubber']
                      : ['Cotton', 'Denim', 'Polyester', 'Linen', 'Silk', 'Rayon', 'Knitted', 'Woven', 'Fleece', 'Wool', 'Nylon', 'Blended']
                    ).map(value => (
                      <Pressable key={value} onPress={() => setMaterial(material === value ? '' : value)} style={styles.filterCheckRow}>
                        <MaterialCommunityIcons name={material === value ? 'checkbox-marked' : 'checkbox-blank-outline'} size={21} color={material === value ? ui.accent : '#6E685F'} />
                        <Text style={styles.categoryOptionText}>{value}</Text>
                      </Pressable>
                    ))}
                  </View>
                </> : null}
                {activeFilterTab === 'Customization' ? <>
                  <Text style={styles.filterSectionTitle}>Customization & Availability</Text>
                  {[
                    { label: 'Private Label / Own Brand', value: customizationOnly, change: () => setCustomizationOnly(v => !v) },
                    { label: 'Ready Stock Only', value: readyStockOnly, change: () => setReadyStockOnly(v => !v) },
                    { label: 'Bulk Pricing Available', value: bulkPricingOnly, change: () => setBulkPricingOnly(v => !v) },
                  ].map(item => <Pressable key={item.label} onPress={item.change} style={styles.filterCheckRow}>
                    <MaterialCommunityIcons name={item.value ? 'checkbox-marked' : 'checkbox-blank-outline'} size={21} color={item.value ? ui.accent : '#5C5852'} />
                    <Text style={styles.optionText}>{item.label}</Text>
                  </Pressable>)}
                </> : null}
                {activeFilterTab === 'Lead Time' ? <>
                  <Text style={styles.filterSectionTitle}>Production Lead Time</Text>
                  <View style={styles.filterUnavailable}>
                    <MaterialCommunityIcons name="information-outline" size={20} color="#6E685F" />
                    <Text style={styles.filterHelpText}>Lead-time filtering will be enabled once suppliers' product-level production lead times are stored in the catalog. We won't show misleading results using unrelated order milestone data.</Text>
                  </View>
                </> : null}
              </ScrollView>
            </View>

            <View style={styles.sheetActions}>
              <Pressable onPress={applyCategoryFilters} style={styles.applyButton}>
                <Text style={styles.applyText}>Apply Filters</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      <Modal
        visible={sortOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setSortOpen(false)}
      >
        <View style={styles.sortOverlay}>
          <Pressable style={styles.sortScrim} onPress={() => setSortOpen(false)} />
          <View style={styles.sortSheet}>
            <View style={styles.sortSheetHandle} />
            <View style={styles.sortSheetHeader}>
              <View style={styles.sortSheetTitleWrap}>
                <MaterialCommunityIcons name="sort" size={20} color="#17181C" />
                <Text style={styles.sortSheetTitle}>SORT</Text>
              </View>
              <Pressable onPress={() => setSortOpen(false)} hitSlop={12}>
                <MaterialCommunityIcons name="close" size={23} color="#17181C" />
              </Pressable>
            </View>
            {([
              { label: 'Recommended', value: 'ALL' as QuickFilter },
              { label: 'Newest', value: 'NEWEST' as QuickFilter },
              { label: 'Price: Low to High', value: 'PRICE_LOW' as QuickFilter },
              { label: 'Price: High to Low', value: 'PRICE_HIGH' as QuickFilter },
              { label: 'MOQ: Low to High', value: 'LOW_MOQ' as QuickFilter },
              { label: 'Most Popular', value: 'POPULAR' as QuickFilter },
            ]).map((option) => {
              const selected = quickFilter === option.value;
              return (
                <Pressable
                  key={option.value}
                  onPress={() => {
                    setQuickFilter(option.value);
                    setSortOpen(false);
                  }}
                  style={[styles.sortOption, selected && styles.sortOptionSelected]}
                >
                  <Text style={[styles.sortOptionText, selected && styles.sortOptionTextSelected]}>{option.label}</Text>
                  <MaterialCommunityIcons
                    name={selected ? 'radiobox-marked' : 'radiobox-blank'}
                    size={23}
                    color={selected ? ui.accent : '#6E685F'}
                  />
                </Pressable>
              );
            })}
          </View>
        </View>
      </Modal>

      {!guestMode ? (
        <CreateRfqModal
          visible={rfqOpen}
          productCategory={businessCategory || undefined}
          productName={subcategory || undefined}
          onClose={() => setRfqOpen(false)}
          onSuccess={() => {
            setRfqOpen(false);
            router.push({ pathname: '/buyer/[section]', params: { section: 'requests' } } as any);
          }}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#FDFCF8' },
  content: {
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 24,
    width: '100%',
    maxWidth: 900,
    alignSelf: 'center',
  },
  listHeaderWrap: {
    gap: 12,
    marginBottom: 12,
  },
  productGridRow: {
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  homeQuickFilters: { minHeight: 48, marginTop: 0, marginBottom: 1, backgroundColor: '#FFFFFF', borderTopWidth: 1, borderBottomWidth: 1, borderColor: '#E9DCCB', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', paddingHorizontal: 2 },
  homeQuickFilterItem: { flex: 1, minHeight: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, paddingHorizontal: 1 },
  homeQuickFilterText: { fontSize: 12, fontWeight: '600', color: '#17181C' },
  homeQuickFilterDivider: { width: 1, height: 22, backgroundColor: '#E9DCCB' },
  sortOverlay: { flex: 1, justifyContent: 'flex-end' },
  sortScrim: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.62)' },
  sortSheet: { backgroundColor: '#FFFFFF', borderTopLeftRadius: 18, borderTopRightRadius: 18, paddingHorizontal: 20, paddingTop: 10, paddingBottom: 26 },
  sortSheetHandle: { width: 38, height: 4, borderRadius: 3, backgroundColor: '#6E685F', alignSelf: 'center', marginBottom: 16 },
  sortSheetHeader: { minHeight: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: '#E9DCCB', marginBottom: 8 },
  sortSheetTitleWrap: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  sortSheetTitle: { fontSize: 16, fontWeight: '800', color: '#17181C', letterSpacing: 0.3 },
  sortOption: { minHeight: 49, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 10, borderBottomWidth: 1, borderBottomColor: '#E9DCCB' },
  sortOptionSelected: { backgroundColor: '#FDFCF8', borderRadius: 8, borderBottomColor: 'transparent', marginTop: 2, marginBottom: 2 },
  sortOptionText: { fontSize: 14, color: '#17181C', fontWeight: '500' },
  sortOptionTextSelected: { color: '#17181C', fontWeight: '700' },
  searchActionsRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchBar: {
    flex: 1,
    minWidth: 0,
    height: 44,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: ui.accent,
    backgroundColor: '#FFFFFF',
    paddingLeft: 14,
    paddingRight: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    shadowColor: '#17181C',
    shadowOpacity: 0.04,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    fontSize: 13.5,
    color: '#17181C',
    paddingVertical: 0,
    textAlignVertical: 'center',
  },
  animatedSearchPlaceholder: {
    position: 'absolute',
    left: 43,
    top: 12,
    right: 10,
    color: '#5C5852',
    fontSize: 13.5,
    lineHeight: 20,
  },
  imageSearchButton: {
    width: 38,
    height: 44,
    flexShrink: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shortcuts: {
    flexDirection: 'row',
    gap: 8,
  },
  shortcutCard: {
    flex: 1,
    minWidth: 0,
    minHeight: 84,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 4,
    borderWidth: 1,
    borderColor: '#E9DCCB',
    shadowColor: '#17181C',
    shadowOpacity: 0.06,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  shortcutCardActive: {
    borderColor: ui.accent,
    borderWidth: 1.5,
    backgroundColor: '#FDFCF8',
  },
  shortcutText: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '700',
    color: '#17181C',
    textAlign: 'center',
  },
  sectionHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 2,
  },
  categoryListingHeader: {
    minHeight: 58,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    gap: 12,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E9DCCB',
  },
  categoryBackButton: {
    width: 30,
    height: 42,
    alignItems: 'flex-start',
    justifyContent: 'center',
  },
  categoryListingTitle: {
    flex: 1,
    color: '#17181C',
    fontSize: 21,
    fontWeight: '700',
  },
  categorySearchButton: {
    width: 48,
    height: 48,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E9DCCB',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
  },
  categoryFilterBar: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 9,
    backgroundColor: '#FFFFFF',
  },
  categoryFilterChip: {
    minHeight: 42,
    paddingHorizontal: 13,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: '#E9DCCB',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
  },
  categoryFilterChipText: {
    fontSize: 13,
    color: '#17181C',
    fontWeight: '600',
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#17181C',
    letterSpacing: -0.3,
  },
  viewAll: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  viewAllText: {
    fontSize: 14,
    fontWeight: '700',
    color: ui.accent,
  },
  categoryGrid: {
    flexDirection: 'row',
    gap: 8,
  },
  categoryCard: {
    flex: 1,
    minWidth: 0,
    aspectRatio: 0.88,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E9DCCB',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 4,
    overflow: 'hidden',
    shadowColor: '#17181C',
    shadowOpacity: 0.06,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  categoryCardActive: {
    borderColor: ui.accent,
    borderWidth: 2.5,
    backgroundColor: '#FDFCF8',
    shadowColor: ui.accent,
    shadowOpacity: 0.24,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 5,
  },
  categoryImage: {
    width: '100%',
    height: '100%',
    borderRadius: 10,
  },
  quickFilters: {
    gap: 8,
    paddingVertical: 2,
  },
  quickChip: {
    height: 36,
    paddingHorizontal: 16,
    borderRadius: 18,
    backgroundColor: '#E9DCCB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickChipActive: {
    backgroundColor: '#FDFCF8',
    borderWidth: 1.5,
    borderColor: ui.accent,
  },
  quickChipSale: {
    backgroundColor: '#FCECEC',
  },
  quickChipSaleActive: {
    backgroundColor: '#FEE2E2',
    borderWidth: 1.5,
    borderColor: '#DC2626',
  },
  quickChipText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#17181C',
  },
  quickChipTextActive: {
    color: ui.accent,
  },
  quickChipSaleText: {
    color: '#DC2626',
  },
  activeFiltersRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  activeFilterPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
    backgroundColor: '#FDFCF8',
    borderWidth: 1,
    borderColor: '#F8E0C8',
  },
  activeFilterText: {
    fontSize: 11,
    fontWeight: '700',
    color: ui.accent,
  },
  clearAllInline: {
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  clearAllInlineText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#5C5852',
  },
  loadMoreButton: {
    minHeight: 44,
    marginTop: 14,
    marginBottom: 12,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: ui.accent,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
  },
  loadMoreText: {
    color: ui.accent,
    fontSize: 13,
    fontWeight: '800',
  },
  productGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 10,
  },
  productCard: {
    width: '48.6%',
    backgroundColor: 'transparent',
    overflow: 'visible',
  },
  productPhotoWrap: {
    position: 'relative',
    width: '100%',
    height: 168,
    backgroundColor: '#E9DCCB',
    borderRadius: 6,
    overflow: 'hidden',
  },
  productPhoto: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  productImage: {
    width: '100%',
    height: '100%',
  },
  noPhoto: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heartButton: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(255,255,255,0.96)',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000000',
    shadowOpacity: 0.1,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
    elevation: 2,
    zIndex: 2,
  },
  productInfo: {
    paddingHorizontal: 0,
    paddingTop: 8,
    paddingBottom: 4,
  },
  productName: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#17181C',
    letterSpacing: -0.2,
  },
  productMeta: {
    fontSize: 10.5,
    color: '#5C5852',
    marginTop: 2,
  },
  productPrice: {
    fontSize: 15.5,
    fontWeight: '900',
    color: '#17181C',
    marginTop: 5,
  },
  priceUnit: {
    fontSize: 12,
    fontWeight: '700',
    color: '#17181C',
  },
  productMoq: {
    fontSize: 10.5,
    fontWeight: '500',
    color: '#3F3D39',
    marginTop: 1,
  },
  supplierLocationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 4,
    marginTop: 7,
  },
  supplierLeft: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  supplierName: {
    fontSize: 10,
    fontWeight: '600',
    color: '#17181C',
    flexShrink: 1,
  },
  locationRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    maxWidth: '45%',
  },
  locationText: {
    fontSize: 9.5,
    color: '#3F3D39',
    flexShrink: 1,
  },
  cardHighlightBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 0,
    paddingVertical: 6,
    marginTop: 3,
  },
  cardHighlightBarAmber: {
    backgroundColor: 'transparent',
  },
  cardHighlightBarGreen: {
    backgroundColor: 'transparent',
  },
  cardHighlightLeft: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  cardHighlightText: {
    fontSize: 10.5,
    fontWeight: '700',
    flexShrink: 1,
  },
  cardHighlightTextAmber: {
    color: '#C2590A',
  },
  cardHighlightTextGreen: {
    color: '#008F55',
  },
  state: {
    minHeight: 190,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 22,
    gap: 9,
    borderWidth: 1,
    borderColor: '#E9DCCB',
  },
  stateTitle: {
    fontSize: 15,
    fontWeight: '900',
    color: '#17181C',
  },
  stateText: {
    fontSize: 12,
    color: '#6E685F',
    textAlign: 'center',
    lineHeight: 18,
  },
  retry: {
    fontSize: 13,
    color: ui.accent,
    fontWeight: '900',
  },
  filterOverlay: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  filterSheet: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    padding: 0,
    paddingTop: 28,
    paddingBottom: 22,
    overflow: 'hidden',
  },
  advancedFilterBody: { flex: 1, flexDirection: 'row', borderTopWidth: 1, borderTopColor: '#E9DCCB', borderBottomWidth: 1, borderBottomColor: '#E9DCCB' },
  filterTabs: { width: '29%', flexGrow: 0, flexShrink: 0, backgroundColor: '#FDFCF8', borderRightWidth: 1, borderRightColor: '#E9DCCB' },
  filterTab: { minHeight: 52, justifyContent: 'center', paddingHorizontal: 10, borderBottomWidth: 1, borderBottomColor: '#E9DCCB' },
  filterTabActive: { backgroundColor: '#FFFFFF', borderLeftWidth: 3, borderLeftColor: ui.accent, paddingLeft: 7 },
  filterTabText: { fontSize: 11, color: '#5C5852', fontWeight: '600' },
  filterTabTextActive: { color: ui.accent, fontWeight: '800' },
  filterTabContent: { flex: 1, minWidth: 0, paddingHorizontal: 13, paddingTop: 14 },
  filterSectionTitle: { fontSize: 15, fontWeight: '900', color: '#17181C', marginBottom: 2 },
  filterHelpText: { fontSize: 11, lineHeight: 16, color: '#5C5852' },
  filterSearchBox: { minHeight: 42, borderWidth: 1, borderColor: '#E9DCCB', borderRadius: 10, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4, marginBottom: 4 },
  filterSearchInput: { flex: 1, minWidth: 0, paddingVertical: 7, color: '#17181C', fontSize: 12 },
  categoryOptionsList: { flex: 1 },
  filterCheckboxList: { width: '100%' },
  categoryOptionText: { flex: 1, fontSize: 12, color: '#5C5852' },
  moqRangeInputs: { flexDirection: 'row', gap: 8 },
  moqInputWrap: { flex: 1, gap: 5 },
  filterCheckRow: { minHeight: 42, flexDirection: 'row', alignItems: 'center', gap: 9, borderBottomWidth: 1, borderBottomColor: '#E9DCCB' },
  filterUnavailable: { padding: 12, borderRadius: 10, backgroundColor: '#FDFCF8', flexDirection: 'row', gap: 8, alignItems: 'flex-start' }, 
  sheetHeader: {
    minHeight: 58,
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E9DCCB',
  },
  filterBackButton: {
    width: 30,
    height: 42,
    alignItems: 'flex-start',
    justifyContent: 'center',
  },
  sheetTitle: {
    flex: 1,
    fontSize: 21,
    fontWeight: '700',
    letterSpacing: -0.3,
    color: '#17181C',
  },
  clearFiltersHeader: {
    color: '#D88AA5',
    fontSize: 13,
    fontWeight: '700',
  },
  filterLabel: {
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.6,
    color: '#6E685F',
    marginTop: 3,
  },
  optionRow: {
    flexDirection: 'row',
    gap: 7,
    paddingVertical: 2,
  },
  optionChip: {
    borderWidth: 1,
    borderColor: '#E9DCCB',
    borderRadius: 18,
    paddingHorizontal: 11,
    paddingVertical: 8,
    backgroundColor: '#FFFFFF',
  },
  optionChipActive: {
    borderColor: ui.accent,
    backgroundColor: '#FDFCF8',
  },
  optionText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#3F3D39',
  },
  optionTextActive: {
    color: ui.accent,
  },
  nearMe: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingVertical: 5,
  },
  nearMeText: {
    fontSize: 11,
    color: ui.accent,
    fontWeight: '700',
  },
  wrapOptions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  priceRangeLabels: { flexDirection: 'row', justifyContent: 'space-between', gap: 10, marginTop: 7, marginBottom: -5 },
  priceFieldLabel: { flex: 1, fontSize: 11, fontWeight: '600', color: '#17181C' },
  priceHint: { fontSize: 11, color: '#5C5852', marginTop: -5 },
  priceQuickTitle: { fontSize: 14, fontWeight: '900', color: '#17181C', marginTop: 5, marginBottom: -3 },
  priceInfoNote: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 3 },
  priceInputs: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  priceInput: {
    flex: 1,
    height: 42,
    borderWidth: 1,
    borderColor: '#E9DCCB',
    borderRadius: 10,
    paddingHorizontal: 11,
    color: '#17181C',
  },
  toText: {
    fontSize: 12,
    color: '#6E685F',
  },
  sheetActions: {
    flexDirection: 'row',
    gap: 9,
    marginTop: 0,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 8,
    borderTopWidth: 1,
    borderTopColor: '#E9DCCB',
  },
  clearButton: {
    flex: 1,
    height: 45,
    borderWidth: 1,
    borderColor: ui.accent,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  clearText: {
    fontSize: 13,
    fontWeight: '900',
    color: ui.accent,
  },
  applyButton: {
    flex: 1,
    height: 45,
    backgroundColor: ui.accent,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  applyText: {
    fontSize: 13,
    fontWeight: '900',
    color: '#FFFFFF',
  },
});
