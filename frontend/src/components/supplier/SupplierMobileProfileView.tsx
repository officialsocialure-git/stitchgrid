"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { api } from "@/services/api";
import { authService } from "@/services/auth.service";
import { useAuth } from "@/hooks/useAuth";
import { useNotifications } from "@/hooks/useNotifications";
import { useRealtimeSync } from "@/hooks/useRealtimeSync";
import {
  classifyNotificationBucket,
  filterUnseenIds,
  formatVerificationBadge,
  getSupplierProfileCompletion,
  markBadgeIdsSeen,
  matchesOrderStage,
  OrderStageKey,
  OrgProfileData,
  readSeenBadgeMap,
  resolveMediaUrl,
  SUPPLIER_ORDER_STAGES,
} from "./supplierProfileUtils";
import {
  BusinessSetupIcon,
  LegalRowIcon,
  OrderShortcutIcon,
  WorkspaceShortcutIcon,
} from "./SupplierProfileIcons";
import { SupplierConstantMobileHeader } from "./SupplierConstantMobileHeader";
import type { SupplierPanelKey } from "./SupplierProfileSubpanels";

const BusinessGalleryPanel = dynamic(
  () => import("./SupplierProfileSubpanels").then((m) => m.BusinessGalleryPanel),
  { ssr: false }
);
const CertificationsPanel = dynamic(
  () => import("./SupplierProfileSubpanels").then((m) => m.CertificationsPanel),
  { ssr: false }
);
const CompanyInformationPanel = dynamic(
  () => import("./SupplierProfileSubpanels").then((m) => m.CompanyInformationPanel),
  { ssr: false }
);
const FactorySettingsPanel = dynamic(
  () => import("./SupplierProfileSubpanels").then((m) => m.FactorySettingsPanel),
  { ssr: false }
);
const NotificationsModal = dynamic(
  () => import("./SupplierProfileSubpanels").then((m) => m.NotificationsModal),
  { ssr: false }
);
const PublicProfilePreviewModal = dynamic(
  () => import("./SupplierProfileSubpanels").then((m) => m.PublicProfilePreviewModal),
  { ssr: false }
);
const ReelsPanel = dynamic(
  () => import("./SupplierProfileSubpanels").then((m) => m.ReelsPanel),
  { ssr: false }
);
const ReviewsManagementPanel = dynamic(
  () => import("./SupplierProfileSubpanels").then((m) => m.ReviewsManagementPanel),
  { ssr: false }
);
const SupportLegalModal = dynamic(
  () => import("./SupplierProfileSubpanels").then((m) => m.SupportLegalModal),
  { ssr: false }
);
const TrendyCollectionPanel = dynamic(
  () => import("./SupplierProfileSubpanels").then((m) => m.TrendyCollectionPanel),
  { ssr: false }
);
const ViralTrendsPanel = dynamic(
  () => import("./SupplierProfileSubpanels").then((m) => m.ViralTrendsPanel),
  { ssr: false }
);
const SupplierBusinessCategoriesView = dynamic(
  () => import("./SupplierBusinessCategoriesFlow").then((m) => m.SupplierBusinessCategoriesView),
  { ssr: false }
);
const SupplierCategoryManagementHubView = dynamic(
  () =>
    import("./SupplierBusinessCategoriesFlow").then(
      (m) => m.SupplierCategoryManagementHubView
    ),
  { ssr: false }
);

type SummaryOrder = {
  id: string;
  status: string;
  paymentStatus?: string;
  refundRequested?: boolean;
};

type SummaryIdRow = { id: string; unreadCount?: number; status?: string };

type WorkspaceIconKey =
  | "rfqs"
  | "offers"
  | "payments"
  | "samples"
  | "chats"
  | "factory-settings"
  | "photos"
  | "reels"
  | "certifications"
  | "trendy-collection"
  | "viral-trends";

