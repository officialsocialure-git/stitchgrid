import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  Easing,
  Image,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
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

type QuickFilter = 'ALL' | 'NEWEST' | 'POPULAR' | 'LOW_MOQ' | 'SALE';

const CATEGORY_ASSETS = {
  Garments: require('../../../../assets/categories/garments.png'),
  Fabrics: require('../../../../assets/categories/fabrics.png'),
  Trims: require('../../../../assets/categories/trims.png'),
  Sampling: require('../../../../assets/categories/sampling.png'),
} as const;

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

export default function BuyerProductMarketplaceScreen({
  guestMode = false,
  marketplaceListingMode = false,
}: {
  guestMode?: boolean;
  marketplaceListingMode?: boolean;
}) {
  const router = useRouter();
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
  const [filterOpen, setFilterOpen] = useState(false);
  const [favoriteIds, setFavoriteIds] = useState<string[]>([]);
  // Prevent an older, slower API response from overwriting the latest category/filter results.
  const productsRequestId = useRef(0);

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
    if (paramSort && ['NEWEST', 'LOW_MOQ', 'POPULAR', 'SALE'].includes(paramSort)) {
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
    async (isRefresh = false) => {
      const requestId = ++productsRequestId.current;
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError('');
      try {
        const query = new URLSearchParams();
        if (debouncedSearch.trim()) query.set('q', debouncedSearch.trim());
        if (selectedCategorySlug && selectedCategorySlug !== 'all-categories') {
          query.set('categorySlug', selectedCategorySlug);
        }
        if (businessCategory) query.set('businessCategory', businessCategory);
        if (subcategory && (!selectedCategorySlug || selectedCategorySlug === 'all-categories')) {
          query.set('category', subcategory);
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

        if (quickFilter === 'NEWEST') query.set('sort', 'NEWEST');
        else if (quickFilter === 'LOW_MOQ') query.set('sort', 'LOW_MOQ');
        else if (quickFilter === 'POPULAR') query.set('sort', 'POPULAR');
        else if (quickFilter === 'SALE') query.set('sort', 'PRICE_LOW');
        else query.set('sort', 'RECOMMENDED');

        if (customizationOnly) query.set('customization', 'true');
        if (readyStockOnly) query.set('stockType', 'READY_STOCK');
        if (bulkPricingOnly) query.set('hasPriceTiers', 'true');
        if (supplierProfileFilter) query.set('supplierProfileId', supplierProfileFilter);
        query.set('limit', '40');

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
        const ordered =
          quickFilter === 'SALE'
            ? [...filtered].sort((a, b) => {
                const aTier = (a.priceTiers?.length || 0) > 0 ? 0 : 1;
                const bTier = (b.priceTiers?.length || 0) > 0 ? 0 : 1;
                return aTier - bTier;
              })
            : filtered;
        if (requestId !== productsRequestId.current) return;
        setItems(ordered);
        setTotal(
          filtered.length !== fetched.length
            ? filtered.length
            : Number(result?.total) || 0,
        );
      } catch (e) {
        if (requestId !== productsRequestId.current) return;
        setError(e instanceof Error ? e.message : 'Unable to load marketplace products.');
        setItems([]);
        setTotal(0);
      } finally {
        if (requestId === productsRequestId.current) {
          setLoading(false);
          setRefreshing(false);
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
    void loadProducts();
  }, [loadProducts]);

  useRealtimeRefresh(
    () => {
      void loadMarketplaceCategories();
      void loadPromotionalBanners();
      void loadProducts(true);
    },
    ['catalog:updated', 'catalog:moderated', 'supplier:updated'],
  );

  const toggleFavorite = async (productId: string) => {
    const wasSaved = favoriteIds.includes(productId);
    setFavoriteIds((current) =>
      wasSaved ? current.filter((id) => id !== productId) : [...current, productId],
    );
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
  };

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
    setCity('');
    setMoq('');
    setMinPrice('');
    setMaxPrice('');
    setSupplierType('');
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
    [marketplaceListingMode, router, guestMode, selectedCategorySlug],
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
  const modalSubcategories = useMemo(
    () => (businessCategory ? SUBCATEGORY_OPTIONS[businessCategory] || [] : POPULAR_SUBCATEGORIES),
    [businessCategory],
  );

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

  const priceInfo = (product: Product) => {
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
  };

  const getHighlightBadge = (product: Product) => {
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
  };

  const renderProduct = (product: Product) => {
    const org = product.supplierProfile?.organization;
    const photo = product.imageUrl || product.images?.[0]?.imageUrl;
    const price = priceInfo(product);
    const isSaved = favoriteIds.includes(product.id);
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

    const highlight = getHighlightBadge(product);
    const locationLabel = [org?.city, org?.country || 'India'].filter(Boolean).join(', ');

    return (
      <View key={product.id} style={styles.productCard}>
        <View style={styles.productPhotoWrap}>
          <Pressable
            style={styles.productPhoto}
            onPress={() =>
              router.push({
                pathname: '/buyer/product/[productId]',
                params: { productId: product.id, ...(guestMode ? { guest: '1' } : {}) },
              } as any)
            }
          >
            {photo ? (
              <Image
                source={{ uri: resolveImageUrl(photo) }}
                style={styles.productImage}
                resizeMode="contain"
              />
            ) : (
              <View style={styles.noPhoto}>
                <MaterialCommunityIcons name="image-outline" size={34} color="#A3A3A3" />
              </View>
            )}
          </Pressable>
          <Pressable
            style={styles.heartButton}
            onPress={() => void toggleFavorite(product.id)}
            accessibilityRole="button"
            accessibilityLabel={isSaved ? 'Remove from wishlist' : 'Add to wishlist'}
            hitSlop={8}
          >
            <MaterialCommunityIcons
              name={isSaved ? 'heart' : 'heart-outline'}
              size={21}
              color={isSaved ? '#F43F5E' : '#374151'}
            />
          </Pressable>
        </View>

        <Pressable
          style={styles.productInfo}
          onPress={() =>
            router.push({
              pathname: '/buyer/product/[productId]',
              params: { productId: product.id, ...(guestMode ? { guest: '1' } : {}) },
            } as any)
          }
        >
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
              <MaterialCommunityIcons name="factory" size={12} color="#374151" />
              <Text numberOfLines={1} style={styles.supplierName}>
                {org?.name || 'Verified Supplier'}
              </Text>
              {org?.verificationStatus === 'APPROVED' ? (
                <MaterialCommunityIcons name="check-decagram" size={12.5} color={ui.accent} />
              ) : null}
            </View>
            {!!locationLabel && (
              <View style={styles.locationRight}>
                <MaterialCommunityIcons name="map-marker" size={11.5} color="#4B5563" />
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
            highlight.tone === 'green'
              ? styles.cardHighlightBarGreen
              : styles.cardHighlightBarAmber,
          ]}
          onPress={() => {
            if (guestMode) {
              router.push('/login' as any);
              return;
            }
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
          }}
        >
          <View style={styles.cardHighlightLeft}>
            <MaterialCommunityIcons
              name={highlight.icon}
              size={13.5}
              color={highlight.tone === 'green' ? '#16A34A' : '#F97316'}
            />
            <Text
              numberOfLines={1}
              style={[
                styles.cardHighlightText,
                highlight.tone === 'green'
                  ? styles.cardHighlightTextGreen
                  : styles.cardHighlightTextAmber,
              ]}
            >
              {highlight.label}
            </Text>
          </View>
          <MaterialCommunityIcons
            name="chevron-right"
            size={15}
            color={highlight.tone === 'green' ? '#16A34A' : '#C2590A'}
          />
        </Pressable>
      </View>
    );
  };

  return (
    <View style={styles.screen}>
      <ScrollView
        style={{ flex: 1, minHeight: 0 }}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void loadProducts(true)}
            tintColor={ui.accent}
            colors={[ui.accent]}
          />
        }
      >
        <View style={styles.searchActionsRow}>
          <View style={styles.searchBar}>
            <MaterialCommunityIcons name="magnify" size={21} color="#182332" />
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
              <Text style={[styles.searchInput, { color: search ? '#202536' : '#858092' }]} numberOfLines={1}>
                {search || 'Search for products, suppliers, categories...'}
              </Text>
            </Pressable>
            {!!search && (
              <Pressable
                onPress={() => setSearch('')}
                accessibilityRole="button"
                accessibilityLabel="Clear search"
              >
                <MaterialCommunityIcons name="close-circle" size={18} color="#8B90A0" />
              </Pressable>
            )}
          </View>
          <Pressable
            onPress={() => void chooseImageSearch()}
            style={styles.imageSearchButton}
            accessibilityRole="button"
            accessibilityLabel="Search using an image"
          >
            <MaterialCommunityIcons name="image-search-outline" size={23} color="#182332" />
          </Pressable>
        </View>

        {searchSuggestionsVisible && searchSuggestions.length > 0 ? (
          <View style={{ backgroundColor: '#FFFFFF', borderRadius: 12, borderWidth: 1, borderColor: '#E8E3F0', marginTop: -7, overflow: 'hidden' }}>
            {searchSuggestions.map((suggestion, index) => (
              <Pressable
                key={`${suggestion}-${index}`}
                onPress={() => {
                  setSearch(suggestion);
                  setSearchSuggestionsVisible(false);
                }}
                style={{ minHeight: 42, paddingHorizontal: 13, flexDirection: 'row', alignItems: 'center', gap: 10, borderBottomWidth: index === searchSuggestions.length - 1 ? 0 : 1, borderBottomColor: '#F0EDF5' }}
              >
                <MaterialCommunityIcons name="magnify" size={16} color="#858092" />
                <Text style={{ color: '#202536', fontSize: 13, flex: 1 }}>{suggestion}</Text>
                <MaterialCommunityIcons name="arrow-up-left" size={15} color="#A09AAA" />
              </Pressable>
            ))}
          </View>
        ) : null}

        <DualCategorySection
          supplierSourcing={supplierSourcingCategories}
          productGarment={productGarmentCategories}
          selectedSlug={selectedCategorySlug || 'all-categories'}
          loading={categoriesLoading}
          error={categoriesError}
          onSelectCategory={handleSelectDualCategory}
          onRetry={() => void loadMarketplaceCategories()}
        />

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
            <Pressable style={styles.clearAllInline} onPress={clearFilters}>
              <Text style={styles.clearAllInlineText}>Reset all</Text>
            </Pressable>
          </View>
        ) : null}

        {loading ? (
          <ProductGridSkeleton count={6} />
        ) : error ? (
          <View style={styles.state}>
            <MaterialCommunityIcons name="cloud-alert-outline" size={32} color="#9CA3AF" />
            <Text style={styles.stateTitle}>Couldn't load products</Text>
            <Text style={styles.stateText}>{error}</Text>
            <Pressable onPress={() => void loadProducts()}>
              <Text style={styles.retry}>Try again</Text>
            </Pressable>
          </View>
        ) : !items.length ? (
          <View style={styles.state}>
            <MaterialCommunityIcons name="package-variant" size={36} color="#A1A1AA" />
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
        ) : (
          <View style={styles.productGrid}>{items.map(renderProduct)}</View>
        )}
      </ScrollView>

      <Modal
        visible={filterOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setFilterOpen(false)}
      >
        <View style={styles.filterOverlay}>
          <Pressable style={styles.scrim} onPress={() => setFilterOpen(false)} />
          <View style={styles.filterSheet}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Filter Products</Text>
              <Pressable onPress={() => setFilterOpen(false)}>
                <MaterialCommunityIcons name="close" size={22} color="#202536" />
              </Pressable>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 11 }}>
              <Text style={styles.filterLabel}>CATEGORY</Text>
              <View style={styles.wrapOptions}>
                {['', 'Garments', 'Fabrics', 'Trims', 'Sampling'].map((value) => (
                  <Pressable
                    key={value || 'all'}
                    onPress={() => {
                      if (value !== businessCategory) setSubcategory('');
                      setBusinessCategory(value);
                    }}
                    style={[
                      styles.optionChip,
                      businessCategory === value && styles.optionChipActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.optionText,
                        businessCategory === value && styles.optionTextActive,
                      ]}
                    >
                      {value || 'All Categories'}
                    </Text>
                  </Pressable>
                ))}
              </View>

              <Text style={styles.filterLabel}>
                {businessCategory ? `${businessCategory.toUpperCase()} SUBCATEGORIES` : 'PRODUCT SUBCATEGORIES'}
              </Text>
              <View style={styles.wrapOptions}>
                <Pressable
                  onPress={() => setSubcategory('')}
                  style={[styles.optionChip, !subcategory && styles.optionChipActive]}
                >
                  <Text style={[styles.optionText, !subcategory && styles.optionTextActive]}>
                    {businessCategory ? `All ${businessCategory}` : 'All Subcategories'}
                  </Text>
                </Pressable>
                {modalSubcategories.map((itemLabel) => (
                  <Pressable
                    key={itemLabel}
                    onPress={() =>
                      setSubcategory((current) => (current === itemLabel ? '' : itemLabel))
                    }
                    style={[
                      styles.optionChip,
                      subcategory === itemLabel && styles.optionChipActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.optionText,
                        subcategory === itemLabel && styles.optionTextActive,
                      ]}
                    >
                      {itemLabel}
                    </Text>
                  </Pressable>
                ))}
              </View>

              <Text style={styles.filterLabel}>SOURCING & AVAILABILITY</Text>
              <View style={styles.wrapOptions}>
                <Pressable
                  onPress={() => setCustomizationOnly((current) => !current)}
                  style={[styles.optionChip, customizationOnly && styles.optionChipActive]}
                >
                  <Text style={[styles.optionText, customizationOnly && styles.optionTextActive]}>
                    Fast Customization
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => setReadyStockOnly((current) => !current)}
                  style={[styles.optionChip, readyStockOnly && styles.optionChipActive]}
                >
                  <Text style={[styles.optionText, readyStockOnly && styles.optionTextActive]}>
                    Ready Stock Only
                  </Text>
                </Pressable>
              </View>

              <Text style={styles.filterLabel}>SUPPLIER LOCATION</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.optionRow}
              >
                <Pressable
                  style={[styles.optionChip, !city && styles.optionChipActive]}
                  onPress={() => setCity('')}
                >
                  <Text style={[styles.optionText, !city && styles.optionTextActive]}>
                    All locations
                  </Text>
                </Pressable>
                {locations.map((place) => (
                  <Pressable
                    key={place}
                    style={[styles.optionChip, city === place && styles.optionChipActive]}
                    onPress={() => setCity(place)}
                  >
                    <Text style={[styles.optionText, city === place && styles.optionTextActive]}>
                      {place}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>
              <Pressable onPress={chooseNearMe} style={styles.nearMe}>
                <MaterialCommunityIcons name="crosshairs-gps" size={18} color={ui.accent} />
                <Text style={styles.nearMeText}>
                  Near Me (choose city manually if location is unavailable)
                </Text>
              </Pressable>

              <Text style={styles.filterLabel}>MINIMUM ORDER QUANTITY</Text>
              <View style={styles.wrapOptions}>
                {['', '10-30', '30-50', '50-100', '100-200', '200+', '500+', '1000+'].map(
                  (value) => (
                    <Pressable
                      key={value || 'all'}
                      onPress={() => setMoq(value)}
                      style={[styles.optionChip, moq === value && styles.optionChipActive]}
                    >
                      <Text
                        style={[styles.optionText, moq === value && styles.optionTextActive]}
                      >
                        {value || 'Any MOQ'}
                      </Text>
                    </Pressable>
                  ),
                )}
              </View>

              <Text style={styles.filterLabel}>PRICE RANGE (₹)</Text>
              <View style={styles.priceInputs}>
                <TextInput
                  keyboardType="numeric"
                  value={minPrice}
                  onChangeText={setMinPrice}
                  placeholder="Min price"
                  style={styles.priceInput}
                />
                <Text style={styles.toText}>to</Text>
                <TextInput
                  keyboardType="numeric"
                  value={maxPrice}
                  onChangeText={setMaxPrice}
                  placeholder="Max price"
                  style={styles.priceInput}
                />
              </View>

              <Text style={styles.filterLabel}>SUPPLIER TYPE</Text>
              <View style={styles.wrapOptions}>
                {['', 'Manufacturer', 'Garment', 'Fabric', 'Trims', 'Sampling'].map((value) => (
                  <Pressable
                    key={value || 'all'}
                    onPress={() => setSupplierType(value)}
                    style={[
                      styles.optionChip,
                      supplierType === value && styles.optionChipActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.optionText,
                        supplierType === value && styles.optionTextActive,
                      ]}
                    >
                      {value || 'All'}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </ScrollView>

            <View style={styles.sheetActions}>
              <Pressable onPress={clearFilters} style={styles.clearButton}>
                <Text style={styles.clearText}>Reset</Text>
              </Pressable>
              <Pressable onPress={() => setFilterOpen(false)} style={styles.applyButton}>
                <Text style={styles.applyText}>Show {total} Products</Text>
              </Pressable>
            </View>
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
  screen: { flex: 1, backgroundColor: '#F7F6FB' },
  content: {
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 24,
    gap: 12,
    width: '100%',
    maxWidth: 900,
    alignSelf: 'center',
  },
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
    shadowColor: '#2B1654',
    shadowOpacity: 0.04,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    fontSize: 13.5,
    color: '#182332',
    paddingVertical: 0,
    textAlignVertical: 'center',
  },
  animatedSearchPlaceholder: {
    position: 'absolute',
    left: 43,
    top: 12,
    right: 10,
    color: '#6E7787',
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
    borderColor: '#EDE9F6',
    shadowColor: '#2B1654',
    shadowOpacity: 0.06,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  shortcutCardActive: {
    borderColor: ui.accent,
    borderWidth: 1.5,
    backgroundColor: '#F6F0FF',
  },
  shortcutText: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '700',
    color: '#111827',
    textAlign: 'center',
  },
  sectionHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 2,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#111827',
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
    borderColor: '#ECE9F4',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 4,
    overflow: 'hidden',
    shadowColor: '#2B1654',
    shadowOpacity: 0.06,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  categoryCardActive: {
    borderColor: ui.accent,
    borderWidth: 2.5,
    backgroundColor: '#EFE6FF',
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
    backgroundColor: '#ECEEF3',
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickChipActive: {
    backgroundColor: '#F3EBFF',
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
    color: '#1F2937',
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
    backgroundColor: '#F2EAFF',
    borderWidth: 1,
    borderColor: '#DDD0FA',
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
    color: '#6B7280',
  },
  productGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 10,
  },
  productCard: {
    width: '48.6%',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#EAE6F2',
    overflow: 'hidden',
    shadowColor: '#2B1654',
    shadowOpacity: 0.06,
    shadowRadius: 7,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  productPhotoWrap: {
    position: 'relative',
    width: '100%',
    height: 168,
    backgroundColor: '#F4F0EB',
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
    paddingHorizontal: 10,
    paddingTop: 8,
    paddingBottom: 7,
  },
  productName: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#111827',
    letterSpacing: -0.2,
  },
  productMeta: {
    fontSize: 10.5,
    color: '#6B7280',
    marginTop: 2,
  },
  productPrice: {
    fontSize: 15.5,
    fontWeight: '900',
    color: '#111827',
    marginTop: 5,
  },
  priceUnit: {
    fontSize: 12,
    fontWeight: '700',
    color: '#1F2937',
  },
  productMoq: {
    fontSize: 10.5,
    fontWeight: '500',
    color: '#374151',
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
    color: '#1F2937',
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
    color: '#4B5563',
    flexShrink: 1,
  },
  cardHighlightBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderTopWidth: 1,
    borderTopColor: '#F3F1F6',
  },
  cardHighlightBarAmber: {
    backgroundColor: '#FFF6ED',
  },
  cardHighlightBarGreen: {
    backgroundColor: '#EAFBF1',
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
    color: '#15803D',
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
    borderColor: '#EAE6F2',
  },
  stateTitle: {
    fontSize: 15,
    fontWeight: '900',
    color: '#202536',
  },
  stateText: {
    fontSize: 12,
    color: '#7B8190',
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
    justifyContent: 'flex-end',
  },
  scrim: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(12,10,20,0.45)',
  },
  filterSheet: {
    maxHeight: '86%',
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 18,
    paddingBottom: 28,
    gap: 12,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sheetTitle: {
    fontSize: 19,
    fontWeight: '900',
    color: '#202536',
  },
  filterLabel: {
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.6,
    color: '#7B8190',
    marginTop: 3,
  },
  optionRow: {
    flexDirection: 'row',
    gap: 7,
    paddingVertical: 2,
  },
  optionChip: {
    borderWidth: 1,
    borderColor: '#E6E3EC',
    borderRadius: 18,
    paddingHorizontal: 11,
    paddingVertical: 8,
    backgroundColor: '#FFFFFF',
  },
  optionChipActive: {
    borderColor: ui.accent,
    backgroundColor: '#F2E9FF',
  },
  optionText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#34394A',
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
  priceInputs: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  priceInput: {
    flex: 1,
    height: 42,
    borderWidth: 1,
    borderColor: '#E4E1EA',
    borderRadius: 10,
    paddingHorizontal: 11,
    color: '#202536',
  },
  toText: {
    fontSize: 12,
    color: '#7B8190',
  },
  sheetActions: {
    flexDirection: 'row',
    gap: 9,
    marginTop: 4,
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
