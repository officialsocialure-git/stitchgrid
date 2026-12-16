"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/services/api";
import { authService } from "@/services/auth.service";
import {
  isMobileWebViewport,
  loadCartDisplayRows,
  readBuyerAuthScope,
} from "@/services/buyerCheckout.service";
import { realtime } from "@/services/realtime.service";
import { readGuestWishlistIds, resolveMediaUrl } from "@/components/marketplace/homeConfig";
import { useRealtimeSync } from "@/hooks/useRealtimeSync";
import { BuyerMobileHeader } from "@/components/marketplace/BuyerMobileHeader";
import { BuyerMobileBottomNav } from "@/components/marketplace/BuyerMobileBottomNav";

type BusinessMediaItem = {
  id?: string;
  mediaType: string;
  url: string;
};

type OrgProfile = {
  id: string;
  name: string;
  legalName?: string | null;
  taxId?: string | null;
  city?: string | null;
  country?: string | null;
  address?: string | null;
  verificationStatus?: "APPROVED" | "PENDING" | "REJECTED" | string;
  businessMedia?: BusinessMediaItem[];
};

type PurchaseOrderSummary = {
  id: string;
  buyerOrgId: string;
  status: string;
  buyerReviewSubmitted?: boolean;
  samples?: { notes?: string | null; status?: string }[];
};

type PaymentOrderSummary = {
  id: string;
  buyerOrgId: string;
  paymentPlan?: {
    milestones?: { status: string }[];
  } | null;
  paymentTransactions?: {
    status: string;
    refunds?: { status: string }[];
  }[];
};

type BuyerNotificationRow = {
  id: string;
  title?: string;
  body?: string;
  type?: string;
  category?: string;
  readAt?: string | null;
  createdAt?: string;
};

const PRE_SHIP_STATUSES = new Set([
  "PO_CREATED",
  "PENDING_ACCEPTANCE",
  "ACCEPTED",
  "SAMPLE_PENDING",
  "SAMPLE_APPROVED",
  "PRODUCTION_STARTED",
  "IN_PRODUCTION",
  "QC_PENDING",
  "QC",
  "READY_TO_DISPATCH",
]);

