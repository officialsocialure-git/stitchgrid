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
  type CartVariantSelections,
  type MarketplaceProduct,
  type ProductOffer,
} from "./homeConfig";
import { CartDrawerModal } from "./HomeModals";
import {
  DirectOrderRfqModal,
  FactoryGalleryModal,
  KeyAttributesModal,
  SupplierAndReviewsModal,
  VariantCartModal,
  formatMoney,
  pluralizeUnit,
  type PdpMedia,
  type PdpReview,
} from "./ProductDetailModals";
import "@/app/guest-marketplace.css";
import "@/app/product-detail.css";

type ProductDetailPayload = MarketplaceProduct & {
  supplierBusinessMedia?: PdpMedia[];
  supplierProfile?: {
    id: string;
    organizationId: string;
    description?: string | null;
    yearsInBusiness?: number | null;
    productionCapacity?: number | null;
    minimumOrderQuantity?: number | null;
    fabricMinimumOrderQuantity?: number | null;
    sampleDevelopment?: boolean;
    fabricManufacturingCapabilities?: Record<string, any> | null;
    trimManufacturingCapabilities?: Record<string, any> | null;
    certifications?: { id: string; name: string; issuer?: string | null; status: string }[];
    organization?: {
      id: string;
      name: string;
      city?: string | null;
      country?: string | null;
      address?: string | null;
      businessType?: string | null;
      verificationStatus: string;
      businessMedia?: PdpMedia[];
    };
  };
  productRating?: { average: number | null; count: number };
  productReviews?: PdpReview[];
  supplierRating?: { average: number | null; count: number };
  supplierReviews?: PdpReview[];
  moreFromVendor?: MarketplaceProduct[];
  relatedProducts?: MarketplaceProduct[];
};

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

