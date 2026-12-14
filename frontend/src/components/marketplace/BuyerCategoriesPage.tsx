"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { api } from "@/services/api";
import {
  computePriceInfo,
  readGuestCartEntries,
  readGuestWishlistIds,
  resolveMediaUrl,
  writeGuestCartEntries,
  writeGuestWishlistIds,
  type CartEntry,
  type MarketplaceProduct,
} from "./homeConfig";
import { CartDrawerModal } from "./HomeModals";
import {
  CATEGORY_MODULE_SCREENS,
  resolveCategoryScreenKey,
  type CategoryActionTarget,
  type CategoryScreenConfig,
  type CategoryScreenKey,
  type CategorySectionBlock,
  type CategoryTileItem,
} from "./categoryConfig";
import "@/app/guest-marketplace.css";
import "@/app/categories.css";

type CategoryHubSummary = {
  categories?: any[];
  productCounts?: Record<string, number>;
  supplierCounts?: Record<string, number>;
  capabilityCounts?: Record<string, number>;
};

type ServiceModalState = {
  title: string;
  subtitle: string;
  searchTerm: string;
  businessCategory?: string;
} | null;

type AuthSnapshot = {
  isAuthenticated: boolean;
  isBuyer: boolean;
  buyerOrgId: string;
};

function readAuthSnapshot(): AuthSnapshot {
  if (typeof window === "undefined") {
    return { isAuthenticated: false, isBuyer: false, buyerOrgId: "" };
  }
  const token = localStorage.getItem("sg_token");
  if (!token) return { isAuthenticated: false, isBuyer: false, buyerOrgId: "" };
  try {
    const rawMem = localStorage.getItem("sg_membership");
    const membership = rawMem ? JSON.parse(rawMem) : null;
    const role = String(membership?.role || "").toUpperCase();
    const orgId = String(membership?.organizationId || membership?.organization?.id || "");
    return {
      isAuthenticated: true,
      isBuyer: role === "BUYER" && Boolean(orgId),
      buyerOrgId: orgId,
    };
  } catch {
    return { isAuthenticated: true, isBuyer: false, buyerOrgId: "" };
  }
}

function formatListingLabel(count: number | undefined): string | null {
  if (typeof count !== "number" || Number.isNaN(count)) return null;
  if (count === 0) return "Custom Sourcing";
  return count === 1 ? "1 listing" : `${count} listings`;
}

