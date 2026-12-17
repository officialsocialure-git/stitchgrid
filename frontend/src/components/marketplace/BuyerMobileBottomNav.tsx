"use client";

import React, { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { readBuyerAuthScope } from "@/services/buyerCheckout.service";
import { useNotifications } from "@/hooks/useNotifications";

export type BuyerBottomNavTab = "home" | "categories" | "orders" | "chats" | "profile" | "none";

export type BuyerMobileBottomNavProps = {
  activeTab?: BuyerBottomNavTab;
  guestMode?: boolean;
  onHomePress?: () => void;
  onCategoriesPress?: () => void;
  fullWidth?: boolean;
  className?: string;
};

const PROFILE_ROUTE_PREFIXES = [
  "/buyer/account",
  "/settings",
  "/dashboard",
  "/rfqs",
  "/quotations",
  "/samples",
  "/payments",
  "/production",
  "/reviews",
  "/disputes",
];

export function BuyerMobileBottomNav({
  activeTab,
  guestMode,
  onHomePress,
  onCategoriesPress,
  fullWidth = false,
  className = "",
}: BuyerMobileBottomNavProps) {
  const router = useRouter();
  const pathname = usePathname() || "";
  const { unreadCount } = useNotifications();

  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [resolvedGuest, setResolvedGuest] = useState(false);
  const [isCategoryPlpQuery, setIsCategoryPlpQuery] = useState(false);

  useEffect(() => {
    const syncNavAuth = () => {
      const scope = readBuyerAuthScope();
      setIsAuthenticated(scope.isAuthenticated);
      const params =
        typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;
      const hasGuest = params?.get("guest") === "1";
      const nextGuest =
        scope.isAuthenticated && scope.isBuyer
          ? false
          : guestMode !== undefined
            ? guestMode
            : !scope.isAuthenticated || hasGuest;
      setResolvedGuest(nextGuest);
      setIsCategoryPlpQuery(params?.get("mode") === "category");
    };

    syncNavAuth();
    window.addEventListener("sg_workspace_changed", syncNavAuth);
    window.addEventListener("sg_session_expired", syncNavAuth);
    window.addEventListener("storage", syncNavAuth);
    window.addEventListener("focus", syncNavAuth);
    return () => {
      window.removeEventListener("sg_workspace_changed", syncNavAuth);
      window.removeEventListener("sg_session_expired", syncNavAuth);
      window.removeEventListener("storage", syncNavAuth);
      window.removeEventListener("focus", syncNavAuth);
    };
  }, [pathname, guestMode]);

  const effectiveTab: BuyerBottomNavTab =
    activeTab !== undefined
      ? activeTab
      : pathname.startsWith("/buyer/categories") ||
          (pathname.startsWith("/buyer/products") && isCategoryPlpQuery)
        ? "categories"
        : pathname === "/buyer/products"
          ? "home"
          : pathname.startsWith("/orders") || pathname.startsWith("/buyer/to-pay") || pathname.startsWith("/buyer/to-ship") || pathname.startsWith("/buyer/to-receive") || pathname.startsWith("/buyer/to-review") || pathname.startsWith("/buyer/refunds") || pathname.startsWith("/buyer/payment-history")
            ? "orders"
            : pathname.startsWith("/messages")
              ? "chats"
              : PROFILE_ROUTE_PREFIXES.some((prefix) => pathname.startsWith(prefix))
                ? "profile"
                : "none";

  const guestSuffix = resolvedGuest ? "?guest=1" : "";

  const handleNav = (tab: Exclude<BuyerBottomNavTab, "none">) => {
    if (tab === "home") {
      if (onHomePress) {
        onHomePress();
      } else {
        router.push(`/buyer/products${guestSuffix}`);
      }
      return;
    }

    if (tab === "categories") {
      if (onCategoriesPress) {
        onCategoriesPress();
      } else {
        router.push(`/buyer/categories${guestSuffix}`);
      }
      return;
    }

    const authed = isAuthenticated || readBuyerAuthScope().isAuthenticated;
    if (!authed) {
      const target =
        tab === "orders"
          ? "/orders"
          : tab === "chats"
            ? "/messages"
            : "/buyer/account";
      router.push(`/login?redirect=${encodeURIComponent(target)}`);
      return;
    }

    if (tab === "orders") {
      router.push("/orders");
    } else if (tab === "chats") {
      router.push("/messages");
    } else if (tab === "profile") {
      router.push("/buyer/account");
    }
  };

  return (
    <nav
      className={`sg-bottom-nav ${fullWidth ? "sg-bottom-nav-full" : ""} ${className}`.trim()}
      aria-label="Primary navigation"
    >
      <button
        type="button"
        className={`sg-nav-item ${effectiveTab === "home" ? "active" : ""}`}
        aria-current={effectiveTab === "home" ? "page" : undefined}
        onClick={() => handleNav("home")}
      >
        <svg viewBox="0 0 24 24" className="sg-nav-svg" aria-hidden="true">
          {effectiveTab === "home" ? (
            <path d="M12 3L3 10.2V21h6.2v-6h5.6v6H21V10.2L12 3Z" fill="currentColor" />
          ) : (
            <path
              d="M12 3.2L3.5 10.2V20.5h5.8v-5.8h5.4v5.8h5.8V10.2L12 3.2Z"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.85"
              strokeLinejoin="round"
            />
          )}
        </svg>
        <span>Home</span>
      </button>

      <button
        type="button"
        className={`sg-nav-item ${effectiveTab === "categories" ? "active" : ""}`}
        aria-current={effectiveTab === "categories" ? "page" : undefined}
        onClick={() => handleNav("categories")}
      >
        <svg viewBox="0 0 24 24" className="sg-nav-svg" aria-hidden="true">
          {effectiveTab === "categories" ? (
            <>
              <rect x="3.5" y="3.5" width="7.2" height="7.2" rx="1.4" fill="currentColor" />
              <rect x="13.3" y="3.5" width="7.2" height="7.2" rx="1.4" fill="currentColor" />
              <rect x="3.5" y="13.3" width="7.2" height="7.2" rx="1.4" fill="currentColor" />
              <rect x="13.3" y="13.3" width="7.2" height="7.2" rx="1.4" fill="currentColor" />
            </>
          ) : (
            <>
              <rect
                x="3.5"
                y="3.5"
                width="7"
                height="7"
                rx="1.4"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.9"
              />
              <rect
                x="13.5"
                y="3.5"
                width="7"
                height="7"
                rx="1.4"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.9"
              />
              <rect
                x="3.5"
                y="13.5"
                width="7"
                height="7"
                rx="1.4"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.9"
              />
              <rect
                x="13.5"
                y="13.5"
                width="7"
                height="7"
                rx="1.4"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.9"
              />
            </>
          )}
        </svg>
        <span>Categories</span>
      </button>

      <button
        type="button"
        className={`sg-nav-item ${effectiveTab === "orders" ? "active" : ""}`}
        aria-current={effectiveTab === "orders" ? "page" : undefined}
        onClick={() => handleNav("orders")}
      >
        <svg viewBox="0 0 24 24" className="sg-nav-svg" aria-hidden="true">
          <path
            d="M12 2.8L4 7.2v9.6l8 4.4 8-4.4V7.2l-8-4.4Zm0 0v8.6m0 0l8-4.2m-8 4.2L4 7.2"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        <span>Orders</span>
      </button>

      <button
        type="button"
        className={`sg-nav-item ${effectiveTab === "chats" ? "active" : ""}`}
        aria-current={effectiveTab === "chats" ? "page" : undefined}
        onClick={() => handleNav("chats")}
      >
        <svg viewBox="0 0 24 24" className="sg-nav-svg" aria-hidden="true">
          <path
            d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v9a2.5 2.5 0 0 1-2.5 2.5H9l-5 4V5.5Z"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path
            d="M8 8.5h8M8 12h5.5"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </svg>
        <span>Chats</span>
      </button>

      <button
        type="button"
        className={`sg-nav-item ${effectiveTab === "profile" ? "active" : ""}`}
        aria-current={effectiveTab === "profile" ? "page" : undefined}
        onClick={() => handleNav("profile")}
      >
        <span className="relative inline-flex items-center justify-center">
          <svg viewBox="0 0 24 24" className="sg-nav-svg" aria-hidden="true">
            <circle
              cx="12"
              cy="8"
              r="3.6"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.9"
            />
            <path
              d="M5 20a7 7 0 0 1 14 0"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
            />
          </svg>
          {unreadCount > 0 && (
            <span className="absolute -top-1.5 -right-2.5 flex h-[17px] min-w-[17px] items-center justify-center rounded-full border-[1.5px] border-white bg-[#D68B0E] px-1 text-[9.5px] font-extrabold leading-none text-white" aria-label={`${unreadCount} unread notifications`}>
              {unreadCount > 99 ? "99+" : unreadCount}
            </span>
          )}
        </span>
        <span>Profile</span>
      </button>
    </nav>
  );
}
