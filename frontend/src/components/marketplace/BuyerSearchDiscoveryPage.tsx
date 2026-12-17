"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { api } from "@/services/api";
import {
  resolveMediaUrl,
  type MarketplaceProduct,
} from "@/components/marketplace/homeConfig";
import "@/app/buyer-search.css";

type SearchSuggestionsResponse = {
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
      categoryGroup: string;
      filterType: string;
      filterValue: string | null;
    }>;
  };
};

type SearchTile = {
  name: string;
  image: string;
  params: Record<string, string>;
};

type SearchCategorySuggestion = {
  id: string;
  name: string;
  slug: string;
  categoryGroup: string;
  filterType: string;
  filterValue: string | null;
};

type SearchSupplierSuggestion = {
  id: string;
  supplierProfileId: string | null;
  name: string;
  city?: string | null;
  businessType?: string | null;
};

const RECENT_KEY = "sg_recent_buyer_searches";
const DEFAULT_RECENT = ["Shirts", "Cotton Fabrics"];
const MAX_RECENT = 10;

const POPULAR_SEARCHES: SearchTile[] = [
  { name: "Shirts", image: "", params: { q: "Shirts", category: "Shirts" } },
  { name: "T-Shirts", image: "", params: { categorySlug: "t-shirts", category: "T-Shirts" } },
  { name: "Denim", image: "", params: { categorySlug: "denim", category: "Denim" } },
  { name: "Fabrics", image: "", params: { categorySlug: "fabrics", category: "Fabrics", businessCategory: "Fabrics" } },
  { name: "Sarees", image: "", params: { q: "Sarees", category: "Sarees" } },
  { name: "Kurtas", image: "", params: { categorySlug: "dresses-and-kurtis", category: "Kurtas", businessCategory: "Garments" } },
  { name: "Trims", image: "", params: { categorySlug: "trims", category: "Trims", businessCategory: "Trims" } },
  { name: "Sampling", image: "", params: { categorySlug: "sampling", category: "Sampling", businessCategory: "Sampling" } },
];

