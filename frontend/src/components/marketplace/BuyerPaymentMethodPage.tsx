"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  calculateCartSummary,
  formatFullAddress,
  formatInr,
  getSelectedAddress,
  loadCartDisplayRows,
  resolveCartImageUrl,
  type BuyerDeliveryAddress,
  type CartItemDisplayRow,
} from "@/services/buyerCheckout.service";
import { CheckoutStepperHeader } from "./CheckoutStepperHeader";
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
    iconColor: "#059669",
  },
  {
    id: "PARTIAL_COD",
    title: "Partial COD",
    subtitle: "Milestone advance + balance upon delivery inspection",
    badge: "Supplier Quotation Term",
    ctaLabel: "Request Quote (Partial COD)",
    icon: "shield",
    iconColor: "#5B13EC",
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
    iconColor: "#0D9448",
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

  return (
    <div className="sg-home-viewport">
      <div className="sg-home-shell sg-ck-shell no-footer">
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
              <span className="material-symbols-outlined" style={{ color: "#5B13EC", fontSize: 17 }}>
                verified_user
              </span>
              <span style={{ fontSize: 11.5, fontWeight: 600, color: "#4B5563" }}>
                Trusted B2B sourcing · Verified STITCHGRID suppliers
              </span>
            </div>
          </main>
        )}
      </div>
    </div>
  );
}
