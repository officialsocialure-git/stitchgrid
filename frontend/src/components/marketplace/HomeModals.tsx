"use client";

import React, { useMemo, useState } from "react";
import {
  ALL_SUBCATEGORIES,
  SORT_OPTIONS,
  SUBCATEGORY_OPTIONS,
  computePriceInfo,
  formatInrNumber,
  resolveMediaUrl,
  type CartEntry,
  type MarketplaceProduct,
  type QuickFilter,
  type TrendingCreatorItem,
} from "./homeConfig";

export type FilterState = {
  businessCategory: string;
  subcategory: string;
  brand: string;
  gender: string;
  minPrice: string;
  maxPrice: string;
  minMoq: string;
  maxMoq: string;
  city: string;
  material: string;
  size: string;
  gsm: string;
  finish: string;
  minReviewRating: string;
  minDiscount: string;
  tag: string;
  supplierType: string;
  customizationOnly: boolean;
  readyStockOnly: boolean;
  hasBulkPricing: boolean;
  leadTime: string;
};

export const INITIAL_FILTER_STATE: FilterState = {
  businessCategory: "",
  subcategory: "",
  brand: "",
  gender: "",
  minPrice: "",
  maxPrice: "",
  minMoq: "",
  maxMoq: "",
  city: "",
  material: "",
  size: "",
  gsm: "",
  finish: "",
  minReviewRating: "",
  minDiscount: "",
  tag: "",
  supplierType: "",
  customizationOnly: false,
  readyStockOnly: false,
  hasBulkPricing: false,
  leadTime: "",
};

const FILTER_TABS = [
  "Price",
  "Rating",
  "Brand",
  "Category",
  "Discount",
  "Gender",
  "Size",
  "Tags",
  "MOQ",
  "Supplier",
  "Location",
  "Customization",
  "Material",
  "GSM",
  "Finish",
  "Lead Time",
] as const;

export type FilterTab = (typeof FILTER_TABS)[number] | "Product Type";

