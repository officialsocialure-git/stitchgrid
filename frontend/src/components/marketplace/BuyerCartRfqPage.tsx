"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { api } from "@/services/api";
import {
  formatFullAddress,
  getProductBaseUnit,
  getSelectedAddress,
  loadCartDisplayRows,
  pluralizeUnitLabel,
  resolveCartImageUrl,
  type CartItemDisplayRow,
} from "@/services/buyerCheckout.service";
import "@/app/guest-marketplace.css";
import "@/app/checkout.css";

type SupplierGroup = {
  id: string;
  name: string;
  items: CartItemDisplayRow[];
};

export default function BuyerCartRfqPage() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const initialLocation = searchParams.get("deliveryLocation") || "";
  const paymentPreference = searchParams.get("paymentPreference") || "";
  const recipientName = searchParams.get("recipientName") || "";
  const recipientPhone = searchParams.get("recipientPhone") || "";

  const [buyerOrgId, setBuyerOrgId] = useState("");
  const [items, setItems] = useState<CartItemDisplayRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [step, setStep] = useState<"DETAILS" | "REVIEW">("DETAILS");

  const [location, setLocation] = useState(initialLocation);
  const [targetDate, setTargetDate] = useState("");
  const [targetPrice, setTargetPrice] = useState("");
  const [instructions, setInstructions] = useState(() =>
    paymentPreference
      ? `Preferred payment mode: ${paymentPreference}${
          recipientName ? ` · Contact: ${recipientName}` : ""
        }${recipientPhone ? ` (${recipientPhone})` : ""}`
      : ""
  );
  const [specsById, setSpecsById] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState<{ groupId: string; rfqCount: number } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const cartData = await loadCartDisplayRows();
      if (cartData.isGuest || !cartData.buyerOrgId) {
        router.replace(`/login?redirect=${encodeURIComponent("/buyer/cart-rfq")}`);
        return;
      }
      setBuyerOrgId(cartData.buyerOrgId);
      setItems(cartData.items);
      if (!initialLocation) {
        const saved = getSelectedAddress();
        if (saved) setLocation((old) => old || formatFullAddress(saved));
      }
    } catch (err: any) {
      setError(err?.message || "Unable to load cart items.");
    } finally {
      setLoading(false);
    }
  }, [initialLocation, router]);

  useEffect(() => {
    void load();
  }, [load]);

  const groups = useMemo<SupplierGroup[]>(() => {
    const map = new Map<string, SupplierGroup>();
    items.forEach((row) => {
      const org = row.catalogItem.supplierProfile?.organization;
      const orgId = org?.id || "supplier";
      const g = map.get(orgId) || {
        id: orgId,
        name: org?.name || "Verified Supplier",
        items: [],
      };
      g.items.push(row);
      map.set(orgId, g);
    });
    return Array.from(map.values());
  }, [items]);

  const handleSubmit = async () => {
    if (submitting) return;
    setError("");
    if (location.trim().length < 3) {
      setError("Please enter a valid delivery location (at least 3 characters).");
      return;
    }
    if (targetPrice.trim() && (!Number.isFinite(Number(targetPrice)) || Number(targetPrice) <= 0)) {
      setError("Enter a valid positive target price or leave it blank.");
      return;
    }

    setSubmitting(true);
    try {
      const result = await api.post<{ submissionGroupId: string; rfqCount: number }>(
        "/cart/submit-rfq",
        {
          buyerOrgId,
          deliveryLocation: location.trim(),
          ...(targetDate ? { targetDate: new Date(`${targetDate}T12:00:00`).toISOString() } : {}),
          ...(targetPrice.trim() ? { targetPrice: Number(targetPrice) } : {}),
          ...(instructions.trim() ? { instructions: instructions.trim() } : {}),
          items: items.map((row) => ({
            cartItemId: row.id,
            quantity: row.quantity,
            ...(specsById[row.id]?.trim() ? { specifications: specsById[row.id].trim() } : {}),
          })),
        }
      );
      setSuccess({
        groupId: result.submissionGroupId,
        rfqCount: result.rfqCount,
      });
    } catch (err: any) {
      setError(err?.message || "RFQ submission failed. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="sg-home-viewport">
      <div className="sg-home-shell sg-ck-shell no-footer">
        <header className="sg-ck-header-wrap">
          <div className="sg-ck-flow-brand-row">
            <button
              type="button"
              className="sg-ck-back-btn"
              onClick={() => (step === "REVIEW" ? setStep("DETAILS") : router.back())}
              aria-label="Go back"
            >
              <span className="material-symbols-outlined">arrow_back</span>
            </button>
            <button
              type="button"
              className="sg-brand-wordmark"
              style={{ fontSize: 17 }}
              onClick={() => router.push("/buyer/products")}
            >
              <span className="sg-wordmark-stitch">STITCH</span>
              <span className="sg-wordmark-grid">GRID</span>
            </button>
            <span style={{ marginLeft: "auto", fontSize: 12, fontWeight: 800, color: "#6B7280" }}>
              {success ? "Completed" : step === "DETAILS" ? "1/2" : "2/2"}
            </span>
          </div>
          {!success && (
            <div style={{ display: "flex", gap: 4, padding: "0 16px 10px" }}>
              <div style={{ flex: 1, height: 4, borderRadius: 4, background: "#D68B0E" }} />
              <div
                style={{
                  flex: 1,
                  height: 4,
                  borderRadius: 4,
                  background: step === "REVIEW" ? "#D68B0E" : "#E5E7EB",
                }}
              />
            </div>
          )}
        </header>

        {loading ? (
          <div className="sg-ck-center-state">
            <p style={{ margin: 0, fontSize: 13, color: "#6B7280" }}>Preparing your RFQ...</p>
          </div>
        ) : success ? (
          <div className="sg-ck-center-state">
            <div
              style={{
                width: 72,
                height: 72,
                borderRadius: 999,
                background: "#008F55",
                color: "#FFFFFF",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <span className="material-symbols-outlined" style={{ fontSize: 40 }}>
                check
              </span>
            </div>
            <h1 className="sg-ck-empty-title" style={{ fontSize: 22 }}>
              RFQ Sent Successfully!
            </h1>
            <p className="sg-ck-empty-sub">
              Your quotation request has been created and sent to {success.rfqCount}{" "}
              {success.rfqCount === 1 ? "supplier" : "suppliers"}.
            </p>
            <div style={{ width: "100%", display: "flex", flexDirection: "column", gap: 8, marginTop: 8 }}>
              {groups.map((g) => (
                <div
                  key={g.id}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 10,
                    padding: 12,
                    border: "1px solid #E5E7EB",
                    borderRadius: 12,
                    textAlign: "left",
                  }}
                >
                  <span className="material-symbols-outlined" style={{ color: "#D68B0E" }}>
                    storefront
                  </span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 13.5, fontWeight: 700, color: "#111827" }}>{g.name}</div>
                    <div style={{ fontSize: 11.5, color: "#6B7280" }}>
                      {g.items.map((x) => x.catalogItem.name).join(", ")}
                    </div>
                  </div>
                  <span style={{ fontSize: 11, fontWeight: 800, color: "#008F55" }}>RFQ Sent ✓</span>
                </div>
              ))}
            </div>
            <button
              type="button"
              className="sg-ck-primary-pill"
              style={{ width: "100%", marginTop: 12 }}
              onClick={() => router.push("/rfqs")}
            >
              View My RFQs
            </button>
            <button
              type="button"
              className="sg-ck-add-new-btn"
              style={{ width: "100%" }}
              onClick={() => router.push("/buyer/products")}
            >
              Continue Sourcing
            </button>
          </div>
        ) : !items.length ? (
          <div className="sg-ck-center-state">
            <h2 className="sg-ck-empty-title">Your cart is empty</h2>
            <button
              type="button"
              className="sg-ck-primary-pill"
              onClick={() => router.push("/buyer/products")}
            >
              Explore Products
            </button>
          </div>
        ) : (
          <main className="sg-ck-form-scroll">
            {error && <div className="sg-ck-form-error-banner">{error}</div>}

            {step === "DETAILS" ? (
              <>
                <div>
                  <h1 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: "#111827" }}>
                    Request Quote (RFQ)
                  </h1>
                  <p style={{ margin: "4px 0 0", fontSize: 12.5, color: "#6B7280" }}>
                    Shared requirements sent to each assigned supplier separately.
                  </p>
                </div>

                <div className="sg-ck-field-wrap">
                  <label htmlFor="rfq-loc" className="sg-ck-float-label">
                    Delivery Location <span className="sg-ck-req-star">*</span>
                  </label>
                  <input
                    id="rfq-loc"
                    type="text"
                    className="sg-ck-input"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="e.g. Noida, Uttar Pradesh"
                  />
                </div>

                <div className="sg-ck-two-col">
                  <div className="sg-ck-field-wrap">
                    <label htmlFor="rfq-date" className="sg-ck-float-label">
                      Required Date
                    </label>
                    <input
                      id="rfq-date"
                      type="date"
                      className="sg-ck-input"
                      value={targetDate}
                      onChange={(e) => setTargetDate(e.target.value)}
                    />
                  </div>
                  <div className="sg-ck-field-wrap">
                    <label htmlFor="rfq-target" className="sg-ck-float-label">
                      Target Price (₹)
                    </label>
                    <input
                      id="rfq-target"
                      type="number"
                      min={1}
                      className="sg-ck-input"
                      value={targetPrice}
                      onChange={(e) => setTargetPrice(e.target.value)}
                      placeholder="Per unit (optional)"
                    />
                  </div>
                </div>

                <div className="sg-ck-field-wrap">
                  <label htmlFor="rfq-inst" className="sg-ck-float-label">
                    Common Instructions
                  </label>
                  <textarea
                    id="rfq-inst"
                    rows={3}
                    className="sg-ck-input sg-ck-textarea"
                    value={instructions}
                    onChange={(e) => setInstructions(e.target.value)}
                    placeholder="Delivery, packing, quality or payment preferences..."
                  />
                </div>

                <h2 style={{ margin: "6px 0 0", fontSize: 15, fontWeight: 800, color: "#111827" }}>
                  Product Specifications ({items.length})
                </h2>

                {items.map((row) => {
                  const p = row.catalogItem;
                  const photo = resolveCartImageUrl(p.imageUrl || p.images?.[0]?.imageUrl || "");
                  const unit = getProductBaseUnit(p, row.variantSelections?.unit);
                  return (
                    <div key={row.id} className="sg-ck-price-card">
                      <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                        <div className="sg-ck-preview-tile" style={{ width: 52, height: 52 }}>
                          {photo ? <img src={photo} alt={p.name} /> : null}
                        </div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontSize: 13.5, fontWeight: 700, color: "#111827" }}>
                            {p.name}
                          </div>
                          <div style={{ fontSize: 11.5, color: "#6B7280" }}>
                            {p.supplierProfile?.organization?.name || "Verified Supplier"} ·{" "}
                            {row.quantity.toLocaleString("en-IN")} {pluralizeUnitLabel(unit, row.quantity)}
                          </div>
                        </div>
                      </div>
                      <input
                        type="text"
                        className="sg-ck-input"
                        style={{ minHeight: 40, fontSize: 12.5 }}
                        value={specsById[row.id] || ""}
                        onChange={(e) =>
                          setSpecsById((prev) => ({ ...prev, [row.id]: e.target.value }))
                        }
                        placeholder="Optional fabric, sizing ratio, branding or finish notes..."
                      />
                    </div>
                  );
                })}

                <div className="sg-ck-pay-note" style={{ display: "flex", gap: 8, alignItems: "center" }}>
                  <span className="material-symbols-outlined" style={{ color: "#D68B0E", fontSize: 18 }}>
                    info
                  </span>
                  <span>
                    {items.length} products from {groups.length}{" "}
                    {groups.length === 1 ? "supplier" : "suppliers"} will create {groups.length}{" "}
                    separate {groups.length === 1 ? "RFQ" : "RFQs"}.
                  </span>
                </div>

                <button
                  type="button"
                  className="sg-ck-save-addr-btn"
                  onClick={() => {
                    if (location.trim().length < 3) {
                      setError("Please enter a valid delivery location.");
                      return;
                    }
                    setError("");
                    setStep("REVIEW");
                  }}
                >
                  Continue to Review →
                </button>
              </>
            ) : (
              <>
                <h1 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: "#111827" }}>
                  Review RFQ Summary
                </h1>

                {groups.map((g, idx) => (
                  <div key={g.id} className="sg-ck-price-card">
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <span className="material-symbols-outlined" style={{ color: "#D68B0E" }}>
                        storefront
                      </span>
                      <div style={{ flex: 1 }}>
                        <div style={{ fontSize: 13.5, fontWeight: 800 }}>
                          RFQ #{idx + 1} · {g.name}
                        </div>
                        <div style={{ fontSize: 11.5, color: "#6B7280" }}>
                          {g.items.length} {g.items.length === 1 ? "product" : "products"}
                        </div>
                      </div>
                    </div>
                    {g.items.map((row) => {
                      const unit = getProductBaseUnit(row.catalogItem, row.variantSelections?.unit);
                      return (
                        <div
                          key={row.id}
                          style={{
                            borderTop: "1px solid #F1F5F9",
                            paddingTop: 8,
                            display: "flex",
                            justifyContent: "space-between",
                            fontSize: 12.5,
                          }}
                        >
                          <span style={{ fontWeight: 600 }}>{row.catalogItem.name}</span>
                          <span style={{ fontWeight: 700, color: "#D68B0E" }}>
                            {row.quantity.toLocaleString("en-IN")} {pluralizeUnitLabel(unit, row.quantity)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                ))}

                <div className="sg-ck-price-card">
                  <div style={{ fontSize: 13.5, fontWeight: 800 }}>Common Requirements</div>
                  <div style={{ fontSize: 12.5, color: "#4B5563" }}>Delivery: {location}</div>
                  <div style={{ fontSize: 12.5, color: "#4B5563" }}>
                    Target Date: {targetDate || "Flexible"}
                  </div>
                  <div style={{ fontSize: 12.5, color: "#4B5563" }}>
                    Target Price: {targetPrice ? `₹${targetPrice} / unit` : "Not specified"}
                  </div>
                  <div style={{ fontSize: 12.5, color: "#4B5563" }}>
                    Instructions: {instructions || "None"}
                  </div>
                </div>

                <button
                  type="button"
                  className="sg-ck-save-addr-btn"
                  disabled={submitting}
                  onClick={() => void handleSubmit()}
                >
                  {submitting
                    ? "Submitting RFQs..."
                    : `Submit ${groups.length} ${groups.length === 1 ? "RFQ" : "RFQs"}`}
                </button>
                <button
                  type="button"
                  className="sg-ck-make-default-btn"
                  style={{ alignSelf: "center", fontSize: 13 }}
                  disabled={submitting}
                  onClick={() => setStep("DETAILS")}
                >
                  Back to Details
                </button>
              </>
            )}
          </main>
        )}
      </div>
    </div>
  );
}
