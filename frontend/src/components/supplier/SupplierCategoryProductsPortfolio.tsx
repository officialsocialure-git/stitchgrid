"use client";

import React, { useCallback, useEffect, useState } from "react";
import { api } from "@/services/api";
import {
  A1ContentSection,
  DeliveryLeadTimeSection,
  GoldenCheckboxIcon,
  ProductOfferSection,
  SupplierCategoryHeader,
} from "./SupplierCategorySharedUi";
import { SupplierConstantMobileHeader } from "./SupplierConstantMobileHeader";
import {
  A1_MAX_IMAGES,
  A1TileInput,
  BusinessCategoryName,
  CatalogProduct,
  CustomAttributeInput,
  DeliveryTierInput,
  FABRIC_COLORS,
  FABRIC_SUBCATEGORIES,
  FabricAttribute,
  FabricPriceTier,
  fileToDataUrl,
  GARMENT_SUBCATEGORIES,
  localDateInput,
  PriceTierInput,
  resolveCatalogMediaUrl,
  SAMPLING_SUBCATEGORIES,
  STANDARD_GARMENT_SIZES,
  TRIM_PRICE_UNITS,
  TRIMS_SUBCATEGORIES,
} from "./supplierBusinessCategoriesTypes";

type UploadResp = { url: string; filename?: string };

async function uploadImageAsset(uri: string, filenamePrefix: string): Promise<string> {
  if (!uri.startsWith("data:")) return resolveCatalogMediaUrl(uri);
  const res = await api.post<UploadResp>("/upload", {
    filename: `${filenamePrefix}-${Date.now()}.jpg`,
    data: uri,
    label: "PRODUCT_PORTFOLIO",
  });
  if (!res?.url) throw new Error("Image upload did not return a file URL.");
  return resolveCatalogMediaUrl(res.url);
}

const createTier = (): PriceTierInput => ({
  key: `tier-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
  minQuantity: "",
  unitPrice: "",
});

const createDeliveryTier = (): DeliveryTierInput => ({
  key: `delivery-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
  minQuantity: "",
  leadTimeDays: "",
  negotiable: false,
});

