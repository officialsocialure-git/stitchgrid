"use client";

import React, { useCallback, useEffect, useState } from "react";
import { api } from "@/services/api";
import {
  CapabilityChipCard,
  CapabilityMachineChecklist,
  CapabilityWorkforceList,
  GoldenCheckboxIcon,
  SupplierCategoryHeader,
} from "./SupplierCategorySharedUi";
import {
  BusinessCategoryName,
  CapabilityMachineItem,
  createEmptyFabricCapabilities,
  createEmptyTrimsCapabilities,
  FABRIC_CAP_CERTS,
  FABRIC_CAP_CUSTOM,
  FABRIC_CAP_EXPERTISE,
  FABRIC_CAP_MACHINES,
  FABRIC_CAP_PROCESSES,
  FABRIC_CAP_QUALITY,
  FABRIC_CAP_ROLES,
  FabricCapabilityData,
  fileToDataUrl,
  GARMENT_CAP_FABRICS,
  GARMENT_CAP_MACHINERY,
  GARMENT_CAP_PRODUCT_CATEGORIES,
  GARMENT_CAP_SERVICES,
  GARMENT_CAP_WORKFORCE_ROLES,
  GarmentWorkforceResource,
  resolveCatalogMediaUrl,
  TRIMS_CAP_CERTS,
  TRIMS_CAP_CUSTOM,
  TRIMS_CAP_EXPERTISE,
  TRIMS_CAP_MACHINES,
  TRIMS_CAP_PROCESSES,
  TRIMS_CAP_QUALITY,
  TRIMS_CAP_ROLES,
  TrimsCapabilityData,
} from "./supplierBusinessCategoriesTypes";

type CapProfileResponse = {
  supplierProfile?: {
    yearsInBusiness?: number | null;
    productionCapacity?: number | null;
    minimumOrderQuantity?: number | null;
    fabricMinimumOrderQuantity?: number | null;
    sampleDevelopment?: boolean;
    machineryEquipment?: CapabilityMachineItem[] | null;
    categories?: { category: string; imageUrl?: string | null }[];
    capabilities?: { id: string; capabilityGroup: string; value: string }[];
    workforceResources?: GarmentWorkforceResource[];
    fabricManufacturingCapabilities?: FabricCapabilityData | null;
    trimManufacturingCapabilities?: TrimsCapabilityData | null;
  } | null;
};

const parseIntOrNull = (val: string) =>
  val.trim() && Number.isSafeInteger(Number(val)) && Number(val) >= 0 ? Number(val) : null;

