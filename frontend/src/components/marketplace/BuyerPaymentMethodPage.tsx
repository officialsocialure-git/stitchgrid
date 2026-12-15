"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  calculateCartSummary,
  formatFullAddress,
  formatInr,
  getSelectedAddress,
  isMobileWebViewport,
  loadCartDisplayRows,
  resolveCartImageUrl,
  type BuyerDeliveryAddress,
  type CartItemDisplayRow,
} from "@/services/buyerCheckout.service";
import { CheckoutStepperHeader } from "./CheckoutStepperHeader";
import { DesktopCheckoutShell } from "./DesktopCheckoutShell";
import { BuyerMobileBottomNav } from "./BuyerMobileBottomNav";
import "@/app/guest-marketplace.css";
import "@/app/checkout.css";

type PaymentOptionId = "ONLINE" | "PARTIAL_COD" | "COD";

const PAYMENT_OPTIONS: {
  id: PaymentOptionId;
  title: string;
  subtitle: string;
  badge: string;
  ctaLabel: string;
  icon: string;
  iconColor: string;
  backendNote?: string;
}[] = [
  {
    id: "ONLINE",
    title: "Pay Online",
    subtitle: "UPI / Cards / NetBanking (via PO Milestone Gateway)",
    badge: "Supported via PO Milestones",
    ctaLabel: "Proceed to Request Quote",
    icon: "credit_score",
    iconColor: "#008F55",
  },
  {
    id: "PARTIAL_COD",
    title: "Partial COD",
    subtitle: "Milestone advance + balance upon delivery inspection",
    badge: "Supplier Quotation Term",
    ctaLabel: "Request Quote (Partial COD)",
    icon: "shield",
    iconColor: "#D68B0E",
    backendNote:
      "Partial COD is agreed per supplier quotation via milestone split plans. Continuing creates supplier RFQs.",
  },
  {
    id: "COD",
    title: "Cash on Delivery",
    subtitle: "Cash / UPI accepted on final delivery",
    badge: "Direct COD Checkout Unsupported",
    ctaLabel: "Request Quote (COD Preference)",
    icon: "payments",
    iconColor: "#008F55",
    backendNote:
      "Direct consumer Cash on Delivery checkout is not supported on the current backend. Continuing submits your RFQ with COD noted.",
  },
];

