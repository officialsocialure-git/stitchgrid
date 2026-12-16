"use client";

import React from "react";
import { SupplierConstantMobileHeader } from "./SupplierConstantMobileHeader";
import {
  A1_MAX_IMAGES,
  a1PhotoSpec,
  A1TileInput,
  CapabilityMachineItem,
  CapabilityTeamItem,
  DeliveryTierInput,
  resolveCatalogMediaUrl,
  WORKFORCE_STATUS_OPTIONS,
  WorkforceAvailability,
} from "./supplierBusinessCategoriesTypes";

export function SupplierCategoryHeader({
  title,
  unreadCount,
  onBack,
  onOpenNotifications,
}: {
  title?: string;
  unreadCount?: number;
  onBack?: () => void;
  onOpenNotifications?: () => void;
}) {
  return (
    <div className="sticky top-0 z-30 bg-white">
      <SupplierConstantMobileHeader
        unreadCount={unreadCount}
        onOpenNotifications={onOpenNotifications}
      />
      {(onBack || title) && (
        <div className="flex items-center gap-2 border-b border-[#E9DCCB]/80 bg-white px-4 py-2.5">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              aria-label={title ? `Back from ${title}` : "Go back"}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[#17181C] active:bg-[#FDF6EA]"
            >
              <svg viewBox="0 0 24 24" className="h-[20px] w-[20px]" fill="none" aria-hidden="true">
                <path
                  d="M20 11H7.83L13.42 5.41L12 4L4 12L12 20L13.41 18.59L7.83 13H20V11Z"
                  fill="#17181C"
                />
              </svg>
            </button>
          )}
          <span className="truncate text-[14.5px] font-semibold text-[#17181C]">
            {title || "Back to Business Profile"}
          </span>
        </div>
      )}
    </div>
  );
}

export function GoldenCheckboxIcon({ checked }: { checked: boolean }) {
  return checked ? (
    <svg viewBox="0 0 24 24" className="h-[20px] w-[20px] shrink-0" fill="none" aria-hidden="true">
      <rect x="3" y="3" width="18" height="18" rx="4" fill="#D68B0E" />
      <path
        d="M8 12.4L10.9 15.2L16.5 9.2"
        stroke="#FFFFFF"
        strokeWidth="2.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  ) : (
    <svg viewBox="0 0 24 24" className="h-[20px] w-[20px] shrink-0" fill="none" aria-hidden="true">
      <rect x="3.75" y="3.75" width="16.5" height="16.5" rx="3.5" stroke="#8F877D" strokeWidth="1.7" />
    </svg>
  );
}

