"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { marketplaceService } from "@/services/marketplace.service";
import { authService } from "@/services/auth.service";
import {
  BANNER_ASSETS,
  computeHighlightBadge,
  computePriceInfo,
  getCategoryImageUrl,
  resolveMediaUrl,
  type CartEntry,
  type MarketplaceCategory,
  type MarketplaceProduct,
  type PromotionalBanner,
  type QuickFilter,
  type TrendingCreatorItem,
} from "./homeConfig";
import { TrendingCreatorsSection } from "./HomeCarousels";
import { RESOURCE_SECTIONS } from "./resourcesData";

const FEATURED_DESKTOP_CAT_SLUGS = [
  "all-categories",
  "garments",
  "fabrics",
  "trims",
  "sampling",
  "mens-wear",
  "womens-wear",
  "kids-wear",
  "home-textiles",
  "packaging",
];

const FALLBACK_FEATURED_CATS: { slug: string; name: string; biz?: string; gender?: string }[] = [
  { slug: "all-categories", name: "All Categories" },
  { slug: "garments", name: "Garments", biz: "Garments" },
  { slug: "fabrics", name: "Fabrics", biz: "Fabrics" },
  { slug: "trims", name: "Trims", biz: "Trims" },
  { slug: "sampling", name: "Sampling", biz: "Sampling" },
  { slug: "mens-wear", name: "Men's Wear", biz: "Garments", gender: "Men" },
  { slug: "womens-wear", name: "Women's Wear", biz: "Garments", gender: "Women" },
  { slug: "kids-wear", name: "Kids Wear", biz: "Garments", gender: "Kids" },
  { slug: "home-textiles", name: "Home Textiles" },
  { slug: "packaging", name: "Packaging" },
];

const PENDING_EASY_RFQ_KEY = "sg_pending_easy_rfq";

function renderDesktopHeroHeadline(title: string, isPrimarySlide: boolean) {
  if (isPrimarySlide || !title.trim()) {
    return (
      <>
        Source from
        <br />
        Verified <span className="gold">Apparel</span>
        <br />
        Manufacturers
      </>
    );
  }
  const words = title.trim().split(/\s+/);
  if (words.length === 1) {
    return <span className="gold">{words[0]}</span>;
  }
  const highlightIdx = words.length >= 3 ? words.length - 2 : words.length - 1;
  return words.map((word, idx) => (
    <React.Fragment key={`${word}-${idx}`}>
      {idx > 0 ? " " : ""}
      {idx === highlightIdx ? <span className="gold">{word}</span> : word}
    </React.Fragment>
  ));
}

function resolveDesktopHeroImage(banner: PromotionalBanner | null, slideIndex: number): string {
  if (banner?.imageUrl) return resolveMediaUrl(banner.imageUrl);
  if (slideIndex === 0) return "https://res.cloudinary.com/yvf288wf/image/upload/v1797486788/stitchgrid/static/frontend/frontend/auth/welcome-shirts.jpg";
  switch (banner?.animationType) {
    case "STITCHING_MANUFACTURING":
      return BANNER_ASSETS.manufacturing.poster;
    case "FLOATING_PRODUCTS":
      return BANNER_ASSETS.floatingProducts[0]?.image || "https://res.cloudinary.com/yvf288wf/image/upload/v1797486788/stitchgrid/static/frontend/frontend/auth/welcome-shirts.jpg";
    case "FABRIC_TO_FASHION":
      return BANNER_ASSETS.fabricToFashion.poster;
    default:
      return "https://res.cloudinary.com/yvf288wf/image/upload/v1797486788/stitchgrid/static/frontend/frontend/auth/welcome-shirts.jpg";
  }
}

type DesktopMegaCategoryGroup = {
  title: string;
  slug: string;
  businessCategory: string;
  gender?: string;
  items: { label: string; value: string }[];
  moreLabel?: string;
};

const DESKTOP_MEGA_CATEGORY_GROUPS: DesktopMegaCategoryGroup[] = [
  {
    title: "Fabrics & Textiles",
    slug: "fabrics",
    businessCategory: "Fabrics",
    items: [
      { label: "Cotton Fabrics", value: "Cotton" },
      { label: "Denim Fabrics", value: "Denim" },
      { label: "Linen Fabrics", value: "Linen" },
      { label: "Silk Fabrics", value: "Silk" },
      { label: "Knitted Fabrics", value: "Knitted" },
      { label: "Woven Fabrics", value: "Woven" },
      { label: "Polyester Fabrics", value: "Polyester" },
      { label: "Blended Fabrics", value: "Blended Fabric" },
      { label: "Printed Fabrics", value: "Printed" },
    ],
    moreLabel: "More Fabrics →",
  },
  {
    title: "Garments & Apparel",
    slug: "garments",
    businessCategory: "Garments",
    items: [
      { label: "T-Shirts", value: "T-Shirts" },
      { label: "Shirts", value: "Shirts" },
      { label: "Hoodies", value: "Hoodies" },
      { label: "Sweatshirts", value: "Sweatshirts" },
      { label: "Jackets", value: "Jackets" },
      { label: "Jeans", value: "Jeans" },
      { label: "Trousers", value: "Trousers" },
      { label: "Dresses", value: "Dresses" },
      { label: "Sportswear", value: "Sportswear" },
    ],
    moreLabel: "More Garments →",
  },
  {
    title: "Trims & Accessories",
    slug: "trims",
    businessCategory: "Trims",
    items: [
      { label: "Zippers", value: "Zippers" },
      { label: "Buttons", value: "Buttons" },
      { label: "Threads", value: "Threads" },
      { label: "Labels", value: "Labels & Tags" },
      { label: "Laces", value: "Laces & Ribbons" },
      { label: "Elastic", value: "Elastic Bands" },
      { label: "Ribbons", value: "Ribbons" },
      { label: "Interlining", value: "Interlining" },
      { label: "Buckles", value: "Buckles & Fasteners" },
    ],
    moreLabel: "More Trims →",
  },
  {
    title: "Men’s Wear",
    slug: "mens-wear",
    businessCategory: "Garments",
    gender: "Men",
    items: [
      { label: "Casual Wear", value: "Casual Wear" },
      { label: "Formal Wear", value: "Formal Wear" },
      { label: "Ethnic Wear", value: "Ethnic Wear" },
      { label: "Sportswear", value: "Sportswear" },
      { label: "Outerwear", value: "Outerwear" },
    ],
  },
  {
    title: "Women’s Wear",
    slug: "womens-wear",
    businessCategory: "Garments",
    gender: "Women",
    items: [
      { label: "Tops", value: "Tops" },
      { label: "Dresses", value: "Dresses" },
      { label: "Kurtis", value: "Kurtis" },
      { label: "Ethnic Wear", value: "Ethnic Wear" },
      { label: "Bottom Wear", value: "Bottom Wear" },
      { label: "Activewear", value: "Activewear" },
    ],
  },
  {
    title: "Sampling & Development",
    slug: "sampling",
    businessCategory: "Sampling",
    items: [
      { label: "Fabric Samples", value: "Fabric Samples" },
      { label: "Garment Samples", value: "Garment Samples" },
      { label: "Proto Samples", value: "Proto Sample" },
      { label: "Custom Development", value: "Custom Development" },
    ],
  },
  {
    title: "Printing & Embroidery",
    slug: "printing",
    businessCategory: "Printing",
    items: [
      { label: "Screen Printing", value: "Screen Printing" },
      { label: "Digital Printing", value: "Digital Printing" },
      { label: "Sublimation", value: "Sublimation" },
      { label: "Embroidery", value: "Embroidery" },
      { label: "Heat Transfer", value: "Heat Transfer" },
    ],
  },
];