export default function BuyerPaymentMethodPage() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [selectedOption, setSelectedOption] = useState<PaymentOptionId>("ONLINE");
  const [items, setItems] = useState<CartItemDisplayRow[]>([]);
  const [address, setAddress] = useState<BuyerDeliveryAddress | null>(null);
  const [isGuest, setIsGuest] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [cartData, selectedAddr] = await Promise.all([
        loadCartDisplayRows(),
        Promise.resolve(getSelectedAddress()),
      ]);
      setItems(cartData.items);
      setIsGuest(cartData.isGuest);
      setAddress(selectedAddr);
    } catch (err: any) {
      setError(err?.message || "Unable to load checkout summary.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const guestMode = useMemo(() => {
    if (isMobileWebViewport() && !isGuest) return false;
    return isGuest || searchParams.get("guest") === "1";
  }, [isGuest, searchParams]);

  const summary = useMemo(() => calculateCartSummary(items), [items]);

  const handleProceed = (option: PaymentOptionId) => {
    setNotice("");
    if (!items.length) {
      setNotice("Your cart is empty. Add products before submitting a sourcing request.");
      return;
    }
    if (!address) {
      router.push(
        guestMode
          ? "/buyer/delivery-address?returnTo=payment&guest=1"
          : "/buyer/delivery-address?returnTo=payment"
      );
      return;
    }

    if (guestMode) {
      if (isMobileWebViewport()) {
        const proceedToLogin = window.confirm(
          "Sign in required to submit RFQ\n\nYour cart and delivery address are saved safely on this browser. Sign in to submit your quotation request to verified suppliers."
        );
        if (!proceedToLogin) return;
      }
      router.push(
        `/login?redirect=${encodeURIComponent("/buyer/payment-method")}`
      );
      return;
    }

    const qs = new URLSearchParams({
      deliveryLocation: formatFullAddress(address),
      paymentPreference: option,
      recipientName: address.fullName,
      recipientPhone: address.phone,
    });
    router.push(`/buyer/cart-rfq?${qs.toString()}`);
  };

  const firstItem = items[0];
  const firstPhoto = firstItem
    ? resolveCartImageUrl(
        firstItem.catalogItem.imageUrl || firstItem.catalogItem.images?.[0]?.imageUrl || ""
      )
    : "";

  return (
    <>
      <DesktopCheckoutShell
        title="Payment Method"
        currentStep={3}
        guestMode={guestMode}
        cartCountOverride={items.length}
      >
        {loading ? (
          <div className="sg-ck-dk-grid">
            <div className="sg-ck-dk-card h-80 animate-pulse" />
            <div className="sg-ck-dk-card h-80 animate-pulse" />
          </div>
        ) : error ? (
          <div className="sg-ck-dk-card p-10 text-center">
            <p className="text-sm font-medium text-[#B91C1C]">{error}</p>
            <button
              type="button"
              className="mt-4 sg-ck-dk-primary-btn max-w-[180px]"
              onClick={() => void loadData()}
            >
              Try Again
            </button>
          </div>
        ) : (
          <div className="sg-ck-dk-grid">
            {/* Left Column: Payment Options */}
            <div className="sg-ck-dk-card p-5 space-y-4">
              {notice && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-700">
                  {notice}
                </div>
              )}

              <h2 className="text-[16px] font-extrabold text-[#17181C]">Payment Options</h2>

              <div className="space-y-4 pt-1">
                {PAYMENT_OPTIONS.map((option) => {
                  const isSelected = selectedOption === option.id;
                  const isOnline = option.id === "ONLINE";
                  return (
                    <div key={option.id} className="relative pt-2.5">
                      <div className="flex justify-end pr-4 -mb-2.5 relative z-10">
                        <span
                          className={`rounded-full px-3 py-0.5 text-[11px] font-bold ${
                            isOnline
                              ? "bg-[#008F55] text-white"
                              : "bg-[#F8E0C8] text-[#B87409]"
                          }`}
                        >
                          {option.badge}
                        </span>
                      </div>

                      <div
                        role="radio"
                        aria-checked={isSelected}
                        tabIndex={0}
                        onClick={() => setSelectedOption(option.id)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            setSelectedOption(option.id);
                          }
                        }}
                        className={`rounded-xl border p-4 cursor-pointer transition ${
                          isSelected
                            ? "border-[#D68B0E] bg-[#FFFDF8] ring-1 ring-[#D68B0E]/25"
                            : "border-[#E9DCCB] bg-white hover:border-[#D68B0E]/60"
                        }`}
                      >
                        <div className="flex items-center gap-3.5">
                          <div
                            className="h-11 w-11 shrink-0 rounded-xl bg-[#FDFCF8] border border-[#E9DCCB] flex items-center justify-center"
                            style={{ color: option.iconColor }}
                          >
                            <span className="material-symbols-outlined text-[22px]">
                              {option.icon}
                            </span>
                          </div>

                          <div className="flex-1 min-w-0">
                            <h3 className="text-[14.5px] font-bold text-[#17181C]">
                              {option.title}
                            </h3>
                            <p className="text-[12.5px] text-[#5C5852] mt-0.5">
                              {option.subtitle}
                            </p>
                          </div>

                          <div className="text-right shrink-0">
                            {summary.discountAmount > 0 && option.id === "ONLINE" && (
                              <span className="block text-[11px] text-[#8F877D] line-through">
                                {formatInr(summary.totalMrp)}
                              </span>
                            )}
                            <span className="text-[15px] font-extrabold text-[#17181C]">
                              {formatInr(summary.netAmount)}
                            </span>
                          </div>

                          <div className={`sg-ck-radio ${isSelected ? "active" : ""}`}>
                            {isSelected && <div className="sg-ck-radio-dot" />}
                          </div>
                        </div>

                        {isSelected && option.backendNote && (
                          <div className="mt-3 rounded-lg bg-[#FDFCF8] border border-[#E9DCCB] px-3 py-2 text-[12px] text-[#5C5852]">
                            {option.backendNote}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Right Column: Order Summary + Delivery Address + Proceed */}
            <div className="sg-ck-dk-sticky-col">
              {/* Order Summary Card */}
              <section className="sg-ck-dk-card p-5" aria-label="Order Summary">
                <h2 className="text-[16px] font-extrabold text-[#17181C]">Order Summary</h2>

                {firstItem && (
                  <div className="mt-3.5 flex items-center gap-3">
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
                        {items.length > 1 ? ` + ${items.length - 1} more` : ""}
                      </p>
                      <p className="text-[12.5px] text-[#5C5852]">Qty: {summary.unitSummary}</p>
                    </div>
                  </div>
                )}

                <div className="my-3.5 border-t border-[#E9DCCB]" />

                <div className="space-y-2 text-[13px]">
                  <div className="flex items-center justify-between">
                    <span className="text-[#5C5852]">Total MRP</span>
                    <span className="font-medium text-[#17181C]">
                      {formatInr(summary.totalMrp)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#5C5852]">Offer Discount</span>
                    <span
                      className={
                        summary.discountAmount > 0
                          ? "font-bold text-[#008F55]"
                          : "text-[#17181C]"
                      }
                    >
                      {summary.discountAmount > 0
                        ? `-${formatInr(summary.discountAmount)}`
                        : "₹0.00"}
                    </span>
                  </div>
                </div>

                <div className="my-3.5 border-t border-[#E9DCCB]" />

                <div className="flex items-center justify-between">
                  <span className="text-[14.5px] font-bold text-[#17181C]">Estimated Total</span>
                  <span className="text-[17px] font-extrabold text-[#17181C]">
                    {formatInr(summary.netAmount)}
                  </span>
                </div>

                {summary.discountAmount > 0 && (
                  <div className="mt-3 flex items-center gap-2 rounded-lg bg-[#E8F6EF] px-3 py-2 text-[12px] font-semibold text-[#008F55]">
                    <span className="material-symbols-outlined text-[16px]">sell</span>
                    <span>
                      You&apos;re saving {formatInr(summary.discountAmount)} on this order
                    </span>
                  </div>
                )}
              </section>

              {/* Selected Delivery Address Card */}
              <section className="sg-ck-dk-card p-5" aria-label="Delivery Address">
                <div className="flex items-center justify-between">
                  <h2 className="text-[15px] font-extrabold text-[#17181C]">Delivery Address</h2>
                  <button
                    type="button"
                    onClick={() =>
                      router.push(
                        guestMode
                          ? "/buyer/delivery-address?returnTo=payment&guest=1"
                          : "/buyer/delivery-address?returnTo=payment"
                      )
                    }
                    className="text-[13px] font-bold text-[#D68B0E] hover:underline"
                  >
                    Change
                  </button>
                </div>

                {address ? (
                  <div className="mt-3 rounded-xl border border-[#E9DCCB] bg-[#FDFCF8] p-3.5 flex items-start gap-2.5">
                    <span className="material-symbols-outlined text-[18px] text-[#D68B0E] mt-0.5">
                      location_on
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[13.5px] font-bold text-[#17181C]">
                          {address.fullName}
                        </span>
                        <span className="rounded-full bg-[#E8F6EF] px-2 py-0.5 text-[10.5px] font-bold text-[#008F55]">
                          {address.isDefault ? "Default" : "Selected"}
                        </span>
                      </div>
                      <p className="mt-1 text-[12px] leading-relaxed text-[#5C5852]">
                        {formatFullAddress(address)}
                      </p>
                      <p className="mt-0.5 text-[12px] font-semibold text-[#17181C]">
                        {address.phone}
                      </p>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      router.push(
                        guestMode
                          ? "/buyer/delivery-address?returnTo=payment&guest=1"
                          : "/buyer/delivery-address?returnTo=payment"
                      )
                    }
                    className="mt-3 w-full sg-ck-dk-soft-btn justify-center"
                  >
                    Select or Add Address
                  </button>
                )}
              </section>

              <button
                type="button"
                onClick={() => handleProceed(selectedOption)}
                className="sg-ck-dk-primary-btn"
              >
                <span>
                  {guestMode
                    ? "Sign in to Request Quote"
                    : selectedOption === "ONLINE"
                      ? "Proceed to Payment"
                      : PAYMENT_OPTIONS.find((o) => o.id === selectedOption)?.ctaLabel ||
                        "Proceed to Request Quote"}
                </span>
                <span className="material-symbols-outlined text-[18px]">arrow_forward</span>
              </button>
            </div>
          </div>
        )}
      </DesktopCheckoutShell>

      <div className="sg-home-viewport sg-ck-mobile-root">
      <div className="sg-home-shell sg-ck-shell">
        <CheckoutStepperHeader
          title="Payment Method"
          currentStep={3}
          variant="flow"
          guestMode={guestMode}
        />

        {loading ? (
          <div className="sg-ck-center-state">
            <p style={{ margin: 0, fontSize: 13, color: "#6B7280" }}>
              Preparing checkout summary...
            </p>
          </div>
        ) : error ? (
          <div className="sg-ck-center-state">
            <p style={{ margin: 0, fontSize: 13.5, color: "#B91C1C" }}>{error}</p>
            <button type="button" className="sg-ck-primary-pill" onClick={() => void loadData()}>
              Try Again
            </button>
          </div>
        ) : (
          <main className="sg-ck-pay-scroll">
            {notice && <div className="sg-ck-form-error-banner">{notice}</div>}

            <h2 className="sg-ck-pay-title">Payment Options</h2>

            {PAYMENT_OPTIONS.map((option) => {
              const isSelected = selectedOption === option.id;
              return (
                <div key={option.id} className="sg-ck-pay-opt-wrap">
                  <div className="sg-ck-pay-badge-tab">
                    <span className="sg-ck-pay-green-pill">{option.badge}</span>
                  </div>

                  <div
                    role="radio"
                    aria-checked={isSelected}
                    tabIndex={0}
                    className={`sg-ck-pay-card ${isSelected ? "selected" : ""}`}
                    onClick={() => setSelectedOption(option.id)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setSelectedOption(option.id);
                      }
                    }}
                  >
                    <div className="sg-ck-pay-top">
                      <div className="sg-ck-pay-icon-box" style={{ color: option.iconColor }}>
                        <span className="material-symbols-outlined">{option.icon}</span>
                      </div>

                      <div className="sg-ck-pay-text">
                        <h3 className="sg-ck-pay-opt-title">{option.title}</h3>
                        <p className="sg-ck-pay-opt-sub">{option.subtitle}</p>
                      </div>

                      <div className="sg-ck-pay-price-col">
                        {summary.discountAmount > 0 && option.id === "ONLINE" && (
                          <span className="sg-ck-strike-price" style={{ fontSize: 10.5, display: "block" }}>
                            {formatInr(summary.totalMrp)}
                          </span>
                        )}
                        <span className="sg-ck-pay-amt">{formatInr(summary.netAmount)}</span>
                      </div>

                      <div className={`sg-ck-radio ${isSelected ? "active" : ""}`}>
                        {isSelected && <div className="sg-ck-radio-dot" />}
                      </div>
                    </div>

                    {isSelected && (
                      <>
                        {option.backendNote && (
                          <p className="sg-ck-pay-note">{option.backendNote}</p>
                        )}
                        <button
                          type="button"
                          className="sg-ck-pay-cta"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleProceed(option.id);
                          }}
                        >
                          {guestMode ? "Sign in to Request Quote" : option.ctaLabel}
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}

            {/* Delivery Address Summary Card */}
            <div className="sg-ck-pay-section-head">
              <h2 className="sg-ck-pay-title">Delivery Address</h2>
              <button
                type="button"
                className="sg-ck-change-btn"
                onClick={() =>
                  router.push(
                    guestMode
                      ? "/buyer/delivery-address?returnTo=payment&guest=1"
                      : "/buyer/delivery-address?returnTo=payment"
                  )
                }
              >
                <span>Change</span>
                <span className="material-symbols-outlined">chevron_right</span>
              </button>
            </div>

            {address ? (
              <div className="sg-ck-addr-summary-card">
                <div
                  style={{
                    display: "flex",
                    alignItems: "flex-start",
                    justifyContent: "space-between",
                    gap: 8,
                  }}
                >
                  <div>
                    <div style={{ fontSize: 14, fontWeight: 700, color: "#111827" }}>
                      {address.fullName}
                    </div>
                    <div style={{ fontSize: 13, fontWeight: 600, color: "#1F2937", marginTop: 1 }}>
                      {address.phone}
                    </div>
                  </div>
                  <span className="sg-ck-default-green-badge">
                    <span className="material-symbols-outlined">local_shipping</span>
                    <span>{address.isDefault ? "Default Address" : "Selected"}</span>
                  </span>
                </div>
                <p style={{ margin: "4px 0 0", fontSize: 12.5, lineHeight: "17.5px", color: "#4B5563" }}>
                  {formatFullAddress(address)}
                </p>
              </div>
            ) : (
              <button
                type="button"
                className="sg-ck-add-new-btn"
                style={{ justifyContent: "flex-start", padding: "14px", height: "auto", textAlign: "left" }}
                onClick={() =>
                  router.push(
                    guestMode
                      ? "/buyer/delivery-address?returnTo=payment&guest=1"
                      : "/buyer/delivery-address?returnTo=payment"
                  )
                }
              >
                <span className="material-symbols-outlined">add_location_alt</span>
                <span style={{ fontSize: 12.5 }}>
                  No delivery address selected. Tap to choose or add an address.
                </span>
              </button>
            )}

            {/* Product Preview Strip */}
            {items.length > 0 && (
              <div className="sg-ck-thumbs-strip">
                {items.slice(0, 3).map((row) => {
                  const photo = resolveCartImageUrl(
                    row.catalogItem.imageUrl || row.catalogItem.images?.[0]?.imageUrl || ""
                  );
                  return (
                    <div key={row.id} className="sg-ck-preview-tile">
                      {photo ? (
                        <img src={photo} alt={row.catalogItem.name} />
                      ) : (
                        <span className="material-symbols-outlined" style={{ color: "#9CA3AF" }}>
                          checkroom
                        </span>
                      )}
                    </div>
                  );
                })}
                <button
                  type="button"
                  className="sg-ck-view-all-tile"
                  onClick={() =>
                    router.replace(guestMode ? "/buyer/cart?guest=1" : "/buyer/cart")
                  }
                >
                  <span className="sg-ck-view-all-circle">
                    <span className="material-symbols-outlined">arrow_forward</span>
                  </span>
                  <span>View All</span>
                </button>
              </div>
            )}

            {/* Price Details Breakdown */}
            <section className="sg-ck-price-card" aria-label="Price Details">
              <h2 className="sg-ck-price-heading">
                Price Details ({summary.itemCount} {summary.itemCount === 1 ? "Item" : "Items"})
              </h2>

              <div className="sg-ck-price-row">
                <span className="sg-ck-price-lbl">Total MRP</span>
                <span className="sg-ck-price-val">{formatInr(summary.totalMrp)}</span>
              </div>

              <div className="sg-ck-price-row">
                <span className="sg-ck-price-lbl">Discount</span>
                <span
                  className={summary.discountAmount > 0 ? "sg-ck-price-green" : "sg-ck-price-val"}
                >
                  {summary.discountAmount > 0 ? `-${formatInr(summary.discountAmount)}` : "₹0.00"}
                </span>
              </div>

              <div className="sg-ck-price-row">
                <span className="sg-ck-price-lbl">Shipping Charges</span>
                <span className="sg-ck-price-green">Quoted in RFQ</span>
              </div>

              <div className="sg-ck-price-row">
                <span className="sg-ck-price-lbl">Platform Fee</span>
                <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                  <span className="sg-ck-strike-price">₹0.00</span>
                  <span className="sg-ck-price-green">FREE</span>
                </span>
              </div>

              <div className="sg-ck-price-divider" />

              <div className="sg-ck-price-row">
                <span className="sg-ck-total-lbl">Net Amount</span>
                <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                  {summary.discountAmount > 0 && (
                    <span className="sg-ck-strike-price">{formatInr(summary.totalMrp)}</span>
                  )}
                  <span className="sg-ck-total-val">{formatInr(summary.netAmount)}</span>
                </span>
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

            {/* Bottom Trust Footer */}
            <div className="sg-ck-trust-banner" style={{ borderRadius: 10 }}>
              <span className="material-symbols-outlined" style={{ color: "#D68B0E", fontSize: 17 }}>
                verified_user
              </span>
              <span style={{ fontSize: 11.5, fontWeight: 600, color: "#4B5563" }}>
                Trusted B2B sourcing · Verified STITCHGRID suppliers
              </span>
            </div>
          </main>
        )}
        <BuyerMobileBottomNav activeTab="none" guestMode={guestMode} />
      </div>
      </div>
    </>
  );
}
