"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter, useSearchParams } from "next/navigation";
import { api } from "@/services/api";
import { isMobileWebViewport } from "@/services/buyerCheckout.service";
import {
  ALL_SUBCATEGORIES,
  SORT_OPTIONS,
  SUBCATEGORY_OPTIONS,
  computeHighlightBadge,
  computePriceInfo,
  readGuestCartEntries,
  readGuestWishlistIds,
  resolveMediaUrl,
  writeGuestCartEntries,
  writeGuestWishlistIds,
  type CartEntry,
  type MarketplaceCategory,
  type MarketplaceProduct,
  type PromotionalBanner,
  type QuickFilter,
  type TrendingCreatorItem,
} from "./homeConfig";
import {
  DualCategorySection,
  PromotionalCarousel,
  TrendingCreatorsSection,
} from "./HomeCarousels";
import { INITIAL_FILTER_STATE, type FilterState, type FilterTab } from "./HomeModals";
import { BuyerMobileHeader } from "./BuyerMobileHeader";
import { BuyerMobileBottomNav } from "./BuyerMobileBottomNav";
import { ViralTrendsReels } from "./ViralTrendsReels";
import "@/app/guest-marketplace.css";
import "@/app/desktop-home.css";
import "@/app/viral-trends-reels.css";

const CartDrawerModal = dynamic(
  () => import("./HomeModals").then((m) => m.CartDrawerModal),
  { ssr: false }
);
const PickerSheetModal = dynamic(
  () => import("./HomeModals").then((m) => m.PickerSheetModal),
  { ssr: false }
);
const SortModal = dynamic(
  () => import("./HomeModals").then((m) => m.SortModal),
  { ssr: false }
);
const TrendingAllModal = dynamic(
  () => import("./HomeModals").then((m) => m.TrendingAllModal),
  { ssr: false }
);
const AdvancedFiltersModal = dynamic(
  () => import("./AdvancedFiltersModal").then((m) => m.AdvancedFiltersModal),
  { ssr: false }
);
const DesktopBuyerHome = dynamic(
  () => import("./DesktopBuyerHome").then((m) => m.DesktopBuyerHome)
);

const PAGE_LIMIT = 20;

type MarketplaceSearchSuggestionsResponse = {
  suggestions?: string[];
  structured?: {
    products?: Array<{
      id: string;
      name: string;
      itemType: string;
      businessCategory?: string | null;
      imageUrl?: string | null;
      unitPrice?: number | string | null;
      moq?: number | null;
    }>;
    suppliers?: Array<{
      id: string;
      supplierProfileId: string | null;
      name: string;
      city?: string | null;
      businessType?: string | null;
    }>;
    categories?: Array<{
      id: string;
      name: string;
      slug: string;
      categoryGroup: MarketplaceCategory["categoryGroup"];
      filterType: MarketplaceCategory["filterType"];
      filterValue: string | null;
    }>;
  };
};

const GENDER_OPTIONS = [
  { label: "All Genders", value: "" },
  { label: "Men", value: "Men" },
  { label: "Women", value: "Women" },
  { label: "Kids", value: "Kids" },
  { label: "Unisex", value: "Unisex" },
];

type AuthSnapshot = {
  isAuthenticated: boolean;
  isBuyer: boolean;
  buyerOrgId: string;
  userDisplayName: string;
};

function readAuthSnapshot(): AuthSnapshot {
  if (typeof window === "undefined") {
    return { isAuthenticated: false, isBuyer: false, buyerOrgId: "", userDisplayName: "" };
  }
  const token = localStorage.getItem("sg_token");
  if (!token) {
    return { isAuthenticated: false, isBuyer: false, buyerOrgId: "", userDisplayName: "" };
  }
  try {
    const rawMem = localStorage.getItem("sg_membership");
    const membership = rawMem ? JSON.parse(rawMem) : null;
    const rawUser = localStorage.getItem("sg_user");
    const user = rawUser ? JSON.parse(rawUser) : null;
    const role = String(membership?.role || "").toUpperCase();
    const orgId = String(membership?.organizationId || membership?.organization?.id || "");
    const displayName = String(
      membership?.organization?.name || user?.fullName || "Account"
    ).trim();
    return {
      isAuthenticated: true,
      isBuyer: role === "BUYER" && Boolean(orgId),
      buyerOrgId: orgId,
      userDisplayName: displayName,
    };
  } catch {
    return { isAuthenticated: true, isBuyer: false, buyerOrgId: "", userDisplayName: "Account" };
  }
}

