"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  ALL_SUBCATEGORIES,
  SUBCATEGORY_OPTIONS,
} from "./homeConfig";
import {
  INITIAL_FILTER_STATE,
  type FilterState,
  type FilterTab,
} from "./HomeModals";

type Props = {
  open: boolean;
  value: FilterState;
  locations: string[];
  initialTab?: FilterTab;
  onApply: (next: FilterState) => void;
  onClearAll: () => void;
  onClose: () => void;
};

const BASE_TABS: FilterTab[] = [
  "Price", "Rating", "Brand", "Category", "Discount", "Tags",
  "MOQ", "Supplier", "Location", "Customization",
];

function getTabs(category: string): FilterTab[] {
  if (category === "Garments") {
    return ["Price", "Rating", "Brand", "Category", "Discount", "Gender", "Size", "Tags", "MOQ", "Supplier", "Location", "Customization"];
  }
  if (category === "Fabrics") {
    return ["Price", "Rating", "Brand", "Category", "Discount", "Material", "GSM", "Tags", "MOQ", "Supplier", "Location", "Customization"];
  }
  if (category === "Trims") {
    return ["Price", "Rating", "Brand", "Category", "Discount", "Material", "Size", "Finish", "Tags", "MOQ", "Supplier", "Location", "Customization"];
  }
  if (category === "Sampling") {
    return ["Price", "Rating", "Brand", "Category", "Discount", "Tags", "MOQ", "Supplier", "Location"];
  }
  return BASE_TABS;
}