const createA1Tile = (): A1TileInput => ({
  key: `a1-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
  image: null,
});

/* -------------------------------------------------------------------------- */
/* Category-Specific Add/Edit Modal 1: Fabrics                                */
/* -------------------------------------------------------------------------- */
function FabricProductFormModal({
  organizationId,
  editing,
  onClose,
  onSaved,
}: {
  organizationId: string;
  editing: CatalogProduct | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const savedDetails = editing?.fabricDetails || {};
  const existingPhotos = [
    ...(editing?.imageUrl ? [editing.imageUrl] : []),
    ...(editing?.images || [])
      .slice()
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((x) => x.imageUrl),
  ].filter(Boolean);

  const initialCat = editing?.itemType || "";
  const isKnownFabricCat = (FABRIC_SUBCATEGORIES as readonly string[]).includes(initialCat);

  const [photos, setPhotos] = useState<string[]>(existingPhotos);
  const [name, setName] = useState(editing?.name || "");
  const [category, setCategory] = useState(
    editing ? (isKnownFabricCat ? initialCat : "Other") : ""
  );
  const [customCategory, setCustomCategory] = useState(
    editing && !isKnownFabricCat ? initialCat : ""
  );
  const [description, setDescription] = useState(editing?.description || "");

  const [priceTiers, setPriceTiers] = useState<FabricPriceTier[]>(() => {
    const tiers = (editing?.priceTiers || []).map((tier) => ({
      minQuantity: String(tier.minQuantity ?? ""),
      unitPrice: String(tier.unitPrice ?? ""),
      priceUnit: ((savedDetails.bulkPricing || []).find(
        (x: any) => Number(x.minQuantity) === Number(tier.minQuantity)
      )?.priceUnit ||
        savedDetails.priceUnit ||
        "Meter") as "Meter" | "Kg" | "Yard",
    }));
    return tiers.length
      ? tiers
      : [
          { minQuantity: "", unitPrice: "", priceUnit: "Meter" },
          { minQuantity: "", unitPrice: "", priceUnit: "Meter" },
        ];
  });

  const [offerEnabled, setOfferEnabled] = useState(Boolean(editing?.offer));
  const [offerDiscountType, setOfferDiscountType] = useState<"PERCENTAGE" | "FIXED">(
    editing?.offer?.discountType || "PERCENTAGE"
  );
  const [offerDiscountValue, setOfferDiscountValue] = useState(
    editing?.offer ? String(editing.offer.discountValue) : ""
  );
  const [offerStartDate, setOfferStartDate] = useState(
    editing?.offer?.startsAt ? localDateInput(editing.offer.startsAt) : localDateInput()
  );
  const [offerEndDate, setOfferEndDate] = useState(
    editing?.offer?.endsAt ? localDateInput(editing.offer.endsAt) : ""
  );
  const [offerMinQuantity, setOfferMinQuantity] = useState(
    editing?.offer?.minQuantity ? String(editing.offer.minQuantity) : ""
  );
  const [offerMessage, setOfferMessage] = useState(editing?.offer?.message || "");

  const [selectedColors, setSelectedColors] = useState<string[]>(() => {
    if (Array.isArray(savedDetails.colours)) return savedDetails.colours.map(String).filter(Boolean);
    return (editing?.colors || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  });
  const [customColor, setCustomColor] = useState("");

  const [attributes, setAttributes] = useState<FabricAttribute[]>(() => {
    const saved = Array.isArray(savedDetails.additionalAttributes)
      ? savedDetails.additionalAttributes
      : [];
    return saved.length
      ? saved.map((a: any) => ({ name: String(a.name || ""), value: String(a.value || "") }))
      : [{ name: "", value: "" }];
  });

  const savedDelivery =
    savedDetails.deliveryTerms || editing?.productDetails?.deliveryTerms || {};
  const [deliveryDestination, setDeliveryDestination] = useState(
    typeof savedDelivery.destination === "string" ? savedDelivery.destination : "IN"
  );
  const [deliveryTiers, setDeliveryTiers] = useState<DeliveryTierInput[]>(() => {
    const saved = Array.isArray(savedDelivery.tiers)
      ? savedDelivery.tiers.map((tier: any, idx: number) => ({
          key: `delivery-saved-${idx}-${Date.now()}`,
          minQuantity: String(tier.minQuantity ?? ""),
          leadTimeDays: String(tier.leadTimeDays ?? ""),
          negotiable: Boolean(tier.negotiable),
        }))
      : [];
    return saved.length ? saved : [createDeliveryTier()];
  });

  const savedA1 = editing?.productDetails?.a1Content || {};
  const [a1HeroImage, setA1HeroImage] = useState<string | null>(
    typeof savedA1.heroImageUrl === "string" ? savedA1.heroImageUrl : null
  );
  const [a1Tiles, setA1Tiles] = useState<A1TileInput[]>(() => {
    const saved = Array.isArray(savedA1.tiles) ? savedA1.tiles : [];
    return saved
      .filter((t: any) => typeof t?.imageUrl === "string")
      .slice(0, A1_MAX_IMAGES - 1)
      .map((t: any, idx: number) => ({
        key: typeof t.key === "string" ? t.key : `a1-saved-${idx}`,
        image: t.imageUrl,
      }));
  });

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const handleMainPhoto = async (file: File) => {
    try {
      const uri = await fileToDataUrl(file);
      setPhotos((curr) => [uri, ...curr.slice(1)]);
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not read photo.");
    }
  };

  const handleAdditionalPhotos = async (files: FileList) => {
    const room = 8 - photos.length;
    if (room <= 0) {
      setError("You can upload up to 8 product images.");
      return;
    }
    try {
      const picked = await Promise.all(Array.from(files).slice(0, room).map((f) => fileToDataUrl(f)));
      setPhotos((curr) => [...curr, ...picked].slice(0, 8));
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not read selected photos.");
    }
  };

  const toggleColor = (color: string) => {
    setSelectedColors((curr) =>
      curr.some((c) => c.toLowerCase() === color.toLowerCase())
        ? curr.filter((c) => c.toLowerCase() !== color.toLowerCase())
        : [...curr, color]
    );
  };

  const addCustomColor = () => {
    const val = customColor.trim();
    if (!val) return;
    if (selectedColors.some((c) => c.toLowerCase() === val.toLowerCase())) {
      setError("This color is already selected.");
      return;
    }
    setSelectedColors((curr) => [...curr, val]);
    setCustomColor("");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    const finalCat = category === "Other" ? customCategory.trim() : category.trim();
    if (!photos.length) return setError("Upload at least one fabric product image (Main Photo).");
    if (name.trim().length < 2 || finalCat.length < 2 || !description.trim()) {
      return setError("Enter product name, select a fabric category and add a product description.");
    }
    if (
      !priceTiers.length ||
      priceTiers.some((t) => !t.minQuantity.trim() || !t.unitPrice.trim())
    ) {
      return setError("Complete the minimum quantity and price for every pricing tier.");
    }
    const tiers = priceTiers.map((t) => ({
      minQuantity: Number(t.minQuantity),
      unitPrice: Number(t.unitPrice),
    }));
    if (
      tiers.some(
        (t) =>
          !Number.isInteger(t.minQuantity) ||
          t.minQuantity <= 0 ||
          !Number.isFinite(t.unitPrice) ||
          t.unitPrice <= 0
      )
    ) {
      return setError("Enter a valid positive quantity and unit price in every tier.");
    }
    if (tiers.some((t, i) => i > 0 && t.minQuantity <= tiers[i - 1].minQuantity)) {
      return setError("Each next tier must have a higher minimum quantity than the previous tier.");
    }

    const enteredAttrs = attributes.map((a) => ({ name: a.name.trim(), value: a.value.trim() }));
    if (enteredAttrs.some((a) => Boolean(a.name) !== Boolean(a.value))) {
      return setError("For each custom attribute, enter both Name and Value, or leave both empty.");
    }
    const validAttrs = enteredAttrs.filter((a) => a.name && a.value);
    const attrNames = validAttrs.map((a) => a.name.toLowerCase());
    if (new Set(attrNames).size !== attrNames.length) {
      return setError("Each custom attribute name must be unique.");
    }

    if (!/^[A-Za-z]{2,3}$/.test(deliveryDestination.trim())) {
      return setError("Enter a valid 2- or 3-letter country code, such as IN.");
    }
    const enteredDelivery = deliveryTiers.filter(
      (t) => t.minQuantity.trim() || t.leadTimeDays.trim() || t.negotiable
    );
    if (enteredDelivery.some((t) => !t.minQuantity.trim() || (!t.negotiable && !t.leadTimeDays.trim()))) {
      return setError("Enter both minimum quantity and lead time, or mark lead time as negotiable.");
    }
    const normalizedDelivery = enteredDelivery.map((t) => ({
      minQuantity: Number(t.minQuantity),
      ...(t.negotiable ? { negotiable: true } : { leadTimeDays: Number(t.leadTimeDays) }),
    }));
    if (
      normalizedDelivery.some(
        (t) =>
          !Number.isInteger(t.minQuantity) ||
          t.minQuantity <= 0 ||
          ("leadTimeDays" in t && (!Number.isInteger(t.leadTimeDays) || (t.leadTimeDays ?? 0) <= 0))
      )
    ) {
      return setError("Delivery minimum quantities and lead-time days must be positive whole numbers.");
    }
    if (
      normalizedDelivery.some(
        (t, idx) => idx > 0 && t.minQuantity <= normalizedDelivery[idx - 1].minQuantity
      )
    ) {
      return setError("Each next delivery tier must have a higher minimum quantity.");
    }

    if (offerEnabled) {
      const discount = Number(offerDiscountValue);
      const start = new Date(`${offerStartDate}T00:00:00.000Z`);
      const end = new Date(`${offerEndDate}T23:59:59.999Z`);
      if (
        !Number.isFinite(discount) ||
        discount <= 0 ||
        (offerDiscountType === "PERCENTAGE" && discount >= 100)
      ) {
        return setError("Enter a valid discount value. Percentage discount must be under 100%.");
      }
      if (
        !/^\d{4}-\d{2}-\d{2}$/.test(offerStartDate) ||
        !/^\d{4}-\d{2}-\d{2}$/.test(offerEndDate) ||
        Number.isNaN(start.getTime()) ||
        Number.isNaN(end.getTime()) ||
        end <= start
      ) {
        return setError("Enter valid offer dates with End Date after Start Date.");
      }
      if (
        offerMinQuantity.trim() &&
        (!Number.isInteger(Number(offerMinQuantity)) || Number(offerMinQuantity) <= 0)
      ) {
        return setError("Offer minimum quantity must be a positive whole number.");
      }
    }

    const a1Drafts = a1Tiles.filter((t) => Boolean(t.image));
    if (a1Tiles.some((t) => !t.image)) {
      return setError("Upload a photo in every added A1 slot or remove the empty slot.");
    }
    const hasA1 = Boolean(a1HeroImage || a1Drafts.length);
    if (hasA1 && !a1HeroImage) {
      return setError("Upload Photo 1 (Main A1 Image) before saving A1 gallery photos.");
    }

    setSaving(true);
    try {
      const uploadedPhotos: string[] = [];
      for (let i = 0; i < photos.length; i += 1) {
        uploadedPhotos.push(await uploadImageAsset(photos[i], `fabric-${i + 1}`));
      }
      const a1HeroUrl = hasA1 && a1HeroImage ? await uploadImageAsset(a1HeroImage, "fabric-a1-hero") : null;
      const uploadedA1Tiles: { key: string; imageUrl: string }[] = [];
      for (const tile of a1Drafts) {
        if (!tile.image) continue;
        uploadedA1Tiles.push({
          key: tile.key,
          imageUrl: await uploadImageAsset(tile.image, `fabric-${tile.key}`),
        });
      }
      const a1Content = hasA1 && a1HeroUrl ? { heroImageUrl: a1HeroUrl, tiles: uploadedA1Tiles } : null;

      const fabricDetails = {
        ...savedDetails,
        priceUnit: priceTiers[0]?.priceUnit || "Meter",
        bulkPricing: priceTiers.map((t) => ({
          minQuantity: Number(t.minQuantity),
          unitPrice: Number(t.unitPrice),
          priceUnit: t.priceUnit,
        })),
        colours: selectedColors,
        additionalAttributes: validAttrs,
        deliveryTerms: {
          destination: deliveryDestination.trim().toUpperCase(),
          tiers: normalizedDelivery,
        },
      };

      const payload = {
        name: name.trim(),
        itemType: finalCat,
        businessCategory: "Fabrics" as const,
        description: description.trim(),
        moq: tiers[0].minQuantity,
        unitPrice: Math.min(...tiers.map((t) => t.unitPrice)),
        maxUnitPrice: Math.max(...tiers.map((t) => t.unitPrice)),
        currency: editing?.currency || "INR",
        colors: selectedColors,
        imageUrl: uploadedPhotos[0],
        additionalImageUrls: uploadedPhotos.slice(1),
        customization: Boolean(
          savedDetails.customization ||
            savedDetails.customDyeing ||
            savedDetails.customPrinting ||
            savedDetails.privateLabel
        ),
        priceTiers: tiers,
        offer: offerEnabled
          ? {
              discountType: offerDiscountType,
              discountValue: Number(offerDiscountValue),
              startsAt: new Date(`${offerStartDate}T00:00:00`).toISOString(),
              endsAt: new Date(`${offerEndDate}T23:59:59.999`).toISOString(),
              ...(offerMinQuantity.trim() ? { minQuantity: Number(offerMinQuantity) } : {}),
              ...(offerMessage.trim() ? { message: offerMessage.trim() } : {}),
              isActive: true,
            }
          : null,
        fabricDetails,
        productDetails: {
          ...(editing?.productDetails || {}),
          deliveryTerms: fabricDetails.deliveryTerms,
          a1Content,
        },
      };

      if (editing) {
        await api.patch(`/catalog-items/${encodeURIComponent(editing.id)}`, payload);
      } else {
        await api.post("/catalog-items", { organizationId, ...payload });
      }
      await onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save fabric product.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[75] flex flex-col bg-[#FDFCF8] md:hidden">
      <SupplierConstantMobileHeader />
      <div className="flex min-h-[48px] items-center justify-between border-b border-[#F8E0C8] bg-white px-3.5 py-2">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#FDF6EA] text-[#D68B0E]">
            <span className="material-symbols-outlined text-[18px]">checkroom</span>
          </div>
          <p className="text-[14px] font-extrabold text-[#17181C]">
            {editing ? "Edit Fabric Product" : "Add Fabric Product"}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close fabric form"
          className="flex h-9 w-9 items-center justify-center rounded-full text-[#17181C] active:bg-[#FDF6EA]"
        >
          <span className="material-symbols-outlined text-[22px]">close</span>
        </button>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-1 flex-col min-h-0">
        <div className="flex-1 overflow-y-auto px-3.5 py-3.5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-[19px] font-black text-[#17181C]">
              {editing ? "Edit Fabric Product" : "Add New Product"}
            </h2>
            <span className="text-[11px] font-extrabold text-[#D68B0E]">Step 1 of 2</span>
          </div>

          {error && (
            <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-3 text-[12px] font-semibold text-[#B91C1C]">
              {error}
            </div>
          )}

          {/* Section 1: Basic Product Information */}
          <div className="rounded-[17px] border border-[#F8E0C8] bg-white p-3.5 shadow-[0_2px_8px_rgba(214,139,14,0.06)] space-y-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#D68B0E] text-[14px] font-black text-white">
                1
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="text-[15px] font-extrabold text-[#17181C]">Basic Product Information</h3>
                <p className="text-[11px] text-[#5C5852]">
                  Add the essential details about your fabric product.
                </p>
              </div>
              <span className="rounded-full bg-[#FDF6EA] px-2.5 py-1 text-[10px] font-extrabold text-[#D68B0E]">
                Required
              </span>
            </div>

            <div>
              <p className="mb-1.5 text-[12px] font-extrabold text-[#17181C]">
                Product Photos <span className="text-[#D92D20]">*</span>
              </p>
              <div className="grid grid-cols-[1fr_1.2fr] gap-2.5">
                <div>
                  <p className="text-[10.5px] font-extrabold text-[#17181C]">
                    Main Photo <span className="text-[#D92D20]">*</span>
                  </p>
                  <p className="my-1 rounded bg-[#FDF6EA] px-1.5 py-0.5 text-[9.5px] font-bold text-[#D68B0E]">
                    1200 × 1200 px • 1:1
                  </p>
                  <label className="relative flex h-32 w-full cursor-pointer items-center justify-center overflow-hidden rounded-[11px] border border-[#E9DCCB] bg-[#FDFCF8]">
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="sr-only"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) void handleMainPhoto(file);
                        e.target.value = "";
                      }}
                    />
                    {photos[0] ? (
                      <>
                        <img
                          src={resolveCatalogMediaUrl(photos[0])}
                          alt="Main fabric"
                          className="h-full w-full object-contain"
                        />
                        <span className="absolute left-1.5 top-1.5 rounded bg-[#D68B0E] px-1.5 py-0.5 text-[8.5px] font-black text-white">
                          MAIN
                        </span>
                      </>
                    ) : (
                      <div className="flex flex-col items-center gap-1 text-center px-2">
                        <span className="material-symbols-outlined text-[26px] text-[#D68B0E]">add_a_photo</span>
                        <span className="text-[10.5px] font-extrabold text-[#D68B0E]">Choose Main Photo</span>
                      </div>
                    )}
                  </label>
                </div>

                <div>
                  <p className="text-[10.5px] font-extrabold text-[#17181C]">
                    Additional Photos (Up to 7)
                  </p>
                  <p className="my-1 rounded bg-[#FDF6EA] px-1.5 py-0.5 text-[9.5px] font-bold text-[#D68B0E]">
                    1200 × 1200 px • 1:1
                  </p>
                  <div className="flex h-32 gap-1.5 overflow-x-auto pb-1">
                    {photos.slice(1).map((uri, idx) => (
                      <div
                        key={`${idx}-${uri.slice(0, 12)}`}
                        className="relative h-full w-16 shrink-0 overflow-hidden rounded-[9px] border border-[#E9DCCB] bg-[#FDFCF8]"
                      >
                        <img
                          src={resolveCatalogMediaUrl(uri)}
                          alt={`Extra ${idx + 1}`}
                          className="h-full w-full object-contain"
                        />
                        <button
                          type="button"
                          onClick={() => setPhotos((curr) => curr.filter((_, i) => i !== idx + 1))}
                          aria-label="Remove photo"
                          className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-white text-[#B42318] shadow"
                        >
                          <span className="material-symbols-outlined text-[13px]">delete</span>
                        </button>
                      </div>
                    ))}
                    {photos.length < 8 && (
                      <label className="flex h-full w-[72px] shrink-0 cursor-pointer flex-col items-center justify-center gap-1 rounded-[9px] border border-dashed border-[#D68B0E] bg-[#FDFCF8] text-center px-1">
                        <input
                          type="file"
                          multiple
                          accept="image/jpeg,image/png,image/webp"
                          className="sr-only"
                          onChange={(e) => {
                            if (e.target.files?.length) void handleAdditionalPhotos(e.target.files);
                            e.target.value = "";
                          }}
                        />
                        <span className="material-symbols-outlined text-[20px] text-[#D68B0E]">add_circle</span>
                        <span className="text-[9.5px] font-extrabold text-[#D68B0E]">Add Photos</span>
                      </label>
                    )}
                  </div>
                </div>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[12px] font-extrabold text-[#17181C]">
                Product / Fabric Name <span className="text-[#D92D20]">*</span>
              </label>
              <input
                type="text"
                maxLength={120}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Premium Cotton Single Jersey"
                className="h-10 w-full rounded-[9px] border border-[#E9DCCB] bg-white px-3 text-[13px] text-[#17181C] outline-none focus:border-[#D68B0E]"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block text-[12px] font-extrabold text-[#17181C]">
                  Category <span className="text-[#D92D20]">*</span>
                </label>
                <div className="flex h-10 items-center gap-1.5 rounded-[9px] border border-[#E9DCCB] bg-[#FDFCF8] px-2.5 text-[12px] font-extrabold text-[#17181C]">
                  <span className="material-symbols-outlined text-[16px] text-[#D68B0E]">sell</span>
                  Fabrics
                </div>
              </div>
              <div>
                <label className="mb-1 block text-[12px] font-extrabold text-[#17181C]">
                  Subcategory <span className="text-[#D92D20]">*</span>
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="h-10 w-full rounded-[9px] border border-[#E9DCCB] bg-white px-2.5 text-[12px] font-bold text-[#17181C] outline-none focus:border-[#D68B0E]"
                >
                  <option value="">Select fabric category</option>
                  {FABRIC_SUBCATEGORIES.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {category === "Other" && (
              <div>
                <label className="mb-1 block text-[12px] font-extrabold text-[#17181C]">
                  Custom Fabric Category <span className="text-[#D92D20]">*</span>
                </label>
                <input
                  type="text"
                  value={customCategory}
                  onChange={(e) => setCustomCategory(e.target.value)}
                  placeholder="Enter fabric category"
                  className="h-10 w-full rounded-[9px] border border-[#E9DCCB] bg-white px-3 text-[13px] text-[#17181C] outline-none focus:border-[#D68B0E]"
                />
              </div>
            )}

            <div>
              <label className="mb-1 block text-[12px] font-extrabold text-[#17181C]">
                Description <span className="text-[#D92D20]">*</span>
              </label>
              <textarea
                rows={3}
                maxLength={4000}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe the fabric, material, finish and intended use..."
                className="w-full rounded-[9px] border border-[#E9DCCB] bg-white p-2.5 text-[12.5px] text-[#17181C] outline-none focus:border-[#D68B0E]"
              />
            </div>
          </div>

          {/* Section 2: Pricing & Bulk Orders (Fabric Meter/Kg/Yard) */}
          <div className="rounded-[17px] border border-[#F8E0C8] bg-white p-3.5 shadow-[0_2px_8px_rgba(214,139,14,0.06)] space-y-2.5">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#D68B0E] text-[14px] font-black text-white">
                2
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="text-[15px] font-extrabold text-[#17181C]">Pricing &amp; Bulk Orders</h3>
                <p className="text-[11px] text-[#5C5852]">
                  Set quantity-based pricing for your fabric product.
                </p>
              </div>
              <span className="rounded-full bg-[#FDF6EA] px-2.5 py-1 text-[10px] font-extrabold text-[#D68B0E]">
                Required
              </span>
            </div>

            <p className="text-[12px] font-extrabold text-[#17181C]">
              Bulk Pricing (Quantity-Based Pricing) <span className="text-[#D92D20]">*</span>
            </p>
            <p className="text-[11px] text-[#5C5852]">
              Add price tiers for different order quantities. Buyers see the best price based on quantity.
            </p>

            <div className="space-y-2">
              {priceTiers.map((tier, index) => (
                <div
                  key={index}
                  className="flex items-end gap-1.5 rounded-[10px] border border-[#F3EADB] bg-[#FDFCF8] p-2"
                >
                  <span className="mb-2 shrink-0 rounded-md bg-[#F8E0C8] px-2 py-1 text-[10px] font-black text-[#A85A00]">
                    T{index + 1}
                  </span>
                  <div className="min-w-0 flex-[1.45]">
                    <label className="mb-1 block text-[9.5px] font-bold text-[#17181C]">
                      Minimum Quantity
                    </label>
                    <div className="flex h-10 overflow-hidden rounded-[8px] border border-[#E9DCCB] bg-white">
                      <input
                        type="number"
                        value={tier.minQuantity}
                        onChange={(e) =>
                          setPriceTiers((curr) =>
                            curr.map((row, i) =>
                              i === index
                                ? { ...row, minQuantity: e.target.value.replace(/[^0-9]/g, "") }
                                : row
                            )
                          )
                        }
                        placeholder="100"
                        className="w-full min-w-0 px-2 text-[12px] text-[#17181C] outline-none"
                      />
                      <select
                        value={tier.priceUnit}
                        onChange={(e) =>
                          setPriceTiers((curr) =>
                            curr.map((row, i) =>
                              i === index
                                ? { ...row, priceUnit: e.target.value as "Meter" | "Kg" | "Yard" }
                                : row
                            )
                          )
                        }
                        className="border-l border-[#E9DCCB] bg-[#FDFCF8] px-1.5 text-[10.5px] font-bold text-[#17181C] outline-none"
                      >
                        <option value="Meter">Meter</option>
                        <option value="Kg">Kg</option>
                        <option value="Yard">Yard</option>
                      </select>
                    </div>
                  </div>
                  <div className="min-w-0 flex-1">
                    <label className="mb-1 block text-[9.5px] font-bold text-[#17181C]">
                      Price (₹)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      value={tier.unitPrice}
                      onChange={(e) =>
                        setPriceTiers((curr) =>
                          curr.map((row, i) =>
                            i === index
                              ? { ...row, unitPrice: e.target.value.replace(/[^0-9.]/g, "") }
                              : row
                          )
                        )
                      }
                      placeholder="180.00"
                      className="h-10 w-full rounded-[8px] border border-[#E9DCCB] bg-white px-2 text-[12px] text-[#17181C] outline-none focus:border-[#D68B0E]"
                    />
                  </div>
                  {priceTiers.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setPriceTiers((curr) => curr.filter((_, i) => i !== index))
                      }
                      aria-label={`Delete tier ${index + 1}`}
                      className="flex h-10 w-8 shrink-0 items-center justify-center rounded-[8px] border border-[#E9DCCB] bg-white text-[#5C5852]"
                    >
                      <span className="material-symbols-outlined text-[17px]">delete</span>
                    </button>
                  )}
                </div>
              ))}
            </div>

            {priceTiers.length < 5 && (
              <button
                type="button"
                onClick={() =>
                  setPriceTiers((curr) => [
                    ...curr,
                    { minQuantity: "", unitPrice: "", priceUnit: "Meter" },
                  ])
                }
                className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-[11px] border border-dashed border-[#D68B0E] bg-[#FDFCF8] text-[11.5px] font-extrabold text-[#D68B0E]"
              >
                + Add Another Price Tier <span className="text-[#5C5852] font-medium">(Up to 5)</span>
              </button>
            )}
          </div>

          <ProductOfferSection
            subtitle="Optional promotion for this fabric. You can add or change it later."
            offerEnabled={offerEnabled}
            onToggleEnabled={() => setOfferEnabled((v) => !v)}
            discountType={offerDiscountType}
            onChangeDiscountType={setOfferDiscountType}
            discountValue={offerDiscountValue}
            onChangeDiscountValue={setOfferDiscountValue}
            startDate={offerStartDate}
            onChangeStartDate={setOfferStartDate}
            endDate={offerEndDate}
            onChangeEndDate={setOfferEndDate}
            minQuantity={offerMinQuantity}
            onChangeMinQuantity={setOfferMinQuantity}
            message={offerMessage}
            onChangeMessage={setOfferMessage}
            messagePlaceholder="e.g. Year-end offer on this fabric"
          />

          {/* Available Colors (Fabric Swatches + Custom) */}
          <div className="rounded-[17px] border border-[#F8E0C8] bg-white p-3.5 shadow-[0_2px_8px_rgba(214,139,14,0.06)] space-y-2.5">
            <div>
              <h3 className="text-[15px] font-extrabold text-[#17181C]">Available Colors</h3>
              <p className="text-[11px] text-[#5C5852]">
                Select all colors available for this fabric.
              </p>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {FABRIC_COLORS.map((c) => {
                const active = selectedColors.some(
                  (v) => v.toLowerCase() === c.name.toLowerCase()
                );
                return (
                  <button
                    key={c.name}
                    type="button"
                    onClick={() => toggleColor(c.name)}
                    className={`flex min-h-[38px] items-center gap-1.5 rounded-[10px] border px-2 py-1.5 text-left ${
                      active
                        ? "border-[#D68B0E] bg-[#FDF6EA] text-[#D68B0E] font-extrabold"
                        : "border-[#E9DCCB] bg-white text-[#3F3D39] font-semibold"
                    }`}
                  >
                    <span
                      className="h-4 w-4 shrink-0 rounded-full border border-black/15"
                      style={{ backgroundColor: c.hex }}
                    />
                    <span className="truncate text-[11px]">{c.name}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex gap-2 pt-1">
              <input
                type="text"
                value={customColor}
                onChange={(e) => setCustomColor(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addCustomColor();
                  }
                }}
                placeholder="Add custom color (e.g. Sky Blue)"
                className="h-10 flex-1 rounded-[9px] border border-[#E9DCCB] bg-white px-3 text-[12.5px] text-[#17181C] outline-none focus:border-[#D68B0E]"
              />
              <button
                type="button"
                onClick={addCustomColor}
                className="h-10 rounded-[9px] bg-[#D68B0E] px-4 text-[12px] font-extrabold text-white"
              >
                + Add
              </button>
            </div>

            {selectedColors.filter(
              (c) => !FABRIC_COLORS.some((o) => o.name.toLowerCase() === c.toLowerCase())
            ).length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {selectedColors
                  .filter(
                    (c) => !FABRIC_COLORS.some((o) => o.name.toLowerCase() === c.toLowerCase())
                  )
                  .map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => toggleColor(c)}
                      className="inline-flex items-center gap-1 rounded-full border border-[#F8E0C8] bg-[#FDF6EA] px-2.5 py-1 text-[11px] font-bold text-[#D68B0E]"
                    >
                      {c} ×
                    </button>
                  ))}
              </div>
            )}
          </div>

          {/* Additional Product Attributes */}
          <div className="rounded-[17px] border border-[#F8E0C8] bg-white p-3.5 shadow-[0_2px_8px_rgba(214,139,14,0.06)] space-y-2.5">
            <div>
              <h3 className="text-[15px] font-extrabold text-[#17181C]">
                Additional Product Attributes
              </h3>
              <p className="text-[11px] text-[#5C5852]">
                Add fabric-specific specifications and their values.
              </p>
            </div>
            <p className="text-[10.5px] text-[#5C5852]">
              Examples: Fabric Finish – Anti-Pilling, Knit Type – Single Jersey, Shrinkage – 3%, Color Fastness – Grade 4.
            </p>
            {attributes.map((attr, index) => (
              <div
                key={index}
                className="rounded-[12px] border border-[#E9DCCB] bg-[#FDFCF8] p-2.5 space-y-2"
              >
                <div className="flex items-center justify-between">
                  <span className="rounded-md bg-[#F8E0C8] px-2 py-0.5 text-[10px] font-extrabold text-[#A85A00]">
                    Attribute {index + 1}
                  </span>
                  {attributes.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setAttributes((curr) => curr.filter((_, i) => i !== index))}
                      className="text-[#B42318]"
                    >
                      <span className="material-symbols-outlined text-[18px]">delete</span>
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={attr.name}
                    onChange={(e) =>
                      setAttributes((curr) =>
                        curr.map((row, i) => (i === index ? { ...row, name: e.target.value } : row))
                      )
                    }
                    placeholder="e.g. Fabric Finish"
                    className="h-10 rounded-[9px] border border-[#E9DCCB] bg-white px-2.5 text-[12px] text-[#17181C] outline-none focus:border-[#D68B0E]"
                  />
                  <input
                    type="text"
                    value={attr.value}
                    onChange={(e) =>
                      setAttributes((curr) =>
                        curr.map((row, i) => (i === index ? { ...row, value: e.target.value } : row))
                      )
                    }
                    placeholder="e.g. Anti-Pilling"
                    className="h-10 rounded-[9px] border border-[#E9DCCB] bg-white px-2.5 text-[12px] text-[#17181C] outline-none focus:border-[#D68B0E]"
                  />
                </div>
              </div>
            ))}
            {attributes.length < 30 && (
              <button
                type="button"
                onClick={() => setAttributes((curr) => [...curr, { name: "", value: "" }])}
                className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-[11px] border border-dashed border-[#D68B0E] bg-[#FDFCF8] text-[12px] font-extrabold text-[#D68B0E]"
              >
                + Add Another Attribute <span className="text-[#5C5852] font-medium">(Up to 30)</span>
              </button>
            )}
          </div>

          <DeliveryLeadTimeSection
            destination={deliveryDestination}
            onChangeDestination={setDeliveryDestination}
            tiers={deliveryTiers}
            onChangeTiers={setDeliveryTiers}
          />

          <A1ContentSection
            heroImage={a1HeroImage}
            onPickHeroImage={async (file) => {
              try {
                setA1HeroImage(await fileToDataUrl(file));
              } catch (err) {
                setError(err instanceof Error ? err.message : "Unable to read A1 image.");
              }
            }}
            onRemoveHeroImage={() => setA1HeroImage(null)}
            tiles={a1Tiles}
            onPickTileImage={async (tileKey, file) => {
              try {
                const uri = await fileToDataUrl(file);
                setA1Tiles((curr) => curr.map((t) => (t.key === tileKey ? { ...t, image: uri } : t)));
              } catch (err) {
                setError(err instanceof Error ? err.message : "Unable to read A1 tile image.");
              }
            }}
            onAddTileSlot={() => {
              if (a1Tiles.length < A1_MAX_IMAGES - 1) setA1Tiles((curr) => [...curr, createA1Tile()]);
            }}
            onRemoveTileSlot={(key) => setA1Tiles((curr) => curr.filter((t) => t.key !== key))}
          />
        </div>

        {/* Sticky Footer */}
        <div className="flex items-center gap-2.5 border-t border-[#E9DCCB] bg-white px-3.5 py-2.5 pb-[max(10px,env(safe-area-inset-bottom))]">
          <button
            type="button"
            onClick={onClose}
            className="flex h-11 flex-[0.8] items-center justify-center rounded-full border border-[#D68B0E] text-[13px] font-extrabold text-[#17181C]"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="flex h-11 flex-[1.2] items-center justify-center gap-1.5 rounded-full bg-[#D68B0E] text-[13px] font-extrabold text-white disabled:opacity-60"
          >
            {saving ? "Saving..." : editing ? "Update Product →" : "Save Product →"}
          </button>
        </div>
      </form>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Category-Specific Add/Edit Modal 2: Garments / Sampling / Trims            */
/* -------------------------------------------------------------------------- */
function StandardProductFormModal({
  organizationId,
  businessCategory,
  editing,
  onClose,
  onSaved,
}: {
  organizationId: string;
  businessCategory: "Garments" | "Sampling" | "Trims";
  editing: CatalogProduct | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const isTrims = businessCategory === "Trims";
  const categoryOptions: readonly string[] =
    businessCategory === "Garments"
      ? GARMENT_SUBCATEGORIES
      : businessCategory === "Sampling"
        ? SAMPLING_SUBCATEGORIES
        : TRIMS_SUBCATEGORIES;

  const isKnownTrimType =
    !editing || (TRIMS_SUBCATEGORIES as readonly string[]).includes(editing.itemType);

  const [photo, setPhoto] = useState<string | null>(editing?.imageUrl || null);
  const [extraPhotos, setExtraPhotos] = useState<string[]>(() =>
    (editing?.images || [])
      .slice()
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((i) => i.imageUrl)
  );
  const [name, setName] = useState(editing?.name || "");
  const [subCategory, setSubCategory] = useState(
    editing ? (isTrims && !isKnownTrimType ? "Other" : editing.itemType) : ""
  );
  const [trimCustomType, setTrimCustomType] = useState(
    editing && isTrims && !isKnownTrimType ? editing.itemType : ""
  );
  const [description, setDescription] = useState(editing?.description || "");

  const [priceTiers, setPriceTiers] = useState<PriceTierInput[]>(() => {
    const tiers = (editing?.priceTiers || []).map((t) => ({
      key: t.id || `${t.minQuantity}-${t.unitPrice}`,
      minQuantity: String(t.minQuantity),
      unitPrice: String(t.unitPrice),
    }));
    if (tiers.length) return tiers;
    if (editing) {
      return [
        {
          key: "tier-1",
          minQuantity: String(editing.moq || ""),
          unitPrice: String(editing.unitPrice || ""),
        },
      ];
    }
    return [createTier(), createTier()];
  });

  // Garments & Sampling sizes
  const [selectedSizes, setSelectedSizes] = useState<string[]>(() => {
    if (!editing?.sizes) return [];
    return Array.isArray(editing.sizes)
      ? editing.sizes
      : String(editing.sizes)
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);
  });
  const [customSize, setCustomSize] = useState("");

  // Trims specific fields
  const savedTrim = editing?.trimDetails || {};
  const [trimMaterial, setTrimMaterial] = useState(
    String(savedTrim.material || editing?.material || "")
  );
  const [trimDimension, setTrimDimension] = useState(String(savedTrim.size || ""));
  const [trimWidth, setTrimWidth] = useState(String(savedTrim.width || ""));
  const [trimThickness, setTrimThickness] = useState(String(savedTrim.thickness || ""));
  const [trimFinish, setTrimFinish] = useState(String(savedTrim.finish || ""));
  const [trimShape, setTrimShape] = useState(String(savedTrim.shape || ""));
  const [trimUnit, setTrimUnit] = useState(String(savedTrim.priceUnit || "Piece"));
  const [trimColors, setTrimColors] = useState(
    Array.isArray(savedTrim.colors)
      ? savedTrim.colors.join(", ")
      : typeof editing?.colors === "string"
        ? editing.colors
        : ""
  );
  const [trimCustomColours, setTrimCustomColours] = useState(Boolean(savedTrim.customColours));
  const [trimCustomSize, setTrimCustomSize] = useState(Boolean(savedTrim.customSize));
  const [trimCustomLogo, setTrimCustomLogo] = useState(Boolean(savedTrim.customLogo));
  const [trimPrinting, setTrimPrinting] = useState(Boolean(savedTrim.printing));
  const [trimPrivateLabel, setTrimPrivateLabel] = useState(Boolean(savedTrim.privateLabel));
  const [trimStockType, setTrimStockType] = useState<"READY_STOCK" | "MADE_TO_ORDER">(
    savedTrim.stockType === "READY_STOCK" ? "READY_STOCK" : "MADE_TO_ORDER"
  );
  const [trimAvailableQuantity, setTrimAvailableQuantity] = useState(
    String(savedTrim.availableQuantity ?? "")
  );
  const [trimSampleAvailable, setTrimSampleAvailable] = useState(
    savedTrim.sampleAvailable !== false
  );
  const [trimSamplePrice, setTrimSamplePrice] = useState(String(savedTrim.samplePrice ?? ""));
  const [trimLeadTime, setTrimLeadTime] = useState(String(savedTrim.leadTime || ""));
  const [trimPackaging, setTrimPackaging] = useState(String(savedTrim.packaging || ""));
  const [trimNotes, setTrimNotes] = useState(String(savedTrim.notes || ""));

  // Product Offer
  const [offerEnabled, setOfferEnabled] = useState(Boolean(editing?.offer));
  const [offerDiscountType, setOfferDiscountType] = useState<"PERCENTAGE" | "FIXED">(
    editing?.offer?.discountType || "PERCENTAGE"
  );
  const [offerDiscountValue, setOfferDiscountValue] = useState(
    editing?.offer ? String(editing.offer.discountValue) : ""
  );
  const [offerStartDate, setOfferStartDate] = useState(
    editing?.offer?.startsAt ? localDateInput(editing.offer.startsAt) : localDateInput()
  );
  const [offerEndDate, setOfferEndDate] = useState(
    editing?.offer?.endsAt ? localDateInput(editing.offer.endsAt) : ""
  );
  const [offerMinQuantity, setOfferMinQuantity] = useState(
    editing?.offer?.minQuantity ? String(editing.offer.minQuantity) : ""
  );
  const [offerMessage, setOfferMessage] = useState(editing?.offer?.message || "");

  // Custom attributes
  const [customAttributes, setCustomAttributes] = useState<CustomAttributeInput[]>(() => {
    const saved = Array.isArray(editing?.productDetails?.customAttributes)
      ? editing!.productDetails!.customAttributes.filter(
          (a: any) => a && typeof a.name === "string" && typeof a.value === "string"
        )
      : [];
    return saved.length
      ? saved.map((a: any, i: number) => ({
          key: `saved-${i}-${Date.now()}`,
          name: a.name,
          value: a.value,
        }))
      : [{ key: "attribute-1", name: "", value: "" }];
  });

  // Delivery & Lead Time
  const savedDelivery = editing?.productDetails?.deliveryTerms || {};
  const [deliveryDestination, setDeliveryDestination] = useState(
    typeof savedDelivery.destination === "string" ? savedDelivery.destination : "IN"
  );
  const [deliveryTiers, setDeliveryTiers] = useState<DeliveryTierInput[]>(() => {
    const saved = Array.isArray(savedDelivery.tiers)
      ? savedDelivery.tiers.map((tier: any, idx: number) => ({
          key: `delivery-saved-${idx}-${Date.now()}`,
          minQuantity: String(tier.minQuantity ?? ""),
          leadTimeDays: String(tier.leadTimeDays ?? ""),
          negotiable: Boolean(tier.negotiable),
        }))
      : [];
    return saved.length ? saved : [createDeliveryTier()];
  });
  const [shippingNote, setShippingNote] = useState(
    typeof savedDelivery.shippingNote === "string"
      ? savedDelivery.shippingNote
      : "Shipping fee and delivery date to be negotiated. Chat with supplier now."
  );

  // A1 Content
  const savedA1 = editing?.productDetails?.a1Content || {};
  const [a1HeroImage, setA1HeroImage] = useState<string | null>(
    typeof savedA1.heroImageUrl === "string" ? savedA1.heroImageUrl : null
  );
  const [a1Tiles, setA1Tiles] = useState<A1TileInput[]>(() => {
    const saved = Array.isArray(savedA1.tiles) ? savedA1.tiles : [];
    return saved
      .filter((t: any) => typeof t?.imageUrl === "string")
      .slice(0, A1_MAX_IMAGES - 1)
      .map((t: any, i: number) => ({
        key: typeof t.key === "string" ? t.key : `a1-saved-${i}`,
        image: t.imageUrl,
      }));
  });

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const addCustomSize = () => {
    const val = customSize.trim().toUpperCase();
    if (val && !selectedSizes.includes(val)) {
      setSelectedSizes((curr) => [...curr, val]);
    }
    setCustomSize("");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    const finalSubCategory =
      isTrims && subCategory === "Other" ? trimCustomType.trim() : subCategory.trim();
    if (!photo) return setError("Please upload a main product photo.");
    if (name.trim().length < 2) return setError("Enter a product name with at least 2 characters.");
    if (!finalSubCategory) return setError("Select a product subcategory.");
    if (isTrims && !(TRIM_PRICE_UNITS as readonly string[]).includes(trimUnit)) {
      return setError("Select a valid trims price unit.");
    }
    if (isTrims && trimColors.split(",").filter((v) => v.trim()).length > 40) {
      return setError("You can add up to 40 colours.");
    }
    if (
      isTrims &&
      trimAvailableQuantity.trim() &&
      (!Number.isFinite(Number(trimAvailableQuantity)) || Number(trimAvailableQuantity) <= 0)
    ) {
      return setError("Available quantity must be greater than zero or left blank.");
    }
    if (
      isTrims &&
      trimSampleAvailable &&
      trimSamplePrice.trim() &&
      (!Number.isFinite(Number(trimSamplePrice)) || Number(trimSamplePrice) <= 0)
    ) {
      return setError("Sample price must be greater than zero or left blank.");
    }
    if (!description.trim()) return setError("Add a short product description.");
    if (!priceTiers.length || priceTiers.length > 5) {
      return setError("Add between 1 and 5 quantity-based price tiers.");
    }

    const normalizedTiers = priceTiers.map((t) => ({
      minQuantity: Number(t.minQuantity),
      unitPrice: Number(t.unitPrice),
    }));
    if (
      normalizedTiers.some(
        (t) =>
          !Number.isInteger(t.minQuantity) ||
          t.minQuantity <= 0 ||
          !Number.isFinite(t.unitPrice) ||
          t.unitPrice <= 0
      )
    ) {
      return setError("Each tier needs a valid whole-number quantity and price greater than zero.");
    }
    if (normalizedTiers.some((t, i) => i > 0 && t.minQuantity <= normalizedTiers[i - 1].minQuantity)) {
      return setError("Each next price tier must have a higher minimum quantity than the previous tier.");
    }

    if (offerEnabled) {
      const discount = Number(offerDiscountValue);
      const start = new Date(`${offerStartDate}T00:00:00.000Z`);
      const end = new Date(`${offerEndDate}T23:59:59.999Z`);
      if (
        !Number.isFinite(discount) ||
        discount <= 0 ||
        (offerDiscountType === "PERCENTAGE" && discount >= 100)
      ) {
        return setError("Enter a valid offer discount value. Percentage must be under 100%.");
      }
      if (
        !/^\d{4}-\d{2}-\d{2}$/.test(offerStartDate) ||
        !/^\d{4}-\d{2}-\d{2}$/.test(offerEndDate) ||
        Number.isNaN(start.getTime()) ||
        Number.isNaN(end.getTime()) ||
        end <= start
      ) {
        return setError("Enter valid offer dates and ensure End Date is after Start Date.");
      }
      if (
        offerMinQuantity.trim() &&
        (!Number.isInteger(Number(offerMinQuantity)) || Number(offerMinQuantity) <= 0)
      ) {
        return setError("Offer minimum quantity must be a positive whole number.");
      }
    }

    const enteredAttrs = customAttributes.map((a) => ({
      name: a.name.trim(),
      value: a.value.trim(),
    }));
    if (enteredAttrs.some((a) => Boolean(a.name) !== Boolean(a.value))) {
      return setError("For each custom attribute, enter both its name and value, or leave both empty.");
    }
    const validAttrs = enteredAttrs.filter((a) => a.name && a.value);
    if (validAttrs.length > 30) return setError("You can add up to 30 custom attributes.");
    const attrNames = validAttrs.map((a) => a.name.toLowerCase());
    if (new Set(attrNames).size !== attrNames.length) {
      return setError("Each custom attribute name must be unique.");
    }

    const enteredDelivery = deliveryTiers.filter(
      (t) => t.minQuantity.trim() || t.leadTimeDays.trim() || t.negotiable
    );
    if (enteredDelivery.some((t) => !t.minQuantity.trim() || (!t.negotiable && !t.leadTimeDays.trim()))) {
      return setError("Enter both minimum quantity and lead time, or mark lead time as negotiable.");
    }
    const normalizedDelivery = enteredDelivery.map((t) => ({
      minQuantity: Number(t.minQuantity),
      ...(t.negotiable ? { negotiable: true } : { leadTimeDays: Number(t.leadTimeDays) }),
    }));
    if (
      normalizedDelivery.some(
        (t) =>
          !Number.isInteger(t.minQuantity) ||
          t.minQuantity <= 0 ||
          ("leadTimeDays" in t && (!Number.isInteger(t.leadTimeDays) || (t.leadTimeDays ?? 0) <= 0))
      )
    ) {
      return setError("Delivery minimum quantities and lead-time days must be positive whole numbers.");
    }
    if (
      normalizedDelivery.some(
        (t, idx) => idx > 0 && t.minQuantity <= normalizedDelivery[idx - 1].minQuantity
      )
    ) {
      return setError("Each next delivery tier must have a higher minimum quantity.");
    }

    const a1Drafts = a1Tiles.filter((t) => Boolean(t.image));
    if (a1Tiles.some((t) => !t.image)) {
      return setError("Upload a photo in every added A1 slot or remove the empty slot.");
    }
    const hasA1 = Boolean(a1HeroImage || a1Drafts.length);
    if (hasA1 && !a1HeroImage) {
      return setError("Upload the main A1 banner image before saving A1 photos.");
    }

    setSaving(true);
    try {
      const mainImageUrl = await uploadImageAsset(photo, "product-main");
      const additionalImageUrls: string[] = [];
      for (let i = 0; i < extraPhotos.length; i += 1) {
        additionalImageUrls.push(await uploadImageAsset(extraPhotos[i], `product-${i + 1}`));
      }
      const a1HeroUrl =
        hasA1 && a1HeroImage ? await uploadImageAsset(a1HeroImage, "product-a1-hero") : null;
      const a1UploadedTiles: { key: string; imageUrl: string }[] = [];
      for (const tile of a1Drafts) {
        if (!tile.image) continue;
        a1UploadedTiles.push({
          key: tile.key,
          imageUrl: await uploadImageAsset(tile.image, `product-${tile.key}`),
        });
      }

      const firstTier = normalizedTiers[0];
      const payload = {
        name: name.trim(),
        itemType: finalSubCategory,
        businessCategory,
        description: description.trim(),
        moq: firstTier.minQuantity,
        unitPrice: firstTier.unitPrice,
        maxUnitPrice: firstTier.unitPrice,
        currency: "INR",
        imageUrl: mainImageUrl,
        additionalImageUrls,
        material: isTrims ? trimMaterial.trim() || undefined : undefined,
        colors: isTrims
          ? trimColors
              .split(",")
              .map((v) => v.trim())
              .filter(Boolean)
          : [],
        priceTiers: normalizedTiers,
        offer: offerEnabled
          ? {
              discountType: offerDiscountType,
              discountValue: Number(offerDiscountValue),
              startsAt: new Date(`${offerStartDate}T00:00:00`).toISOString(),
              endsAt: new Date(`${offerEndDate}T23:59:59.999`).toISOString(),
              ...(offerMinQuantity.trim() ? { minQuantity: Number(offerMinQuantity) } : {}),
              ...(offerMessage.trim() ? { message: offerMessage.trim() } : {}),
              isActive: true,
            }
          : null,
        sizes: businessCategory === "Garments" ? selectedSizes : [],
        customization: isTrims
          ? Boolean(
              trimCustomColours || trimCustomSize || trimCustomLogo || trimPrinting || trimPrivateLabel
            )
          : false,
        ...(isTrims
          ? {
              trimDetails: {
                ...savedTrim,
                material: trimMaterial.trim(),
                size: trimDimension.trim(),
                width: trimWidth.trim(),
                thickness: trimThickness.trim(),
                finish: trimFinish.trim(),
                shape: trimShape.trim(),
                priceUnit: trimUnit,
                colors: trimColors
                  .split(",")
                  .map((v) => v.trim())
                  .filter(Boolean),
                customColours: trimCustomColours,
                customSize: trimCustomSize,
                customLogo: trimCustomLogo,
                printing: trimPrinting,
                privateLabel: trimPrivateLabel,
                stockType: trimStockType,
                availableQuantity: trimAvailableQuantity.trim()
                  ? Number(trimAvailableQuantity)
                  : undefined,
                sampleAvailable: trimSampleAvailable,
                samplePrice: trimSamplePrice.trim() ? Number(trimSamplePrice) : undefined,
                leadTime: trimLeadTime.trim() || undefined,
                packaging: trimPackaging.trim() || undefined,
                notes: trimNotes.trim() || undefined,
              },
            }
          : {}),
        productDetails: {
          ...(editing?.productDetails || {}),
          customAttributes: validAttrs,
          deliveryTerms: {
            destination: deliveryDestination.trim().toUpperCase() || "IN",
            tiers: normalizedDelivery,
            shippingNote: shippingNote.trim(),
          },
          a1Content:
            hasA1 && a1HeroUrl ? { heroImageUrl: a1HeroUrl, tiles: a1UploadedTiles } : null,
        },
      };

      if (editing) {
        await api.patch(`/catalog-items/${encodeURIComponent(editing.id)}`, payload);
      } else {
        await api.post("/catalog-items", { organizationId, ...payload });
      }
      await onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save product.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[75] flex flex-col bg-[#FDFCF8] md:hidden">
      <SupplierConstantMobileHeader />
      <div className="flex min-h-[48px] items-center justify-between border-b border-[#F8E0C8] bg-white px-3.5 py-2">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#FDF6EA] text-[#D68B0E]">
            <span className="material-symbols-outlined text-[18px]">
              {isTrims ? "sell" : "checkroom"}
            </span>
          </div>
          <p className="text-[14px] font-extrabold text-[#17181C]">
            {editing
              ? `Edit ${isTrims ? "Trim" : businessCategory === "Sampling" ? "Sample" : "Product"}`
              : `Add ${isTrims ? "Trim" : "New Product"}`}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close product form"
          className="flex h-9 w-9 items-center justify-center rounded-full text-[#17181C] active:bg-[#FDF6EA]"
        >
          <span className="material-symbols-outlined text-[22px]">close</span>
        </button>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-1 flex-col min-h-0">
        <div className="flex-1 overflow-y-auto px-3.5 py-3.5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-[19px] font-black text-[#17181C]">
              {editing
                ? `Edit ${isTrims ? "Trim" : "Product"}`
                : `Add ${isTrims ? "Trim" : "New Product"}`}
            </h2>
            <span className="text-[11px] font-extrabold text-[#D68B0E]">Step 1 of 2</span>
          </div>

          {error && (
            <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-3 text-[12px] font-semibold text-[#B91C1C]">
              {error}
            </div>
          )}

          {/* Section 1: Basic Product Information */}
          <div className="rounded-[17px] border border-[#F8E0C8] bg-white p-3.5 shadow-[0_2px_8px_rgba(214,139,14,0.06)] space-y-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#D68B0E] text-[14px] font-black text-white">
                1
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="text-[15px] font-extrabold text-[#17181C]">Basic Product Information</h3>
                <p className="text-[11px] text-[#5C5852]">
                  Add the essential details about your {isTrims ? "trim" : "product"}.
                </p>
              </div>
              <span className="rounded-full bg-[#FDF6EA] px-2.5 py-1 text-[10px] font-extrabold text-[#D68B0E]">
                Required
              </span>
            </div>

            <div>
              <p className="mb-1.5 text-[12px] font-extrabold text-[#17181C]">
                Product Photos <span className="text-[#D92D20]">*</span>
              </p>
              <div className="grid grid-cols-[1fr_1.2fr] gap-2.5">
                <div>
                  <p className="text-[10.5px] font-extrabold text-[#17181C]">
                    Main Photo <span className="text-[#D92D20]">*</span>
                  </p>
                  <p className="my-1 rounded bg-[#FDF6EA] px-1.5 py-0.5 text-[9.5px] font-bold text-[#D68B0E]">
                    1200 × 1200 px • 1:1
                  </p>
                  <label className="relative flex h-32 w-full cursor-pointer items-center justify-center overflow-hidden rounded-[11px] border border-[#E9DCCB] bg-[#FDFCF8]">
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="sr-only"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (file) {
                          try {
                            setPhoto(await fileToDataUrl(file));
                            setError("");
                          } catch (err) {
                            setError(err instanceof Error ? err.message : "Could not read photo.");
                          }
                        }
                        e.target.value = "";
                      }}
                    />
                    {photo ? (
                      <>
                        <img
                          src={resolveCatalogMediaUrl(photo)}
                          alt="Main product"
                          className="h-full w-full object-contain"
                        />
                        <span className="absolute left-1.5 top-1.5 rounded bg-[#D68B0E] px-1.5 py-0.5 text-[8.5px] font-black text-white">
                          MAIN
                        </span>
                      </>
                    ) : (
                      <div className="flex flex-col items-center gap-1 text-center px-2">
                        <span className="material-symbols-outlined text-[26px] text-[#D68B0E]">add_a_photo</span>
                        <span className="text-[10.5px] font-extrabold text-[#D68B0E]">Choose Main Photo</span>
                      </div>
                    )}
                  </label>
                </div>

                <div>
                  <p className="text-[10.5px] font-extrabold text-[#17181C]">
                    Additional Photos (Up to 8)
                  </p>
                  <p className="my-1 rounded bg-[#FDF6EA] px-1.5 py-0.5 text-[9.5px] font-bold text-[#D68B0E]">
                    1200 × 1200 px • 1:1
                  </p>
                  <div className="flex h-32 gap-1.5 overflow-x-auto pb-1">
                    {extraPhotos.map((uri, idx) => (
                      <div
                        key={`${idx}-${uri.slice(0, 12)}`}
                        className="relative h-full w-16 shrink-0 overflow-hidden rounded-[9px] border border-[#E9DCCB] bg-[#FDFCF8]"
                      >
                        <img
                          src={resolveCatalogMediaUrl(uri)}
                          alt={`Extra ${idx + 1}`}
                          className="h-full w-full object-contain"
                        />
                        <button
                          type="button"
                          onClick={() => setExtraPhotos((curr) => curr.filter((_, i) => i !== idx))}
                          aria-label="Remove photo"
                          className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-white text-[#B42318] shadow"
                        >
                          <span className="material-symbols-outlined text-[13px]">delete</span>
                        </button>
                      </div>
                    ))}
                    {extraPhotos.length < 8 && (
                      <label className="flex h-full w-[72px] shrink-0 cursor-pointer flex-col items-center justify-center gap-1 rounded-[9px] border border-dashed border-[#D68B0E] bg-[#FDFCF8] text-center px-1">
                        <input
                          type="file"
                          multiple
                          accept="image/jpeg,image/png,image/webp"
                          className="sr-only"
                          onChange={async (e) => {
                            if (e.target.files?.length) {
                              const room = 8 - extraPhotos.length;
                              try {
                                const list = await Promise.all(
                                  Array.from(e.target.files).slice(0, room).map((f) => fileToDataUrl(f))
                                );
                                setExtraPhotos((curr) => [...curr, ...list].slice(0, 8));
                              } catch (err) {
                                setError(err instanceof Error ? err.message : "Could not read photos.");
                              }
                            }
                            e.target.value = "";
                          }}
                        />
                        <span className="material-symbols-outlined text-[20px] text-[#D68B0E]">add_circle</span>
                        <span className="text-[9.5px] font-extrabold text-[#D68B0E]">Add Photos</span>
                      </label>
                    )}
                  </div>
                </div>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[12px] font-extrabold text-[#17181C]">
                Product Name <span className="text-[#D92D20]">*</span>
              </label>
              <input
                type="text"
                maxLength={120}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={
                  isTrims
                    ? "e.g. Premium Metal Zipper"
                    : businessCategory === "Sampling"
                      ? "e.g. Pre-Production Denim Jacket Sample"
                      : "e.g. Men's Cable Knit Sweater – Premium Cotton Pullover"
                }
                className="h-10 w-full rounded-[9px] border border-[#E9DCCB] bg-white px-3 text-[13px] text-[#17181C] outline-none focus:border-[#D68B0E]"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block text-[12px] font-extrabold text-[#17181C]">
                  Category <span className="text-[#D92D20]">*</span>
                </label>
                <div className="flex h-10 items-center gap-1.5 rounded-[9px] border border-[#E9DCCB] bg-[#FDFCF8] px-2.5 text-[12px] font-extrabold text-[#17181C]">
                  <span className="material-symbols-outlined text-[16px] text-[#D68B0E]">sell</span>
                  {businessCategory}
                </div>
              </div>
              <div>
                <label className="mb-1 block text-[12px] font-extrabold text-[#17181C]">
                  Subcategory <span className="text-[#D92D20]">*</span>
                </label>
                <select
                  value={subCategory}
                  onChange={(e) => {
                    setSubCategory(e.target.value);
                    if (e.target.value !== "Other") setTrimCustomType("");
                  }}
                  className="h-10 w-full rounded-[9px] border border-[#E9DCCB] bg-white px-2.5 text-[12px] font-bold text-[#17181C] outline-none focus:border-[#D68B0E]"
                >
                  <option value="">
                    {isTrims
                      ? "Select trims category"
                      : businessCategory === "Sampling"
                        ? "Select sample type"
                        : "Select garment subcategory"}
                  </option>
                  {categoryOptions.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {isTrims && subCategory === "Other" && (
              <div>
                <label className="mb-1 block text-[12px] font-extrabold text-[#17181C]">
                  Custom Trims Category <span className="text-[#D92D20]">*</span>
                </label>
                <input
                  type="text"
                  value={trimCustomType}
                  onChange={(e) => setTrimCustomType(e.target.value)}
                  placeholder="Enter custom trims category"
                  className="h-10 w-full rounded-[9px] border border-[#E9DCCB] bg-white px-3 text-[13px] text-[#17181C] outline-none focus:border-[#D68B0E]"
                />
              </div>
            )}

            <div>
              <label className="mb-1 block text-[12px] font-extrabold text-[#17181C]">
                Description <span className="text-[#D92D20]">*</span>
              </label>
              <textarea
                rows={3}
                maxLength={4000}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={
                  isTrims
                    ? "Describe the trim, material, finish and intended use..."
                    : "Describe the product, material, finish and intended use..."
                }
                className="w-full rounded-[9px] border border-[#E9DCCB] bg-white p-2.5 text-[12.5px] text-[#17181C] outline-none focus:border-[#D68B0E]"
              />
            </div>
          </div>

          {/* Section 2: Pricing & Bulk Orders */}
          <div className="rounded-[17px] border border-[#F8E0C8] bg-white p-3.5 shadow-[0_2px_8px_rgba(214,139,14,0.06)] space-y-2.5">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#D68B0E] text-[14px] font-black text-white">
                2
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="text-[15px] font-extrabold text-[#17181C]">Pricing &amp; Bulk Orders</h3>
                <p className="text-[11px] text-[#5C5852]">
                  Set quantity-based pricing for your {isTrims ? "trim" : "product"}.
                </p>
              </div>
              <span className="rounded-full bg-[#FDF6EA] px-2.5 py-1 text-[10px] font-extrabold text-[#D68B0E]">
                Required
              </span>
            </div>

            <p className="text-[12px] font-extrabold text-[#17181C]">
              Bulk Pricing (Quantity-Based Pricing) <span className="text-[#D92D20]">*</span>
            </p>
            <p className="text-[11px] text-[#5C5852]">
              Add price tiers for different order quantities. Buyers see the best price based on quantity.
            </p>

            <div className="space-y-2">
              {priceTiers.map((tier, index) => (
                <div
                  key={tier.key}
                  className="flex items-end gap-1.5 rounded-[10px] border border-[#F3EADB] bg-[#FDFCF8] p-2"
                >
                  <span className="mb-2 shrink-0 rounded-md bg-[#F8E0C8] px-2 py-1 text-[10px] font-black text-[#A85A00]">
                    T{index + 1}
                  </span>
                  <div className="min-w-0 flex-[1.35]">
                    <label className="mb-1 block text-[9.5px] font-bold text-[#17181C]">
                      Minimum Quantity (MOQ)
                    </label>
                    <div className="flex h-10 overflow-hidden rounded-[8px] border border-[#E9DCCB] bg-white">
                      <input
                        type="number"
                        value={tier.minQuantity}
                        onChange={(e) =>
                          setPriceTiers((curr) =>
                            curr.map((row) =>
                              row.key === tier.key
                                ? { ...row, minQuantity: e.target.value.replace(/[^0-9]/g, "") }
                                : row
                            )
                          )
                        }
                        placeholder="100"
                        className="w-full min-w-0 px-2 text-[12px] text-[#17181C] outline-none"
                      />
                      <span className="flex items-center border-l border-[#E9DCCB] bg-[#FDFCF8] px-2 text-[10px] font-semibold text-[#3F3D39]">
                        {isTrims ? `${trimUnit.toLowerCase()}s` : "pieces"}
                      </span>
                    </div>
                  </div>
                  <div className="min-w-0 flex-1">
                    <label className="mb-1 block text-[9.5px] font-bold text-[#17181C]">
                      Price / {isTrims ? trimUnit : "Piece"} (₹)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      value={tier.unitPrice}
                      onChange={(e) =>
                        setPriceTiers((curr) =>
                          curr.map((row) =>
                            row.key === tier.key
                              ? { ...row, unitPrice: e.target.value.replace(/[^0-9.]/g, "") }
                              : row
                          )
                        )
                      }
                      placeholder="1696.43"
                      className="h-10 w-full rounded-[8px] border border-[#E9DCCB] bg-white px-2 text-[12px] text-[#17181C] outline-none focus:border-[#D68B0E]"
                    />
                  </div>
                  {priceTiers.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setPriceTiers((curr) => curr.filter((row) => row.key !== tier.key))
                      }
                      aria-label={`Remove tier ${index + 1}`}
                      className="flex h-10 w-8 shrink-0 items-center justify-center rounded-[8px] border border-[#E9DCCB] bg-white text-[#5C5852]"
                    >
                      <span className="material-symbols-outlined text-[17px]">delete</span>
                    </button>
                  )}
                </div>
              ))}
            </div>

            {priceTiers.length < 5 && (
              <button
                type="button"
                onClick={() => setPriceTiers((curr) => [...curr, createTier()])}
                className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-[11px] border border-dashed border-[#D68B0E] bg-[#FDFCF8] text-[11.5px] font-extrabold text-[#D68B0E]"
              >
                + Add Another Price Tier <span className="text-[#5C5852] font-medium">(Up to 5)</span>
              </button>
            )}
          </div>

          {/* Product Offer */}
          <ProductOfferSection
            subtitle="Optional promotion for this product. You can add or change it later."
            offerEnabled={offerEnabled}
            onToggleEnabled={() => setOfferEnabled((v) => !v)}
            discountType={offerDiscountType}
            onChangeDiscountType={setOfferDiscountType}
            discountValue={offerDiscountValue}
            onChangeDiscountValue={setOfferDiscountValue}
            startDate={offerStartDate}
            onChangeStartDate={setOfferStartDate}
            endDate={offerEndDate}
            onChangeEndDate={setOfferEndDate}
            minQuantity={offerMinQuantity}
            onChangeMinQuantity={setOfferMinQuantity}
            message={offerMessage}
            onChangeMessage={setOfferMessage}
            messagePlaceholder="e.g. Year-end offer on this product"
          />

          {/* Category-Specific Specs: Trims Specifications & Customization VS Garments/Sampling Sizes */}
          {isTrims ? (
            <>
              <div className="rounded-[17px] border border-[#F8E0C8] bg-white p-3.5 shadow-[0_2px_8px_rgba(214,139,14,0.06)] space-y-2.5">
                <div>
                  <h3 className="text-[15px] font-extrabold text-[#17181C]">Trim Specifications</h3>
                  <p className="text-[11px] text-[#5C5852]">
                    Add material, dimensions, finish and colour details.
                  </p>
                </div>

                <div>
                  <label className="mb-1 block text-[11.5px] font-bold text-[#17181C]">Material</label>
                  <input
                    type="text"
                    value={trimMaterial}
                    onChange={(e) => setTrimMaterial(e.target.value)}
                    placeholder="e.g. Zinc Alloy, Polyester, Nylon"
                    className="h-10 w-full rounded-[9px] border border-[#E9DCCB] bg-white px-3 text-[12.5px] text-[#17181C] outline-none focus:border-[#D68B0E]"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[11.5px] font-bold text-[#17181C]">
                    Size / Dimensions
                  </label>
                  <input
                    type="text"
                    value={trimDimension}
                    onChange={(e) => setTrimDimension(e.target.value)}
                    placeholder="e.g. 5 inch, 20 mm"
                    className="h-10 w-full rounded-[9px] border border-[#E9DCCB] bg-white px-3 text-[12.5px] text-[#17181C] outline-none focus:border-[#D68B0E]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="mb-1 block text-[11.5px] font-bold text-[#17181C]">Width</label>
                    <input
                      type="text"
                      value={trimWidth}
                      onChange={(e) => setTrimWidth(e.target.value)}
                      placeholder="e.g. 10 mm"
                      className="h-10 w-full rounded-[9px] border border-[#E9DCCB] bg-white px-3 text-[12.5px] text-[#17181C] outline-none focus:border-[#D68B0E]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11.5px] font-bold text-[#17181C]">Thickness</label>
                    <input
                      type="text"
                      value={trimThickness}
                      onChange={(e) => setTrimThickness(e.target.value)}
                      placeholder="e.g. 2 mm"
                      className="h-10 w-full rounded-[9px] border border-[#E9DCCB] bg-white px-3 text-[12.5px] text-[#17181C] outline-none focus:border-[#D68B0E]"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-[11.5px] font-bold text-[#17181C]">Finish</label>
                  <input
                    type="text"
                    value={trimFinish}
                    onChange={(e) => setTrimFinish(e.target.value)}
                    placeholder="e.g. Matte, Glossy, Antique Silver"
                    className="h-10 w-full rounded-[9px] border border-[#E9DCCB] bg-white px-3 text-[12.5px] text-[#17181C] outline-none focus:border-[#D68B0E]"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[11.5px] font-bold text-[#17181C]">
                    Shape / Design
                  </label>
                  <input
                    type="text"
                    value={trimShape}
                    onChange={(e) => setTrimShape(e.target.value)}
                    placeholder="e.g. Round, Flat, Custom"
                    className="h-10 w-full rounded-[9px] border border-[#E9DCCB] bg-white px-3 text-[12.5px] text-[#17181C] outline-none focus:border-[#D68B0E]"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[11.5px] font-bold text-[#17181C]">
                    Price Unit
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {TRIM_PRICE_UNITS.map((unit) => {
                      const active = trimUnit === unit;
                      return (
                        <button
                          key={unit}
                          type="button"
                          onClick={() => setTrimUnit(unit)}
                          className={`rounded-[10px] border px-3 py-1.5 text-[12px] font-bold ${
                            active
                              ? "border-[#D68B0E] bg-[#FDF6EA] text-[#D68B0E]"
                              : "border-[#E9DCCB] bg-white text-[#17181C]"
                          }`}
                        >
                          {unit}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-[11.5px] font-bold text-[#17181C]">
                    Available Colours (comma separated)
                  </label>
                  <input
                    type="text"
                    value={trimColors}
                    onChange={(e) => setTrimColors(e.target.value)}
                    placeholder="Black, Silver, Gold"
                    className="h-10 w-full rounded-[9px] border border-[#E9DCCB] bg-white px-3 text-[12.5px] text-[#17181C] outline-none focus:border-[#D68B0E]"
                  />
                </div>
              </div>

              <div className="rounded-[17px] border border-[#F8E0C8] bg-white p-3.5 shadow-[0_2px_8px_rgba(214,139,14,0.06)] space-y-2.5">
                <div>
                  <h3 className="text-[15px] font-extrabold text-[#17181C]">
                    Customization &amp; Availability
                  </h3>
                  <p className="text-[11px] text-[#5C5852]">
                    Set trim customization options, stock and sample details.
                  </p>
                </div>

                <div className="space-y-1">
                  {[
                    { label: "Custom Colours", checked: trimCustomColours, set: setTrimCustomColours },
                    { label: "Custom Size", checked: trimCustomSize, set: setTrimCustomSize },
                    { label: "Custom Logo / Branding", checked: trimCustomLogo, set: setTrimCustomLogo },
                    { label: "Printing / Embossing", checked: trimPrinting, set: setTrimPrinting },
                    { label: "Private Label Support", checked: trimPrivateLabel, set: setTrimPrivateLabel },
                  ].map((opt) => (
                    <button
                      key={opt.label}
                      type="button"
                      onClick={() => opt.set((curr) => !curr)}
                      className="flex w-full items-center gap-2 py-1 text-left"
                    >
                      <GoldenCheckboxIcon checked={opt.checked} />
                      <span className="text-[12px] font-bold text-[#3F3D39]">{opt.label}</span>
                    </button>
                  ))}
                </div>

                <div>
                  <label className="mb-1 block text-[11.5px] font-bold text-[#17181C]">
                    Stock Availability
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {[
                      { label: "Ready Stock", value: "READY_STOCK" as const },
                      { label: "Made to Order", value: "MADE_TO_ORDER" as const },
                    ].map((opt) => {
                      const active = trimStockType === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => setTrimStockType(opt.value)}
                          className={`rounded-[10px] border px-3 py-1.5 text-[12px] font-bold ${
                            active
                              ? "border-[#D68B0E] bg-[#FDF6EA] text-[#D68B0E]"
                              : "border-[#E9DCCB] bg-white text-[#17181C]"
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-[11.5px] font-bold text-[#17181C]">
                    Available Quantity ({trimUnit})
                  </label>
                  <input
                    type="number"
                    value={trimAvailableQuantity}
                    onChange={(e) => setTrimAvailableQuantity(e.target.value.replace(/[^0-9.]/g, ""))}
                    placeholder="e.g. 5000"
                    className="h-10 w-full rounded-[9px] border border-[#E9DCCB] bg-white px-3 text-[12.5px] text-[#17181C] outline-none focus:border-[#D68B0E]"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => setTrimSampleAvailable((v) => !v)}
                  className="flex items-center gap-2 py-1 text-left"
                >
                  <GoldenCheckboxIcon checked={trimSampleAvailable} />
                  <span className="text-[12px] font-bold text-[#3F3D39]">Sample Available</span>
                </button>

                {trimSampleAvailable && (
                  <input
                    type="number"
                    step="0.01"
                    value={trimSamplePrice}
                    onChange={(e) => setTrimSamplePrice(e.target.value.replace(/[^0-9.]/g, ""))}
                    placeholder="Sample price (optional)"
                    className="h-10 w-full rounded-[9px] border border-[#E9DCCB] bg-white px-3 text-[12.5px] text-[#17181C] outline-none focus:border-[#D68B0E]"
                  />
                )}

                <div>
                  <label className="mb-1 block text-[11.5px] font-bold text-[#17181C]">
                    Production Lead Time
                  </label>
                  <input
                    type="text"
                    value={trimLeadTime}
                    onChange={(e) => setTrimLeadTime(e.target.value)}
                    placeholder="e.g. 7–10 days"
                    className="h-10 w-full rounded-[9px] border border-[#E9DCCB] bg-white px-3 text-[12.5px] text-[#17181C] outline-none focus:border-[#D68B0E]"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[11.5px] font-bold text-[#17181C]">
                    Packaging Details
                  </label>
                  <input
                    type="text"
                    value={trimPackaging}
                    onChange={(e) => setTrimPackaging(e.target.value)}
                    placeholder="e.g. 100 pieces per packet"
                    className="h-10 w-full rounded-[9px] border border-[#E9DCCB] bg-white px-3 text-[12.5px] text-[#17181C] outline-none focus:border-[#D68B0E]"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[11.5px] font-bold text-[#17181C]">
                    Additional Notes
                  </label>
                  <textarea
                    rows={2}
                    value={trimNotes}
                    onChange={(e) => setTrimNotes(e.target.value)}
                    placeholder="Any other product information"
                    className="w-full rounded-[9px] border border-[#E9DCCB] bg-white p-2.5 text-[12.5px] text-[#17181C] outline-none focus:border-[#D68B0E]"
                  />
                </div>
              </div>
            </>
          ) : (
            <div className="rounded-[17px] border border-[#F8E0C8] bg-white p-3.5 shadow-[0_2px_8px_rgba(214,139,14,0.06)] space-y-2.5">
              <div>
                <h3 className="text-[15px] font-extrabold text-[#17181C]">Size</h3>
                <p className="text-[11px] text-[#5C5852]">
                  Select the available sizes for this product.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {STANDARD_GARMENT_SIZES.map((sz) => {
                  const active = selectedSizes.includes(sz);
                  return (
                    <button
                      key={sz}
                      type="button"
                      onClick={() =>
                        setSelectedSizes((curr) =>
                          curr.includes(sz) ? curr.filter((x) => x !== sz) : [...curr, sz]
                        )
                      }
                      className={`flex min-h-[38px] items-center gap-1.5 rounded-[10px] border px-2.5 text-[12px] font-bold ${
                        active
                          ? "border-[#D68B0E] bg-[#FDF6EA] text-[#D68B0E]"
                          : "border-[#E9DCCB] bg-[#FDFCF8] text-[#17181C]"
                      }`}
                    >
                      <GoldenCheckboxIcon checked={active} />
                      <span>{sz}</span>
                    </button>
                  );
                })}
                {selectedSizes
                  .filter((sz) => !(STANDARD_GARMENT_SIZES as readonly string[]).includes(sz))
                  .map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => setSelectedSizes((curr) => curr.filter((x) => x !== sz))}
                      className="flex min-h-[38px] items-center gap-1.5 rounded-[10px] border border-[#D68B0E] bg-[#FDF6EA] px-2.5 text-[12px] font-bold text-[#D68B0E]"
                    >
                      <GoldenCheckboxIcon checked />
                      <span>{sz}</span>
                    </button>
                  ))}
              </div>
              <div className="flex gap-2 pt-1">
                <input
                  type="text"
                  value={customSize}
                  onChange={(e) => setCustomSize(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addCustomSize();
                    }
                  }}
                  placeholder="Add custom size (e.g. 5XL, Free Size)"
                  className="h-10 flex-1 rounded-[9px] border border-[#E9DCCB] bg-white px-3 text-[12.5px] text-[#17181C] outline-none focus:border-[#D68B0E]"
                />
                <button
                  type="button"
                  disabled={!customSize.trim()}
                  onClick={addCustomSize}
                  className="h-10 rounded-[9px] bg-[#D68B0E] px-4 text-[12px] font-extrabold text-white disabled:opacity-50"
                >
                  + Add
                </button>
              </div>
            </div>
          )}

          {/* Additional Product Attributes */}
          <div className="rounded-[17px] border border-[#F8E0C8] bg-white p-3.5 shadow-[0_2px_8px_rgba(214,139,14,0.06)] space-y-2.5">
            <div>
              <h3 className="text-[15px] font-extrabold text-[#17181C]">
                Additional Product Attributes
              </h3>
              <p className="text-[11px] text-[#5C5852]">
                Add specifications that are unique to this {isTrims ? "trim" : "product"}.
              </p>
            </div>
            <p className="text-[10.5px] text-[#5C5852]">
              {isTrims
                ? "Examples: Material – Zinc Alloy, Finish – Antique Silver, Size – 20 mm."
                : "Examples: Fabric Finish – Anti-Pilling, Knit Type – Cable Knit, Neck Type – Polo."}
            </p>
            {customAttributes.map((attr, index) => (
              <div
                key={attr.key}
                className="rounded-[12px] border border-[#E9DCCB] bg-[#FDFCF8] p-2.5 space-y-2"
              >
                <div className="flex items-center justify-between">
                  <span className="rounded-md bg-[#F8E0C8] px-2 py-0.5 text-[10px] font-extrabold text-[#A85A00]">
                    Attribute {index + 1}
                  </span>
                  {customAttributes.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setCustomAttributes((curr) => curr.filter((r) => r.key !== attr.key))
                      }
                      className="text-[#5C5852] active:text-[#B42318]"
                    >
                      <span className="material-symbols-outlined text-[18px]">delete</span>
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    maxLength={80}
                    value={attr.name}
                    onChange={(e) =>
                      setCustomAttributes((curr) =>
                        curr.map((r) => (r.key === attr.key ? { ...r, name: e.target.value } : r))
                      )
                    }
                    placeholder="e.g. Fabric Finish"
                    className="h-10 rounded-[9px] border border-[#E9DCCB] bg-white px-2.5 text-[12px] text-[#17181C] outline-none focus:border-[#D68B0E]"
                  />
                  <input
                    type="text"
                    maxLength={250}
                    value={attr.value}
                    onChange={(e) =>
                      setCustomAttributes((curr) =>
                        curr.map((r) => (r.key === attr.key ? { ...r, value: e.target.value } : r))
                      )
                    }
                    placeholder="e.g. Anti-Pilling"
                    className="h-10 rounded-[9px] border border-[#E9DCCB] bg-white px-2.5 text-[12px] text-[#17181C] outline-none focus:border-[#D68B0E]"
                  />
                </div>
              </div>
            ))}
            {customAttributes.length < 30 && (
              <button
                type="button"
                onClick={() =>
                  setCustomAttributes((curr) => [
                    ...curr,
                    { key: `attribute-${Date.now()}-${curr.length}`, name: "", value: "" },
                  ])
                }
                className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-[11px] border border-dashed border-[#D68B0E] bg-[#FDFCF8] text-[12px] font-extrabold text-[#D68B0E]"
              >
                + Add Another Attribute <span className="text-[#5C5852] font-medium">(Up to 30)</span>
              </button>
            )}
          </div>

          <DeliveryLeadTimeSection
            destination={deliveryDestination}
            onChangeDestination={setDeliveryDestination}
            tiers={deliveryTiers}
            onChangeTiers={setDeliveryTiers}
            showShippingNote
            shippingNote={shippingNote}
            onChangeShippingNote={setShippingNote}
          />

          <A1ContentSection
            heroImage={a1HeroImage}
            onPickHeroImage={async (file) => {
              try {
                setA1HeroImage(await fileToDataUrl(file));
              } catch (err) {
                setError(err instanceof Error ? err.message : "Unable to read A1 image.");
              }
            }}
            onRemoveHeroImage={() => setA1HeroImage(null)}
            tiles={a1Tiles}
            onPickTileImage={async (tileKey, file) => {
              try {
                const uri = await fileToDataUrl(file);
                setA1Tiles((curr) => curr.map((t) => (t.key === tileKey ? { ...t, image: uri } : t)));
              } catch (err) {
                setError(err instanceof Error ? err.message : "Unable to read A1 tile image.");
              }
            }}
            onAddTileSlot={() => {
              if (a1Tiles.length < A1_MAX_IMAGES - 1) setA1Tiles((curr) => [...curr, createA1Tile()]);
            }}
            onRemoveTileSlot={(key) => setA1Tiles((curr) => curr.filter((t) => t.key !== key))}
          />
        </div>

        <div className="flex items-center gap-2.5 border-t border-[#E9DCCB] bg-white px-3.5 py-2.5 pb-[max(10px,env(safe-area-inset-bottom))]">
          <button
            type="button"
            onClick={onClose}
            className="flex h-11 flex-[0.8] items-center justify-center rounded-full border border-[#D68B0E] text-[13px] font-extrabold text-[#17181C]"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="flex h-11 flex-[1.2] items-center justify-center gap-1.5 rounded-full bg-[#D68B0E] text-[13px] font-extrabold text-white disabled:opacity-60"
          >
            {saving ? "Saving..." : editing ? "Update Product →" : "Save Product →"}
          </button>
        </div>
      </form>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Category Products & Portfolio Listing Screen                               */
/* -------------------------------------------------------------------------- */
export function SupplierCategoryProductsPortfolio({
  organizationId,
  category,
  unreadCount = 0,
  onBack,
  onOpenNotifications,
  onChanged,
}: {
  organizationId: string;
  category: BusinessCategoryName;
  unreadCount?: number;
  onBack: () => void;
  onOpenNotifications: () => void;
  onChanged?: () => Promise<void> | void;
}) {
  const [items, setItems] = useState<CatalogProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<CatalogProduct | null>(null);
  const [confirmDeleteItem, setConfirmDeleteItem] = useState<CatalogProduct | null>(null);

  const load = useCallback(async () => {
    if (!organizationId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const rows = await api.get<CatalogProduct[]>(
        `/catalog-items?organizationId=${encodeURIComponent(organizationId)}&businessCategory=${encodeURIComponent(category)}`
      );
      setItems(Array.isArray(rows) ? rows : []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to load products.");
    } finally {
      setLoading(false);
    }
  }, [organizationId, category]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSaved = async () => {
    await load();
    if (onChanged) await onChanged();
  };

  const confirmDelete = async () => {
    if (!confirmDeleteItem) return;
    setBusy(true);
    try {
      await api.delete(`/catalog-items/${encodeURIComponent(confirmDeleteItem.id)}`);
      setItems((curr) => curr.filter((x) => x.id !== confirmDeleteItem.id));
      setConfirmDeleteItem(null);
      if (onChanged) await onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to delete product.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[35] flex flex-col bg-[#FDFCF8] md:hidden">
      <SupplierCategoryHeader
        title={`${category} Portfolio`}
        unreadCount={unreadCount}
        onBack={onBack}
        onOpenNotifications={onOpenNotifications}
      />

      <div className="flex-1 overflow-y-auto px-3.5 py-4 pb-24 space-y-3">
        <div className="flex justify-center">
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setEditingItem(null);
              setFormOpen(true);
            }}
            className="flex h-11 min-w-[180px] items-center justify-center gap-2 rounded-xl bg-[#D68B0E] px-6 text-[14px] font-black text-white shadow-sm active:opacity-85 disabled:opacity-60"
          >
            <span>+</span>
            <span>{category === "Fabrics" ? "Add Fabric Product" : "Add Product"}</span>
          </button>
        </div>

        <p className="text-center text-[12px] leading-relaxed text-[#5C5852]">
          {category === "Fabrics"
            ? "Showcase each fabric separately with its own images, specifications, pricing and availability."
            : "Add and manage your products. Published changes appear in the buyer marketplace."}
        </p>

        {error && (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-3 text-[12px] font-semibold text-[#B91C1C]">
            <span>{error}</span>
            <button type="button" onClick={() => void load()} className="underline font-bold">
              Retry
            </button>
          </div>
        )}

        {loading ? (
          <div className="grid grid-cols-2 gap-3 pt-1">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="space-y-2">
                <div className="aspect-square animate-pulse rounded-[12px] border border-[#E9DCCB] bg-white" />
                <div className="h-3.5 w-3/4 animate-pulse rounded bg-[#E9DCCB]" />
                <div className="h-3 w-1/2 animate-pulse rounded bg-[#F3EADB]" />
              </div>
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-[#E9DCCB] bg-white px-6 py-10 text-center">
            <span className="material-symbols-outlined text-[40px] text-[#8F877D]">collections</span>
            <p className="mt-2.5 text-[15px] font-extrabold text-[#17181C]">
              No {category.toLowerCase()} products yet
            </p>
            <p className="mt-1 text-[12px] text-[#5C5852]">
              Tap {category === "Fabrics" ? "Add Fabric Product" : "Add Product"} to publish your first listing.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 pt-1">
            {items.map((item) => {
              const img = resolveCatalogMediaUrl(
                item.imageUrl || item.images?.[0]?.imageUrl
              );
              const unit =
                category === "Fabrics"
                  ? String(item.fabricDetails?.priceUnit || "Meter")
                  : category === "Trims"
                    ? String(item.trimDetails?.priceUnit || "Piece").toLowerCase()
                    : "piece";
              const moqUnit =
                category === "Fabrics"
                  ? String(item.fabricDetails?.priceUnit || "Meter").toLowerCase()
                  : category === "Trims"
                    ? String(item.trimDetails?.priceUnit || "Piece").toLowerCase()
                    : "pcs";

              return (
                <article
                  key={item.id}
                  onClick={() => {
                    if (!busy) {
                      setEditingItem(item);
                      setFormOpen(true);
                    }
                  }}
                  className="cursor-pointer space-y-1.5"
                >
                  <div className="relative flex aspect-[1.08] w-full items-center justify-center overflow-hidden rounded-[10px] border border-[#E9DCCB] bg-white p-1">
                    {img ? (
                      <img
                        src={img}
                        alt={item.name}
                        className="h-full w-full object-contain"
                      />
                    ) : (
                      <span className="material-symbols-outlined text-[34px] text-[#8F877D]">image</span>
                    )}

                    <div
                      className="absolute right-1.5 top-1.5 flex items-center gap-1.5"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        disabled={busy}
                        aria-label={`Edit ${item.name}`}
                        onClick={() => {
                          setEditingItem(item);
                          setFormOpen(true);
                        }}
                        className="flex h-7 w-7 items-center justify-center rounded-full bg-white text-[#D68B0E] shadow-sm border border-[#E9DCCB] active:bg-[#FDF6EA]"
                      >
                        <svg viewBox="0 0 24 24" className="h-[15px] w-[15px]" fill="none" aria-hidden="true">
                          <path
                            d="M14.06 9.02L14.98 9.94L5.92 19H5V18.08L14.06 9.02ZM17.66 3C17.41 3 17.15 3.1 16.96 3.29L15.13 5.12L18.88 8.87L20.71 7.04C21.1 6.65 21.1 6.02 20.71 5.63L18.37 3.29C18.17 3.09 17.92 3 17.66 3ZM14.06 6.19L3 17.25V21H6.75L17.81 9.94L14.06 6.19Z"
                            fill="currentColor"
                          />
                        </svg>
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        aria-label={`Delete ${item.name}`}
                        onClick={() => setConfirmDeleteItem(item)}
                        className="flex h-7 w-7 items-center justify-center rounded-full bg-white text-[#B42318] shadow-sm border border-[#E9DCCB] active:bg-[#FEF2F2]"
                      >
                        <svg viewBox="0 0 24 24" className="h-[15px] w-[15px]" fill="none" aria-hidden="true">
                          <path
                            d="M6 19C6 20.1 6.9 21 8 21H16C17.1 21 18 20.1 18 19V7H6V19ZM8 9H16V19H8V9ZM15.5 4L14.5 3H9.5L8.5 4H5V6H19V4H15.5Z"
                            fill="currentColor"
                          />
                        </svg>
                      </button>
                    </div>
                  </div>

                  <p className="truncate text-[13px] font-black text-[#17181C] leading-tight">
                    {item.name}
                  </p>
                  <p className="truncate text-[11px] font-medium text-[#5C5852] leading-tight">
                    {item.itemType}
                  </p>
                  <p className="text-[11px] text-[#5C5852] leading-tight">
                    MOQ: {item.moq || "—"} {moqUnit}
                  </p>
                  <p className="text-[12.5px] font-black text-[#17181C]">
                    ₹{Number(item.unitPrice || 0).toLocaleString("en-IN")} / {unit}
                  </p>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Category-specific Add/Edit Form Modal */}
      {formOpen &&
        (category === "Fabrics" ? (
          <FabricProductFormModal
            organizationId={organizationId}
            editing={editingItem}
            onClose={() => {
              setFormOpen(false);
              setEditingItem(null);
            }}
            onSaved={handleSaved}
          />
        ) : (
          <StandardProductFormModal
            organizationId={organizationId}
            businessCategory={category}
            editing={editingItem}
            onClose={() => {
              setFormOpen(false);
              setEditingItem(null);
            }}
            onSaved={handleSaved}
          />
        ))}

      {/* Delete Confirmation Dialog */}
      {confirmDeleteItem && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/50 p-5 md:hidden"
          onClick={() => !busy && setConfirmDeleteItem(null)}
        >
          <div
            className="w-full max-w-[340px] rounded-2xl border border-[#E9DCCB] bg-white p-5 space-y-3 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-[16px] font-extrabold text-[#17181C]">Remove product?</h3>
            <p className="text-[13px] text-[#5C5852]">
              Remove <strong className="text-[#17181C]">{confirmDeleteItem.name}</strong> from your portfolio?
            </p>
            <div className="flex gap-2.5 pt-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => setConfirmDeleteItem(null)}
                className="flex h-10 flex-1 items-center justify-center rounded-xl border border-[#E9DCCB] text-[13px] font-bold text-[#17181C]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void confirmDelete()}
                className="flex h-10 flex-1 items-center justify-center rounded-xl bg-[#B42318] text-[13px] font-extrabold text-white disabled:opacity-60"
              >
                {busy ? "Removing..." : "Remove"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