/* ==================== SORT MODAL ==================== */
export function SortModal({
  open,
  activeSort,
  onSelect,
  onClose,
}: {
  open: boolean;
  activeSort: QuickFilter;
  onSelect: (val: QuickFilter) => void;
  onClose: () => void;
}) {
  if (!open) return null;
  return (
    <div className="sg-sheet-backdrop" onClick={onClose}>
      <div
        className="sg-sheet-panel"
        role="dialog"
        aria-modal="true"
        aria-label="Sort products"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sg-sheet-handle" />
        <div className="sg-sheet-header">
          <h3>Sort By</h3>
          <button type="button" onClick={onClose} aria-label="Close sort">
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>
        <div className="sg-sheet-list">
          {SORT_OPTIONS.map((opt) => {
            const active = activeSort === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                className={`sg-sheet-option ${active ? "active" : ""}`}
                onClick={() => {
                  onSelect(opt.value);
                  onClose();
                }}
              >
                <span>{opt.label}</span>
                {active && <span className="material-symbols-outlined">check</span>}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/* ==================== PICKER SHEET MODAL (Category / Gender) ==================== */
export function PickerSheetModal({
  open,
  title,
  options,
  selectedValue,
  onSelect,
  onClose,
}: {
  open: boolean;
  title: string;
  options: { label: string; value: string }[];
  selectedValue: string;
  onSelect: (val: string) => void;
  onClose: () => void;
}) {
  if (!open) return null;
  return (
    <div className="sg-sheet-backdrop" onClick={onClose}>
      <div
        className="sg-sheet-panel"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sg-sheet-handle" />
        <div className="sg-sheet-header">
          <h3>{title}</h3>
          <button type="button" onClick={onClose} aria-label={`Close ${title}`}>
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>
        <div className="sg-sheet-list sg-sheet-scroll">
          {options.map((opt) => {
            const active = selectedValue === opt.value;
            return (
              <button
                key={opt.value || "__all__"}
                type="button"
                className={`sg-sheet-option ${active ? "active" : ""}`}
                onClick={() => {
                  onSelect(opt.value);
                  onClose();
                }}
              >
                <span>{opt.label}</span>
                {active && <span className="material-symbols-outlined">check</span>}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/* ==================== ADVANCED FILTERS MODAL ==================== */
export function AdvancedFiltersModal({
  open,
  value,
  locations,
  initialTab,
  onApply,
  onClearAll,
  onClose,
}: {
  open: boolean;
  value: FilterState;
  locations: string[];
  initialTab?: FilterTab;
  onApply: (next: FilterState) => void;
  onClearAll: () => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState<FilterState>(value);
  const [activeTab, setActiveTab] = useState<FilterTab>(initialTab || "Product Type");

  React.useEffect(() => {
    if (open) {
      setDraft(value);
      setActiveTab(initialTab || "Product Type");
    }
  }, [open, value, initialTab]);

  if (!open) return null;

  const subcategoryList = draft.businessCategory
    ? SUBCATEGORY_OPTIONS[draft.businessCategory] || ALL_SUBCATEGORIES
    : ALL_SUBCATEGORIES;

  const setField = <K extends keyof FilterState>(key: K, val: FilterState[K]) =>
    setDraft((prev) => ({ ...prev, [key]: val }));

  const toggleStr = (key: keyof FilterState, val: string) =>
    setDraft((prev) => ({ ...prev, [key]: prev[key] === val ? "" : val }));

  const renderChoiceChips = (
    options: string[],
    current: string,
    onPick: (v: string) => void
  ) => (
    <div className="sg-filter-chips">
      {options.map((opt) => (
        <button
          key={opt}
          type="button"
          className={`sg-filter-chip ${current === opt ? "active" : ""}`}
          onClick={() => onPick(current === opt ? "" : opt)}
        >
          {opt}
        </button>
      ))}
    </div>
  );

  return (
    <div className="sg-sheet-backdrop" onClick={onClose}>
      <div
        className="sg-filter-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Filters"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sg-filter-modal-header">
          <div className="sg-filter-modal-title">
            <button type="button" onClick={onClose} aria-label="Close filters">
              <span className="material-symbols-outlined">arrow_back</span>
            </button>
            <h3>Filters</h3>
          </div>
          <button
            type="button"
            className="sg-filter-clear-btn"
            onClick={() => {
              setDraft(INITIAL_FILTER_STATE);
              onClearAll();
            }}
          >
            Clear All
          </button>
        </div>

        <div className="sg-filter-body">
          <div className="sg-filter-sidebar" role="tablist">
            {FILTER_TABS.map((tab) => (
              <button
                key={tab}
                type="button"
                role="tab"
                aria-selected={activeTab === tab}
                className={`sg-filter-tab ${activeTab === tab ? "active" : ""}`}
                onClick={() => setActiveTab(tab)}
              >
                {tab}
              </button>
            ))}
          </div>

          <div className="sg-filter-pane">
            {activeTab === "Product Type" && (
              <>
                <p className="sg-filter-pane-title">Select Business Category</p>
                {renderChoiceChips(
                  ["Garments", "Fabrics", "Trims", "Sampling"],
                  draft.businessCategory,
                  (val) => setField("businessCategory", val)
                )}
              </>
            )}

            {activeTab === "Category" && (
              <>
                <p className="sg-filter-pane-title">Select Subcategory</p>
                {renderChoiceChips(subcategoryList, draft.subcategory, (val) =>
                  setField("subcategory", val)
                )}
              </>
            )}

            {activeTab === "Gender" && (
              <>
                <p className="sg-filter-pane-title">Select Gender / Segment</p>
                {renderChoiceChips(["Men", "Women", "Kids", "Unisex"], draft.gender, (val) =>
                  setField("gender", val)
                )}
              </>
            )}

            {activeTab === "Price" && (
              <>
                <p className="sg-filter-pane-title">Unit Price Range (₹)</p>
                <div className="sg-filter-inputs-row">
                  <input
                    type="number"
                    placeholder="Min ₹"
                    value={draft.minPrice}
                    onChange={(e) => setField("minPrice", e.target.value)}
                  />
                  <span>to</span>
                  <input
                    type="number"
                    placeholder="Max ₹"
                    value={draft.maxPrice}
                    onChange={(e) => setField("maxPrice", e.target.value)}
                  />
                </div>
                {renderChoiceChips(
                  ["Under ₹200", "₹200 – ₹500", "₹500 – ₹1000", "₹1000+"],
                  draft.minPrice === "" && draft.maxPrice === "200"
                    ? "Under ₹200"
                    : draft.minPrice === "200" && draft.maxPrice === "500"
                      ? "₹200 – ₹500"
                      : draft.minPrice === "500" && draft.maxPrice === "1000"
                        ? "₹500 – ₹1000"
                        : draft.minPrice === "1000" && draft.maxPrice === ""
                          ? "₹1000+"
                          : "",
                  (preset) => {
                    if (!preset) {
                      setDraft((p) => ({ ...p, minPrice: "", maxPrice: "" }));
                    } else if (preset === "Under ₹200") {
                      setDraft((p) => ({ ...p, minPrice: "", maxPrice: "200" }));
                    } else if (preset === "₹200 – ₹500") {
                      setDraft((p) => ({ ...p, minPrice: "200", maxPrice: "500" }));
                    } else if (preset === "₹500 – ₹1000") {
                      setDraft((p) => ({ ...p, minPrice: "500", maxPrice: "1000" }));
                    } else {
                      setDraft((p) => ({ ...p, minPrice: "1000", maxPrice: "" }));
                    }
                  }
                )}
              </>
            )}

            {activeTab === "MOQ" && (
              <>
                <p className="sg-filter-pane-title">Minimum Order Quantity</p>
                <div className="sg-filter-inputs-row">
                  <input
                    type="number"
                    placeholder="Min qty"
                    value={draft.minMoq}
                    onChange={(e) => setField("minMoq", e.target.value)}
                  />
                  <span>to</span>
                  <input
                    type="number"
                    placeholder="Max qty"
                    value={draft.maxMoq}
                    onChange={(e) => setField("maxMoq", e.target.value)}
                  />
                </div>
                {renderChoiceChips(
                  ["1–50 pcs", "51–200 pcs", "201–500 pcs", "500+ pcs"],
                  draft.maxMoq === "50"
                    ? "1–50 pcs"
                    : draft.minMoq === "51" && draft.maxMoq === "200"
                      ? "51–200 pcs"
                      : draft.minMoq === "201" && draft.maxMoq === "500"
                        ? "201–500 pcs"
                        : draft.minMoq === "500"
                          ? "500+ pcs"
                          : "",
                  (preset) => {
                    if (!preset) setDraft((p) => ({ ...p, minMoq: "", maxMoq: "" }));
                    else if (preset === "1–50 pcs") setDraft((p) => ({ ...p, minMoq: "1", maxMoq: "50" }));
                    else if (preset === "51–200 pcs") setDraft((p) => ({ ...p, minMoq: "51", maxMoq: "200" }));
                    else if (preset === "201–500 pcs") setDraft((p) => ({ ...p, minMoq: "201", maxMoq: "500" }));
                    else setDraft((p) => ({ ...p, minMoq: "500", maxMoq: "" }));
                  }
                )}
              </>
            )}

            {activeTab === "Location" && (
              <>
                <p className="sg-filter-pane-title">Supplier Hub / City</p>
                {renderChoiceChips(
                  locations.length > 0
                    ? locations
                    : ["Tirupur", "Surat", "Ludhiana", "Noida", "Delhi NCR", "Jaipur", "Mumbai", "Bengaluru"],
                  draft.city,
                  (v) => setField("city", v)
                )}
              </>
            )}

            {activeTab === "Material" && (
              <>
                <p className="sg-filter-pane-title">Fabric & Material</p>
                {renderChoiceChips(
                  ["Cotton", "Organic Cotton", "Denim", "Polyester", "Fleece", "Linen", "Viscose", "Rayon", "Blended"],
                  draft.material,
                  (v) => setField("material", v)
                )}
              </>
            )}

            {activeTab === "Size" && (
              <>
                <p className="sg-filter-pane-title">Size / Width</p>
                {renderChoiceChips(
                  ["XS", "S", "M", "L", "XL", "XXL", "Free Size", "58 inch"],
                  draft.size,
                  (v) => setField("size", v)
                )}
              </>
            )}

            {activeTab === "GSM" && (
              <>
                <p className="sg-filter-pane-title">GSM Weight</p>
                {renderChoiceChips(
                  ["140", "160", "180", "220", "280", "320", "400"],
                  draft.gsm,
                  (v) => setField("gsm", v)
                )}
              </>
            )}

            {activeTab === "Finish" && (
              <>
                <p className="sg-filter-pane-title">Treatment & Finish</p>
                {renderChoiceChips(
                  ["Bio-Washed", "Enzyme Washed", "Pre-Shrunk", "Mercerized", "Combed", "Garment Dyed"],
                  draft.finish,
                  (v) => setField("finish", v)
                )}
              </>
            )}

            {activeTab === "Rating" && (
              <>
                <p className="sg-filter-pane-title">Minimum Supplier Rating</p>
                {renderChoiceChips(["4.5", "4.0", "3.5", "3.0"], draft.minReviewRating, (v) =>
                  setField("minReviewRating", v)
                )}
              </>
            )}

            {activeTab === "Brand" && (
              <>
                <p className="sg-filter-pane-title">Brand / Label</p>
                <input
                  type="text"
                  className="sg-filter-text-input"
                  placeholder="Enter brand or label name"
                  value={draft.tag}
                  onChange={(e) => setField("tag", e.target.value)}
                />
              </>
            )}

            {activeTab === "Discount" && (
              <>
                <p className="sg-filter-pane-title">Minimum Bulk Discount (%)</p>
                {renderChoiceChips(["10", "20", "30", "40"], draft.minDiscount, (v) =>
                  setField("minDiscount", v)
                )}
              </>
            )}

            {activeTab === "Tags" && (
              <>
                <p className="sg-filter-pane-title">Product Tag</p>
                {renderChoiceChips(
                  ["Best Seller", "Eco Friendly", "Export Grade", "Ready Stock", "Custom Print"],
                  draft.tag,
                  (v) => toggleStr("tag", v)
                )}
              </>
            )}

            {activeTab === "Supplier" && (
              <>
                <p className="sg-filter-pane-title">Supplier Type</p>
                {renderChoiceChips(
                  ["Garment Manufacturer", "Fabric Mill", "Trims Supplier", "Sampling Studio", "Export House"],
                  draft.supplierType,
                  (v) => setField("supplierType", v)
                )}
              </>
            )}

            {activeTab === "Customization" && (
              <>
                <p className="sg-filter-pane-title">Sourcing Capabilities</p>
                <label className="sg-filter-check-row">
                  <input
                    type="checkbox"
                    checked={draft.customizationOnly}
                    onChange={(e) => setField("customizationOnly", e.target.checked)}
                  />
                  <span>Customization / Private Label supported</span>
                </label>
                <label className="sg-filter-check-row">
                  <input
                    type="checkbox"
                    checked={draft.readyStockOnly}
                    onChange={(e) => setField("readyStockOnly", e.target.checked)}
                  />
                  <span>Ready Stock Available</span>
                </label>
                <label className="sg-filter-check-row">
                  <input
                    type="checkbox"
                    checked={draft.hasBulkPricing}
                    onChange={(e) => setField("hasBulkPricing", e.target.checked)}
                  />
                  <span>Bulk Pricing Tiers Available</span>
                </label>
              </>
            )}

            {activeTab === "Lead Time" && (
              <>
                <p className="sg-filter-pane-title">Dispatch / Lead Time</p>
                {renderChoiceChips(
                  ["3-5 Days", "7-10 Days", "15 Days", "20-30 Days"],
                  draft.leadTime,
                  (v) => setField("leadTime", v)
                )}
              </>
            )}
          </div>
        </div>

        <div className="sg-filter-footer">
          <button type="button" className="sg-filter-cancel-btn" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="sg-filter-apply-btn"
            onClick={() => {
              onApply(draft);
              onClose();
            }}
          >
            Show Results
          </button>
        </div>
      </div>
    </div>
  );
}

/* ==================== PRODUCT QUICK VIEW MODAL ==================== */
export function ProductQuickModal({
  product,
  isWishlisted,
  onToggleWishlist,
  onAddToCart,
  onClose,
}: {
  product: MarketplaceProduct | null;
  isWishlisted: boolean;
  onToggleWishlist: (productId: string) => void;
  onAddToCart: (product: MarketplaceProduct, quantity: number) => Promise<void>;
  onClose: () => void;
}) {
  const [selectedImgIdx, setSelectedImgIdx] = useState(0);
  const [qty, setQty] = useState<number>(1);
  const [busy, setBusy] = useState(false);

  const gallery = useMemo(() => {
    if (!product) return [];
    const list: string[] = [];
    if (product.imageUrl) list.push(resolveMediaUrl(product.imageUrl));
    (product.images || []).forEach((img) => {
      if (img?.imageUrl) {
        const u = resolveMediaUrl(img.imageUrl);
        if (u && !list.includes(u)) list.push(u);
      }
    });
    return list;
  }, [product]);

  React.useEffect(() => {
    if (product) {
      setSelectedImgIdx(0);
      setQty(Math.max(1, Number(product.moq || 1)));
    }
  }, [product]);

  if (!product) return null;

  const { price, unit } = computePriceInfo(product);
  const org = product.supplierProfile?.organization;
  const orgName = org?.name || "Verified Manufacturer";
  const location = [org?.city, org?.country].filter(Boolean).join(", ");
  const minQty = Math.max(1, Number(product.moq || 1));
  const sortedTiers = [...(product.priceTiers || [])].sort((a, b) => a.minQuantity - b.minQuantity);

  const handleAdd = async () => {
    setBusy(true);
    try {
      await onAddToCart(product, Math.max(minQty, qty));
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="sg-sheet-backdrop" onClick={onClose}>
      <div
        className="sg-product-modal"
        role="dialog"
        aria-modal="true"
        aria-label={product.name}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sg-product-modal-header">
          <h3>Product Details</h3>
          <div className="sg-product-modal-header-actions">
            <button
              type="button"
              onClick={() => onToggleWishlist(product.id)}
              aria-label={isWishlisted ? "Remove from wishlist" : "Add to wishlist"}
              className="sg-icon-circle-btn"
            >
              <span
                className={`material-symbols-outlined ${isWishlisted ? "filled-heart" : ""}`}
              >
                {isWishlisted ? "favorite" : "favorite_border"}
              </span>
            </button>
            <button type="button" onClick={onClose} aria-label="Close product details">
              <span className="material-symbols-outlined">close</span>
            </button>
          </div>
        </div>

        <div className="sg-product-modal-scroll">
          <div className="sg-pm-hero-img">
            {gallery[selectedImgIdx] ? (
              <img src={gallery[selectedImgIdx]} alt={product.name} />
            ) : (
              <div className="sg-pm-img-placeholder">
                <span className="material-symbols-outlined">inventory_2</span>
              </div>
            )}
          </div>

          {gallery.length > 1 && (
            <div className="sg-pm-thumbs">
              {gallery.map((src, i) => (
                <button
                  key={`${src}-${i}`}
                  type="button"
                  className={`sg-pm-thumb ${i === selectedImgIdx ? "active" : ""}`}
                  onClick={() => setSelectedImgIdx(i)}
                >
                  <img src={src} alt={`${product.name} view ${i + 1}`} />
                </button>
              ))}
            </div>
          )}

          <div className="sg-pm-info">
            <span className="sg-pm-cat-pill">
              {product.itemType || product.businessCategory || "Garment"}
            </span>
            <h4>{product.name}</h4>
            <div className="sg-pm-price-row">
              <strong>{price}</strong>
              <span>/ {unit}</span>
            </div>
            <p className="sg-pm-moq">Minimum Order Quantity: {minQty} {unit}{minQty > 1 ? "s" : ""}</p>

            <div className="sg-pm-supplier-card">
              <span className="material-symbols-outlined">factory</span>
              <div>
                <div className="sg-pm-supplier-name">
                  <strong>{orgName}</strong>
                  {org?.verificationStatus === "APPROVED" && (
                    <span className="material-symbols-outlined verified-tick">verified</span>
                  )}
                </div>
                {location ? <p>{location}</p> : null}
              </div>
            </div>

            {sortedTiers.length > 0 && (
              <div className="sg-pm-tiers">
                <h5>Bulk Pricing Tiers</h5>
                <div className="sg-pm-tiers-grid">
                  {sortedTiers.map((tier, idx) => (
                    <div key={idx} className="sg-pm-tier-box">
                      <span>
                        {tier.maxQuantity
                          ? `${tier.minQuantity}–${tier.maxQuantity}`
                          : `${tier.minQuantity}+`}{" "}
                        {unit}s
                      </span>
                      <strong>₹{formatInrNumber(Number(tier.unitPrice))}</strong>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {(product.material || product.gsm || product.gender || product.description) && (
              <div className="sg-pm-specs">
                <h5>Specifications</h5>
                {product.material && <p><strong>Material:</strong> {product.material}</p>}
                {product.gsm ? <p><strong>GSM:</strong> {product.gsm} GSM</p> : null}
                {product.gender && <p><strong>Segment:</strong> {product.gender}</p>}
                {product.description && <p className="sg-pm-desc">{product.description}</p>}
              </div>
            )}
          </div>
        </div>

        <div className="sg-product-modal-footer">
          <div className="sg-pm-qty-box">
            <button
              type="button"
              onClick={() => setQty((q) => Math.max(minQty, q - 1))}
              aria-label="Decrease quantity"
            >
              −
            </button>
            <input
              type="number"
              min={minQty}
              value={qty}
              onChange={(e) => setQty(Math.max(1, Number(e.target.value) || minQty))}
              aria-label="Order quantity"
            />
            <button
              type="button"
              onClick={() => setQty((q) => q + 1)}
              aria-label="Increase quantity"
            >
              +
            </button>
          </div>
          <button
            type="button"
            className="sg-pm-add-btn"
            disabled={busy}
            onClick={handleAdd}
          >
            {busy ? "Adding..." : "Add to Cart"}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ==================== CART DRAWER MODAL ==================== */
export function CartDrawerModal({
  open,
  items,
  isBuyerAuth,
  submitting,
  onUpdateQty,
  onRemoveItem,
  onClearCart,
  onSubmitRfq,
  onSignIn,
  onClose,
}: {
  open: boolean;
  items: CartEntry[];
  isBuyerAuth: boolean;
  submitting: boolean;
  onUpdateQty: (entry: CartEntry, nextQty: number) => void;
  onRemoveItem: (entry: CartEntry) => void;
  onClearCart: () => void;
  onSubmitRfq: (payload: { deliveryLocation: string; instructions: string }) => Promise<void>;
  onSignIn: () => void;
  onClose: () => void;
}) {
  const [deliveryLocation, setDeliveryLocation] = useState("");
  const [instructions, setInstructions] = useState("");
  const [rfqError, setRfqError] = useState("");

  if (!open) return null;

  const estimatedTotal = items.reduce((sum, entry) => {
    const { low } = computePriceInfo(entry.product);
    return sum + low * entry.quantity;
  }, 0);

  const handleRfqSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isBuyerAuth) {
      onSignIn();
      return;
    }
    if (deliveryLocation.trim().length < 3) {
      setRfqError("Please enter a delivery city or address.");
      return;
    }
    setRfqError("");
    await onSubmitRfq({
      deliveryLocation: deliveryLocation.trim(),
      instructions: instructions.trim(),
    });
  };

  return (
    <div className="sg-sheet-backdrop" onClick={onClose}>
      <div
        className="sg-cart-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Sourcing Cart"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sg-sheet-header">
          <h3>Sourcing Cart ({items.length})</h3>
          <div className="sg-cart-header-actions">
            {items.length > 0 && (
              <button type="button" className="sg-cart-clear-link" onClick={onClearCart}>
                Clear
              </button>
            )}
            <button type="button" onClick={onClose} aria-label="Close cart">
              <span className="material-symbols-outlined">close</span>
            </button>
          </div>
        </div>

        {items.length === 0 ? (
          <div className="sg-cart-empty">
            <span className="material-symbols-outlined">shopping_cart</span>
            <h4>Your sourcing cart is empty</h4>
            <p>Browse verified manufacturers and add garments, fabrics, or trims to request bulk quotes.</p>
          </div>
        ) : (
          <div className="sg-cart-scroll">
            <div className="sg-cart-list">
              {items.map((entry) => {
                const { price, unit } = computePriceInfo(entry.product);
                const img = resolveMediaUrl(
                  entry.product.imageUrl || entry.product.images?.[0]?.imageUrl || ""
                );
                const minQty = Math.max(1, Number(entry.product.moq || 1));
                return (
                  <div key={entry.id} className="sg-cart-item">
                    <div className="sg-cart-thumb">
                      {img ? <img src={img} alt={entry.product.name} /> : null}
                    </div>
                    <div className="sg-cart-item-body">
                      <div className="sg-cart-item-top">
                        <h5>{entry.product.name}</h5>
                        <button
                          type="button"
                          onClick={() => onRemoveItem(entry)}
                          aria-label={`Remove ${entry.product.name}`}
                        >
                          <span className="material-symbols-outlined">delete_outline</span>
                        </button>
                      </div>
                      <p className="sg-cart-item-meta">
                        {price} / {unit} · MOQ {minQty}
                      </p>
                      {Array.isArray(entry.variantSelections?.lines) &&
                        entry.variantSelections!.lines.length > 0 && (
                          <div className="sg-cart-variant-chips">
                            {entry.variantSelections!.lines.map((line, lineIdx) => {
                              const attrs = Object.values(line.attributes || {}).filter(Boolean).join(" · ");
                              return (
                                <span key={`${line.variantKey}-${lineIdx}`} className="sg-cart-variant-chip">
                                  {attrs ? `${attrs}: ${line.quantity}` : `${line.quantity} ${unit}`}
                                </span>
                              );
                            })}
                          </div>
                        )}
                      <div className="sg-cart-qty-row">
                        <div className="sg-pm-qty-box compact">
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateQty(entry, Math.max(minQty, entry.quantity - 1))
                            }
                            aria-label="Decrease cart quantity"
                          >
                            −
                          </button>
                          <span>{entry.quantity}</span>
                          <button
                            type="button"
                            onClick={() => onUpdateQty(entry, entry.quantity + 1)}
                            aria-label="Increase cart quantity"
                          >
                            +
                          </button>
                        </div>
                        <span className="sg-cart-unit-label">{unit}s</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <form className="sg-cart-rfq-form" onSubmit={handleRfqSubmit}>
              <div className="sg-cart-total-row">
                <span>Indicative Value</span>
                <strong>₹{formatInrNumber(estimatedTotal)}</strong>
              </div>
              {isBuyerAuth ? (
                <>
                  <input
                    type="text"
                    placeholder="Delivery location (e.g. Mumbai, Maharashtra)"
                    value={deliveryLocation}
                    onChange={(e) => setDeliveryLocation(e.target.value)}
                  />
                  <textarea
                    rows={2}
                    placeholder="Optional fabric, sizing or packing instructions..."
                    value={instructions}
                    onChange={(e) => setInstructions(e.target.value)}
                  />
                  {rfqError && <p className="sg-cart-error">{rfqError}</p>}
                  <button type="submit" className="sg-cart-submit-btn" disabled={submitting}>
                    {submitting ? "Submitting RFQ..." : "Request Bulk Quotes (RFQ)"}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="sg-cart-submit-btn"
                  onClick={onSignIn}
                >
                  Sign In as Buyer to Request Quotes
                </button>
              )}
            </form>
          </div>
        )}
      </div>
    </div>
  );
}

/* ==================== TRENDING VIEW ALL MODAL ==================== */
export function TrendingAllModal({
  open,
  creators,
  onSelectCreator,
  onClose,
}: {
  open: boolean;
  creators: TrendingCreatorItem[];
  onSelectCreator: (creator: TrendingCreatorItem) => void;
  onClose: () => void;
}) {
  if (!open) return null;
  return (
    <div className="sg-sheet-backdrop" onClick={onClose}>
      <div
        className="sg-trending-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Trending Collections"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sg-sheet-header">
          <h3>Trending Collections</h3>
          <button type="button" onClick={onClose} aria-label="Close Trending Collections">
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>
        <div className="sg-trending-grid">
          {creators.map((c) => {
            const title = c.name?.trim()
              ? c.name.trim().toUpperCase()
              : c.organization?.name?.toUpperCase() || "COLLECTION";
            const img = resolveMediaUrl(c.imageUrl);
            return (
              <button
                key={c.id}
                type="button"
                className="sg-trending-grid-card"
                onClick={() => {
                  onClose();
                  onSelectCreator(c);
                }}
              >
                {img ? <img src={img} alt={title} /> : null}
                <span className="sg-creator-scrim" aria-hidden="true" />
                <span className="sg-creator-overlay">
                  <strong className="sg-creator-name">{title}</strong>
                  <span className="sg-creator-pill">View Detail →</span>
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