export default function BuyerCategoriesPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rightScrollRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const [auth, setAuth] = useState<AuthSnapshot>({
    isAuthenticated: false,
    isBuyer: false,
    buyerOrgId: "",
  });

  const urlTab = searchParams.get("tab");
  const urlSubcategory = searchParams.get("subcategory") || "";
  const isGuestQuery = searchParams.get("guest") === "1";

  const [activeKey, setActiveKey] = useState<CategoryScreenKey>(() =>
    resolveCategoryScreenKey(urlTab)
  );
  const [selectedSubcategoryLabel, setSelectedSubcategoryLabel] = useState<string>(
    urlSubcategory
  );

  // Hub summary counts
  const [summary, setSummary] = useState<CategoryHubSummary | null>(null);
  const [summaryError, setSummaryError] = useState("");

  // Category search state
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  // Wishlist & Cart
  const [wishlistIds, setWishlistIds] = useState<string[]>([]);
  const [wishlistProducts, setWishlistProducts] = useState<MarketplaceProduct[]>([]);
  const [wishlistOpen, setWishlistOpen] = useState(false);
  const [cartItems, setCartItems] = useState<CartEntry[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [cartSubmitting, setCartSubmitting] = useState(false);

  // Service capability modal
  const [activeService, setActiveService] = useState<ServiceModalState>(null);
  const [serviceSuppliers, setServiceSuppliers] = useState<any[]>([]);
  const [serviceLoading, setServiceLoading] = useState(false);
  const [serviceError, setServiceError] = useState("");

  // Toast
  const [toast, setToast] = useState<{ text: string; tone: "ok" | "err" } | null>(null);
  const showToast = useCallback((text: string, tone: "ok" | "err" = "ok") => {
    setToast({ text, tone });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3000);
    return () => window.clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    setAuth(readAuthSnapshot());
  }, []);

  const guestMode = !auth.isAuthenticated || isGuestQuery;

  const activeConfig: CategoryScreenConfig = useMemo(
    () => CATEGORY_MODULE_SCREENS.find((s) => s.key === activeKey) || CATEGORY_MODULE_SCREENS[0],
    [activeKey]
  );

  // Keep active tab synced with URL parameters for browser Back/Forward navigation
  useEffect(() => {
    setActiveKey(resolveCategoryScreenKey(urlTab));
    setSelectedSubcategoryLabel(urlSubcategory);
  }, [urlTab, urlSubcategory]);

  const buildCategoriesUrl = useCallback(
    (tab: CategoryScreenKey, subcategory?: string) => {
      const qs = new URLSearchParams();
      qs.set("tab", tab);
      if (subcategory) qs.set("subcategory", subcategory);
      if (guestMode) qs.set("guest", "1");
      return `/buyer/categories?${qs.toString()}`;
    },
    [guestMode]
  );

  const buildHomeUrl = useCallback(
    (extraParams?: Record<string, string>) => {
      const qs = new URLSearchParams();
      if (extraParams) {
        Object.entries(extraParams).forEach(([k, v]) => {
          if (v) qs.set(k, v);
        });
      }
      if (guestMode) qs.set("guest", "1");
      const s = qs.toString();
      return s ? `/buyer/products?${s}` : "/buyer/products";
    },
    [guestMode]
  );

  const buildCategoryPlpUrl = useCallback(
    (params: Record<string, string>, label: string) => {
      const qs = new URLSearchParams();
      qs.set("mode", "category");
      if (label) qs.set("label", label);
      Object.entries(params).forEach(([k, v]) => {
        if (v) qs.set(k, v);
      });
      if (guestMode) qs.set("guest", "1");
      return `/buyer/products?${qs.toString()}`;
    },
    [guestMode]
  );

  // Load `/category-hub` summary with `/marketplace-categories` fallback
  const loadSummary = useCallback(async () => {
    setSummaryError("");
    try {
      const data = await api.get<CategoryHubSummary>("/category-hub");
      setSummary(data);
    } catch (err: any) {
      const msg = err?.message || "";
      if (/route not found|not found|404/i.test(msg)) {
        try {
          const fallback = await api.get<{
            categories?: any[];
            supplierSourcing?: any[];
            productGarment?: any[];
          }>("/marketplace-categories");
          setSummary({
            categories: Array.isArray(fallback?.categories)
              ? fallback.categories
              : [...(fallback?.supplierSourcing || []), ...(fallback?.productGarment || [])],
            productCounts: {},
            supplierCounts: {},
            capabilityCounts: {},
          });
        } catch (fallbackErr: any) {
          setSummaryError(fallbackErr?.message || "Unable to load category data");
        }
      } else {
        setSummaryError(msg || "Unable to load category data");
      }
    }
  }, []);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary]);

  // Wishlist & Cart loading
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
      // preserve state
    }
  }, [auth.isBuyer, auth.buyerOrgId]);

  useEffect(() => {
    void loadWishlistAndCart();
  }, [loadWishlistAndCart]);

  useEffect(() => {
    if (!wishlistOpen || wishlistIds.length === 0) {
      if (wishlistIds.length === 0) setWishlistProducts([]);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const res = await api.get<{ items?: MarketplaceProduct[] }>("/products?limit=60");
        const pool = Array.isArray(res?.items) ? res.items : [];
        const set = new Set(wishlistIds);
        if (!cancelled) setWishlistProducts(pool.filter((p) => set.has(p.id)));
      } catch {
        // ignore
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [wishlistOpen, wishlistIds]);

  const handleSelectTab = useCallback(
    (nextKey: CategoryScreenKey, preselectSub?: string) => {
      router.push(buildCategoriesUrl(nextKey, preselectSub));
      if (rightScrollRef.current) {
        rightScrollRef.current.scrollTo({ top: 0, behavior: "smooth" });
      }
    },
    [buildCategoriesUrl, router]
  );

  const handleBackPress = useCallback(() => {
    if (selectedSubcategoryLabel) {
      router.push(buildCategoriesUrl(activeKey));
      return;
    }
    if (window.history.length > 1) {
      router.back();
      return;
    }
    if (activeKey !== "all-categories") {
      router.push(buildCategoriesUrl("all-categories"));
      return;
    }
    router.push(buildHomeUrl());
  }, [activeKey, buildCategoriesUrl, buildHomeUrl, router, selectedSubcategoryLabel]);

  const loadServiceSuppliers = useCallback(async (searchTerm: string) => {
    setServiceLoading(true);
    setServiceError("");
    try {
      const rows = await api.get<any[]>(`/suppliers?q=${encodeURIComponent(searchTerm)}`);
      setServiceSuppliers(Array.isArray(rows) ? rows : []);
    } catch (err: any) {
      setServiceSuppliers([]);
      setServiceError(err?.message || "Unable to load matching suppliers");
    } finally {
      setServiceLoading(false);
    }
  }, []);

  // Tile click -> navigates to Category PLP (`/buyer/products?mode=category&...`) or switches tab / service modal
  const handleTileAction = useCallback(
    (tile: CategoryTileItem) => {
      const action: CategoryActionTarget = tile.action;
      if (action.type === "tab") {
        handleSelectTab(action.tab, action.preselectSubcategory);
        return;
      }

      if (action.type === "products") {
        router.push(buildCategoryPlpUrl(action.params, action.label));
        return;
      }

      if (action.type === "rfq") {
        if (!auth.isAuthenticated) {
          router.push("/login");
          return;
        }
        router.push(
          `/rfqs?category=${encodeURIComponent(action.category)}&productName=${encodeURIComponent(
            action.productName
          )}`
        );
        return;
      }

      if (action.type === "service_modal") {
        setActiveService({
          title: action.title,
          subtitle: action.subtitle,
          searchTerm: action.searchTerm,
          businessCategory: action.businessCategory,
        });
        void loadServiceSuppliers(action.searchTerm);
      }
    },
    [auth.isAuthenticated, buildCategoryPlpUrl, handleSelectTab, loadServiceSuppliers, router]
  );

  // Category & Subcategory Search
  const categorySearchMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const hits: Array<{
      key: CategoryScreenKey;
      label: string;
      parent: string;
      item?: CategoryTileItem;
    }> = [];
    for (const screen of CATEGORY_MODULE_SCREENS) {
      if (
        screen.headerTitle.toLowerCase().includes(q) ||
        screen.sidebarLabel.toLowerCase().includes(q)
      ) {
        hits.push({ key: screen.key, label: screen.headerTitle, parent: "Category" });
      }
      for (const sec of screen.sections) {
        for (const it of sec.items) {
          if (it.label.toLowerCase().includes(q)) {
            hits.push({
              key: screen.key,
              label: it.label,
              parent: screen.headerTitle,
              item: it,
            });
          }
        }
      }
    }
    return hits.slice(0, 12);
  }, [searchQuery]);

  const handleOpenProduct = useCallback(
    (product: MarketplaceProduct) => {
      const suffix = guestMode ? "?guest=1" : "";
      router.push(`/buyer/products/${encodeURIComponent(product.id)}${suffix}`);
    },
    [guestMode, router]
  );

  const toggleWishlist = useCallback(
    async (productId: string) => {
      const exists = wishlistIds.includes(productId);
      const next = exists
        ? wishlistIds.filter((id) => id !== productId)
        : [...wishlistIds, productId];
      setWishlistIds(next);

      if (!auth.isBuyer) {
        writeGuestWishlistIds(next);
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
      } catch (err: any) {
        setWishlistIds(wishlistIds);
        showToast(err?.message || "Could not update wishlist", "err");
      }
    },
    [auth.isBuyer, showToast, wishlistIds]
  );

  const updateCartQty = useCallback(
    async (entry: CartEntry, nextQty: number) => {
      if (!auth.isBuyer) {
        const updated = cartItems.map((c) => (c.id === entry.id ? { ...c, quantity: nextQty } : c));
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
      } catch (err: any) {
        showToast(err?.message || "Failed to update quantity", "err");
      }
    },
    [auth.buyerOrgId, auth.isBuyer, cartItems, loadWishlistAndCart, showToast]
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
        showToast("Removed from cart");
      } catch (err: any) {
        showToast(err?.message || "Failed to remove item", "err");
      }
    },
    [auth.buyerOrgId, auth.isBuyer, cartItems, loadWishlistAndCart, showToast]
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
      showToast("Cart cleared");
    } catch (err: any) {
      showToast(err?.message || "Failed to clear cart", "err");
    }
  }, [auth.buyerOrgId, auth.isBuyer, showToast]);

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
    [auth.buyerOrgId, auth.isBuyer, cartItems, loadWishlistAndCart, showToast]
  );

  const activeCountMeta = useMemo(() => {
    if (!summary) return null;
    if (activeConfig.countCategoryKey && summary.productCounts) {
      return formatListingLabel(summary.productCounts[activeConfig.countCategoryKey]);
    }
    if (activeConfig.key === "manufacturing" && summary.supplierCounts) {
      const totalSup = Object.values(summary.supplierCounts).reduce((a, b) => a + b, 0);
      return totalSup > 0 ? `${totalSup} verified partners` : null;
    }
    return null;
  }, [activeConfig, summary]);

  const renderTileCard = (item: CategoryTileItem, section: CategorySectionBlock) => {
    const isHighlighted =
      Boolean(selectedSubcategoryLabel) &&
      selectedSubcategoryLabel.toLowerCase() === item.label.toLowerCase();

    if (section.layout === "segment2x2") {
      return (
        <button
          key={item.id}
          type="button"
          className="sg-seg-card"
          onClick={() => handleTileAction(item)}
        >
          <span className="sg-seg-text-col">
            <span className="sg-seg-title">{item.label}</span>
            <span className="sg-seg-explore">
              <span>Explore</span>
              <span aria-hidden="true">→</span>
            </span>
          </span>
          {item.image && (
            <span className="sg-seg-img-wrap">
              <img src={item.image} alt={item.label} loading="lazy" />
            </span>
          )}
        </button>
      );
    }

    if (section.layout === "iconRow4") {
      return (
        <button
          key={item.id}
          type="button"
          className={`sg-icon4-card ${isHighlighted ? "selected" : ""}`}
          onClick={() => handleTileAction(item)}
        >
          <span className="sg-icon4-circle">
            <span className="material-symbols-outlined">
              {item.icon || "category"}
            </span>
          </span>
          <span className="sg-grid4-label">{item.label}</span>
        </button>
      );
    }

    if (section.layout === "grid3") {
      return (
        <button
          key={item.id}
          type="button"
          className={`sg-grid3-card ${isHighlighted ? "selected" : ""}`}
          onClick={() => handleTileAction(item)}
        >
          <span className="sg-grid3-img-box">
            {item.image ? (
              <img src={item.image} alt={item.label} loading="lazy" />
            ) : (
              <span className="material-symbols-outlined">
                {item.icon || "category"}
              </span>
            )}
          </span>
          <span className="sg-grid3-label">{item.label}</span>
        </button>
      );
    }

    return (
      <button
        key={item.id}
        type="button"
        className={`sg-grid4-card ${isHighlighted ? "selected" : ""}`}
        onClick={() => handleTileAction(item)}
      >
        <span className="sg-grid4-img-box">
          {item.image ? (
            <img src={item.image} alt={item.label} loading="lazy" />
          ) : (
            <span className="sg-grid4-icon-inner">
              <span className="material-symbols-outlined">
                {item.icon || "category"}
              </span>
            </span>
          )}
        </span>
        <span className="sg-grid4-label">{item.label}</span>
      </button>
    );
  };

  return (
    <div className="sg-cat-viewport">
      <div className="sg-cat-shell">
        {/* A. FIXED TOP BRAND HEADER */}
        <header className="sg-home-header">
          <button
            type="button"
            className="sg-brand-wordmark"
            onClick={() => router.push(buildHomeUrl())}
            aria-label="STITCHGRID Home"
          >
            <span className="sg-wordmark-stitch">STITCH</span>
            <span className="sg-wordmark-grid">GRID</span>
          </button>

          <div className="sg-header-actions">
            <button
              type="button"
              className="sg-header-icon-btn"
              onClick={() => router.push(auth.isBuyer ? "/buyer/wishlist" : "/buyer/wishlist?guest=1")}
              aria-label={`Saved Wishlist (${wishlistIds.length})`}
            >
              <svg viewBox="0 0 24 24" className="sg-header-svg" aria-hidden="true">
                <path
                  d="M12 20.6l-1.45-1.32C5.4 14.56 2 11.48 2 7.75 2 4.72 4.42 2.4 7.45 2.4c1.74 0 3.41.81 4.55 2.09C13.14 3.21 14.81 2.4 16.55 2.4 19.58 2.4 22 4.72 22 7.75c0 3.73-3.4 6.81-8.55 11.54L12 20.6z"
                  fill={wishlistOpen ? "#5B13EC" : "none"}
                  stroke={wishlistOpen ? "#5B13EC" : "#111827"}
                  strokeWidth="1.9"
                />
              </svg>
              {wishlistIds.length > 0 && <span className="sg-wishlist-dot" aria-hidden="true" />}
            </button>

            <button
              type="button"
              className="sg-header-icon-btn"
              onClick={() => router.push(`/buyer/cart${guestMode ? "?guest=1" : ""}`)}
              aria-label={`Cart (${cartItems.length})`}
            >
              <svg viewBox="0 0 24 24" className="sg-header-svg" aria-hidden="true">
                <path
                  d="M3 4h2.2l1.9 9.2a1.2 1.2 0 0 0 1.18.96h8.95a1.2 1.2 0 0 0 1.16-.9l1.45-5.76H6.1"
                  fill="none"
                  stroke="#111827"
                  strokeWidth="1.9"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <circle cx="9.2" cy="19.2" r="1.45" fill="#111827" />
                <circle cx="17.2" cy="19.2" r="1.45" fill="#111827" />
              </svg>
              <span className="sg-cart-badge">{cartItems.length}</span>
            </button>
          </div>
        </header>

        {/* B. CATEGORY SUBHEADER */}
        <div className="sg-cat-subheader">
          <div className="sg-cat-subheader-left">
            {(activeConfig.showBackArrow || selectedSubcategoryLabel) && (
              <button
                type="button"
                className="sg-cat-back-btn"
                onClick={handleBackPress}
                aria-label="Back to previous category"
              >
                <span className="material-symbols-outlined">arrow_back</span>
              </button>
            )}
            <h1>{activeConfig.headerTitle}</h1>
          </div>

          <button
            type="button"
            className={`sg-cat-search-toggle ${searchOpen ? "active" : ""}`}
            onClick={() => {
              const next = !searchOpen;
              setSearchOpen(next);
              if (next) {
                window.setTimeout(() => searchInputRef.current?.focus(), 60);
              } else {
                setSearchQuery("");
              }
            }}
            aria-label="Search categories and products"
          >
            <svg viewBox="0 0 24 24" className="sg-cat-search-svg" aria-hidden="true">
              <circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" strokeWidth="2.1" />
              <path d="M16.5 16.5L21 21" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
            </svg>
          </button>
        </div>

        {/* EXPANDABLE CATEGORY SEARCH BAR */}
        {searchOpen && (
          <div className="sg-cat-search-bar">
            <form
              className="sg-cat-search-input-wrap"
              onSubmit={(e) => {
                e.preventDefault();
                const q = searchQuery.trim();
                if (!q) return;
                router.push(buildCategoryPlpUrl({ q }, q));
              }}
            >
              <span className="material-symbols-outlined">search</span>
              <input
                ref={searchInputRef}
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search categories, hoodies, cotton, zippers..."
                aria-label="Search categories and subcategories"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="Clear category search"
                >
                  <span className="material-symbols-outlined">close</span>
                </button>
              )}
            </form>

            {categorySearchMatches.length > 0 && (
              <div className="sg-cat-search-chips">
                {categorySearchMatches.map((m, idx) => (
                  <button
                    key={`${m.key}-${m.label}-${idx}`}
                    type="button"
                    className="sg-cat-match-chip"
                    onClick={() => {
                      setSearchOpen(false);
                      if (m.item) {
                        handleTileAction(m.item);
                      } else {
                        handleSelectTab(m.key);
                      }
                    }}
                  >
                    <strong>{m.label}</strong>
                    <span>{m.parent}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* API ERROR STRIP */}
        {summaryError && (
          <div className="sg-cat-error-strip">
            <span>{summaryError}</span>
            <button type="button" onClick={() => void loadSummary()}>
              Retry
            </button>
          </div>
        )}

        {/* C & D. SPLIT SIDEBAR + DYNAMIC RIGHT CONTENT */}
        <div className="sg-cat-split">
          <aside className="sg-cat-sidebar" role="tablist" aria-label="Category sections">
            {CATEGORY_MODULE_SCREENS.map((tab) => {
              const isActive = tab.key === activeKey;
              const isForYou = tab.key === "all-categories";
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  className={`sg-sb-item ${isActive ? "active" : ""}`}
                  onClick={() => handleSelectTab(tab.key)}
                >
                  {isActive && <span className="sg-sb-indicator" aria-hidden="true" />}
                  <span
                    className={`sg-sb-thumb ${isActive ? "active" : ""} ${
                      isForYou && isActive ? "for-you-active" : ""
                    }`}
                  >
                    {tab.sidebarImage ? (
                      <img src={tab.sidebarImage} alt={tab.sidebarLabel} />
                    ) : isForYou ? (
                      <svg viewBox="0 0 24 24" className="sg-sb-bag-svg" aria-hidden="true">
                        <path
                          d="M6.5 8h11l1.1 11.2a1.3 1.3 0 0 1-1.3 1.4H6.7a1.3 1.3 0 0 1-1.3-1.4L6.5 8Z"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.9"
                          strokeLinejoin="round"
                        />
                        <path
                          d="M9 8V6.8a3 3 0 0 1 6 0V8"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.9"
                          strokeLinecap="round"
                        />
                      </svg>
                    ) : (
                      <span className="material-symbols-outlined">
                        {tab.sidebarIcon || "category"}
                      </span>
                    )}
                  </span>
                  <span className="sg-sb-label">{tab.sidebarLabel}</span>
                </button>
              );
            })}
          </aside>

          <main ref={rightScrollRef} className="sg-cat-content">
            {activeConfig.sections.map((section, idx) => (
              <section key={`${activeConfig.key}-${section.title}`} className="sg-cat-sec-block">
                <div className="sg-cat-sec-head">
                  <h2>{section.title}</h2>
                  {idx === 0 && (
                    <div className="sg-cat-head-actions">
                      {activeCountMeta ? (
                        <span className="sg-cat-meta-count">{activeCountMeta}</span>
                      ) : null}
                      {activeConfig.key !== "all-categories" && (
                        <button
                          type="button"
                          className="sg-cat-view-all-pill"
                          onClick={() =>
                            router.push(
                              buildCategoryPlpUrl(
                                activeConfig.defaultProductParams,
                                activeConfig.headerTitle
                              )
                            )
                          }
                        >
                          View All →
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <div
                  className={
                    section.layout === "grid3"
                      ? "sg-grid3-wrap"
                      : section.layout === "segment2x2"
                        ? "sg-seg-wrap"
                        : "sg-grid4-wrap"
                  }
                >
                  {section.items.map((item) => renderTileCard(item, section))}
                </div>
              </section>
            ))}
          </main>
        </div>

        {/* E. FIXED BOTTOM NAVIGATION */}
        <nav className="sg-bottom-nav" aria-label="Primary navigation">
          <button
            type="button"
            className="sg-nav-item"
            onClick={() => router.push(buildHomeUrl())}
          >
            <svg viewBox="0 0 24 24" className="sg-nav-svg" aria-hidden="true">
              <path
                d="M12 3.2L3.5 10.2V20.5h5.8v-5.8h5.4v5.8h5.8V10.2L12 3.2Z"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.85"
                strokeLinejoin="round"
              />
            </svg>
            <span>Home</span>
          </button>

          <button
            type="button"
            className="sg-nav-item active"
            onClick={() => handleSelectTab("all-categories")}
          >
            <svg viewBox="0 0 24 24" className="sg-nav-svg" aria-hidden="true">
              <rect x="3.5" y="3.5" width="7.2" height="7.2" rx="1.4" fill="currentColor" />
              <rect x="13.3" y="3.5" width="7.2" height="7.2" rx="1.4" fill="currentColor" />
              <rect x="3.5" y="13.3" width="7.2" height="7.2" rx="1.4" fill="currentColor" />
              <rect x="13.3" y="13.3" width="7.2" height="7.2" rx="1.4" fill="currentColor" />
            </svg>
            <span>Categories</span>
          </button>

          <button
            type="button"
            className="sg-nav-item"
            onClick={() => router.push(auth.isAuthenticated ? "/orders" : "/login")}
          >
            <svg viewBox="0 0 24 24" className="sg-nav-svg" aria-hidden="true">
              <path
                d="M12 2.8L4 7.2v9.6l8 4.4 8-4.4V7.2l-8-4.4Zm0 0v8.6m0 0l8-4.2m-8 4.2L4 7.2"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <span>Orders</span>
          </button>

          <button
            type="button"
            className="sg-nav-item"
            onClick={() => router.push(auth.isAuthenticated ? "/messages" : "/login")}
          >
            <svg viewBox="0 0 24 24" className="sg-nav-svg" aria-hidden="true">
              <path
                d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v9a2.5 2.5 0 0 1-2.5 2.5H9l-5 4V5.5Z"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinejoin="round"
              />
              <path d="M8 8.5h8M8 12h5.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
            <span>Chats</span>
          </button>

          <button
            type="button"
            className="sg-nav-item"
            onClick={() => router.push(auth.isAuthenticated ? "/settings" : "/login")}
          >
            <svg viewBox="0 0 24 24" className="sg-nav-svg" aria-hidden="true">
              <circle cx="12" cy="8" r="3.6" fill="none" stroke="currentColor" strokeWidth="1.9" />
              <path
                d="M5 20a7 7 0 0 1 14 0"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.9"
                strokeLinecap="round"
              />
            </svg>
            <span>Profile</span>
          </button>
        </nav>

        {toast && (
          <div className={`sg-home-toast ${toast.tone}`} role="status">
            {toast.text}
          </div>
        )}
      </div>

      {/* LIVE SERVICE / SUPPLIER CAPABILITY MODAL */}
      {activeService && (
        <div className="sg-sheet-backdrop" onClick={() => setActiveService(null)}>
          <div
            className="sg-sheet-panel sg-service-modal"
            role="dialog"
            aria-modal="true"
            aria-label={activeService.title}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sg-sheet-handle" />
            <div className="sg-sheet-header">
              <div>
                <h3>{activeService.title}</h3>
                <p className="sg-svc-subtitle">{activeService.subtitle}</p>
              </div>
              <button
                type="button"
                onClick={() => setActiveService(null)}
                aria-label="Close service details"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <div className="sg-svc-body">
              {serviceLoading ? (
                <div className="sg-svc-state">
                  <p>Finding verified suppliers for {activeService.title}...</p>
                </div>
              ) : serviceError ? (
                <div className="sg-svc-state">
                  <p>{serviceError}</p>
                  <button
                    type="button"
                    onClick={() => void loadServiceSuppliers(activeService.searchTerm)}
                  >
                    Try Again
                  </button>
                </div>
              ) : serviceSuppliers.length === 0 ? (
                <div className="sg-svc-empty">
                  <span className="material-symbols-outlined">factory</span>
                  <h4>Custom Sourcing Ready</h4>
                  <p>
                    Submit an RFQ for {activeService.title} and connect with verified STITCHGRID
                    manufacturers.
                  </p>
                </div>
              ) : (
                <div className="sg-svc-list">
                  <span className="sg-svc-cap-label">
                    Verified Matching Suppliers ({serviceSuppliers.length})
                  </span>
                  {serviceSuppliers.slice(0, 6).map((sup) => {
                    const org = sup?.organization || {};
                    const orgName = org.name || "Verified STITCHGRID Supplier";
                    const loc = [org.city, org.country].filter(Boolean).join(", ") || "India";
                    return (
                      <div key={sup.id || org.id || orgName} className="sg-svc-sup-card">
                        <div>
                          <strong>{orgName}</strong>
                          <p>
                            {loc}
                            {sup?.minOrderQuantity ? ` • MOQ ${sup.minOrderQuantity}` : ""}
                            {sup?.leadTimeDays ? ` • ${sup.leadTimeDays}d lead` : ""}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const title = activeService.title;
                            const biz = activeService.businessCategory || "Manufacturing";
                            setActiveService(null);
                            if (!auth.isAuthenticated) {
                              router.push("/login");
                              return;
                            }
                            router.push(
                              `/rfqs?supplierOrgId=${encodeURIComponent(
                                org.id || ""
                              )}&productCategory=${encodeURIComponent(
                                biz
                              )}&productName=${encodeURIComponent(title)}`
                            );
                          }}
                        >
                          Send RFQ
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="sg-svc-footer">
              <button
                type="button"
                className="sg-filter-cancel-btn"
                onClick={() => {
                  const current = activeService;
                  setActiveService(null);
                  router.push(
                    buildCategoryPlpUrl(
                      {
                        q: current.searchTerm,
                        ...(current.businessCategory
                          ? { businessCategory: current.businessCategory }
                          : {}),
                      },
                      current.title
                    )
                  );
                }}
              >
                Browse Catalog
              </button>
              <button
                type="button"
                className="sg-filter-apply-btn"
                onClick={() => {
                  const current = activeService;
                  setActiveService(null);
                  if (!auth.isAuthenticated) {
                    router.push("/login");
                    return;
                  }
                  router.push(
                    `/rfqs?productCategory=${encodeURIComponent(
                      current.businessCategory || "Manufacturing"
                    )}&productName=${encodeURIComponent(current.title)}`
                  );
                }}
              >
                Request Quote
              </button>
            </div>
          </div>
        </div>
      )}

      {/* WISHLIST DRAWER MODAL */}
      {wishlistOpen && (
        <div className="sg-sheet-backdrop" onClick={() => setWishlistOpen(false)}>
          <div
            className="sg-cart-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Saved Wishlist"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sg-sheet-header">
              <h3>Saved Wishlist ({wishlistIds.length})</h3>
              <button
                type="button"
                onClick={() => setWishlistOpen(false)}
                aria-label="Close wishlist"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            {wishlistIds.length === 0 ? (
              <div className="sg-cart-empty">
                <span className="material-symbols-outlined">favorite_border</span>
                <h4>Your wishlist is empty</h4>
                <p>Tap the heart icon on any product card to shortlist suppliers and styles.</p>
              </div>
            ) : (
              <div className="sg-cart-scroll">
                <div className="sg-cart-list">
                  {wishlistProducts.map((p) => {
                    const img = resolveMediaUrl(p.imageUrl || p.images?.[0]?.imageUrl || "");
                    const { price, unit } = computePriceInfo(p);
                    return (
                      <div
                        key={p.id}
                        className="sg-cart-item"
                        style={{ cursor: "pointer" }}
                        onClick={() => {
                          setWishlistOpen(false);
                          void handleOpenProduct(p);
                        }}
                      >
                        <div className="sg-cart-thumb">
                          {img ? <img src={img} alt={p.name} /> : null}
                        </div>
                        <div className="sg-cart-item-body">
                          <div className="sg-cart-item-top">
                            <h5>{p.name}</h5>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                void toggleWishlist(p.id);
                              }}
                              aria-label={`Remove ${p.name}`}
                            >
                              <span className="material-symbols-outlined">delete_outline</span>
                            </button>
                          </div>
                          <p className="sg-cart-item-meta">
                            {price} / {unit}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* CART DRAWER MODAL */}
      <CartDrawerModal
        open={cartOpen}
        items={cartItems}
        isBuyerAuth={auth.isBuyer}
        submitting={cartSubmitting}
        onUpdateQty={(entry, nextQty) => void updateCartQty(entry, nextQty)}
        onRemoveItem={(entry) => void removeCartItem(entry)}
        onClearCart={() => void clearCart()}
        onSubmitRfq={submitCartRfq}
        onSignIn={() => router.push("/login")}
        onClose={() => setCartOpen(false)}
      />
    </div>
  );
}
