"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { api } from "@/services/api";
import {
  buildVariantLineTitle,
  calculateCartSummary,
  calculateRowPricing,
  clearAllCartRows,
  computeOfferDiscountedUnitPrice,
  formatInr,
  getAppliedTierUnitPrice,
  getProductBaseUnit,
  isMobileWebViewport,
  loadCartDisplayRows,
  pluralizeUnitLabel,
  readBuyerAuthScope,
  removeCartRow,
  resolveCartImageUrl,
  updateCartRowSelections,
  type CartItemDisplayRow,
} from "@/services/buyerCheckout.service";
import {
  computePriceInfo,
  readGuestWishlistIds,
  resolveMediaUrl,
  writeGuestWishlistIds,
  type CartVariantLine,
  type CartVariantSelections,
  type MarketplaceProduct,
} from "./homeConfig";
import { CheckoutStepperHeader } from "./CheckoutStepperHeader";
import { DesktopCheckoutShell } from "./DesktopCheckoutShell";
import "@/app/guest-marketplace.css";
import "@/app/product-detail.css";
import "@/app/checkout.css";

export default function BuyerCartPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const priceDetailsRef = useRef<HTMLElement | null>(null);

  const [items, setItems] = useState<CartItemDisplayRow[]>([]);
  const [isGuest, setIsGuest] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState("");
  const [clearing, setClearing] = useState(false);

  // Wishlist Drawer state
  const [wishlistOpen, setWishlistOpen] = useState(false);
  const [wishlistIds, setWishlistIds] = useState<string[]>([]);
  const [wishlistProducts, setWishlistProducts] = useState<MarketplaceProduct[]>([]);

  // Edit Variants Modal state
  const [editRow, setEditRow] = useState<CartItemDisplayRow | null>(null);
  const [editLines, setEditLines] = useState<CartVariantLine[]>([]);
  const [editBusy, setEditBusy] = useState(false);
  const [editError, setEditError] = useState("");

  const [toast, setToast] = useState<{ text: string; tone: "ok" | "err" } | null>(null);
  const showToast = useCallback((text: string, tone: "ok" | "err" = "ok") => {
    setToast({ text, tone });
    window.setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 2800);
  }, []);

  const load = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    setError("");
    try {
      const result = await loadCartDisplayRows();
      setItems(result.items);
      setIsGuest(result.isGuest);
    } catch (err: any) {
      setError(err?.message || "Unable to load your cart.");
    } finally {
      setLoading(false);
    }
  }, []);

  const loadWishlist = useCallback(async () => {
    const scope = readBuyerAuthScope();
    if (!scope.isBuyer) {
      setWishlistIds(readGuestWishlistIds());
      return;
    }
    try {
      const res = await api.get<{ items?: string[] }>("/product-favorites");
      setWishlistIds(Array.isArray(res?.items) ? res.items : []);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    void load();
    void loadWishlist();
    if (!isMobileWebViewport()) return;
    const sync = () => {
      void load(true);
      void loadWishlist();
    };
    window.addEventListener("sg_workspace_changed", sync);
    window.addEventListener("sg_session_expired", sync);
    return () => {
      window.removeEventListener("sg_workspace_changed", sync);
      window.removeEventListener("sg_session_expired", sync);
    };
  }, [load, loadWishlist]);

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

  const toggleWishlist = async (productId: string) => {
    const scope = readBuyerAuthScope();
    const exists = wishlistIds.includes(productId);
    const next = exists ? wishlistIds.filter((id) => id !== productId) : [...wishlistIds, productId];
    setWishlistIds(next);
    if (!scope.isBuyer) {
      writeGuestWishlistIds(next);
      return;
    }
    try {
      if (exists) await api.delete(`/product-favorites/${encodeURIComponent(productId)}`);
      else await api.put(`/product-favorites/${encodeURIComponent(productId)}`, {});
    } catch {
      setWishlistIds(wishlistIds);
    }
  };

  const guestSuffix = useMemo(() => {
    if (isMobileWebViewport() && !isGuest) return "";
    return isGuest || searchParams.get("guest") === "1" ? "?guest=1" : "";
  }, [isGuest, searchParams]);

  const summary = useMemo(() => calculateCartSummary(items), [items]);

  const editProduct = editRow?.catalogItem;
  const editCategory: "Garments" | "Fabrics" | "Trims" =
    editRow?.variantSelections?.category === "Fabrics" || editProduct?.businessCategory === "Fabrics"
      ? "Fabrics"
      : editRow?.variantSelections?.category === "Trims" || editProduct?.businessCategory === "Trims"
        ? "Trims"
        : "Garments";
  const editUnit = editProduct
    ? getProductBaseUnit(editProduct, editRow?.variantSelections?.unit)
    : "piece";
  const editTotalQty = editLines.reduce(
    (sum, line) => sum + Math.max(0, Number(line.quantity) || 0),
    0
  );
  const editUnitPrice = useMemo(() => {
    if (!editProduct) return 0;
    const base = getAppliedTierUnitPrice(
      editProduct,
      Math.max(editTotalQty, 1),
      editLines.find((l) => Number(l.unitPrice) > 0)?.unitPrice
    );
    return computeOfferDiscountedUnitPrice(
      base,
      editProduct.offer,
      Math.max(editTotalQty, 1)
    ).finalUnitPrice;
  }, [editLines, editProduct, editTotalQty]);

  const openEdit = (row: CartItemDisplayRow) => {
    setEditError("");
    const existingLines = (row.variantSelections?.lines || []).map((line) => ({
      ...line,
      attributes: { ...(line.attributes || {}) },
    }));
    if (!existingLines.length) {
      setEditRow(row);
      setEditLines([
        {
          variantKey: "default",
          attributes: {},
          quantity: row.quantity,
          unitPrice: Number(row.catalogItem.unitPrice) || 0,
        },
      ]);
      return;
    }
    setEditRow(row);
    setEditLines(existingLines);
  };

  const handleInlineStep = async (row: CartItemDisplayRow, delta: number) => {
    if (busyId === row.id) return;
    const existingLines = (row.variantSelections?.lines || []).filter((l) => l.quantity > 0);
    if (existingLines.length > 1) {
      openEdit(row);
      return;
    }

    const activeLine: CartVariantLine = existingLines[0] || {
      variantKey: "default",
      attributes: {},
      quantity: row.quantity,
      unitPrice: Number(row.catalogItem.unitPrice) || 0,
    };

    const unit = getProductBaseUnit(row.catalogItem, row.variantSelections?.unit);
    const min = Math.max(Number(row.catalogItem.moq) || 1, 1);
    const nextQty = activeLine.quantity + delta;

    if (nextQty < min) {
      showToast(
        `Minimum order quantity for ${row.catalogItem.name} is ${min.toLocaleString(
          "en-IN"
        )} ${pluralizeUnitLabel(unit, min)}. Tap × to remove instead.`,
        "err"
      );
      return;
    }
    if (nextQty > 100000) {
      showToast("Maximum quantity per item is 100,000.", "err");
      return;
    }

    const nextSelections: CartVariantSelections = {
      category: row.variantSelections?.category || row.catalogItem.businessCategory || "Garments",
      unit,
      ...(row.variantSelections?.purchaseType
        ? { purchaseType: row.variantSelections.purchaseType }
        : {}),
      lines: [{ ...activeLine, quantity: nextQty }],
    };

    setBusyId(row.id);
    try {
      const updated = await updateCartRowSelections(
        row.id,
        row.catalogItem.id,
        nextQty,
        nextSelections
      );
      setItems((prev) => prev.map((item) => (item.id === row.id ? updated : item)));
    } catch (err: any) {
      showToast(err?.message || "Unable to update quantity", "err");
    } finally {
      setBusyId("");
    }
  };

  const setEditLineQty = (index: number, value: number) => {
    setEditLines((old) =>
      old.map((line, i) =>
        i === index
          ? { ...line, quantity: Math.max(0, Math.min(100000, Math.floor(value) || 0)) }
          : line
      )
    );
  };

  const saveEdit = async () => {
    if (!editRow || editBusy) return;
    const cleanedLines = editLines
      .filter((line) => Number(line.quantity) > 0)
      .map((line) => ({ ...line, quantity: Math.floor(Number(line.quantity) || 0) }));
    const total = cleanedLines.reduce((sum, l) => sum + l.quantity, 0);
    const min = Math.max(Number(editRow.catalogItem.moq) || 1, 1);

    if (total < min) {
      setEditError(
        `Select at least ${min.toLocaleString("en-IN")} ${pluralizeUnitLabel(editUnit, min)} to continue.`
      );
      return;
    }
    if (total > 100000) {
      setEditError("Maximum quantity per product is 100,000.");
      return;
    }

    const selections: CartVariantSelections = {
      ...(editRow.variantSelections || {
        category: editCategory,
        unit: editUnit,
        lines: [],
      }),
      lines: cleanedLines,
    };

    setEditBusy(true);
    setEditError("");
    try {
      const updated = await updateCartRowSelections(
        editRow.id,
        editRow.catalogItem.id,
        total,
        selections
      );
      setItems((prev) => prev.map((item) => (item.id === editRow.id ? updated : item)));
      setEditRow(null);
      setEditLines([]);
      showToast("Cart configuration updated");
    } catch (err: any) {
      setEditError(err?.message || "Unable to update cart.");
    } finally {
      setEditBusy(false);
    }
  };

  const handleRemoveItem = async (row: CartItemDisplayRow) => {
    if (busyId === row.id) return;
    setBusyId(row.id);
    try {
      await removeCartRow(row.id, row.catalogItem.id);
      setItems((prev) => prev.filter((item) => item.id !== row.id));
      showToast("Removed from cart");
    } catch (err: any) {
      showToast(err?.message || "Unable to remove item.", "err");
    } finally {
      setBusyId("");
    }
  };

  const handleClearAll = async () => {
    if (!items.length || clearing) return;
    if (!window.confirm("Remove all products from your cart?")) return;
    setClearing(true);
    try {
      await clearAllCartRows();
      setItems([]);
      showToast("Cart cleared");
    } catch (err: any) {
      showToast(err?.message || "Unable to clear cart.", "err");
    } finally {
      setClearing(false);
    }
  };

  return (
    <>
      <DesktopCheckoutShell
        title={`My Cart (${items.length})`}
        currentStep={1}
        guestMode={
          isMobileWebViewport() ? isGuest : isGuest || searchParams.get("guest") === "1"
        }
        cartCountOverride={items.length}
        onBack={() => router.push(`/buyer/products${guestSuffix}`)}
        rightAction={
          items.length > 0 ? (
            <button
              type="button"
              className="sg-ck-dk-clear-btn"
              disabled={clearing}
              onClick={() => void handleClearAll()}
            >
              {clearing ? "Clearing..." : "Clear All"}
            </button>
          ) : null
        }
      >
        {loading ? (
          <div className="sg-ck-dk-grid">
            <div className="sg-ck-dk-card p-6 h-44 animate-pulse" />
            <div className="sg-ck-dk-card p-6 h-60 animate-pulse" />
          </div>
        ) : error ? (
          <div className="sg-ck-dk-card p-12 text-center">
            <span className="material-symbols-outlined text-[42px] text-[#DC2626]">
              error_outline
            </span>
            <p className="mt-2 text-sm font-medium text-[#B91C1C]">{error}</p>
            <button
              type="button"
              className="mt-4 sg-ck-dk-primary-btn max-w-[180px]"
              onClick={() => void load()}
            >
              Try Again
            </button>
          </div>
        ) : !items.length ? (
          <div className="sg-ck-dk-card py-16 px-8 text-center">
            <span className="material-symbols-outlined text-[60px] text-[#E9DCCB]">
              shopping_cart
            </span>
            <h2 className="mt-3 text-lg font-extrabold text-[#17181C]">Your cart is empty</h2>
            <p className="mt-1.5 text-sm text-[#5C5852]">
              Explore garments, fabrics, and trims from verified STITCHGRID suppliers.
            </p>
            <button
              type="button"
              className="mt-5 sg-ck-dk-primary-btn max-w-[220px]"
              onClick={() => router.push(`/buyer/products${guestSuffix}`)}
            >
              Explore Products
            </button>
          </div>
        ) : (
          <div className="sg-ck-dk-grid">
            {/* Left Column: Cart Product Cards */}
            <div className="space-y-4">
              {items.map((row) => {
                const p = row.catalogItem;
                const orgInfo = p.supplierProfile?.organization;
                const photo = resolveCartImageUrl(p.imageUrl || p.images?.[0]?.imageUrl || "");
                const rowPricing = calculateRowPricing(row);
                const category =
                  row.variantSelections?.category ||
                  p.businessCategory ||
                  p.itemType ||
                  "Garments";
                const variantLines = (row.variantSelections?.lines || []).filter(
                  (l) => l.quantity > 0
                );
                const variantSummaryText = variantLines
                  .map((line) => {
                    const label = Object.values(line.attributes || {})
                      .filter(Boolean)
                      .join(" · ");
                    return label ? `${label}: ${line.quantity}` : "";
                  })
                  .filter(Boolean)
                  .join(" | ");
                const isBusy = busyId === row.id;

                return (
                  <article key={row.id} className="sg-ck-dk-card overflow-hidden">
                    <div className="p-5 flex items-start gap-4">
                      <button
                        type="button"
                        onClick={() =>
                          router.push(`/buyer/products/${encodeURIComponent(p.id)}${guestSuffix}`)
                        }
                        className="h-24 w-24 shrink-0 rounded-xl border border-[#E9DCCB] bg-[#FDFCF8] overflow-hidden flex items-center justify-center p-1.5"
                        aria-label={`View ${p.name}`}
                      >
                        {photo ? (
                          <img
                            src={photo}
                            alt={p.name}
                            className="h-full w-full object-contain"
                          />
                        ) : (
                          <span className="material-symbols-outlined text-[32px] text-[#8F877D]">
                            checkroom
                          </span>
                        )}
                      </button>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <h3
                              onClick={() =>
                                router.push(
                                  `/buyer/products/${encodeURIComponent(p.id)}${guestSuffix}`
                                )
                              }
                              className="text-[16px] font-bold text-[#17181C] cursor-pointer hover:text-[#D68B0E] truncate"
                            >
                              {p.name}
                            </h3>
                            <p className="mt-0.5 text-[13px] text-[#5C5852]">
                              {p.itemType || category}
                              {p.material ? ` · ${p.material}` : ""}
                            </p>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => openEdit(row)}
                              disabled={isBusy}
                              aria-label={`Edit variants for ${p.name}`}
                              className="h-8 w-8 rounded-full bg-[#FFF4DF] text-[#D68B0E] hover:bg-[#F8E0C8] flex items-center justify-center transition"
                            >
                              <span className="material-symbols-outlined text-[16px]">edit</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleRemoveItem(row)}
                              disabled={isBusy}
                              aria-label={`Remove ${p.name}`}
                              className="h-8 w-8 rounded-full text-[#5C5852] hover:bg-rose-50 hover:text-rose-600 flex items-center justify-center transition"
                            >
                              <span className="material-symbols-outlined text-[18px]">close</span>
                            </button>
                          </div>
                        </div>

                        {variantSummaryText && (
                          <p className="mt-1.5 text-[12px] font-medium text-[#5C5852]">
                            {variantSummaryText}
                          </p>
                        )}

                        <div className="mt-3 flex flex-wrap items-center gap-2.5">
                          <span className="text-[13px] font-medium text-[#5C5852]">Qty :</span>
                          <div className="inline-flex items-center rounded-lg border border-[#E9DCCB] bg-[#FDFCF8]">
                            <button
                              type="button"
                              onClick={() => void handleInlineStep(row, -1)}
                              disabled={isBusy}
                              aria-label="Decrease quantity"
                              className="h-8 w-8 text-base font-bold text-[#5C5852] hover:text-[#17181C]"
                            >
                              −
                            </button>
                            <button
                              type="button"
                              onClick={() => openEdit(row)}
                              className="min-w-[54px] px-2 text-center text-[13.5px] font-bold text-[#17181C]"
                            >
                              {row.quantity.toLocaleString("en-IN")}
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleInlineStep(row, 1)}
                              disabled={isBusy}
                              aria-label="Increase quantity"
                              className="h-8 w-8 text-base font-bold text-[#D68B0E] hover:text-[#B87409]"
                            >
                              +
                            </button>
                          </div>
                          <span className="text-[13px] text-[#5C5852]">{rowPricing.unit}</span>
                        </div>

                        <div className="mt-3 flex items-baseline gap-2.5">
                          <span className="text-[18px] font-extrabold text-[#D68B0E]">
                            {rowPricing.netTotal > 0
                              ? formatInr(rowPricing.netTotal)
                              : "Price on request"}
                          </span>
                          {rowPricing.discountTotal > 0 && (
                            <span className="text-[13.5px] text-[#8F877D] line-through">
                              {formatInr(rowPricing.baseTotal)}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="border-t border-[#E9DCCB] bg-[#FDFCF8]/60 px-5 py-2.5 flex items-center justify-between gap-4 text-[12.5px] text-[#5C5852]">
                      <span className="inline-flex items-center gap-1.5 font-medium">
                        <span className="material-symbols-outlined text-[16px] text-[#D68B0E]">
                          description
                        </span>
                        <span>RFQ / Quote Request</span>
                      </span>
                      <span className="inline-flex items-center gap-1.5 font-semibold text-[#17181C]">
                        <span
                          className="material-symbols-outlined text-[16px] text-[#D68B0E]"
                          style={{ fontVariationSettings: "'FILL' 1" }}
                        >
                          verified_user
                        </span>
                        <span>{orgInfo?.name || "Verified Suppliers"}</span>
                      </span>
                    </div>
                  </article>
                );
              })}
            </div>

            {/* Right Column: Price Details & Continue */}
            <div className="sg-ck-dk-sticky-col">
              <section className="sg-ck-dk-card p-5" aria-label="Price Details">
                <h2 className="text-[16px] font-extrabold text-[#17181C]">
                  Price Details ({summary.itemCount}{" "}
                  {summary.itemCount === 1 ? "Item" : "Items"})
                </h2>

                <div className="mt-4 space-y-2.5 text-[13.5px]">
                  <div className="flex items-center justify-between">
                    <span className="text-[#5C5852]">Total Quantity</span>
                    <span className="font-bold text-[#17181C]">{summary.unitSummary}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#5C5852]">Total MRP</span>
                    <span className="font-medium text-[#17181C]">
                      {formatInr(summary.totalMrp)}
                    </span>
                  </div>
                  {summary.discountAmount > 0 && (
                    <div className="flex items-center justify-between">
                      <span className="text-[#5C5852]">Offer Discount</span>
                      <span className="font-bold text-[#008F55]">
                        -{formatInr(summary.discountAmount)}
                      </span>
                    </div>
                  )}
                </div>

                <div className="my-4 border-t border-[#E9DCCB]" />

                <div className="flex items-center justify-between">
                  <span className="text-[15px] font-extrabold text-[#17181C]">
                    Estimated Total
                  </span>
                  <span className="text-[18px] font-extrabold text-[#17181C]">
                    {formatInr(summary.netAmount)}
                  </span>
                </div>

                {summary.discountAmount > 0 && (
                  <div className="mt-3.5 flex items-center gap-2 rounded-lg bg-[#E8F6EF] px-3 py-2 text-[12.5px] font-semibold text-[#008F55]">
                    <span className="material-symbols-outlined text-[16px]">sell</span>
                    <span>
                      You&apos;re saving {formatInr(summary.discountAmount)} on this order
                    </span>
                  </div>
                )}
              </section>

              <button
                type="button"
                className="sg-ck-dk-primary-btn"
                onClick={() => router.push(`/buyer/delivery-address${guestSuffix}`)}
              >
                <span>Continue</span>
                <span className="material-symbols-outlined text-[18px]">arrow_forward</span>
              </button>
            </div>
          </div>
        )}

        {toast && (
          <div className={`sg-home-toast ${toast.tone}`} role="status">
            {toast.text}
          </div>
        )}
      </DesktopCheckoutShell>

      <div className="sg-home-viewport sg-ck-mobile-root">
        <div className={`sg-home-shell sg-ck-shell ${items.length > 0 ? "cart-bg" : "no-footer"}`}>
        <CheckoutStepperHeader
          title={`My Cart (${items.length})`}
          currentStep={1}
          variant="cart"
          rightLabel={items.length > 0 ? "Clear All" : undefined}
          rightDisabled={!items.length || clearing}
          onRightPress={() => void handleClearAll()}
          onSearchPress={() => router.push(`/buyer/products${guestSuffix}`)}
          onWishlistPress={() => setWishlistOpen(true)}
          guestMode={isGuest}
        />

        {loading ? (
          <div className="sg-ck-list-scroll">
            {Array.from({ length: 2 }).map((_, idx) => (
              <div key={idx} className="sg-pdp-skel-box" style={{ height: 152 }} />
            ))}
          </div>
        ) : error ? (
          <div className="sg-ck-center-state">
            <span className="material-symbols-outlined" style={{ fontSize: 42, color: "#DC2626" }}>
              error_outline
            </span>
            <p style={{ margin: 0, fontSize: 13.5, color: "#B91C1C" }}>{error}</p>
            <button type="button" className="sg-ck-primary-pill" onClick={() => void load()}>
              Try Again
            </button>
          </div>
        ) : !items.length ? (
          <div className="sg-ck-center-state">
            <span className="material-symbols-outlined" style={{ fontSize: 64, color: "#E9DCCB" }}>
              shopping_cart
            </span>
            <h2 className="sg-ck-empty-title">Your cart is empty</h2>
            <p className="sg-ck-empty-sub">
              Explore garments, fabrics, and trims from verified STITCHGRID suppliers.
            </p>
            <button
              type="button"
              className="sg-ck-primary-pill"
              onClick={() => router.push(`/buyer/products${guestSuffix}`)}
            >
              Explore Products
            </button>
          </div>
        ) : (
          <>
            <main className="sg-ck-list-scroll">
              {items.map((row) => {
                const p = row.catalogItem;
                const orgInfo = p.supplierProfile?.organization;
                const photo = resolveCartImageUrl(p.imageUrl || p.images?.[0]?.imageUrl || "");
                const rowPricing = calculateRowPricing(row);
                const category =
                  row.variantSelections?.category ||
                  p.businessCategory ||
                  p.itemType ||
                  "Garments";
                const variantLines = (row.variantSelections?.lines || []).filter(
                  (l) => l.quantity > 0
                );
                const variantSummaryText = variantLines
                  .map((line) => {
                    const label = Object.values(line.attributes || {})
                      .filter(Boolean)
                      .join(" · ");
                    return label ? `${label}: ${line.quantity}` : "";
                  })
                  .filter(Boolean)
                  .join(" | ");
                const isBusy = busyId === row.id;

                return (
                  <article key={row.id} className="sg-ck-product-card">
                    <div className="sg-ck-card-top">
                      <button
                        type="button"
                        className="sg-ck-thumb-btn"
                        onClick={() =>
                          router.push(`/buyer/products/${encodeURIComponent(p.id)}${guestSuffix}`)
                        }
                        aria-label={`View ${p.name}`}
                      >
                        {photo ? (
                          <img src={photo} alt={p.name} />
                        ) : (
                          <span className="material-symbols-outlined" style={{ fontSize: 32, color: "#9CA3AF" }}>
                            checkroom
                          </span>
                        )}
                      </button>

                      <div className="sg-ck-card-info">
                        <div className="sg-ck-title-actions">
                          <h3
                            className="sg-ck-product-name"
                            onClick={() =>
                              router.push(`/buyer/products/${encodeURIComponent(p.id)}${guestSuffix}`)
                            }
                          >
                            {p.name}
                          </h3>
                          <div className="sg-ck-card-icons">
                            <button
                              type="button"
                              className="sg-ck-edit-circle"
                              onClick={() => openEdit(row)}
                              disabled={isBusy}
                              aria-label={`Edit variants for ${p.name}`}
                            >
                              <span className="material-symbols-outlined">edit</span>
                            </button>
                            <button
                              type="button"
                              className="sg-ck-remove-btn"
                              onClick={() => void handleRemoveItem(row)}
                              disabled={isBusy}
                              aria-label={`Remove ${p.name}`}
                            >
                              <span className="material-symbols-outlined">close</span>
                            </button>
                          </div>
                        </div>

                        <p className="sg-ck-cat-sub">
                          {p.itemType || category}
                          {p.material ? ` · ${p.material}` : ""}
                        </p>

                        {variantSummaryText && (
                          <p className="sg-ck-variant-line-text">{variantSummaryText}</p>
                        )}

                        <div className="sg-ck-qty-row">
                          <span className="sg-ck-qty-prefix">Qty :</span>
                          <div className="sg-ck-qty-pill">
                            <button
                              type="button"
                              className="sg-ck-qty-step"
                              onClick={() => void handleInlineStep(row, -1)}
                              disabled={isBusy}
                              aria-label="Decrease quantity"
                            >
                              −
                            </button>
                            <button
                              type="button"
                              className="sg-ck-qty-val"
                              onClick={() => openEdit(row)}
                              aria-label="Edit quantity and variants"
                            >
                              {row.quantity.toLocaleString("en-IN")}
                            </button>
                            <button
                              type="button"
                              className="sg-ck-qty-step plus"
                              onClick={() => void handleInlineStep(row, 1)}
                              disabled={isBusy}
                              aria-label="Increase quantity"
                            >
                              +
                            </button>
                          </div>
                          <span className="sg-ck-unit-lbl">{rowPricing.unit}</span>
                        </div>

                        <div className="sg-ck-price-line">
                          <span className="sg-ck-line-price">
                            {rowPricing.netTotal > 0
                              ? formatInr(rowPricing.netTotal)
                              : "Price on request"}
                          </span>
                          {rowPricing.discountTotal > 0 && (
                            <span className="sg-ck-strike-price">
                              {formatInr(rowPricing.baseTotal)}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="sg-ck-card-footer">
                      <span className="sg-ck-footer-badge">
                        <span className="material-symbols-outlined">description</span>
                        <span>RFQ / Quote Request</span>
                      </span>
                      <span className="sg-ck-footer-badge" style={{ maxWidth: "52%" }}>
                        <span className="material-symbols-outlined">verified_user</span>
                        <span>{orgInfo?.name || "Verified Suppliers"}</span>
                      </span>
                    </div>
                  </article>
                );
              })}

              {/* Price Details Card */}
              <section ref={priceDetailsRef} className="sg-ck-price-card" aria-label="Price Details">
                <h2 className="sg-ck-price-heading">
                  Price Details ({summary.itemCount} {summary.itemCount === 1 ? "Item" : "Items"})
                </h2>
                <div className="sg-ck-price-row">
                  <span className="sg-ck-price-lbl">Total Quantity</span>
                  <span className="sg-ck-price-val bold">{summary.unitSummary}</span>
                </div>
                <div className="sg-ck-price-row">
                  <span className="sg-ck-price-lbl">Total MRP</span>
                  <span className="sg-ck-price-val">{formatInr(summary.totalMrp)}</span>
                </div>
                {summary.discountAmount > 0 && (
                  <div className="sg-ck-price-row">
                    <span className="sg-ck-price-lbl">Offer Discount</span>
                    <span className="sg-ck-price-green">
                      -{formatInr(summary.discountAmount)}
                    </span>
                  </div>
                )}
                <div className="sg-ck-price-divider" />
                <div className="sg-ck-price-row">
                  <span className="sg-ck-total-lbl">Estimated Total</span>
                  <span className="sg-ck-total-val">{formatInr(summary.netAmount)}</span>
                </div>
                {summary.discountAmount > 0 && (
                  <div className="sg-ck-savings-pill">
                    <span className="material-symbols-outlined">sell</span>
                    <span>
                      You&apos;re saving {formatInr(summary.discountAmount)} on this order
                    </span>
                  </div>
                )}
              </section>
            </main>

            {/* Sticky Bottom Bar */}
            <div className="sg-ck-sticky-bottom">
              <div className="sg-ck-cart-bar-inner">
                <div className="sg-ck-sticky-total">
                  <span className="sg-ck-sticky-amount">{formatInr(summary.netAmount)}</span>
                  <button
                    type="button"
                    className="sg-ck-view-details-link"
                    onClick={() =>
                      priceDetailsRef.current?.scrollIntoView({
                        behavior: "smooth",
                        block: "center",
                      })
                    }
                  >
                    View Price Details
                  </button>
                </div>
                <button
                  type="button"
                  className="sg-ck-continue-btn"
                  onClick={() => router.push(`/buyer/delivery-address${guestSuffix}`)}
                >
                  <span>Continue</span>
                  <span className="material-symbols-outlined" style={{ fontSize: 18 }}>
                    arrow_forward
                  </span>
                </button>
              </div>
            </div>
          </>
        )}

        {toast && (
          <div className={`sg-home-toast ${toast.tone}`} role="status">
            {toast.text}
          </div>
        )}
      </div>
      </div>

      {/* Edit Variants & Quantity Sheet */}
      {editRow && (
        <div className="sg-sheet-backdrop" onClick={() => setEditRow(null)}>
          <div
            className="sg-pdp-modal-card"
            role="dialog"
            aria-modal="true"
            aria-label="Edit Variants and Quantity"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sg-sheet-handle" />
            <div className="sg-sheet-header">
              <h3>Edit Variants & Quantity</h3>
              <button type="button" onClick={() => setEditRow(null)} aria-label="Close">
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <div className="sg-pdp-modal-scroll">
              <div className="sg-pdp-variant-product">
                <div className="sg-pdp-variant-thumb">
                  {editRow.catalogItem.imageUrl || editRow.catalogItem.images?.[0]?.imageUrl ? (
                    <img
                      src={resolveCartImageUrl(
                        editRow.catalogItem.imageUrl || editRow.catalogItem.images?.[0]?.imageUrl
                      )}
                      alt={editRow.catalogItem.name}
                    />
                  ) : (
                    <span className="material-symbols-outlined">image</span>
                  )}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <strong style={{ display: "block", fontSize: 14, color: "#17181C" }}>
                    {editRow.catalogItem.name}
                  </strong>
                  <span style={{ display: "block", fontSize: 12, color: "#6b7280", marginTop: 3 }}>
                    MOQ: {Math.max(Number(editRow.catalogItem.moq) || 1, 1)} {editUnit} · Unit:{" "}
                    {editUnit}
                  </span>
                </div>
              </div>

              <p className="sg-pdp-variant-section-title">
                {editCategory === "Garments"
                  ? `Selected Sizes & Quantity (${editUnit})`
                  : editCategory === "Fabrics"
                    ? `Selected Shades & Quantity (${editUnit})`
                    : `Selected Trim Options & Quantity (${editUnit})`}
              </p>

              {editLines.map((line, idx) => (
                <div key={line.variantKey || String(idx)} className="sg-pdp-size-row">
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <span style={{ display: "block", fontSize: 13, fontWeight: 700, color: "#17181C" }}>
                      {buildVariantLineTitle(line, editCategory)}
                    </span>
                    {editCategory === "Fabrics" && editRow.variantSelections?.purchaseType && (
                      <span style={{ display: "block", fontSize: 11, color: "#6b7280" }}>
                        {editRow.variantSelections.purchaseType}
                      </span>
                    )}
                  </div>
                  <div className="sg-pdp-qty-stepper">
                    <button
                      type="button"
                      onClick={() => setEditLineQty(idx, line.quantity - 1)}
                      aria-label="Decrease"
                    >
                      −
                    </button>
                    <input
                      type="number"
                      min={0}
                      max={100000}
                      value={line.quantity || 0}
                      onChange={(e) =>
                        setEditLineQty(idx, Number(e.target.value.replace(/[^0-9]/g, "")) || 0)
                      }
                      aria-label="Variant quantity"
                    />
                    <button
                      type="button"
                      onClick={() => setEditLineQty(idx, line.quantity + 1)}
                      aria-label="Increase"
                    >
                      +
                    </button>
                  </div>
                </div>
              ))}

              <p style={{ margin: 0, fontSize: 11.5, color: "#6b7280" }}>
                Only your previously selected variants are shown so quantities remain accurate.
              </p>
              {editError && <p className="sg-cart-error" style={{ margin: 0 }}>{editError}</p>}
            </div>

            <div className="sg-pdp-variant-footer">
              <div className="sg-pdp-variant-total">
                <p>
                  Total: {editTotalQty.toLocaleString("en-IN")} {editUnit}
                </p>
                <strong>{formatInr(Number((editTotalQty * editUnitPrice).toFixed(2)))}</strong>
              </div>
              <button
                type="button"
                className="sg-pdp-variant-submit"
                disabled={editBusy}
                onClick={() => void saveEdit()}
              >
                {editBusy ? "Updating..." : "Update"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Wishlist Drawer Modal */}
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
                <p>Tap the heart icon on any product card to shortlist styles and suppliers.</p>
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
                          router.push(`/buyer/products/${encodeURIComponent(p.id)}${guestSuffix}`);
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
    </>
  );
}
