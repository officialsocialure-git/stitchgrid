"use client";

import React, { useEffect, useState } from "react";
import { api } from "@/services/api";
import { marketplaceService } from "@/services/marketplace.service";
import {
  computePriceInfo,
  formatInrNumber,
  resolveMediaUrl,
  type CartVariantLine,
  type CartVariantSelections,
  type MarketplaceProduct,
} from "./homeConfig";

export type PdpMedia = {
  id: string;
  mediaType: string;
  url: string;
  sortOrder?: number;
};

export type PdpReview = {
  id: string;
  rating: number;
  comment?: string | null;
  createdAt: string;
  reviewerName: string;
  photoUrls?: string[] | null;
};

export function formatMoney(
  value: number | string | null | undefined,
  currency = "INR"
): string {
  if (value == null || value === "") return "Price on request";
  const amount = Number(value);
  if (!Number.isFinite(amount)) return "Price on request";
  const formatted = amount.toLocaleString("en-IN", { maximumFractionDigits: 2 });
  return currency === "INR" ? `₹${formatted}` : `${currency} ${formatted}`;
}

export function pluralizeUnit(unit: string, count: number): string {
  if (count === 1 || unit === "kg" || unit === "gsm") return unit;
  if (unit === "pc") return count === 1 ? "pc" : "pcs";
  return unit.endsWith("s") ? unit : `${unit}s`;
}

