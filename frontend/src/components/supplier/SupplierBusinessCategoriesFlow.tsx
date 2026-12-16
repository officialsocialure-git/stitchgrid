"use client";

import React, { useCallback, useEffect, useState } from "react";
import { api } from "@/services/api";
import {
  GoldenCheckboxIcon,
  SupplierCategoryHeader,
} from "./SupplierCategorySharedUi";
import { SupplierCategoryProductsPortfolio } from "./SupplierCategoryProductsPortfolio";
import { SupplierCategoryCapabilitiesDispatcher } from "./SupplierManufacturingCapabilityForms";
import {
  BUSINESS_CATEGORY_OPTIONS,
  BusinessCategoryName,
} from "./supplierBusinessCategoriesTypes";
import { OrgProfileData } from "./supplierProfileUtils";

function CategoryGlyph({ name }: { name: BusinessCategoryName }) {
  if (name === "Garments") {
    return (
      <svg viewBox="0 0 24 24" className="h-[24px] w-[24px]" fill="none" aria-hidden="true">
        <path
          d="M16.2 4.3L14.2 3.5C13.6 4.4 12.8 4.9 12 4.9C11.2 4.9 10.4 4.4 9.8 3.5L7.8 4.3L3 6.8L4.7 11L7.2 10V20H16.8V10L19.3 11L21 6.8L16.2 4.3Z"
          stroke="#D68B0E"
          strokeWidth="1.9"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  if (name === "Fabrics") {
    return (
      <svg viewBox="0 0 24 24" className="h-[24px] w-[24px]" fill="none" aria-hidden="true">
        <rect x="4" y="4" width="16" height="16" rx="2.5" stroke="#D68B0E" strokeWidth="1.9" />
        <path
          d="M4 10L10 4M4 16L16 4M8 20L20 8M14 20L20 14"
          stroke="#D68B0E"
          strokeWidth="1.7"
          strokeLinecap="round"
        />
      </svg>
    );
  }
  if (name === "Sampling") {
    return (
      <svg viewBox="0 0 24 24" className="h-[24px] w-[24px]" fill="none" aria-hidden="true">
        <path
          d="M16 4H14L12 7L10 4H8L2.5 7L4.2 11.2L6.5 10.2V20H17.5V10.2L19.8 11.2L21.5 7L16 4Z"
          fill="#D68B0E"
        />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" className="h-[22px] w-[22px]" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="8" stroke="#D68B0E" strokeWidth="2.1" />
    </svg>
  );
}

/* -------------------------------------------------------------------------- */
/* Screen 1: Business Categories Selection                                    */
/* -------------------------------------------------------------------------- */
export function SupplierBusinessCategoriesView({
  organizationId,
  profile,
  unreadCount = 0,
  onBack,
  onSaved,
  onContinueToManagement,
  onOpenNotifications,
}: {
  organizationId: string;
  profile: OrgProfileData | null;
  unreadCount?: number;
  onBack: () => void;
  onSaved: () => Promise<void> | void;
  onContinueToManagement: (firstCategory?: BusinessCategoryName) => void;
  onOpenNotifications: () => void;
}) {
  const [selected, setSelected] = useState<BusinessCategoryName[]>(() =>
    (profile?.supplierProfile?.businessCategories || [])
      .map((c) => c.category as BusinessCategoryName)
      .filter((name) => BUSINESS_CATEGORY_OPTIONS.some((opt) => opt.name === name))
  );
  const [loading, setLoading] = useState(!profile?.supplierProfile?.businessCategories);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const existing = (profile?.supplierProfile?.businessCategories || [])
      .map((c) => c.category as BusinessCategoryName)
      .filter((name) => BUSINESS_CATEGORY_OPTIONS.some((opt) => opt.name === name));
    if (existing.length) {
      setSelected(existing);
      setLoading(false);
      return;
    }
    if (!organizationId) {
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    api
      .get<OrgProfileData>(
        `/organization-profile?organizationId=${encodeURIComponent(organizationId)}`
      )
      .then((resp) => {
        if (!active) return;
        const cats = (resp?.supplierProfile?.businessCategories || [])
          .map((c) => c.category as BusinessCategoryName)
          .filter((name) => BUSINESS_CATEGORY_OPTIONS.some((opt) => opt.name === name));
        setSelected(cats);
      })
      .catch((e) => {
        if (active) {
          setError(e instanceof Error ? e.message : "Unable to load business categories.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [organizationId, profile]);

  const toggle = (name: BusinessCategoryName) => {
    setError("");
    setSelected((curr) =>
      curr.includes(name) ? curr.filter((x) => x !== name) : [...curr, name]
    );
  };

  const handleSaveAndContinue = async () => {
    if (!organizationId) {
      setError("Session expired. Please sign in again.");
      return;
    }
    if (!selected.length) {
      setError("Choose at least one category your company works in.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await api.put("/organization-profile", {
        organizationId,
        businessCategories: selected,
      });
      await onSaved();
      onContinueToManagement(selected[0]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to save business categories.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[35] flex flex-col bg-[#FDFCF8] md:hidden">
      <SupplierCategoryHeader
        unreadCount={unreadCount}
        onBack={onBack}
        onOpenNotifications={onOpenNotifications}
      />

      <div className="flex-1 overflow-y-auto px-4 py-3 pb-24 space-y-3">
        <div>
          <h1 className="text-[18px] font-semibold tracking-tight text-[#17181C]">
            Business Categories
          </h1>
          <p className="mt-1 text-[12.5px] leading-snug text-[#5C5852]">
            Select all business types your company works in.
          </p>
        </div>

        {error && (
          <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-3 text-[12px] font-semibold text-[#B91C1C]">
            {error}
          </div>
        )}

        {loading ? (
          <div className="space-y-3 pt-1">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-24 animate-pulse rounded-[17px] border border-[#E9DCCB] bg-white"
              />
            ))}
          </div>
        ) : (
          <div className="space-y-3 pt-1">
            {BUSINESS_CATEGORY_OPTIONS.map((opt) => {
              const active = selected.includes(opt.name);
              return (
                <button
                  key={opt.name}
                  type="button"
                  onClick={() => toggle(opt.name)}
                  className={`flex min-h-[84px] w-full items-center gap-3 rounded-[16px] border p-3 text-left transition ${
                    active
                      ? "border-[#D68B0E] bg-white shadow-[0_2px_10px_rgba(214,139,14,0.08)]"
                      : "border-[#E9DCCB] bg-white"
                  }`}
                >
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[12px] bg-[#FDF6EA]">
                    <CategoryGlyph name={opt.name} />
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="text-[14px] font-semibold text-[#17181C] leading-tight">
                      {opt.name}
                    </p>
                    <p className="text-[12px] leading-[17px] text-[#5C5852]">
                      {opt.description}
                    </p>
                  </div>
                  <GoldenCheckboxIcon checked={active} />
                </button>
              );
            })}
          </div>
        )}

        <div className="pt-2">
          <button
            type="button"
            disabled={saving || loading}
            onClick={() => void handleSaveAndContinue()}
            className="flex min-h-[44px] w-full items-center justify-center rounded-[12px] bg-[#D68B0E] text-[13.5px] font-semibold text-white shadow-sm active:opacity-85 disabled:opacity-60"
          >
            {saving ? "Saving..." : "Save & Continue"}
          </button>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Screen 2: Manufacturing Capabilities Category Management Hub               */
/* -------------------------------------------------------------------------- */
export function SupplierCategoryManagementHubView({
  organizationId,
  profile,
  unreadCount = 0,
  initialCategory,
  subScreen,
  onSelectCategory,
  onOpenSubScreen,
  onBack,
  onSelectCategoriesPage,
  onOpenNotifications,
  onDataChanged,
}: {
  organizationId: string;
  profile: OrgProfileData | null;
  unreadCount?: number;
  initialCategory?: string | null;
  subScreen: "products" | "capabilities" | null;
  onSelectCategory: (cat: BusinessCategoryName) => void;
  onOpenSubScreen: (cat: BusinessCategoryName, sub: "products" | "capabilities" | null) => void;
  onBack: () => void;
  onSelectCategoriesPage: () => void;
  onOpenNotifications: () => void;
  onDataChanged: () => Promise<void> | void;
}) {
  const [categories, setCategories] = useState<BusinessCategoryName[]>([]);
  const [active, setActive] = useState<BusinessCategoryName | "">("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadCategories = useCallback(async () => {
    if (!organizationId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const resp = await api.get<OrgProfileData>(
        `/organization-profile?organizationId=${encodeURIComponent(organizationId)}`
      );
      const names = (resp?.supplierProfile?.businessCategories || [])
        .map((c) => c.category as BusinessCategoryName)
        .filter((name) => BUSINESS_CATEGORY_OPTIONS.some((opt) => opt.name === name));
      setCategories(names);
      setActive((curr) => {
        if (initialCategory && names.includes(initialCategory as BusinessCategoryName)) {
          return initialCategory as BusinessCategoryName;
        }
        if (curr && names.includes(curr)) return curr;
        return names[0] || "";
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to load selected categories.");
    } finally {
      setLoading(false);
    }
  }, [organizationId, initialCategory]);

  useEffect(() => {
    void loadCategories();
  }, [loadCategories, profile]);

  useEffect(() => {
    if (initialCategory && categories.includes(initialCategory as BusinessCategoryName)) {
      setActive(initialCategory as BusinessCategoryName);
    }
  }, [initialCategory, categories]);

  const activeCategory = (active || categories[0] || "") as BusinessCategoryName | "";

  if (subScreen === "products" && activeCategory) {
    return (
      <SupplierCategoryProductsPortfolio
        organizationId={organizationId}
        category={activeCategory}
        unreadCount={unreadCount}
        onBack={() => onOpenSubScreen(activeCategory, null)}
        onOpenNotifications={onOpenNotifications}
        onChanged={onDataChanged}
      />
    );
  }

  if (subScreen === "capabilities" && activeCategory) {
    return (
      <SupplierCategoryCapabilitiesDispatcher
        organizationId={organizationId}
        category={activeCategory}
        unreadCount={unreadCount}
        onBack={() => onOpenSubScreen(activeCategory, null)}
        onOpenNotifications={onOpenNotifications}
        onSaved={onDataChanged}
      />
    );
  }

  return (
    <div className="fixed inset-0 z-[35] flex flex-col bg-[#FDFCF8] md:hidden">
      <SupplierCategoryHeader
        unreadCount={unreadCount}
        onBack={onBack}
        onOpenNotifications={onOpenNotifications}
      />

      <div className="flex-1 overflow-y-auto px-4 py-3 pb-24 space-y-3">
        <div>
          <h1 className="text-[18px] font-semibold tracking-tight text-[#17181C]">
            Manufacturing Capabilities
          </h1>
          <p className="mt-1 text-[12.5px] leading-snug text-[#5C5852]">
            Add your category-wise products and production details.
          </p>
        </div>

        {error && (
          <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-3 text-[12px] font-semibold text-[#B91C1C]">
            {error}
          </div>
        )}

        {loading ? (
          <div className="space-y-3 pt-1">
            <div className="flex gap-2">
              {[1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="h-10 w-24 animate-pulse rounded-full border border-[#E9DCCB] bg-white"
                />
              ))}
            </div>
            {[1, 2].map((i) => (
              <div
                key={i}
                className="h-24 animate-pulse rounded-[17px] border border-[#E9DCCB] bg-white"
              />
            ))}
          </div>
        ) : !categories.length ? (
          <div className="flex flex-col items-center justify-center rounded-[18px] border border-[#E9DCCB] bg-white p-7 text-center space-y-2.5">
            <span className="material-symbols-outlined text-[36px] text-[#D68B0E]">category</span>
            <p className="text-[16px] font-black text-[#17181C]">
              No business categories selected
            </p>
            <p className="text-[12.5px] text-[#5C5852]">
              Select at least one business category to continue.
            </p>
            <button
              type="button"
              onClick={onSelectCategoriesPage}
              className="mt-1 rounded-xl bg-[#D68B0E] px-5 py-2.5 text-[13px] font-extrabold text-white"
            >
              Select Categories
            </button>
          </div>
        ) : (
          <>
            {/* Horizontal Category Tabs (Selected Categories Only) */}
            <div className="flex gap-2 overflow-x-auto py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {categories.map((cat) => {
                const isActive = activeCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => {
                      setActive(cat);
                      onSelectCategory(cat);
                    }}
                    className={`min-w-[88px] shrink-0 rounded-full border px-4 py-2.5 text-[13px] font-extrabold transition ${
                      isActive
                        ? "border-[#D68B0E] bg-[#D68B0E] text-white shadow-xs"
                        : "border-[#E9DCCB] bg-white text-[#3F3D39]"
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>

            {activeCategory && (
              <div className="space-y-3 pt-1">
                {/* Card 1: Products & Portfolio */}
                <button
                  type="button"
                  onClick={() => onOpenSubScreen(activeCategory, "products")}
                  className="flex min-h-[88px] w-full items-center gap-3 rounded-[16px] border border-[#E9DCCB] bg-white p-3 text-left shadow-[0_2px_6px_rgba(23,24,28,0.03)] active:opacity-85"
                >
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[12px] bg-[#FDF6EA] text-[#D68B0E]">
                    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" aria-hidden="true">
                      <path
                        d="M12 2.5L20 7V17L12 21.5L4 17V7L12 2.5ZM12 4.8L6.2 8.1L12 11.4L17.8 8.1L12 4.8ZM6 9.9V15.9L11 18.7V12.7L6 9.9ZM13 18.7L18 15.9V9.9L13 12.7V18.7Z"
                        fill="currentColor"
                      />
                    </svg>
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="text-[14px] font-semibold text-[#17181C]">
                      Products &amp; Portfolio
                    </p>
                    <p className="text-[12px] leading-[17px] text-[#5C5852]">
                      Showcase your {activeCategory.toLowerCase()} products, categories and previous work
                    </p>
                  </div>
                  <svg viewBox="0 0 24 24" className="h-[18px] w-[18px] shrink-0 text-[#5C5852]" fill="none" aria-hidden="true">
                    <path d="M10 6L8.59 7.41L13.17 12L8.59 16.59L10 18L16 12L10 6Z" fill="currentColor" />
                  </svg>
                </button>

                {/* Card 2: Manufacturing Capabilities */}
                <button
                  type="button"
                  onClick={() => onOpenSubScreen(activeCategory, "capabilities")}
                  className="flex min-h-[88px] w-full items-center gap-3 rounded-[16px] border border-[#E9DCCB] bg-white p-3 text-left shadow-[0_2px_6px_rgba(23,24,28,0.03)] active:opacity-85"
                >
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[12px] bg-[#FDF6EA] text-[#D68B0E]">
                    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" aria-hidden="true">
                      <path
                        d="M19.14 12.94C19.18 12.64 19.2 12.33 19.2 12C19.2 11.68 19.18 11.36 19.13 11.06L21.16 9.48C21.34 9.34 21.39 9.07 21.28 8.87L19.36 5.55C19.24 5.33 18.99 5.26 18.77 5.33L16.38 6.29C15.88 5.91 15.35 5.59 14.76 5.35L14.4 2.81C14.36 2.57 14.16 2.4 13.92 2.4H10.08C9.84 2.4 9.65 2.57 9.61 2.81L9.25 5.35C8.66 5.59 8.12 5.92 7.63 6.29L5.24 5.33C5.02 5.25 4.77 5.33 4.65 5.55L2.74 8.87C2.62 9.08 2.66 9.34 2.86 9.48L4.89 11.06C4.84 11.36 4.8 11.69 4.8 12C4.8 12.31 4.82 12.64 4.87 12.94L2.84 14.52C2.66 14.66 2.61 14.93 2.72 15.13L4.64 18.45C4.76 18.67 5.01 18.74 5.23 18.67L7.62 17.71C8.12 18.09 8.65 18.41 9.24 18.65L9.6 21.19C9.65 21.43 9.84 21.6 10.08 21.6H13.92C14.16 21.6 14.36 21.43 14.39 21.19L14.75 18.65C15.34 18.41 15.88 18.09 16.37 17.71L18.76 18.67C18.98 18.75 19.23 18.67 19.35 18.45L21.27 15.13C21.39 14.91 21.34 14.66 21.15 14.52L19.14 12.94ZM12 15.6C10.02 15.6 8.4 13.98 8.4 12C8.4 10.02 10.02 8.4 12 8.4C13.98 8.4 15.6 10.02 15.6 12C15.6 13.98 13.98 15.6 12 15.6Z"
                        fill="currentColor"
                      />
                    </svg>
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="text-[14px] font-semibold text-[#17181C]">
                      Manufacturing Capabilities
                    </p>
                    <p className="text-[12px] leading-[17px] text-[#5C5852]">
                      Manage {activeCategory.toLowerCase()} capacity, MOQ, services and production details
                    </p>
                  </div>
                  <svg viewBox="0 0 24 24" className="h-[18px] w-[18px] shrink-0 text-[#5C5852]" fill="none" aria-hidden="true">
                    <path d="M10 6L8.59 7.41L13.17 12L8.59 16.59L10 18L16 12L10 6Z" fill="currentColor" />
                  </svg>
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
