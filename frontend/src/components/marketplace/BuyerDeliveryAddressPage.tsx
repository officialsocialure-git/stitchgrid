"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  calculateCartSummary,
  formatFullAddress,
  formatInr,
  isMobileWebViewport,
  listSavedAddresses,
  loadCartDisplayRows,
  markDefaultBuyerAddress,
  removeBuyerAddress,
  resolveCartImageUrl,
  setSelectedAddressId,
  type BuyerDeliveryAddress,
  type CartItemDisplayRow,
} from "@/services/buyerCheckout.service";
import { CheckoutStepperHeader, TrustSecurityBanner } from "./CheckoutStepperHeader";
import { DesktopCheckoutShell } from "./DesktopCheckoutShell";
import "@/app/guest-marketplace.css";
import "@/app/checkout.css";

export default function BuyerDeliveryAddressPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const returnTo = searchParams.get("returnTo") || "";

  const [addresses, setAddresses] = useState<BuyerDeliveryAddress[]>([]);
  const [cartItems, setCartItems] = useState<CartItemDisplayRow[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [isGuest, setIsGuest] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState("");

  const load = useCallback(() => {
    setLoading(true);
    setError("");
    try {
      const result = listSavedAddresses();
      setAddresses(result.addresses);
      setSelectedId(result.selectedId);
      setIsGuest(result.isGuest);
    } catch (err: any) {
      setError(err?.message || "Unable to load saved addresses.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    loadCartDisplayRows()
      .then((res) => setCartItems(res.items))
      .catch(() => {});
  }, [load]);

  const summary = useMemo(() => calculateCartSummary(cartItems), [cartItems]);

  const guestMode = useMemo(() => {
    if (isMobileWebViewport() && !isGuest) return false;
    return isGuest || searchParams.get("guest") === "1";
  }, [isGuest, searchParams]);

  const buildQuery = (extra?: Record<string, string>) => {
    const qs = new URLSearchParams();
    if (returnTo) qs.set("returnTo", returnTo);
    if (guestMode) qs.set("guest", "1");
    if (extra) {
      Object.entries(extra).forEach(([k, v]) => {
        if (v) qs.set(k, v);
      });
    }
    const str = qs.toString();
    return str ? `?${str}` : "";
  };

  const handleSelect = (id: string) => {
    setSelectedId(id);
    setSelectedAddressId(id);
  };

  const handleRemove = (e: React.MouseEvent, addr: BuyerDeliveryAddress) => {
    e.stopPropagation();
    if (!window.confirm(`Remove delivery address for ${addr.fullName}?`)) return;
    setBusyId(addr.id);
    try {
      const updated = removeBuyerAddress(addr.id);
      setAddresses(updated);
      const refreshed = listSavedAddresses();
      setSelectedId(refreshed.selectedId);
    } catch (err: any) {
      setError(err?.message || "Unable to remove address.");
    } finally {
      setBusyId("");
    }
  };

  const handleSetDefault = (e: React.MouseEvent, addr: BuyerDeliveryAddress) => {
    e.stopPropagation();
    setBusyId(addr.id);
    try {
      const updated = markDefaultBuyerAddress(addr.id);
      setAddresses(updated);
      handleSelect(addr.id);
    } catch (err: any) {
      setError(err?.message || "Unable to mark default address.");
    } finally {
      setBusyId("");
    }
  };

  const selectedAddress = addresses.find((a) => a.id === selectedId) || null;

  const handleContinue = () => {
    if (!selectedAddress) return;
    const suffix = guestMode ? "?guest=1" : "";
    if (returnTo === "payment") {
      router.replace(`/buyer/payment-method${suffix}`);
    } else {
      router.push(`/buyer/payment-method${suffix}`);
    }
  };

  const firstItem = cartItems[0];
  const firstPhoto = firstItem
    ? resolveCartImageUrl(
        firstItem.catalogItem.imageUrl || firstItem.catalogItem.images?.[0]?.imageUrl || ""
      )
    : "";

  return (
    <>
      <DesktopCheckoutShell
        title="Delivery Address"
        currentStep={2}
        guestMode={guestMode}
        cartCountOverride={cartItems.length}
      >
        {loading ? (
          <div className="sg-ck-dk-grid">
            <div className="sg-ck-dk-card h-72 animate-pulse" />
            <div className="sg-ck-dk-card h-56 animate-pulse" />
          </div>
        ) : error ? (
          <div className="sg-ck-dk-card p-10 text-center">
            <p className="text-sm font-medium text-[#B91C1C]">{error}</p>
            <button
              type="button"
              className="mt-4 sg-ck-dk-primary-btn max-w-[180px]"
              onClick={load}
            >
              Try Again
            </button>
          </div>
        ) : (
          <div className="sg-ck-dk-grid">
            {/* Left Column: Addresses or Empty State */}
            <div className="space-y-4">
              {addresses.length === 0 ? (
                <div className="sg-ck-dk-card min-h-[340px] flex flex-col items-center justify-center px-8 py-12 text-center">
                  <span className="material-symbols-outlined text-[46px] text-[#D68B0E]">
                    add_location_alt
                  </span>
                  <h2 className="mt-3 text-[17px] font-extrabold text-[#17181C]">
                    No saved delivery addresses
                  </h2>
                  <p className="mt-1.5 max-w-md text-[13px] leading-relaxed text-[#5C5852]">
                    Add your factory, warehouse, or office address to continue checkout and RFQ delivery.
                  </p>
                  <button
                    type="button"
                    className="mt-5 sg-ck-dk-soft-btn"
                    onClick={() => router.push(`/buyer/add-address${buildQuery()}`)}
                  >
                    <span className="material-symbols-outlined text-[18px]">add</span>
                    <span>Add New Address</span>
                  </button>
                </div>
              ) : (
                <>
                  <button
                    type="button"
                    className="sg-ck-dk-soft-btn w-full justify-center"
                    onClick={() => router.push(`/buyer/add-address${buildQuery()}`)}
                  >
                    <span className="material-symbols-outlined text-[18px]">add</span>
                    <span>Add New Address</span>
                  </button>

                  {addresses.map((addr) => {
                    const isSelected = addr.id === selectedId;
                    const isBusy = busyId === addr.id;
                    return (
                      <div
                        key={addr.id}
                        role="radio"
                        aria-checked={isSelected}
                        tabIndex={0}
                        onClick={() => handleSelect(addr.id)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            handleSelect(addr.id);
                          }
                        }}
                        className={`sg-ck-dk-card overflow-hidden cursor-pointer transition ${
                          isSelected
                            ? "border-[#D68B0E] ring-1 ring-[#D68B0E]/30 bg-[#FFFDF9]"
                            : "hover:border-[#D68B0E]/60"
                        }`}
                      >
                        <div className="p-5 flex items-start justify-between gap-4">
                          <div className="space-y-1.5 min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="text-[15px] font-bold text-[#17181C]">
                                {addr.fullName}
                              </span>
                              {addr.isDefault && (
                                <span className="rounded-full bg-[#F8E0C8] px-2.5 py-0.5 text-[11px] font-bold text-[#B87409]">
                                  Default
                                </span>
                              )}
                            </div>
                            <p className="text-[13px] font-semibold text-[#17181C]">
                              {addr.phone}
                            </p>
                            <p className="text-[13px] leading-relaxed text-[#5C5852]">
                              {formatFullAddress(addr)}
                            </p>
                            {!addr.isDefault && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={(e) => handleSetDefault(e, addr)}
                                className="mt-1 text-[12px] font-bold text-[#D68B0E] hover:underline"
                              >
                                Set as Default
                              </button>
                            )}
                          </div>

                          <div className={`sg-ck-radio mt-1 ${isSelected ? "active" : ""}`}>
                            {isSelected && <div className="sg-ck-radio-dot" />}
                          </div>
                        </div>

                        <div className="border-t border-[#E9DCCB] grid grid-cols-2 divide-x divide-[#E9DCCB] bg-[#FDFCF8]/60">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={(e) => handleRemove(e, addr)}
                            className="py-2.5 text-[12.5px] font-semibold text-[#DC2626] hover:bg-rose-50 flex items-center justify-center gap-1.5 transition"
                          >
                            <span className="material-symbols-outlined text-[16px]">
                              delete_outline
                            </span>
                            <span>Remove</span>
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={(e) => {
                              e.stopPropagation();
                              router.push(`/buyer/add-address${buildQuery({ editId: addr.id })}`);
                            }}
                            className="py-2.5 text-[12.5px] font-semibold text-[#D68B0E] hover:bg-[#FFF4DF] flex items-center justify-center gap-1.5 transition"
                          >
                            <span className="material-symbols-outlined text-[16px]">edit</span>
                            <span>Edit</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </>
              )}
            </div>

            {/* Right Column: Order Summary + Continue */}
            <div className="sg-ck-dk-sticky-col">
              <section className="sg-ck-dk-card p-5" aria-label="Order Summary">
                <h2 className="text-[16px] font-extrabold text-[#17181C]">Order Summary</h2>

                {cartItems.length > 0 ? (
                  <>
                    <div className="mt-4 flex items-center gap-3">
                      <div className="h-14 w-14 shrink-0 rounded-xl border border-[#E9DCCB] bg-[#FDFCF8] overflow-hidden flex items-center justify-center p-1">
                        {firstPhoto ? (
                          <img
                            src={firstPhoto}
                            alt={firstItem.catalogItem.name}
                            className="h-full w-full object-contain"
                          />
                        ) : (
                          <span className="material-symbols-outlined text-[24px] text-[#8F877D]">
                            checkroom
                          </span>
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-[14px] font-bold text-[#17181C] truncate">
                          {firstItem.catalogItem.name}
                          {cartItems.length > 1 ? ` + ${cartItems.length - 1} more` : ""}
                        </p>
                        <p className="text-[12.5px] text-[#5C5852]">
                          Qty: {summary.unitSummary}
                        </p>
                      </div>
                    </div>

                    <div className="my-4 border-t border-[#E9DCCB]" />

                    <div className="flex items-center justify-between">
                      <span className="text-[14.5px] font-bold text-[#17181C]">
                        Estimated Total
                      </span>
                      <span className="text-[17px] font-extrabold text-[#17181C]">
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
                  </>
                ) : (
                  <p className="mt-3 text-[13px] text-[#5C5852]">
                    No active cart items found.
                  </p>
                )}
              </section>

              {addresses.length > 0 && (
                <button
                  type="button"
                  disabled={!selectedAddress}
                  onClick={handleContinue}
                  className="sg-ck-dk-primary-btn"
                >
                  <span>Continue</span>
                  <span className="material-symbols-outlined text-[18px]">arrow_forward</span>
                </button>
              )}
            </div>
          </div>
        )}
      </DesktopCheckoutShell>

      <div className="sg-home-viewport sg-ck-mobile-root">
      <div className="sg-home-shell sg-ck-shell" style={{ paddingBottom: "calc(132px + env(safe-area-inset-bottom, 0px))" }}>
        <CheckoutStepperHeader
          title="Delivery Address"
          currentStep={2}
          variant="flow"
          guestMode={guestMode}
        />

        {loading ? (
          <div className="sg-ck-center-state">
            <p style={{ margin: 0, fontSize: 13, color: "#6B7280" }}>Loading saved addresses...</p>
          </div>
        ) : error ? (
          <div className="sg-ck-center-state">
            <p style={{ margin: 0, fontSize: 13.5, color: "#B91C1C" }}>{error}</p>
            <button type="button" className="sg-ck-primary-pill" onClick={load}>
              Try Again
            </button>
          </div>
        ) : (
          <main className="sg-ck-addr-scroll">
            <button
              type="button"
              className="sg-ck-add-new-btn"
              onClick={() => router.push(`/buyer/add-address${buildQuery()}`)}
            >
              <span className="material-symbols-outlined" style={{ fontSize: 19 }}>
                add
              </span>
              <span>Add New Address</span>
            </button>

            {addresses.length === 0 ? (
              <div className="sg-ck-empty-addr-card">
                <span className="material-symbols-outlined">add_location_alt</span>
                <h2 className="sg-ck-empty-title" style={{ fontSize: 16 }}>
                  No saved delivery addresses
                </h2>
                <p className="sg-ck-empty-sub">
                  Add your factory, warehouse, or office address to continue checkout and RFQ delivery.
                </p>
              </div>
            ) : (
              addresses.map((addr) => {
                const isSelected = addr.id === selectedId;
                const isBusy = busyId === addr.id;
                return (
                  <div
                    key={addr.id}
                    role="radio"
                    aria-checked={isSelected}
                    tabIndex={0}
                    className={`sg-ck-addr-card ${isSelected ? "selected" : ""}`}
                    onClick={() => handleSelect(addr.id)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        handleSelect(addr.id);
                      }
                    }}
                  >
                    <div className="sg-ck-addr-body">
                      <div className="sg-ck-addr-details">
                        <div className="sg-ck-addr-name-row">
                          <span className="sg-ck-addr-name">{addr.fullName}</span>
                          {addr.isDefault && <span className="sg-ck-default-pill">Default</span>}
                        </div>
                        <span className="sg-ck-addr-phone">{addr.phone}</span>
                        <span className="sg-ck-addr-full">{formatFullAddress(addr)}</span>
                        {!addr.isDefault && (
                          <button
                            type="button"
                            className="sg-ck-make-default-btn"
                            disabled={isBusy}
                            onClick={(e) => handleSetDefault(e, addr)}
                          >
                            Set as Default
                          </button>
                        )}
                      </div>

                      <div className={`sg-ck-radio ${isSelected ? "active" : ""}`}>
                        {isSelected && <div className="sg-ck-radio-dot" />}
                      </div>
                    </div>

                    <div className="sg-ck-addr-actions">
                      <button
                        type="button"
                        className="sg-ck-addr-act-btn remove"
                        disabled={isBusy}
                        onClick={(e) => handleRemove(e, addr)}
                      >
                        <span className="material-symbols-outlined">delete_outline</span>
                        <span>Remove</span>
                      </button>
                      <div className="sg-ck-addr-divider" />
                      <button
                        type="button"
                        className="sg-ck-addr-act-btn edit"
                        disabled={isBusy}
                        onClick={(e) => {
                          e.stopPropagation();
                          router.push(`/buyer/add-address${buildQuery({ editId: addr.id })}`);
                        }}
                      >
                        <span className="material-symbols-outlined">edit</span>
                        <span>Edit</span>
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </main>
        )}

        <div className="sg-ck-sticky-bottom" style={{ borderTop: "1px solid #FDFCF8" }}>
          <TrustSecurityBanner />
          <div style={{ padding: "10px 16px calc(12px + env(safe-area-inset-bottom, 0px))" }}>
            <button
              type="button"
              className="sg-ck-continue-btn full"
              disabled={!selectedAddress}
              onClick={handleContinue}
            >
              <span>Continue</span>
              <span className="material-symbols-outlined" style={{ fontSize: 18 }}>
                arrow_forward
              </span>
            </button>
          </div>
        </div>
      </div>
      </div>
    </>
  );
}
