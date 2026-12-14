"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  formatFullAddress,
  listSavedAddresses,
  markDefaultBuyerAddress,
  removeBuyerAddress,
  setSelectedAddressId,
  type BuyerDeliveryAddress,
} from "@/services/buyerCheckout.service";
import { CheckoutStepperHeader, TrustSecurityBanner } from "./CheckoutStepperHeader";
import "@/app/guest-marketplace.css";
import "@/app/checkout.css";

export default function BuyerDeliveryAddressPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const returnTo = searchParams.get("returnTo") || "";

  const [addresses, setAddresses] = useState<BuyerDeliveryAddress[]>([]);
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
  }, [load]);

  const guestMode = useMemo(() => {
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

  return (
    <div className="sg-home-viewport">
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

        <div className="sg-ck-sticky-bottom" style={{ borderTop: "1px solid #f1eff6" }}>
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
  );
}