const WORKSPACE_TILES: {
  key: WorkspaceIconKey;
  label: string;
  href?: string;
  panel?: SupplierPanelKey;
  badgeKey?: string;
}[] = [
  { key: "rfqs", label: "Buyer\nRequests", href: "/rfqs", badgeKey: "rfqs" },
  { key: "offers", label: "My Offers", href: "/quotations", badgeKey: "offers" },
  { key: "payments", label: "Payments &\nAccounts", href: "/payments", badgeKey: "payments" },
  { key: "samples", label: "Samples", href: "/samples", badgeKey: "samples" },
  { key: "chats", label: "Chats", href: "/messages", badgeKey: "chats" },
  { key: "factory-settings", label: "Factory\nSettings", panel: "factory-settings" },
  { key: "photos", label: "Photos", panel: "photos" },
  { key: "reels", label: "Reels", panel: "reels", badgeKey: "reels" },
  { key: "certifications", label: "Certification", panel: "certifications", badgeKey: "certifications" },
  { key: "trendy-collection", label: "Trendy\nCollection", panel: "trendy-collection", badgeKey: "collections" },
  { key: "viral-trends", label: "Viral Trends", panel: "viral-trends" },
];

export function SupplierMobileProfileView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { membership } = useAuth();
  const {
    notifications,
    unreadCount: unreadNotifications,
    loading: notificationsLoading,
    markRead,
    clearAll,
    refresh: refreshNotifications,
  } = useNotifications();

  const organizationId = membership?.organizationId || membership?.organization?.id || "";

  const [profile, setProfile] = useState<OrgProfileData | null>(null);
  const [catalogCount, setCatalogCount] = useState(0);
  const [orders, setOrders] = useState<SummaryOrder[]>([]);
  const [rfqIds, setRfqIds] = useState<string[]>([]);
  const [offerIds, setOfferIds] = useState<string[]>([]);
  const [sampleIds, setSampleIds] = useState<string[]>([]);
  const [unreadChatCount, setUnreadChatCount] = useState(0);
  const [paymentActionIds, setPaymentActionIds] = useState<string[]>([]);
  const [seenMap, setSeenMap] = useState<Record<string, string[]>>({});
  const [loading, setLoading] = useState(true);

  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [legalMode, setLegalMode] = useState<"help" | "terms" | "privacy" | null>(null);

  const activePanel = searchParams.get("panel") as SupplierPanelKey | null;
  const activeCat = searchParams.get("cat");
  const activeSub = (searchParams.get("sub") as "products" | "capabilities" | null) || null;

  const setActivePanel = useCallback(
    (panel: SupplierPanelKey | null) => {
      if (!panel) {
        router.replace("/settings");
      } else {
        router.push(`/settings?panel=${encodeURIComponent(panel)}`);
      }
    },
    [router]
  );

  const loadSummary = useCallback(async () => {
    if (!organizationId) {
      setLoading(false);
      return;
    }
    setSeenMap(readSeenBadgeMap(organizationId));
    try {
      const [orgRes, catalogRes, poRes, rfqRes, offerRes, sampleRes, chatRes, payRes] = await Promise.all([
        api.get<OrgProfileData>(`/organization-profile?organizationId=${encodeURIComponent(organizationId)}`).catch(() => null),
        api.get<SummaryIdRow[]>(`/catalog-items?organizationId=${encodeURIComponent(organizationId)}`).catch(() => []),
        api.get<SummaryOrder[]>("/purchase-orders").catch(() => []),
        api.get<SummaryIdRow[]>("/rfqs").catch(() => []),
        api.get<SummaryIdRow[]>("/quotations").catch(() => []),
        api.get<SummaryIdRow[]>("/samples").catch(() => []),
        api.get<SummaryIdRow[]>("/conversations").catch(() => []),
        api.get<{ payouts?: SummaryIdRow[]; invoices?: SummaryIdRow[] }>("/payments/dashboard").catch(() => null),
      ]);

      if (orgRes) setProfile(orgRes);
      setCatalogCount(Array.isArray(catalogRes) ? catalogRes.length : 0);
      setOrders(Array.isArray(poRes) ? poRes : []);
      setRfqIds(
        Array.isArray(rfqRes)
          ? rfqRes.filter((r) => !r.status || r.status === "OPEN" || r.status === "PUBLISHED").map((r) => r.id)
          : []
      );
      setOfferIds(
        Array.isArray(offerRes)
          ? offerRes.filter((q) => q.status === "ACCEPTED" || q.status === "REJECTED").map((q) => q.id)
          : []
      );
      setSampleIds(
        Array.isArray(sampleRes)
          ? sampleRes.filter((s) => s.status !== "APPROVED" && s.status !== "CANCELLED").map((s) => s.id)
          : []
      );
      setUnreadChatCount(
        Array.isArray(chatRes)
          ? chatRes.reduce((sum, c) => sum + (Number(c.unreadCount) || 0), 0)
          : 0
      );
      const pendingPayouts = Array.isArray(payRes?.payouts) ? payRes.payouts.map((p) => p.id) : [];
      setPaymentActionIds(pendingPayouts);
    } finally {
      setLoading(false);
    }
  }, [organizationId]);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary]);

  useRealtimeSync({
    topics: [
      "notification:new",
      "order:created",
      "order:updated",
      "milestone:updated",
      "sample:created",
      "sample:updated",
      "quotation:created",
      "quotation:updated",
      "rfq:created",
      "rfq:updated",
      "message:new",
    ],
    onSync: () => {
      void loadSummary();
      void refreshNotifications();
    },
    pollIntervalMs: 30000,
  });

  // Unseen IDs grouped per order stage
  const orderBadgeCounts = useMemo(() => {
    const result: Record<OrderStageKey, { count: number; ids: string[] }> = {
      new: { count: 0, ids: [] },
      "in-production": { count: 0, ids: [] },
      "to-ship": { count: 0, ids: [] },
      shipped: { count: 0, ids: [] },
      returns: { count: 0, ids: [] },
    };
    for (const stage of SUPPLIER_ORDER_STAGES) {
      const matchingIds = orders
        .filter((o) =>
          matchesOrderStage(
            o.status,
            stage.key,
            Boolean(o.refundRequested || o.paymentStatus === "REFUNDED")
          )
        )
        .map((o) => o.id);
      result[stage.key] = {
        ids: matchingIds,
        count: filterUnseenIds(matchingIds, seenMap[`order_${stage.key}`] || []),
      };
    }
    return result;
  }, [orders, seenMap]);

  // Workspace unread / unseen badges
  const workspaceBadges = useMemo(() => {
    const unreadNotifs = notifications.filter((n) => !n.readAt);
    const notifBucket = (bucket: string) =>
      unreadNotifs.filter((n) => classifyNotificationBucket(n.title, n.body) === bucket).length;

    return {
      rfqs: filterUnseenIds(rfqIds, seenMap.rfqs || []) || notifBucket("rfqs"),
      offers: filterUnseenIds(offerIds, seenMap.offers || []) || notifBucket("offers"),
      payments: filterUnseenIds(paymentActionIds, seenMap.payments || []) || notifBucket("payments"),
      samples: filterUnseenIds(sampleIds, seenMap.samples || []) || notifBucket("samples"),
      chats: unreadChatCount || notifBucket("chats"),
      reels: notifBucket("reels"),
      certifications: notifBucket("certifications"),
      collections: notifBucket("collections"),
    } as Record<string, number>;
  }, [notifications, rfqIds, offerIds, paymentActionIds, sampleIds, unreadChatCount, seenMap]);

  const logoUrl = useMemo(() => {
    const logo = (profile?.businessMedia || []).find((m) => m.mediaType === "COMPANY_LOGO")?.url;
    return resolveMediaUrl(logo);
  }, [profile]);

  const completion = useMemo(
    () => getSupplierProfileCompletion(profile, catalogCount),
    [profile, catalogCount]
  );

  const verification = formatVerificationBadge(profile?.verificationStatus);

  const businessCategoriesList = useMemo(() => {
    const bc = (profile?.supplierProfile?.businessCategories || []).map((c) => c.category);
    const legacy = profile?.supplierProfile?.categories || [];
    return Array.from(new Set([...bc, ...legacy]));
  }, [profile]);

  const companyName = profile?.name || membership?.organization?.name || "Supplier Factory";
  const locationText = [profile?.city, profile?.country || "India"].filter(Boolean).join(", ");

  const handleOrderShortcutClick = (stageKey: OrderStageKey) => {
    const ids = orderBadgeCounts[stageKey]?.ids || [];
    if (ids.length) {
      setSeenMap(markBadgeIdsSeen(organizationId, `order_${stageKey}`, ids));
    }
    router.push(`/orders?stage=${encodeURIComponent(stageKey)}`);
  };

  const handleWorkspaceTileClick = (tile: (typeof WORKSPACE_TILES)[number]) => {
    if (tile.key === "rfqs" && rfqIds.length) {
      setSeenMap(markBadgeIdsSeen(organizationId, "rfqs", rfqIds));
    } else if (tile.key === "offers" && offerIds.length) {
      setSeenMap(markBadgeIdsSeen(organizationId, "offers", offerIds));
    } else if (tile.key === "payments" && paymentActionIds.length) {
      setSeenMap(markBadgeIdsSeen(organizationId, "payments", paymentActionIds));
    } else if (tile.key === "samples" && sampleIds.length) {
      setSeenMap(markBadgeIdsSeen(organizationId, "samples", sampleIds));
    }

    if (tile.href) {
      router.push(tile.href);
    } else if (tile.panel) {
      setActivePanel(tile.panel);
    }
  };

  const handleLogout = async () => {
    if (!window.confirm("Log out of your STITCHGRID supplier account?")) return;
    await authService.logout();
    router.replace("/login");
  };

  return (
    <div className="md:hidden -mx-4 -mt-4 bg-[#FDFCF8] text-[#17181C] font-sans min-h-[calc(100vh-56px)] pb-24">
      {/* Constant Supplier Mobile Header matching reference screenshot */}
      <SupplierConstantMobileHeader
        unreadCount={unreadNotifications}
        onOpenNotifications={() => setNotificationsOpen(true)}
      />

      <div className="px-4 pt-3 space-y-3">
        {/* Page Heading */}
        <h1 className="text-[18px] font-semibold tracking-[-0.015em] text-[#17181C] leading-[1.25]">
          My Business Profile
        </h1>

        {/* Company Identity Card */}
        <div
          role="button"
          tabIndex={0}
          onClick={() => setPreviewOpen(true)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") setPreviewOpen(true);
          }}
          className="flex items-center gap-3 rounded-[16px] border border-[#E9DCCB] bg-white p-3 shadow-[0_2px_8px_rgba(23,24,28,0.03)] active:opacity-90 cursor-pointer"
        >
          <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#FDF6EA]">
            {logoUrl ? (
              <img src={logoUrl} alt={companyName} className="h-12 w-12 rounded-full object-contain" />
            ) : (
              <OrderShortcutIcon stageKey="in-production" />
            )}
          </div>

          <div className="flex-1 min-w-0">
            <p className="truncate text-[14px] font-semibold text-[#17181C] leading-[1.25]">{companyName}</p>
            <p className="mt-1 truncate text-[12px] text-[#5C5852]">
              {businessCategoriesList.length > 0 ? `${businessCategoriesList[0]} · ` : ""}
              {locationText}
            </p>
            <div className="mt-1.5">
              <span
                className="inline-flex items-center rounded-full px-2.5 py-[3px] text-[11px] font-medium"
                style={{ backgroundColor: verification.bg, color: verification.color }}
              >
                {verification.label}
              </span>
            </div>
          </div>

          <button
            type="button"
            aria-label="Edit company information"
            onClick={(e) => {
              e.stopPropagation();
              setActivePanel("company-information");
            }}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-[#FDF6EA] text-[#D68B0E] active:bg-[#F8E0C8]"
          >
            <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" aria-hidden="true">
              <path
                d="M14.06 9.02L14.98 9.94L5.92 19H5V18.08L14.06 9.02ZM17.66 3C17.41 3 17.15 3.1 16.96 3.29L15.13 5.12L18.88 8.87L20.71 7.04C21.1 6.65 21.1 6.02 20.71 5.63L18.37 3.29C18.17 3.09 17.92 3 17.66 3ZM14.06 6.19L3 17.25V21H6.75L17.81 9.94L14.06 6.19Z"
                fill="#D68B0E"
              />
            </svg>
          </button>
        </div>

        {/* Profile Completion Card */}
        <div className="rounded-[16px] border border-[#E9DCCB] bg-white p-3 shadow-[0_2px_6px_rgba(23,24,28,0.03)]">
          <div className="flex items-center justify-between">
            <span className="text-[13.5px] font-semibold text-[#17181C]">Profile completion</span>
            <span className="text-[14px] font-semibold text-[#D68B0E]">
              {loading ? "—" : `${completion.percentage}%`}
            </span>
          </div>
          <div className="mt-2 h-[7px] w-full overflow-hidden rounded-full bg-[#F3EADB]">
            <div
              className="h-full rounded-full bg-[#D68B0E] transition-all duration-300"
              style={{ width: `${completion.percentage}%` }}
            />
          </div>
          <p className="mt-2 text-[12px] leading-[17px] text-[#5C5852]">
            {completion.percentage === 100
              ? "Your business profile is complete."
              : "Complete the sections below to build buyer confidence."}
          </p>
        </div>

        {/* My Orders Card (5 status shortcuts matching reference - clean bare icons) */}
        <section className="rounded-[16px] border border-[#E9DCCB] bg-white p-3 shadow-[0_2px_6px_rgba(23,24,28,0.03)]">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-[14.5px] font-semibold text-[#17181C]">My Orders</h2>
            <Link href="/orders" className="text-[13px] font-semibold text-[#D68B0E]">
              View all
            </Link>
          </div>
          <div className="grid grid-cols-5 items-start pt-1">
            {SUPPLIER_ORDER_STAGES.map((stage) => {
              const badgeCount = orderBadgeCounts[stage.key]?.count || 0;
              return (
                <button
                  key={stage.key}
                  type="button"
                  onClick={() => handleOrderShortcutClick(stage.key)}
                  className="flex flex-col items-center gap-1.5 py-1 px-0.5 active:opacity-75"
                >
                  <div className="relative flex h-[30px] w-[34px] items-center justify-center">
                    <OrderShortcutIcon stageKey={stage.key} />
                    {badgeCount > 0 && (
                      <span className="absolute -right-[4px] -top-[4px] flex h-[17px] min-w-[17px] items-center justify-center rounded-full border-[1.5px] border-white bg-[#D68B0E] px-1 text-[9.5px] font-extrabold text-white">
                        {badgeCount > 99 ? "99+" : badgeCount}
                      </span>
                    )}
                  </div>
                  <span className="whitespace-pre-line text-center text-[11px] font-semibold leading-[13.5px] text-[#3F3D39]">
                    {stage.key === "in-production" ? "In\nProduction" : stage.label}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Workspace 4-Column Grid (11 tiles matching WORKSPACE_SHORTCUTS - bare icons on white card) */}
        <section className="space-y-2.5 pt-0.5">
          <h2 className="text-[14.5px] font-semibold text-[#17181C]">Workspace</h2>
          <div className="grid grid-cols-4 gap-y-[18px] rounded-[16px] border border-[#E9DCCB] bg-white px-2 py-3.5 shadow-[0_2px_6px_rgba(23,24,28,0.03)]">
            {WORKSPACE_TILES.map((tile) => {
              const badge = tile.badgeKey ? workspaceBadges[tile.badgeKey] || 0 : 0;
              return (
                <button
                  key={tile.key}
                  type="button"
                  onClick={() => handleWorkspaceTileClick(tile)}
                  className="flex flex-col items-center gap-[7px] px-1 active:opacity-75"
                >
                  <div className="relative flex h-[40px] w-[42px] items-center justify-center">
                    <WorkspaceShortcutIcon iconType={tile.key} />
                    {badge > 0 && (
                      <span className="absolute -right-[2px] -top-[3px] z-10 flex h-[17px] min-w-[17px] items-center justify-center rounded-full border-[1.5px] border-white bg-[#D68B0E] px-1 text-[9.5px] font-extrabold text-white">
                        {badge > 99 ? "99+" : badge}
                      </span>
                    )}
                  </div>
                  <span className="whitespace-pre-line text-center text-[11px] font-medium leading-[14px] text-[#3F3D39]">
                    {tile.label}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Business Setup (2 cards) */}
        <section className="space-y-2.5 pt-0.5">
          <h2 className="text-[14.5px] font-semibold text-[#17181C]">Business setup</h2>
          <div className="space-y-3">
            <button
              type="button"
              onClick={() => setActivePanel("business-categories")}
              className="flex w-full items-center gap-3 rounded-[16px] border border-[#E9DCCB] bg-white p-3 text-left shadow-[0_2px_6px_rgba(23,24,28,0.03)] active:opacity-85"
            >
              <div className="flex h-9 w-9 shrink-0 items-center justify-center">
                <BusinessSetupIcon type="categories" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-[13.5px] font-semibold text-[#17181C]">Business Categories</p>
                <p className="text-[12px] text-[#5C5852]">Select your business types and add details</p>
              </div>
              <span className="material-symbols-outlined text-[18px] text-[#5C5852]">chevron_right</span>
            </button>

            <button
              type="button"
              onClick={() => router.push("/reviews")}
              className="flex w-full items-center gap-3 rounded-[16px] border border-[#E9DCCB] bg-white p-3 text-left shadow-[0_2px_6px_rgba(23,24,28,0.03)] active:opacity-85"
            >
              <div className="flex h-9 w-9 shrink-0 items-center justify-center">
                <BusinessSetupIcon type="reviews" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-[13.5px] font-semibold text-[#17181C]">Reviews &amp; Ratings</p>
                <p className="text-[12px] text-[#5C5852]">View buyer reviews and ratings</p>
              </div>
              <span className="material-symbols-outlined text-[18px] text-[#5C5852]">chevron_right</span>
            </button>
          </div>
        </section>

        {/* Support & Legal (Grouped Card) */}
        <section className="pt-0.5">
          <div className="overflow-hidden rounded-2xl border border-[#E9DCCB] bg-white divide-y divide-[#F3EADB] shadow-[0_2px_6px_rgba(23,24,28,0.03)]">
            {[
              { key: "help" as const, label: "Help Center" },
              { key: "terms" as const, label: "Terms & Conditions" },
              { key: "privacy" as const, label: "Privacy Policy" },
            ].map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => setLegalMode(item.key)}
                className="flex min-h-[54px] w-full items-center justify-between px-4 py-3 text-left active:bg-[#FDFCF8]"
              >
                <div className="flex items-center gap-3">
                  <LegalRowIcon type={item.key} />
                  <span className="text-[14px] font-semibold text-[#17181C]">{item.label}</span>
                </div>
                <span className="material-symbols-outlined text-[20px] text-[#5C5852]">chevron_right</span>
              </button>
            ))}
          </div>
        </section>

        {/* Log Out */}
        <button
          type="button"
          onClick={handleLogout}
          className="flex min-h-[46px] w-full items-center justify-center gap-2 py-2 text-[14.5px] font-bold text-[#DC2626] active:opacity-75"
        >
          <span className="material-symbols-outlined text-[20px]">logout</span>
          Log out
        </button>
      </div>

      {/* Subpanels & Modals (URL-backed ?panel=... + stateful sheets) */}
      <NotificationsModal
        visible={notificationsOpen}
        notifications={notifications}
        loading={notificationsLoading}
        onClose={() => setNotificationsOpen(false)}
        onMarkRead={markRead}
        onClearAll={clearAll}
      />

      <SupportLegalModal
        mode={legalMode}
        onClose={() => setLegalMode(null)}
        onNavigateRoute={(href) => router.push(href)}
      />

      <PublicProfilePreviewModal
        visible={previewOpen}
        organizationId={organizationId}
        profile={profile}
        onClose={() => setPreviewOpen(false)}
      />

      {activePanel === "company-information" && (
        <CompanyInformationPanel
          organizationId={organizationId}
          profile={profile}
          onBack={() => setActivePanel(null)}
          onSaved={loadSummary}
        />
      )}

      {activePanel === "factory-settings" && (
        <FactorySettingsPanel
          organizationId={organizationId}
          profile={profile}
          onBack={() => setActivePanel(null)}
          onSaved={loadSummary}
        />
      )}

      {activePanel === "business-categories" && (
        <SupplierBusinessCategoriesView
          organizationId={organizationId}
          profile={profile}
          unreadCount={unreadNotifications}
          onBack={() => setActivePanel(null)}
          onSaved={loadSummary}
          onContinueToManagement={(firstCat) =>
            router.push(
              `/settings?panel=supplier-category-management${
                firstCat ? `&cat=${encodeURIComponent(firstCat)}` : ""
              }`
            )
          }
          onOpenNotifications={() => setNotificationsOpen(true)}
        />
      )}

      {activePanel === "supplier-category-management" && (
        <SupplierCategoryManagementHubView
          organizationId={organizationId}
          profile={profile}
          unreadCount={unreadNotifications}
          initialCategory={activeCat}
          subScreen={activeSub}
          onSelectCategory={(cat) =>
            router.replace(`/settings?panel=supplier-category-management&cat=${encodeURIComponent(cat)}`)
          }
          onOpenSubScreen={(cat, sub) =>
            sub
              ? router.push(
                  `/settings?panel=supplier-category-management&cat=${encodeURIComponent(
                    cat
                  )}&sub=${sub}`
                )
              : router.replace(
                  `/settings?panel=supplier-category-management&cat=${encodeURIComponent(cat)}`
                )
          }
          onBack={() => router.replace("/settings?panel=business-categories")}
          onSelectCategoriesPage={() => router.replace("/settings?panel=business-categories")}
          onOpenNotifications={() => setNotificationsOpen(true)}
          onDataChanged={loadSummary}
        />
      )}

      {activePanel === "reviews" && (
        <ReviewsManagementPanel
          organizationId={organizationId}
          onBack={() => setActivePanel(null)}
        />
      )}

      {activePanel === "photos" && (
        <BusinessGalleryPanel
          organizationId={organizationId}
          onBack={() => setActivePanel(null)}
          onChanged={loadSummary}
        />
      )}

      {activePanel === "certifications" && (
        <CertificationsPanel
          organizationId={organizationId}
          onBack={() => setActivePanel(null)}
          onChanged={loadSummary}
        />
      )}

      {activePanel === "reels" && (
        <ReelsPanel onBack={() => setActivePanel(null)} />
      )}

      {activePanel === "trendy-collection" && (
        <TrendyCollectionPanel
          organizationId={organizationId}
          onBack={() => setActivePanel(null)}
        />
      )}

      {activePanel === "viral-trends" && (
        <ViralTrendsPanel
          onBack={() => setActivePanel(null)}
          onOpenReels={() => setActivePanel("reels")}
        />
      )}
    </div>
  );
}
