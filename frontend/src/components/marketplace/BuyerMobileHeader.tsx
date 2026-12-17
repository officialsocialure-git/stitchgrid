"use client";

import React, { useCallback, useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { api } from "@/services/api";
import { loadCartDisplayRows, readBuyerAuthScope } from "@/services/buyerCheckout.service";
import { readGuestWishlistIds } from "@/components/marketplace/homeConfig";

export type BuyerMobileHeaderProps = {
  cartCount?: number;
  wishlistCount?: number;
  wishlistActive?: boolean;
  guestMode?: boolean;
  onLogoPress?: () => void;
  onWishlistPress?: () => void;
  onCartPress?: () => void;
  fullWidth?: boolean;
  className?: string;
};

export function BuyerMobileHeader({
  cartCount,
  wishlistCount,
  wishlistActive,
  guestMode,
  onLogoPress,
  onWishlistPress,
  onCartPress,
  fullWidth = false,
  className = "",
}: BuyerMobileHeaderProps) {
  const router = useRouter();
  const pathname = usePathname() || "";

  const [autoCartCount, setAutoCartCount] = useState(0);
  const [autoWishlistCount, setAutoWishlistCount] = useState(0);
  const [resolvedGuest, setResolvedGuest] = useState(false);

  const syncHeaderState = useCallback(async () => {
    const scope = readBuyerAuthScope();
    const hasGuestQuery =
      typeof window !== "undefined" &&
      new URLSearchParams(window.location.search).get("guest") === "1";
    const isGuest =
      scope.isAuthenticated && scope.isBuyer
        ? false
        : guestMode !== undefined
          ? guestMode
          : !scope.isAuthenticated || hasGuestQuery;
    setResolvedGuest(isGuest);

    if (cartCount === undefined) {
      try {
        const res = await loadCartDisplayRows();
        setAutoCartCount(Array.isArray(res.items) ? res.items.length : 0);
      } catch {
        // Preserve existing count if network request fails
      }
    }

    if (wishlistCount === undefined) {
      if (!scope.isBuyer) {
        setAutoWishlistCount(readGuestWishlistIds().length);
      } else {
        try {
          const wRes = await api.get<{ items?: unknown[] }>("/product-favorites");
          setAutoWishlistCount(Array.isArray(wRes?.items) ? wRes.items.length : 0);
        } catch {
          // Preserve existing count if network request fails
        }
      }
    }
  }, [cartCount, wishlistCount, guestMode]);

  useEffect(() => {
    void syncHeaderState();

    const handleSync = () => {
      void syncHeaderState();
    };
    window.addEventListener("sg-cart-updated", handleSync);
    window.addEventListener("sg-wishlist-updated", handleSync);
    window.addEventListener("sg_workspace_changed", handleSync);
    window.addEventListener("sg_session_expired", handleSync);
    window.addEventListener("storage", handleSync);
    window.addEventListener("focus", handleSync);
    return () => {
      window.removeEventListener("sg-cart-updated", handleSync);
      window.removeEventListener("sg-wishlist-updated", handleSync);
      window.removeEventListener("sg_workspace_changed", handleSync);
      window.removeEventListener("sg_session_expired", handleSync);
      window.removeEventListener("storage", handleSync);
      window.removeEventListener("focus", handleSync);
    };
  }, [syncHeaderState, pathname]);

  const effectiveCartCount = cartCount !== undefined ? cartCount : autoCartCount;
  const effectiveWishlistCount =
    wishlistCount !== undefined ? wishlistCount : autoWishlistCount;
  const isWishlistHighlighted =
    wishlistActive !== undefined
      ? wishlistActive
      : pathname.startsWith("/buyer/wishlist");
  const guestSuffix = resolvedGuest ? "?guest=1" : "";

  const handleLogoClick = () => {
    if (onLogoPress) {
      onLogoPress();
      return;
    }
    router.push(`/buyer/products${guestSuffix}`);
  };

  const handleWishlistClick = () => {
    if (onWishlistPress) {
      onWishlistPress();
      return;
    }
    router.push(`/buyer/wishlist${guestSuffix}`);
  };

  const handleCartClick = () => {
    if (onCartPress) {
      onCartPress();
      return;
    }
    router.push(`/buyer/cart${guestSuffix}`);
  };

  return (
    <header
      className={`sg-home-header sg-mobile-shared-header ${
        fullWidth ? "sg-mobile-shared-header-full" : ""
      } ${className}`.trim()}
    >
      <button
        type="button"
        className="sg-brand-wordmark"
        onClick={handleLogoClick}
        aria-label="STITCHGRID Home"
      >
        <span className="sg-wordmark-stitch">STITCH</span>
        <span className="sg-wordmark-grid">GRID</span>
      </button>

      <div className="sg-header-actions">
        <button
          type="button"
          className={`sg-header-icon-btn ${isWishlistHighlighted ? "is-active" : ""}`}
          onClick={handleWishlistClick}
          aria-label={`Wishlist (${effectiveWishlistCount})`}
        >
          <svg viewBox="0 0 24 24" className="sg-header-svg" aria-hidden="true">
            <path
              d="M12 20.6l-1.45-1.32C5.4 14.56 2 11.48 2 7.75 2 4.72 4.42 2.4 7.45 2.4c1.74 0 3.41.81 4.55 2.09C13.14 3.21 14.81 2.4 16.55 2.4 19.58 2.4 22 4.72 22 7.75c0 3.73-3.4 6.81-8.55 11.54L12 20.6z"
              fill={isWishlistHighlighted ? "#D68B0E" : "none"}
              stroke={isWishlistHighlighted ? "#D68B0E" : "#17181C"}
              strokeWidth="1.9"
            />
          </svg>
          <span className="sg-cart-badge" aria-hidden="true">
            {effectiveWishlistCount > 99 ? "99+" : effectiveWishlistCount}
          </span>
        </button>

        <button
          type="button"
          className="sg-header-icon-btn"
          onClick={handleCartClick}
          aria-label={`Cart (${effectiveCartCount})`}
        >
          <svg viewBox="0 0 24 24" className="sg-header-svg" aria-hidden="true">
            <path
              d="M3 4h2.2l1.9 9.2a1.2 1.2 0 0 0 1.18.96h8.95a1.2 1.2 0 0 0 1.16-.9l1.45-5.76H6.1"
              fill="none"
              stroke="#17181C"
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx="9.2" cy="19.2" r="1.45" fill="#17181C" />
            <circle cx="17.2" cy="19.2" r="1.45" fill="#17181C" />
          </svg>
          <span className="sg-cart-badge">{effectiveCartCount}</span>
        </button>
      </div>
    </header>
  );
}