/* -------------------------------------------------------------------------- */
/* Garments & Sampling Manufacturing Capabilities                             */
/* -------------------------------------------------------------------------- */
export function SupplierGarmentSamplingCapabilitiesView({
  organizationId,
  category,
  unreadCount = 0,
  onBack,
  onOpenNotifications,
  onSaved,
}: {
  organizationId: string;
  category: "Garments" | "Sampling";
  unreadCount?: number;
  onBack: () => void;
  onOpenNotifications: () => void;
  onSaved?: () => Promise<void> | void;
}) {
  const [categories, setCategories] = useState<string[]>([]);
  const [categoryImages, setCategoryImages] = useState<Record<string, string>>({});
  const [uploadingCategory, setUploadingCategory] = useState("");
  const [imagePromptCategory, setImagePromptCategory] = useState<string | null>(null);
  const [capacity, setCapacity] = useState("");
  const [moq, setMoq] = useState("");
  const [fabricMoq, setFabricMoq] = useState("");
  const [years, setYears] = useState("");
  const [sampleDevelopment, setSampleDevelopment] = useState(
    category === "Sampling"
  );
  const [fabrics, setFabrics] = useState<string[]>([]);
  const [services, setServices] = useState<string[]>([]);
  const [workforce, setWorkforce] = useState<GarmentWorkforceResource[]>(
    GARMENT_CAP_WORKFORCE_ROLES.map((resource) => ({
      resource,
      availability: "NOT_AVAILABLE",
      headcount: null,
    }))
  );
  const [machinery, setMachinery] = useState<CapabilityMachineItem[]>(
    GARMENT_CAP_MACHINERY.map((equipment) => ({ equipment, available: false, quantity: null }))
  );
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const load = useCallback(async () => {
    if (!organizationId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const data = await api.get<CapProfileResponse>(
        `/organization-profile?organizationId=${encodeURIComponent(organizationId)}`
      );
      const profile = data.supplierProfile;
      setCategories((profile?.categories || []).map((c) => c.category));
      setCategoryImages(
        Object.fromEntries(
          (profile?.categories || [])
            .filter((c) => c.imageUrl)
            .map((c) => [c.category, c.imageUrl as string])
        )
      );
      setCapacity(
        profile?.productionCapacity == null ? "" : String(profile.productionCapacity)
      );
      setMoq(
        profile?.minimumOrderQuantity == null ? "" : String(profile.minimumOrderQuantity)
      );
      setFabricMoq(
        profile?.fabricMinimumOrderQuantity == null
          ? ""
          : String(profile.fabricMinimumOrderQuantity)
      );
      setYears(profile?.yearsInBusiness == null ? "" : String(profile.yearsInBusiness));
      setSampleDevelopment(
        profile?.sampleDevelopment != null
          ? Boolean(profile.sampleDevelopment)
          : category === "Sampling"
      );

      const savedMachinery = profile?.machineryEquipment || [];
      setMachinery(
        GARMENT_CAP_MACHINERY.map((equipment) => {
          const saved = savedMachinery.find((m) => m.equipment === equipment);
          return saved
            ? { equipment, available: Boolean(saved.available), quantity: saved.quantity ?? null }
            : { equipment, available: false, quantity: null };
        })
      );

      const tags = profile?.capabilities || [];
      setFabrics(tags.filter((t) => t.capabilityGroup === "FABRIC").map((t) => t.value));
      setServices(tags.filter((t) => t.capabilityGroup === "SERVICE").map((t) => t.value));

      const savedWorkforce = profile?.workforceResources || [];
      setWorkforce(
        GARMENT_CAP_WORKFORCE_ROLES.map((resource) => {
          const saved = savedWorkforce.find((w) => w.resource === resource);
          return saved
            ? {
                resource,
                availability: saved.availability,
                headcount: saved.headcount ?? null,
              }
            : { resource, availability: "NOT_AVAILABLE", headcount: null };
        })
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to load manufacturing capabilities.");
    } finally {
      setLoading(false);
    }
  }, [organizationId, category]);

  useEffect(() => {
    void load();
  }, [load]);

  const removeCategory = (cat: string) => {
    setCategories((curr) => curr.filter((x) => x !== cat));
    setCategoryImages((curr) => {
      const next = { ...curr };
      delete next[cat];
      return next;
    });
    if (imagePromptCategory === cat) setImagePromptCategory(null);
  };

  const handleUploadCategoryImage = async (cat: string, file: File) => {
    setUploadingCategory(cat);
    setError("");
    try {
      const dataUrl = await fileToDataUrl(file);
      const uploaded = await api.post<{ url: string }>("/upload", {
        filename: file.name || `capability-${Date.now()}.jpg`,
        data: dataUrl,
        label: `CAPABILITY_${cat.toUpperCase().replace(/[^A-Z0-9]+/g, "_")}`,
      });
      if (!uploaded?.url) throw new Error("Upload did not return a file URL.");
      const savedUrl = resolveCatalogMediaUrl(uploaded.url);
      const nextImages = { ...categoryImages, [cat]: savedUrl };
      setCategoryImages(nextImages);

      const nextCategories = categories.includes(cat) ? categories : [...categories, cat];
      if (!categories.includes(cat)) setCategories(nextCategories);

      await api.put("/organization-profile", {
        organizationId,
        categories: nextCategories,
        categoryImages: nextCategories
          .filter((item) => nextImages[item])
          .map((item) => ({ category: item, imageUrl: nextImages[item] })),
      });
      setImagePromptCategory(null);
      setSuccess(`Image saved for ${cat}.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to upload category image.");
    } finally {
      setUploadingCategory("");
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSuccess("");

    if (!organizationId) return setError("Session expired. Please sign in again.");
    if (!categories.length) return setError("Choose at least one product category you manufacture.");
    if (!capacity.trim() || !Number.isSafeInteger(Number(capacity)) || Number(capacity) < 1) {
      return setError("Enter a valid monthly production capacity in pieces (minimum 1).");
    }
    if (moq.trim() && (!Number.isSafeInteger(Number(moq)) || Number(moq) < 1)) {
      return setError("Enter a valid pieces MOQ.");
    }
    if (fabricMoq.trim() && (!Number.isSafeInteger(Number(fabricMoq)) || Number(fabricMoq) < 1)) {
      return setError("Enter a valid Fabric MOQ in meters.");
    }
    if (
      !years.trim() ||
      !Number.isInteger(Number(years)) ||
      Number(years) < 0 ||
      Number(years) > 150
    ) {
      return setError("Enter years in business from 0 to 150.");
    }
    const invalidMachine = machinery.find((m) => m.available && m.quantity != null && m.quantity < 1);
    if (invalidMachine) {
      return setError(`Enter a positive quantity for ${invalidMachine.equipment}.`);
    }

    setSaving(true);
    try {
      await api.put("/organization-profile", {
        organizationId,
        categories,
        categoryImages: categories
          .filter((c) => categoryImages[c])
          .map((c) => ({ category: c, imageUrl: resolveCatalogMediaUrl(categoryImages[c]) })),
        productionCapacity: Number(capacity),
        minimumOrderQuantity: moq.trim() ? Number(moq) : null,
        fabricMinimumOrderQuantity: fabricMoq.trim() ? Number(fabricMoq) : null,
        yearsInBusiness: Number(years),
        sampleDevelopment,
        fabricExpertise: fabrics,
        additionalCapabilities: services,
        workforceResources: workforce,
        machineryEquipment: machinery,
      });
      setSuccess("Your manufacturing capabilities have been updated.");
      await load();
      if (onSaved) await onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to save manufacturing capabilities.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[35] flex flex-col bg-[#FDFCF8] md:hidden">
      <SupplierCategoryHeader
        title={`${category} Capabilities`}
        unreadCount={unreadCount}
        onBack={onBack}
        onOpenNotifications={onOpenNotifications}
      />

      <form onSubmit={handleSave} className="flex-1 overflow-y-auto px-3.5 py-4 pb-24 space-y-3.5">
        <div>
          <h1 className="text-[21px] font-black text-[#17181C]">Manufacturing Capabilities</h1>
          <p className="mt-1 text-[12.5px] leading-relaxed text-[#5C5852]">
            {category === "Sampling"
              ? "Showcase your sampling turnaround, pattern capabilities, fabric expertise and factory readiness."
              : "Showcase your manufacturing capabilities, production capacity, and fabric expertise to attract more buyers."}
          </p>
        </div>

        {error && (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-3 text-[12px] font-semibold text-[#B91C1C]">
            <span>{error}</span>
            <button type="button" onClick={() => void load()} className="underline font-bold">
              Retry
            </button>
          </div>
        )}
        {success && (
          <div className="rounded-xl border border-[#A7F3D0] bg-[#E8F6EF] p-3 text-[12px] font-bold text-[#008F55]">
            {success}
          </div>
        )}

        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-32 animate-pulse rounded-2xl border border-[#E9DCCB] bg-white" />
            ))}
          </div>
        ) : (
          <>
            {/* Product Categories Selector */}
            <div className="rounded-[17px] border border-[#E9DCCB] bg-white p-3.5 space-y-2.5 shadow-[0_2px_6px_rgba(23,24,28,0.03)]">
              <div className="flex items-start gap-2.5">
                <span className="material-symbols-outlined text-[24px] text-[#D68B0E]">checkroom</span>
                <div>
                  <h3 className="text-[14px] font-black text-[#17181C]">
                    Product Categories <span className="text-[#D92D20]">*</span>
                  </h3>
                  <p className="text-[11px] text-[#5C5852]">
                    Choose the products you manufacture. Selected categories will appear below.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {GARMENT_CAP_PRODUCT_CATEGORIES.filter((c) => !categories.includes(c)).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => {
                      setCategories((curr) => (curr.includes(cat) ? curr : [...curr, cat]));
                      setImagePromptCategory(cat);
                    }}
                    className="flex min-h-[70px] flex-col items-center justify-center gap-1.5 rounded-[12px] border border-[#E9DCCB] bg-white p-2 text-center active:border-[#D68B0E] active:bg-[#FDF6EA]"
                  >
                    <GoldenCheckboxIcon checked={false} />
                    <span className="text-[10.5px] font-bold leading-tight text-[#17181C]">
                      {cat}
                    </span>
                  </button>
                ))}
              </div>
              {!GARMENT_CAP_PRODUCT_CATEGORIES.some((c) => !categories.includes(c)) && (
                <p className="text-[11px] text-[#5C5852]">All product categories selected.</p>
              )}
            </div>

            {/* Selected Categories Image Grid */}
            <div className="rounded-[17px] border border-[#E9DCCB] bg-white p-3.5 space-y-2.5 shadow-[0_2px_6px_rgba(23,24,28,0.03)]">
              <div className="flex items-start gap-2.5">
                <span className="material-symbols-outlined text-[24px] text-[#D68B0E]">photo_library</span>
                <div>
                  <h3 className="text-[14px] font-black text-[#17181C]">Selected Categories</h3>
                  <p className="text-[11px] text-[#5C5852]">
                    Upload a representative image for each selected category. Buyers see these on your public profile.
                  </p>
                </div>
              </div>

              {categories.length ? (
                <div className="grid grid-cols-3 gap-2">
                  {categories.map((cat) => (
                    <div
                      key={cat}
                      className="relative flex flex-col gap-1.5 rounded-[11px] border border-[#E9DCCB] bg-white p-1.5 pt-6"
                    >
                      <button
                        type="button"
                        aria-label={`Remove ${cat}`}
                        onClick={() => removeCategory(cat)}
                        className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-white text-[#8F877D]"
                      >
                        <span className="material-symbols-outlined text-[16px]">cancel</span>
                      </button>

                      <div className="flex aspect-[1.15] w-full items-center justify-center overflow-hidden rounded-[7px] bg-[#FDFCF8]">
                        {categoryImages[cat] ? (
                          <img
                            src={resolveCatalogMediaUrl(categoryImages[cat])}
                            alt={cat}
                            className="h-full w-full object-contain"
                          />
                        ) : (
                          <span className="material-symbols-outlined text-[22px] text-[#D68B0E]">
                            add_photo_alternate
                          </span>
                        )}
                      </div>

                      <p className="truncate text-center text-[10px] font-extrabold text-[#17181C]">
                        {cat}
                      </p>

                      <button
                        type="button"
                        disabled={!!uploadingCategory}
                        onClick={() => setImagePromptCategory(cat)}
                        className="flex min-h-[28px] items-center justify-center gap-1 rounded-[7px] bg-[#FDF6EA] px-1 text-[9.5px] font-extrabold text-[#D68B0E]"
                      >
                        {uploadingCategory === cat
                          ? "Uploading..."
                          : categoryImages[cat]
                            ? "Change Image"
                            : "Upload Image"}
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-[11px] text-[#5C5852]">
                  No categories selected yet. Select a product category above to add its image here.
                </p>
              )}
            </div>

            {/* 2x2 Production / MOQ / Years / Sample Development Cards */}
            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-[17px] border border-[#E9DCCB] bg-white p-3 space-y-2">
                <div className="flex items-start gap-2">
                  <span className="material-symbols-outlined text-[22px] text-[#D68B0E]">factory</span>
                  <div>
                    <h4 className="text-[12.5px] font-black text-[#17181C] leading-tight">
                      Production Capacity
                    </h4>
                    <p className="text-[10px] text-[#5C5852]">Maximum per month</p>
                  </div>
                </div>
                <div className="flex h-10 items-center rounded-[10px] border border-[#E9DCCB] px-2">
                  <input
                    type="number"
                    min="1"
                    value={capacity}
                    onChange={(e) => setCapacity(e.target.value.replace(/[^0-9]/g, ""))}
                    placeholder="100000"
                    className="w-full min-w-0 bg-transparent text-[13px] font-bold text-[#17181C] outline-none"
                  />
                  <span className="shrink-0 text-[10px] text-[#5C5852]">pcs / mo</span>
                </div>
              </div>

              <div className="rounded-[17px] border border-[#E9DCCB] bg-white p-3 space-y-2">
                <div className="flex items-start gap-2">
                  <span className="material-symbols-outlined text-[22px] text-[#D68B0E]">inventory_2</span>
                  <div>
                    <h4 className="text-[12.5px] font-black text-[#17181C] leading-tight">
                      Minimum Order Quantity
                    </h4>
                    <p className="text-[10px] text-[#5C5852]">Smallest order</p>
                  </div>
                </div>
                <div className="flex h-9 items-center rounded-[9px] border border-[#E9DCCB] px-2">
                  <input
                    type="number"
                    min="1"
                    value={moq}
                    onChange={(e) => setMoq(e.target.value.replace(/[^0-9]/g, ""))}
                    placeholder="Optional"
                    className="w-full min-w-0 bg-transparent text-[12.5px] font-bold text-[#17181C] outline-none"
                  />
                  <span className="shrink-0 text-[10px] text-[#5C5852]">pcs</span>
                </div>
                <div className="flex h-9 items-center rounded-[9px] border border-[#E9DCCB] px-2">
                  <input
                    type="number"
                    min="1"
                    value={fabricMoq}
                    onChange={(e) => setFabricMoq(e.target.value.replace(/[^0-9]/g, ""))}
                    placeholder="Fabric MOQ"
                    className="w-full min-w-0 bg-transparent text-[12px] font-bold text-[#17181C] outline-none"
                  />
                  <span className="shrink-0 text-[10px] text-[#5C5852]">meters</span>
                </div>
              </div>

              <div className="rounded-[17px] border border-[#E9DCCB] bg-white p-3 space-y-2">
                <div className="flex items-start gap-2">
                  <span className="material-symbols-outlined text-[22px] text-[#D68B0E]">event_available</span>
                  <div>
                    <h4 className="text-[12.5px] font-black text-[#17181C] leading-tight">
                      Years in Business
                    </h4>
                    <p className="text-[10px] text-[#5C5852]">Experience</p>
                  </div>
                </div>
                <div className="flex h-10 items-center rounded-[10px] border border-[#E9DCCB] px-2">
                  <input
                    type="number"
                    min="0"
                    max="150"
                    value={years}
                    onChange={(e) => setYears(e.target.value.replace(/[^0-9]/g, ""))}
                    placeholder="e.g. 5"
                    className="w-full min-w-0 bg-transparent text-[13px] font-bold text-[#17181C] outline-none"
                  />
                  <span className="shrink-0 text-[10px] text-[#5C5852]">years</span>
                </div>
              </div>

              <div className="rounded-[17px] border border-[#E9DCCB] bg-white p-3 space-y-2">
                <div className="flex items-start gap-2">
                  <span className="material-symbols-outlined text-[22px] text-[#D68B0E]">science</span>
                  <div>
                    <h4 className="text-[12.5px] font-black text-[#17181C] leading-tight">
                      Sample Development
                    </h4>
                    <p className="text-[10px] text-[#5C5852]">Provide samples?</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSampleDevelopment((v) => !v)}
                  className="flex items-center gap-2.5 pt-1"
                >
                  <span
                    className={`flex h-6 w-11 items-center rounded-full p-0.5 transition ${
                      sampleDevelopment ? "bg-[#D68B0E] justify-end" : "bg-[#E9DCCB] justify-start"
                    }`}
                  >
                    <span className="h-5 w-5 rounded-full bg-white shadow" />
                  </span>
                  <span className="text-[13px] font-bold text-[#17181C]">
                    {sampleDevelopment ? "Yes" : "No"}
                  </span>
                </button>
              </div>
            </div>

            <CapabilityChipCard
              title="Fabric Expertise"
              options={GARMENT_CAP_FABRICS}
              selected={fabrics}
              onToggle={(val) =>
                setFabrics((curr) => (curr.includes(val) ? curr.filter((x) => x !== val) : [...curr, val]))
              }
            />

            <CapabilityChipCard
              title="Additional Capabilities"
              options={GARMENT_CAP_SERVICES}
              selected={services}
              onToggle={(val) =>
                setServices((curr) =>
                  curr.includes(val) ? curr.filter((x) => x !== val) : [...curr, val]
                )
              }
            />

            <CapabilityWorkforceList
              title="Manufacturing Resources & Workforce"
              subtitle="Tell buyers which skilled teams are available in your factory or through partners."
              teams={workforce.map((w) => ({
                role: w.resource,
                availability: w.availability,
                headcount: w.headcount,
              }))}
              onChangeAvailability={(role, availability) =>
                setWorkforce((curr) =>
                  curr.map((w) =>
                    w.resource === role
                      ? {
                          ...w,
                          availability,
                          headcount: availability === "NOT_AVAILABLE" ? null : w.headcount,
                        }
                      : w
                  )
                )
              }
              onChangeHeadcount={(role, val) =>
                setWorkforce((curr) =>
                  curr.map((w) =>
                    w.resource === role ? { ...w, headcount: parseIntOrNull(val) } : w
                  )
                )
              }
            />

            <CapabilityMachineChecklist
              title="Machinery & Equipment"
              subtitle="Select the machines available in your factory and enter quantity where applicable."
              machines={machinery}
              onToggle={(equipment) =>
                setMachinery((curr) =>
                  curr.map((m) =>
                    m.equipment === equipment
                      ? { ...m, available: !m.available, quantity: !m.available ? m.quantity : null }
                      : m
                  )
                )
              }
              onChangeQuantity={(equipment, val) =>
                setMachinery((curr) =>
                  curr.map((m) =>
                    m.equipment === equipment ? { ...m, quantity: parseIntOrNull(val) } : m
                  )
                )
              }
            />

            <button
              type="submit"
              disabled={saving}
              className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl bg-[#D68B0E] text-[14.5px] font-black text-white shadow-sm disabled:opacity-60"
            >
              <span className="material-symbols-outlined text-[20px]">save</span>
              <span>{saving ? "Saving Changes..." : "Save Changes"}</span>
            </button>
          </>
        )}
      </form>

      {/* Category Representative Image Prompt Modal */}
      {imagePromptCategory && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/50 p-5 md:hidden"
          onClick={() => !uploadingCategory && setImagePromptCategory(null)}
        >
          <div
            className="w-full max-w-[350px] rounded-2xl border border-[#E9DCCB] bg-white p-5 text-center space-y-3 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#FDF6EA] text-[#D68B0E]">
              <span className="material-symbols-outlined text-[28px]">add_photo_alternate</span>
            </div>
            <h3 className="text-[17px] font-black text-[#17181C]">
              {categoryImages[imagePromptCategory] ? "Change Category Image" : "Add Category Image"}
            </h3>
            <p className="text-[12px] text-[#5C5852]">
              Upload a representative photo for{" "}
              <strong className="text-[#17181C]">{imagePromptCategory}</strong>. Buyers will see it on
              your supplier profile.
            </p>
            {categoryImages[imagePromptCategory] && (
              <img
                src={resolveCatalogMediaUrl(categoryImages[imagePromptCategory])}
                alt={imagePromptCategory}
                className="mx-auto h-28 w-40 rounded-xl border border-[#E9DCCB] bg-[#FDFCF8] object-contain"
              />
            )}
            <label className="flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#D68B0E] text-[13px] font-extrabold text-white">
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                disabled={!!uploadingCategory}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file && imagePromptCategory) {
                    void handleUploadCategoryImage(imagePromptCategory, file);
                  }
                  e.target.value = "";
                }}
              />
              <span className="material-symbols-outlined text-[18px]">cloud_upload</span>
              <span>
                {uploadingCategory === imagePromptCategory
                  ? "Uploading..."
                  : categoryImages[imagePromptCategory]
                    ? "Choose New Image"
                    : "Upload Image"}
              </span>
            </label>
            <button
              type="button"
              disabled={!!uploadingCategory}
              onClick={() => setImagePromptCategory(null)}
              className="block w-full py-2 text-[12px] font-bold text-[#5C5852]"
            >
              {categoryImages[imagePromptCategory] ? "Keep Current Image" : "Skip for Now"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Fabrics Manufacturing Capabilities                                         */
/* -------------------------------------------------------------------------- */
export function SupplierFabricsCapabilitiesView({
  organizationId,
  unreadCount = 0,
  onBack,
  onOpenNotifications,
  onSaved,
}: {
  organizationId: string;
  unreadCount?: number;
  onBack: () => void;
  onOpenNotifications: () => void;
  onSaved?: () => Promise<void> | void;
}) {
  const [data, setData] = useState<FabricCapabilityData>(createEmptyFabricCapabilities);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const load = useCallback(async () => {
    if (!organizationId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const resp = await api.get<CapProfileResponse>(
        `/organization-profile?organizationId=${encodeURIComponent(organizationId)}`
      );
      const saved = resp.supplierProfile?.fabricManufacturingCapabilities;
      if (saved) {
        const empty = createEmptyFabricCapabilities();
        setData({
          ...empty,
          ...saved,
          production: { ...empty.production, ...saved.production },
          factory: { ...empty.factory, ...saved.factory },
          machinery: FABRIC_CAP_MACHINES.map(
            (e) => saved.machinery?.find((x) => x.equipment === e) || { equipment: e, available: false, quantity: null }
          ),
          workforce: FABRIC_CAP_ROLES.map(
            (role) =>
              saved.workforce?.find((x) => x.role === role) || {
                role,
                availability: "NOT_AVAILABLE",
                headcount: null,
              }
          ),
        });
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to load fabric capabilities.");
    } finally {
      setLoading(false);
    }
  }, [organizationId]);

  useEffect(() => {
    void load();
  }, [load]);

  const toggle = (
    key: "expertise" | "processes" | "quality" | "certifications" | "customization",
    val: string
  ) => {
    setData((prev) => ({
      ...prev,
      [key]: prev[key].includes(val) ? prev[key].filter((x) => x !== val) : [...prev[key], val],
    }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSuccess("");
    if (
      data.production.maximumOrderQuantity != null &&
      data.production.minimumOrderQuantity != null &&
      data.production.maximumOrderQuantity < data.production.minimumOrderQuantity
    ) {
      return setError("Maximum order quantity cannot be less than minimum order quantity.");
    }
    const invalidMachine = data.machinery.find(
      (m) => m.available && m.quantity != null && m.quantity < 1
    );
    if (invalidMachine) {
      return setError(`Enter a quantity greater than zero for ${invalidMachine.equipment}.`);
    }

    setSaving(true);
    try {
      await api.put("/organization-profile", {
        organizationId,
        fabricManufacturingCapabilities: data,
      });
      setSuccess("Fabric manufacturing capabilities updated.");
      await load();
      if (onSaved) await onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to save fabric capabilities.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[35] flex flex-col bg-[#FDFCF8] md:hidden">
      <SupplierCategoryHeader
        title="Fabric Capabilities"
        unreadCount={unreadCount}
        onBack={onBack}
        onOpenNotifications={onOpenNotifications}
      />

      <form onSubmit={handleSave} className="flex-1 overflow-y-auto px-3.5 py-4 pb-24 space-y-3">
        <div>
          <h1 className="text-[21px] font-black text-[#17181C]">Fabric Manufacturing Capabilities</h1>
          <p className="mt-1 text-[12.5px] text-[#5C5852]">
            Show buyers what your factory can manufacture and process.
          </p>
        </div>

        {error && (
          <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-3 text-[12px] font-semibold text-[#B91C1C]">
            {error}
          </div>
        )}
        {success && (
          <div className="rounded-xl border border-[#A7F3D0] bg-[#E8F6EF] p-3 text-[12px] font-bold text-[#008F55]">
            {success}
          </div>
        )}

        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-32 animate-pulse rounded-2xl border border-[#E9DCCB] bg-white" />
            ))}
          </div>
        ) : (
          <>
            <CapabilityChipCard
              title="1. Fabric Manufacturing Expertise"
              options={FABRIC_CAP_EXPERTISE}
              selected={data.expertise}
              onToggle={(v) => toggle("expertise", v)}
            />
            <CapabilityChipCard
              title="2. Manufacturing Processes"
              options={FABRIC_CAP_PROCESSES}
              selected={data.processes}
              onToggle={(v) => toggle("processes", v)}
            />

            {/* 3. Production Capacity */}
            <div className="rounded-[15px] border border-[#E9DCCB] bg-white p-3.5 space-y-2.5 shadow-[0_2px_6px_rgba(23,24,28,0.03)]">
              <h3 className="text-[14.5px] font-extrabold text-[#17181C]">3. Production Capacity</h3>
              <div className="flex gap-2">
                {(["METERS", "KG"] as const).map((unit) => {
                  const active = data.production.capacityUnit === unit;
                  return (
                    <button
                      key={unit}
                      type="button"
                      onClick={() =>
                        setData((d) => ({
                          ...d,
                          production: { ...d.production, capacityUnit: unit },
                        }))
                      }
                      className={`rounded-[9px] border px-3.5 py-2 text-[11.5px] font-bold ${
                        active
                          ? "border-[#D68B0E] bg-[#FDF6EA] text-[#D68B0E]"
                          : "border-[#E9DCCB] bg-white text-[#3F3D39]"
                      }`}
                    >
                      {unit}
                    </button>
                  );
                })}
              </div>

              {(
                [
                  ["Daily capacity", "dailyCapacity", data.production.capacityUnit],
                  ["Monthly capacity", "monthlyCapacity", data.production.capacityUnit],
                  ["Minimum order quantity", "minimumOrderQuantity", data.production.capacityUnit],
                  ["Maximum order quantity", "maximumOrderQuantity", data.production.capacityUnit],
                  ["Bulk production lead time", "productionLeadTimeDays", "days"],
                  ["Sample development time", "sampleDevelopmentDays", "days"],
                ] as const
              ).map(([label, key, unit]) => (
                <div key={key}>
                  <label className="mb-1 block text-[11px] font-bold text-[#3F3D39]">
                    {label} ({unit})
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={data.production[key] == null ? "" : String(data.production[key])}
                    onChange={(e) =>
                      setData((d) => ({
                        ...d,
                        production: { ...d.production, [key]: parseIntOrNull(e.target.value) },
                      }))
                    }
                    placeholder="Optional"
                    className="h-10 w-full rounded-[9px] border border-[#E9DCCB] bg-white px-3 text-[13px] text-[#17181C] outline-none focus:border-[#D68B0E]"
                  />
                </div>
              ))}
            </div>

            <CapabilityMachineChecklist
              title="4. Machinery & Equipment"
              machines={data.machinery}
              onToggle={(equipment) =>
                setData((d) => ({
                  ...d,
                  machinery: d.machinery.map((m) =>
                    m.equipment === equipment
                      ? { ...m, available: !m.available, quantity: !m.available ? m.quantity : null }
                      : m
                  ),
                }))
              }
              onChangeQuantity={(equipment, val) =>
                setData((d) => ({
                  ...d,
                  machinery: d.machinery.map((m) =>
                    m.equipment === equipment ? { ...m, quantity: parseIntOrNull(val) } : m
                  ),
                }))
              }
            />

            <CapabilityChipCard
              title="5. Quality Control & Testing"
              options={FABRIC_CAP_QUALITY}
              selected={data.quality}
              onToggle={(v) => toggle("quality", v)}
            />
            <CapabilityChipCard
              title="Certifications"
              options={FABRIC_CAP_CERTS}
              selected={data.certifications}
              onToggle={(v) => toggle("certifications", v)}
            />
            <CapabilityChipCard
              title="6. Customization Capabilities"
              options={FABRIC_CAP_CUSTOM}
              selected={data.customization}
              onToggle={(v) => toggle("customization", v)}
            />

            <CapabilityWorkforceList
              title="7. Workforce & Team Availability"
              teams={data.workforce}
              onChangeAvailability={(role, availability) =>
                setData((d) => ({
                  ...d,
                  workforce: d.workforce.map((w) =>
                    w.role === role
                      ? {
                          ...w,
                          availability,
                          headcount: availability === "NOT_AVAILABLE" ? null : w.headcount,
                        }
                      : w
                  ),
                }))
              }
              onChangeHeadcount={(role, val) =>
                setData((d) => ({
                  ...d,
                  workforce: d.workforce.map((w) =>
                    w.role === role ? { ...w, headcount: parseIntOrNull(val) } : w
                  ),
                }))
              }
            />

            {/* 8. Factory Information */}
            <div className="rounded-[15px] border border-[#E9DCCB] bg-white p-3.5 space-y-2.5 shadow-[0_2px_6px_rgba(23,24,28,0.03)]">
              <h3 className="text-[14.5px] font-extrabold text-[#17181C]">8. Factory Information</h3>
              {(
                [
                  ["Factory area (sq. ft.)", "areaSqFt"],
                  ["Production lines", "productionLines"],
                  ["Total employees", "employees"],
                  ["Manufacturing experience (years)", "experienceYears"],
                ] as const
              ).map(([label, key]) => (
                <div key={key}>
                  <label className="mb-1 block text-[11px] font-bold text-[#3F3D39]">{label}</label>
                  <input
                    type="number"
                    min="0"
                    value={data.factory[key] == null ? "" : String(data.factory[key])}
                    onChange={(e) =>
                      setData((d) => ({
                        ...d,
                        factory: { ...d.factory, [key]: parseIntOrNull(e.target.value) },
                      }))
                    }
                    placeholder="Optional"
                    className="h-10 w-full rounded-[9px] border border-[#E9DCCB] bg-white px-3 text-[13px] text-[#17181C] outline-none focus:border-[#D68B0E]"
                  />
                </div>
              ))}
            </div>

            <button
              type="submit"
              disabled={saving}
              className="flex min-h-[50px] w-full items-center justify-center rounded-xl bg-[#D68B0E] text-[14.5px] font-black text-white shadow-sm disabled:opacity-60"
            >
              {saving ? "Saving..." : "Save Manufacturing Capabilities"}
            </button>
          </>
        )}
      </form>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Trims Manufacturing Capabilities                                           */
/* -------------------------------------------------------------------------- */
export function SupplierTrimsCapabilitiesView({
  organizationId,
  unreadCount = 0,
  onBack,
  onOpenNotifications,
  onSaved,
}: {
  organizationId: string;
  unreadCount?: number;
  onBack: () => void;
  onOpenNotifications: () => void;
  onSaved?: () => Promise<void> | void;
}) {
  const [data, setData] = useState<TrimsCapabilityData>(createEmptyTrimsCapabilities);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const load = useCallback(async () => {
    if (!organizationId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const resp = await api.get<CapProfileResponse>(
        `/organization-profile?organizationId=${encodeURIComponent(organizationId)}`
      );
      const saved = resp.supplierProfile?.trimManufacturingCapabilities;
      if (saved) {
        const empty = createEmptyTrimsCapabilities();
        setData({
          ...empty,
          ...saved,
          production: { ...empty.production, ...saved.production },
          factory: { ...empty.factory, ...saved.factory },
          machinery: TRIMS_CAP_MACHINES.map(
            (e) => saved.machinery?.find((x) => x.equipment === e) || { equipment: e, available: false, quantity: null }
          ),
          workforce: TRIMS_CAP_ROLES.map(
            (role) =>
              saved.workforce?.find((x) => x.role === role) || {
                role,
                availability: "NOT_AVAILABLE",
                headcount: null,
              }
          ),
        });
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to load Trims capabilities.");
    } finally {
      setLoading(false);
    }
  }, [organizationId]);

  useEffect(() => {
    void load();
  }, [load]);

  const toggle = (
    key: "expertise" | "processes" | "quality" | "certifications" | "customization",
    val: string
  ) => {
    setData((prev) => ({
      ...prev,
      [key]: prev[key].includes(val) ? prev[key].filter((x) => x !== val) : [...prev[key], val],
    }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSuccess("");
    if (
      data.production.maximumOrderQuantity != null &&
      data.production.minimumOrderQuantity != null &&
      data.production.maximumOrderQuantity < data.production.minimumOrderQuantity
    ) {
      return setError("Maximum MOQ cannot be less than minimum MOQ.");
    }
    const invalidMachine = data.machinery.find(
      (m) => m.available && m.quantity != null && m.quantity < 1
    );
    if (invalidMachine) {
      return setError(`Enter a quantity greater than zero for ${invalidMachine.equipment}.`);
    }

    setSaving(true);
    try {
      await api.put("/organization-profile", {
        organizationId,
        trimManufacturingCapabilities: data,
      });
      setSuccess("Trims manufacturing capabilities updated.");
      await load();
      if (onSaved) await onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to save Trims capabilities.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[35] flex flex-col bg-[#FDFCF8] md:hidden">
      <SupplierCategoryHeader
        title="Trims Capabilities"
        unreadCount={unreadCount}
        onBack={onBack}
        onOpenNotifications={onOpenNotifications}
      />

      <form onSubmit={handleSave} className="flex-1 overflow-y-auto px-3.5 py-4 pb-24 space-y-3">
        <div>
          <h1 className="text-[21px] font-black text-[#17181C]">Trims Manufacturing Capabilities</h1>
          <p className="mt-1 text-[12.5px] text-[#5C5852]">
            Show buyers your trims manufacturing expertise, production capacity, machinery and quality standards.
          </p>
        </div>

        {error && (
          <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-3 text-[12px] font-semibold text-[#B91C1C]">
            {error}
          </div>
        )}
        {success && (
          <div className="rounded-xl border border-[#A7F3D0] bg-[#E8F6EF] p-3 text-[12px] font-bold text-[#008F55]">
            {success}
          </div>
        )}

        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-32 animate-pulse rounded-2xl border border-[#E9DCCB] bg-white" />
            ))}
          </div>
        ) : (
          <>
            <CapabilityChipCard
              title="1. Trims Manufacturing Expertise"
              options={TRIMS_CAP_EXPERTISE}
              selected={data.expertise}
              onToggle={(v) => toggle("expertise", v)}
            />
            <CapabilityChipCard
              title="2. Manufacturing Processes"
              options={TRIMS_CAP_PROCESSES}
              selected={data.processes}
              onToggle={(v) => toggle("processes", v)}
            />

            {/* 3. Production Capacity */}
            <div className="rounded-[15px] border border-[#E9DCCB] bg-white p-3.5 space-y-2.5 shadow-[0_2px_6px_rgba(23,24,28,0.03)]">
              <h3 className="text-[14.5px] font-extrabold text-[#17181C]">3. Production Capacity</h3>
              <div className="flex gap-2">
                {(["PCS", "SETS", "METERS"] as const).map((unit) => {
                  const active = data.production.capacityUnit === unit;
                  return (
                    <button
                      key={unit}
                      type="button"
                      onClick={() =>
                        setData((d) => ({
                          ...d,
                          production: { ...d.production, capacityUnit: unit },
                        }))
                      }
                      className={`rounded-[9px] border px-3.5 py-2 text-[11.5px] font-bold ${
                        active
                          ? "border-[#D68B0E] bg-[#FDF6EA] text-[#D68B0E]"
                          : "border-[#E9DCCB] bg-white text-[#3F3D39]"
                      }`}
                    >
                      {unit}
                    </button>
                  );
                })}
              </div>

              {(
                [
                  ["Daily production capacity", "dailyCapacity", data.production.capacityUnit],
                  ["Monthly production capacity", "monthlyCapacity", data.production.capacityUnit],
                  ["Minimum order quantity", "minimumOrderQuantity", data.production.capacityUnit],
                  ["Maximum order quantity", "maximumOrderQuantity", data.production.capacityUnit],
                  ["Bulk production lead time", "productionLeadTimeDays", "days"],
                  ["Sample development time", "sampleDevelopmentDays", "days"],
                ] as const
              ).map(([label, key, unit]) => (
                <div key={key}>
                  <label className="mb-1 block text-[11px] font-bold text-[#3F3D39]">
                    {label} ({unit})
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={data.production[key] == null ? "" : String(data.production[key])}
                    onChange={(e) =>
                      setData((d) => ({
                        ...d,
                        production: { ...d.production, [key]: parseIntOrNull(e.target.value) },
                      }))
                    }
                    placeholder="Optional"
                    className="h-10 w-full rounded-[9px] border border-[#E9DCCB] bg-white px-3 text-[13px] text-[#17181C] outline-none focus:border-[#D68B0E]"
                  />
                </div>
              ))}
            </div>

            <CapabilityMachineChecklist
              title="4. Machinery & Equipment"
              subtitle="Select equipment available in your factory and enter quantity."
              machines={data.machinery}
              onToggle={(equipment) =>
                setData((d) => ({
                  ...d,
                  machinery: d.machinery.map((m) =>
                    m.equipment === equipment
                      ? { ...m, available: !m.available, quantity: !m.available ? m.quantity : null }
                      : m
                  ),
                }))
              }
              onChangeQuantity={(equipment, val) =>
                setData((d) => ({
                  ...d,
                  machinery: d.machinery.map((m) =>
                    m.equipment === equipment ? { ...m, quantity: parseIntOrNull(val) } : m
                  ),
                }))
              }
            />

            <CapabilityChipCard
              title="5. Quality Control & Testing"
              options={TRIMS_CAP_QUALITY}
              selected={data.quality}
              onToggle={(v) => toggle("quality", v)}
            />
            <CapabilityChipCard
              title="6. Certifications & Compliance"
              options={TRIMS_CAP_CERTS}
              selected={data.certifications}
              onToggle={(v) => toggle("certifications", v)}
            />
            <CapabilityChipCard
              title="7. Customization Capabilities"
              options={TRIMS_CAP_CUSTOM}
              selected={data.customization}
              onToggle={(v) => toggle("customization", v)}
            />

            <CapabilityWorkforceList
              title="8. Workforce & Team Availability"
              teams={data.workforce}
              onChangeAvailability={(role, availability) =>
                setData((d) => ({
                  ...d,
                  workforce: d.workforce.map((w) =>
                    w.role === role
                      ? {
                          ...w,
                          availability,
                          headcount: availability === "NOT_AVAILABLE" ? null : w.headcount,
                        }
                      : w
                  ),
                }))
              }
              onChangeHeadcount={(role, val) =>
                setData((d) => ({
                  ...d,
                  workforce: d.workforce.map((w) =>
                    w.role === role ? { ...w, headcount: parseIntOrNull(val) } : w
                  ),
                }))
              }
            />

            {/* 9. Factory Information */}
            <div className="rounded-[15px] border border-[#E9DCCB] bg-white p-3.5 space-y-2.5 shadow-[0_2px_6px_rgba(23,24,28,0.03)]">
              <h3 className="text-[14.5px] font-extrabold text-[#17181C]">9. Factory Information</h3>
              {(
                [
                  ["Factory area (sq. ft.)", "areaSqFt"],
                  ["Production lines", "productionLines"],
                  ["Total employees", "employees"],
                  ["Manufacturing experience (years)", "experienceYears"],
                ] as const
              ).map(([label, key]) => (
                <div key={key}>
                  <label className="mb-1 block text-[11px] font-bold text-[#3F3D39]">{label}</label>
                  <input
                    type="number"
                    min="0"
                    value={data.factory[key] == null ? "" : String(data.factory[key])}
                    onChange={(e) =>
                      setData((d) => ({
                        ...d,
                        factory: { ...d.factory, [key]: parseIntOrNull(e.target.value) },
                      }))
                    }
                    placeholder="Optional"
                    className="h-10 w-full rounded-[9px] border border-[#E9DCCB] bg-white px-3 text-[13px] text-[#17181C] outline-none focus:border-[#D68B0E]"
                  />
                </div>
              ))}
            </div>

            <button
              type="submit"
              disabled={saving}
              className="flex min-h-[50px] w-full items-center justify-center rounded-xl bg-[#D68B0E] text-[14.5px] font-black text-white shadow-sm disabled:opacity-60"
            >
              {saving ? "Saving..." : "Save Manufacturing Capabilities"}
            </button>
          </>
        )}
      </form>
    </div>
  );
}

export function SupplierCategoryCapabilitiesDispatcher({
  organizationId,
  category,
  unreadCount = 0,
  onBack,
  onOpenNotifications,
  onSaved,
}: {
  organizationId: string;
  category: BusinessCategoryName;
  unreadCount?: number;
  onBack: () => void;
  onOpenNotifications: () => void;
  onSaved?: () => Promise<void> | void;
}) {
  if (category === "Fabrics") {
    return (
      <SupplierFabricsCapabilitiesView
        organizationId={organizationId}
        unreadCount={unreadCount}
        onBack={onBack}
        onOpenNotifications={onOpenNotifications}
        onSaved={onSaved}
      />
    );
  }
  if (category === "Trims") {
    return (
      <SupplierTrimsCapabilitiesView
        organizationId={organizationId}
        unreadCount={unreadCount}
        onBack={onBack}
        onOpenNotifications={onOpenNotifications}
        onSaved={onSaved}
      />
    );
  }
  return (
    <SupplierGarmentSamplingCapabilitiesView
      organizationId={organizationId}
      category={category}
      unreadCount={unreadCount}
      onBack={onBack}
      onOpenNotifications={onOpenNotifications}
      onSaved={onSaved}
    />
  );
}