export function ProductOfferSection({
  subtitle,
  offerEnabled,
  onToggleEnabled,
  discountType,
  onChangeDiscountType,
  discountValue,
  onChangeDiscountValue,
  startDate,
  onChangeStartDate,
  endDate,
  onChangeEndDate,
  minQuantity,
  onChangeMinQuantity,
  message,
  onChangeMessage,
  messagePlaceholder,
}: {
  subtitle: string;
  offerEnabled: boolean;
  onToggleEnabled: () => void;
  discountType: "PERCENTAGE" | "FIXED";
  onChangeDiscountType: (type: "PERCENTAGE" | "FIXED") => void;
  discountValue: string;
  onChangeDiscountValue: (val: string) => void;
  startDate: string;
  onChangeStartDate: (val: string) => void;
  endDate: string;
  onChangeEndDate: (val: string) => void;
  minQuantity: string;
  onChangeMinQuantity: (val: string) => void;
  message: string;
  onChangeMessage: (val: string) => void;
  messagePlaceholder: string;
}) {
  return (
    <div className="rounded-[17px] border border-[#F8E0C8] bg-white p-3.5 shadow-[0_2px_8px_rgba(214,139,14,0.06)] space-y-2.5">
      <div className="flex items-center gap-2.5">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#FDF6EA] text-[#D68B0E]">
          <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" aria-hidden="true">
            <path
              d="M21.41 11.58L12.41 2.58C12.05 2.22 11.55 2 11 2H4C2.9 2 2 2.9 2 4V11C2 11.55 2.22 12.05 2.59 12.42L11.59 21.42C11.95 21.78 12.45 22 13 22C13.55 22 14.05 21.78 14.41 21.41L21.41 14.41C21.78 14.05 22 13.55 22 13C22 12.45 21.77 11.94 21.41 11.58ZM5.5 7C4.67 7 4 6.33 4 5.5C4 4.67 4.67 4 5.5 4C6.33 4 7 4.67 7 5.5C7 6.33 6.33 7 5.5 7Z"
              fill="currentColor"
            />
          </svg>
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="text-[15px] font-extrabold text-[#17181C]">Product Offer</h3>
          <p className="text-[11px] text-[#5C5852]">{subtitle}</p>
        </div>
        <span className="rounded-full bg-[#FDF6EA] px-2.5 py-1 text-[10px] font-extrabold text-[#D68B0E]">
          Optional
        </span>
      </div>

      <button
        type="button"
        onClick={onToggleEnabled}
        className="flex items-center gap-2 py-1 text-left"
      >
        <GoldenCheckboxIcon checked={offerEnabled} />
        <span className="text-[12.5px] font-bold text-[#3F3D39]">Enable Product Offer</span>
      </button>

      {offerEnabled && (
        <div className="space-y-2.5 pt-1">
          <div>
            <label className="mb-1 block text-[11.5px] font-bold text-[#17181C]">Discount Type</label>
            <div className="flex flex-wrap gap-2">
              {[
                { label: "Percentage (%)", value: "PERCENTAGE" as const },
                { label: "Fixed Amount (₹)", value: "FIXED" as const },
              ].map((opt) => {
                const active = discountType === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => onChangeDiscountType(opt.value)}
                    className={`rounded-xl border px-3 py-2 text-[12px] font-bold ${
                      active
                        ? "border-[#D68B0E] bg-[#FDF6EA] text-[#D68B0E]"
                        : "border-[#E9DCCB] bg-white text-[#3F3D39]"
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
              Discount Value <span className="text-[#D92D20]">*</span>
            </label>
            <input
              type="number"
              step="0.01"
              value={discountValue}
              onChange={(e) => onChangeDiscountValue(e.target.value.replace(/[^0-9.]/g, ""))}
              placeholder={discountType === "PERCENTAGE" ? "e.g. 10" : "e.g. 25"}
              className="h-10 w-full rounded-[10px] border border-[#E9DCCB] bg-white px-3 text-[13px] text-[#17181C] outline-none focus:border-[#D68B0E]"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="mb-1 block text-[11px] font-bold text-[#17181C]">
                Start Date <span className="text-[#D92D20]">*</span>
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => onChangeStartDate(e.target.value)}
                className="h-10 w-full rounded-[10px] border border-[#E9DCCB] bg-white px-2.5 text-[12.5px] text-[#17181C] outline-none focus:border-[#D68B0E]"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-bold text-[#17181C]">
                End Date <span className="text-[#D92D20]">*</span>
              </label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => onChangeEndDate(e.target.value)}
                className="h-10 w-full rounded-[10px] border border-[#E9DCCB] bg-white px-2.5 text-[12.5px] text-[#17181C] outline-none focus:border-[#D68B0E]"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-[11.5px] font-bold text-[#17181C]">
              Minimum Quantity (Optional)
            </label>
            <input
              type="number"
              value={minQuantity}
              onChange={(e) => onChangeMinQuantity(e.target.value.replace(/[^0-9]/g, ""))}
              placeholder="e.g. 100"
              className="h-10 w-full rounded-[10px] border border-[#E9DCCB] bg-white px-3 text-[13px] text-[#17181C] outline-none focus:border-[#D68B0E]"
            />
          </div>

          <div>
            <label className="mb-1 block text-[11.5px] font-bold text-[#17181C]">
              Offer Message (Optional)
            </label>
            <input
              type="text"
              maxLength={180}
              value={message}
              onChange={(e) => onChangeMessage(e.target.value)}
              placeholder={messagePlaceholder}
              className="h-10 w-full rounded-[10px] border border-[#E9DCCB] bg-white px-3 text-[13px] text-[#17181C] outline-none focus:border-[#D68B0E]"
            />
          </div>
        </div>
      )}
    </div>
  );
}

export function DeliveryLeadTimeSection({
  destination,
  onChangeDestination,
  tiers,
  onChangeTiers,
  showShippingNote,
  shippingNote,
  onChangeShippingNote,
}: {
  destination: string;
  onChangeDestination: (val: string) => void;
  tiers: DeliveryTierInput[];
  onChangeTiers: React.Dispatch<React.SetStateAction<DeliveryTierInput[]>>;
  showShippingNote?: boolean;
  shippingNote?: string;
  onChangeShippingNote?: (val: string) => void;
}) {
  return (
    <div className="rounded-[17px] border border-[#F8E0C8] bg-white p-3.5 shadow-[0_2px_8px_rgba(214,139,14,0.06)] space-y-2.5">
      <div className="flex items-center gap-2.5">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#FDF6EA] text-[#D68B0E]">
          <svg viewBox="0 0 24 24" className="h-[19px] w-[19px]" fill="none" aria-hidden="true">
            <path
              d="M20 8H17V4H3C1.9 4 1 4.9 1 6V17H3C3 18.66 4.34 20 6 20C7.66 20 9 18.66 9 17H15C15 18.66 16.34 20 18 20C19.66 20 21 18.66 21 17H23V12L20 8ZM6 18.5C5.17 18.5 4.5 17.83 4.5 17C4.5 16.17 5.17 15.5 6 15.5C6.83 15.5 7.5 16.17 7.5 17C7.5 17.83 6.83 18.5 6 18.5ZM19.5 9.5L21.46 12H17V9.5H19.5ZM18 18.5C17.17 18.5 16.5 17.83 16.5 17C16.5 16.17 17.17 15.5 18 15.5C18.83 15.5 19.5 16.17 19.5 17C19.5 17.83 18.83 18.5 18 18.5Z"
              fill="currentColor"
            />
          </svg>
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="text-[15px] font-extrabold text-[#17181C]">Delivery &amp; Lead Time</h3>
          <p className="text-[11px] text-[#5C5852]">Set quantity-wise delivery estimates for buyers.</p>
        </div>
      </div>

      <div>
        <label className="mb-1 block text-[11.5px] font-bold text-[#17181C]">
          Deliver to (Country Code)
        </label>
        <input
          type="text"
          maxLength={3}
          value={destination}
          onChange={(e) => onChangeDestination(e.target.value.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 3))}
          placeholder="IN"
          className="h-10 w-full rounded-[10px] border border-[#E9DCCB] bg-white px-3 text-[13px] font-bold uppercase text-[#17181C] outline-none focus:border-[#D68B0E]"
        />
      </div>

      <p className="text-[11px] leading-relaxed text-[#5C5852]">
        Add up to 4 quantity-based lead-time tiers. Leave this section empty if delivery is arranged case by case.
      </p>

      <div className="space-y-2.5">
        {tiers.map((tier, index) => (
          <div
            key={tier.key}
            className="rounded-[12px] border border-[#E9DCCB] bg-[#FDFCF8] p-3 space-y-2"
          >
            <div className="flex items-center justify-between">
              <span className="rounded-md bg-[#F8E0C8] px-2 py-0.5 text-[10px] font-extrabold text-[#A85A00]">
                Tier {index + 1}
              </span>
              {tiers.length > 1 && (
                <button
                  type="button"
                  onClick={() => onChangeTiers((curr) => curr.filter((row) => row.key !== tier.key))}
                  aria-label={`Remove delivery tier ${index + 1}`}
                  className="text-[#5C5852] active:text-[#B42318]"
                >
                  <span className="material-symbols-outlined text-[18px]">delete</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-[10.5px] font-bold text-[#17181C]">
                  Minimum Quantity
                </label>
                <input
                  type="number"
                  value={tier.minQuantity}
                  onChange={(e) =>
                    onChangeTiers((curr) =>
                      curr.map((row) =>
                        row.key === tier.key
                          ? { ...row, minQuantity: e.target.value.replace(/[^0-9]/g, "") }
                          : row
                      )
                    )
                  }
                  placeholder="e.g. 1"
                  className="h-10 w-full rounded-[9px] border border-[#E9DCCB] bg-white px-2.5 text-[12.5px] text-[#17181C] outline-none focus:border-[#D68B0E]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[10.5px] font-bold text-[#17181C]">
                  Lead Time (Days)
                </label>
                <input
                  type="number"
                  disabled={tier.negotiable}
                  value={tier.leadTimeDays}
                  onChange={(e) =>
                    onChangeTiers((curr) =>
                      curr.map((row) =>
                        row.key === tier.key
                          ? { ...row, leadTimeDays: e.target.value.replace(/[^0-9]/g, "") }
                          : row
                      )
                    )
                  }
                  placeholder={tier.negotiable ? "Negotiable" : "e.g. 7"}
                  className={`h-10 w-full rounded-[9px] border border-[#E9DCCB] px-2.5 text-[12.5px] outline-none focus:border-[#D68B0E] ${
                    tier.negotiable ? "bg-[#FDFCF8] text-[#6E685F]" : "bg-white text-[#17181C]"
                  }`}
                />
              </div>
            </div>

            <button
              type="button"
              onClick={() =>
                onChangeTiers((curr) =>
                  curr.map((row) =>
                    row.key === tier.key
                      ? { ...row, negotiable: !row.negotiable, leadTimeDays: "" }
                      : row
                  )
                )
              }
              className="flex items-center gap-2 pt-0.5 text-left"
            >
              <GoldenCheckboxIcon checked={tier.negotiable} />
              <span className="text-[11.5px] font-bold text-[#3F3D39]">
                Lead time to be negotiated
              </span>
            </button>
          </div>
        ))}
      </div>

      {tiers.length < 4 && (
        <button
          type="button"
          onClick={() =>
            onChangeTiers((curr) => [
              ...curr,
              {
                key: `delivery-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                minQuantity: "",
                leadTimeDays: "",
                negotiable: false,
              },
            ])
          }
          className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-[11px] border border-dashed border-[#D68B0E] bg-[#FDFCF8] text-[12px] font-extrabold text-[#D68B0E]"
        >
          <span>+ Add Delivery Tier</span>
          <span className="text-[10.5px] font-medium text-[#5C5852]">(Up to 4 tiers)</span>
        </button>
      )}

      {showShippingNote && onChangeShippingNote && (
        <div className="pt-1">
          <label className="mb-1 block text-[11.5px] font-bold text-[#17181C]">
            Shipping Fee &amp; Delivery Note
          </label>
          <textarea
            rows={2}
            maxLength={500}
            value={shippingNote || ""}
            onChange={(e) => onChangeShippingNote(e.target.value)}
            placeholder="e.g. Shipping fee and delivery date to be negotiated. Chat with supplier now."
            className="w-full rounded-[10px] border border-[#E9DCCB] bg-white p-2.5 text-[12.5px] text-[#17181C] outline-none focus:border-[#D68B0E]"
          />
        </div>
      )}
    </div>
  );
}