function splitCsv(val?: string | null): string[] {
  return (val || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

function isPresent(val: unknown): boolean {
  if (val === null || val === undefined || val === "") return false;
  if (Array.isArray(val)) return val.length > 0;
  return true;
}

export default function BuyerProductDetailsPage({ productId }: { productId: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const galleryTrackRef = useRef<HTMLDivElement | null>(null);
  const pricePanelRef = useRef<HTMLDivElement | null>(null);
  const cartDoneTimerRef = useRef<number | null>(null);

  const [auth, setAuth] = useState<AuthSnapshot>({
    isAuthenticated: false,
    isBuyer: false,
    buyerOrgId: "",
  });

  const [product, setProduct] = useState<ProductDetailPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [titleExpanded, setTitleExpanded] = useState(false);

  // Selected inline variant choices
  const [selectedColor, setSelectedColor] = useState("");
  const [selectedSize, setSelectedSize] = useState("");
  const [selectedTrimFinish, setSelectedTrimFinish] = useState("");

  // Wishlist & Cart sync
  const [wishlistIds, setWishlistIds] = useState<string[]>([]);
  const [wishlistProducts, setWishlistProducts] = useState<MarketplaceProduct[]>([]);
  const [wishlistOpen, setWishlistOpen] = useState(false);
  const [cartItems, setCartItems] = useState<CartEntry[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [cartBusy, setCartBusy] = useState(false);
  const [cartDone, setCartDone] = useState(false);
  const [cartSubmitting, setCartSubmitting] = useState(false);

  // Interactive Sheets & Modals
  const [variantModalOpen, setVariantModalOpen] = useState(false);
  const [orderModalOpen, setOrderModalOpen] = useState(false);
  const [keyAttrOpen, setKeyAttrOpen] = useState(false);
  const [factoryModalOpen, setFactoryModalOpen] = useState(false);
  const [selectedFactoryPhoto, setSelectedFactoryPhoto] = useState<PdpMedia | null>(null);
  const [supplierModalState, setSupplierModalState] = useState<{
    open: boolean;
    tab: "Overview" | "Products" | "Reviews";
  }>({ open: false, tab: "Overview" });

  // Progressive Related & Vendor Feeds
  const [relatedFeed, setRelatedFeed] = useState<MarketplaceProduct[]>([]);
  const [relatedPage, setRelatedPage] = useState(1);
  const [relatedHasMore, setRelatedHasMore] = useState(false);
  const [relatedLoadingMore, setRelatedLoadingMore] = useState(false);
  const [vendorFeed, setVendorFeed] = useState<MarketplaceProduct[]>([]);
  const [vendorPage, setVendorPage] = useState(1);
  const [vendorHasMore, setVendorHasMore] = useState(false);
  const [vendorLoadingMore, setVendorLoadingMore] = useState(false);

  const [toast, setToast] = useState<{ text: string; tone: "ok" | "err" } | null>(null);
  const showToast = useCallback((text: string, tone: "ok" | "err" = "ok") => {
    setToast({ text, tone });
    window.setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 2800);
  }, []);

  useEffect(() => {
    setAuth(readAuthSnapshot());
    const syncAuth = () => setAuth(readAuthSnapshot());
    window.addEventListener("storage", syncAuth);
    window.addEventListener("sg_workspace_changed", syncAuth);
    return () => {
      window.removeEventListener("storage", syncAuth);
      window.removeEventListener("sg_workspace_changed", syncAuth);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (cartDoneTimerRef.current) window.clearTimeout(cartDoneTimerRef.current);
    };
  }, []);

  const guestSuffix = useMemo(() => {
    return !auth.isAuthenticated || searchParams.get("guest") === "1" ? "?guest=1" : "";
  }, [auth.isAuthenticated, searchParams]);

  const navigateToProduct = useCallback(
    (target: MarketplaceProduct) => {
      router.push(`/buyer/products/${encodeURIComponent(target.id)}${guestSuffix}`);
    },
    [guestSuffix, router]
  );

  // Fetch main product details
  const loadProduct = useCallback(async () => {
    if (!productId) return;
    setLoading(true);
    setError("");
    try {
      const detail = await api.get<ProductDetailPayload>(
        `/products/${encodeURIComponent(productId)}`
      );
      setProduct(detail);
      setActiveImageIndex(0);
      setTitleExpanded(false);
      if (galleryTrackRef.current) galleryTrackRef.current.scrollTo({ left: 0 });

      const initColors =
        detail.businessCategory === "Fabrics"
          ? Array.isArray(detail.fabricDetails?.colours)
            ? detail.fabricDetails!.colours.map(String)
            : splitCsv(detail.fabricDetails?.colours || detail.colors)
          : detail.businessCategory === "Trims"
            ? Array.isArray(detail.trimDetails?.colors)
              ? detail.trimDetails!.colors.map(String)
              : splitCsv(detail.trimDetails?.colors || detail.colors)
            : splitCsv(detail.colors);
      const initSizes =
        detail.businessCategory === "Trims"
          ? splitCsv(detail.trimDetails?.size)
          : splitCsv(detail.sizes);
      const initFinishes = splitCsv(detail.trimDetails?.finish);

      setSelectedColor(initColors[0] || "");
      setSelectedSize(initSizes[0] || "");
      setSelectedTrimFinish(initFinishes[0] || "");

      // Seed related & vendor feeds
      const initialRelated = Array.isArray(detail.relatedProducts)
        ? detail.relatedProducts.filter((p) => p.id !== detail.id)
        : [];
      setRelatedFeed(initialRelated);
      setRelatedPage(1);
      setRelatedHasMore(true);

      const initialVendor = Array.isArray(detail.moreFromVendor)
        ? detail.moreFromVendor.filter((p) => p.id !== detail.id)
        : [];
      setVendorFeed(initialVendor);
      setVendorPage(1);
      setVendorHasMore(initialVendor.length >= 8);
    } catch (err: any) {
      setProduct(null);
      setError(err?.message || "Unable to load product details.");
    } finally {
      setLoading(false);
    }
  }, [productId]);

  useEffect(() => {
    void loadProduct();
  }, [loadProduct]);

  // Also backfill Related Products if `relatedProducts` from strict itemType match was empty or small
  useEffect(() => {
    if (!product?.id || relatedFeed.length > 0) return;
    let cancelled = false;
    api
      .get<{ items?: MarketplaceProduct[]; pages?: number }>(
        `/products?businessCategory=${encodeURIComponent(
          product.businessCategory || "Garments"
        )}&page=1&limit=8&sort=NEWEST`
      )
      .then((res) => {
        if (cancelled) return;
        const fetched = (Array.isArray(res?.items) ? res.items : []).filter(
          (p) => p.id !== product.id
        );
        setRelatedFeed(fetched);
        setRelatedPage(1);
        setRelatedHasMore(1 < Number(res?.pages || 0));
      })
      .catch(() => {
        if (!cancelled) setRelatedHasMore(false);
      });
    return () => {
      cancelled = true;
    };
  }, [product?.id, product?.businessCategory, relatedFeed.length]);

  const loadMoreRelated = useCallback(async () => {
    if (!product || relatedLoadingMore || !relatedHasMore) return;
    setRelatedLoadingMore(true);
    try {
      const nextPage = relatedPage + 1;
      const res = await api.get<{ items?: MarketplaceProduct[]; pages?: number }>(
        `/products?businessCategory=${encodeURIComponent(
          product.businessCategory || "Garments"
        )}&page=${nextPage}&limit=8&sort=NEWEST`
      );
      const fetched = (Array.isArray(res?.items) ? res.items : []).filter(
        (p) => p.id !== product.id
      );
      setRelatedFeed((prev) => {
        const seen = new Set(prev.map((x) => x.id));
        return [...prev, ...fetched.filter((x) => !seen.has(x.id))];
      });
      setRelatedPage(nextPage);
      setRelatedHasMore(nextPage < Number(res?.pages || 0) && fetched.length > 0);
    } catch {
      setRelatedHasMore(false);
    } finally {
      setRelatedLoadingMore(false);
    }
  }, [product, relatedHasMore, relatedLoadingMore, relatedPage]);

  const loadMoreVendor = useCallback(async () => {
    const supplierProfileId = product?.supplierProfile?.id;
    if (!supplierProfileId || vendorLoadingMore || !vendorHasMore) return;
    setVendorLoadingMore(true);
    try {
      const nextPage = vendorPage + 1;
      const res = await api.get<{ items?: MarketplaceProduct[]; pages?: number }>(
        `/products?supplierProfileId=${encodeURIComponent(
          supplierProfileId
        )}&page=${nextPage}&limit=8&sort=NEWEST`
      );
      const fetched = (Array.isArray(res?.items) ? res.items : []).filter(
        (p) => p.id !== product?.id
      );
      setVendorFeed((prev) => {
        const seen = new Set(prev.map((x) => x.id));
        return [...prev, ...fetched.filter((x) => !seen.has(x.id))];
      });
      setVendorPage(nextPage);
      setVendorHasMore(nextPage < Number(res?.pages || 0) && fetched.length > 0);
    } catch {
      setVendorHasMore(false);
    } finally {
      setVendorLoadingMore(false);
    }
  }, [product?.id, product?.supplierProfile?.id, vendorHasMore, vendorLoadingMore, vendorPage]);

  // Load wishlist + cart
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
            variantSelections?: CartVariantSelections | null;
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
      // ignore transient error
    }
  }, [auth.buyerOrgId, auth.isBuyer]);

  useEffect(() => {
    void loadWishlistAndCart();
  }, [loadWishlistAndCart]);

  useEffect(() => {
    if (!wishlistOpen || wishlistIds.length === 0) {
      if (wishlistIds.length === 0) setWishlistProducts([]);
      return;
    }
    let cancelled = false;
    api
      .get<{ items?: MarketplaceProduct[] }>("/products?limit=60")
      .then((res) => {
        if (cancelled) return;
        const pool = Array.isArray(res?.items) ? res.items : [];
        const idSet = new Set(wishlistIds);
        setWishlistProducts(pool.filter((p) => idSet.has(p.id)));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [wishlistOpen, wishlistIds]);

  const toggleWishlist = useCallback(
    async (targetId: string) => {
      const exists = wishlistIds.includes(targetId);
      const nextIds = exists
        ? wishlistIds.filter((id) => id !== targetId)
        : [...wishlistIds, targetId];
      setWishlistIds(nextIds);

      if (!auth.isBuyer) {
        writeGuestWishlistIds(nextIds);
        showToast(exists ? "Removed from wishlist" : "Saved to wishlist");
        return;
      }

      try {
        if (exists) {
          await api.delete(`/product-favorites/${encodeURIComponent(targetId)}`);
          showToast("Removed from wishlist");
        } else {
          await api.put(`/product-favorites/${encodeURIComponent(targetId)}`, {});
          showToast("Saved to wishlist");
        }
      } catch (err: any) {
        setWishlistIds(wishlistIds);
        showToast(err?.message || "Could not update wishlist", "err");
      }
    },
    [auth.isBuyer, showToast, wishlistIds]
  );

  // Add to cart (preserving exact variantSelections for both Guest and Logged-in Buyer)
  const handleConfirmAddToCart = useCallback(
    async (quantity: number, variantSelections: CartVariantSelections) => {
      if (!product) return;
      setCartBusy(true);
      try {
        if (!auth.isBuyer) {
          const next = [...cartItems];
          const existingIdx = next.findIndex((c) => c.catalogItemId === product.id);
          if (existingIdx >= 0) {
            const existing = next[existingIdx];
            const prevLines = existing.variantSelections?.lines || [];
            const mergedMap = new Map(prevLines.map((l) => [l.variantKey, { ...l }]));
            for (const incomingLine of variantSelections.lines) {
              const cur = mergedMap.get(incomingLine.variantKey);
              if (cur) {
                mergedMap.set(incomingLine.variantKey, {
                  ...cur,
                  ...incomingLine,
                  quantity: cur.quantity + incomingLine.quantity,
                });
              } else {
                mergedMap.set(incomingLine.variantKey, { ...incomingLine });
              }
            }
            const mergedLines = [...mergedMap.values()];
            const mergedQty = mergedLines.reduce((sum, l) => sum + Number(l.quantity || 0), 0);
            next[existingIdx] = {
              ...existing,
              quantity: mergedQty || existing.quantity + quantity,
              variantSelections: { ...variantSelections, lines: mergedLines },
            };
          } else {
            next.unshift({
              id: `guest-${product.id}`,
              catalogItemId: product.id,
              quantity,
              variantSelections,
              product,
            });
          }
          setCartItems(next);
          writeGuestCartEntries(next);
        } else {
          await api.post("/cart/items", {
            buyerOrgId: auth.buyerOrgId,
            catalogItemId: product.id,
            quantity,
            variantSelections,
          });
          await loadWishlistAndCart();
        }
        setVariantModalOpen(false);
        setCartDone(true);
        if (cartDoneTimerRef.current) window.clearTimeout(cartDoneTimerRef.current);
        cartDoneTimerRef.current = window.setTimeout(() => setCartDone(false), 1800);
        showToast("Added to sourcing cart");
      } catch (err: any) {
        showToast(err?.message || "Unable to add to cart", "err");
      } finally {
        setCartBusy(false);
      }
    },
    [auth.buyerOrgId, auth.isBuyer, cartItems, loadWishlistAndCart, product, showToast]
  );

  // Cart Drawer actions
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

  // Chat with supplier action
  const handleChatWithSupplier = useCallback(async () => {
    const supplierOrgId = product?.supplierProfile?.organization?.id;
    if (!supplierOrgId) return;
    if (!auth.isBuyer) {
      router.push(`/login?redirect=${encodeURIComponent(`/buyer/products/${productId}`)}`);
      return;
    }
    try {
      await api.post("/conversations", {
        buyerOrgId: auth.buyerOrgId,
        supplierOrgId,
      });
      router.push("/messages");
    } catch (err: any) {
      showToast(err?.message || "Unable to open supplier conversation", "err");
    }
  }, [auth.buyerOrgId, auth.isBuyer, product?.supplierProfile?.organization?.id, productId, router, showToast]);

  // Share product action
  const handleShare = useCallback(async () => {
    if (!product) return;
    const shareUrl = typeof window !== "undefined" ? window.location.href : "";
    const orgName = product.supplierProfile?.organization?.name || "STITCHGRID Supplier";
    try {
      if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
        await navigator.share({
          title: product.name,
          text: `${product.name} by ${orgName} on STITCHGRID`,
          url: shareUrl,
        });
        return;
      }
      if (typeof navigator !== "undefined" && navigator.clipboard) {
        await navigator.clipboard.writeText(shareUrl);
        showToast("Product link copied");
      }
    } catch {
      // ignore user-cancelled share dialog
    }
  }, [product, showToast]);

  // Derived gallery images
  const galleryImages = useMemo(() => {
    if (!product) return [];
    const sortedImgs = [...(product.images || [])]
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
      .map((x) => x.imageUrl)
      .filter((v): v is string => Boolean(v));
    const unique = [...new Set([product.imageUrl, ...sortedImgs].filter((v): v is string => Boolean(v)))];
    return unique.map((u) => resolveMediaUrl(u)).filter(Boolean);
  }, [product]);

  const handleSelectThumb = (index: number) => {
    setActiveImageIndex(index);
    const track = galleryTrackRef.current;
    if (track) {
      track.scrollTo({
        left: index * track.clientWidth,
        behavior: "smooth",
      });
    }
  };

  const handleGalleryScroll = () => {
    const track = galleryTrackRef.current;
    if (!track || track.clientWidth <= 0) return;
    const idx = Math.round(track.scrollLeft / track.clientWidth);
    if (idx >= 0 && idx < galleryImages.length && idx !== activeImageIndex) {
      setActiveImageIndex(idx);
    }
  };

  // Offer & Unit computations
  const unit = useMemo(() => {
    if (!product) return "piece";
    if (product.businessCategory === "Fabrics") {
      return String(product.fabricDetails?.priceUnit || "meter").toLowerCase();
    }
    if (product.businessCategory === "Trims") {
      return String(product.trimDetails?.priceUnit || "piece").toLowerCase();
    }
    return "piece";
  }, [product]);

  const activeOffer: ProductOffer | null = useMemo(() => {
    const off = product?.offer;
    if (!off || !off.isActive) return null;
    const now = Date.now();
    const start = new Date(off.startsAt).getTime();
    const end = new Date(off.endsAt).getTime();
    if (now < start || now > end) return null;
    return off;
  }, [product]);

  const discountedUnitPrice = useCallback(
    (originalPrice: number | string, tierMinQty: number): number | null => {
      const original = Number(originalPrice);
      if (
        !activeOffer ||
        !Number.isFinite(original) ||
        original <= 0 ||
        (activeOffer.minQuantity != null && tierMinQty < Number(activeOffer.minQuantity))
      ) {
        return null;
      }
      const discount = Number(activeOffer.discountValue);
      const discounted =
        activeOffer.discountType === "PERCENTAGE"
          ? original * (1 - discount / 100)
          : original - discount;
      return discounted > 0 ? Math.round((discounted + Number.EPSILON) * 100) / 100 : null;
    },
    [activeOffer]
  );

  const offerDiscountLabel = activeOffer
    ? activeOffer.discountType === "PERCENTAGE"
      ? `${Number(activeOffer.discountValue)}% off`
      : `${formatMoney(activeOffer.discountValue, product?.currency)} off`
    : "";

  const offerEndLabel = activeOffer
    ? new Date(activeOffer.endsAt).toLocaleDateString("en-US", {
        day: "numeric",
        month: "short",
      })
    : "";

  const offerBannerText = activeOffer
    ? activeOffer.message?.trim()
      ? `${offerDiscountLabel} ends ${offerEndLabel} · ${activeOffer.message.trim()}`
      : `${offerDiscountLabel}${
          activeOffer.minQuantity
            ? ` on ${Number(activeOffer.minQuantity).toLocaleString("en-IN")}+ ${pluralizeUnit(
                unit,
                Number(activeOffer.minQuantity)
              )}`
            : ""
        } ends ${offerEndLabel}`
    : "";

  const offerBadgeSummary = activeOffer
    ? activeOffer.minQuantity
      ? `${offerDiscountLabel} | Orders ${Number(activeOffer.minQuantity).toLocaleString(
          "en-IN"
        )}+ ${pluralizeUnit(unit, Number(activeOffer.minQuantity))}`
      : `${offerDiscountLabel} | Lowest prices`
    : "";

  const displayedPriceTiers = useMemo(() => {
    const tiers = product?.priceTiers || [];
    if (!tiers.length) return [];
    const offerMin = activeOffer?.minQuantity ? Number(activeOffer.minQuantity) : null;
    if (!offerMin) {
      return tiers
        .slice(0, 5)
        .map((t) => ({ ...t, discountedPrice: discountedUnitPrice(t.unitPrice, Number(t.minQuantity)) }));
    }
    let sourceIdx = -1;
    tiers.forEach((t, idx) => {
      if (Number(t.minQuantity) <= offerMin) sourceIdx = idx;
    });
    if (sourceIdx < 0) {
      return tiers
        .slice(0, 5)
        .map((t) => ({ ...t, discountedPrice: discountedUnitPrice(t.unitPrice, Number(t.minQuantity)) }));
    }
    const sourceTier = tiers[sourceIdx];
    if (Number(sourceTier.minQuantity) === offerMin) {
      return tiers
        .slice(0, 5)
        .map((t) => ({ ...t, discountedPrice: discountedUnitPrice(t.unitPrice, Number(t.minQuantity)) }));
    }
    if (sourceTier.maxQuantity != null && offerMin > Number(sourceTier.maxQuantity)) {
      return tiers.slice(0, 5).map((t) => ({ ...t, discountedPrice: null }));
    }
    const nextTier = tiers[sourceIdx + 1];
    return [
      ...tiers.slice(0, sourceIdx).map((t) => ({ ...t, discountedPrice: null })),
      { ...sourceTier, maxQuantity: offerMin - 1, discountedPrice: null },
      {
        ...sourceTier,
        minQuantity: offerMin,
        maxQuantity: nextTier ? Number(nextTier.minQuantity) - 1 : sourceTier.maxQuantity ?? null,
        discountedPrice: discountedUnitPrice(sourceTier.unitPrice, offerMin),
      },
      ...tiers
        .slice(sourceIdx + 1, 5)
        .map((t) => ({ ...t, discountedPrice: discountedUnitPrice(t.unitPrice, Number(t.minQuantity)) })),
    ].slice(0, 5);
  }, [activeOffer, discountedUnitPrice, product?.priceTiers]);

  // Dynamic variants per category
  const garmentSizes = useMemo(() => splitCsv(product?.sizes), [product?.sizes]);
  const trimSizes = useMemo(() => splitCsv(product?.trimDetails?.size), [product?.trimDetails?.size]);
  const trimFinishes = useMemo(
    () => splitCsv(product?.trimDetails?.finish),
    [product?.trimDetails?.finish]
  );
  const variantColors = useMemo(() => {
    if (!product) return [];
    if (product.businessCategory === "Fabrics") {
      return Array.isArray(product.fabricDetails?.colours)
        ? product.fabricDetails!.colours.map(String)
        : splitCsv(product.fabricDetails?.colours || product.colors);
    }
    if (product.businessCategory === "Trims") {
      return Array.isArray(product.trimDetails?.colors)
        ? product.trimDetails!.colors.map(String)
        : splitCsv(product.trimDetails?.colors || product.colors);
    }
    return splitCsv(product.colors);
  }, [product]);

  // Supplier & media derivations
  const supplier = product?.supplierProfile;
  const org = supplier?.organization;
  const verified = org?.verificationStatus === "APPROVED";
  const mergedMedia = useMemo(() => {
    const productGallery = Array.isArray(product?.supplierBusinessMedia)
      ? product.supplierBusinessMedia
      : [];
    const embeddedMedia = Array.isArray(org?.businessMedia) ? org.businessMedia : [];
    const map = new Map<string, PdpMedia>();
    [...embeddedMedia, ...productGallery].forEach((m) => {
      if (m?.id && m?.url) map.set(m.id, m);
    });
    return [...map.values()];
  }, [org?.businessMedia, product?.supplierBusinessMedia]);

  const companyLogo = useMemo(
    () => mergedMedia.find((m) => String(m.mediaType).toUpperCase() === "COMPANY_LOGO"),
    [mergedMedia]
  );

  const factoryPhotos = useMemo(
    () =>
      mergedMedia
        .filter(
          (m) =>
            ["FACTORY_PHOTO", "COMPANY_PHOTO", "WORK_PROCESS"].includes(
              String(m.mediaType).toUpperCase()
            ) &&
            typeof m.url === "string" &&
            m.url.trim()
        )
        .sort((a, b) => (Number(a.sortOrder) || 0) - (Number(b.sortOrder) || 0)),
    [mergedMedia]
  );

  const factoryPhotoRows = useMemo(() => {
    const slice = factoryPhotos.slice(0, 6);
    const rows: { type: "full" | "pair"; photos: PdpMedia[] }[] = [];
    let i = 0;
    while (i < slice.length) {
      if (i % 3 === 0 || i === slice.length - 1) {
        rows.push({ type: "full", photos: [slice[i]] });
        i += 1;
      } else {
        rows.push({ type: "pair", photos: slice.slice(i, i + 2) });
        i += 2;
      }
    }
    return rows;
  }, [factoryPhotos]);

  // A1 Product Marketing Images
  const a1GalleryRows = useMemo(() => {
    const a1 = product?.productDetails?.a1Content;
    if (!a1) return [];
    const urls: string[] = [];
    if (a1.heroImageUrl) urls.push(a1.heroImageUrl);
    if (Array.isArray(a1.tiles)) {
      a1.tiles.forEach((tile: any) => {
        if (tile?.imageUrl) urls.push(tile.imageUrl);
      });
    }
    const list = urls.slice(0, 20);
    const rows: { type: "full" | "pair"; images: string[] }[] = [];
    let i = 0;
    while (i < list.length) {
      if (i % 3 === 0 || i === list.length - 1) {
        rows.push({ type: "full", images: [list[i]] });
        i += 1;
      } else {
        rows.push({ type: "pair", images: list.slice(i, i + 2) });
        i += 2;
      }
    }
    return rows;
  }, [product?.productDetails]);

  // Dynamic Key Attributes across all STITCHGRID categories (no raw JSON, no empty rows)
  const keyAttributes = useMemo<[string, string][]>(() => {
    if (!product) return [];
    const origin = [org?.city, org?.country].filter(Boolean).join(", ");
    const fabricWidth = product.fabricDetails?.width || product.trimDetails?.width;
    const gsmVal = product.gsm || product.fabricDetails?.gsm;
    const composition =
      product.material ||
      product.fabricDetails?.composition ||
      product.trimDetails?.material;
    const productCat = product.gender
      ? `${product.gender}${product.businessCategory ? ` · ${product.businessCategory}` : ""}`
      : product.businessCategory || "";

    const rawPairs: [string, unknown][] = [
      ["Place of Origin", origin],
      ["Style", product.productDetails?.style || product.itemType],
      ["Available Sizes", product.sizes || product.trimDetails?.size],
      ["Product Category", productCat],
      ["Color", Array.isArray(variantColors) && variantColors.length ? variantColors.join(", ") : product.colors],
      ["Garment Style", product.productDetails?.hoodieStyle || product.productDetails?.fitType],
      ["Neck Type", product.productDetails?.neckType],
      ["Sleeve Type", product.productDetails?.sleeveStyle],
      ["Fabric / Material", composition],
      ["GSM", gsmVal ? `${gsmVal} GSM` : ""],
      ["Width", fabricWidth],
      ["Finish", product.fabricDetails?.finish || product.trimDetails?.finish],
      ["Weave / Knit", product.fabricDetails?.weaveKnitType],
      ["Construction", product.fabricDetails?.construction],
      ["Yarn Count", product.fabricDetails?.yarnCount],
      ["Thickness", product.productDetails?.thickness || product.trimDetails?.thickness],
      ["Gauge", product.productDetails?.gauge || product.fabricDetails?.gauge],
      ["Shape / Design", product.trimDetails?.shape],
      ["Season", product.productDetails?.season],
      ["Pattern Type", product.productDetails?.patternType],
      ["Manufacturing Type", product.manufacturingType],
      [
        "Stock Availability",
        product.fabricDetails?.stockType ||
          product.trimDetails?.stockType ||
          product.productDetails?.stockType,
      ],
      ...(Array.isArray(product.productDetails?.customAttributes)
        ? product.productDetails!.customAttributes
            .filter(
              (attr: any) =>
                attr &&
                typeof attr.name === "string" &&
                typeof attr.value === "string" &&
                attr.name.trim() &&
                attr.value.trim()
            )
            .map((attr: any) => [attr.name.trim(), attr.value.trim()] as [string, unknown])
        : []),
    ];

    const seenLabels = new Set<string>();
    const filtered: [string, string][] = [];
    for (const [label, value] of rawPairs) {
      if (!isPresent(value)) continue;
      const key = label.toLowerCase();
      if (seenLabels.has(key)) continue;
      seenLabels.add(key);
      const formatted = Array.isArray(value)
        ? value.map(String).filter(Boolean).join(", ")
        : String(value).replace(/_/g, " ");
      if (formatted.trim()) filtered.push([label, formatted.trim()]);
    }
    return filtered;
  }, [org?.city, org?.country, product, variantColors]);

  // Delivery terms & fallback lead times
  const deliveryTerms = product?.productDetails?.deliveryTerms;
  const deliveryTiers = useMemo(() => {
    if (Array.isArray(deliveryTerms?.tiers)) {
      return deliveryTerms.tiers
        .filter(
          (t: any) =>
            Number(t.minQuantity) > 0 && (t.negotiable || Number(t.leadTimeDays) > 0)
        )
        .slice(0, 4);
    }
    const fallbackDays =
      product?.productDetails?.deliveryTimeDays ||
      product?.fabricDetails?.leadTime ||
      product?.trimDetails?.leadTime;
    if (fallbackDays) {
      return [
        {
          minQuantity: Math.max(1, Number(product?.moq) || 1),
          leadTimeDays: fallbackDays,
          negotiable: false,
        },
      ];
    }
    return [];
  }, [deliveryTerms, product?.fabricDetails?.leadTime, product?.moq, product?.productDetails?.deliveryTimeDays, product?.trimDetails?.leadTime]);

  const isWishlisted = Boolean(product?.id && wishlistIds.includes(product.id));
  const totalReviewsCount =
    (product?.supplierRating?.count ?? 0) || (product?.productRating?.count ?? 0);

  const visibleGridAttributes = keyAttributes.slice(0, 10);
  const fabricVariantSpecs = [
    product?.material || product?.fabricDetails?.composition
      ? `Composition: ${product?.material || product?.fabricDetails?.composition}`
      : "",
    product?.gsm || product?.fabricDetails?.gsm
      ? `${product?.gsm || product?.fabricDetails?.gsm} GSM`
      : "",
    product?.fabricDetails?.width ? `Width: ${product.fabricDetails.width}` : "",
    product?.fabricDetails?.weaveKnitType
      ? `${product.fabricDetails.weaveKnitType}`
      : "",
    product?.fabricDetails?.finish ? `Finish: ${product.fabricDetails.finish}` : "",
  ].filter(Boolean);

  return (
    <div className="sg-home-viewport">
      <div className="sg-home-shell sg-pdp-shell">
        {/* 2. STICKY HEADER */}
        <header className="sg-home-header">
          <button
            type="button"
            className="sg-brand-wordmark"
            onClick={() => router.push(`/buyer/products${guestSuffix}`)}
            aria-label="STITCHGRID Home"
          >
            <span className="sg-wordmark-stitch">STITCH</span>
            <span className="sg-wordmark-grid">GRID</span>
          </button>

          <div className="sg-header-actions">
            <button
              type="button"
              className="sg-header-icon-btn"
              onClick={() => setWishlistOpen(true)}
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
              onClick={() => router.push(`/buyer/cart${guestSuffix}`)}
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

        {/* BODY CONTENT */}
        {loading ? (
          <div className="sg-pdp-skeleton">
            <div className="sg-pdp-skel-hero" />
            <div className="sg-pdp-skel-thumbs">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="sg-pdp-skel-thumb" />
              ))}
            </div>
            <div className="sg-pdp-skel-line w75" />
            <div className="sg-pdp-skel-line w45" />
            <div className="sg-pdp-skel-box" />
            <div className="sg-pdp-skel-box" />
          </div>
        ) : !product ? (
          <div className="sg-pdp-error-state">
            <span className="material-symbols-outlined">error_outline</span>
            <p>{error || "Product not found or no longer available."}</p>
            <button type="button" className="sg-pdp-retry-btn" onClick={() => void loadProduct()}>
              Try again
            </button>
          </div>
        ) : (
          <main className="sg-pdp-scroll">
            {/* 3. MAIN PRODUCT IMAGE GALLERY */}
            <section className="sg-pdp-gallery" aria-label="Product images">
              {galleryImages.length > 0 ? (
                <div
                  ref={galleryTrackRef}
                  className="sg-pdp-gallery-track"
                  onScroll={handleGalleryScroll}
                >
                  {galleryImages.map((src, index) => (
                    <div key={`${src}-${index}`} className="sg-pdp-gallery-slide">
                      <img src={src} alt={`${product.name} view ${index + 1}`} />
                    </div>
                  ))}
                </div>
              ) : (
                <div className="sg-pdp-hero-placeholder">
                  <span className="material-symbols-outlined">checkroom</span>
                </div>
              )}

              <div className="sg-pdp-gallery-actions">
                <button
                  type="button"
                  className="sg-pdp-circle-btn"
                  onClick={() => void toggleWishlist(product.id)}
                  aria-label={isWishlisted ? "Remove from wishlist" : "Add to wishlist"}
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      d="M12 20.6l-1.45-1.32C5.4 14.56 2 11.48 2 7.75 2 4.72 4.42 2.4 7.45 2.4c1.74 0 3.41.81 4.55 2.09C13.14 3.21 14.81 2.4 16.55 2.4 19.58 2.4 22 4.72 22 7.75c0 3.73-3.4 6.81-8.55 11.54L12 20.6z"
                      fill={isWishlisted ? "#E11D48" : "none"}
                      stroke={isWishlisted ? "#E11D48" : "#17152A"}
                      strokeWidth="1.9"
                    />
                  </svg>
                </button>
                <button
                  type="button"
                  className="sg-pdp-circle-btn"
                  onClick={() => void handleShare()}
                  aria-label="Share product"
                >
                  <span className="material-symbols-outlined" style={{ fontSize: 17 }}>
                    share
                  </span>
                </button>
              </div>
            </section>

            {/* 4. SALE / PROMOTIONAL BANNER */}
            {activeOffer && (
              <button
                type="button"
                className="sg-pdp-offer-banner"
                onClick={() =>
                  pricePanelRef.current?.scrollIntoView({ behavior: "smooth", block: "center" })
                }
              >
                <span className="sg-pdp-offer-badge">
                  <span className="material-symbols-outlined">sell</span>
                  <span>SALE</span>
                </span>
                <span className="sg-pdp-offer-message">{offerBannerText}</span>
              </button>
            )}

            {/* THUMBNAIL STRIP */}
            {galleryImages.length > 0 && (
              <div className="sg-pdp-thumbs" aria-label="Product thumbnails">
                {galleryImages.map((src, index) => (
                  <button
                    key={`thumb-${src}-${index}`}
                    type="button"
                    className={`sg-pdp-thumb-btn ${activeImageIndex === index ? "active" : ""}`}
                    onClick={() => handleSelectThumb(index)}
                    aria-label={`View image ${index + 1}`}
                  >
                    <img src={src} alt={`${product.name} thumbnail ${index + 1}`} />
                  </button>
                ))}
              </div>
            )}

            {/* 5. PRODUCT INFORMATION */}
            <section className="sg-pdp-title-block">
              <button
                type="button"
                className="sg-pdp-title-btn"
                onClick={() => setTitleExpanded((v) => !v)}
                aria-expanded={titleExpanded}
              >
                <h1 className={`sg-pdp-title ${titleExpanded ? "expanded" : ""}`}>
                  {product.name}
                </h1>
                <span className="material-symbols-outlined sg-pdp-title-chevron">
                  {titleExpanded ? "keyboard_arrow_up" : "keyboard_arrow_down"}
                </span>
              </button>
              {titleExpanded && (
                <p className="sg-pdp-subtitle-meta">
                  {[product.itemType, product.businessCategory || "Product", product.gender]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              )}
              <button
                type="button"
                className="sg-pdp-reviews-link"
                onClick={() => setSupplierModalState({ open: true, tab: "Reviews" })}
              >
                See store reviews ({totalReviewsCount})
              </button>
            </section>

            {/* 6. PRICING & MOQ SECTION */}
            <section ref={pricePanelRef} className="sg-pdp-price-panel" aria-label="Pricing and MOQ">
              {activeOffer && (
                <span className="sg-pdp-price-badge">{offerBadgeSummary}</span>
              )}
              <div className="sg-pdp-tiers-row">
                {displayedPriceTiers.length > 0 ? (
                  displayedPriceTiers.slice(0, 3).map((tier, index, arr) => {
                    const discounted = tier.discountedPrice;
                    const minQty = Number(tier.minQuantity);
                    const nextTier = displayedPriceTiers[index + 1];
                    const derivedMax =
                      tier.maxQuantity != null
                        ? Number(tier.maxQuantity)
                        : nextTier && Number(nextTier.minQuantity) - 1 >= minQty
                          ? Number(nextTier.minQuantity) - 1
                          : null;
                    const moqCaption =
                      index === 0 && (derivedMax == null || minQty === 1 || arr.length > 1)
                        ? `Min. order: ${minQty.toLocaleString("en-IN")} ${pluralizeUnit(
                            unit,
                            minQty
                          )}`
                        : derivedMax != null
                          ? `${minQty.toLocaleString("en-IN")}–${derivedMax.toLocaleString(
                              "en-IN"
                            )} ${pluralizeUnit(unit, derivedMax)}`
                          : `≥${minQty.toLocaleString("en-IN")} ${pluralizeUnit(unit, minQty)}`;

                    return (
                      <div key={`${minQty}-${index}`} className="sg-pdp-tier-col">
                        <div className="sg-pdp-tier-prices">
                          <span className="sg-pdp-tier-main">
                            {formatMoney(discounted ?? tier.unitPrice, product.currency)}
                          </span>
                          {discounted != null && (
                            <span className="sg-pdp-tier-orig">
                              {formatMoney(tier.unitPrice, product.currency)}
                            </span>
                          )}
                        </div>
                        <span className="sg-pdp-tier-caption">{moqCaption}</span>
                      </div>
                    );
                  })
                ) : (
                  (() => {
                    const base = product.unitPrice != null ? Number(product.unitPrice) : null;
                    const maxP = product.maxUnitPrice != null ? Number(product.maxUnitPrice) : base;
                    const offerStartQty = Math.max(
                      Number(product.moq) || 1,
                      Number(activeOffer?.minQuantity) || 1
                    );
                    const discounted =
                      base != null ? discountedUnitPrice(base, offerStartQty) : null;

                    return (
                      <div className="sg-pdp-tier-col">
                        <div className="sg-pdp-tier-prices">
                          <span className="sg-pdp-tier-main">
                            {discounted != null
                              ? formatMoney(discounted, product.currency)
                              : base != null
                                ? formatMoney(base, product.currency)
                                : "Price on request"}
                            {discounted == null && maxP != null && maxP !== base
                              ? ` – ${formatMoney(maxP, product.currency)}`
                              : ""}
                          </span>
                          {discounted != null && (
                            <span className="sg-pdp-tier-orig">
                              {formatMoney(base, product.currency)}
                            </span>
                          )}
                        </div>
                        <span className="sg-pdp-tier-caption">
                          {activeOffer?.minQuantity
                            ? `Min. order: ${offerStartQty.toLocaleString("en-IN")} ${pluralizeUnit(
                                unit,
                                offerStartQty
                              )}`
                            : product.moq
                              ? `Min. order: ${Number(product.moq).toLocaleString(
                                  "en-IN"
                                )} ${pluralizeUnit(unit, Number(product.moq))}`
                              : `Per ${unit}`}
                        </span>
                      </div>
                    );
                  })()
                )}
              </div>
            </section>

            {/* 7. SUPPLIER INFORMATION CARD */}
            <button
              type="button"
              className="sg-pdp-supplier-quick"
              onClick={() => setSupplierModalState({ open: true, tab: "Overview" })}
            >
              <span className="sg-pdp-supplier-mark">
                {companyLogo ? (
                  <img src={resolveMediaUrl(companyLogo.url)} alt={org?.name || "Supplier"} />
                ) : (
                  <span className="material-symbols-outlined">storefront</span>
                )}
              </span>
              <span className="sg-pdp-supplier-quick-info">
                <span className="sg-pdp-supplier-quick-name">
                  Supplier: {org?.name || "Verified Supplier"}
                </span>
                <span className="sg-pdp-years-pill">
                  {supplier?.yearsInBusiness
                    ? `${supplier.yearsInBusiness} yr${
                        supplier.yearsInBusiness === 1 ? "" : "s"
                      } on Stitchgrid`
                    : verified
                      ? "Verified on Stitchgrid"
                      : "STITCHGRID Partner"}
                </span>
              </span>
              <span className="material-symbols-outlined" style={{ color: "#1f2937", fontSize: 20 }}>
                chevron_right
              </span>
            </button>

            {/* TRIMS QUICK SPECS (When applicable) */}
            {product.businessCategory === "Trims" && product.trimDetails && (
              <section className="sg-pdp-card">
                <div className="sg-pdp-desc-header">
                  <span className="material-symbols-outlined">sell</span>
                  <h3 className="sg-pdp-section-h3">Trim Specifications</h3>
                </div>
                {[
                  ["Material", product.trimDetails?.material || product.material],
                  ["Size", product.trimDetails?.size],
                  ["Finish", product.trimDetails?.finish],
                  ["Price unit", product.trimDetails?.priceUnit],
                ]
                  .filter(([, val]) => isPresent(val))
                  .map(([lbl, val]) => (
                    <div key={String(lbl)} className="sg-pdp-spec-row">
                      <span className="sg-pdp-spec-label">{String(lbl)}</span>
                      <span className="sg-pdp-spec-value">{String(val)}</span>
                    </div>
                  ))}
              </section>
            )}

            {/* VERIFIED CERTIFICATIONS CHIPS */}
            {Boolean(supplier?.certifications?.length) && (
              <div className="sg-pdp-cert-row">
                {supplier!.certifications!.slice(0, 3).map((cert) => (
                  <span key={cert.id} className="sg-pdp-cert-chip">
                    <span className="material-symbols-outlined">verified</span>
                    <span>{cert.name}</span>
                  </span>
                ))}
              </div>
            )}

            {/* 8. PRODUCT DESCRIPTION CARD */}
            {Boolean(product.description?.trim()) && (
              <section className="sg-pdp-card">
                <div className="sg-pdp-desc-header">
                  <span className="material-symbols-outlined">description</span>
                  <h3 className="sg-pdp-section-h3">Product Description</h3>
                </div>
                <p className="sg-pdp-desc-body">{product.description!.trim()}</p>
              </section>
            )}

            {/* 9. SELECT SIZE / PRODUCT VARIANTS */}
            {variantColors.length > 0 && (
              <section className="sg-pdp-card">
                <h3 className="sg-pdp-section-h3">
                  {product.businessCategory === "Fabrics" ? "Select Shade / Colour" : "Select Colour"}
                </h3>
                <div className="sg-pdp-chips-wrap">
                  {variantColors.map((col) => (
                    <button
                      key={col}
                      type="button"
                      className={`sg-pdp-option-chip ${selectedColor === col ? "selected" : ""}`}
                      onClick={() => setSelectedColor(col)}
                    >
                      {col}
                    </button>
                  ))}
                </div>
              </section>
            )}

            {garmentSizes.length > 0 && (
              <section className="sg-pdp-card">
                <h3 className="sg-pdp-section-h3">Select Size</h3>
                <div className="sg-pdp-chips-wrap">
                  {garmentSizes.map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      className={`sg-pdp-option-chip ${selectedSize === sz ? "selected" : ""}`}
                      onClick={() => setSelectedSize(sz)}
                    >
                      {sz}
                    </button>
                  ))}
                </div>
              </section>
            )}

            {product.businessCategory === "Fabrics" && fabricVariantSpecs.length > 0 && (
              <section className="sg-pdp-card">
                <h3 className="sg-pdp-section-h3">Fabric Variants & Specs</h3>
                <div className="sg-pdp-fabric-trim-variants">
                  {fabricVariantSpecs.map((spec) => (
                    <span key={spec} className="sg-pdp-variant-pill">
                      {spec}
                    </span>
                  ))}
                </div>
              </section>
            )}

            {product.businessCategory === "Trims" &&
              (trimSizes.length > 0 || trimFinishes.length > 0) && (
                <section className="sg-pdp-card">
                  <h3 className="sg-pdp-section-h3">Select Trim Variant</h3>
                  {trimSizes.length > 0 && (
                    <div className="sg-pdp-chips-wrap">
                      {trimSizes.map((sz) => (
                        <button
                          key={sz}
                          type="button"
                          className={`sg-pdp-option-chip ${selectedSize === sz ? "selected" : ""}`}
                          onClick={() => setSelectedSize(sz)}
                        >
                          {sz}
                        </button>
                      ))}
                    </div>
                  )}
                  {trimFinishes.length > 0 && (
                    <div className="sg-pdp-chips-wrap">
                      {trimFinishes.map((fn) => (
                        <button
                          key={fn}
                          type="button"
                          className={`sg-pdp-option-chip ${selectedTrimFinish === fn ? "selected" : ""}`}
                          onClick={() => setSelectedTrimFinish(fn)}
                        >
                          {fn}
                        </button>
                      ))}
                    </div>
                  )}
                </section>
              )}

            {/* 10. STITCHGRID ORDER PROTECTION */}
            <section className="sg-pdp-protection" aria-label="STITCHGRID Order Protection">
              <h3 className="sg-pdp-protection-title">STITCHGRID Order Protection</h3>
              <p className="sg-pdp-protection-sub">
                Support for your order, payment and product-related concerns.
              </p>
              <div className="sg-pdp-protection-grid">
                <div className="sg-pdp-protection-cell">
                  <span className="material-symbols-outlined">verified_user</span>
                  <span>Secure payments</span>
                </div>
                <div className="sg-pdp-protection-cell">
                  <span className="material-symbols-outlined">currency_exchange</span>
                  <span>Payment assistance</span>
                </div>
                <div className="sg-pdp-protection-cell">
                  <span className="material-symbols-outlined">schedule</span>
                  <span>Order support</span>
                </div>
                <div className="sg-pdp-protection-cell">
                  <span className="material-symbols-outlined">lock</span>
                  <span>Data privacy</span>
                </div>
              </div>
              <p className="sg-pdp-protection-note">
                Payment options and applicable protections are confirmed at checkout.
              </p>
            </section>

            {/* 11. KEY ATTRIBUTES */}
            {keyAttributes.length > 0 && (
              <section className="sg-pdp-attr-section" aria-label="Key attributes">
                <button
                  type="button"
                  className="sg-pdp-attr-head-btn"
                  onClick={() => setKeyAttrOpen(true)}
                >
                  <h3 className="sg-pdp-section-h3">Key attributes</h3>
                  <span className="material-symbols-outlined">chevron_right</span>
                </button>
                <div className="sg-pdp-attr-grid">
                  {visibleGridAttributes.map(([label, value], idx, arr) => {
                    const remainder = arr.length % 2 === 0 ? 2 : 1;
                    const noBottom = idx >= arr.length - remainder;
                    return (
                      <div
                        key={`${label}-${idx}`}
                        className={`sg-pdp-attr-cell ${noBottom ? "no-bottom" : ""}`}
                      >
                        <span className="sg-pdp-attr-val">{value}</span>
                        <span className="sg-pdp-attr-lbl">{label}</span>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* 12. DELIVERY INFORMATION */}
            {deliveryTiers.length > 0 && (
              <section className="sg-pdp-delivery" aria-label="Delivery information">
                <h3 className="sg-pdp-delivery-title">
                  Deliver to {String(deliveryTerms?.destination || "IN").toUpperCase()}
                </h3>
                <p className="sg-pdp-delivery-cap">Lead time</p>
                <div className="sg-pdp-delivery-row">
                  {deliveryTiers.map((tier: any, idx: number) => (
                    <div key={`${tier.minQuantity}-${idx}`} className="sg-pdp-delivery-tier">
                      <span className="sg-pdp-delivery-days">
                        {tier.negotiable
                          ? "To be negotiable"
                          : typeof tier.leadTimeDays === "number"
                            ? `${tier.leadTimeDays} days`
                            : String(tier.leadTimeDays)}
                      </span>
                      <span className="sg-pdp-delivery-qty">
                        {Number(tier.minQuantity).toLocaleString("en-IN")}+ {unit}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="sg-pdp-delivery-note-row">
                  <p className="sg-pdp-delivery-note">
                    {deliveryTerms?.shippingNote?.trim()
                      ? deliveryTerms.shippingNote.trim()
                      : "Shipping fee and delivery date to be negotiated."}{" "}
                    <button
                      type="button"
                      className="sg-pdp-chat-inline-link"
                      onClick={() => void handleChatWithSupplier()}
                    >
                      Chat with supplier now.
                    </button>
                  </p>
                </div>
              </section>
            )}

            {/* 13. SUPPLIER COMPANY PROFILE CARD */}
            <section className="sg-pdp-company-card" aria-label="Supplier company profile">
              <div className="sg-pdp-company-top">
                <div className="sg-pdp-company-logo">
                  {companyLogo ? (
                    <img src={resolveMediaUrl(companyLogo.url)} alt={org?.name || "Supplier"} />
                  ) : (
                    <span className="material-symbols-outlined" style={{ fontSize: 30 }}>
                      factory
                    </span>
                  )}
                </div>
                <div className="sg-pdp-company-meta">
                  <h3 className="sg-pdp-company-name">{org?.name || "Supplier company"}</h3>
                  <p className="sg-pdp-company-type">
                    {org?.businessType || "Manufacturer / Supplier"}
                  </p>
                  {Boolean(supplier?.yearsInBusiness) && (
                    <p className="sg-pdp-company-sub">
                      {supplier!.yearsInBusiness} years in business
                    </p>
                  )}
                  <p className="sg-pdp-company-sub">
                    <span className="material-symbols-outlined">location_on</span>
                    <span>
                      Located in{" "}
                      {[org?.city, org?.country].filter(Boolean).join(", ") || "India"}
                    </span>
                  </p>
                </div>
                {verified && (
                  <span className="sg-pdp-verified-pill">
                    <span className="material-symbols-outlined">check_circle</span>
                    <span>Verified</span>
                  </span>
                )}
              </div>

              <div className="sg-pdp-company-overview">
                <div className="sg-pdp-overview-head">
                  <span>Company overview</span>
                  <span className="material-symbols-outlined">info</span>
                </div>
                <div className="sg-pdp-overview-stats">
                  <div className="sg-pdp-overview-stat">
                    <strong>
                      {supplier?.yearsInBusiness != null
                        ? `${Number(supplier.yearsInBusiness).toLocaleString("en-IN")} yrs`
                        : "—"}
                    </strong>
                    <span>Years in business</span>
                  </div>
                  <div className="sg-pdp-overview-stat">
                    <strong>
                      {product.supplierRating?.average != null
                        ? Number(product.supplierRating.average).toFixed(1)
                        : "New"}
                    </strong>
                    <span>Supplier rating</span>
                  </div>
                </div>
              </div>

              <div className="sg-pdp-company-actions">
                <button
                  type="button"
                  className="sg-pdp-company-btn"
                  onClick={() => setSupplierModalState({ open: true, tab: "Products" })}
                >
                  More products
                </button>
                <button
                  type="button"
                  className="sg-pdp-company-btn"
                  onClick={() => setSupplierModalState({ open: true, tab: "Overview" })}
                >
                  Company profile
                </button>
              </div>
            </section>

            {/* 14. PRODUCT MARKETING IMAGES (A1 Content Banners) */}
            {a1GalleryRows.length > 0 && (
              <section className="sg-pdp-a1-gallery" aria-label="Product details banners">
                {a1GalleryRows.map((row, rIdx) => (
                  <div key={`a1-row-${rIdx}`} className="sg-pdp-a1-row">
                    {row.images.map((photoUrl, cIdx) => (
                      <div key={`a1-tile-${rIdx}-${cIdx}`} className={`sg-pdp-a1-cell ${row.type}`}>
                        <img
                          src={resolveMediaUrl(photoUrl)}
                          alt={`${product.name} feature ${rIdx + 1}`}
                          loading="lazy"
                        />
                      </div>
                    ))}
                  </div>
                ))}
              </section>
            )}

            {/* 15. FACTORY SNIPPET */}
            {factoryPhotos.length > 0 && (
              <section className="sg-pdp-factory" aria-label="Factory Snippet">
                <div className="sg-pdp-factory-head">
                  <span className="material-symbols-outlined">factory</span>
                  <h3>Factory Snippet</h3>
                </div>
                <div className="sg-pdp-factory-grid">
                  {factoryPhotoRows.map((row, rIdx) => (
                    <div key={`fac-row-${rIdx}`} className="sg-pdp-factory-row">
                      {row.photos.map((photo) => {
                        const isVideo = /\.(mp4|webm|mov)(\?|$)/i.test(photo.url);
                        return (
                          <button
                            key={photo.id}
                            type="button"
                            className={`sg-pdp-factory-tile ${row.type}`}
                            onClick={() => {
                              setSelectedFactoryPhoto(photo);
                              setFactoryModalOpen(true);
                            }}
                          >
                            {isVideo ? (
                              <video src={resolveMediaUrl(photo.url)} muted playsInline />
                            ) : (
                              <img
                                src={resolveMediaUrl(photo.url)}
                                alt="Factory production environment"
                                loading="lazy"
                              />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* 16. RELATED PRODUCTS */}
            <section className="sg-pdp-feed-card" aria-label="Related Products">
              <div className="sg-pdp-feed-head">
                <h3 className="sg-pdp-section-h3">Related Products</h3>
                {relatedFeed.length > 0 && (
                  <span className="sg-pdp-feed-count">{relatedFeed.length}</span>
                )}
              </div>

              {relatedFeed.length > 0 ? (
                <>
                  <div className="sg-pdp-feed-grid">
                    {relatedFeed.map((rel) => {
                      const img = resolveMediaUrl(rel.imageUrl || rel.images?.[0]?.imageUrl || "");
                      const { price, unit: relUnit } = computePriceInfo(rel);
                      const relMoq = Number(rel.moq || 1);
                      return (
                        <button
                          key={rel.id}
                          type="button"
                          className="sg-pdp-mini-card"
                          onClick={() => navigateToProduct(rel)}
                        >
                          <div className="sg-pdp-mini-img">
                            {img ? (
                              <img src={img} alt={rel.name} loading="lazy" />
                            ) : (
                              <span className="material-symbols-outlined">image</span>
                            )}
                          </div>
                          <span className="sg-pdp-mini-name">{rel.name}</span>
                          <span className="sg-pdp-mini-price">{price}</span>
                          <span className="sg-pdp-mini-moq">
                            MOQ: {relMoq} {pluralizeUnit(relUnit, relMoq)}
                          </span>
                          {rel.supplierProfile?.organization?.name && (
                            <span className="sg-pdp-mini-vendor">
                              {rel.supplierProfile.organization.name}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                  {relatedHasMore ? (
                    <button
                      type="button"
                      className="sg-pdp-load-more-btn"
                      onClick={() => void loadMoreRelated()}
                      disabled={relatedLoadingMore}
                    >
                      {relatedLoadingMore ? "Loading more..." : "Load More Related Products"}
                    </button>
                  ) : (
                    <p className="sg-pdp-feed-end">You&apos;ve reached the end</p>
                  )}
                </>
              ) : (
                <p style={{ margin: 0, fontSize: 12, color: "#8a8498" }}>
                  No related products are available yet.
                </p>
              )}
            </section>

            {/* 17. MORE PRODUCTS FROM VENDOR */}
            {supplier?.id && vendorFeed.length > 0 && (
              <section className="sg-pdp-feed-card" aria-label="More Products from Vendor">
                <div className="sg-pdp-feed-head">
                  <h3 className="sg-pdp-section-h3">More Products from Vendor</h3>
                  <span className="sg-pdp-feed-count">{vendorFeed.length}</span>
                </div>

                <div className="sg-pdp-feed-grid">
                  {vendorFeed.map((vp) => {
                    const img = resolveMediaUrl(vp.imageUrl || vp.images?.[0]?.imageUrl || "");
                    const { price, unit: vpUnit } = computePriceInfo(vp);
                    const vpMoq = Number(vp.moq || 1);
                    return (
                      <button
                        key={vp.id}
                        type="button"
                        className="sg-pdp-mini-card"
                        onClick={() => navigateToProduct(vp)}
                      >
                        <div className="sg-pdp-mini-img">
                          {img ? (
                            <img src={img} alt={vp.name} loading="lazy" />
                          ) : (
                            <span className="material-symbols-outlined">image</span>
                          )}
                        </div>
                        <span className="sg-pdp-mini-name">{vp.name}</span>
                        <span className="sg-pdp-mini-price">{price}</span>
                        <span className="sg-pdp-mini-moq">
                          MOQ: {vpMoq} {pluralizeUnit(vpUnit, vpMoq)}
                        </span>
                        {vp.supplierProfile?.organization?.name && (
                          <span className="sg-pdp-mini-vendor">
                            {vp.supplierProfile.organization.name}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                {vendorHasMore ? (
                  <button
                    type="button"
                    className="sg-pdp-load-more-btn"
                    onClick={() => void loadMoreVendor()}
                    disabled={vendorLoadingMore}
                  >
                    {vendorLoadingMore ? "Loading more..." : "Load More from Vendor"}
                  </button>
                ) : (
                  <p className="sg-pdp-feed-end">You&apos;ve reached the end</p>
                )}
              </section>
            )}
          </main>
        )}

        {/* 18. STICKY BOTTOM ACTION BAR */}
        {product && (
          <div className="sg-pdp-bottom-bar">
            <button
              type="button"
              className={`sg-pdp-btn-cart ${cartDone ? "done" : ""}`}
              onClick={() => setVariantModalOpen(true)}
              disabled={cartBusy}
            >
              <span className="material-symbols-outlined" style={{ fontSize: 19, color: cartDone ? "#15803d" : "#5b13ec" }}>
                {cartDone ? "check_circle" : "add_shopping_cart"}
              </span>
              <span>{cartDone ? "Added" : cartBusy ? "Adding..." : "Add to Cart"}</span>
            </button>
            <button
              type="button"
              className="sg-pdp-btn-order"
              onClick={() => setOrderModalOpen(true)}
            >
              <span>Order Now</span>
            </button>
          </div>
        )}

        {/* TOAST */}
        {toast && (
          <div className={`sg-home-toast ${toast.tone}`} role="status">
            {toast.text}
          </div>
        )}
      </div>

      {/* MODALS & DRAWERS */}
      {product && (
        <>
          <VariantCartModal
            open={variantModalOpen}
            product={product}
            unit={unit}
            colors={variantColors}
            sizes={garmentSizes}
            trimSizes={trimSizes}
            trimFinishes={trimFinishes}
            initialColor={selectedColor}
            initialSize={selectedSize}
            discountedUnitPriceFn={discountedUnitPrice}
            submitting={cartBusy}
            onConfirmAdd={handleConfirmAddToCart}
            onClose={() => setVariantModalOpen(false)}
          />

          <DirectOrderRfqModal
            open={orderModalOpen}
            product={product}
            unit={unit}
            supplierOrgId={org?.id || ""}
            supplierName={org?.name || "Verified Supplier"}
            buyerOrgId={auth.isBuyer ? auth.buyerOrgId : ""}
            selectedColor={selectedColor}
            selectedSize={selectedSize}
            onSuccess={() => {
              setOrderModalOpen(false);
              showToast("Order inquiry submitted! Track it in My Requests.");
            }}
            onSignIn={() => {
              setOrderModalOpen(false);
              router.push(`/login?redirect=${encodeURIComponent(`/buyer/products/${product.id}`)}`);
            }}
            onClose={() => setOrderModalOpen(false)}
          />

          <KeyAttributesModal
            open={keyAttrOpen}
            attributes={keyAttributes}
            onClose={() => setKeyAttrOpen(false)}
          />

          <FactoryGalleryModal
            open={factoryModalOpen}
            media={factoryPhotos}
            selected={selectedFactoryPhoto}
            onSelect={setSelectedFactoryPhoto}
            onClose={() => {
              setFactoryModalOpen(false);
              setSelectedFactoryPhoto(null);
            }}
          />

          <SupplierAndReviewsModal
            open={supplierModalState.open}
            initialTab={supplierModalState.tab}
            organizationId={org?.id || ""}
            fallbackOrgName={org?.name || "Verified Supplier"}
            buyerOrgId={auth.isBuyer ? auth.buyerOrgId : ""}
            productId={product.id}
            productReviews={product.productReviews || []}
            supplierReviews={product.supplierReviews || []}
            supplierRating={product.supplierRating}
            onSelectProduct={navigateToProduct}
            onReviewSubmitted={() => void loadProduct()}
            onClose={() => setSupplierModalState((prev) => ({ ...prev, open: false }))}
          />
        </>
      )}

      {/* WISHLIST DRAWER */}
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
              <button type="button" onClick={() => setWishlistOpen(false)} aria-label="Close wishlist">
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            {wishlistIds.length === 0 ? (
              <div className="sg-cart-empty">
                <span className="material-symbols-outlined">favorite_border</span>
                <h4>Your wishlist is empty</h4>
                <p>Tap the heart icon on any product to save it to your shortlist.</p>
              </div>
            ) : (
              <div className="sg-cart-scroll">
                <div className="sg-cart-list">
                  {wishlistProducts.map((p) => {
                    const img = resolveMediaUrl(p.imageUrl || p.images?.[0]?.imageUrl || "");
                    const { price, unit: wUnit } = computePriceInfo(p);
                    return (
                      <div
                        key={p.id}
                        className="sg-cart-item"
                        style={{ cursor: "pointer" }}
                        onClick={() => {
                          setWishlistOpen(false);
                          navigateToProduct(p);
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
                            {price} / {wUnit}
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

      {/* CART DRAWER */}
      <CartDrawerModal
        open={cartOpen}
        items={cartItems}
        isBuyerAuth={auth.isBuyer}
        submitting={cartSubmitting}
        onUpdateQty={(entry, nextQty) => void updateCartQty(entry, nextQty)}
        onRemoveItem={(entry) => void removeCartItem(entry)}
        onClearCart={() => void clearCart()}
        onSubmitRfq={submitCartRfq}
        onSignIn={() => router.push(`/login?redirect=${encodeURIComponent(`/buyer/products/${productId}`)}`)}
        onClose={() => setCartOpen(false)}
      />
    </div>
  );
}