/* ==================== 1. VARIANT ADD-TO-CART SHEET ==================== */
export function VariantCartModal({
  open,
  product,
  unit,
  colors,
  sizes,
  trimSizes,
  trimFinishes,
  initialColor,
  initialSize,
  discountedUnitPriceFn,
  submitting,
  onConfirmAdd,
  onClose,
}: {
  open: boolean;
  product: MarketplaceProduct;
  unit: string;
  colors: string[];
  sizes: string[];
  trimSizes: string[];
  trimFinishes: string[];
  initialColor: string;
  initialSize: string;
  discountedUnitPriceFn: (originalPrice: number | string, qty: number) => number | null;
  submitting: boolean;
  onConfirmAdd: (quantity: number, variantSelections: CartVariantSelections) => Promise<void>;
  onClose: () => void;
}) {
  const categoryType =
    product.businessCategory === "Fabrics"
      ? "Fabrics"
      : product.businessCategory === "Trims"
        ? "Trims"
        : sizes.length > 0
          ? "Garments"
          : "General";

  const minQty = Math.max(1, Number(product.moq) || 1);
  const [selectedColor, setSelectedColor] = useState(initialColor || colors[0] || "");
  const [sizeQuantities, setSizeQuantities] = useState<Record<string, number>>({});
  const [trimSize, setTrimSize] = useState(trimSizes[0] || "");
  const [trimFinish, setTrimFinish] = useState(trimFinishes[0] || "");
  const [scalarQty, setScalarQty] = useState<number>(minQty);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setSelectedColor(initialColor || colors[0] || "");
    setTrimSize(trimSizes[0] || String(product.trimDetails?.size || ""));
    setTrimFinish(trimFinishes[0] || String(product.trimDetails?.finish || ""));
    setError("");
    if (categoryType === "Garments" && sizes.length > 0) {
      const targetSize = initialSize && sizes.includes(initialSize) ? initialSize : sizes[0];
      setSizeQuantities({ [targetSize]: minQty });
    } else {
      setSizeQuantities({});
      setScalarQty(minQty);
    }
  }, [open, initialColor, initialSize, colors, sizes, trimSizes, trimFinishes, categoryType, minQty, product.trimDetails]);

  if (!open) return null;

  const totalQty =
    categoryType === "Garments"
      ? Object.values(sizeQuantities).reduce((sum, q) => sum + Math.max(0, Number(q) || 0), 0)
      : Math.max(0, Number(scalarQty) || 0);

  const baseUnitPrice = Number(product.unitPrice) || 0;
  const matchedTier = [...(product.priceTiers || [])]
    .filter((t) => Number(t.minQuantity) <= totalQty)
    .sort((a, b) => Number(b.minQuantity) - Number(a.minQuantity))[0];
  const tierUnitPrice = matchedTier ? Number(matchedTier.unitPrice) : baseUnitPrice;
  const discounted = totalQty > 0 ? discountedUnitPriceFn(tierUnitPrice, totalQty) : null;
  const effectiveUnitPrice = discounted ?? tierUnitPrice;
  const totalPrice = totalQty * effectiveUnitPrice;

  const heroSrc = resolveMediaUrl(product.imageUrl || product.images?.[0]?.imageUrl || "");

  const handleSubmit = async () => {
    if (colors.length > 0 && !selectedColor) {
      setError("Please select an available colour / shade.");
      return;
    }
    if (totalQty < minQty) {
      setError(`Minimum order quantity is ${minQty.toLocaleString("en-IN")} ${pluralizeUnit(unit, minQty)}.`);
      return;
    }
    if (categoryType === "Trims" && trimSizes.length > 1 && !trimSize) {
      setError("Please select a trim size.");
      return;
    }

    const lines: CartVariantLine[] =
      categoryType === "Garments"
        ? sizes
            .filter((sz) => Number(sizeQuantities[sz]) > 0)
            .map((sz) => ({
              variantKey: JSON.stringify({ color: selectedColor, size: sz }),
              attributes: {
                ...(selectedColor ? { color: selectedColor } : {}),
                size: sz,
              },
              quantity: Math.floor(Number(sizeQuantities[sz]) || 0),
              unitPrice: effectiveUnitPrice,
            }))
        : [
            {
              variantKey: JSON.stringify(
                categoryType === "Fabrics"
                  ? { color: selectedColor, purchaseType: `By ${unit}` }
                  : { color: selectedColor, size: trimSize, finish: trimFinish }
              ),
              attributes: {
                ...(selectedColor ? { color: selectedColor } : {}),
                ...(categoryType === "Fabrics"
                  ? { purchaseType: `By ${unit}` }
                  : {
                      ...(trimSize ? { size: trimSize } : {}),
                      ...(trimFinish ? { finish: trimFinish } : {}),
                    }),
              },
              quantity: Math.floor(totalQty),
              unitPrice: effectiveUnitPrice,
            },
          ];

    setError("");
    await onConfirmAdd(totalQty, {
      category: product.businessCategory || categoryType,
      unit,
      ...(categoryType === "Fabrics" ? { purchaseType: `By ${unit}` } : {}),
      lines,
    });
  };

  return (
    <div className="sg-sheet-backdrop" onClick={onClose}>
      <div
        className="sg-pdp-modal-card"
        role="dialog"
        aria-modal="true"
        aria-label="Select Product Variant"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sg-sheet-handle" />
        <div className="sg-sheet-header">
          <h3>
            {categoryType === "Fabrics"
              ? "Select Fabric Option"
              : categoryType === "Trims"
                ? "Select Trim Option"
                : categoryType === "Garments"
                  ? "Select Variant"
                  : "Select Quantity & Options"}
          </h3>
          <button type="button" onClick={onClose} aria-label="Close variant selector">
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>

        <div className="sg-pdp-modal-scroll">
          <div className="sg-pdp-variant-product">
            <div className="sg-pdp-variant-thumb">
              {heroSrc ? (
                <img src={heroSrc} alt={product.name} />
              ) : (
                <span className="material-symbols-outlined">inventory_2</span>
              )}
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <strong style={{ display: "block", fontSize: 14, color: "#17181C" }}>
                {product.name}
              </strong>
              <span style={{ display: "block", fontSize: 13.5, fontWeight: 800, color: "#D68B0E", marginTop: 2 }}>
                {effectiveUnitPrice > 0
                  ? `${formatMoney(effectiveUnitPrice, product.currency)} / ${unit}`
                  : "Price on request"}
              </span>
              <span style={{ display: "block", fontSize: 12, color: "#6E685F", marginTop: 2 }}>
                MOQ: {minQty.toLocaleString("en-IN")} {pluralizeUnit(unit, minQty)}
              </span>
            </div>
          </div>

          {colors.length > 0 && (
            <>
              <p className="sg-pdp-variant-section-title">
                {categoryType === "Fabrics" ? "Shade / Colour" : "Colour"}
              </p>
              <div className="sg-pdp-chips-wrap">
                {colors.map((c) => (
                  <button
                    key={c}
                    type="button"
                    className={`sg-pdp-option-chip ${selectedColor === c ? "selected" : ""}`}
                    onClick={() => setSelectedColor(c)}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </>
          )}

          {categoryType === "Garments" ? (
            <>
              <p className="sg-pdp-variant-section-title">Size & Quantity ({unit})</p>
              <div>
                {sizes.map((sz) => {
                  const qtyVal = Number(sizeQuantities[sz]) || 0;
                  return (
                    <div key={sz} className="sg-pdp-size-row">
                      <span className="sg-pdp-size-lbl">{sz}</span>
                      <span className="sg-pdp-size-price">
                        {effectiveUnitPrice > 0
                          ? `${formatMoney(effectiveUnitPrice, product.currency)} / ${unit}`
                          : "On request"}
                      </span>
                      <div className="sg-pdp-qty-stepper">
                        <button
                          type="button"
                          onClick={() =>
                            setSizeQuantities((old) => ({
                              ...old,
                              [sz]: Math.max(0, (Number(old[sz]) || 0) - 1),
                            }))
                          }
                          aria-label={`Decrease ${sz}`}
                        >
                          −
                        </button>
                        <input
                          type="number"
                          min={0}
                          max={100000}
                          value={qtyVal || ""}
                          placeholder="0"
                          onChange={(e) =>
                            setSizeQuantities((old) => ({
                              ...old,
                              [sz]: Math.min(100000, Math.max(0, Math.floor(Number(e.target.value) || 0))),
                            }))
                          }
                          aria-label={`Quantity for size ${sz}`}
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setSizeQuantities((old) => ({
                              ...old,
                              [sz]: Math.min(100000, (Number(old[sz]) || 0) + 1),
                            }))
                          }
                          aria-label={`Increase ${sz}`}
                        >
                          +
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            <>
              {categoryType === "Fabrics" && (
                <>
                  <p className="sg-pdp-variant-section-title">Purchase Unit</p>
                  <div className="sg-pdp-chips-wrap">
                    <span className="sg-pdp-option-chip selected">By {unit}</span>
                  </div>
                </>
              )}

              {categoryType === "Trims" && trimSizes.length > 0 && (
                <>
                  <p className="sg-pdp-variant-section-title">Size</p>
                  <div className="sg-pdp-chips-wrap">
                    {trimSizes.map((sz) => (
                      <button
                        key={sz}
                        type="button"
                        className={`sg-pdp-option-chip ${trimSize === sz ? "selected" : ""}`}
                        onClick={() => setTrimSize(sz)}
                      >
                        {sz}
                      </button>
                    ))}
                  </div>
                </>
              )}

              {categoryType === "Trims" && trimFinishes.length > 0 && (
                <>
                  <p className="sg-pdp-variant-section-title">Finish</p>
                  <div className="sg-pdp-chips-wrap">
                    {trimFinishes.map((fn) => (
                      <button
                        key={fn}
                        type="button"
                        className={`sg-pdp-option-chip ${trimFinish === fn ? "selected" : ""}`}
                        onClick={() => setTrimFinish(fn)}
                      >
                        {fn}
                      </button>
                    ))}
                  </div>
                </>
              )}

              <p className="sg-pdp-variant-section-title">Quantity ({unit})</p>
              <div className="sg-pdp-size-row" style={{ borderBottom: "none" }}>
                <span className="sg-pdp-size-price">
                  Minimum {minQty.toLocaleString("en-IN")} {pluralizeUnit(unit, minQty)}
                </span>
                <div className="sg-pdp-qty-stepper">
                  <button
                    type="button"
                    onClick={() => setScalarQty((q) => Math.max(0, q - 1))}
                    aria-label="Decrease quantity"
                  >
                    −
                  </button>
                  <input
                    type="number"
                    min={0}
                    max={100000}
                    value={scalarQty || ""}
                    placeholder="0"
                    onChange={(e) =>
                      setScalarQty(Math.min(100000, Math.max(0, Math.floor(Number(e.target.value) || 0))))
                    }
                    aria-label="Quantity"
                  />
                  <button
                    type="button"
                    onClick={() => setScalarQty((q) => Math.min(100000, q + 1))}
                    aria-label="Increase quantity"
                  >
                    +
                  </button>
                </div>
              </div>
            </>
          )}

          {error && <p className="sg-cart-error" style={{ margin: 0 }}>{error}</p>}
        </div>

        <div className="sg-pdp-variant-footer">
          <div className="sg-pdp-variant-total">
            <p>
              Total: {totalQty.toLocaleString("en-IN")} {pluralizeUnit(unit, totalQty)}
            </p>
            <strong>{effectiveUnitPrice > 0 ? formatMoney(totalPrice, product.currency) : "Price on request"}</strong>
          </div>
          <button
            type="button"
            className="sg-pdp-variant-submit"
            disabled={submitting || totalQty < minQty}
            onClick={() => void handleSubmit()}
          >
            {submitting ? "Adding..." : "Add to Cart"}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ==================== 2. ORDER NOW / DIRECT RFQ MODAL ==================== */
export function DirectOrderRfqModal({
  open,
  product,
  unit,
  supplierOrgId,
  supplierName,
  buyerOrgId,
  selectedColor,
  selectedSize,
  onSuccess,
  onSignIn,
  onClose,
}: {
  open: boolean;
  product: MarketplaceProduct;
  unit: string;
  supplierOrgId: string;
  supplierName: string;
  buyerOrgId: string;
  selectedColor: string;
  selectedSize: string;
  onSuccess: (rfqId?: string) => void;
  onSignIn: () => void;
  onClose: () => void;
}) {
  const minQty = Math.max(1, Number(product.moq) || 1);
  const [quantity, setQuantity] = useState(minQty);
  const [notes, setNotes] = useState("");
  const [targetDate, setTargetDate] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setQuantity(minQty);
    setError("");
    const specParts = [
      selectedColor ? `Color: ${selectedColor}` : "",
      selectedSize ? `Size: ${selectedSize}` : "",
      product.material ? `Material: ${product.material}` : "",
    ].filter(Boolean);
    setNotes(specParts.length ? `Requested specs — ${specParts.join(", ")}` : "");
  }, [open, minQty, selectedColor, selectedSize, product.material]);

  if (!open) return null;

  const isGuest = !buyerOrgId;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isGuest) {
      onSignIn();
      return;
    }
    if (quantity < minQty) {
      setError(`Quantity must be at least MOQ (${minQty} ${pluralizeUnit(unit, minQty)}).`);
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      const created = await marketplaceService.createRfq({
        buyerOrgId,
        title: `${product.name} — Direct Order Inquiry`,
        description: notes.trim() || `Direct sourcing request for ${product.name}`,
        garmentType: product.itemType || product.businessCategory || undefined,
        fabricSpec: product.material || undefined,
        targetPrice: product.unitPrice != null ? Number(product.unitPrice) : undefined,
        targetQuantity: quantity,
        targetDate: targetDate || undefined,
        status: "OPEN",
        ...(supplierOrgId ? { supplierOrgIds: [supplierOrgId] } : {}),
        items: [
          {
            name: product.name,
            description: notes.trim() || undefined,
            quantity,
            unit: pluralizeUnit(unit, quantity),
          },
        ],
      });
      onSuccess(created?.id);
    } catch (err: any) {
      setError(err?.message || "Unable to submit order request. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="sg-sheet-backdrop" onClick={onClose}>
      <div
        className="sg-pdp-modal-card"
        role="dialog"
        aria-modal="true"
        aria-label="Order Now"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sg-sheet-handle" />
        <div className="sg-sheet-header">
          <h3>{isGuest ? "Sign In to Order" : "Order / Request Quote"}</h3>
          <button type="button" onClick={onClose} aria-label="Close">
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>

        <div className="sg-pdp-modal-scroll">
          {isGuest ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 12, padding: "8px 0" }}>
              <p style={{ margin: 0, fontSize: 13.5, color: "#374151", lineHeight: 1.5 }}>
                Please sign in with your Buyer Organization account to submit a sourcing order directly to{" "}
                <strong>{supplierName}</strong> for <strong>{product.name}</strong>.
              </p>
              <button
                type="button"
                className="sg-cart-submit-btn"
                onClick={onSignIn}
              >
                Sign In to Continue
              </button>
            </div>
          ) : (
            <form className="sg-pdp-rfq-form" onSubmit={handleSubmit}>
              <div className="sg-pdp-rfq-field">
                <label>Supplier</label>
                <input type="text" value={supplierName} readOnly style={{ background: "#FDFCF8" }} />
              </div>
              <div className="sg-pdp-rfq-field">
                <label>Order Quantity ({pluralizeUnit(unit, quantity)})</label>
                <input
                  type="number"
                  min={minQty}
                  max={1000000}
                  value={quantity}
                  onChange={(e) => setQuantity(Math.max(1, Number(e.target.value) || minQty))}
                  required
                />
              </div>
              <div className="sg-pdp-rfq-field">
                <label>Target Delivery Date (optional)</label>
                <input
                  type="date"
                  value={targetDate}
                  onChange={(e) => setTargetDate(e.target.value)}
                />
              </div>
              <div className="sg-pdp-rfq-field">
                <label>Specifications / Packaging Notes</label>
                <textarea
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Sizes breakdown, colors, labeling or delivery preferences..."
                />
              </div>
              {error && <p className="sg-cart-error">{error}</p>}
              <button type="submit" className="sg-cart-submit-btn" disabled={submitting}>
                {submitting ? "Submitting Request..." : `Send Order Request to ${supplierName}`}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

/* ==================== 3. KEY ATTRIBUTES MODAL ==================== */
export function KeyAttributesModal({
  open,
  attributes,
  onClose,
}: {
  open: boolean;
  attributes: [string, string][];
  onClose: () => void;
}) {
  if (!open) return null;
  return (
    <div className="sg-sheet-backdrop" onClick={onClose}>
      <div
        className="sg-pdp-modal-card"
        role="dialog"
        aria-modal="true"
        aria-label="Key attributes"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sg-sheet-handle" />
        <div className="sg-sheet-header">
          <div>
            <h3>Key attributes</h3>
            <p style={{ margin: "2px 0 0", fontSize: 11.5, color: "#6E685F" }}>
              {attributes.length} product specifications
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close key attributes">
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>

        <div className="sg-pdp-modal-scroll">
          <div className="sg-pdp-attr-grid">
            {attributes.map(([label, value], index) => {
              const remainder = attributes.length % 2 === 0 ? 2 : 1;
              const isLastRow = index >= attributes.length - remainder;
              return (
                <div
                  key={`${label}-${index}`}
                  className={`sg-pdp-attr-cell ${isLastRow ? "no-bottom" : ""}`}
                >
                  <span className="sg-pdp-attr-val">{value}</span>
                  <span className="sg-pdp-attr-lbl">{label}</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ==================== 4. FACTORY GALLERY LIGHTBOX ==================== */
export function FactoryGalleryModal({
  open,
  media,
  selected,
  onSelect,
  onClose,
}: {
  open: boolean;
  media: PdpMedia[];
  selected: PdpMedia | null;
  onSelect: (m: PdpMedia | null) => void;
  onClose: () => void;
}) {
  if (!open) return null;
  return (
    <div className="sg-sheet-backdrop" onClick={onClose}>
      <div
        className="sg-pdp-modal-card"
        role="dialog"
        aria-modal="true"
        aria-label="Factory Snippet Gallery"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sg-sheet-handle" />
        <div className="sg-sheet-header">
          <div>
            <h3>{selected ? "Factory Photo" : "Factory Snippet"}</h3>
            <p style={{ margin: "2px 0 0", fontSize: 11.5, color: "#6E685F" }}>
              {selected
                ? "Supplier-uploaded factory image"
                : `${media.length} factory ${media.length === 1 ? "photo" : "photos"}`}
            </p>
          </div>
          <button
            type="button"
            onClick={() => (selected ? onSelect(null) : onClose())}
            aria-label={selected ? "Back to gallery" : "Close gallery"}
          >
            <span className="material-symbols-outlined">
              {selected ? "arrow_back" : "close"}
            </span>
          </button>
        </div>

        <div className="sg-pdp-modal-scroll">
          {selected ? (
            /\.(mp4|webm|mov)(\?|$)/i.test(selected.url) ? (
              <video
                src={resolveMediaUrl(selected.url)}
                controls
                className="sg-pdp-factory-full"
              />
            ) : (
              <img
                src={resolveMediaUrl(selected.url)}
                alt="Factory photo"
                className="sg-pdp-factory-full"
              />
            )
          ) : (
            <div className="sg-pdp-factory-modal-grid">
              {media.map((photo) => (
                <button
                  key={photo.id}
                  type="button"
                  className="sg-pdp-factory-modal-thumb"
                  onClick={() => onSelect(photo)}
                >
                  <img src={resolveMediaUrl(photo.url)} alt="Factory media" />
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ==================== 5. SUPPLIER PROFILE & STORE REVIEWS MODAL ==================== */
export function SupplierAndReviewsModal({
  open,
  initialTab,
  organizationId,
  fallbackOrgName,
  buyerOrgId,
  productId,
  productReviews,
  supplierReviews,
  supplierRating,
  onSelectProduct,
  onReviewSubmitted,
  onClose,
}: {
  open: boolean;
  initialTab: "Overview" | "Products" | "Reviews";
  organizationId: string;
  fallbackOrgName: string;
  buyerOrgId: string;
  productId: string;
  productReviews: PdpReview[];
  supplierReviews: PdpReview[];
  supplierRating?: { average: number | null; count: number } | null;
  onSelectProduct: (p: MarketplaceProduct) => void;
  onReviewSubmitted: () => void;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<"Overview" | "Products" | "Reviews">(initialTab);
  const [profile, setProfile] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState("");
  const [reviewBusy, setReviewBusy] = useState(false);
  const [reviewError, setReviewError] = useState("");
  const [reviewDone, setReviewDone] = useState(false);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab, open]);

  useEffect(() => {
    if (!open || !organizationId) return;
    let cancelled = false;
    setLoading(true);
    api
      .get<any>(`/suppliers/${encodeURIComponent(organizationId)}/profile`)
      .then((res) => {
        if (!cancelled) setProfile(res);
      })
      .catch(() => {
        // Fallback to product-embedded details if endpoint fails
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, organizationId]);

  if (!open) return null;

  const catalogItems: MarketplaceProduct[] = profile?.supplierProfile?.catalogItems || [];
  const orgReviews: PdpReview[] = profile?.reviews || supplierReviews || [];
  const avgRating = profile?.rating?.average ?? supplierRating?.average ?? null;
  const reviewCount = profile?.rating?.count ?? supplierRating?.count ?? orgReviews.length;

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!buyerOrgId) return;
    setReviewBusy(true);
    setReviewError("");
    try {
      await api.post(`/products/${encodeURIComponent(productId)}/reviews`, {
        buyerOrgId,
        rating: reviewRating,
        comment: reviewComment.trim(),
        photoUrls: [],
      });
      setReviewDone(true);
      setReviewComment("");
      onReviewSubmitted();
    } catch (err: any) {
      setReviewError(
        err?.message || "A completed order with this supplier is required to review this product."
      );
    } finally {
      setReviewBusy(false);
    }
  };

  return (
    <div className="sg-sheet-backdrop" onClick={onClose}>
      <div
        className="sg-pdp-modal-card"
        role="dialog"
        aria-modal="true"
        aria-label="Supplier Profile & Reviews"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sg-sheet-handle" />
        <div className="sg-sheet-header">
          <div>
            <h3>{profile?.name || fallbackOrgName}</h3>
            <p style={{ margin: "2px 0 0", fontSize: 11.5, color: "#6E685F" }}>
              {profile?.businessType || "Manufacturer / Supplier"}
              {profile?.city ? ` · ${profile.city}` : ""}
              {profile?.country ? `, ${profile.country}` : ""}
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close supplier modal">
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>

        <div style={{ padding: "10px 16px 0" }}>
          <div className="sg-pdp-tabs">
            {(["Overview", "Products", "Reviews"] as const).map((t) => (
              <button
                key={t}
                type="button"
                className={`sg-pdp-tab ${tab === t ? "active" : ""}`}
                onClick={() => setTab(t)}
              >
                {t === "Reviews" ? `Reviews (${reviewCount})` : t}
              </button>
            ))}
          </div>
        </div>

        <div className="sg-pdp-modal-scroll">
          {loading && !profile ? (
            <p style={{ fontSize: 13, color: "#6b7280", textAlign: "center", padding: "20px 0" }}>
              Loading supplier profile...
            </p>
          ) : tab === "Overview" ? (
            <>
              <div className="sg-pdp-card">
                <div className="sg-pdp-spec-row">
                  <span className="sg-pdp-spec-label">Verification</span>
                  <span className="sg-pdp-spec-value" style={{ color: "#008F55" }}>
                    {profile?.verificationStatus === "APPROVED" ? "Verified Supplier" : "Registered"}
                  </span>
                </div>
                {profile?.supplierProfile?.yearsInBusiness != null && (
                  <div className="sg-pdp-spec-row">
                    <span className="sg-pdp-spec-label">Experience</span>
                    <span className="sg-pdp-spec-value">
                      {profile.supplierProfile.yearsInBusiness} yrs
                    </span>
                  </div>
                )}
                {profile?.supplierProfile?.productionCapacity != null && (
                  <div className="sg-pdp-spec-row">
                    <span className="sg-pdp-spec-label">Monthly Capacity</span>
                    <span className="sg-pdp-spec-value">
                      {Number(profile.supplierProfile.productionCapacity).toLocaleString("en-IN")} pcs/mo
                    </span>
                  </div>
                )}
                {profile?.supplierProfile?.minimumOrderQuantity != null && (
                  <div className="sg-pdp-spec-row">
                    <span className="sg-pdp-spec-label">Factory MOQ</span>
                    <span className="sg-pdp-spec-value">
                      {profile.supplierProfile.minimumOrderQuantity} pcs
                    </span>
                  </div>
                )}
                <div className="sg-pdp-spec-row">
                  <span className="sg-pdp-spec-label">Rating</span>
                  <span className="sg-pdp-spec-value">
                    {avgRating != null ? `★ ${Number(avgRating).toFixed(1)} (${reviewCount})` : "New"}
                  </span>
                </div>
              </div>

              {profile?.supplierProfile?.description && (
                <div className="sg-pdp-card">
                  <h4 className="sg-pdp-section-h3">About Manufacturer</h4>
                  <p className="sg-pdp-desc-body">{profile.supplierProfile.description}</p>
                </div>
              )}

              {Array.isArray(profile?.supplierProfile?.certifications) &&
                profile.supplierProfile.certifications.length > 0 && (
                  <div className="sg-pdp-card">
                    <h4 className="sg-pdp-section-h3">Certifications</h4>
                    <div className="sg-pdp-cert-row">
                      {profile.supplierProfile.certifications.map((cert: any) => (
                        <span key={cert.id} className="sg-pdp-cert-chip">
                          <span className="material-symbols-outlined">verified</span>
                          <span>{cert.name}</span>
                        </span>
                      ))}
                    </div>
                  </div>
                )}
            </>
          ) : tab === "Products" ? (
            catalogItems.length === 0 ? (
              <p style={{ fontSize: 13, color: "#6b7280", textAlign: "center", padding: "18px 0" }}>
                No public catalog items listed by this supplier.
              </p>
            ) : (
              <div className="sg-pdp-feed-grid">
                {catalogItems.map((p) => {
                  const photo = resolveMediaUrl(p.imageUrl || p.images?.[0]?.imageUrl || "");
                  const { price, unit } = computePriceInfo(p);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      className="sg-pdp-mini-card"
                      onClick={() => {
                        onClose();
                        onSelectProduct(p);
                      }}
                    >
                      <div className="sg-pdp-mini-img">
                        {photo ? (
                          <img src={photo} alt={p.name} loading="lazy" />
                        ) : (
                          <span className="material-symbols-outlined">image</span>
                        )}
                      </div>
                      <span className="sg-pdp-mini-name">{p.name}</span>
                      <span className="sg-pdp-mini-price">
                        {price} / {unit}
                      </span>
                      <span className="sg-pdp-mini-moq">
                        MOQ: {p.moq || 1} {pluralizeUnit(unit, Number(p.moq || 1))}
                      </span>
                    </button>
                  );
                })}
              </div>
            )
          ) : (
            <>
              <div className="sg-pdp-card">
                <h4 className="sg-pdp-section-h3">
                  Store Reviews ({reviewCount})
                  {avgRating != null ? ` · ★ ${Number(avgRating).toFixed(1)}` : ""}
                </h4>
                {orgReviews.length === 0 ? (
                  <p style={{ margin: 0, fontSize: 12.5, color: "#6b7280" }}>
                    No store reviews yet.
                  </p>
                ) : (
                  orgReviews.map((rev) => (
                    <div key={rev.id} className="sg-pdp-review-item">
                      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12.5 }}>
                        <strong>{rev.reviewerName}</strong>
                        <span style={{ color: "#f28a00" }}>
                          {"★".repeat(Math.max(1, Math.min(5, Math.round(rev.rating))))}
                        </span>
                      </div>
                      {rev.comment && (
                        <p style={{ margin: 0, fontSize: 12.5, color: "#5C5852" }}>{rev.comment}</p>
                      )}
                      <span style={{ fontSize: 11, color: "#9ca3af" }}>
                        {new Date(rev.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                  ))
                )}
              </div>

              {productReviews.length > 0 && (
                <div className="sg-pdp-card">
                  <h4 className="sg-pdp-section-h3">
                    Product Reviews ({productReviews.length})
                  </h4>
                  {productReviews.map((rev) => (
                    <div key={rev.id} className="sg-pdp-review-item">
                      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12.5 }}>
                        <strong>{rev.reviewerName}</strong>
                        <span style={{ color: "#f28a00" }}>
                          {"★".repeat(Math.max(1, Math.min(5, Math.round(rev.rating))))}
                        </span>
                      </div>
                      {rev.comment && (
                        <p style={{ margin: 0, fontSize: 12.5, color: "#5C5852" }}>{rev.comment}</p>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {Boolean(buyerOrgId) && (
                <div className="sg-pdp-card">
                  <h4 className="sg-pdp-section-h3">Write a Product Review</h4>
                  {reviewDone ? (
                    <p style={{ margin: 0, fontSize: 12.5, color: "#008F55", fontWeight: 600 }}>
                      Thank you! Your verified review has been saved.
                    </p>
                  ) : (
                    <form className="sg-pdp-rfq-form" onSubmit={handleSubmitReview}>
                      <div style={{ display: "flex", gap: 6 }}>
                        {[1, 2, 3, 4, 5].map((star) => (
                          <button
                            key={star}
                            type="button"
                            onClick={() => setReviewRating(star)}
                            style={{
                              border: "none",
                              background: "transparent",
                              fontSize: 24,
                              color: star <= reviewRating ? "#f28a00" : "#d1d5db",
                              cursor: "pointer",
                              padding: 0,
                            }}
                            aria-label={`${star} stars`}
                          >
                            ★
                          </button>
                        ))}
                      </div>
                      <textarea
                        rows={2}
                        value={reviewComment}
                        onChange={(e) => setReviewComment(e.target.value)}
                        placeholder="Share feedback on quality, fit, or finishing..."
                      />
                      {reviewError && <p className="sg-cart-error">{reviewError}</p>}
                      <button
                        type="submit"
                        className="sg-cart-submit-btn"
                        disabled={reviewBusy}
                      >
                        {reviewBusy ? "Submitting..." : "Submit Review"}
                      </button>
                    </form>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
