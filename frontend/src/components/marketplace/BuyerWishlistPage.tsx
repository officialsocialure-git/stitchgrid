"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { api } from "@/services/api";
import { isMobileWebViewport } from "@/services/buyerCheckout.service";
import { computePriceInfo, readGuestWishlistIds, resolveMediaUrl, writeGuestWishlistIds, type MarketplaceProduct } from "@/components/marketplace/homeConfig";
import { BuyerMobileHeader } from "@/components/marketplace/BuyerMobileHeader";
import { BuyerMobileBottomNav } from "@/components/marketplace/BuyerMobileBottomNav";

type WishlistProduct = MarketplaceProduct & { supplierProfile?: { organization?: { name?: string | null; city?: string | null; country?: string | null; verificationStatus?: string | null } | null } | null };
type SortKey = "recent" | "name" | "price-low" | "price-high";

function isBuyer() {
  if (typeof window === "undefined" || !localStorage.getItem("sg_token")) return false;
  try { return String(JSON.parse(localStorage.getItem("sg_membership") || "null")?.role || "").toUpperCase() === "BUYER"; }
  catch { return false; }
}

function Icon({ name, size = 24, filled = false }: { name: string; size?: number; filled?: boolean }) {
  const props = { width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.9, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true as const };
  if (name === "heart") return <svg {...props}><path d="M20.8 4.9a5.4 5.4 0 0 0-7.6 0L12 6.1l-1.2-1.2a5.4 5.4 0 0 0-7.6 7.6l1.2 1.2L12 21l7.6-7.3 1.2-1.2a5.4 5.4 0 0 0 0-7.6Z" fill={filled ? "currentColor" : "none"}/></svg>;
  if (name === "home") return <svg {...props}><path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1V10Z"/></svg>;
  if (name === "grid") return <svg {...props}><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg>;
  if (name === "box") return <svg {...props}><path d="m12 2.8 8.5 4.6v9.2L12 21.2l-8.5-4.6V7.4L12 2.8Z"/><path d="m3.8 7.6 8.2 4.5 8.2-4.5M12 12.1v8.7M8 5l8.3 4.5"/></svg>;
  if (name === "chat") return <svg {...props}><path d="M4 4h16v13H9l-5 4V4Z"/><path d="M8 8h8M8 12h8"/></svg>;
  if (name === "user") return <svg {...props}><circle cx="12" cy="8" r="3.5"/><path d="M4.5 21a7.5 7.5 0 0 1 15 0"/></svg>;
  if (name === "pin") return <svg {...props}><path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/></svg>;
  if (name === "package") return <svg {...props}><path d="m12 3 8.5 4.5v9L12 21l-8.5-4.5v-9L12 3Z"/><path d="m3.8 7.7 8.2 4.5 8.2-4.5M12 12.2V21"/></svg>;
  return <svg {...props}><path d="m15 18-6-6 6-6M9 12h12"/></svg>;
}