const MEN_TILES: SearchTile[] = [
  { name: "Men's Wear", image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486815/stitchgrid/static/frontend/frontend/categories/mens-wear.png", params: { gender: "Men", label: "Men's Wear" } },
  { name: "Shirt", image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486822/stitchgrid/static/frontend/frontend/categories/shirts.png", params: { gender: "Men", category: "Shirts", label: "Men's Shirts" } },
  { name: "T-Shirt", image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486827/stitchgrid/static/frontend/frontend/categories/t-shirts.png", params: { gender: "Men", category: "T-Shirts", label: "Men's T-Shirts" } },
  { name: "Denim", image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486797/stitchgrid/static/frontend/frontend/categories/denim.png", params: { gender: "Men", category: "Denim", label: "Men's Denim" } },
  { name: "Jeans", image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486808/stitchgrid/static/frontend/frontend/categories/jeans-and-denim-wear.png", params: { gender: "Men", category: "Jeans", label: "Men's Jeans" } },
  { name: "Hoodies", image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486805/stitchgrid/static/frontend/frontend/categories/hoodies-and-sweatshirts.png", params: { gender: "Men", category: "Hoodies", label: "Men's Hoodies" } },
  { name: "Jackets", image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486807/stitchgrid/static/frontend/frontend/categories/jackets-and-coats.png", params: { gender: "Men", category: "Jackets", label: "Men's Jackets" } },
  { name: "Activewear", image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486824/stitchgrid/static/frontend/frontend/categories/sportswear-and-activewear.png", params: { gender: "Men", category: "Activewear", label: "Men's Activewear" } },
];

const WOMEN_TILES: SearchTile[] = [
  { name: "Women's Wear", image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486835/stitchgrid/static/frontend/frontend/categories/womens-wear.png", params: { gender: "Women", label: "Women's Wear" } },
  { name: "Dresses", image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486798/stitchgrid/static/frontend/frontend/categories/dresses-and-kurtis.png", params: { gender: "Women", category: "Dresses", label: "Women's Dresses" } },
  { name: "Tops", image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486835/stitchgrid/static/frontend/frontend/categories/womens-wear.png", params: { gender: "Women", category: "Tops", label: "Women's Tops" } },
  { name: "Shirts", image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486822/stitchgrid/static/frontend/frontend/categories/shirts.png", params: { gender: "Women", category: "Shirts", label: "Women's Shirts" } },
  { name: "Denim", image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486797/stitchgrid/static/frontend/frontend/categories/denim.png", params: { gender: "Women", category: "Denim", label: "Women's Denim" } },
  { name: "Sweaters", image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486805/stitchgrid/static/frontend/frontend/categories/hoodies-and-sweatshirts.png", params: { gender: "Women", category: "Sweaters", label: "Women's Sweaters" } },
  { name: "Ethnic Wear", image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486800/stitchgrid/static/frontend/frontend/categories/ethnic-wear.png", params: { gender: "Women", category: "Ethnic Wear", label: "Women's Ethnic Wear" } },
  { name: "Activewear", image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486824/stitchgrid/static/frontend/frontend/categories/sportswear-and-activewear.png", params: { gender: "Women", category: "Activewear", label: "Women's Activewear" } },
];

function getImageUrl(url?: string | null) {
  return url ? resolveMediaUrl(url) : "";
}

export default function BuyerSearchDiscoveryPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const isGuest = searchParams.get("guest") === "1";
  const inputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const requestRef = useRef(0);

  const [query, setQuery] = useState("");
  const [gender, setGender] = useState<"Men" | "Women">("Women");
  const [recent, setRecent] = useState<string[]>([]);
  const [suggestions, setSuggestions] = useState<SearchSuggestionsResponse | null>(null);
  const [suggestionsLoading, setSuggestionsLoading] = useState(false);
  const [imageBusy, setImageBusy] = useState(false);
  const [imagePickerOpen, setImagePickerOpen] = useState(false);
  const [imageError, setImageError] = useState("");
  const [imagePreview, setImagePreview] = useState("");
  const [imageResults, setImageResults] = useState<MarketplaceProduct[] | null>(null);
  const [detectedCategory, setDetectedCategory] = useState("");

  const activeTiles = gender === "Men" ? MEN_TILES : WOMEN_TILES;
  useEffect(() => {
    if (!imagePreview) return;
    return () => URL.revokeObjectURL(imagePreview);
  }, [imagePreview]);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(RECENT_KEY);
      setRecent(raw ? JSON.parse(raw).filter((item: unknown) => typeof item === "string") : DEFAULT_RECENT);
    } catch {
      setRecent(DEFAULT_RECENT);
    }
  }, []);

  const saveRecent = useCallback((term: string) => {
    const clean = term.trim();
    if (!clean) return;
    setRecent((current) => {
      const next = [clean, ...current.filter((item) => item.toLowerCase() !== clean.toLowerCase())].slice(0, MAX_RECENT);
      try {
        window.localStorage.setItem(RECENT_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  }, []);

  useEffect(() => {
    const clean = query.trim();
    if (!clean) {
      setSuggestions(null);
      setSuggestionsLoading(false);
      return;
    }
    const requestId = ++requestRef.current;
    setSuggestionsLoading(true);
    const timer = window.setTimeout(async () => {
      try {
        const result = await api.get<SearchSuggestionsResponse>(
          `/products/search-suggestions?q=${encodeURIComponent(clean)}&limit=8`
        );
        if (requestId === requestRef.current) setSuggestions(result);
      } catch {
        if (requestId === requestRef.current) setSuggestions(null);
      } finally {
        if (requestId === requestRef.current) setSuggestionsLoading(false);
      }
    }, 220);
    return () => window.clearTimeout(timer);
  }, [query]);

  const navigateToProducts = useCallback((params: Record<string, string>, historyLabel?: string) => {
    if (historyLabel) saveRecent(historyLabel);
    const next = new URLSearchParams(params);
    if (isGuest) next.set("guest", "1");
    router.push(`/buyer/products?${next.toString()}`);
  }, [isGuest, router, saveRecent]);

  const submitSearch = useCallback((term = query) => {
    const clean = term.trim();
    if (!clean) return;
    navigateToProducts({ q: clean, label: clean }, clean);
  }, [navigateToProducts, query]);

  const openProduct = useCallback((id: string, name: string) => {
    saveRecent(name);
    router.push(`/buyer/products/${encodeURIComponent(id)}${isGuest ? "?guest=1" : ""}`);
  }, [isGuest, router, saveRecent]);

  const handleImageSelected = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    const source = event.currentTarget === cameraInputRef.current ? "CAMERA" : "GALLERY";
    event.target.value = "";
    setImagePickerOpen(false);
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      setImagePreview("");
      setImageError("Please choose an image smaller than 10 MB.");
      return;
    }
    setImageBusy(true);
    setImageError("");
    setImageResults(null);
    setDetectedCategory("");
    setImagePreview(URL.createObjectURL(file));
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ""));
        reader.onerror = () => reject(new Error("Could not read this image."));
        reader.readAsDataURL(file);
      });
      const result = await api.post<{
        items?: MarketplaceProduct[];
        detectedAttributes?: { preferredCategory?: string; matchedKeywords?: string[] };
      }>("/products/image-search", {
        imageBase64: base64,
        mimeType: file.type || "image/jpeg",
        fileName: file.name,
        source,
        hint: query.trim() || undefined,
      });
      setImageResults(Array.isArray(result?.items) ? result.items : []);
      setDetectedCategory(result?.detectedAttributes?.preferredCategory || "");
    } catch (error: any) {
      setImageError(error?.message || "Image search failed. Please try again.");
    } finally {
      setImageBusy(false);
    }
  };

  const clearRecent = () => {
    setRecent([]);
    try { window.localStorage.setItem(RECENT_KEY, "[]"); } catch {}
  };

  const removeRecent = (term: string) => {
    setRecent((current) => {
      const next = current.filter((item) => item !== term);
      try { window.localStorage.setItem(RECENT_KEY, JSON.stringify(next)); } catch {}
      return next;
    });
  };

  const suggestionsVisible = query.trim().length > 0;

  const categorySuggestion = (cat: SearchCategorySuggestion) => {
    const params: Record<string, string> = { categorySlug: cat.slug, category: cat.name, label: cat.name };
    if (cat.filterType === "BUSINESS_CATEGORY" && cat.filterValue) params.businessCategory = cat.filterValue;
    navigateToProducts(params, cat.name);
  };

  const supplierSuggestion = (supplier: SearchSupplierSuggestion) => {
    if (supplier.supplierProfileId) {
      navigateToProducts({ supplierProfileId: supplier.supplierProfileId, label: supplier.name }, supplier.name);
    } else {
      submitSearch(supplier.name);
    }
  };

  const popularClick = (item: SearchTile) => navigateToProducts(item.params, item.name);

  return (
    <div className="sg-search-discovery-viewport">
      <div className="sg-search-discovery-shell">
        <header className="sg-search-discovery-header">
          <button type="button" className="sg-search-back" onClick={() => {
            if (window.history.length > 1) router.back();
            else router.push(isGuest ? "/buyer/products?guest=1" : "/buyer/products");
          }} aria-label="Go back">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12H5m0 0 6-6m-6 6 6 6" /></svg>
          </button>
          <div className="sg-search-discovery-input">
            <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m16.5 16.5 4.5 4.5" /></svg>
            <input
              ref={inputRef}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => { if (event.key === "Enter") submitSearch(); }}
              placeholder="Search for products, suppliers..."
              aria-label="Search products and suppliers"
            />
            {query && <button type="button" onClick={() => { setQuery(""); setSuggestions(null); }} aria-label="Clear search">×</button>}
          </div>
          <div className="sg-search-image-action sg-search-header-image-action">
            <button type="button" onClick={() => setImagePickerOpen((open) => !open)} disabled={imageBusy} aria-label="Search by image" aria-expanded={imagePickerOpen}>
              {imageBusy ? <span className="sg-search-spinner" /> : <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H9l1.5-2h3L15 5h2.5A2.5 2.5 0 0 1 20 7.5v9a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 16.5z"/><circle cx="12" cy="12" r="3.2"/></svg>}
            </button>
            {imagePickerOpen && (
              <div className="sg-search-image-menu">
                <button type="button" onClick={() => fileInputRef.current?.click()}><span className="material-symbols-outlined">photo_library</span>Choose from gallery</button>
                <button type="button" onClick={() => cameraInputRef.current?.click()}><span className="material-symbols-outlined">photo_camera</span>Take a photo</button>
              </div>
            )}
          </div>
        </header>

        <main className="sg-search-discovery-content">
          <input ref={fileInputRef} type="file" accept="image/*" className="sg-search-hidden-input" onChange={handleImageSelected} />
          <input ref={cameraInputRef} type="file" accept="image/*" capture="environment" className="sg-search-hidden-input" onChange={handleImageSelected} />
          {imageError && !imagePreview && <p className="sg-search-error">{imageError}</p>}
          {imagePreview && (
            <section className="sg-search-image-results">
              <div className="sg-search-image-preview">
                <img src={imagePreview} alt="Selected product for image search" />
                <div><strong>{detectedCategory || "Image selected"}</strong><small>{imageBusy ? "Finding matching products..." : imageError || `${imageResults?.length || 0} matching products`}</small></div>
                <button type="button" onClick={() => { setImagePreview(""); setImageResults(null); setImageError(""); }} aria-label="Remove selected image">×</button>
              </div>
              {imageError && <p className="sg-search-error">{imageError}</p>}
              {imageResults && imageResults.length > 0 && (
                <div className="sg-search-match-grid">
                  {imageResults.map((product) => {
                    const photo = getImageUrl(product.imageUrl || product.images?.[0]?.imageUrl);
                    return <button type="button" key={product.id} className="sg-search-match-card" onClick={() => openProduct(product.id, product.name)}>
                      {photo ? <img src={photo} alt={product.name} /> : <span className="material-symbols-outlined">image</span>}
                      <span className="sg-search-match-meta"><strong>{product.name}</strong><small>{product.businessCategory || product.itemType || "Product"}</small><b>{product.unitPrice != null ? `₹${Number(product.unitPrice).toLocaleString("en-IN")}` : "Price on request"}{product.moq ? ` · MOQ ${product.moq}` : ""}</b></span>
                    </button>;
                  })}
                </div>
              )}
              {imageResults && imageResults.length === 0 && !imageBusy && !imageError && <p className="sg-search-empty">No matching products found. Try another photo.</p>}
            </section>
          )}

          {suggestionsVisible ? (
            <section className="sg-search-live-results">
              <div className="sg-search-live-heading">
                <h2>Search Suggestions</h2>
                {suggestionsLoading && <span className="sg-search-spinner" />}
              </div>
              <button type="button" className="sg-search-suggestion-row sg-search-submit-row" onClick={() => submitSearch()}>
                <span className="material-symbols-outlined">search</span><strong>Search “{query.trim()}”</strong><span>↗</span>
              </button>
              {suggestions?.structured?.categories?.map((cat) => (
                <button type="button" className="sg-search-suggestion-row" key={`cat-${cat.id}`} onClick={() => categorySuggestion(cat)}>
                  <span className="material-symbols-outlined">category</span><span><strong>{cat.name}</strong><small>Category</small></span><span>›</span>
                </button>
              ))}
              {suggestions?.structured?.suppliers?.map((supplier) => (
                <button type="button" className="sg-search-suggestion-row" key={`sup-${supplier.id}`} onClick={() => supplierSuggestion(supplier)}>
                  <span className="material-symbols-outlined">factory</span><span><strong>{supplier.name}</strong><small>Supplier{supplier.city ? ` · ${supplier.city}` : ""}</small></span><span>›</span>
                </button>
              ))}
              {suggestions?.structured?.products?.map((product) => (
                <button type="button" className="sg-search-suggestion-row" key={`prod-${product.id}`} onClick={() => openProduct(product.id, product.name)}>
                  <span className="material-symbols-outlined">inventory_2</span><span><strong>{product.name}</strong><small>{product.businessCategory || product.itemType}{product.moq ? ` · MOQ ${product.moq}` : ""}</small></span><span>›</span>
                </button>
              ))}
              {(suggestions?.suggestions || []).slice(0, 5).map((term, index) => (
                <button type="button" className="sg-search-suggestion-row" key={`term-${term}-${index}`} onClick={() => submitSearch(term)}>
                  <span className="material-symbols-outlined">history</span><strong>{term}</strong><span>↗</span>
                </button>
              ))}
            </section>
          ) : (
            <>
              <section className="sg-search-section">
                <h2>Popular Search Categories</h2>
                <div className="sg-search-popular-grid">
                  {POPULAR_SEARCHES.map((item) => (
                    <button type="button" key={item.name} onClick={() => popularClick(item)}>
                      <span className="material-symbols-outlined">trending_up</span>{item.name}
                    </button>
                  ))}
                </div>
              </section>

              <section className="sg-search-section sg-search-trending">
                <h2>Trending Categories</h2>
                <div className="sg-search-gender-toggle" role="tablist" aria-label="Trending categories by gender">
                  <button type="button" role="tab" aria-selected={gender === "Men"} className={gender === "Men" ? "active" : ""} onClick={() => setGender("Men")}>Men</button>
                  <button type="button" role="tab" aria-selected={gender === "Women"} className={gender === "Women" ? "active" : ""} onClick={() => setGender("Women")}>Women</button>
                </div>
                <div className="sg-search-trending-grid">
                  {activeTiles.map((item) => (
                    <button type="button" key={item.name} onClick={() => popularClick(item)}>
                      <img src={item.image} alt="" loading="lazy" />
                      <span>{item.name}</span>
                    </button>
                  ))}
                </div>
              </section>

              <section className="sg-search-section sg-search-recent">
                <div className="sg-search-recent-heading"><h2>Recent Searches</h2><button type="button" onClick={clearRecent}>Clear All</button></div>
                {recent.length ? recent.map((term) => (
                  <div className="sg-search-recent-row" key={term}>
                    <button type="button" className="sg-search-recent-term" onClick={() => submitSearch(term)}>
                      <span className="material-symbols-outlined">schedule</span>{term}
                    </button>
                    <button type="button" className="sg-search-remove-recent" onClick={() => removeRecent(term)} aria-label={`Remove ${term}`}>×</button>
                  </div>
                )) : <p className="sg-search-empty">Your recent searches will appear here.</p>}
              </section>
            </>
          )}
        </main>
      </div>
    </div>
  );
}