type DesktopInfoModalKey =
  | null
  | "SECURED"
  | "ABOUT"
  | "CONTACT"
  | "FAQ"
  | "TERMS"
  | "COOKIES"
  | "APPS";

export function DesktopBuyerHome({
  auth,
  guestSuffix,
  supplierCategories,
  productCategories,
  selectedDualSlug,
  banners,
  creators,
  creatorsLoading,
  creatorsError,
  products,
  displayedProducts,
  totalProducts,
  productsLoading,
  productsError,
  loadingMore,
  searchInput,
  debouncedQuery,
  suggestions,
  showSuggestions,
  imageSearchItems,
  imageSearchKeywords,
  imageSearchBusy,
  wishlistIds,
  cartItems,
  quickFilter,
  activeFilterCount,
  unreadCount,
  userDisplayName,
  onSetSearchInput,
  onSetShowSuggestions,
  onClearSearch,
  onTriggerImageSearch,
  onSelectSuggestion,
  onSelectCategory,
  onPressBanner,
  onPressCreator,
  onPressViewAllCreators,
  onRetryCreators,
  onOpenProduct,
  onToggleWishlist,
  onOpenSortModal,
  onOpenFilterModal,
  onClearAllFilters,
  onLoadMoreProducts,
  onRetryProducts,
  onShowToast,
}: {
  auth: { isAuthenticated: boolean; isBuyer: boolean; buyerOrgId: string };
  guestSuffix: string;
  supplierCategories: MarketplaceCategory[];
  productCategories: MarketplaceCategory[];
  selectedDualSlug: string;
  banners: PromotionalBanner[];
  creators: TrendingCreatorItem[];
  creatorsLoading: boolean;
  creatorsError: string;
  products: MarketplaceProduct[];
  displayedProducts: MarketplaceProduct[];
  totalProducts: number;
  productsLoading: boolean;
  productsError: string;
  loadingMore: boolean;
  searchInput: string;
  debouncedQuery: string;
  suggestions: string[];
  showSuggestions: boolean;
  imageSearchItems: MarketplaceProduct[] | null;
  imageSearchKeywords: string[];
  imageSearchBusy: boolean;
  wishlistIds: string[];
  cartItems: CartEntry[];
  quickFilter: QuickFilter;
  activeFilterCount: number;
  unreadCount: number;
  userDisplayName: string;
  onSetSearchInput: (val: string) => void;
  onSetShowSuggestions: (open: boolean) => void;
  onClearSearch: () => void;
  onTriggerImageSearch: () => void;
  onSelectSuggestion: (term: string) => void;
  onSelectCategory: (cat: MarketplaceCategory) => void;
  onPressBanner: (banner: PromotionalBanner) => void;
  onPressCreator: (creator: TrendingCreatorItem) => void;
  onPressViewAllCreators: () => void;
  onRetryCreators: () => void;
  onOpenProduct: (product: MarketplaceProduct) => void;
  onToggleWishlist: (productId: string) => void;
  onOpenSortModal: () => void;
  onOpenFilterModal: () => void;
  onClearAllFilters: () => void;
  onLoadMoreProducts: () => void;
  onRetryProducts: () => void;
  onShowToast: (text: string, tone?: "ok" | "err") => void;
}) {
  const router = useRouter();
  const catsScrollRef = useRef<HTMLDivElement | null>(null);
  const easySectionRef = useRef<HTMLElement | null>(null);
  const howSectionRef = useRef<HTMLElement | null>(null);
  const gridSectionRef = useRef<HTMLElement | null>(null);

  const [openMenu, setOpenMenu] = useState<null | "categories" | "resources" | "account">(null);
  const [heroTrackIdx, setHeroTrackIdx] = useState(0);
  const [heroAnimate, setHeroAnimate] = useState(true);
  const [heroPaused, setHeroPaused] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const heroTransitioningRef = useRef(false);
  const heroSnapTimerRef = useRef<number | null>(null);
  const [desktopVisibleCount, setDesktopVisibleCount] = useState(12);
  const [infoModal, setInfoModal] = useState<DesktopInfoModalKey>(null);

  // Easy Sourcing RFQ form state
  const [rfqProduct, setRfqProduct] = useState("");
  const [rfqDesc, setRfqDesc] = useState("");
  const [rfqQty, setRfqQty] = useState("");
  const [rfqUnit, setRfqUnit] = useState("Piece(s)");
  const [rfqBusy, setRfqBusy] = useState(false);
  const [rfqNotice, setRfqNotice] = useState<{ text: string; tone: "ok" | "err" } | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const raw = sessionStorage.getItem(PENDING_EASY_RFQ_KEY);
      if (!raw) return;
      const draft = JSON.parse(raw);
      if (draft?.product) setRfqProduct(String(draft.product));
      if (draft?.description) setRfqDesc(String(draft.description));
      if (draft?.quantity) setRfqQty(String(draft.quantity));
      if (draft?.unit) setRfqUnit(String(draft.unit));
      sessionStorage.removeItem(PENDING_EASY_RFQ_KEY);
    } catch {
      // ignore invalid draft
    }
  }, []);

  // Respect reduced-motion accessibility preferences for desktop hero carousel.
  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  // Desktop hero carousel: smooth horizontal 4.5s infinite autoplay with hover pause & cleanup.
  useEffect(() => {
    const slideCount = banners.length;
    if (slideCount < 2 || heroPaused || reducedMotion) return;

    const timer = window.setTimeout(() => {
      if (document.hidden || heroTransitioningRef.current) return;
      heroTransitioningRef.current = true;
      setHeroAnimate(true);
      setHeroTrackIdx((prev) => {
        const next = prev + 1;
        // Safety fallback in case CSS transitionend is skipped on background tab
        if (heroSnapTimerRef.current) window.clearTimeout(heroSnapTimerRef.current);
        heroSnapTimerRef.current = window.setTimeout(() => {
          heroTransitioningRef.current = false;
          if (next >= slideCount) {
            setHeroAnimate(false);
            setHeroTrackIdx(0);
          }
        }, 740);
        return next;
      });
    }, 4500);

    return () => {
      window.clearTimeout(timer);
    };
  }, [banners.length, heroTrackIdx, heroPaused, reducedMotion]);

  useEffect(() => {
    if (heroTrackIdx > banners.length) {
      heroTransitioningRef.current = false;
      setHeroAnimate(false);
      setHeroTrackIdx(0);
    }
  }, [banners.length, heroTrackIdx]);

  useEffect(() => {
    return () => {
      if (heroSnapTimerRef.current) window.clearTimeout(heroSnapTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!openMenu) return;
    const closeMenus = () => setOpenMenu(null);
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeMenus();
    };
    window.addEventListener("click", closeMenus);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("click", closeMenus);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [openMenu]);

  // Reset visible count to 3 rows (12 items) when a fresh search/filter result arrives
  useEffect(() => {
    setDesktopVisibleCount(12);
  }, [debouncedQuery, selectedDualSlug, quickFilter, activeFilterCount, imageSearchItems]);

  const allMergedCategories = useMemo(() => {
    const bySlug = new Map<string, MarketplaceCategory>();
    [...supplierCategories, ...productCategories].forEach((c) => {
      if (c?.slug && !bySlug.has(c.slug)) bySlug.set(c.slug, c);
    });
    return bySlug;
  }, [supplierCategories, productCategories]);

  const horizontalCategories = useMemo(() => {
    const ordered: MarketplaceCategory[] = [];
    for (const slug of FEATURED_DESKTOP_CAT_SLUGS) {
      const live = allMergedCategories.get(slug);
      if (live) {
        ordered.push(live);
      } else {
        const fb = FALLBACK_FEATURED_CATS.find((x) => x.slug === slug);
        if (fb) {
          ordered.push({
            id: fb.slug,
            slug: fb.slug,
            name: fb.name,
            categoryGroup: "SUPPLIER_SOURCING",
            filterType: fb.gender
              ? "GENDER"
              : fb.biz
                ? "BUSINESS_CATEGORY"
                : fb.slug === "all-categories"
                  ? "NONE"
                  : "KEYWORD",
            filterValue: fb.gender || fb.biz || fb.name,
            displayOrder: ordered.length,
          });
        }
      }
    }
    // Append any extra backend categories so right arrow chevron reveals them smoothly
    allMergedCategories.forEach((cat, slug) => {
      if (!FEATURED_DESKTOP_CAT_SLUGS.includes(slug)) {
        ordered.push(cat);
      }
    });
    return ordered;
  }, [allMergedCategories]);

  const visibleGridProducts = useMemo(() => {
    return displayedProducts.slice(0, desktopVisibleCount);
  }, [displayedProducts, desktopVisibleCount]);

  const handleDesktopCategoryClick = (cat: MarketplaceCategory) => {
    setOpenMenu(null);
    if (cat.slug === "all-categories") {
      router.push(`/buyer/categories${guestSuffix}`);
      return;
    }
    onSelectCategory(cat);
  };

  const handleEasyRfqSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRfqNotice(null);
    const trimmedProduct = rfqProduct.trim();
    const qtyNum = Math.floor(Number(rfqQty) || 0);
    if (trimmedProduct.length < 2) {
      setRfqNotice({ text: "Please enter a product name or sourcing keywords.", tone: "err" });
      return;
    }
    if (qtyNum < 1) {
      setRfqNotice({ text: "Please enter a valid purchase quantity (at least 1).", tone: "err" });
      return;
    }

    if (!auth.isBuyer || !auth.buyerOrgId) {
      try {
        sessionStorage.setItem(
          PENDING_EASY_RFQ_KEY,
          JSON.stringify({
            product: trimmedProduct,
            description: rfqDesc.trim(),
            quantity: String(qtyNum),
            unit: rfqUnit,
          })
        );
      } catch {
        // ignore storage failure
      }
      router.push(`/login?redirect=${encodeURIComponent("/buyer/products#easy-sourcing")}`);
      return;
    }

    setRfqBusy(true);
    try {
      await marketplaceService.createRfq({
        buyerOrgId: auth.buyerOrgId,
        title: `${trimmedProduct} (${qtyNum} ${rfqUnit})`,
        description: rfqDesc.trim() || undefined,
        targetQuantity: qtyNum,
        status: "OPEN",
        items: [
          {
            name: trimmedProduct,
            description: rfqDesc.trim() || undefined,
            quantity: qtyNum,
            unit: rfqUnit,
          },
        ],
      });
      setRfqProduct("");
      setRfqDesc("");
      setRfqQty("");
      setRfqNotice({
        text: "Your sourcing request has been posted to verified suppliers!",
        tone: "ok",
      });
      onShowToast("RFQ posted! Track quotes under My Requests.");
    } catch (err: any) {
      setRfqNotice({
        text: err?.message || "Could not post sourcing request. Please try again.",
        tone: "err",
      });
    } finally {
      setRfqBusy(false);
    }
  };

  const activeHeroSlides = banners.length > 0 ? banners : [null];
  const heroRenderSlides =
    activeHeroSlides.length > 1
      ? [...activeHeroSlides, activeHeroSlides[0]]
      : activeHeroSlides;
  const activeHeroDotIdx =
    activeHeroSlides.length > 0 ? heroTrackIdx % activeHeroSlides.length : 0;

  const jumpToHeroSlide = (targetIdx: number) => {
    if (targetIdx === activeHeroDotIdx && heroTrackIdx < activeHeroSlides.length) return;
    if (heroSnapTimerRef.current) window.clearTimeout(heroSnapTimerRef.current);
    heroTransitioningRef.current = !reducedMotion;
    setHeroAnimate(!reducedMotion);
    setHeroTrackIdx(targetIdx);
    if (!reducedMotion) {
      heroSnapTimerRef.current = window.setTimeout(() => {
        heroTransitioningRef.current = false;
      }, 740);
    }
  };

  const handleHeroTrackTransitionEnd = () => {
    if (heroSnapTimerRef.current) {
      window.clearTimeout(heroSnapTimerRef.current);
      heroSnapTimerRef.current = null;
    }
    heroTransitioningRef.current = false;
    if (activeHeroSlides.length > 1 && heroTrackIdx >= activeHeroSlides.length) {
      setHeroAnimate(false);
      setHeroTrackIdx(0);
    }
  };

  const handleHeroSlideCta = (slide: PromotionalBanner | null) => {
    if (slide) {
      onPressBanner(slide);
      gridSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    router.push(`/buyer/categories${guestSuffix}`);
  };

  return (
    <div className="sg-desktop-home">
      {/* A. STICKY DESKTOP HEADER */}
      <header className="sg-dk-header">
        <div className="sg-dk-container sg-dk-header-inner">
          <div className="sg-dk-header-left">
            <button
              type="button"
              className="sg-dk-logo"
              onClick={() => {
                onClearAllFilters();
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
              aria-label="STITCHGRID Home"
            >
              <span className="sg-dk-logo-stitch">STITCH</span>
              <span className="sg-dk-logo-grid">GRID</span>
            </button>

            <div className="sg-dk-nav-dropdown-wrap" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                className={`sg-dk-nav-btn sg-dk-all-cats-btn ${openMenu === "categories" ? "open" : ""}`}
                aria-haspopup="true"
                aria-expanded={openMenu === "categories"}
                onClick={() =>
                  setOpenMenu((prev) => (prev === "categories" ? null : "categories"))
                }
              >
                <span className="material-symbols-outlined">grid_view</span>
                <span>All Categories</span>
                <span className="material-symbols-outlined">{openMenu === "categories" ? "expand_less" : "expand_more"}</span>
              </button>

              {openMenu === "categories" && (
                <div className="sg-dk-dropdown-panel mega sg-dk-category-mega" role="menu" aria-label="All product categories">
                  {DESKTOP_MEGA_CATEGORY_GROUPS.map((group) => (
                    <section className="sg-dk-mega-group" key={group.slug}>
                      <button
                        type="button"
                        className="sg-dk-mega-heading"
                        onClick={() => {
                          const category: MarketplaceCategory = {
                            id: group.slug,
                            slug: group.slug,
                            name: group.title,
                            categoryGroup: group.gender ? "PRODUCT_GARMENT" : "SUPPLIER_SOURCING",
                            filterType: group.gender ? "GENDER" : "BUSINESS_CATEGORY",
                            filterValue: group.gender || group.businessCategory,
                            businessCategory: group.businessCategory,
                            gender: group.gender,
                            displayOrder: 0,
                          };
                          handleDesktopCategoryClick(category);
                        }}
                      >
                        <span>{group.title}</span>
                      </button>
                      <div className="sg-dk-mega-links">
                        {group.items.map((item) => (
                          <button
                            key={item.label}
                            type="button"
                            className="sg-dk-mega-link"
                            onClick={() => {
                              const category: MarketplaceCategory = {
                                id: `${group.slug}-${item.value.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
                                slug: group.slug,
                                name: item.label,
                                categoryGroup: group.gender ? "PRODUCT_GARMENT" : "SUPPLIER_SOURCING",
                                filterType: "SUBCATEGORY",
                                filterValue: item.value,
                                businessCategory: group.businessCategory,
                                gender: group.gender,
                                displayOrder: 0,
                              };
                              handleDesktopCategoryClick(category);
                            }}
                          >
                            {item.label}
                          </button>
                        ))}
                        {group.moreLabel && (
                          <button
                            type="button"
                            className="sg-dk-mega-link is-more"
                            onClick={() => {
                              setOpenMenu(null);
                              router.push(
                                `/buyer/categories?tab=${encodeURIComponent(group.slug)}${guestSuffix ? "&guest=1" : ""}`
                              );
                            }}
                          >
                            {group.moreLabel}
                          </button>
                        )}
                      </div>
                    </section>
                  ))}
                  <div className="sg-dk-mega-group sg-dk-mega-more-wrap">
                    <button
                      type="button"
                      className="sg-dk-mega-more-card"
                      onClick={() => {
                        setOpenMenu(null);
                        router.push(`/buyer/categories${guestSuffix}`);
                      }}
                    >
                      <span className="sg-dk-mega-more-title">More Categories</span>
                      <span className="sg-dk-mega-more-sub">
                        Explore all remaining product and service categories →
                      </span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="sg-dk-nav-dropdown-wrap" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                className={`sg-dk-nav-btn ${openMenu === "resources" ? "open" : ""}`}
                aria-haspopup="true"
                aria-expanded={openMenu === "resources"}
                onClick={() =>
                  setOpenMenu((prev) => (prev === "resources" ? null : "resources"))
                }
              >
                <span>Resources</span>
                <span className="material-symbols-outlined">
                  {openMenu === "resources" ? "expand_less" : "expand_more"}
                </span>
              </button>

              {openMenu === "resources" && (
                <div
                  className="sg-dk-dropdown-panel sg-dk-resources-mega"
                  role="menu"
                  aria-label="STITCHGRID resources and help guides"
                >
                  <div className="sg-dk-res-grid">
                    {RESOURCE_SECTIONS.map((section) => (
                      <section className="sg-dk-res-group" key={section.id}>
                        <button
                          type="button"
                          className="sg-dk-res-heading"
                          onClick={() => {
                            setOpenMenu(null);
                            router.push(
                              `/resources?section=${encodeURIComponent(section.id)}${guestSuffix ? "&guest=1" : ""}`
                            );
                          }}
                        >
                          <span>{section.title}</span>
                        </button>
                        <div className="sg-dk-res-links">
                          {section.items.map((item) => (
                            <button
                              key={item.id}
                              type="button"
                              className="sg-dk-res-link"
                              onClick={() => {
                                setOpenMenu(null);
                                router.push(
                                  `/resources?topic=${encodeURIComponent(item.id)}${guestSuffix ? "&guest=1" : ""}`
                                );
                              }}
                            >
                              {item.title}
                            </button>
                          ))}
                        </div>
                      </section>
                    ))}
                  </div>

                  <button
                    type="button"
                    className="sg-dk-res-footer-btn"
                    onClick={() => {
                      setOpenMenu(null);
                      router.push(`/resources${guestSuffix}`);
                    }}
                  >
                    <span className="sg-dk-res-footer-text">Explore All Resources</span>
                    <span className="sg-dk-res-footer-arrow" aria-hidden="true">
                      <span className="material-symbols-outlined">arrow_forward</span>
                    </span>
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="sg-dk-header-right">
            <button
              type="button"
              className="sg-dk-util-btn"
              onClick={() => {
                if (auth.isBuyer) {
                  router.push("/rfqs");
                } else {
                  easySectionRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
                }
              }}
            >
              <span className="material-symbols-outlined">edit_document</span>
              <span>Post RFQ</span>
            </button>

            <button
              type="button"
              className="sg-dk-util-btn"
              onClick={() => {
                if (!auth.isAuthenticated) {
                  router.push(`/login?redirect=${encodeURIComponent("/messages")}`);
                  return;
                }
                router.push("/messages");
              }}
            >
              <span className="material-symbols-outlined">chat_bubble_outline</span>
              {unreadCount > 0 && (
                <span className="sg-dk-util-badge">{unreadCount > 99 ? "99+" : unreadCount}</span>
              )}
              <span>Messages</span>
            </button>

            <button
              type="button"
              className="sg-dk-util-btn"
              onClick={() => router.push(`/buyer/cart${guestSuffix}`)}
            >
              <span className="material-symbols-outlined">shopping_cart</span>
              {cartItems.length > 0 && (
                <span className="sg-dk-util-badge">{cartItems.length}</span>
              )}
              <span>Inquiry Basket</span>
            </button>

            <div className="sg-dk-nav-dropdown-wrap" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                className="sg-dk-util-btn"
                onClick={() => {
                  if (auth.isBuyer) {
                    setOpenMenu(null);
                    router.push("/buyer/account");
                    return;
                  }
                  setOpenMenu((prev) => (prev === "account" ? null : "account"));
                }}
              >
                <span className="material-symbols-outlined">person_outline</span>
                <span>{auth.isAuthenticated && userDisplayName ? userDisplayName : "Account"}</span>
              </button>

              {openMenu === "account" && (
                <div className="sg-dk-dropdown-panel sg-dk-account-menu" role="menu">
                  {auth.isAuthenticated ? (
                    <>
                      <button
                        type="button"
                        className="sg-dk-dropdown-item"
                        onClick={() => {
                          setOpenMenu(null);
                          router.push("/orders");
                        }}
                      >
                        <span className="material-symbols-outlined">inventory_2</span>
                        <span>My Orders</span>
                      </button>
                      <button
                        type="button"
                        className="sg-dk-dropdown-item"
                        onClick={() => {
                          setOpenMenu(null);
                          router.push("/rfqs");
                        }}
                      >
                        <span className="material-symbols-outlined">description</span>
                        <span>My Requests (RFQs)</span>
                      </button>
                      <button
                        type="button"
                        className="sg-dk-dropdown-item"
                        onClick={() => {
                          setOpenMenu(null);
                          router.push(`/buyer/wishlist${guestSuffix}`);
                        }}
                      >
                        <span className="material-symbols-outlined">favorite_border</span>
                        <span>Saved Wishlist ({wishlistIds.length})</span>
                      </button>
                      <button
                        type="button"
                        className="sg-dk-dropdown-item"
                        onClick={() => {
                          setOpenMenu(null);
                          router.push("/settings");
                        }}
                      >
                        <span className="material-symbols-outlined">settings</span>
                        <span>Account Settings</span>
                      </button>
                      <button
                        type="button"
                        className="sg-dk-dropdown-item"
                        style={{ color: "#DC2626", borderTop: "1px solid #F2EAE0", marginTop: 4 }}
                        onClick={() => {
                          setOpenMenu(null);
                          authService.logout();
                          window.location.href = "/buyer/products?guest=1";
                        }}
                      >
                        <span className="material-symbols-outlined">logout</span>
                        <span>Sign Out</span>
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        className="sg-dk-dropdown-item"
                        style={{ fontWeight: 700, color: "#D68B0E" }}
                        onClick={() => {
                          setOpenMenu(null);
                          router.push(`/login?redirect=${encodeURIComponent("/buyer/products")}`);
                        }}
                      >
                        <span className="material-symbols-outlined">login</span>
                        <span>Sign In</span>
                      </button>
                      <button
                        type="button"
                        className="sg-dk-dropdown-item"
                        onClick={() => {
                          setOpenMenu(null);
                          router.push("/register");
                        }}
                      >
                        <span className="material-symbols-outlined">business</span>
                        <span>Register Organization</span>
                      </button>
                      <button
                        type="button"
                        className="sg-dk-dropdown-item"
                        onClick={() => {
                          setOpenMenu(null);
                          router.push("/buyer/wishlist?guest=1");
                        }}
                      >
                        <span className="material-symbols-outlined">favorite_border</span>
                        <span>Saved Wishlist ({wishlistIds.length})</span>
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* B. SEARCH SECTION */}
      <section className="sg-dk-search-section" aria-label="Search marketplace">
        <div className="sg-dk-container">
          <form
            className="sg-dk-search-box-wrap"
            onSubmit={(e) => {
              e.preventDefault();
              onSetShowSuggestions(false);
              gridSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
            }}
          >
            <div className="sg-dk-search-pill">
              <input
                type="search"
                value={searchInput}
                onFocus={() => onSetShowSuggestions(true)}
                onBlur={() => window.setTimeout(() => onSetShowSuggestions(false), 180)}
                onChange={(e) => onSetSearchInput(e.target.value)}
                placeholder="Search for fabrics, garments, trims, manufacturers..."
                aria-label="Search for fabrics, garments, trims, manufacturers"
              />
              {searchInput && (
                <button
                  type="button"
                  className="sg-dk-search-clear"
                  onClick={onClearSearch}
                  aria-label="Clear search"
                >
                  <span className="material-symbols-outlined">close</span>
                </button>
              )}
              <span className="sg-dk-search-divider" aria-hidden="true" />
              <button
                type="button"
                className="sg-dk-img-search-btn"
                onClick={onTriggerImageSearch}
                disabled={imageSearchBusy}
              >
                <span className="material-symbols-outlined">image_search</span>
                <span>{imageSearchBusy ? "Searching..." : "Image Search"}</span>
              </button>
              <button type="submit" className="sg-dk-search-cta">
                <span className="material-symbols-outlined">search</span>
                <span>Search</span>
              </button>
            </div>

            {showSuggestions && suggestions.length > 0 && (
              <div className="sg-suggestions-dropdown" role="listbox">
                {suggestions.map((s) => (
                  <button
                    key={s}
                    type="button"
                    className="sg-suggestion-item"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      onSelectSuggestion(s);
                    }}
                  >
                    <span className="material-symbols-outlined">search</span>
                    <span>{s}</span>
                  </button>
                ))}
              </div>
            )}
          </form>
        </div>
      </section>

      {/* C. HORIZONTAL CATEGORIES */}
      <section className="sg-dk-cats-strip" aria-label="Marketplace categories">
        <div className="sg-dk-container sg-dk-cats-row-wrap">
          <div ref={catsScrollRef} className="sg-dk-cats-scroll">
            {horizontalCategories.map((cat) => {
              const isAll = cat.slug === "all-categories";
              const isSelected =
                selectedDualSlug === cat.slug ||
                (isAll && (!selectedDualSlug || selectedDualSlug === "all-categories"));
              const imgUrl = getCategoryImageUrl(cat.slug, cat.imageRef);
              return (
                <button
                  key={cat.slug}
                  type="button"
                  className={`sg-dk-cat-tile ${isSelected ? "active" : ""}`}
                  onClick={() => handleDesktopCategoryClick(cat)}
                >
                  <span className="sg-dk-cat-box">
                    {isAll ? (
                      <span className="material-symbols-outlined">grid_view</span>
                    ) : imgUrl ? (
                      <img src={imgUrl} alt={cat.name} loading="lazy" />
                    ) : (
                      <span className="material-symbols-outlined">category</span>
                    )}
                  </span>
                  <span className="sg-dk-cat-name">{cat.name}</span>
                </button>
              );
            })}
          </div>
          <button
            type="button"
            className="sg-dk-cats-next-btn"
            aria-label="Scroll categories right"
            onClick={() => {
              catsScrollRef.current?.scrollBy({ left: 320, behavior: "smooth" });
            }}
          >
            <span className="material-symbols-outlined" style={{ fontSize: 18 }}>
              chevron_right
            </span>
          </button>
        </div>
      </section>

      <main className="sg-dk-container sg-dk-main">
        {/* D. HERO BANNER CAROUSEL */}
        <section
          aria-label="Featured Sourcing Banner"
          onMouseEnter={() => setHeroPaused(true)}
          onMouseLeave={() => setHeroPaused(false)}
          onFocus={() => setHeroPaused(true)}
          onBlur={() => setHeroPaused(false)}
        >
          <div className="sg-dk-hero-viewport" aria-roledescription="carousel">
            <div
              className={`sg-dk-hero-track ${heroAnimate && !reducedMotion ? "animated" : ""}`}
              style={{ transform: `translate3d(-${heroTrackIdx * 100}%, 0, 0)` }}
              onTransitionEnd={handleHeroTrackTransitionEnd}
            >
              {heroRenderSlides.map((slide, idx) => {
                const logicalIdx =
                  activeHeroSlides.length > 0 ? idx % activeHeroSlides.length : 0;
                const isPrimarySlide = logicalIdx === 0;
                const slideImg = resolveDesktopHeroImage(slide, logicalIdx);

                return (
                  <div
                    key={`hero-slide-${idx}-${slide?.id || "default"}`}
                    className="sg-dk-hero-card"
                    aria-hidden={idx !== heroTrackIdx}
                  >
                    <div className="sg-dk-hero-copy">
                      {isPrimarySlide ? (
                        <h1 className="sg-dk-hero-title">
                          {renderDesktopHeroHeadline(slide?.title || "", true)}
                        </h1>
                      ) : (
                        <h2 className="sg-dk-hero-title">
                          {renderDesktopHeroHeadline(slide?.title || "", false)}
                        </h2>
                      )}
                      <p className="sg-dk-hero-sub">
                        {slide?.subtitle || "Source, Design & Manufacture"}
                      </p>
                      <button
                        type="button"
                        className="sg-dk-hero-cta"
                        onClick={() => handleHeroSlideCta(slide)}
                      >
                        <span>{slide?.ctaLabel || "Explore Now"}</span>
                        <span className="material-symbols-outlined" style={{ fontSize: 18 }}>
                          arrow_forward
                        </span>
                      </button>
                    </div>

                    <div className="sg-dk-hero-media">
                      {!slide?.imageUrl && slide?.animationType === "SLIDING_COLLECTION" ? (
                        <div className="sg-dk-hero-collage">
                          {BANNER_ASSETS.newCollection.slice(0, 3).map((src, cardIdx) => (
                            <div key={cardIdx} className="sg-dk-hero-lookbook-card">
                              <img src={src} alt="New collection garment" />
                            </div>
                          ))}
                        </div>
                      ) : !slide?.imageUrl && slide?.animationType === "CARDS_3D_SHOWCASE" ? (
                        <div className="sg-dk-hero-collage">
                          {BANNER_ASSETS.trendingPairs[0].map((pair) => (
                            <div key={pair.label} className="sg-dk-hero-pair-card">
                              <img src={pair.image} alt={pair.label} />
                              <span className="sg-dk-hero-pair-label">{pair.label}</span>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <img
                          src={slideImg}
                          alt={slide?.title || "Verified Apparel Manufacturers"}
                        />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {activeHeroSlides.length > 1 && (
            <div className="sg-dk-hero-dots" role="tablist" aria-label="Hero banner slides">
              {activeHeroSlides.map((slide, idx) => {
                const isActive = idx === activeHeroDotIdx;
                return (
                  <button
                    key={slide?.id || idx}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    className={`sg-dk-hero-dot ${isActive ? "active" : ""}`}
                    onClick={() => jumpToHeroSlide(idx)}
                    aria-label={`Go to banner ${idx + 1}: ${slide?.title || "Featured Sourcing"}`}
                  />
                );
              })}
            </div>
          )}
        </section>

        {/* E. TRENDING COLLECTIONS (Exact dual-row scrolling strip with gold theme accents) */}
        <section className="sg-dk-creators-box" aria-label="Trending Collections">
          <TrendingCreatorsSection
            creators={creators}
            loading={creatorsLoading}
            error={creatorsError}
            onPressCreator={onPressCreator}
            onPressViewAll={onPressViewAllCreators}
            onRetry={onRetryCreators}
          />
        </section>

        {/* F. HOW IT WORKS */}
        <section ref={howSectionRef} id="how-it-works" className="sg-dk-how-bar" aria-label="How It Works">
          <div className="sg-dk-how-intro">
            <h2>How It Works?</h2>
            <p>Source in 4 simple steps</p>
          </div>

          <div className="sg-dk-how-steps">
            <div className="sg-dk-how-step">
              <span className="sg-dk-how-ic">
                <span className="material-symbols-outlined">edit_document</span>
              </span>
              <div>
                <strong>1. Post RFQ</strong>
                <span>Tell us what you need</span>
              </div>
            </div>
            <span className="material-symbols-outlined sg-dk-how-chevron" aria-hidden="true">
              chevron_right
            </span>

            <div className="sg-dk-how-step">
              <span className="sg-dk-how-ic">
                <span className="material-symbols-outlined">handshake</span>
              </span>
              <div>
                <strong>2. Get Quotes</strong>
                <span>Receive from verified suppliers</span>
              </div>
            </div>
            <span className="material-symbols-outlined sg-dk-how-chevron" aria-hidden="true">
              chevron_right
            </span>

            <div className="sg-dk-how-step">
              <span className="sg-dk-how-ic">
                <span className="material-symbols-outlined">tune</span>
              </span>
              <div>
                <strong>3. Compare &amp; Select</strong>
                <span>Check price, MOQ, and lead time</span>
              </div>
            </div>
            <span className="material-symbols-outlined sg-dk-how-chevron" aria-hidden="true">
              chevron_right
            </span>

            <div className="sg-dk-how-step">
              <span className="sg-dk-how-ic">
                <span className="material-symbols-outlined">local_shipping</span>
              </span>
              <div>
                <strong>4. Start Production</strong>
                <span>Get your order manufactured</span>
              </div>
            </div>
          </div>
        </section>

        {/* G. PRODUCT LISTING (4 COLUMNS x 3 ROWS) */}
        <section ref={gridSectionRef} id="desktop-products-grid" aria-label="Supplier Products">
          {(imageSearchItems !== null || debouncedQuery || activeFilterCount > 0 || quickFilter !== "ALL") && (
            <div className="sg-dk-filter-strip">
              <div className="sg-dk-filter-left">
                <button type="button" className="sg-dk-filter-chip active" onClick={onOpenSortModal}>
                  <span className="material-symbols-outlined">swap_vert</span>
                  <span>Sort</span>
                </button>
                <button type="button" className="sg-dk-filter-chip" onClick={onOpenFilterModal}>
                  <span className="material-symbols-outlined">tune</span>
                  <span>Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ""}</span>
                </button>
                {imageSearchKeywords.length > 0 && (
                  <span style={{ fontSize: 12, color: "#6B7280" }}>
                    Visual match: {imageSearchKeywords.join(", ")}
                  </span>
                )}
                {debouncedQuery && (
                  <span className="sg-dk-filter-chip active" onClick={onClearSearch}>
                    &ldquo;{debouncedQuery}&rdquo; ×
                  </span>
                )}
                <button type="button" className="sg-dk-filter-chip" onClick={onClearAllFilters}>
                  Reset Filters
                </button>
              </div>
              <span style={{ fontSize: 12.5, fontWeight: 600, color: "#6B7280" }}>
                {displayedProducts.length} shown of {totalProducts || displayedProducts.length}
              </span>
            </div>
          )}

          {productsLoading && visibleGridProducts.length === 0 ? (
            <div className="sg-dk-grid-4col">
              {Array.from({ length: 12 }).map((_, i) => (
                <div key={i} className="sg-product-skeleton" style={{ borderColor: "#E9DCCB" }}>
                  <div className="sg-product-skel-img" />
                  <div className="sg-product-skel-line lg" />
                  <div className="sg-product-skel-line sm" />
                  <div className="sg-product-skel-line md" />
                </div>
              ))}
            </div>
          ) : productsError && visibleGridProducts.length === 0 ? (
            <div className="sg-products-state error">
              <p>{productsError}</p>
              <button type="button" onClick={onRetryProducts}>
                Retry
              </button>
            </div>
          ) : visibleGridProducts.length === 0 ? (
            <div className="sg-products-state">
              <span className="material-symbols-outlined">inventory_2</span>
              <h4>No matching products found</h4>
              <p>Try clearing filters or searching another garment, fabric, or trim keyword.</p>
              <button type="button" onClick={onClearAllFilters}>
                Reset Filters
              </button>
            </div>
          ) : (
            <>
              <div className="sg-dk-grid-4col">
                {visibleGridProducts.map((product) => {
                  const img = resolveMediaUrl(
                    product.imageUrl || product.images?.[0]?.imageUrl || ""
                  );
                  const { price, unit } = computePriceInfo(product);
                  const badge = computeHighlightBadge(product, false);
                  const org = product.supplierProfile?.organization;
                  const supplierName = org?.name || "Verified Supplier";
                  const locationText = [org?.city, org?.country].filter(Boolean).join(", ");
                  const isSaved = wishlistIds.includes(product.id);
                  const moqValue = Math.max(1, Number(product.moq || 1));
                  const isReady = badge.tone === "green";

                  return (
                    <article
                      key={product.id}
                      className="sg-dk-product-card"
                      onClick={() => onOpenProduct(product)}
                    >
                      <div className="sg-dk-card-img-box">
                        {img ? (
                          <img src={img} alt={product.name} loading="lazy" />
                        ) : (
                          <span className="material-symbols-outlined" style={{ fontSize: 42, color: "#9CA3AF" }}>
                            checkroom
                          </span>
                        )}
                        <button
                          type="button"
                          className="sg-dk-card-heart"
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleWishlist(product.id);
                          }}
                          aria-label={isSaved ? "Remove from wishlist" : "Add to wishlist"}
                        >
                          <svg viewBox="0 0 24 24" aria-hidden="true">
                            <path
                              d="M12 20.6l-1.45-1.32C5.4 14.56 2 11.48 2 7.75 2 4.72 4.42 2.4 7.45 2.4c1.74 0 3.41.81 4.55 2.09C13.14 3.21 14.81 2.4 16.55 2.4 19.58 2.4 22 4.72 22 7.75c0 3.73-3.4 6.81-8.55 11.54L12 20.6z"
                              fill={isSaved ? "#D68B0E" : "none"}
                              stroke={isSaved ? "#D68B0E" : "#374151"}
                              strokeWidth="1.9"
                            />
                          </svg>
                        </button>
                      </div>

                      <div className="sg-dk-card-body">
                        <h3 className="sg-dk-card-title" title={product.name}>
                          {product.name}
                        </h3>
                        <p className="sg-dk-card-sub">
                          {product.itemType || product.businessCategory || "Garment"}
                        </p>
                        <p className="sg-dk-card-price">
                          {price} <span>/ {unit}</span>
                        </p>
                        <p className="sg-dk-card-moq">
                          MOQ: {moqValue} {unit}
                          {moqValue > 1 && unit === "pc" ? "s" : ""}
                        </p>
                        <div className="sg-dk-card-supplier">
                          <span className="material-symbols-outlined">factory</span>
                          <span className="sg-dk-sup-name" title={supplierName}>
                            {supplierName}
                          </span>
                          {org?.verificationStatus === "APPROVED" && (
                            <span
                              className="material-symbols-outlined sg-dk-sup-verified"
                              title="Verified Supplier"
                            >
                              verified
                            </span>
                          )}
                          {locationText && (
                            <>
                              <span className="material-symbols-outlined">location_on</span>
                              <span className="sg-dk-sup-loc" title={locationText}>
                                {locationText}
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      <div className={`sg-dk-card-footer ${isReady ? "green" : "gold"}`}>
                        <span className="sg-dk-footer-badge-left">
                          <span className="material-symbols-outlined">
                            {isReady ? "verified" : badge.icon === "tag" ? "sell" : "auto_awesome"}
                          </span>
                          <span>{badge.label}</span>
                        </span>
                        <span aria-hidden="true">›</span>
                      </div>
                    </article>
                  );
                })}
              </div>

              {(displayedProducts.length > visibleGridProducts.length ||
                (!imageSearchItems && products.length < totalProducts)) && (
                <div className="sg-dk-load-more-row">
                  <button
                    type="button"
                    className="sg-dk-load-more-btn"
                    disabled={loadingMore}
                    onClick={() => {
                      if (displayedProducts.length > visibleGridProducts.length) {
                        setDesktopVisibleCount((c) => c + 12);
                      } else {
                        setDesktopVisibleCount((c) => c + 12);
                        onLoadMoreProducts();
                      }
                    }}
                  >
                    {loadingMore
                      ? "Loading more products..."
                      : `View More Products (${Math.max(
                          displayedProducts.length - visibleGridProducts.length,
                          totalProducts - visibleGridProducts.length
                        )} more)`}
                  </button>
                </div>
              )}
            </>
          )}
        </section>

        {/* H. EASY SOURCING */}
        <section ref={easySectionRef} id="easy-sourcing" className="sg-dk-easy-card" aria-label="Easy Sourcing">
          <div className="sg-dk-easy-copy">
            <h2>EASY SOURCING</h2>
            <p>An easy way to post your sourcing requests and get quotes.</p>
            <ul className="sg-dk-easy-bullets">
              <li>
                <span className="material-symbols-outlined">check_circle</span>
                <span>One request, multiple quotes</span>
              </li>
              <li>
                <span className="material-symbols-outlined">check_circle</span>
                <span>Verified suppliers matching</span>
              </li>
              <li>
                <span className="material-symbols-outlined">check_circle</span>
                <span>Quotes comparison and sample request</span>
              </li>
            </ul>
            <button
              type="button"
              className="sg-dk-easy-learn"
              onClick={() => howSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "center" })}
            >
              <span>Learn More</span>
              <span aria-hidden="true">›</span>
            </button>
          </div>

          <div className="sg-dk-easy-photo">
            <img
              src="https://res.cloudinary.com/yvf288wf/image/upload/v1797486916/stitchgrid/static/frontend/frontend/home/banners/new-collection/model-olive-overshirt.png"
              alt="Apparel sourcing specialist"
              loading="lazy"
            />
          </div>

          <form className="sg-dk-rfq-box" onSubmit={handleEasyRfqSubmit}>
            <h3>Want to get quotations?</h3>
            <input
              type="text"
              className="sg-dk-rfq-input"
              placeholder="Product name or keywords"
              value={rfqProduct}
              onChange={(e) => setRfqProduct(e.target.value)}
            />
            <textarea
              rows={3}
              className="sg-dk-rfq-textarea"
              placeholder="Product Description"
              value={rfqDesc}
              onChange={(e) => setRfqDesc(e.target.value)}
            />
            <div className="sg-dk-rfq-two-col">
              <input
                type="number"
                min={1}
                className="sg-dk-rfq-input"
                placeholder="Purchase Quantity"
                value={rfqQty}
                onChange={(e) => setRfqQty(e.target.value)}
              />
              <select
                className="sg-dk-rfq-select"
                value={rfqUnit}
                onChange={(e) => setRfqUnit(e.target.value)}
                aria-label="Unit"
              >
                <option value="Piece(s)">Piece(s)</option>
                <option value="Meter(s)">Meter(s)</option>
                <option value="Kg">Kg</option>
                <option value="Set(s)">Set(s)</option>
              </select>
            </div>
            {rfqNotice && (
              <p
                style={{
                  margin: 0,
                  fontSize: 12,
                  fontWeight: 600,
                  color: rfqNotice.tone === "ok" ? "#008F55" : "#DC2626",
                }}
              >
                {rfqNotice.text}
              </p>
            )}
            <button type="submit" className="sg-dk-rfq-submit" disabled={rfqBusy}>
              {rfqBusy ? "Posting Request..." : "Post Your Request Now"}
            </button>
          </form>
        </section>

        {/* I. SECURED TRADING SERVICE */}
        <section className="sg-dk-secured-banner" aria-label="Secured Trading Service">
          <div className="sg-dk-secured-left">
            <div className="sg-dk-secured-shield" aria-hidden="true">
              <svg viewBox="0 0 64 64" width="58" height="58">
                <defs>
                  <linearGradient id="sgShieldBg" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#FFF7EA" stopOpacity="0.28" />
                    <stop offset="100%" stopColor="#D68B0E" stopOpacity="0.45" />
                  </linearGradient>
                </defs>
                <path
                  d="M32 6 54 14v15c0 14.5-9.4 24.4-22 29-12.6-4.6-22-14.5-22-29V14L32 6Z"
                  fill="url(#sgShieldBg)"
                  stroke="#F8E0C8"
                  strokeWidth="2.4"
                />
                <path
                  d="m23 32.5 6.2 6.2 12.2-12.2"
                  fill="none"
                  stroke="#FFFFFF"
                  strokeWidth="3.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
            <div className="sg-dk-secured-copy">
              <h3>Secured Trading Service</h3>
              <div className="sg-dk-secured-pillars">
                <span>
                  <span className="material-symbols-outlined">verified_user</span>
                  Verified Suppliers
                </span>
                <span>
                  <span className="material-symbols-outlined">payments</span>
                  PO Milestone Payments
                </span>
                <span>
                  <span className="material-symbols-outlined">local_shipping</span>
                  Order Tracking
                </span>
                <span>
                  <span className="material-symbols-outlined">support_agent</span>
                  Dedicated Support
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            className="sg-dk-secured-cta"
            onClick={() => setInfoModal("SECURED")}
          >
            Learn More
          </button>
        </section>
      </main>

      {/* J. FOOTER */}
      <footer className="sg-dk-footer">
        <div className="sg-dk-container">
          <div className="sg-dk-footer-grid">
            <div>
              <div className="sg-dk-logo" style={{ cursor: "default" }}>
                <span className="sg-dk-logo-stitch">STITCH</span>
                <span className="sg-dk-logo-grid">GRID</span>
              </div>
              <p className="sg-dk-footer-desc">
                A B2B marketplace for fabrics, apparel and manufacturing.
              </p>
              <div className="sg-dk-store-badges">
                <button
                  type="button"
                  className="sg-dk-store-btn"
                  onClick={() => setInfoModal("APPS")}
                >
                  <span className="material-symbols-outlined" style={{ fontSize: 18 }}>
                    phone_iphone
                  </span>
                  <div>
                    <span>Download on the</span>
                    <strong>App Store</strong>
                  </div>
                </button>
                <button
                  type="button"
                  className="sg-dk-store-btn"
                  onClick={() => setInfoModal("APPS")}
                >
                  <span className="material-symbols-outlined" style={{ fontSize: 18 }}>
                    play_arrow
                  </span>
                  <div>
                    <span>GET IT ON</span>
                    <strong>Google Play</strong>
                  </div>
                </button>
              </div>
            </div>

            <div>
              <h4>Discover</h4>
              <ul className="sg-dk-footer-links">
                <li>
                  <button type="button" onClick={() => router.push(`/buyer/categories${guestSuffix}`)}>
                    All Categories
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => gridSectionRef.current?.scrollIntoView({ behavior: "smooth" })}
                  >
                    Products
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() =>
                      router.push(`/buyer/categories?tab=manufacturing${guestSuffix ? "&guest=1" : ""}`)
                    }
                  >
                    Suppliers
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => router.push("/register?role=BUYER")}>
                    For Buyers
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => router.push("/register?role=SUPPLIER")}>
                    For Suppliers
                  </button>
                </li>
              </ul>
            </div>

            <div>
              <h4>Company</h4>
              <ul className="sg-dk-footer-links">
                <li>
                  <button type="button" onClick={() => setInfoModal("ABOUT")}>
                    About Us
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => setInfoModal("CONTACT")}>
                    Contact Us
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => setInfoModal("FAQ")}>
                    Help &amp; FAQ
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => setInfoModal("TERMS")}>
                    Terms &amp; Conditions
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => router.push("/privacy-policy")}>
                    Privacy Policy
                  </button>
                </li>
              </ul>
            </div>

            <div>
              <h4>Follow Us</h4>
              <div className="sg-dk-social-row">
                <a
                  href="https://www.linkedin.com"
                  target="_blank"
                  rel="noreferrer"
                  className="sg-dk-social-btn"
                  aria-label="STITCHGRID on LinkedIn"
                >
                  <strong style={{ fontSize: 12 }}>in</strong>
                </a>
                <a
                  href="https://www.instagram.com"
                  target="_blank"
                  rel="noreferrer"
                  className="sg-dk-social-btn"
                  aria-label="STITCHGRID on Instagram"
                >
                  <span className="material-symbols-outlined" style={{ fontSize: 17 }}>
                    photo_camera
                  </span>
                </a>
                <a
                  href="https://www.youtube.com"
                  target="_blank"
                  rel="noreferrer"
                  className="sg-dk-social-btn"
                  aria-label="STITCHGRID on YouTube"
                >
                  <span className="material-symbols-outlined" style={{ fontSize: 17 }}>
                    play_circle
                  </span>
                </a>
                <a
                  href="https://www.facebook.com"
                  target="_blank"
                  rel="noreferrer"
                  className="sg-dk-social-btn"
                  aria-label="STITCHGRID on Facebook"
                >
                  <strong style={{ fontSize: 13 }}>f</strong>
                </a>
              </div>
            </div>
          </div>

          <div className="sg-dk-footer-bottom">
            <span>© 2026 STITCHGRID. All rights reserved.</span>
            <div className="sg-dk-footer-legal">
              <button type="button" onClick={() => setInfoModal("TERMS")}>
                Terms
              </button>
              <span aria-hidden="true">|</span>
              <button type="button" onClick={() => router.push("/privacy-policy")}>
                Privacy
              </button>
              <span aria-hidden="true">|</span>
              <button type="button" onClick={() => setInfoModal("COOKIES")}>
                Cookie Policy
              </button>
            </div>
          </div>
        </div>
      </footer>

      {/* DESKTOP INFO MODAL */}
      {infoModal && (
        <div className="sg-sheet-backdrop" onClick={() => setInfoModal(null)}>
          <div
            className="sg-pdp-modal-card"
            style={{ borderRadius: 16, maxWidth: 460 }}
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sg-sheet-header">
              <h3>
                {infoModal === "SECURED"
                  ? "STITCHGRID Secured Trading Service"
                  : infoModal === "ABOUT"
                    ? "About STITCHGRID"
                    : infoModal === "CONTACT"
                      ? "Contact Support"
                      : infoModal === "FAQ"
                        ? "Help & FAQ"
                        : infoModal === "TERMS"
                          ? "Terms & Conditions"
                          : infoModal === "COOKIES"
                            ? "Cookie Policy"
                            : "STITCHGRID Mobile App"}
              </h3>
              <button type="button" onClick={() => setInfoModal(null)} aria-label="Close">
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <div style={{ padding: "14px 18px 20px", fontSize: 13.5, lineHeight: 1.6, color: "#374151" }}>
              {infoModal === "SECURED" && (
                <p style={{ margin: 0 }}>
                  STITCHGRID connects buyers directly with approved apparel, fabric, and trim manufacturers. Purchase Orders use structured payment milestones, transparent quality checks, real-time order tracking, and dispute resolution support.
                </p>
              )}
              {infoModal === "ABOUT" && (
                <p style={{ margin: 0 }}>
                  STITCHGRID is a B2B garment sourcing and manufacturing network helping fashion brands and sourcing teams discover verified mills, submit bulk RFQs, manage sampling, and track production milestones.
                </p>
              )}
              {infoModal === "CONTACT" && (
                <p style={{ margin: 0 }}>
                  For buyer or supplier onboarding and order support, reach us at{" "}
                  <strong>officialsocialure@gmail.com</strong>.
                </p>
              )}
              {infoModal === "FAQ" && (
                <p style={{ margin: 0 }}>
                  Submit an RFQ from any product page, Inquiry Basket, or the Easy Sourcing form to receive tailored quotations, lead times, and sample availability directly from approved manufacturers.
                </p>
              )}
              {infoModal === "TERMS" && (
                <p style={{ margin: 0 }}>
                  All RFQs, quotations, samples, and milestone purchase orders on STITCHGRID follow agreed commercial terms between registered buyer and supplier organizations.
                </p>
              )}
              {infoModal === "COOKIES" && (
                <p style={{ margin: 0 }}>
                  STITCHGRID uses essential browser storage to maintain your authenticated session, guest cart, saved delivery addresses, and shortlisted wishlist items.
                </p>
              )}
              {infoModal === "APPS" && (
                <p style={{ margin: 0 }}>
                  STITCHGRID Mobile for Buyers &amp; Suppliers is available for Android &amp; iOS devices. You can also browse, shortlist, submit RFQs, and track orders directly here on desktop.
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