export function AdvancedFiltersModal({
  open,
  value,
  locations,
  initialTab,
  onApply,
  onClearAll,
  onClose,
}: Props) {
  const [draft, setDraft] = useState<FilterState>(value);
  const [activeTab, setActiveTab] = useState<FilterTab>(initialTab || "Price");
  const [categorySearch, setCategorySearch] = useState("");
  const [locationSearch, setLocationSearch] = useState("");
  const [locationBusy, setLocationBusy] = useState(false);
  const [locationError, setLocationError] = useState("");

  const tabs = useMemo(() => getTabs(draft.businessCategory), [draft.businessCategory]);
  const subcategories = useMemo(() => {
    if (draft.businessCategory) return SUBCATEGORY_OPTIONS[draft.businessCategory] || ALL_SUBCATEGORIES;
    return ALL_SUBCATEGORIES;
  }, [draft.businessCategory]);

  useEffect(() => {
    if (!open) return;
    setDraft(value);
    setActiveTab(initialTab || "Price");
    setCategorySearch("");
    setLocationSearch("");
  }, [open, value, initialTab]);

  useEffect(() => {
    if (open && !tabs.includes(activeTab)) setActiveTab(tabs[0] || "Price");
  }, [open, tabs, activeTab]);

  if (!open) return null;

  const setField = <K extends keyof FilterState>(key: K, next: FilterState[K]) => {
    setDraft((current) => ({ ...current, [key]: next }));
  };

  const toggleSingle = (key: keyof FilterState, selected: string) => {
    setDraft((current) => ({
      ...current,
      [key]: (current[key] === selected ? "" : selected) as never,
    }));
  };

  const checkRow = (
    label: string,
    checked: boolean,
    onChange: () => void,
    key?: string,
  ) => (
    <label className="sg-filter-check-row" key={key || label}>
      <input type="checkbox" checked={checked} onChange={onChange} />
      <span>{label}</span>
    </label>
  );

  const pricePresets = [
    { label: "Under ₹100", min: "", max: "100" },
    { label: "₹100 – ₹300", min: "100", max: "300" },
    { label: "₹300 – ₹500", min: "300", max: "500" },
    { label: "₹500 – ₹1,000", min: "500", max: "1000" },
    { label: "₹1,000 – ₹2,000", min: "1000", max: "2000" },
    { label: "Above ₹2,000", min: "2000", max: "" },
  ];

  const renderContent = () => {
    switch (activeTab) {
      case "Price":
        return (
          <>
            <h4 className="sg-filter-pane-title">Price Range (Per Piece)</h4>
            <p className="sg-filter-help">Filter products by their listed unit price.</p>
            <div className="sg-filter-field-labels"><span>Minimum price</span><span>Maximum price</span></div>
            <div className="sg-filter-inputs-row">
              <input type="number" min="0" placeholder="e.g. ₹100" value={draft.minPrice} onChange={(e) => setField("minPrice", e.target.value)} />
              <span>to</span>
              <input type="number" min="0" placeholder="e.g. ₹2,000" value={draft.maxPrice} onChange={(e) => setField("maxPrice", e.target.value)} />
            </div>
            <p className="sg-filter-subtitle">Quick select</p>
            <div className="sg-filter-checkbox-list">
              {pricePresets.map((option) => {
                const selected = draft.minPrice === option.min && draft.maxPrice === option.max;
                return checkRow(option.label, selected, () => setDraft((current) => ({ ...current, minPrice: option.min, maxPrice: option.max })));
              })}
            </div>
            <p className="sg-filter-help sg-filter-price-note">ⓘ Prices are in INR (₹); units follow each product listing.</p>
          </>
        );
      case "Rating":
        return (
          <>
            <h4 className="sg-filter-pane-title">Minimum Product Review Rating</h4>
            <p className="sg-filter-help">Show products with at least one review at or above the selected rating.</p>
            <div className="sg-filter-checkbox-list">
              {[
                { label: "Any rating", value: "" },
                { label: "3★ & above", value: "3" },
                { label: "4★ & above", value: "4" },
                { label: "5★ only", value: "5" },
              ].map((option) => checkRow(option.label, draft.minReviewRating === option.value, () => setField("minReviewRating", option.value)))}
            </div>
          </>
        );
      case "Brand":
        return (
          <>
            <h4 className="sg-filter-pane-title">Supplier / Brand</h4>
            <input className="sg-filter-text-input" type="text" placeholder="Search supplier or brand name" value={draft.brand} onChange={(e) => setField("brand", e.target.value)} />
          </>
        );
      case "Category":
        return (
          <>
            <h4 className="sg-filter-pane-title">Category</h4>
            <div className="sg-filter-search">
              <span className="material-symbols-outlined">search</span>
              <input type="search" placeholder="Search category" value={categorySearch} onChange={(e) => setCategorySearch(e.target.value)} />
            </div>
            <div className="sg-filter-checkbox-list sg-filter-category-list">
              {checkRow("All Categories", !draft.subcategory, () => setField("subcategory", ""))}
              {subcategories
                .filter((item) => item.toLowerCase().includes(categorySearch.trim().toLowerCase()))
                .map((item) => checkRow(item, draft.subcategory === item, () => toggleSingle("subcategory", item)))}
            </div>
          </>
        );
      case "Discount":
        return (
          <>
            <h4 className="sg-filter-pane-title">Minimum Active Discount</h4>
            <div className="sg-filter-checkbox-list">
              {[
                { label: "Any discount", value: "" },
                { label: "10% & above", value: "10" },
                { label: "20% & above", value: "20" },
                { label: "30% & above", value: "30" },
                { label: "50% & above", value: "50" },
              ].map((option) => checkRow(option.label, draft.minDiscount === option.value, () => setField("minDiscount", option.value)))}
            </div>
          </>
        );
      case "Gender":
        return (
          <>
            <h4 className="sg-filter-pane-title">Gender</h4>
            <div className="sg-filter-checkbox-list">
              {["All", "Men", "Women", "Girls", "Boys", "Unisex"].map((item) =>
                checkRow(item, item === "All" ? !draft.gender : draft.gender === item, () => setField("gender", item === "All" ? "" : item))
              )}
            </div>
          </>
        );
      case "Size":
        return (
          <>
            <h4 className="sg-filter-pane-title">Available Sizes</h4>
            <div className="sg-filter-checkbox-list">
              {["XS", "S", "M", "L", "XL", "2XL", "3XL", "4XL"].map((item) =>
                checkRow(item, draft.size === item, () => toggleSingle("size", item))
              )}
            </div>
          </>
        );
      case "Tags":
        return (
          <>
            <h4 className="sg-filter-pane-title">Product Tags / Keywords</h4>
            <input className="sg-filter-text-input" type="text" placeholder="Search tags, material or product keywords" value={draft.tag} onChange={(e) => setField("tag", e.target.value)} />
          </>
        );
      case "MOQ":
        return (
          <>
            <h4 className="sg-filter-pane-title">MOQ (Minimum Order Quantity)</h4>
            <div className="sg-filter-field-labels"><span>Minimum Qty</span><span>Maximum Qty</span></div>
            <div className="sg-filter-inputs-row">
              <input type="number" min="0" placeholder="e.g. 100" value={draft.minMoq} onChange={(e) => setField("minMoq", e.target.value)} />
              <input type="number" min="0" placeholder="e.g. 5000" value={draft.maxMoq} onChange={(e) => setField("maxMoq", e.target.value)} />
            </div>
            <p className="sg-filter-help">Quick select</p>
            <div className="sg-filter-checkbox-list">
              {[
                { label: "Any MOQ", min: "", max: "" },
                { label: "1–100", min: "1", max: "100" },
                { label: "101–500", min: "101", max: "500" },
                { label: "501–1000", min: "501", max: "1000" },
                { label: "1001–5000", min: "1001", max: "5000" },
                { label: "5001–10000", min: "5001", max: "10000" },
                { label: "10000+", min: "10000", max: "" },
              ].map((option) => {
                const selected = draft.minMoq === option.min && draft.maxMoq === option.max;
                return checkRow(option.label, selected, () => setDraft((current) => ({ ...current, minMoq: option.min, maxMoq: option.max })));
              })}
            </div>
          </>
        );
      case "Supplier":
        return (
          <>
            <h4 className="sg-filter-pane-title">Supplier Type</h4>
            <div className="sg-filter-checkbox-list">
              {["", "Manufacturer", "Garment", "Fabric", "Trims", "Sampling"].map((item) =>
                checkRow(item || "All suppliers", draft.supplierType === item, () => setField("supplierType", item))
              )}
            </div>
          </>
        );
      case "Location":
        return (
          <>
            <h4 className="sg-filter-pane-title">Supplier Location</h4>
            <p className="sg-filter-help">Choose a city manually or use your current location to find suppliers in your nearby city.</p>
            <input
              className="sg-filter-text-input"
              type="text"
              placeholder="Enter or search city (e.g. Noida, Surat, Delhi)"
              value={locationSearch}
              onChange={(e) => {
                setLocationSearch(e.target.value);
                setLocationError("");
                setField("city", e.target.value);
              }}
            />
            <button
              type="button"
              className="sg-filter-location-button"
              disabled={locationBusy}
              onClick={() => {
                if (!navigator.geolocation) {
                  setLocationError("Location is not supported by this browser.");
                  return;
                }
                setLocationBusy(true);
                setLocationError("");
                navigator.geolocation.getCurrentPosition(
                  async (position) => {
                    try {
                      const { latitude, longitude } = position.coords;
                      const response = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${latitude}&lon=${longitude}`);
                      if (!response.ok) throw new Error("Could not detect your city. Please enter it manually.");
                      const data = await response.json();
                      const address = data?.address || {};
                      const city = address.city || address.town || address.village || address.municipality || address.county || address.state_district;
                      if (!city) throw new Error("Could not identify your city. Please enter it manually.");
                      setLocationSearch(String(city));
                      setField("city", String(city));
                    } catch (error) {
                      setLocationError(error instanceof Error ? error.message : "Unable to detect your location.");
                    } finally {
                      setLocationBusy(false);
                    }
                  },
                  (error) => {
                    setLocationError(error.code === error.PERMISSION_DENIED ? "Location permission denied. Allow location access or enter a city manually." : "Unable to detect your location. Please enter a city manually.");
                    setLocationBusy(false);
                  },
                  { enableHighAccuracy: false, timeout: 12000, maximumAge: 300000 },
                );
              }}
            >
              <span className="material-symbols-outlined">my_location</span>
              {locationBusy ? "Detecting your location…" : "Use my location · Find nearby suppliers"}
            </button>
            {locationError && <p className="sg-filter-location-error" role="status">{locationError}</p>}
            {draft.city && (
              <button type="button" className="sg-filter-location-clear" onClick={() => { setField("city", ""); setLocationSearch(""); }}>
                Clear selected location
              </button>
            )}
            <div className="sg-filter-checkbox-list">
              {locations
                .filter((place) => place.toLowerCase().includes(locationSearch.trim().toLowerCase()))
                .map((place) => checkRow(place, draft.city.toLowerCase() === place.toLowerCase(), () => {
                  const next = draft.city.toLowerCase() === place.toLowerCase() ? "" : place;
                  setField("city", next);
                  setLocationSearch(next);
                  setLocationError("");
                }))}
            </div>
          </>
        );
      case "Customization":
        return (
          <>
            <h4 className="sg-filter-pane-title">Customization & Availability</h4>
            <div className="sg-filter-checkbox-list">
              {checkRow("Private Label / Own Brand", draft.customizationOnly, () => setField("customizationOnly", !draft.customizationOnly))}
              {checkRow("Ready Stock Only", draft.readyStockOnly, () => setField("readyStockOnly", !draft.readyStockOnly))}
              {checkRow("Bulk Pricing Available", draft.hasBulkPricing, () => setField("hasBulkPricing", !draft.hasBulkPricing))}
            </div>
          </>
        );
      case "Material":
        return (
          <>
            <h4 className="sg-filter-pane-title">Fabric & Material</h4>
            <div className="sg-filter-checkbox-list">
              {(draft.businessCategory === "Trims"
                ? ["Metal", "Brass", "Zinc Alloy", "Plastic", "Nylon", "Polyester", "Cotton", "Rubber"]
                : ["Cotton", "Denim", "Polyester", "Linen", "Silk", "Rayon", "Knitted", "Woven", "Fleece", "Wool", "Nylon", "Blended"]
              ).map((item) => checkRow(item, draft.material === item, () => toggleSingle("material", item)))}
            </div>
          </>
        );
      case "GSM":
        return (
          <>
            <h4 className="sg-filter-pane-title">Fabric GSM</h4>
            <p className="sg-filter-help">Enter the exact GSM value to match product specifications.</p>
            <input className="sg-filter-text-input" type="number" placeholder="e.g. 180" value={draft.gsm} onChange={(e) => setField("gsm", e.target.value.replace(/[^0-9]/g, ""))} />
          </>
        );
      case "Finish":
        return (
          <>
            <h4 className="sg-filter-pane-title">Finish / Color Finish</h4>
            <div className="sg-filter-checkbox-list">
              {["Matte", "Glossy", "Antique", "Gold", "Silver", "Nickel", "Black"].map((item) =>
                checkRow(item, draft.finish === item, () => toggleSingle("finish", item))
              )}
            </div>
          </>
        );
      case "Lead Time":
        return (
          <>
            <h4 className="sg-filter-pane-title">Production Lead Time</h4>
            <p className="sg-filter-help">Lead-time filtering is available only when product-level production lead-time data is provided.</p>
          </>
        );
      default:
        return null;
    }
  };

  return (
    <div className="sg-filter-screen-backdrop" onClick={onClose}>
      <section className="sg-filter-screen" role="dialog" aria-modal="true" aria-label="Product filters" onClick={(event) => event.stopPropagation()}>
        <header className="sg-filter-screen-header">
          <button type="button" onClick={onClose} aria-label="Back from filters">
            <span className="material-symbols-outlined">arrow_back</span>
          </button>
          <h2>Filters</h2>
          <button type="button" className="sg-filter-clear-btn" onClick={() => { setDraft({ ...INITIAL_FILTER_STATE, businessCategory: value.businessCategory, subcategory: value.subcategory }); setCategorySearch(""); setLocationSearch(""); onClearAll(); }}>
            Clear Filters
          </button>
        </header>
        <div className="sg-filter-screen-body">
          <nav className="sg-filter-screen-tabs" aria-label="Filter sections">
            {tabs.map((tab) => (
              <button type="button" key={tab} className={activeTab === tab ? "active" : ""} onClick={() => setActiveTab(tab)} aria-current={activeTab === tab ? "page" : undefined}>
                {tab}
              </button>
            ))}
          </nav>
          <div className="sg-filter-screen-content" key={activeTab}>
            {renderContent()}
          </div>
        </div>
        <footer className="sg-filter-screen-footer">
          <button type="button" onClick={() => { onApply(draft); onClose(); }}>Apply Filters</button>
        </footer>
      </section>
    </div>
  );
}