function getInitials(name: string): string {
  const parts = String(name || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "SG";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export default function BuyerAccountPage() {
  const router = useRouter();

  const [authReady, setAuthReady] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isBuyer, setIsBuyer] = useState(false);
  const [buyerOrgId, setBuyerOrgId] = useState("");
  const [userName, setUserName] = useState("");

  const [profile, setProfile] = useState<OrgProfile | null>(null);
  const [logoUrl, setLogoUrl] = useState("");
  const [orders, setOrders] = useState<PurchaseOrderSummary[]>([]);
  const [paymentOrders, setPaymentOrders] = useState<PaymentOrderSummary[]>([]);
  const [wishlistCount, setWishlistCount] = useState(0);
  const [cartCount, setCartCount] = useState(0);
  const [unreadMessagesCount, setUnreadMessagesCount] = useState(0);
  const [notifications, setNotifications] = useState<BuyerNotificationRow[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [notifBusy, setNotifBusy] = useState(false);
  const [editOrgOpen, setEditOrgOpen] = useState(false);
  const [orgForm, setOrgForm] = useState({ name: "", legalName: "", taxId: "", city: "", country: "", address: "" });
  const [orgSaving, setOrgSaving] = useState(false);
  const [orgError, setOrgError] = useState("");

  const loadData = useCallback(async (quiet = false) => {
    if (typeof window === "undefined") return;
    const scope = readBuyerAuthScope();
    setIsAuthenticated(scope.isAuthenticated);
    setIsBuyer(scope.isBuyer);
    setBuyerOrgId(scope.buyerOrgId);
    setAuthReady(true);

    try {
      const rawUser = localStorage.getItem("sg_user");
      const parsedUser = rawUser ? JSON.parse(rawUser) : null;
      const rawMember = localStorage.getItem("sg_membership");
      const parsedMember = rawMember ? JSON.parse(rawMember) : null;
      const resolvedName =
        String(parsedUser?.fullName || parsedMember?.organization?.name || "").trim();
      if (resolvedName) setUserName(resolvedName);
    } catch {
      // ignore storage read error
    }

    if (!scope.isAuthenticated || !scope.buyerOrgId) {
      setWishlistCount(readGuestWishlistIds().length);
      loadCartDisplayRows()
        .then((res) => setCartCount(res.items.length))
        .catch(() => {});
      setLoading(false);
      return;
    }

    if (!quiet) setLoading(true);
    setError("");
    try {
      const orgId = scope.buyerOrgId;
      const [
        orgData,
        galleryData,
        ordersData,
        payDash,
        favoritesRes,
        notificationsData,
        cartData,
        conversationsData,
      ] = await Promise.all([
        api.get<OrgProfile>(`/organization-profile?organizationId=${encodeURIComponent(orgId)}`),
        api
          .get<BusinessMediaItem[]>(`/business-gallery?organizationId=${encodeURIComponent(orgId)}`)
          .catch(() => [] as BusinessMediaItem[]),
        api.get<PurchaseOrderSummary[]>("/purchase-orders").catch(() => []),
        api
          .get<{ orders?: PaymentOrderSummary[] }>("/payments/dashboard")
          .catch(() => ({ orders: [] })),
        api.get<{ items?: string[] }>("/product-favorites").catch(() => ({ items: [] })),
        api.get<BuyerNotificationRow[]>("/notifications").catch(() => []),
        loadCartDisplayRows().catch(() => ({ items: [], isGuest: false, buyerOrgId: orgId })),
        api.get<Array<{ unreadCount?: number }>>("/conversations").catch(() => []),
      ]);

      setProfile(orgData);
      const logoMedia =
        (Array.isArray(galleryData) ? galleryData : []).find(
          (m) => m.mediaType === "COMPANY_LOGO"
        ) ||
        (orgData?.businessMedia || []).find((m) => m.mediaType === "COMPANY_LOGO") ||
        (orgData?.businessMedia || []).find((m) => m.mediaType === "COMPANY_PHOTO");
      setLogoUrl(logoMedia?.url ? resolveMediaUrl(logoMedia.url) : "");

      const buyerOrders = (Array.isArray(ordersData) ? ordersData : []).filter(
        (o) => o.buyerOrgId === orgId
      );
      setOrders(buyerOrders);

      const buyerPayOrders = (Array.isArray(payDash?.orders) ? payDash.orders : []).filter(
        (o) => o.buyerOrgId === orgId
      );
      setPaymentOrders(buyerPayOrders);

      setWishlistCount(Array.isArray(favoritesRes?.items) ? favoritesRes.items.length : 0);
      setNotifications(Array.isArray(notificationsData) ? notificationsData : []);
      setCartCount(Array.isArray(cartData?.items) ? cartData.items.length : 0);
      setUnreadMessagesCount(
        Array.isArray(conversationsData)
          ? conversationsData.reduce((sum, c) => sum + (Number(c?.unreadCount) || 0), 0)
          : 0
      );
    } catch (err: any) {
      setError(err?.message || "Unable to load buyer account information.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData(false);
  }, [loadData]);

  useRealtimeSync({
    topics: [
      "order:created",
      "order:updated",
      "payment:updated",
      "payment:refund_updated",
      "sample:created",
      "sample:updated",
      "notification:new",
      "rfq:updated",
      "quotation:created",
      "quotation:updated",
      "admin:verification_updated",
    ],
    onSync: () => loadData(true),
    pollIntervalMs: 30000,
    enabled: isBuyer,
  });

  const orderCounts = useMemo(() => {
    const dueIds = new Set<string>();
    orders.forEach((order) => {
      const sampleRecords = (order.samples || [])
        .map((s) => {
          try {
            const meta = JSON.parse(s.notes || "{}");
            return {
              amount: Number(meta.samplePrice || 0),
              status: String(meta.samplePaymentStatus || s.status || "").toUpperCase(),
            };
          } catch {
            return { amount: 0, status: String(s.status || "").toUpperCase() };
          }
        })
        .filter((s) => s.amount > 0);
      const unpaidSample = sampleRecords.find(
        (s) => !["PAID", "COMPLETED"].includes(s.status)
      );
      const sampleEligible = !["PO_CREATED", "PENDING_ACCEPTANCE", "CANCELLED"].includes(
        order.status
      );
      const sampleApproved = [
        "SAMPLE_APPROVED",
        "PRODUCTION_STARTED",
        "IN_PRODUCTION",
        "QC_PENDING",
        "QC",
        "READY_TO_DISPATCH",
        "DISPATCHED",
        "DELIVERED",
        "COMPLETED",
      ].includes(order.status);
      const paymentOrder = paymentOrders.find((p) => p.id === order.id);
      const hasDueMilestone = (paymentOrder?.paymentPlan?.milestones || []).some(
        (m) => m.status === "DUE"
      );
      if (unpaidSample && sampleEligible) dueIds.add(order.id);
      else if (!unpaidSample && hasDueMilestone && (!sampleRecords.length || sampleApproved)) {
        dueIds.add(order.id);
      }
    });

    const toPay = dueIds.size;
    const toShip = orders.filter((o) => PRE_SHIP_STATUSES.has(o.status)).length;
    const toReceive = orders.filter((o) => o.status === "DISPATCHED").length;
    const toReview = orders.filter(
      (o) => ["DELIVERED", "COMPLETED"].includes(o.status) && !o.buyerReviewSubmitted
    ).length;
    const refund = paymentOrders.filter((o) =>
      (o.paymentTransactions || []).some((tx) => (tx.refunds || []).length > 0)
    ).length;

    return { toPay, toShip, toReceive, toReview, refund };
  }, [orders, paymentOrders]);

  const shortcutCounts = useMemo(() => {
    const unread = notifications.filter((n) => !n.readAt);
    let rfqs = 0;
    let requests = 0;
    let offers = 0;
    let samples = 0;
    unread.forEach((n) => {
      const text = `${n.type || ""} ${n.category || ""} ${n.title || ""} ${n.body || ""}`.toLowerCase();
      if (/sample/.test(text)) samples += 1;
      else if (/quotation|quote|offer/.test(text)) offers += 1;
      else if (/rfq created|new rfq|rfq invitation|rfq request/.test(text)) rfqs += 1;
      else if (/request|rfq/.test(text)) requests += 1;
    });
    return {
      rfqs,
      requests,
      offers,
      samples,
      favorites: wishlistCount,
      notifications: unread.length,
    };
  }, [notifications, wishlistCount]);

  const verificationMeta = useMemo(() => {
    const status = String(profile?.verificationStatus || "PENDING").toUpperCase();
    if (status === "APPROVED") {
      return {
        status,
        pillLabel: "Verified",
        pillClass: "bg-[#E8F6EF] text-[#008F55]",
        bannerClass: "border-[#B6E0CB] bg-[#E8F6EF]",
        iconColor: "#008F55",
        title: "Account Verified",
        subtitle: "Your business buyer account is verified for sourcing and orders.",
      };
    }
    if (status === "REJECTED") {
      return {
        status,
        pillLabel: "Action required",
        pillClass: "bg-rose-100 text-rose-800",
        bannerClass: "border-rose-200 bg-rose-50",
        iconColor: "#DC2626",
        title: "Verification Requires Attention",
        subtitle: "Open Organization Settings to review and update your business details.",
      };
    }
    return {
      status,
      pillLabel: "Pending verification",
      pillClass: "bg-[#F8E0C8] text-[#B87409]",
      bannerClass: "border-[#E9DCCB] bg-[#FFF8EB]",
      iconColor: "#D68B0E",
      title: "Verification in Progress",
      subtitle: "We'll notify you as soon as your business buyer account is verified.",
    };
  }, [profile?.verificationStatus]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchTerm.trim();
    const qs = new URLSearchParams();
    if (q) qs.set("q", q);
    if (!isAuthenticated) qs.set("guest", "1");
    const str = qs.toString();
    router.push(str ? `/buyer/products?${str}` : "/buyer/products");
  };

  const handleConfirmLogout = () => {
    setLogoutConfirmOpen(false);
    authService.logout();
    if (isMobileWebViewport()) {
      realtime.refreshAuthToken();
      window.dispatchEvent(new CustomEvent("sg-cart-updated"));
      window.dispatchEvent(new CustomEvent("sg-wishlist-updated"));
      window.dispatchEvent(new CustomEvent("sg_workspace_changed", { detail: null }));
      window.location.href = "/";
      return;
    }
    window.location.href = "/buyer/products?guest=1";
  };

  const handleMarkAllNotificationsRead = async () => {
    if (notifBusy) return;
    setNotifBusy(true);
    try {
      await api.patch("/notifications/read-all", {});
      const now = new Date().toISOString();
      setNotifications((prev) => prev.map((n) => ({ ...n, readAt: n.readAt || now })));
    } catch {
      // ignore
    } finally {
      setNotifBusy(false);
    }
  };

  const handleMarkSingleRead = async (id: string) => {
    try {
      await api.patch(`/notifications/${encodeURIComponent(id)}/read`, {});
      const now = new Date().toISOString();
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, readAt: n.readAt || now } : n))
      );
    } catch {
      // ignore
    }
  };

  const handleOpenEditOrg = () => {
    setOrgError("");
    setOrgForm({
      name: profile?.name || "",
      legalName: profile?.legalName || "",
      taxId: profile?.taxId || "",
      city: profile?.city || "",
      country: profile?.country || "India",
      address: profile?.address || "",
    });
    setEditOrgOpen(true);
  };

  const handleSaveOrgProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = orgForm.name.trim();
    if (trimmedName.length < 2) {
      setOrgError("Company name must contain at least 2 characters.");
      return;
    }
    if (!buyerOrgId) return;
    setOrgSaving(true);
    setOrgError("");
    try {
      const updated = await api.put<OrgProfile>("/organization-profile", {
        organizationId: buyerOrgId,
        name: trimmedName,
        legalName: orgForm.legalName.trim() || undefined,
        taxId: orgForm.taxId.trim() || undefined,
        city: orgForm.city.trim() || undefined,
        country: orgForm.country.trim() || undefined,
        address: orgForm.address.trim() || undefined,
      });
      setProfile((prev) => ({ ...(prev || {}), ...updated }));
      setEditOrgOpen(false);
    } catch (err: unknown) {
      setOrgError(err instanceof Error ? err.message : "Unable to update organization details.");
    } finally {
      setOrgSaving(false);
    }
  };

  const displayName = profile?.name || userName || "Buyer Account";

  const orderShortcuts = [
    { label: "To Pay", icon: "credit_score", count: orderCounts.toPay, href: "/payments" },
    { label: "To Ship", icon: "inventory_2", count: orderCounts.toShip, href: "/orders" },
    { label: "To Receive", icon: "local_shipping", count: orderCounts.toReceive, href: "/orders" },
    { label: "To Review", icon: "check_circle_outline", count: orderCounts.toReview, href: "/reviews" },
    { label: "Refund", icon: "sync", count: orderCounts.refund, href: "/disputes" },
  ];

  const accountShortcuts = [
    {
      label: "RFQs",
      icon: "description",
      count: shortcutCounts.rfqs,
      onClick: () => router.push("/rfqs"),
    },
    {
      label: "My Requests",
      icon: "article",
      count: shortcutCounts.requests,
      onClick: () => router.push("/rfqs"),
    },
    {
      label: "My Offers",
      icon: "sync",
      count: shortcutCounts.offers,
      onClick: () => router.push("/quotations"),
    },
    {
      label: "Samples",
      icon: "checkroom",
      count: shortcutCounts.samples,
      onClick: () => router.push("/samples"),
    },
    {
      label: "Favorites",
      icon: "favorite_border",
      count: shortcutCounts.favorites,
      onClick: () => router.push("/buyer/wishlist"),
    },
    {
      label: "Notifications",
      icon: "notifications_none",
      count: shortcutCounts.notifications,
      onClick: () => {
        if (typeof window !== "undefined" && window.matchMedia("(max-width: 1023px)").matches) {
          router.push("/buyer/notifications");
        } else {
          setNotificationsOpen(true);
        }
      },
    },
  ];

  return (
    <div className="min-h-screen bg-[#FDFCF8] text-[#17181C]">
      {/* ==================== MOBILE / TABLET BUYER PROFILE (< 1024px) ==================== */}
      <div className="lg:hidden sg-home-viewport">
        <div className="sg-home-shell" style={{ background: "#FDFCF8" }}>
          <BuyerMobileHeader
            cartCount={cartCount}
            wishlistCount={wishlistCount}
            guestMode={!isAuthenticated}
          />

          <main className="px-4 py-4 space-y-3 flex-1">
            <h1 className="text-[18px] font-semibold tracking-tight text-[#17181C]">
              My Account
            </h1>

            {authReady && (!isAuthenticated || !isBuyer || !buyerOrgId) ? (
              <div className="rounded-2xl border border-[#E9DCCB] bg-white p-6 text-center space-y-3">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#F8E0C8] text-[#B87409]">
                  <span className="material-symbols-outlined text-[24px]">person</span>
                </div>
                <p className="text-base font-extrabold text-[#17181C]">
                  {isAuthenticated
                    ? "Switch to Buyer Workspace"
                    : "Sign in to view your Buyer Profile"}
                </p>
                <p className="text-xs text-[#5C5852]">
                  {isAuthenticated
                    ? "Open your workspace dashboard or sign in with a Buyer organization."
                    : "Manage your orders, RFQs, quotations, samples, and compliance details."}
                </p>
                <div className="flex flex-col gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      router.push(
                        isAuthenticated
                          ? "/dashboard"
                          : `/login?redirect=${encodeURIComponent("/buyer/account")}`
                      )
                    }
                    className="w-full h-11 rounded-xl bg-[#D68B0E] text-white text-sm font-bold"
                  >
                    {isAuthenticated ? "Open Workspace Dashboard" : "Sign In"}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      router.push(`/buyer/products${isAuthenticated ? "" : "?guest=1"}`)
                    }
                    className="w-full h-11 rounded-xl border border-[#E9DCCB] bg-[#FDFCF8] text-[#17181C] text-sm font-semibold"
                  >
                    Back to Marketplace
                  </button>
                </div>
              </div>
            ) : loading ? (
              <div className="space-y-3.5">
                <div className="h-24 rounded-2xl border border-[#E9DCCB] bg-white animate-pulse" />
                <div className="h-28 rounded-2xl border border-[#E9DCCB] bg-white animate-pulse" />
                <div className="h-28 rounded-2xl border border-[#E9DCCB] bg-white animate-pulse" />
              </div>
            ) : error ? (
              <div className="rounded-2xl border border-rose-200 bg-white p-6 text-center space-y-3">
                <p className="text-xs font-semibold text-rose-700">{error}</p>
                <button
                  type="button"
                  onClick={() => void loadData(false)}
                  className="rounded-xl bg-[#D68B0E] px-4 py-2 text-xs font-bold text-white"
                >
                  Retry
                </button>
              </div>
            ) : (
              <>
                {/* Company Profile Card */}
                <section
                  aria-label="Buyer Profile"
                  role="button"
                  tabIndex={0}
                  onClick={handleOpenEditOrg}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") handleOpenEditOrg();
                  }}
                  className="rounded-[16px] border border-[#E9DCCB] p-3 flex items-center justify-between gap-3 cursor-pointer active:opacity-90"
                  style={{
                    background:
                      "linear-gradient(115deg, #FFFFFF 42%, #FFF5E4 80%, #F8E0C8 100%)",
                  }}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="h-14 w-14 shrink-0 rounded-full border border-[#E9DCCB] bg-[#F8E0C8] text-[#B87409] text-base font-extrabold flex items-center justify-center overflow-hidden">
                      {logoUrl ? (
                        <img
                          src={logoUrl}
                          alt={displayName}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        getInitials(displayName)
                      )}
                    </div>
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <h2 className="text-[14.5px] font-semibold text-[#17181C] truncate">
                          {displayName}
                        </h2>
                        <span className="rounded-full bg-[#F8E0C8] px-2 py-0.5 text-[11px] font-medium text-[#B87409]">
                          Buyer
                        </span>
                      </div>
                      <p className="text-[12px] text-[#5C5852]">Enterprise Buyer Account</p>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${verificationMeta.pillClass}`}
                      >
                        {verificationMeta.pillLabel}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label="Organization settings"
                    onClick={(e) => {
                      e.stopPropagation();
                      router.push("/settings");
                    }}
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] border border-[#E9DCCB] bg-white text-[#D68B0E] active:bg-[#FDF6EA]"
                  >
                    <span className="material-symbols-outlined text-[18px]">settings</span>
                  </button>
                </section>

                {/* My Orders */}
                <section
                  aria-label="My Orders"
                  className="rounded-[16px] border border-[#E9DCCB] bg-white p-3 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="h-3.5 w-1 rounded-full bg-[#D68B0E]" />
                      <h2 className="text-[14.5px] font-semibold text-[#17181C]">My Orders</h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => router.push("/orders")}
                      className="text-[12.5px] font-semibold text-[#D68B0E]"
                    >
                      View All
                    </button>
                  </div>
                  <div className="grid grid-cols-5 gap-1.5">
                    {orderShortcuts.map((item) => (
                      <button
                        key={item.label}
                        type="button"
                        onClick={() => router.push(window.matchMedia("(max-width: 767px)").matches && item.label === "To Pay" ? "/buyer/to-pay" : window.matchMedia("(max-width: 767px)").matches && item.label === "To Ship" ? "/buyer/to-ship" : window.matchMedia("(max-width: 767px)").matches && item.label === "To Receive" ? "/buyer/to-receive" : window.matchMedia("(max-width: 767px)").matches && item.label === "To Review" ? "/buyer/to-review" : window.matchMedia("(max-width: 767px)").matches && item.label === "Refund" ? "/buyer/refunds" : item.href)}
                        className="relative flex flex-col items-center justify-center gap-1 py-2.5 px-1 text-center focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D68B0E]"
                      >
                        <span className="material-symbols-outlined text-[20px] text-[#D68B0E]">
                          {item.icon}
                        </span>
                        <span className="text-[10px] font-semibold text-[#17181C] leading-tight">
                          {item.label}
                        </span>
                        {item.count > 0 && (
                          <span className="absolute -top-1.5 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#D68B0E] text-white text-[9px] font-extrabold flex items-center justify-center">
                            {item.count}
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                </section>

                {/* Buyer Account Shortcuts */}
                <section
                  aria-label="Buyer Shortcuts"
                  className="rounded-[16px] border border-[#E9DCCB] bg-white p-3 space-y-3"
                >
                  <div className="flex items-center gap-2">
                    <span className="h-3.5 w-1 rounded-full bg-[#D68B0E]" />
                    <h2 className="text-[14.5px] font-semibold text-[#17181C]">Account Shortcuts</h2>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {accountShortcuts.map((item) => (
                      <button
                        key={item.label}
                        type="button"
                        onClick={() => item.label === "RFQs" ? router.push("/rfqs?createRfq=1") : item.onClick()}
                        className="relative flex flex-col items-center justify-center gap-1.5 rounded-[12px] border border-[#F2EBE1] bg-[#FDFCF8] py-3 px-2 text-center"
                      >
                        <span className="material-symbols-outlined text-[20px] text-[#D68B0E]">
                          {item.icon}
                        </span>
                        <span className="text-[11px] font-medium text-[#17181C] leading-tight">
                          {item.label}
                        </span>
                        {item.count > 0 && (
                          <span className="absolute top-1 right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-[#D68B0E] text-white text-[9px] font-bold flex items-center justify-center">
                            {item.count}
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                </section>

                {/* Verification Banner */}
                <section
                  className={`rounded-[16px] border p-3 flex items-start gap-2.5 ${verificationMeta.bannerClass}`}
                >
                  <span
                    className="material-symbols-outlined text-[20px] shrink-0"
                    style={{ color: verificationMeta.iconColor }}
                  >
                    verified_user
                  </span>
                  <div className="min-w-0">
                    <p className="text-[13.5px] font-semibold text-[#17181C]">
                      {verificationMeta.title}
                    </p>
                    <p className="text-[12px] text-[#5C5852] mt-0.5">
                      {verificationMeta.subtitle}
                    </p>
                  </div>
                </section>

                {/* Support & Legal */}
                <section className="rounded-2xl border border-[#E9DCCB] bg-white overflow-hidden divide-y divide-[#F2EBE1]">
                  <button
                    type="button"
                    onClick={() => router.push("/resources")}
                    className="w-full px-4 py-3 flex items-center justify-between text-left"
                  >
                    <span className="text-[13px] font-semibold text-[#17181C]">
                      Help Center & Resources
                    </span>
                    <span className="material-symbols-outlined text-[18px] text-[#8F877D]">
                      chevron_right
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => router.push("/privacy-policy")}
                    className="w-full px-4 py-3 flex items-center justify-between text-left"
                  >
                    <span className="text-[13px] font-semibold text-[#17181C]">
                      Privacy Policy & Terms
                    </span>
                    <span className="material-symbols-outlined text-[18px] text-[#8F877D]">
                      chevron_right
                    </span>
                  </button>
                </section>

                {/* Log Out */}
                <button
                  type="button"
                  onClick={() => setLogoutConfirmOpen(true)}
                  className="w-full min-h-[42px] rounded-[12px] border border-rose-200 bg-white text-rose-700 text-[13.5px] font-semibold flex items-center justify-center gap-2"
                >
                  <span className="material-symbols-outlined text-[18px]">logout</span>
                  <span>Log Out</span>
                </button>
              </>
            )}
          </main>

          <BuyerMobileBottomNav activeTab="profile" guestMode={!isAuthenticated} />
        </div>
      </div>

      {/* ==================== DESKTOP VIEW (>= 1024px) — EXACT REFERENCE ==================== */}
      <div className="hidden lg:block min-h-screen bg-[#FDFCF8]">
        {/* Full-Width Desktop Marketplace Header */}
        <header className="sticky top-0 z-40 border-b border-[#E9DCCB] bg-white">
          <div className="mx-auto flex h-[70px] max-w-[1360px] items-center justify-between gap-5 px-8">
            <div className="flex flex-1 items-center gap-5 min-w-0">
              <button
                type="button"
                onClick={() =>
                  router.push(`/buyer/products${isAuthenticated ? "" : "?guest=1"}`)
                }
                className="text-[22px] font-black tracking-tight shrink-0"
                aria-label="STITCHGRID Home"
              >
                <span className="text-[#17181C]">STITCH</span>
                <span className="text-[#D68B0E]">GRID</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  router.push(`/buyer/categories${isAuthenticated ? "" : "?guest=1"}`)
                }
                className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[13.5px] font-semibold text-[#17181C] hover:bg-[#FFF4DF] hover:text-[#B87409] shrink-0 transition"
              >
                <span>All Categories</span>
                <span className="material-symbols-outlined text-[17px]">expand_more</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  router.push(`/resources${isAuthenticated ? "" : "?guest=1"}`)
                }
                className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[13.5px] font-semibold text-[#17181C] hover:bg-[#FFF4DF] hover:text-[#B87409] shrink-0 transition"
              >
                <span>Resources</span>
                <span className="material-symbols-outlined text-[17px]">expand_more</span>
              </button>

              <form
                onSubmit={handleSearch}
                className="flex h-10 flex-1 max-w-[440px] items-center gap-2 rounded-full border border-[#E9DCCB] bg-[#FDFCF8] px-4 focus-within:border-[#D68B0E] focus-within:bg-white transition"
              >
                <span className="material-symbols-outlined text-[18px] text-[#8F877D]">
                  search
                </span>
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search for fabrics, garments, trims, manufacturers..."
                  className="w-full bg-transparent text-[13px] text-[#17181C] placeholder-[#8F877D] outline-none"
                />
              </form>
            </div>

            <div className="flex items-center gap-4 shrink-0">
              <button
                type="button"
                onClick={() =>
                  router.push(isBuyer ? "/rfqs" : "/buyer/products?guest=1#easy-sourcing")
                }
                className="flex flex-col items-center gap-0.5 px-2 py-1 text-[11px] font-semibold text-[#17181C] hover:text-[#D68B0E] transition"
              >
                <span className="material-symbols-outlined text-[20px]">edit_document</span>
                <span>Post RFQ</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  router.push(
                    isAuthenticated ? "/messages" : `/login?redirect=${encodeURIComponent("/messages")}`
                  )
                }
                className="relative flex flex-col items-center gap-0.5 px-2 py-1 text-[11px] font-semibold text-[#17181C] hover:text-[#D68B0E] transition"
              >
                <span className="material-symbols-outlined text-[20px]">chat_bubble_outline</span>
                {unreadMessagesCount > 0 && (
                  <span className="absolute -top-0.5 right-1 min-w-[17px] h-[17px] rounded-full bg-[#D68B0E] px-1 text-[10px] font-extrabold text-white flex items-center justify-center border border-white">
                    {unreadMessagesCount > 99 ? "99+" : unreadMessagesCount}
                  </span>
                )}
                <span>Messages</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  router.push(`/buyer/cart${isAuthenticated ? "" : "?guest=1"}`)
                }
                className="relative flex flex-col items-center gap-0.5 px-2 py-1 text-[11px] font-semibold text-[#17181C] hover:text-[#D68B0E] transition"
              >
                <span className="material-symbols-outlined text-[20px]">shopping_cart</span>
                {cartCount > 0 && (
                  <span className="absolute -top-0.5 right-2 min-w-[17px] h-[17px] rounded-full bg-[#D68B0E] px-1 text-[10px] font-extrabold text-white flex items-center justify-center border border-white">
                    {cartCount > 99 ? "99+" : cartCount}
                  </span>
                )}
                <span>Inquiry Basket</span>
              </button>

              {/* Active Golden Highlighted Account Button matching Reference */}
              <button
                type="button"
                onClick={() => router.push("/buyer/account")}
                className="flex flex-col items-center gap-0.5 rounded-xl bg-[#F8E0C8] px-3.5 py-1.5 text-[11px] font-bold text-[#B87409] border border-[#E9DCCB]"
                aria-current="page"
              >
                <span
                  className="material-symbols-outlined text-[20px] text-[#D68B0E]"
                  style={{ fontVariationSettings: "'FILL' 1" }}
                >
                  account_circle
                </span>
                <span>Account</span>
              </button>
            </div>
          </div>
        </header>

        {/* Main Full-Width Account Content */}
        <main className="mx-auto max-w-[1180px] px-8 py-7 space-y-5">
          <h1 className="text-[24px] font-extrabold tracking-tight text-[#17181C]">
            My Account
          </h1>

          {authReady && (!isAuthenticated || !isBuyer || !buyerOrgId) ? (
            <div className="rounded-2xl border border-[#E9DCCB] bg-white p-10 text-center shadow-xs">
              <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-[#F8E0C8] text-[#B87409]">
                <span className="material-symbols-outlined text-[28px]">person</span>
              </div>
              <h2 className="text-lg font-extrabold text-[#17181C]">
                {isAuthenticated ? "Switch to Buyer Workspace" : "Sign in to view your Buyer Account"}
              </h2>
              <p className="mt-1.5 text-sm text-[#5C5852] max-w-md mx-auto">
                {isAuthenticated
                  ? "This account page is tailored for Buyer organizations. Open your dashboard or sign in with a Buyer organization."
                  : "Sign in to manage orders, RFQs, quotations, samples, and your organization compliance profile."}
              </p>
              <div className="mt-5 flex items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() =>
                    router.push(
                      isAuthenticated
                        ? "/dashboard"
                        : `/login?redirect=${encodeURIComponent("/buyer/account")}`
                    )
                  }
                  className="rounded-xl bg-[#D68B0E] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#B87409] transition"
                >
                  {isAuthenticated ? "Open Workspace Dashboard" : "Sign In"}
                </button>
                <button
                  type="button"
                  onClick={() => router.push("/buyer/products?guest=1")}
                  className="rounded-xl border border-[#E9DCCB] bg-[#FDFCF8] px-5 py-2.5 text-sm font-semibold text-[#17181C] hover:border-[#D68B0E] transition"
                >
                  Browse as Guest
                </button>
              </div>
            </div>
          ) : loading ? (
            <div className="space-y-5">
              <div className="h-32 rounded-2xl border border-[#E9DCCB] bg-white animate-pulse" />
              <div className="h-36 rounded-2xl border border-[#E9DCCB] bg-white animate-pulse" />
              <div className="h-28 rounded-2xl border border-[#E9DCCB] bg-white animate-pulse" />
            </div>
          ) : error ? (
            <div className="rounded-2xl border border-rose-200 bg-white p-8 text-center">
              <p className="text-sm font-semibold text-rose-700">{error}</p>
              <button
                type="button"
                onClick={() => void loadData(false)}
                className="mt-4 rounded-xl bg-[#D68B0E] px-5 py-2 text-sm font-bold text-white hover:bg-[#B87409]"
              >
                Retry
              </button>
            </div>
          ) : (
            <>
              {/* 1. Buyer Profile Banner Card */}
              <section
                aria-label="Buyer Profile"
                className="relative overflow-hidden rounded-2xl border border-[#E9DCCB] px-7 py-6 flex items-center justify-between gap-6 shadow-2xs"
                style={{
                  background:
                    "linear-gradient(115deg, #FFFFFF 42%, #FFF5E4 78%, #F8E0C8 100%)",
                }}
              >
                <div className="flex items-center gap-5 min-w-0">
                  <div className="h-[74px] w-[74px] shrink-0 rounded-full border-2 border-[#E9DCCB] bg-[#F8E0C8] text-[#B87409] text-xl font-extrabold flex items-center justify-center overflow-hidden shadow-xs">
                    {logoUrl ? (
                      <img
                        src={logoUrl}
                        alt={displayName}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      getInitials(displayName)
                    )}
                  </div>

                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <h2 className="text-[20px] font-extrabold text-[#17181C] truncate">
                        {displayName}
                      </h2>
                      <span className="rounded-full bg-[#F8E0C8] px-2.5 py-0.5 text-[11.5px] font-bold text-[#B87409]">
                        Buyer
                      </span>
                    </div>
                    <p className="text-[13.5px] font-medium text-[#5C5852]">
                      Enterprise Buyer Account
                    </p>
                    <div className="pt-0.5">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11.5px] font-bold ${verificationMeta.pillClass}`}
                      >
                        <span
                          className="material-symbols-outlined text-[14px]"
                          style={{ fontVariationSettings: "'FILL' 1" }}
                        >
                          {verificationMeta.status === "APPROVED"
                            ? "check_circle"
                            : verificationMeta.status === "REJECTED"
                              ? "error"
                              : "schedule"}
                        </span>
                        <span>{verificationMeta.pillLabel}</span>
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <button
                    type="button"
                    onClick={() => router.push("/settings")}
                    className="inline-flex items-center gap-2 rounded-xl border border-[#E9DCCB] bg-white px-4 py-2.5 text-[13px] font-bold text-[#17181C] shadow-2xs hover:border-[#D68B0E] transition"
                  >
                    <span className="material-symbols-outlined text-[18px] text-[#D68B0E]">
                      settings
                    </span>
                    <span>Account Settings</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setLogoutConfirmOpen(true)}
                    className="inline-flex items-center gap-2 rounded-xl border border-[#E9DCCB] bg-white px-4 py-2.5 text-[13px] font-bold text-[#17181C] shadow-2xs hover:border-rose-300 hover:text-rose-700 transition"
                  >
                    <span className="material-symbols-outlined text-[18px] text-[#D68B0E]">
                      logout
                    </span>
                    <span>Log Out</span>
                  </button>
                </div>
              </section>

              {/* 2. My Orders (5 Clickable Cards with Dynamic Counts) */}
              <section
                aria-label="My Orders"
                className="rounded-2xl border border-[#E9DCCB] bg-white p-5 shadow-2xs"
              >
                <div className="flex items-center gap-2.5">
                  <span className="h-4 w-1 rounded-full bg-[#D68B0E]" />
                  <h2 className="text-[15.5px] font-extrabold text-[#17181C]">My Orders</h2>
                </div>

                <div className="mt-4 grid grid-cols-5 gap-4">
                  {orderShortcuts.map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => router.push(item.href)}
                      className="relative rounded-xl border border-transparent bg-[#FFF7EA] px-4 py-4 flex flex-col items-center justify-center gap-2 hover:border-[#E9DCCB] hover:bg-[#F8E0C8] transition cursor-pointer"
                    >
                      {item.count > 0 && (
                        <span className="absolute right-3 top-2.5 inline-flex h-[22px] min-w-[22px] items-center justify-center rounded-full bg-[#D68B0E] px-1.5 text-[11px] font-extrabold text-white">
                          {item.count > 99 ? "99+" : item.count}
                        </span>
                      )}
                      <span className="material-symbols-outlined text-[24px] text-[#D68B0E]">
                        {item.icon}
                      </span>
                      <span className="text-[13px] font-semibold text-[#17181C]">
                        {item.label}
                      </span>
                    </button>
                  ))}
                </div>
              </section>

              {/* 3. Account Shortcuts (6 Clickable Cards with Dynamic Counts) */}
              <section
                aria-label="Account Shortcuts"
                className="rounded-2xl border border-[#E9DCCB] bg-white p-4 shadow-2xs"
              >
                <div className="grid grid-cols-6 gap-3.5">
                  {accountShortcuts.map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={item.onClick}
                      className="relative rounded-xl border border-transparent bg-[#FFF7EA] px-3 py-4 flex flex-col items-center justify-center gap-2 hover:border-[#E9DCCB] hover:bg-[#F8E0C8] transition cursor-pointer"
                    >
                      {item.count > 0 && (
                        <span className="absolute right-2.5 top-2 inline-flex h-[20px] min-w-[20px] items-center justify-center rounded-full bg-[#D68B0E] px-1.5 text-[10.5px] font-extrabold text-white">
                          {item.count > 99 ? "99+" : item.count}
                        </span>
                      )}
                      <span className="material-symbols-outlined text-[23px] text-[#D68B0E]">
                        {item.icon}
                      </span>
                      <span className="text-[12.5px] font-semibold text-[#17181C]">
                        {item.label}
                      </span>
                    </button>
                  ))}
                </div>
              </section>

              {/* 4. Account Verification Banner */}
              <section
                aria-label="Account Verification Status"
                className={`rounded-xl border px-5 py-3.5 flex items-center gap-3.5 ${verificationMeta.bannerClass}`}
              >
                <span
                  className="material-symbols-outlined text-[24px] shrink-0"
                  style={{ color: verificationMeta.iconColor }}
                >
                  {verificationMeta.status === "APPROVED"
                    ? "verified_user"
                    : verificationMeta.status === "REJECTED"
                      ? "gpp_maybe"
                      : "schedule"}
                </span>
                <div className="min-w-0">
                  <p className="text-[14px] font-extrabold text-[#17181C]">
                    {verificationMeta.title}
                  </p>
                  <p className="text-[12.5px] text-[#5C5852]">{verificationMeta.subtitle}</p>
                </div>
              </section>

            </>
          )}
        </main>
      </div>

      {/* Log Out Confirmation Modal */}
      {logoutConfirmOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => setLogoutConfirmOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="logout-confirm-title"
            className="w-full max-w-sm rounded-2xl border border-[#E9DCCB] bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center">
                <span className="material-symbols-outlined text-[22px]">logout</span>
              </div>
              <div>
                <h3 id="logout-confirm-title" className="text-base font-extrabold text-[#17181C]">
                  Log Out of STITCHGRID?
                </h3>
                <p className="text-xs text-[#5C5852] mt-0.5">
                  You can sign back in anytime with your buyer account.
                </p>
              </div>
            </div>

            <div className="mt-6 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setLogoutConfirmOpen(false)}
                className="rounded-xl border border-[#E9DCCB] bg-[#FDFCF8] px-4 py-2 text-xs font-bold text-[#17181C] hover:border-[#D68B0E]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmLogout}
                className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-700"
              >
                Log Out
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Notifications Drawer / Modal */}
      {notificationsOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => setNotificationsOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Account Notifications"
            className="w-full max-w-lg max-h-[82vh] flex flex-col rounded-2xl border border-[#E9DCCB] bg-white shadow-xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="border-b border-[#E9DCCB] px-5 py-4 flex items-center justify-between">
              <div>
                <h3 className="text-base font-extrabold text-[#17181C]">
                  Notifications ({shortcutCounts.notifications} unread)
                </h3>
                <p className="text-xs text-[#5C5852]">
                  Live updates on RFQs, quotations, samples, and orders.
                </p>
              </div>
              <div className="flex items-center gap-2">
                {shortcutCounts.notifications > 0 && (
                  <button
                    type="button"
                    disabled={notifBusy}
                    onClick={() => void handleMarkAllNotificationsRead()}
                    className="rounded-lg bg-[#FFF4DF] px-3 py-1.5 text-xs font-bold text-[#B87409] hover:bg-[#F8E0C8] disabled:opacity-50"
                  >
                    Mark all read
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setNotificationsOpen(false)}
                  aria-label="Close notifications"
                  className="h-8 w-8 rounded-full text-[#5C5852] hover:bg-[#FDFCF8] flex items-center justify-center"
                >
                  <span className="material-symbols-outlined text-[20px]">close</span>
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-[#F2EBE1]">
              {notifications.length === 0 ? (
                <div className="py-14 text-center">
                  <span className="material-symbols-outlined text-[36px] text-[#E9DCCB]">
                    notifications_none
                  </span>
                  <p className="mt-2 text-sm font-bold text-[#17181C]">All caught up</p>
                  <p className="mt-1 text-xs text-[#5C5852]">
                    No notifications yet for your buyer organization.
                  </p>
                </div>
              ) : (
                notifications.map((n) => (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => {
                      if (!n.readAt) void handleMarkSingleRead(n.id);
                    }}
                    className={`w-full px-5 py-3.5 text-left flex items-start gap-3 transition ${
                      n.readAt ? "bg-white hover:bg-[#FDFCF8]" : "bg-[#FFF9EE] hover:bg-[#FFF4DF]"
                    }`}
                  >
                    <span
                      className={`mt-1.5 h-2 w-2 rounded-full shrink-0 ${
                        n.readAt ? "bg-transparent" : "bg-[#D68B0E]"
                      }`}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-[13px] font-bold text-[#17181C]">
                        {n.title || "Platform Update"}
                      </p>
                      {n.body && (
                        <p className="mt-0.5 text-[12px] text-[#5C5852] leading-relaxed">
                          {n.body}
                        </p>
                      )}
                      {n.createdAt && (
                        <p className="mt-1 text-[11px] text-[#8F877D]">
                          {new Date(n.createdAt).toLocaleString("en-IN", {
                            dateStyle: "medium",
                            timeStyle: "short",
                          })}
                        </p>
                      )}
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Mobile Edit Organization Modal matching mobile-app BuyerProfileScreen */}
      {editOrgOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="buyer-edit-org-title"
          className="fixed inset-0 z-[120] lg:hidden bg-black/50 flex items-end sm:items-center justify-center p-4"
          onClick={() => !orgSaving && setEditOrgOpen(false)}
        >
          <form
            onSubmit={handleSaveOrgProfile}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[440px] rounded-[16px] border border-[#E9DCCB] bg-white p-4 space-y-3 shadow-xl max-h-[88dvh] overflow-y-auto"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 id="buyer-edit-org-title" className="text-[16px] font-semibold text-[#17181C]">
                Edit Organization Profile
              </h3>
              <button
                type="button"
                onClick={() => setEditOrgOpen(false)}
                aria-label="Close"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-[#5C5852]"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>
            {orgError && (
              <p className="rounded-[10px] border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-[12px] text-[#B91C1C]">
                {orgError}
              </p>
            )}
            <label className="block space-y-1">
              <span className="text-[12px] font-semibold text-[#5C5852]">Company Name *</span>
              <input
                required
                value={orgForm.name}
                onChange={(e) => setOrgForm((s) => ({ ...s, name: e.target.value }))}
                className="min-h-[42px] w-full rounded-[12px] border border-[#E9DCCB] px-3 text-[13px] text-[#17181C]"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[12px] font-semibold text-[#5C5852]">Legal Name</span>
              <input
                value={orgForm.legalName}
                onChange={(e) => setOrgForm((s) => ({ ...s, legalName: e.target.value }))}
                className="min-h-[42px] w-full rounded-[12px] border border-[#E9DCCB] px-3 text-[13px] text-[#17181C]"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[12px] font-semibold text-[#5C5852]">GSTIN / Tax ID</span>
              <input
                value={orgForm.taxId}
                onChange={(e) => setOrgForm((s) => ({ ...s, taxId: e.target.value.toUpperCase() }))}
                className="min-h-[42px] w-full rounded-[12px] border border-[#E9DCCB] px-3 text-[13px] text-[#17181C]"
              />
            </label>
            <div className="grid grid-cols-2 gap-2.5">
              <label className="block space-y-1">
                <span className="text-[12px] font-semibold text-[#5C5852]">City</span>
                <input
                  value={orgForm.city}
                  onChange={(e) => setOrgForm((s) => ({ ...s, city: e.target.value }))}
                  className="min-h-[42px] w-full rounded-[12px] border border-[#E9DCCB] px-3 text-[13px] text-[#17181C]"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[12px] font-semibold text-[#5C5852]">Country</span>
                <input
                  value={orgForm.country}
                  onChange={(e) => setOrgForm((s) => ({ ...s, country: e.target.value }))}
                  className="min-h-[42px] w-full rounded-[12px] border border-[#E9DCCB] px-3 text-[13px] text-[#17181C]"
                />
              </label>
            </div>
            <label className="block space-y-1">
              <span className="text-[12px] font-semibold text-[#5C5852]">Address</span>
              <input
                value={orgForm.address}
                onChange={(e) => setOrgForm((s) => ({ ...s, address: e.target.value }))}
                className="min-h-[42px] w-full rounded-[12px] border border-[#E9DCCB] px-3 text-[13px] text-[#17181C]"
              />
            </label>
            <div className="flex gap-2.5 pt-1">
              <button
                type="button"
                disabled={orgSaving}
                onClick={() => setEditOrgOpen(false)}
                className="min-h-[42px] flex-1 rounded-[12px] border border-[#E9DCCB] text-[13px] font-semibold text-[#17181C]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={orgSaving}
                className="min-h-[42px] flex-1 rounded-[12px] bg-[#D68B0E] text-[13px] font-semibold text-white disabled:opacity-60"
              >
                {orgSaving ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
