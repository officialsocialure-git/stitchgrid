"use client";

import React from "react";
import { useRouter } from "next/navigation";

const STEPS: { id: 1 | 2 | 3; label: string }[] = [
  { id: 1, label: "Cart" },
  { id: 2, label: "Address" },
  { id: 3, label: "Payment" },
];

export function CheckoutStepperHeader({
  title,
  currentStep,
  variant = "flow",
  onBack,
  rightLabel,
  rightDisabled = false,
  onRightPress,
  onSearchPress,
  onWishlistPress,
  guestMode = false,
}: {
  title: string;
  currentStep: 1 | 2 | 3;
  variant?: "cart" | "flow";
  onBack?: () => void;
  rightLabel?: string;
  rightDisabled?: boolean;
  onRightPress?: () => void;
  onSearchPress?: () => void;
  onWishlistPress?: () => void;
  guestMode?: boolean;
}) {
  const router = useRouter();
  const suffix = guestMode ? "?guest=1" : "";

  const handleBack = () => {
    if (onBack) {
      onBack();
      return;
    }
    if (typeof window !== "undefined" && window.history.length > 1) {
      router.back();
      return;
    }
    router.push(`/buyer/products${suffix}`);
  };

  return (
    <header className="sg-ck-header-wrap">
      {variant === "cart" ? (
        <div className="sg-ck-brand-row">
          <button
            type="button"
            className="sg-brand-wordmark"
            onClick={() => router.push(`/buyer/products${suffix}`)}
            aria-label="STITCHGRID Home"
          >
            <span className="sg-wordmark-stitch">STITCH</span>
            <span className="sg-wordmark-grid">GRID</span>
          </button>

          <div className="sg-ck-brand-actions">
            <button
              type="button"
              className="sg-ck-icon-circle"
              onClick={() =>
                onSearchPress ? onSearchPress() : router.push(`/buyer/products${suffix}`)
              }
              aria-label="Search marketplace"
            >
              <span className="material-symbols-outlined">search</span>
            </button>
            <button
              type="button"
              className="sg-ck-icon-circle"
              onClick={() =>
                onWishlistPress ? onWishlistPress() : router.push(`/buyer/products${suffix}`)
              }
              aria-label="Saved wishlist"
            >
              <span className="material-symbols-outlined">favorite_border</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="sg-ck-flow-brand-row">
          <button
            type="button"
            className="sg-ck-back-btn"
            onClick={handleBack}
            aria-label="Go back"
          >
            <span className="material-symbols-outlined">arrow_back</span>
          </button>
          <button
            type="button"
            className="sg-brand-wordmark"
            style={{ fontSize: 17 }}
            onClick={() => router.push(`/buyer/products${suffix}`)}
            aria-label="STITCHGRID Home"
          >
            <span className="sg-wordmark-stitch">STITCH</span>
            <span className="sg-wordmark-grid">GRID</span>
          </button>
        </div>
      )}

      <div className="sg-ck-title-row">
        <button
          type="button"
          className="sg-ck-back-btn"
          onClick={handleBack}
          aria-label={`Back from ${title}`}
        >
          <span className="material-symbols-outlined">arrow_back</span>
        </button>
        <h1 className="sg-ck-screen-title">{title}</h1>
        {rightLabel && onRightPress && (
          <button
            type="button"
            className="sg-ck-right-action"
            disabled={rightDisabled}
            onClick={onRightPress}
          >
            {rightLabel}
          </button>
        )}
      </div>

      <div className="sg-ck-stepper" aria-label="Checkout progress">
        {STEPS.map((step, index) => {
          const isCompleted = step.id < currentStep;
          const isActive = step.id === currentStep;
          const connectorDone = step.id < currentStep;

          return (
            <React.Fragment key={step.id}>
              <div className="sg-ck-step-node">
                <div
                  className={`sg-ck-step-circle ${isActive || isCompleted ? "active" : ""}`}
                >
                  {isCompleted ? (
                    <span className="material-symbols-outlined">check</span>
                  ) : (
                    <span>{step.id}</span>
                  )}
                </div>
                <span className={`sg-ck-step-label ${isActive || isCompleted ? "active" : ""}`}>
                  {step.label}
                </span>
              </div>
              {index < STEPS.length - 1 && (
                <div className={`sg-ck-connector ${connectorDone ? "active" : ""}`} />
              )}
            </React.Fragment>
          );
        })}
      </div>
    </header>
  );
}

export function TrustSecurityBanner() {
  return (
    <div className="sg-ck-trust-banner">
      <div className="sg-ck-trust-badge">
        <span className="material-symbols-outlined">verified_user</span>
      </div>
      <p className="sg-ck-trust-text">
        Safe and secure payments. Verified
        <br />
        suppliers. Authentic B2B sourcing
      </p>
    </div>
  );
}