export default function GuestMarketplace() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const categoriesRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  const [auth, setAuth] = useState<AuthSnapshot>({
    isAuthenticated: false,
    isBuyer: false,
    buyerOrgId: "",
    userDisplayName: "",
  });
  const [unreadCount, setUnreadCount] = useState(0);
  const [isMobileSearchViewport, setIsMobileSearchViewport] = useState(false);

  useEffect(() => {
    const media = window.matchMedia("(max-width: 767px)");
    const updateViewport = () => setIsMobileSearchViewport(media.matches);
    updateViewport();
    media.addEventListener?.("change", updateViewport);
    return () => media.removeEventListener?.("change", updateViewport);
  }, []);

  const urlMode = searchParams.get("mode") || "";
  const urlLabel = searchParams.get("label") || "";
  const urlSlugParam = searchParams.get("categorySlug") || "";
  const urlCatParam = searchParams.get("category") || searchParams.get("subcategory") || "";
  const urlBizParam = searchParams.get("businessCategory") || "";
  const urlGenderParam = searchParams.get("gender") || "";
  const urlSupplierProfileId = searchParams.get("supplierProfileId") || "";
  const urlQParam = searchParams.get("q") || "";
  const urlSortParam = (searchParams.get("sort") as QuickFilter | null) || "ALL";
  const urlCustParam = searchParams.get("customization") === "true";
  const urlTiersParam = searchParams.get("hasPriceTiers") === "true";
  const urlStockParam = searchParams.get("stockType") === "READY_STOCK";
  const isCategoryPlpMode = Boolean(
    urlMode === "category" ||
      (urlSlugParam && urlSlugParam !== "all-categories") ||
      urlCatParam ||
      urlBizParam ||
      urlGenderParam ||
      urlSupplierProfileId ||
      urlLabel
  );
  const isMobileSearchResultsMode = isMobileSearchViewport && Boolean(urlQParam.trim());
  const isResultsPageMode = isCategoryPlpMode || isMobileSearchResultsMode;

  // Top sections data
  const [supplierCategories, setSupplierCategories] = useState<MarketplaceCategory[]>([]);
  const [productCategories, setProductCategories] = useState<MarketplaceCategory[]>([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [categoriesError, setCategoriesError] = useState("");
  const [selectedDualSlug, setSelectedDualSlug] = useState(
    () => urlSlugParam || "all-categories"
  );

  const [banners, setBanners] = useState<PromotionalBanner[]>([]);
  const [bannersLoading, setBannersLoading] = useState(true);
  const [bannersError, setBannersError] = useState("");

  const [creators, setCreators] = useState<TrendingCreatorItem[]>([]);
  const [creatorsLoading, setCreatorsLoading] = useState(true);
  const [creatorsError, setCreatorsError] = useState("");

  // Search + autocomplete + image search
  const [searchInput, setSearchInput] = useState(() => urlQParam);
  const [debouncedQuery, setDebouncedQuery] = useState(() => urlQParam);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [structuredSuggestions, setStructuredSuggestions] = useState<NonNullable<MarketplaceSearchSuggestionsResponse["structured"]>>({});
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [imagePickerOpen, setImagePickerOpen] = useState(false);
  const [imageSearchBusy, setImageSearchBusy] = useState(false);
  const [imageSearchItems, setImageSearchItems] = useState<MarketplaceProduct[] | null>(null);
  const [imageSearchKeywords, setImageSearchKeywords] = useState<string[]>([]);
  const [imageSearchCategory, setImageSearchCategory] = useState("");

  // Toolbar filters & modals (initialized synchronously from URL params so no unfiltered race fetch occurs)
  const [quickFilter, setQuickFilter] = useState<QuickFilter>(() => urlSortParam);
  const [filters, setFilters] = useState<FilterState>(() => ({
    ...INITIAL_FILTER_STATE,
    businessCategory: urlBizParam,
    subcategory: urlCatParam,
    gender: urlGenderParam,
    customizationOnly: urlCustParam,
    hasBulkPricing: urlTiersParam,
    readyStockOnly: urlStockParam,
  }));
  const [locations, setLocations] = useState<string[]>([]);
  const [wishlistOnly, setWishlistOnly] = useState(false);

  const [sortOpen, setSortOpen] = useState(false);
  const [categorySheetOpen, setCategorySheetOpen] = useState(false);
  const [genderSheetOpen, setGenderSheetOpen] = useState(false);
  const [advancedFilterOpen, setAdvancedFilterOpen] = useState(false);
  const [advancedFilterTab, setAdvancedFilterTab] = useState<FilterTab>("Price");
  const [categorySearchOpen, setCategorySearchOpen] = useState(false);
  const [categoryLabel, setCategoryLabel] = useState(() => urlLabel);
  const [trendingAllOpen, setTrendingAllOpen] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);

  const openFiltersAtTab = useCallback((tab: FilterTab) => {
    setAdvancedFilterTab(tab === "Product Type" ? "Price" : tab);
    setAdvancedFilterOpen(true);
  }, []);

  // Products grid + monotonic request guard
  const fetchSeqRef = useRef(0);
  const [products, setProducts] = useState<MarketplaceProduct[]>([]);
  const [totalProducts, setTotalProducts] = useState(0);
  const [page, setPage] = useState(1);
  const [productsLoading, setProductsLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [productsError, setProductsError] = useState("");
  const [searchResultTab, setSearchResultTab] = useState<"Products" | "Suppliers" | "Posts">("Products");
  const [searchSuppliers, setSearchSuppliers] = useState<any[]>([]);
  const [searchSuppliersLoading, setSearchSuppliersLoading] = useState(false);
  const [searchSuppliersError, setSearchSuppliersError] = useState("");
  const [searchPosts, setSearchPosts] = useState<any[]>([]);
  const [searchPostsLoading, setSearchPostsLoading] = useState(false);
  const [searchPostsError, setSearchPostsError] = useState("");

  // Wishlist & Cart state
  const [wishlistIds, setWishlistIds] = useState<string[]>([]);
  const [cartItems, setCartItems] = useState<CartEntry[]>([]);
  const [cartSubmitting, setCartSubmitting] = useState(false);

  // Sync unread conversation message count when authenticated
  useEffect(() => {
    if (!auth.isAuthenticated || !auth.isBuyer) {
      setUnreadCount(0);
      return;
    }
    let cancelled = false;
    api
      .get<Array<{ unreadCount?: number }>>("/conversations")
      .then((convs) => {
        if (cancelled || !Array.isArray(convs)) return;
        const totalUnread = convs.reduce((sum, conv) => sum + (Number(conv?.unreadCount) || 0), 0);
        setUnreadCount(totalUnread);
      })
      .catch(() => {
        if (!cancelled) setUnreadCount(0);
      });
    return () => {
      cancelled = true;
    };
  }, [auth.isAuthenticated, auth.isBuyer]);

  // Toast feedback
  const [toast, setToast] = useState<{ text: string; tone: "ok" | "err" } | null>(null);
  const showToast = useCallback((text: string, tone: "ok" | "err" = "ok") => {
    setToast({ text, tone });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(t);
  }, [toast]);

  // Keep auth + state synchronized when URL params or session events change
  useEffect(() => {
    setAuth(readAuthSnapshot());
    setSelectedDualSlug(urlSlugParam || "all-categories");
    setCategoryLabel(urlLabel);
    setQuickFilter(urlSortParam);
    setFilters((prev) => ({
      ...prev,
      businessCategory: urlBizParam,
      subcategory: urlCatParam,
      gender: urlGenderParam,
      customizationOnly: urlCustParam,
      hasBulkPricing: urlTiersParam,
      readyStockOnly: urlStockParam,
    }));
    setSearchInput(urlQParam);
    setDebouncedQuery(urlQParam);
  }, [
    urlSlugParam,
    urlLabel,
    urlSortParam,
    urlBizParam,
    urlCatParam,
    urlGenderParam,
    urlCustParam,
    urlTiersParam,
    urlStockParam,
    urlQParam,
  ]);

  useEffect(() => {
    if (!isMobileWebViewport()) return;
    const syncAuth = () => setAuth(readAuthSnapshot());
    window.addEventListener("storage", syncAuth);
    window.addEventListener("sg_workspace_changed", syncAuth);
    window.addEventListener("sg_session_expired", syncAuth);
    window.addEventListener("focus", syncAuth);
    return () => {
      window.removeEventListener("storage", syncAuth);
      window.removeEventListener("sg_workspace_changed", syncAuth);
      window.removeEventListener("sg_session_expired", syncAuth);
      window.removeEventListener("focus", syncAuth);
    };
  }, []);

  // Debounce search query
  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedQuery(searchInput.trim()), 320);
    return () => window.clearTimeout(t);
  }, [searchInput]);

  // Load autocomplete suggestions
  useEffect(() => {
    const q = searchInput.trim();
    if (q.length < 1) {
      setSuggestions([]);
      setStructuredSuggestions({});
      return;
    }
    let cancelled = false;
    const t = window.setTimeout(async () => {
      try {
        const res = await api.get<MarketplaceSearchSuggestionsResponse>(
          `/products/search-suggestions?q=${encodeURIComponent(q)}&limit=8`
        );
        if (!cancelled) {
          setSuggestions(Array.isArray(res?.suggestions) ? res.suggestions : []);
          setStructuredSuggestions(res?.structured || {});
        }
      } catch {
        if (!cancelled) {
          setSuggestions([]);
          setStructuredSuggestions({});
        }
      }
    }, 200);
    return () => {
      cancelled = true;
      window.clearTimeout(t);
    };
  }, [searchInput]);

  // Top sections loaders
  const loadCategories = useCallback(async () => {
    setCategoriesLoading(true);
    setCategoriesError("");
    try {
      const res = await api.get<{
        supplierSourcing?: MarketplaceCategory[];
        productGarment?: MarketplaceCategory[];
      }>("/marketplace-categories");
      setSupplierCategories(Array.isArray(res?.supplierSourcing) ? res.supplierSourcing : []);
      setProductCategories(Array.isArray(res?.productGarment) ? res.productGarment : []);
    } catch (e: any) {
      setCategoriesError(e?.message || "Failed to load categories");
    } finally {
      setCategoriesLoading(false);
    }
  }, []);

  const loadBanners = useCallback(async () => {
    setBannersLoading(true);
    setBannersError("");
    try {
      const res = await api.get<{ banners?: PromotionalBanner[] }>("/promotional-banners");
      setBanners(Array.isArray(res?.banners) ? res.banners : []);
    } catch (e: any) {
      setBannersError(e?.message || "Failed to load banners");
    } finally {
      setBannersLoading(false);
    }
  }, []);

  const loadCreators = useCallback(async () => {
    setCreatorsLoading(true);
    setCreatorsError("");
    try {
      const seed = new Date().toISOString().slice(0, 10);
      const res = await api.get<{ items?: TrendingCreatorItem[] }>(
        `/trendy-collections?page=1&limit=24&seed=${encodeURIComponent(seed)}`
      );
      setCreators(Array.isArray(res?.items) ? res.items : []);
    } catch (e: any) {
      setCreatorsError(e?.message || "Failed to load trending creators");
    } finally {
      setCreatorsLoading(false);
    }
  }, []);

  const loadLocations = useCallback(async () => {
    try {
      const res = await api.get<{ locations?: string[] }>("/products/filters");
      if (Array.isArray(res?.locations)) {
        setLocations(res.locations);
      }
    } catch {
      // fallback list handled inside AdvancedFiltersModal
    }
  }, []);

  useEffect(() => {
    void loadCategories();
    void loadBanners();
    void loadCreators();
    void loadLocations();
  }, [loadCategories, loadBanners, loadCreators, loadLocations]);

  // Load wishlist + cart (guest localStorage or authenticated buyer backend)
  const loadWishlistAndCart = useCallback(async () => {
    if (!auth.isBuyer) {
      setWishlistIds(readGuestWishlistIds());
      setCartItems(readGuestCartEntries());
      return;
    }
    try {
      const [wishRes, cartRes] = await Promise.allSettled([
        api.get<{ items?: string[] }>("/product-favorites"),
        api.get<{
          items?: Array<{
            id: string;
            quantity: number;
            variantSelections?: any;
            catalogItem: MarketplaceProduct;
          }>;
        }>(`/cart?organizationId=${encodeURIComponent(auth.buyerOrgId)}`),
      ]);
      if (wishRes.status === "fulfilled") {
        setWishlistIds(Array.isArray(wishRes.value?.items) ? wishRes.value.items : []);
      }
      if (cartRes.status === "fulfilled") {
        const mapped: CartEntry[] = (cartRes.value?.items || [])
          .filter((row) => Boolean(row?.catalogItem?.id))
          .map((row) => ({
            id: row.id,
            catalogItemId: row.catalogItem.id,
            quantity: Number(row.quantity || 1),
            variantSelections: row.variantSelections || null,
            product: row.catalogItem,
          }));
        setCartItems(mapped);
      }
    } catch {
      // keep existing state
    }
  }, [auth.isBuyer, auth.buyerOrgId]);

  useEffect(() => {
    void loadWishlistAndCart();
  }, [loadWishlistAndCart]);

  // Build product query params with strict stale-response guard
  const fetchProducts = useCallback(
    async (targetPage: number, append: boolean) => {
      const requestId = ++fetchSeqRef.current;
      if (append) setLoadingMore(true);
      else {
        setProductsLoading(true);
        setProducts([]);
      }
      setProductsError("");

      try {
        const params = new URLSearchParams();
        params.set("page", String(targetPage));
        params.set("limit", String(PAGE_LIMIT));
        params.set("sort", quickFilter === "ALL" ? "RECOMMENDED" : quickFilter);

        if (debouncedQuery) params.set("q", debouncedQuery);
        if (urlSupplierProfileId) params.set("supplierProfileId", urlSupplierProfileId);
        if (selectedDualSlug && selectedDualSlug !== "all-categories") {
          params.set("categorySlug", selectedDualSlug);
        }
        if (filters.businessCategory) params.set("businessCategory", filters.businessCategory);
        if (filters.subcategory) params.set("category", filters.subcategory);
        if (filters.brand) params.set("brand", filters.brand);
        if (filters.gender) params.set("gender", filters.gender);
        if (filters.minPrice) params.set("minPrice", filters.minPrice);
        if (filters.maxPrice) params.set("maxPrice", filters.maxPrice);
        if (filters.minMoq) params.set("minMoq", filters.minMoq);
        if (filters.maxMoq) params.set("maxMoq", filters.maxMoq);
        if (filters.city) params.set("city", filters.city);
        if (filters.material) params.set("material", filters.material);
        if (filters.size) params.set("size", filters.size);
        if (filters.gsm) params.set("gsm", filters.gsm);
        if (filters.finish) params.set("finish", filters.finish);
        if (filters.minReviewRating) params.set("minReviewRating", filters.minReviewRating);
        if (filters.minDiscount) params.set("minDiscount", filters.minDiscount);
        if (filters.tag) params.set("tag", filters.tag);
        if (filters.supplierType) params.set("supplierType", filters.supplierType);
        if (filters.customizationOnly) params.set("customization", "true");
        if (filters.readyStockOnly) params.set("stockType", "READY_STOCK");
        if (filters.hasBulkPricing) params.set("hasPriceTiers", "true");
        if (filters.leadTime) params.set("leadTime", filters.leadTime);

        const res = await api.get<{ items?: MarketplaceProduct[]; total?: number }>(
          `/products?${params.toString()}`
        );
        if (requestId !== fetchSeqRef.current) return;

        const list = Array.isArray(res?.items) ? res.items : [];
        const total = Number(res?.total ?? list.length);
        setTotalProducts(total);
        setPage(targetPage);
        setProducts((prev) => {
          if (!append) return list;
          const seen = new Set(prev.map((p) => p.id));
          return [...prev, ...list.filter((p) => !seen.has(p.id))];
        });
      } catch (e: any) {
        if (requestId !== fetchSeqRef.current) return;
        setProductsError(e?.message || "Failed to load products");
      } finally {
        if (requestId === fetchSeqRef.current) {
          setProductsLoading(false);
          setLoadingMore(false);
        }
      }
    },
    [debouncedQuery, selectedDualSlug, quickFilter, filters, urlSupplierProfileId]
  );

  useEffect(() => {
    if (imageSearchItems) return;
    void fetchProducts(1, false);
  }, [fetchProducts, imageSearchItems]);

  useEffect(() => {
    setSearchResultTab("Products");
  }, [urlQParam]);

  useEffect(() => {
    if (!isMobileSearchResultsMode || searchResultTab !== "Suppliers") return;
    let cancelled = false;
    setSearchSuppliersLoading(true);
    setSearchSuppliersError("");
    api.get<any[]>(`/suppliers?q=${encodeURIComponent(urlQParam)}`)
      .then((rows) => {
        if (!cancelled) setSearchSuppliers(Array.isArray(rows) ? rows : []);
      })
      .catch((error: any) => {
        if (!cancelled) {
          setSearchSuppliers([]);
          setSearchSuppliersError(error?.message || "Unable to load matching suppliers.");
        }
      })
      .finally(() => {
        if (!cancelled) setSearchSuppliersLoading(false);
      });
    return () => { cancelled = true; };
  }, [isMobileSearchResultsMode, searchResultTab, urlQParam]);

  useEffect(() => {
    if (!isMobileSearchResultsMode || searchResultTab !== "Posts") return;
    let cancelled = false;
    setSearchPostsLoading(true);
    setSearchPostsError("");
    api.get<{ items?: any[] }>("/trendy-collections?page=1&limit=24&seed=search-results")
      .then((result) => {
        if (cancelled) return;
        const term = urlQParam.trim().toLowerCase();
        const rows = Array.isArray(result?.items) ? result.items : [];
        setSearchPosts(rows.filter((post) =>
          [post.name, post.description, post.organization?.name, post.organization?.city]
            .some((value) => String(value || "").toLowerCase().includes(term))
        ));
      })
      .catch((error: any) => {
        if (!cancelled) {
          setSearchPosts([]);
          setSearchPostsError(error?.message || "Unable to load matching posts.");
        }
      })
      .finally(() => {
        if (!cancelled) setSearchPostsLoading(false);
      });
    return () => { cancelled = true; };
  }, [isMobileSearchResultsMode, searchResultTab, urlQParam]);

  // Homepage category circles open the same product listing with the selected category applied.
  const handleSelectDualCategory = useCallback(
    (cat: MarketplaceCategory) => {
      const qs = new URLSearchParams();
      const isAll = cat.slug === "all-categories" || cat.filterType === "NONE";
      if (isAll) {
        const guestSuffix =
          !auth.isAuthenticated || searchParams.get("guest") === "1" ? "?guest=1" : "";
        router.push(`/buyer/categories${guestSuffix}`);
        return;
      }
      const businessCategory =
        String(cat.businessCategory || "") ||
        (cat.filterType === "BUSINESS_CATEGORY"
          ? String(cat.filterValue || cat.name)
          : cat.categoryGroup === "PRODUCT_GARMENT"
            ? "Garments"
            : "");
      const gender = String(cat.gender || (cat.filterType === "GENDER" ? cat.filterValue || "" : ""));
      const subcategory = cat.filterType === "SUBCATEGORY" ? String(cat.filterValue || "") : "";

      if (!isAll) qs.set("mode", "category");
      if (!isAll) qs.set("categorySlug", cat.slug);
      if (businessCategory) qs.set("businessCategory", businessCategory);
      if (gender) qs.set("gender", gender);
      if (subcategory) qs.set("category", subcategory);
      if (!isAll) qs.set("label", cat.name);

      if (!auth.isAuthenticated || searchParams.get("guest") === "1") {
        qs.set("guest", "1");
      }

      setSelectedDualSlug(isAll ? "all-categories" : cat.slug);
      setCategoryLabel(isAll ? "" : cat.name);
      setQuickFilter("ALL");
      setSearchInput("");
      setDebouncedQuery("");
      setImageSearchItems(null);
      setImageSearchKeywords([]);
      setImageSearchCategory("");
      setFilters({
        ...INITIAL_FILTER_STATE,
        businessCategory,
        gender,
        subcategory,
      });
      router.push(`/buyer/products?${qs.toString()}`);
    },
    [auth.isAuthenticated, router, searchParams]
  );

  // Promotional banner click action
  const handlePressBanner = useCallback(
    (banner: PromotionalBanner) => {
      setImageSearchItems(null);
      const dest = String(banner.ctaDestination || "").toUpperCase();
      const params = banner.ctaParams || {};
      if (dest === "LOW_MOQ") {
        setQuickFilter("LOW_MOQ");
      } else if (params.businessCategory) {
        setFilters((prev) => ({
          ...prev,
          businessCategory: String(params.businessCategory),
          subcategory: String(params.category || ""),
        }));
      } else if (params.category) {
        setFilters((prev) => ({ ...prev, subcategory: String(params.category) }));
      } else {
        setQuickFilter("POPULAR");
      }
      showToast(`Showing products for "${banner.title}"`);
    },
    [showToast]
  );

  // Trending creator click -> open Universal Product Detail Page
  const handlePressCreator = useCallback(
    (creator: TrendingCreatorItem) => {
      const guestSuffix =
        !auth.isAuthenticated || searchParams.get("guest") === "1" ? "?guest=1" : "";
      router.push(`/buyer/products/${encodeURIComponent(creator.productId)}${guestSuffix}`);
    },
    [auth.isAuthenticated, router, searchParams]
  );

  // Open dedicated Universal Product Detail Page
  const handleOpenProduct = useCallback(
    (product: MarketplaceProduct) => {
      const guestSuffix =
        !auth.isAuthenticated || searchParams.get("guest") === "1" ? "?guest=1" : "";
      router.push(`/buyer/products/${encodeURIComponent(product.id)}${guestSuffix}`);
    },
    [auth.isAuthenticated, router, searchParams]
  );

  // Image / camera search mirrors the mobile app request contract.
  const handleImageFileSelected = async (
    e: React.ChangeEvent<HTMLInputElement>,
    source: "GALLERY" | "CAMERA" = "GALLERY"
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    setImagePickerOpen(false);
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      showToast("Please select an image smaller than 10MB.", "err");
      return;
    }
    setImageSearchBusy(true);
    setImageSearchItems(null);
    setImageSearchKeywords([]);
    setImageSearchCategory("");
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ""));
        reader.onerror = () => reject(new Error("Could not read selected image"));
        reader.readAsDataURL(file);
      });
      const res = await api.post<{
        items?: MarketplaceProduct[];
        detectedAttributes?: { matchedKeywords?: string[]; preferredCategory?: string };
      }>("/products/image-search", {
        imageBase64: base64,
        mimeType: file.type || "image/jpeg",
        fileName: file.name,
        source,
        hint: searchInput.trim() || undefined,
      });
      const matched = Array.isArray(res?.items) ? res.items : [];
      setImageSearchItems(matched);
      setImageSearchKeywords(res?.detectedAttributes?.matchedKeywords || []);
      setImageSearchCategory(res?.detectedAttributes?.preferredCategory || "");
      showToast(`Found ${matched.length} matching products`);
    } catch (err: any) {
      showToast(err?.message || "Image search failed", "err");
    } finally {
      setImageSearchBusy(false);
    }
  };

  // Wishlist toggle
  const toggleWishlist = useCallback(
    async (productId: string) => {
      const exists = wishlistIds.includes(productId);
      const optimistic = exists
        ? wishlistIds.filter((id) => id !== productId)
        : [...wishlistIds, productId];
      setWishlistIds(optimistic);

      if (!auth.isBuyer) {
        writeGuestWishlistIds(optimistic);
        showToast(exists ? "Removed from wishlist" : "Saved to wishlist");
        return;
      }

      try {
        if (exists) {
          await api.delete(`/product-favorites/${encodeURIComponent(productId)}`);
          showToast("Removed from wishlist");
        } else {
          await api.put(`/product-favorites/${encodeURIComponent(productId)}`, {});
          showToast("Saved to wishlist");
        }
        if (isMobileWebViewport()) {
          window.dispatchEvent(new CustomEvent("sg-wishlist-updated"));
        }
      } catch (err: any) {
        setWishlistIds(wishlistIds);
        showToast(err?.message || "Could not update wishlist", "err");
      }
    },
    [wishlistIds, auth.isBuyer, showToast]
  );

  // Cart actions
  const updateCartQty = useCallback(
    async (entry: CartEntry, nextQty: number) => {
      if (!auth.isBuyer) {
        const updated = cartItems.map((c) =>
          c.id === entry.id ? { ...c, quantity: nextQty } : c
        );
        setCartItems(updated);
        writeGuestCartEntries(updated);
        return;
      }
      try {
        await api.patch(`/cart/items/${encodeURIComponent(entry.id)}`, {
          buyerOrgId: auth.buyerOrgId,
          quantity: nextQty,
        });
        await loadWishlistAndCart();
        if (isMobileWebViewport()) window.dispatchEvent(new CustomEvent("sg-cart-updated"));
      } catch (err: any) {
        showToast(err?.message || "Failed to update quantity", "err");
      }
    },
    [auth.isBuyer, auth.buyerOrgId, cartItems, loadWishlistAndCart, showToast]
  );

  const removeCartItem = useCallback(
    async (entry: CartEntry) => {
      if (!auth.isBuyer) {
        const updated = cartItems.filter((c) => c.id !== entry.id);
        setCartItems(updated);
        writeGuestCartEntries(updated);
        showToast("Removed from cart");
        return;
      }
      try {
        await api.delete(
          `/cart/items/${encodeURIComponent(entry.id)}?organizationId=${encodeURIComponent(
            auth.buyerOrgId
          )}`
        );
        await loadWishlistAndCart();
        if (isMobileWebViewport()) window.dispatchEvent(new CustomEvent("sg-cart-updated"));
        showToast("Removed from cart");
      } catch (err: any) {
        showToast(err?.message || "Failed to remove item", "err");
      }
    },
    [auth.isBuyer, auth.buyerOrgId, cartItems, loadWishlistAndCart, showToast]
  );

  const clearCart = useCallback(async () => {
    if (!auth.isBuyer) {
      setCartItems([]);
      writeGuestCartEntries([]);
      showToast("Cart cleared");
      return;
    }
    try {
      await api.delete(`/cart?organizationId=${encodeURIComponent(auth.buyerOrgId)}`);
      setCartItems([]);
      if (isMobileWebViewport()) window.dispatchEvent(new CustomEvent("sg-cart-updated"));
      showToast("Cart cleared");
    } catch (err: any) {
      showToast(err?.message || "Failed to clear cart", "err");
    }
  }, [auth.isBuyer, auth.buyerOrgId, showToast]);

  const submitCartRfq = useCallback(
    async ({
      deliveryLocation,
      instructions,
    }: {
      deliveryLocation: string;
      instructions: string;
    }) => {
      if (!auth.isBuyer) return;
      setCartSubmitting(true);
      try {
        await api.post("/cart/submit-rfq", {
          buyerOrgId: auth.buyerOrgId,
          deliveryLocation,
          instructions: instructions || undefined,
          items: cartItems.map((entry) => ({
            cartItemId: entry.id,
            quantity: entry.quantity,
          })),
        });
        setCartOpen(false);
        await loadWishlistAndCart();
        showToast("RFQ request sent to verified suppliers!");
      } catch (err: any) {
        showToast(err?.message || "Failed to submit RFQ", "err");
      } finally {
        setCartSubmitting(false);
      }
    },
    [auth.isBuyer, auth.buyerOrgId, cartItems, loadWishlistAndCart, showToast]
  );

  // Active filter count + visible product list
  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (filters.businessCategory) count++;
    if (filters.subcategory) count++;
    if (filters.brand) count++;
    if (filters.gender) count++;
    if (filters.minPrice || filters.maxPrice) count++;
    if (filters.minMoq || filters.maxMoq) count++;
    if (filters.city) count++;
    if (filters.material) count++;
    if (filters.size) count++;
    if (filters.gsm) count++;
    if (filters.finish) count++;
    if (filters.minReviewRating) count++;
    if (filters.minDiscount) count++;
    if (filters.tag) count++;
    if (filters.supplierType) count++;
    if (filters.customizationOnly) count++;
    if (filters.readyStockOnly) count++;
    if (filters.hasBulkPricing) count++;
    if (filters.leadTime) count++;
    return count;
  }, [filters]);

  const clearAllFilters = useCallback(() => {
    setFilters(INITIAL_FILTER_STATE);
    setQuickFilter("ALL");
    setSelectedDualSlug("all-categories");
    setCategoryLabel("");
    setSearchInput("");
    setDebouncedQuery("");
    setImageSearchItems(null);
    setImageSearchKeywords([]);
    setImageSearchCategory("");
    setWishlistOnly(false);
    if (isCategoryPlpMode) {
      const qs = new URLSearchParams();
      qs.set("mode", "category");
      if (!auth.isAuthenticated || searchParams.get("guest") === "1") {
        qs.set("guest", "1");
      }
      router.replace(`/buyer/products?${qs.toString()}`);
    }
  }, [auth.isAuthenticated, isCategoryPlpMode, router, searchParams]);

  const clearAdvancedFilters = useCallback(() => {
    setFilters((prev) => ({
      ...INITIAL_FILTER_STATE,
      ...(isCategoryPlpMode ? { businessCategory: prev.businessCategory } : {}),
    }));
    setQuickFilter("ALL");
    setImageSearchItems(null);
    setImageSearchKeywords([]);
    setImageSearchCategory("");
  }, [isCategoryPlpMode]);

  // Inside Category PLP, "Reset all" clears applied subfilters (price, rating, sort, search) while preserving the active category
  const resetCategoryExtraFilters = useCallback(() => {
    if (!isCategoryPlpMode) {
      clearAllFilters();
      return;
    }
    setFilters((prev) => ({
      ...INITIAL_FILTER_STATE,
      businessCategory: prev.businessCategory,
      subcategory: prev.subcategory,
      gender: urlGenderParam || "",
      customizationOnly: urlCustParam,
      hasBulkPricing: urlTiersParam,
      readyStockOnly: urlStockParam,
    }));
    setQuickFilter(urlSortParam || "ALL");
    setSearchInput("");
    setDebouncedQuery("");
    setImageSearchItems(null);
    setImageSearchKeywords([]);
    setImageSearchCategory("");
    setWishlistOnly(false);
  }, [
    clearAllFilters,
    isCategoryPlpMode,
    urlCustParam,
    urlGenderParam,
    urlSortParam,
    urlStockParam,
    urlTiersParam,
  ]);

  const activeCategoryHeading = useMemo(() => {
    const raw =
      categoryLabel ||
      filters.subcategory ||
      (filters.gender ? `${filters.gender}'s Wear` : "") ||
      filters.businessCategory ||
      (selectedDualSlug && selectedDualSlug !== "all-categories"
        ? selectedDualSlug
            .split("-")
            .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : ""))
            .join(" ")
        : "");
    if (!raw) return "All Products";
    return /category$/i.test(raw.trim()) ? raw.trim() : `${raw.trim()} Category`;
  }, [categoryLabel, filters.businessCategory, filters.gender, filters.subcategory, selectedDualSlug]);

  const primaryCategoryChipLabel = useMemo(() => {
    if (categoryLabel) return categoryLabel;
    if (filters.subcategory) return filters.subcategory;
    if (filters.gender) return filters.gender;
    if (filters.businessCategory) return filters.businessCategory;
    if (selectedDualSlug && selectedDualSlug !== "all-categories") {
      return selectedDualSlug
        .split("-")
        .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : ""))
        .join(" ");
    }
    return "";
  }, [categoryLabel, filters.businessCategory, filters.gender, filters.subcategory, selectedDualSlug]);

  const isGarmentCategory = useMemo(() => {
    return (
      filters.businessCategory === "Garments" ||
      Boolean(filters.gender) ||
      ["shirts", "t-shirts", "hoodies-and-sweatshirts", "mens-wear", "womens-wear", "kids-wear"].includes(
        selectedDualSlug
      )
    );
  }, [filters.businessCategory, filters.gender, selectedDualSlug]);

  const displayedProducts = useMemo(() => {
    const base = imageSearchItems ?? products;
    if (!wishlistOnly) return base;
    const set = new Set(wishlistIds);
    return base.filter((p) => set.has(p.id));
  }, [imageSearchItems, products, wishlistOnly, wishlistIds]);

  const categoryPickerOptions = useMemo(() => {
    const list = filters.businessCategory
      ? SUBCATEGORY_OPTIONS[filters.businessCategory] || ALL_SUBCATEGORIES
      : ALL_SUBCATEGORIES;
    return [
      { label: "All Categories", value: "" },
      ...list.map((name) => ({ label: name, value: name })),
    ];
  }, [filters.businessCategory]);

  const handleBottomNav = (tab: "home" | "categories" | "orders" | "chats" | "profile") => {
    const mobileGuest = isMobileWebViewport()
      ? !auth.isAuthenticated || (!auth.isBuyer && searchParams.get("guest") === "1")
      : !auth.isAuthenticated || searchParams.get("guest") === "1";
    const navGuestSuffix = mobileGuest ? "?guest=1" : "";
    if (tab === "home") {
      if (isCategoryPlpMode) {
        router.push(`/buyer/products${navGuestSuffix}`);
      } else {
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
      return;
    }
    if (tab === "categories") {
      router.push(`/buyer/categories${navGuestSuffix}`);
      return;
    }
    if (!auth.isAuthenticated) {
      const target = tab === "orders" ? "/orders" : tab === "chats" ? "/messages" : "/buyer/account";
      router.push(
        isMobileWebViewport() ? `/login?redirect=${encodeURIComponent(target)}` : "/login"
      );
      return;
    }
    if (tab === "orders") router.push("/orders");
    else if (tab === "chats") router.push("/messages");
    else if (tab === "profile") router.push(isMobileWebViewport() ? "/buyer/account" : "/settings");
  };

  const guestSuffix =
    isMobileWebViewport() && auth.isAuthenticated && auth.isBuyer
      ? ""
      : !auth.isAuthenticated || searchParams.get("guest") === "1"
        ? "?guest=1"
        : "";

  return (
    <>
      {!isResultsPageMode && (
        <DesktopBuyerHome
          auth={auth}
          guestSuffix={guestSuffix}
          supplierCategories={supplierCategories}
          productCategories={productCategories}
          selectedDualSlug={selectedDualSlug}
          banners={banners}
          creators={creators}
          creatorsLoading={creatorsLoading}
          creatorsError={creatorsError}
          products={products}
          displayedProducts={displayedProducts}
          totalProducts={totalProducts}
          productsLoading={productsLoading}
          productsError={productsError}
          loadingMore={loadingMore}
          searchInput={searchInput}
          debouncedQuery={debouncedQuery}
          suggestions={suggestions}
          showSuggestions={showSuggestions}
          imageSearchItems={imageSearchItems}
          imageSearchKeywords={imageSearchKeywords}
          imageSearchBusy={imageSearchBusy}
          wishlistIds={wishlistIds}
          cartItems={cartItems}
          quickFilter={quickFilter}
          activeFilterCount={activeFilterCount}
          unreadCount={unreadCount}
          userDisplayName={auth.userDisplayName}
          onSetSearchInput={(val) => {
            setImageSearchItems(null);
            setSearchInput(val);
          }}
          onSetShowSuggestions={setShowSuggestions}
          onClearSearch={() => {
            setSearchInput("");
            setDebouncedQuery("");
            setSuggestions([]);
          }}
          onTriggerImageSearch={() => fileInputRef.current?.click()}
          onSelectSuggestion={(s) => {
            setSearchInput(s);
            setDebouncedQuery(s);
            setShowSuggestions(false);
          }}
          onSelectCategory={handleSelectDualCategory}
          onPressBanner={handlePressBanner}
          onPressCreator={handlePressCreator}
          onPressViewAllCreators={() => setTrendingAllOpen(true)}
          onRetryCreators={loadCreators}
          onOpenProduct={handleOpenProduct}
          onToggleWishlist={(id) => void toggleWishlist(id)}
          onOpenSortModal={() => setSortOpen(true)}
          onOpenFilterModal={() => openFiltersAtTab("Price")}
          onClearAllFilters={clearAllFilters}
          onLoadMoreProducts={() => void fetchProducts(page + 1, true)}
          onRetryProducts={() => void fetchProducts(1, false)}
          onShowToast={showToast}
        />
      )}

      <div className={`sg-home-viewport ${!isResultsPageMode ? "sg-mobile-tablet-home" : ""} ${isMobileSearchResultsMode ? `sg-search-results-page sg-search-results-${searchResultTab.toLowerCase()}` : ""}`}>
        <div className="sg-home-shell">
        {/* Hidden gallery picker for Image Search */}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="sg-sr-file-input"
          onChange={(e) => void handleImageFileSelected(e, "GALLERY")}
          aria-hidden="true"
          tabIndex={-1}
        />
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="sg-sr-file-input"
          onChange={(e) => void handleImageFileSelected(e, "CAMERA")}
          aria-hidden="true"
          tabIndex={-1}
        />

        {/* 1. SHARED MOBILE HEADER */}
        <BuyerMobileHeader
          cartCount={cartItems.length}
          wishlistCount={wishlistIds.length}
          wishlistActive={wishlistOnly}
          guestMode={guestSuffix === "?guest=1"}
          onLogoPress={() => {
            if (isCategoryPlpMode) {
              router.push(`/buyer/products${guestSuffix}`);
            } else {
              clearAllFilters();
              window.scrollTo({ top: 0, behavior: "smooth" });
            }
          }}
        />

        {isCategoryPlpMode && !isMobileSearchResultsMode && (
          <div className="sg-plp-header">
            <button
              type="button"
              className="sg-plp-back-btn"
              onClick={() => {
                if (window.history.length > 1) {
                  router.back();
                } else {
                  router.push(`/buyer/categories${guestSuffix}`);
                }
              }}
              aria-label="Go back"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path
                  d="M19 12H5m0 0l6-6m-6 6l6 6"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.1"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
            <h1 className="sg-plp-title" title={activeCategoryHeading}>
              {activeCategoryHeading}
            </h1>
            <button
              type="button"
              className={`sg-plp-search-box ${categorySearchOpen ? "active" : ""}`}
              onClick={() => setCategorySearchOpen((v) => !v)}
              aria-label="Search products in this category"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" strokeWidth="2" />
                <path d="M16.5 16.5L21 21" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              </svg>
            </button>
          </div>
        )}

        {/* MAIN FEED */}
        <main className="sg-home-main">
          {(!isCategoryPlpMode || categorySearchOpen || isMobileSearchResultsMode) && (
            <section className="sg-search-row" aria-label="Search marketplace">
            {isMobileSearchResultsMode && (
              <button
                type="button"
                className="sg-search-results-back"
                onClick={() => router.push(`/buyer/search${guestSuffix}`)}
                aria-label="Back to search discovery"
              >
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M19 12H5m0 0 6-6m-6 6 6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
            )}
            <div className="sg-search-box-wrap">
              <div className="sg-search-pill">
                <svg viewBox="0 0 24 24" className="sg-search-lens" aria-hidden="true">
                  <circle cx="11" cy="11" r="7" fill="none" stroke="#1F2937" strokeWidth="2" />
                  <path d="M16.5 16.5L21 21" stroke="#1F2937" strokeWidth="2" strokeLinecap="round" />
                </svg>
                <input
                  type="search"
                  value={searchInput}
                  readOnly={isMobileSearchViewport}
                  onFocus={() => {
                    if (isMobileSearchViewport) {
                      router.push(`/buyer/search${guestSuffix}`);
                      return;
                    }
                    setImagePickerOpen(false);
                    setShowSuggestions(true);
                  }}
                  onBlur={() => window.setTimeout(() => setShowSuggestions(false), 180)}
                  onChange={(e) => {
                    setImageSearchItems(null);
                    setImagePickerOpen(false);
                    setSearchInput(e.target.value);
                  }}
                  placeholder="Search for products, suppliers, categories..."
                  aria-label="Search for products, suppliers, categories"
                />
                {searchInput && (
                  <button
                    type="button"
                    className="sg-search-clear-x"
                    onClick={() => {
                      if (isMobileSearchResultsMode) {
                        router.push(`/buyer/search${guestSuffix}`);
                        return;
                      }
                      setSearchInput("");
                      setDebouncedQuery("");
                      setSuggestions([]);
                      setStructuredSuggestions({});
                    }}
                    aria-label="Clear search"
                  >
                    <span className="material-symbols-outlined">close</span>
                  </button>
                )}
              </div>

              {showSuggestions && searchInput.trim().length > 0 && (
                <div className="sg-suggestions-dropdown" role="listbox">
                  <button
                    type="button"
                    className="sg-suggestion-item sg-suggestion-primary"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      setDebouncedQuery(searchInput.trim());
                      setShowSuggestions(false);
                    }}
                  >
                    <span className="material-symbols-outlined">search</span>
                    <span>Search &ldquo;{searchInput.trim()}&rdquo;</span>
                  </button>

                  {structuredSuggestions.categories?.map((category) => (
                    <button
                      key={`category-${category.id}`}
                      type="button"
                      className="sg-suggestion-item"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        handleSelectDualCategory({
                          ...category,
                          displayOrder: 0,
                        } as MarketplaceCategory);
                        setShowSuggestions(false);
                      }}
                    >
                      <span className="material-symbols-outlined">category</span>
                      <span className="sg-suggestion-copy">
                        <strong>{category.name}</strong>
                        <small>Category</small>
                      </span>
                    </button>
                  ))}

                  {structuredSuggestions.suppliers?.map((supplier) => (
                    <button
                      key={`supplier-${supplier.id}`}
                      type="button"
                      className="sg-suggestion-item"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        setShowSuggestions(false);
                        if (supplier.supplierProfileId) {
                          const params = new URLSearchParams({
                            supplierProfileId: supplier.supplierProfileId,
                            label: supplier.name,
                          });
                          if (guestSuffix) params.set("guest", "1");
                          router.push(`/buyer/products?${params.toString()}`);
                        } else {
                          setSearchInput(supplier.name);
                          setDebouncedQuery(supplier.name);
                        }
                      }}
                    >
                      <span className="material-symbols-outlined">factory</span>
                      <span className="sg-suggestion-copy">
                        <strong>{supplier.name}</strong>
                        <small>Supplier{supplier.city ? ` • ${supplier.city}` : ""}</small>
                      </span>
                    </button>
                  ))}

                  {structuredSuggestions.products?.map((product) => (
                    <button
                      key={`product-${product.id}`}
                      type="button"
                      className="sg-suggestion-item"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        router.push(`/buyer/products/${encodeURIComponent(product.id)}${guestSuffix}`);
                        setShowSuggestions(false);
                      }}
                    >
                      <span className="material-symbols-outlined">inventory_2</span>
                      <span className="sg-suggestion-copy">
                        <strong>{product.name}</strong>
                        <small>
                          {product.businessCategory || product.itemType}
                          {product.moq ? ` • MOQ ${product.moq}` : ""}
                        </small>
                      </span>
                    </button>
                  ))}

                  {suggestions
                    .filter((term) =>
                      !structuredSuggestions.products?.some((item) => item.name.toLowerCase() === term.toLowerCase()) &&
                      !structuredSuggestions.categories?.some((item) => item.name.toLowerCase() === term.toLowerCase())
                    )
                    .slice(0, 4)
                    .map((term, index) => (
                      <button
                        key={`term-${term}-${index}`}
                        type="button"
                        className="sg-suggestion-item"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          setSearchInput(term);
                          setDebouncedQuery(term);
                          setShowSuggestions(false);
                        }}
                      >
                        <span className="material-symbols-outlined">history</span>
                        <span>{term}</span>
                      </button>
                    ))}
                </div>
              )}
            </div>

            <div className="sg-image-picker-wrap">
              <button
                type="button"
                className={`sg-image-search-btn ${imageSearchBusy ? "busy" : ""}`}
                onClick={() => {
                  setShowSuggestions(false);
                  setImagePickerOpen((open) => !open);
                }}
                disabled={imageSearchBusy}
                aria-label="Search by product image"
                title="Search by Image"
                aria-expanded={imagePickerOpen}
              >
                <svg viewBox="0 0 24 24" className="sg-img-search-svg" aria-hidden="true">
                  <rect
                    x="3"
                    y="3"
                    width="15"
                    height="15"
                    rx="2.6"
                    fill="none"
                    stroke="#17181C"
                    strokeWidth="1.9"
                  />
                  <circle cx="8" cy="8.2" r="1.35" fill="#17181C" />
                  <path
                    d="M4.5 15.5l3.6-3.6 2.7 2.5 2.4-2.2 2.9 3.3"
                    fill="none"
                    stroke="#17181C"
                    strokeWidth="1.7"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <circle
                    cx="18"
                    cy="17.8"
                    r="3.2"
                    fill="#FFFFFF"
                    stroke="#17181C"
                    strokeWidth="1.8"
                  />
                  <path d="M20.4 20.2l2 2" stroke="#17181C" strokeWidth="1.9" strokeLinecap="round" />
                </svg>
              </button>
              {imagePickerOpen && (
                <div className="sg-image-picker-menu">
                  <button type="button" onClick={() => fileInputRef.current?.click()}>
                    <span className="material-symbols-outlined">photo_library</span>
                    Upload from gallery
                  </button>
                  <button type="button" onClick={() => cameraInputRef.current?.click()}>
                    <span className="material-symbols-outlined">photo_camera</span>
                    Take a photo
                  </button>
                </div>
              )}
            </div>
          </section>
          )}

          {/* 3-6 HOME SECTIONS (Hidden in listing and search results modes) */}
          {!isResultsPageMode ? (
            <>
              <div ref={categoriesRef}>
                <DualCategorySection
                  supplierSourcing={supplierCategories}
                  productGarment={productCategories}
                  selectedSlug={selectedDualSlug}
                  loading={categoriesLoading}
                  error={categoriesError}
                  onSelectCategory={handleSelectDualCategory}
                  onRetry={loadCategories}
                />
              </div>

              <PromotionalCarousel
                banners={banners}
                loading={bannersLoading}
                error={bannersError}
                onPressBanner={handlePressBanner}
                onRetry={loadBanners}
              />

              <TrendingCreatorsSection
                creators={creators}
                loading={creatorsLoading}
                error={creatorsError}
                onPressCreator={handlePressCreator}
                onPressViewAll={() => setTrendingAllOpen(true)}
                onRetry={loadCreators}
              />

              <ViralTrendsReels />

              <section className="sg-toolbar-wrap" aria-label="Product sorting and filtering">
                <div className="sg-toolbar-card">
                  <button
                    type="button"
                    className={`sg-toolbar-btn ${quickFilter !== "ALL" ? "active" : ""}`}
                    onClick={() => setSortOpen(true)}
                  >
                    <svg viewBox="0 0 24 24" className="sg-tb-icon" aria-hidden="true">
                      <path
                        d="M7 4v16M7 4l-3 3M7 4l3 3M17 20V4M17 20l-3-3M17 20l3-3"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                    <span>Sort</span>
                  </button>

                  <span className="sg-toolbar-divider" aria-hidden="true" />

                  <button
                    type="button"
                    className={`sg-toolbar-btn ${
                      filters.subcategory || filters.businessCategory ? "active" : ""
                    }`}
                    onClick={() => setCategorySheetOpen(true)}
                  >
                    <span>Category</span>
                    <svg viewBox="0 0 20 20" className="sg-tb-chevron" aria-hidden="true">
                      <path
                        d="M5.5 7.5L10 12l4.5-4.5"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </button>

                  <span className="sg-toolbar-divider" aria-hidden="true" />

                  <button
                    type="button"
                    className={`sg-toolbar-btn ${filters.gender ? "active" : ""}`}
                    onClick={() => setGenderSheetOpen(true)}
                  >
                    <span>Gender</span>
                    <svg viewBox="0 0 20 20" className="sg-tb-chevron" aria-hidden="true">
                      <path
                        d="M5.5 7.5L10 12l4.5-4.5"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </button>

                  <span className="sg-toolbar-divider" aria-hidden="true" />

                  <button
                    type="button"
                    className={`sg-toolbar-btn ${activeFilterCount > 0 ? "active" : ""}`}
                    onClick={() => openFiltersAtTab("Price")}
                  >
                    <svg viewBox="0 0 24 24" className="sg-tb-icon" aria-hidden="true">
                      <path
                        d="M4 7h9m4 0h3M4 17h3m4 0h9M15 7a2 2 0 1 1-4 0 2 2 0 0 1 4 0ZM9 17a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                      />
                    </svg>
                    <span>Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ""}</span>
                  </button>
                </div>
              </section>
            </>
          ) : (
            /* MOBILE SEARCH / CATEGORY RESULTS FILTER CHIPS */
            <div className="sg-plp-filter-strip" aria-label="Search filters and sorting">
              <button
                type="button"
                className={`sg-plp-filter-chip ${activeFilterCount > 0 ? "active" : ""}`}
                onClick={() => openFiltersAtTab("Price")}
              >
                <span className="material-symbols-outlined sg-plp-ic-tune">tune</span>
                <span>Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ""}</span>
              </button>

              <button
                type="button"
                className={`sg-plp-filter-chip ${quickFilter !== "ALL" ? "active" : ""}`}
                onClick={() => setSortOpen(true)}
              >
                <span className="material-symbols-outlined sg-plp-ic-sort">swap_vert</span>
                <span>Sort By</span>
                <span className="material-symbols-outlined sg-plp-chev">expand_more</span>
              </button>

              <button
                type="button"
                className={`sg-plp-filter-chip ${filters.minPrice || filters.maxPrice ? "active" : ""}`}
                onClick={() => openFiltersAtTab("Price")}
              >
                <span className="sg-plp-ic-rupee">₹</span>
                <span>Price</span>
                <span className="material-symbols-outlined sg-plp-chev">expand_more</span>
              </button>

              <button
                type="button"
                className={`sg-plp-filter-chip ${filters.minReviewRating ? "active" : ""}`}
                onClick={() => openFiltersAtTab("Rating")}
              >
                <span className="material-symbols-outlined sg-plp-ic-star">star</span>
                <span>Rating</span>
                <span className="material-symbols-outlined sg-plp-chev">expand_more</span>
              </button>

              <button
                type="button"
                className={`sg-plp-filter-chip ${filters.brand ? "active" : ""}`}
                onClick={() => openFiltersAtTab("Brand")}
              >
                <span className="material-symbols-outlined sg-plp-ic-gender">sell</span>
                <span>Brand</span>
                <span className="material-symbols-outlined sg-plp-chev">expand_more</span>
              </button>

              <button
                type="button"
                className={`sg-plp-filter-chip ${filters.subcategory || filters.businessCategory ? "active" : ""}`}
                onClick={() => openFiltersAtTab("Category")}
              >
                <span className="material-symbols-outlined sg-plp-ic-gender">category</span>
                <span>Category</span>
                <span className="material-symbols-outlined sg-plp-chev">expand_more</span>
              </button>
            </div>
          )}

          {/* Selected Category & Filter Chips + Reset all */}
          {(activeFilterCount > 0 ||
            quickFilter !== "ALL" ||
            debouncedQuery ||
            wishlistOnly ||
            imageSearchItems !== null ||
            Boolean(primaryCategoryChipLabel)) && (
            <div className="sg-active-pills-row">
              {primaryCategoryChipLabel && (
                <button
                  type="button"
                  className="sg-active-pill"
                  onClick={() => {
                    setCategoryLabel("");
                    setSelectedDualSlug("all-categories");
                    setFilters((p) => ({
                      ...p,
                      subcategory: "",
                      businessCategory: "",
                      gender: "",
                    }));
                    if (isCategoryPlpMode) {
                      const qs = new URLSearchParams();
                      qs.set("mode", "category");
                      if (!auth.isAuthenticated || searchParams.get("guest") === "1") {
                        qs.set("guest", "1");
                      }
                      router.replace(`/buyer/products?${qs.toString()}`);
                    }
                  }}
                >
                  <span>{primaryCategoryChipLabel}</span>
                  <span className="sg-pill-close-circle" aria-hidden="true">×</span>
                </button>
              )}
              {wishlistOnly && (
                <button
                  type="button"
                  className="sg-active-pill"
                  onClick={() => setWishlistOnly(false)}
                >
                  <span>Saved Wishlist</span>
                  <span className="sg-pill-close-circle" aria-hidden="true">×</span>
                </button>
              )}
              {imageSearchItems !== null && (
                <button
                  type="button"
                  className="sg-active-pill"
                  onClick={() => {
                    setImageSearchItems(null);
                    setImageSearchKeywords([]);
                    setImageSearchCategory("");
                  }}
                >
                  <span>
                    Image Search{imageSearchCategory ? `: ${imageSearchCategory}` : imageSearchKeywords.length > 0 ? `: ${imageSearchKeywords[0]}` : ""}
                  </span>
                  <span className="sg-pill-close-circle" aria-hidden="true">×</span>
                </button>
              )}
              {quickFilter !== "ALL" && (
                <button
                  type="button"
                  className="sg-active-pill"
                  onClick={() => setQuickFilter("ALL")}
                >
                  <span>
                    {SORT_OPTIONS.find((s) => s.value === quickFilter)?.label || quickFilter}
                  </span>
                  <span className="sg-pill-close-circle" aria-hidden="true">×</span>
                </button>
              )}
              {(filters.minPrice || filters.maxPrice) && (
                <button
                  type="button"
                  className="sg-active-pill"
                  onClick={() => setFilters((p) => ({ ...p, minPrice: "", maxPrice: "" }))}
                >
                  <span>₹{filters.minPrice || "0"}–₹{filters.maxPrice || "∞"}</span>
                  <span className="sg-pill-close-circle" aria-hidden="true">×</span>
                </button>
              )}
              {filters.minReviewRating && (
                <button
                  type="button"
                  className="sg-active-pill"
                  onClick={() => setFilters((p) => ({ ...p, minReviewRating: "" }))}
                >
                  <span>{filters.minReviewRating}★+</span>
                  <span className="sg-pill-close-circle" aria-hidden="true">×</span>
                </button>
              )}
              {(filters.minMoq || filters.maxMoq) && (
                <button
                  type="button"
                  className="sg-active-pill"
                  onClick={() => setFilters((p) => ({ ...p, minMoq: "", maxMoq: "" }))}
                >
                  <span>MOQ {filters.minMoq || "1"}–{filters.maxMoq || "∞"}</span>
                  <span className="sg-pill-close-circle" aria-hidden="true">×</span>
                </button>
              )}
              {filters.city && (
                <button
                  type="button"
                  className="sg-active-pill"
                  onClick={() => setFilters((p) => ({ ...p, city: "" }))}
                >
                  <span>{filters.city}</span>
                  <span className="sg-pill-close-circle" aria-hidden="true">×</span>
                </button>
              )}
              {filters.material && (
                <button
                  type="button"
                  className="sg-active-pill"
                  onClick={() => setFilters((p) => ({ ...p, material: "" }))}
                >
                  <span>{filters.material}</span>
                  <span className="sg-pill-close-circle" aria-hidden="true">×</span>
                </button>
              )}
              {filters.customizationOnly && (
                <button
                  type="button"
                  className="sg-active-pill"
                  onClick={() => setFilters((p) => ({ ...p, customizationOnly: false }))}
                >
                  <span>Customizable</span>
                  <span className="sg-pill-close-circle" aria-hidden="true">×</span>
                </button>
              )}
              {filters.hasBulkPricing && (
                <button
                  type="button"
                  className="sg-active-pill"
                  onClick={() => setFilters((p) => ({ ...p, hasBulkPricing: false }))}
                >
                  <span>Bulk Pricing</span>
                  <span className="sg-pill-close-circle" aria-hidden="true">×</span>
                </button>
              )}
              {debouncedQuery && (
                <button
                  type="button"
                  className="sg-active-pill"
                  onClick={() => {
                    setSearchInput("");
                    setDebouncedQuery("");
                  }}
                >
                  <span>&ldquo;{debouncedQuery}&rdquo;</span>
                  <span className="sg-pill-close-circle" aria-hidden="true">×</span>
                </button>
              )}
              <button
                type="button"
                className="sg-active-clear-all"
                onClick={resetCategoryExtraFilters}
              >
                Reset all
              </button>
              {isCategoryPlpMode && !productsLoading && (
                <span className="sg-plp-result-count">
                  {totalProducts === 1 ? "1 product" : `${totalProducts} products`}
                </span>
              )}
            </div>
          )}

          {/* 7. TWO-COLUMN PRODUCT GRID */}
          <section className="sg-products-section" aria-label="Marketplace search results">
            {isMobileSearchResultsMode && searchResultTab === "Suppliers" ? (
              searchSuppliersLoading ? (
                <div className="sg-search-result-state">Finding matching suppliers…</div>
              ) : searchSuppliersError ? (
                <div className="sg-search-result-state error">{searchSuppliersError}</div>
              ) : searchSuppliers.length === 0 ? (
                <div className="sg-search-result-state">No suppliers found for “{urlQParam}”.</div>
              ) : (
                <div className="sg-search-supplier-list">
                  {searchSuppliers.map((supplier) => {
                    const org = supplier.organization || {};
                    const supplierName = org.name || "Textile Supplier";
                    const city = [org.city, org.country].filter(Boolean).join(", ");
                    const categories = (supplier.categories || []).map((item: any) => item.category).filter(Boolean).slice(0, 3);
                    return (
                      <button
                        type="button"
                        key={supplier.id}
                        className="sg-search-supplier-card"
                        onClick={() => {
                          const params = new URLSearchParams({ supplierProfileId: supplier.id, label: supplierName });
                          if (guestSuffix) params.set("guest", "1");
                          router.push(`/buyer/products?${params.toString()}`);
                        }}
                      >
                        <span className="sg-search-supplier-avatar"><span className="material-symbols-outlined">factory</span></span>
                        <span className="sg-search-supplier-copy">
                          <strong>{supplierName}</strong>
                          <small>{supplier.businessType || org.businessType || "Textile Manufacturer"}</small>
                          {city && <small><span className="material-symbols-outlined">location_on</span>{city}</small>}
                          {categories.length > 0 && <small>{categories.join(" · ")}</small>}
                        </span>
                        <span className="sg-search-supplier-meta">
                          {supplier.verificationStatus === "APPROVED" && <span className="material-symbols-outlined">verified</span>}
                          <span className="material-symbols-outlined">chevron_right</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              )
            ) : isMobileSearchResultsMode && searchResultTab === "Posts" ? (
              searchPostsLoading ? (
                <div className="sg-search-result-state">Finding matching posts…</div>
              ) : searchPostsError ? (
                <div className="sg-search-result-state error">{searchPostsError}</div>
              ) : searchPosts.length === 0 ? (
                <div className="sg-search-result-state">No posts found for “{urlQParam}”.</div>
              ) : (
                <div className="sg-search-post-grid">
                  {searchPosts.map((post) => (
                    <button
                      type="button"
                      key={post.id}
                      className="sg-search-post-card"
                      onClick={() => router.push(`/buyer/products/${encodeURIComponent(post.productId)}${guestSuffix}`)}
                    >
                      <img src={resolveMediaUrl(post.imageUrl || "")} alt={post.name || "Supplier post"} loading="lazy" />
                      <strong>{post.name || "Supplier collection"}</strong>
                      <small>{post.organization?.name || "STITCHGRID Supplier"}</small>
                      {post.description && <p>{post.description}</p>}
                    </button>
                  ))}
                </div>
              )
            ) : (
              <>
            {productsLoading && displayedProducts.length === 0 ? (
              <div className="sg-product-grid">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div className="sg-product-skeleton" key={i}>
                    <div className="sg-product-skel-img" />
                    <div className="sg-product-skel-line lg" />
                    <div className="sg-product-skel-line sm" />
                    <div className="sg-product-skel-line md" />
                  </div>
                ))}
              </div>
            ) : productsError && displayedProducts.length === 0 ? (
              <div className="sg-products-state error">
                <p>{productsError}</p>
                <button type="button" onClick={() => fetchProducts(1, false)}>
                  Retry
                </button>
              </div>
            ) : displayedProducts.length === 0 ? (
              <div className="sg-products-state">
                <span className="material-symbols-outlined">inventory_2</span>
                <h4>
                  {wishlistOnly
                    ? "No saved products yet"
                    : !isMobileSearchResultsMode && (isCategoryPlpMode || Boolean(primaryCategoryChipLabel))
                      ? "No products found in this category."
                      : "No matching products found"}
                </h4>
                <p>
                  {wishlistOnly
                    ? "Tap the heart icon on any item to build your shortlist."
                    : !isMobileSearchResultsMode && (isCategoryPlpMode || Boolean(primaryCategoryChipLabel))
                      ? "No verified supplier listings match the selected category and filters right now."
                      : "Try clearing one or more filters or searching another garment keyword."}
                </p>
                {(filters.minPrice ||
                  filters.maxPrice ||
                  filters.minReviewRating ||
                  quickFilter !== "ALL" ||
                  debouncedQuery) && (
                  <button type="button" onClick={resetCategoryExtraFilters}>
                    Reset Filters
                  </button>
                )}
              </div>
            ) : (
              <>
                <div className="sg-product-grid">
                  {displayedProducts.map((product) => {
                    const img = resolveMediaUrl(
                      product.imageUrl || product.images?.[0]?.imageUrl || ""
                    );
                    const { price, unit } = computePriceInfo(product);
                    const badge = computeHighlightBadge(product, filters.customizationOnly);
                    const org = product.supplierProfile?.organization;
                    const supplierName = org?.name || "Verified Mill";
                    const locationText = [org?.city, org?.country]
                      .filter(Boolean)
                      .join(", ");
                    const isSaved = wishlistIds.includes(product.id);
                    const moqValue = Math.max(1, Number(product.moq || 1));

                    return (
                      <article
                        key={product.id}
                        className="sg-product-card"
                        onClick={() => void handleOpenProduct(product)}
                      >
                        <div className="sg-product-img-box">
                          {img ? (
                            <img src={img} alt={product.name} loading="lazy" />
                          ) : (
                            <div className="sg-product-img-fallback">
                              <span className="material-symbols-outlined">checkroom</span>
                            </div>
                          )}

                          <button
                            type="button"
                            className={`sg-card-heart-btn ${isSaved ? "saved" : ""}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              void toggleWishlist(product.id);
                            }}
                            aria-label={
                              isSaved
                                ? `Remove ${product.name} from wishlist`
                                : `Save ${product.name} to wishlist`
                            }
                          >
                            <svg viewBox="0 0 24 24" aria-hidden="true">
                              <path
                                d="M12 20.6l-1.45-1.32C5.4 14.56 2 11.48 2 7.75 2 4.72 4.42 2.4 7.45 2.4c1.74 0 3.41.81 4.55 2.09C13.14 3.21 14.81 2.4 16.55 2.4 19.58 2.4 22 4.72 22 7.75c0 3.73-3.4 6.81-8.55 11.54L12 20.6z"
                                fill={isSaved ? "#EF4444" : "none"}
                                stroke={isSaved ? "#EF4444" : "#374151"}
                                strokeWidth="1.8"
                              />
                            </svg>
                          </button>
                        </div>

                        <div className="sg-product-body">
                          <h3 className="sg-product-title" title={product.name}>
                            {product.name}
                          </h3>
                          <p className="sg-product-category">
                            {product.itemType || product.businessCategory || "Apparel"}
                          </p>
                          <div className="sg-product-price-line">
                            <strong>{price}</strong>
                            <span> / {unit}</span>
                          </div>
                          <p className="sg-product-moq">
                            MOQ: {moqValue} {unit}
                            {moqValue > 1 && unit === "pc" ? "s" : ""}
                          </p>

                          <div className="sg-product-supplier-row">
                            <span className="material-symbols-outlined sg-factory-ic" aria-hidden="true">
                              factory
                            </span>
                            <span className="sg-supplier-name" title={supplierName}>
                              {supplierName}
                            </span>
                            {org?.verificationStatus === "APPROVED" && (
                              <span
                                className="material-symbols-outlined sg-verified-ic"
                                title="Verified Manufacturer"
                                aria-label="Verified"
                              >
                                verified
                              </span>
                            )}
                            {locationText && (
                              <>
                                <span
                                  className="material-symbols-outlined sg-pin-ic"
                                  aria-hidden="true"
                                >
                                  location_on
                                </span>
                                <span className="sg-supplier-loc" title={locationText}>
                                  {locationText}
                                </span>
                              </>
                            )}
                          </div>

                          <div className={`sg-product-highlight ${badge.tone}`}>
                            <span className="sg-highlight-left">
                              <span className="material-symbols-outlined sg-highlight-ic">
                                {badge.icon === "tag"
                                  ? "sell"
                                  : badge.icon === "shield"
                                    ? "verified_user"
                                    : "auto_awesome"}
                              </span>
                              <span>{badge.label}</span>
                            </span>
                            <span className="sg-highlight-chevron" aria-hidden="true">
                              ›
                            </span>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>

                {!imageSearchItems && !wishlistOnly && products.length < totalProducts && (
                  <div className="sg-load-more-wrap">
                    <button
                      type="button"
                      className="sg-load-more-btn"
                      disabled={loadingMore}
                      onClick={() => void fetchProducts(page + 1, true)}
                    >
                      {loadingMore
                        ? "Loading more..."
                        : `Load More (${totalProducts - products.length} remaining)`}
                    </button>
                  </div>
                )}
              </>
            )}
              </>
            )}
          </section>
        </main>

        {isMobileSearchResultsMode ? (
          <div className="sg-search-results-bottom-bar">
            <button type="button" onClick={() => setSortOpen(true)}>
              <span className="material-symbols-outlined">swap_vert</span>Sort
            </button>
            <span aria-hidden="true" />
            <button type="button" onClick={() => openFiltersAtTab("Price")}>
              <span className="material-symbols-outlined">tune</span>Filter{activeFilterCount > 0 ? ` (${activeFilterCount})` : ""}
            </button>
          </div>
        ) : (
          <BuyerMobileBottomNav
            activeTab={isCategoryPlpMode ? "categories" : "home"}
            guestMode={guestSuffix === "?guest=1"}
            onHomePress={() => handleBottomNav("home")}
            onCategoriesPress={() => handleBottomNav("categories")}
          />
        )}
      </div>

      {/* TOAST */}
      {toast && (
        <div className={`sg-home-toast ${toast.tone}`} role="status">
          {toast.text}
        </div>
      )}

      {/* MODALS */}
      <SortModal
        open={sortOpen}
        activeSort={quickFilter}
        onSelect={(val) => {
          setImageSearchItems(null);
          setQuickFilter(val);
        }}
        onClose={() => setSortOpen(false)}
      />

      <PickerSheetModal
        open={categorySheetOpen}
        title="Select Category"
        options={categoryPickerOptions}
        selectedValue={filters.subcategory}
        onSelect={(val) => {
          setImageSearchItems(null);
          setFilters((prev) => ({ ...prev, subcategory: val }));
        }}
        onClose={() => setCategorySheetOpen(false)}
      />

      <PickerSheetModal
        open={genderSheetOpen}
        title="Select Gender"
        options={GENDER_OPTIONS}
        selectedValue={filters.gender}
        onSelect={(val) => {
          setImageSearchItems(null);
          setFilters((prev) => ({ ...prev, gender: val }));
        }}
        onClose={() => setGenderSheetOpen(false)}
      />

      <AdvancedFiltersModal
        open={advancedFilterOpen}
        value={filters}
        locations={locations}
        initialTab={advancedFilterTab}
        onApply={(next) => {
          setImageSearchItems(null);
          setFilters(next);
        }}
        onClearAll={clearAdvancedFilters}
        onClose={() => setAdvancedFilterOpen(false)}
      />

      <CartDrawerModal
        open={cartOpen}
        items={cartItems}
        isBuyerAuth={auth.isBuyer}
        submitting={cartSubmitting}
        onUpdateQty={(entry, nextQty) => void updateCartQty(entry, nextQty)}
        onRemoveItem={(entry) => void removeCartItem(entry)}
        onClearCart={() => void clearCart()}
        onSubmitRfq={submitCartRfq}
        onSignIn={() =>
          router.push(
            isMobileWebViewport()
              ? `/login?redirect=${encodeURIComponent("/buyer/products")}`
              : "/login"
          )
        }
        onClose={() => setCartOpen(false)}
      />

      <TrendingAllModal
        open={trendingAllOpen}
        creators={creators}
        onSelectCreator={(c) => void handlePressCreator(c)}
        onClose={() => setTrendingAllOpen(false)}
      />
      </div>
    </>
  );
}