export default function BuyerWishlistPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [clientBuyer, setClientBuyer] = useState(false);

  useEffect(() => {
    setClientBuyer(isBuyer());
  }, []);

  const guestMode = useMemo(() => {
    if (isMobileWebViewport() && clientBuyer) return false;
    return searchParams.get("guest") === "1";
  }, [clientBuyer, searchParams]);
  const [items, setItems] = useState<WishlistProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [removingId, setRemovingId] = useState("");
  const [sort, setSort] = useState<SortKey>("recent");
  const [sortOpen, setSortOpen] = useState(false);

  const loadWishlist = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const ids = !guestMode && isBuyer() ? ((await api.get<{ items?: string[] }>("/product-favorites")).items || []) : readGuestWishlistIds();
      const rows = await Promise.all([...new Set(ids)].map(async (id) => {
        try { return await api.get<WishlistProduct>("/products/" + encodeURIComponent(id)); }
        catch { return null; }
      }));
      setItems(rows.filter((p): p is WishlistProduct => Boolean(p?.id)));
    } catch (err) { setError(err instanceof Error ? err.message : "Unable to load your wishlist."); }
    finally { setLoading(false); }
  }, [guestMode]);

  useEffect(() => {
    void loadWishlist();
    const sync = () => {
      setClientBuyer(isBuyer());
      void loadWishlist();
    };
    window.addEventListener("storage", sync);
    window.addEventListener("sg_wishlist_updated", sync);
    window.addEventListener("sg-wishlist-updated", sync);
    window.addEventListener("sg_workspace_changed", sync);
    window.addEventListener("sg_session_expired", sync);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener("sg_wishlist_updated", sync);
      window.removeEventListener("sg-wishlist-updated", sync);
      window.removeEventListener("sg_workspace_changed", sync);
      window.removeEventListener("sg_session_expired", sync);
    };
  }, [loadWishlist]);

  const sortedItems = useMemo(() => {
    const rows = [...items];
    if (sort === "name") rows.sort((a,b) => a.name.localeCompare(b.name));
    if (sort === "price-low") rows.sort((a,b) => (computePriceInfo(a).low || Number.MAX_SAFE_INTEGER) - (computePriceInfo(b).low || Number.MAX_SAFE_INTEGER));
    if (sort === "price-high") rows.sort((a,b) => (computePriceInfo(b).low || 0) - (computePriceInfo(a).low || 0));
    return rows;
  }, [items, sort]);

  const removeItem = async (id: string) => {
    const previous = items;
    setItems((current) => current.filter((p) => p.id !== id));
    setRemovingId(id);
    try {
      if (!guestMode && isBuyer()) {
        await api.delete("/product-favorites/" + encodeURIComponent(id));
        if (isMobileWebViewport()) {
          window.dispatchEvent(new CustomEvent("sg-wishlist-updated"));
        }
      } else {
        writeGuestWishlistIds(readGuestWishlistIds().filter((savedId) => savedId !== id));
      }
    } catch (err) {
      setItems(previous);
      setError(err instanceof Error ? err.message : "Could not remove this item. Please try again.");
    } finally { setRemovingId(""); }
  };

  const goBack = () => { if (window.history.length > 1) router.back(); else router.push(guestMode ? "/buyer/products?guest=1" : "/buyer/products"); };

  return (
    <div className="sg-home-viewport sg-wishlist-viewport">
      <main className="sg-home-shell sg-wishlist-shell sg-wishlist-page">
      <BuyerMobileHeader fullWidth wishlistCount={items.length} guestMode={guestMode} />
      <header className="sg-wishlist-heading">
        <button type="button" className="sg-wishlist-back" onClick={goBack} aria-label="Go back"><Icon name="back" size={31}/></button>
        <h1>My Wishlist</h1>
      </header>
      <section className="sg-wishlist-content" aria-label="Saved products">
        <div className="sg-wishlist-toolbar">
          <h2>{loading ? "Saved items" : items.length + " saved items"}</h2>
          <div className="sg-wishlist-sort-wrap">
            <button type="button" className="sg-wishlist-sort" onClick={() => setSortOpen((v) => !v)} aria-expanded={sortOpen}>
              <span>{sort === "recent" ? "Recently added" : sort === "name" ? "Name: A to Z" : sort === "price-low" ? "Price: Low to High" : "Price: High to Low"}</span>
              <span className="material-symbols-outlined">expand_more</span>
            </button>
            {sortOpen && <div className="sg-wishlist-sort-menu" role="menu">
              {([{value:"recent",label:"Recently added"},{value:"name",label:"Name: A to Z"},{value:"price-low",label:"Price: Low to High"},{value:"price-high",label:"Price: High to Low"}] as {value:SortKey;label:string}[]).map((option) => (
                <button key={option.value} type="button" role="menuitem" className={sort === option.value ? "selected" : ""} onClick={() => { setSort(option.value); setSortOpen(false); }}>
                  {option.label}{sort === option.value ? <span className="material-symbols-outlined">check</span> : null}
                </button>
              ))}
            </div>}
          </div>
        </div>
        {loading ? <div className="sg-wishlist-loading"><span className="sg-wishlist-spinner"/><span>Loading wishlist...</span></div> :
          error ? <div className="sg-wishlist-state"><p>{error}</p><button type="button" onClick={() => void loadWishlist()}>Try again</button></div> :
          sortedItems.length ? <div className="sg-wishlist-grid">
            {sortedItems.map((product) => {
              const photo = resolveMediaUrl(product.imageUrl || product.images?.[0]?.imageUrl || "");
              const supplier = product.supplierProfile?.organization;
              const verified = supplier?.verificationStatus === "APPROVED";
              const price = computePriceInfo(product);
              const stockType = product.fabricDetails?.stockType || product.trimDetails?.stockType || product.productDetails?.stockType;
              const stockLabel = String(stockType || "").toUpperCase() === "READY_STOCK" ? "In Stock" : "Available on request";
              const qtyUnit = product.businessCategory === "Fabrics" ? "m" : "pcs";
              const location = [supplier?.city, supplier?.country].filter(Boolean).join(", ") || "India";
              const detailUrl = "/buyer/products/" + encodeURIComponent(product.id) + (guestMode ? "?guest=1" : "");
              return <article className="sg-wishlist-card" key={product.id}>
                <button type="button" className="sg-wishlist-photo" onClick={() => router.push(detailUrl)} aria-label={"View " + product.name}>
                  {photo ? <img src={photo} alt={product.name}/> : <span className="material-symbols-outlined">image</span>}
                </button>
                <span className="sg-wishlist-stock"><i/> {stockLabel}</span>
                <button type="button" className="sg-wishlist-heart" onClick={() => void removeItem(product.id)} disabled={removingId === product.id} aria-label={"Remove " + product.name + " from wishlist"}>
                  {removingId === product.id ? <span className="sg-wishlist-heart-loader"/> : <Icon name="heart" size={23} filled/>}
                </button>
                <button type="button" className="sg-wishlist-product-name" onClick={() => router.push(detailUrl)}>{product.name}</button>
                <div className="sg-wishlist-supplier"><span>{supplier?.name || "Supplier"}</span>{verified ? <><span className="material-symbols-outlined sg-wishlist-verified-icon">verified</span><strong>Verified supplier</strong></> : null}</div>
                <div className="sg-wishlist-price">{price.price}<span> / {price.unit === "meter" || price.unit === "metre" ? "metre" : price.unit === "pc" || price.unit === "pcs" ? "piece" : price.unit}</span></div>
                <div className="sg-wishlist-meta">
                  <span className="sg-wishlist-meta-item"><Icon name="package" size={22}/><span>MOQ {product.moq ? Number(product.moq).toLocaleString("en-IN") : "On request"} {qtyUnit}</span></span>
                  <i className="sg-wishlist-meta-divider"/>
                  <span className="sg-wishlist-meta-item"><Icon name="pin" size={23}/><span>{location}</span></span>
                </div>
              </article>;
            })}
          </div> :
          <div className="sg-wishlist-empty"><span className="material-symbols-outlined">favorite_border</span><h3>Your wishlist is empty</h3><p>Save products from the marketplace and they’ll appear here.</p><button type="button" onClick={() => router.push(guestMode ? "/buyer/products?guest=1" : "/buyer/products")}>Explore Products</button></div>
        }
      </section>
      <BuyerMobileBottomNav activeTab="none" guestMode={guestMode} fullWidth />
      </main>
    </div>
  );
}
