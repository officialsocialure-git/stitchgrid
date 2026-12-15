"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { loadCartDisplayRows, readBuyerAuthScope } from "@/services/buyerCheckout.service";

const STEPS: { id: 1 | 2 | 3; label: string }[] = [
  { id: 1, label: "Cart" },
  { id: 2, label: "Address" },
  { id: 3, label: "Payment" },
];

export function DesktopCheckoutShell({
  title,
  currentStep,
  guestMode,
  cartCountOverride,
  onBack,
  rightAction,
  children,
}: {
  title: string;
  currentStep: 1 | 2 | 3;
  guestMode: boolean;
  cartCountOverride?: number;
  onBack?: () => void;
  rightAction?: React.ReactNode;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [searchTerm, setSearchTerm] = useState("");
  const [cartCount, setCartCount] = useState(cartCountOverride ?? 0);
  const [isBuyer, setIsBuyer] = useState(false);

  const guestSuffix = guestMode ? "?guest=1" : "";

  useEffect(() => {
    const scope = readBuyerAuthScope();
    setIsBuyer(scope.isBuyer);
    if (typeof cartCountOverride === "number") {
      setCartCount(cartCountOverride);
      return;
    }
    let cancelled = false;
    loadCartDisplayRows()
      .then((res) => {
        if (!cancelled) setCartCount(res.items.length);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [cartCountOverride]);

  const handleBack = () => {
    if (onBack) {
      onBack();
      return;
    }
    if (currentStep === 2) {
      router.push(`/buyer/cart${guestSuffix}`);
      return;
    }
    if (currentStep === 3) {
      router.push(`/buyer/delivery-address${guestSuffix}`);
      return;
    }
    if (typeof window !== "undefined" && window.history.length > 1) {
      router.back();
      return;
    }
    router.push(`/buyer/products${guestSuffix}`);
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchTerm.trim();
    const qs = new URLSearchParams();
    if (q) qs.set("q", q);
    if (guestMode) qs.set("guest", "1");
    const str = qs.toString();
    router.push(str ? `/buyer/products?${str}` : "/buyer/products");
  };

  const handleStepNavigate = (stepId: 1 | 2 | 3) => {
    if (stepId >= currentStep) return;
    if (stepId === 1) router.push(`/buyer/cart${guestSuffix}`);
    else if (stepId === 2) router.push(`/buyer/delivery-address${guestSuffix}`);
  };

  return (
    <div className="sg-ck-desktop-root">
      {/* Desktop Checkout Top Header matching Reference */}
      <header className="sg-ck-dk-header">
        <div className="sg-ck-dk-header-inner">
          <div className="sg-ck-dk-header-left">
            <button
              type="button"
              className="sg-ck-dk-logo"
              onClick={() => router.push(`/buyer/products${guestSuffix}`)}
              aria-label="STITCHGRID Home"
            >
              <span className="sg-ck-dk-logo-stitch">STITCH</span>
              <span className="sg-ck-dk-logo-grid">GRID</span>
            </button>

            <button
              type="button"
              className="sg-ck-dk-nav-link"
              onClick={() => router.push(`/buyer/categories${guestSuffix}`)}
            >
              <span>All Categories</span>
              <span className="material-symbols-outlined">expand_more</span>
            </button>

            <button
              type="button"
              className="sg-ck-dk-nav-link"
              onClick={() => router.push(`/resources${guestSuffix}`)}
            >
              <span>Resources</span>
              <span className="material-symbols-outlined">expand_more</span>
            </button>

            <form className="sg-ck-dk-search" onSubmit={handleSearch}>
              <span className="material-symbols-outlined">search</span>
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search for fabrics, garments, trims..."
                aria-label="Search marketplace"
              />
            </form>
          </div>

          <div className="sg-ck-dk-header-right">
            <button
              type="button"
              className="sg-ck-dk-util"
              onClick={() =>
                router.push(isBuyer ? "/rfqs" : `/buyer/products${guestSuffix}#easy-sourcing`)
              }
            >
              <span className="material-symbols-outlined">edit_document</span>
              <span>Post RFQ</span>
            </button>

            <button
              type="button"
              className="sg-ck-dk-util"
              onClick={() =>
                router.push(
                  isBuyer ? "/messages" : `/login?redirect=${encodeURIComponent("/messages")}`
                )
              }
            >
              <span className="material-symbols-outlined">chat_bubble_outline</span>
              <span>Messages</span>
            </button>

            <button
              type="button"
              className="sg-ck-dk-util active"
              onClick={() => router.push(`/buyer/cart${guestSuffix}`)}
            >
              <span className="material-symbols-outlined">shopping_cart</span>
              {cartCount > 0 && <span className="sg-ck-dk-badge">{cartCount}</span>}
              <span>Inquiry Basket</span>
            </button>

            <button
              type="button"
              className="sg-ck-dk-util"
              onClick={() =>
                router.push(isBuyer ? "/buyer/account" : "/login")
              }
            >
              <span className="material-symbols-outlined">person_outline</span>
              <span>Account</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Centered Checkout Container */}
      <div className="sg-ck-dk-container">
        {/* Subheader: Back + Title | 3-Step Stepper | Optional Clear All */}
        <div className="sg-ck-dk-subbar">
          <div className="sg-ck-dk-title-group">
            <button
              type="button"
              className="sg-ck-dk-back"
              onClick={handleBack}
              aria-label={`Back from ${title}`}
            >
              <span className="material-symbols-outlined">arrow_back</span>
            </button>
            <h1 className="sg-ck-dk-title">{title}</h1>
          </div>

          <nav className="sg-ck-dk-stepper" aria-label="Checkout progress">
            {STEPS.map((step, idx) => {
              const isCompleted = step.id < currentStep;
              const isActive = step.id === currentStep;
              const clickable = step.id < currentStep;
              return (
                <React.Fragment key={step.id}>
                  <button
                    type="button"
                    disabled={!clickable}
                    onClick={() => handleStepNavigate(step.id)}
                    className={`sg-ck-dk-step ${clickable ? "clickable" : ""}`}
                  >
                    <span
                      className={`sg-ck-dk-step-circle ${
                        isCompleted || isActive ? "active" : ""
                      }`}
                    >
                      {isCompleted ? (
                        <span className="material-symbols-outlined">check</span>
                      ) : (
                        step.id
                      )}
                    </span>
                    <span
                      className={`sg-ck-dk-step-label ${
                        isCompleted || isActive ? "active" : ""
                      }`}
                    >
                      {step.label}
                    </span>
                  </button>
                  {idx < STEPS.length - 1 && (
                    <div
                      className={`sg-ck-dk-step-line ${isCompleted ? "active" : ""}`}
                    />
                  )}
                </React.Fragment>
              );
            })}
          </nav>

          <div className="sg-ck-dk-right-slot">{rightAction || null}</div>
        </div>

        {/* 2-Column Body Content */}
        <div className="sg-ck-dk-body">{children}</div>

        {/* Bottom Trust Footer Bar matching Reference */}
        <footer className="sg-ck-dk-trust-bar" aria-label="B2B Trust Guarantees">
          <div className="sg-ck-dk-trust-item">
            <span className="material-symbols-outlined">verified_user</span>
            <span>Safe and secure payments</span>
          </div>
          <div className="sg-ck-dk-trust-item">
            <span className="material-symbols-outlined">local_shipping</span>
            <span>Verified suppliers</span>
          </div>
          <div className="sg-ck-dk-trust-item">
            <span className="material-symbols-outlined">workspace_premium</span>
            <span>Authentic B2B sourcing</span>
          </div>
        </footer>
      </div>
    </div>
  );
}