export function A1ContentSection({
  heroImage,
  onPickHeroImage,
  onRemoveHeroImage,
  tiles,
  onPickTileImage,
  onAddTileSlot,
  onRemoveTileSlot,
}: {
  heroImage: string | null;
  onPickHeroImage: (file: File) => void;
  onRemoveHeroImage: () => void;
  tiles: A1TileInput[];
  onPickTileImage: (tileKey: string, file: File) => void;
  onAddTileSlot: () => void;
  onRemoveTileSlot: (tileKey: string) => void;
}) {
  return (
    <div className="rounded-[17px] border border-[#F8E0C8] bg-white p-3.5 shadow-[0_2px_8px_rgba(214,139,14,0.06)] space-y-3">
      <div className="flex items-center gap-2.5">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#FDF6EA] text-[#D68B0E]">
          <span className="material-symbols-outlined text-[18px]">dashboard</span>
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="text-[15px] font-extrabold text-[#17181C]">A1 Content</h3>
          <p className="text-[11px] text-[#5C5852]">
            Create a visual product story for this product page. This section is optional.
          </p>
        </div>
        <span className="rounded-full bg-[#FDF6EA] px-2.5 py-1 text-[10px] font-extrabold text-[#D68B0E]">
          Optional
        </span>
      </div>

      {/* Hero Photo */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[12px] font-bold text-[#17181C]">Photo 1 · Full width</span>
          <div className="flex items-center gap-2">
            <span className="rounded bg-[#FDF6EA] px-2 py-0.5 text-[10px] font-bold text-[#D68B0E]">
              1200 × 1200 px
            </span>
            {heroImage && (
              <button
                type="button"
                onClick={onRemoveHeroImage}
                className="text-[11px] font-bold text-[#B42318]"
              >
                Remove
              </button>
            )}
          </div>
        </div>
        <p className="text-[11px] text-[#5C5852]">
          Square main photo in the repeating 1–2–1 gallery. JPG / PNG / WEBP, up to 10 MB.
        </p>
        <label className="relative flex aspect-square max-h-56 w-full cursor-pointer items-center justify-center overflow-hidden rounded-[12px] border border-dashed border-[#D68B0E] bg-[#FDFCF8]">
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onPickHeroImage(file);
              e.target.value = "";
            }}
          />
          {heroImage ? (
            <>
              <img
                src={resolveCatalogMediaUrl(heroImage)}
                alt="A1 hero banner"
                className="h-full w-full object-contain"
              />
              <span className="absolute bottom-2 right-2 rounded-full bg-[#17181C]/80 px-3 py-1 text-[11px] font-bold text-white">
                Change
              </span>
            </>
          ) : (
            <div className="flex flex-col items-center gap-1 text-center p-4">
              <span className="material-symbols-outlined text-[28px] text-[#D68B0E]">add_photo_alternate</span>
              <span className="text-[12px] font-extrabold text-[#D68B0E]">Upload Main A1 Image</span>
              <span className="text-[10.5px] text-[#5C5852]">1200 × 1200 px recommended</span>
            </div>
          )}
        </label>
      </div>

      {/* Gallery Tiles */}
      <div className="space-y-2">
        <p className="text-[12px] font-bold text-[#17181C]">More Gallery Photos</p>
        <p className="text-[11px] text-[#5C5852]">
          Photos follow a repeating full-width, two-column pattern. Upload up to 20 photos including the main image.
        </p>

        {tiles.map((tile, index) => {
          const spec = a1PhotoSpec(index + 1);
          return (
            <div
              key={tile.key}
              className="rounded-[12px] border border-[#E9DCCB] bg-[#FDFCF8] p-2.5 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="rounded bg-[#F8E0C8] px-2 py-0.5 text-[10px] font-extrabold text-[#A85A00]">
                  Photo {index + 2} · {spec.layout}
                </span>
                <div className="flex items-center gap-2">
                  <span className="text-[10.5px] font-bold text-[#5C5852]">{spec.size}</span>
                  <button
                    type="button"
                    onClick={() => onRemoveTileSlot(tile.key)}
                    className="text-[11px] font-bold text-[#B42318]"
                  >
                    Remove
                  </button>
                </div>
              </div>

              <label
                style={{ aspectRatio: spec.ratio }}
                className="flex max-h-48 w-full cursor-pointer items-center justify-center overflow-hidden rounded-[10px] border border-dashed border-[#D68B0E] bg-white"
              >
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="sr-only"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) onPickTileImage(tile.key, file);
                    e.target.value = "";
                  }}
                />
                {tile.image ? (
                  <img
                    src={resolveCatalogMediaUrl(tile.image)}
                    alt={`A1 tile ${index + 2}`}
                    className="h-full w-full object-contain"
                  />
                ) : (
                  <span className="text-[11.5px] font-bold text-[#D68B0E]">
                    + Upload photo · {spec.size}
                  </span>
                )}
              </label>
            </div>
          );
        })}

        {tiles.length < A1_MAX_IMAGES - 1 && (
          <button
            type="button"
            onClick={onAddTileSlot}
            className="flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-[11px] border border-dashed border-[#D68B0E] bg-[#FDFCF8] text-[12px] font-extrabold text-[#D68B0E]"
          >
            + Add another A1 photo
          </button>
        )}
      </div>
    </div>
  );
}

export function CapabilityChipCard({
  title,
  options,
  selected,
  onToggle,
}: {
  title: string;
  options: readonly string[];
  selected: string[];
  onToggle: (value: string) => void;
}) {
  return (
    <div className="rounded-[15px] border border-[#E9DCCB] bg-white p-3.5 space-y-2.5 shadow-[0_2px_6px_rgba(23,24,28,0.03)]">
      <h3 className="text-[14.5px] font-extrabold text-[#17181C]">{title}</h3>
      <div className="flex flex-wrap gap-2">
        {options.map((opt) => {
          const active = selected.includes(opt);
          return (
            <button
              key={opt}
              type="button"
              onClick={() => onToggle(opt)}
              className={`rounded-[9px] border px-2.5 py-2 text-[11.5px] font-bold transition ${
                active
                  ? "border-[#D68B0E] bg-[#FDF6EA] text-[#D68B0E]"
                  : "border-[#E9DCCB] bg-white text-[#3F3D39]"
              }`}
            >
              {active ? `✓ ${opt}` : opt}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function CapabilityMachineChecklist({
  title,
  subtitle,
  machines,
  onToggle,
  onChangeQuantity,
}: {
  title: string;
  subtitle?: string;
  machines: CapabilityMachineItem[];
  onToggle: (equipment: string) => void;
  onChangeQuantity: (equipment: string, value: string) => void;
}) {
  return (
    <div className="rounded-[15px] border border-[#E9DCCB] bg-white p-3.5 space-y-2 shadow-[0_2px_6px_rgba(23,24,28,0.03)]">
      <div>
        <h3 className="text-[14.5px] font-extrabold text-[#17181C]">{title}</h3>
        {subtitle && <p className="mt-0.5 text-[11.5px] text-[#5C5852]">{subtitle}</p>}
      </div>
      <div className="divide-y divide-[#F3EADB]">
        {machines.map((item) => (
          <div key={item.equipment} className="py-2.5 space-y-2">
            <button
              type="button"
              onClick={() => onToggle(item.equipment)}
              className="flex w-full items-center gap-2.5 text-left"
            >
              <GoldenCheckboxIcon checked={item.available} />
              <span className="text-[12.5px] font-bold text-[#17181C]">{item.equipment}</span>
            </button>
            {item.available && (
              <div className="flex items-center justify-between gap-3 pl-7">
                <span className="text-[11px] font-semibold text-[#5C5852]">Machine quantity</span>
                <input
                  type="number"
                  min="1"
                  value={item.quantity == null ? "" : String(item.quantity)}
                  onChange={(e) => onChangeQuantity(item.equipment, e.target.value)}
                  placeholder="Optional"
                  className="h-9 w-28 rounded-[8px] border border-[#E9DCCB] bg-white px-2.5 text-center text-[12px] font-bold text-[#17181C] outline-none focus:border-[#D68B0E]"
                />
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

export function CapabilityWorkforceList({
  title,
  subtitle,
  teams,
  onChangeAvailability,
  onChangeHeadcount,
}: {
  title: string;
  subtitle?: string;
  teams: CapabilityTeamItem[];
  onChangeAvailability: (role: string, availability: WorkforceAvailability) => void;
  onChangeHeadcount: (role: string, value: string) => void;
}) {
  return (
    <div className="rounded-[15px] border border-[#E9DCCB] bg-white p-3.5 space-y-2 shadow-[0_2px_6px_rgba(23,24,28,0.03)]">
      <div>
        <h3 className="text-[14.5px] font-extrabold text-[#17181C]">{title}</h3>
        {subtitle && <p className="mt-0.5 text-[11.5px] text-[#5C5852]">{subtitle}</p>}
      </div>
      <div className="divide-y divide-[#F3EADB]">
        {teams.map((team) => (
          <div key={team.role} className="py-2.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[12.5px] font-extrabold text-[#17181C]">{team.role}</span>
              <span className="text-[10.5px] font-bold text-[#5C5852]">
                {WORKFORCE_STATUS_OPTIONS.find((s) => s.value === team.availability)?.label}
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {WORKFORCE_STATUS_OPTIONS.map((opt) => {
                const active = team.availability === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => onChangeAvailability(team.role, opt.value)}
                    className={`rounded-[9px] border px-2.5 py-1.5 text-[11px] font-bold ${
                      active
                        ? "border-[#D68B0E] bg-[#FDF6EA] text-[#D68B0E]"
                        : "border-[#E9DCCB] bg-white text-[#5C5852]"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
            {team.availability !== "NOT_AVAILABLE" && (
              <div className="flex items-center justify-between gap-3">
                <span className="text-[11px] text-[#5C5852]">Team headcount (optional)</span>
                <input
                  type="number"
                  min="0"
                  value={team.headcount == null ? "" : String(team.headcount)}
                  onChange={(e) => onChangeHeadcount(team.role, e.target.value)}
                  placeholder="e.g. 5"
                  className="h-9 w-24 rounded-[8px] border border-[#E9DCCB] bg-white px-2.5 text-center text-[12px] font-bold text-[#17181C] outline-none focus:border-[#D68B0E]"
                />
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
