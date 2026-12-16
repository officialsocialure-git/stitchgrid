"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api } from "@/services/api";
import { AppNotification } from "@/hooks/useNotifications";
import {
  CertificationItem,
  GalleryItem,
  OrgProfileData,
  PublicCatalogItem,
  PublicSupplierDetail,
  resolveMediaUrl,
  SUPPORT_LEGAL_SECTIONS,
  SupplierTestimonial,
  formatVerificationBadge,
} from "./supplierProfileUtils";
import { SupplierConstantMobileHeader, resolveSupplierNotificationRoute } from "./SupplierConstantMobileHeader";

export type SupplierPanelKey =
  | "company-information"
  | "factory-settings"
  | "photos"
  | "reels"
  | "certifications"
  | "trendy-collection"
  | "viral-trends"
  | "business-categories"
  | "supplier-category-management"
  | "reviews";

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Could not read selected file."));
    reader.readAsDataURL(file);
  });
}

function getVideoDurationSeconds(file: File): Promise<number> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    video.preload = "metadata";
    video.onloadedmetadata = () => {
      const dur = Number.isFinite(video.duration) ? Math.round(video.duration) : 0;
      URL.revokeObjectURL(url);
      resolve(dur);
    };
    video.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(0);
    };
    video.src = url;
  });
}

function PanelTopBar({ title, onBack }: { title: string; onBack: () => void }) {
  return (
    <div className="sticky top-0 z-20 bg-white">
      <SupplierConstantMobileHeader />
      <div className="flex items-center gap-2 border-b border-[#E9DCCB]/80 bg-white px-3.5 py-2">
        <button
          type="button"
          onClick={onBack}
          aria-label="Go back"
          className="flex h-9 w-9 items-center justify-center rounded-xl text-[#17181C] active:bg-[#FDF6EA]"
        >
          <span className="material-symbols-outlined text-[20px]">arrow_back</span>
        </button>
        <span className="truncate text-[15px] font-extrabold text-[#17181C]">{title}</span>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 1. Notifications Drawer / Sheet                                            */
/* -------------------------------------------------------------------------- */
export function NotificationsModal({
  visible,
  notifications,
  loading,
  onClose,
  onMarkRead,
  onClearAll,
}: {
  visible: boolean;
  notifications: AppNotification[];
  loading: boolean;
  onClose: () => void;
  onMarkRead: (id: string) => Promise<void>;
  onClearAll: () => Promise<void>;
}) {
  const router = useRouter();
  const [clearing, setClearing] = useState(false);

  if (!visible) return null;

  return (
    <div className="fixed inset-0 z-[70] flex flex-col bg-[#FDFCF8] md:hidden">
      <PanelTopBar title="Notifications" onBack={onClose} />
      <div className="flex items-center justify-between border-b border-[#E9DCCB] bg-white px-4 py-2.5">
        <span className="text-[12px] font-semibold text-[#5C5852]">
          {notifications.filter((n) => !n.readAt).length} unread
        </span>
        {notifications.length > 0 && (
          <button
            type="button"
            disabled={clearing}
            onClick={async () => {
              setClearing(true);
              try {
                await onClearAll();
              } finally {
                setClearing(false);
              }
            }}
            className="text-[12px] font-semibold text-[#D68B0E] disabled:opacity-50"
          >
            {clearing ? "Clearing..." : "Clear All"}
          </button>
        )}
      </div>
      <div className="flex-1 overflow-y-auto px-4 py-3 pb-24 space-y-2.5">
        {loading ? (
          <div className="py-12 text-center text-[13px] text-[#6E685F]">Loading notifications...</div>
        ) : notifications.length === 0 ? (
          <div className="rounded-2xl border border-[#E9DCCB] bg-white p-8 text-center">
            <span className="material-symbols-outlined text-[36px] text-[#D68B0E]">notifications_none</span>
            <p className="mt-2 text-[14px] font-semibold text-[#17181C]">No notifications yet</p>
            <p className="mt-1 text-[12px] text-[#6E685F]">
              Order updates, buyer RFQs, sample approvals, and payouts appear here.
            </p>
          </div>
        ) : (
          notifications.map((item) => {
            const unread = !item.readAt;
            return (
              <article
                key={item.id}
                className={`w-full rounded-[16px] border p-3 text-left transition ${
                  unread ? "border-[#D68B0E]/45 bg-[#FDF6EA]" : "border-[#E9DCCB] bg-white"
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    if (unread) void onMarkRead(item.id);
                    onClose();
                    router.push(resolveSupplierNotificationRoute(item));
                  }}
                  className="w-full text-left"
                  aria-label={`Open notification: ${item.title || "Notification"}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-[13px] font-semibold text-[#17181C]">{item.title || "Notification"}</p>
                    {unread && <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-[#D68B0E]" />}
                  </div>
                  {item.body && <p className="mt-1 text-[12px] leading-relaxed text-[#5C5852]">{item.body}</p>}
                  <p className="mt-1.5 text-[11px] text-[#6E685F]">
                    {new Date(item.createdAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}
                  </p>
                </button>
                {/sample approved/i.test(item.title || "") ? (
                  <button type="button" onClick={() => { if (unread) void onMarkRead(item.id); onClose(); router.push("/orders?stage=in-production"); }} className="mt-3 flex min-h-[42px] w-full items-center justify-center gap-2 rounded-[8px] bg-[#5B16E8] px-3 text-[13px] font-bold text-white active:opacity-85">
                    <span className="material-symbols-outlined text-[18px]">factory</span><span>Continue to Production</span><span className="material-symbols-outlined text-[18px]">arrow_forward</span>
                  </button>
                ) : /sample payment received/i.test(item.title || "") && /is (?:successful|paid)/i.test(item.body || "") ? (
                  <button type="button" onClick={() => { if (unread) void onMarkRead(item.id); onClose(); router.push("/samples"); }} className="mt-3 flex min-h-[42px] w-full items-center justify-center gap-2 rounded-[8px] bg-[#5B16E8] px-3 text-[13px] font-bold text-white active:opacity-85">
                    <span className="material-symbols-outlined text-[18px]">checkroom</span><span>Make Sample</span><span className="material-symbols-outlined text-[18px]">arrow_forward</span>
                  </button>
                ) : /quality inspection action available/i.test(item.title || "") ? (
                  <button type="button" onClick={() => { if (unread) void onMarkRead(item.id); onClose(); router.push("/orders?stage=in-production"); }} className="mt-3 flex min-h-[42px] w-full items-center justify-center gap-2 rounded-[8px] bg-[#5B16E8] px-3 text-[13px] font-bold text-white active:opacity-85">
                    <span className="material-symbols-outlined text-[18px]">verified</span><span>Submit for Quality Inspection</span><span className="material-symbols-outlined text-[18px]">arrow_forward</span>
                  </button>
                ) : null}
              </article>
            );
          })
        )}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 2. Support & Legal Modal (Help Center / Terms / Privacy)                   */
/* -------------------------------------------------------------------------- */
export function SupportLegalModal({
  mode,
  onClose,
  onNavigateRoute,
}: {
  mode: "help" | "terms" | "privacy" | null;
  onClose: () => void;
  onNavigateRoute: (href: string) => void;
}) {
  if (!mode) return null;

  const title =
    mode === "help" ? "Help Center" : mode === "terms" ? "Terms & Conditions" : "Privacy Policy";

  return (
    <div className="fixed inset-0 z-[70] flex flex-col bg-[#FDFCF8] md:hidden">
      <PanelTopBar title={title} onBack={onClose} />
      <div className="flex-1 overflow-y-auto px-4 py-4 pb-24 space-y-3">
        {mode === "help" ? (
          <>
            <div className="rounded-2xl border border-[#E9DCCB] bg-white p-4">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#F8E0C8] text-[#D68B0E]">
                  <span className="material-symbols-outlined text-[22px]">support_agent</span>
                </div>
                <div>
                  <h3 className="text-[14px] font-semibold text-[#17181C]">Supplier Support</h3>
                  <p className="text-[12px] text-[#5C5852]">
                    Need assistance with orders, payouts, samples or verification?
                  </p>
                </div>
              </div>
              <a
                href={`mailto:${SUPPORT_LEGAL_SECTIONS.helpEmail}?subject=STITCHGRID%20Supplier%20Support`}
                className="mt-3.5 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#D68B0E] px-4 text-[13px] font-semibold text-white"
              >
                <span className="material-symbols-outlined text-[18px]">mail</span>
                Email {SUPPORT_LEGAL_SECTIONS.helpEmail}
              </a>
            </div>
            <div className="rounded-2xl border border-[#E9DCCB] bg-white divide-y divide-[#F3EADB] overflow-hidden">
              {[
                { label: "Manage Factory Orders", href: "/orders", icon: "inventory_2" },
                { label: "Check Payouts & Bank Setup", href: "/payments", icon: "account_balance_wallet" },
                { label: "Chat With Buyers / Support", href: "/messages", icon: "chat" },
              ].map((item) => (
                <button
                  key={item.href}
                  type="button"
                  onClick={() => {
                    onClose();
                    onNavigateRoute(item.href);
                  }}
                  className="flex min-h-[50px] w-full items-center justify-between px-4 py-3 text-left"
                >
                  <div className="flex items-center gap-3">
                    <span className="material-symbols-outlined text-[20px] text-[#D68B0E]">{item.icon}</span>
                    <span className="text-[13px] font-medium text-[#17181C]">{item.label}</span>
                  </div>
                  <span className="material-symbols-outlined text-[18px] text-[#6E685F]">chevron_right</span>
                </button>
              ))}
            </div>
          </>
        ) : (
          (mode === "terms" ? SUPPORT_LEGAL_SECTIONS.terms : SUPPORT_LEGAL_SECTIONS.privacy).map((sec) => (
            <div key={sec.title} className="rounded-2xl border border-[#E9DCCB] bg-white p-4">
              <h3 className="text-[14px] font-semibold text-[#17181C]">{sec.title}</h3>
              <p className="mt-1.5 text-[13px] leading-relaxed text-[#5C5852]">{sec.body}</p>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 3. Public Profile Preview Modal (5 tabs matching mobile-app)               */
/* -------------------------------------------------------------------------- */
export function PublicProfilePreviewModal({
  visible,
  organizationId,
  profile,
  onClose,
}: {
  visible: boolean;
  organizationId: string;
  profile: OrgProfileData | null;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<"Overview" | "Products" | "Capabilities" | "Factory" | "Reviews">("Overview");
  const [detail, setDetail] = useState<PublicSupplierDetail | null>(null);
  const [catalog, setCatalog] = useState<PublicCatalogItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!visible || !organizationId) return;
    let active = true;
    setLoading(true);
    Promise.all([
      api.get<PublicSupplierDetail>(`/suppliers/${encodeURIComponent(organizationId)}/profile`).catch(() => null),
      api.get<PublicCatalogItem[]>(`/catalog-items?organizationId=${encodeURIComponent(organizationId)}`).catch(() => []),
    ])
      .then(([supplierRes, catalogRes]) => {
        if (!active) return;
        setDetail(supplierRes);
        setCatalog(Array.isArray(catalogRes) ? catalogRes : []);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [visible, organizationId]);

  if (!visible) return null;

  const merged = detail || (profile as PublicSupplierDetail | null);
  const media = merged?.businessMedia || [];
  const logoUrl = resolveMediaUrl(media.find((m) => m.mediaType === "COMPANY_LOGO")?.url);
  const coverUrl = resolveMediaUrl(media.find((m) => m.mediaType === "COVER_PHOTO")?.url);
  const factoryPhotos = media.filter(
    (m) => m.mediaType === "COMPANY_PHOTO" || m.mediaType === "FACTORY_PHOTO" || m.mediaType === "WORK_PROCESS"
  );
  const verifiedBadge = formatVerificationBadge(merged?.verificationStatus);
  const businessCats = (merged?.supplierProfile?.businessCategories || []).map((c) => c.category);
  const rawCats = merged?.supplierProfile?.categories || [];
  const allCats = Array.from(new Set([...businessCats, ...rawCats]));
  const products = (detail?.catalogItems?.length ? detail.catalogItems : catalog).filter(
    (p) => p.isActive !== false
  );
  const buyerReviews = detail?.publicReviews || [];
  const testimonials = detail?.supplierTestimonials || [];
  const certs = detail?.certificationRecords || merged?.certificationRecords || [];

  return (
    <div className="fixed inset-0 z-[70] flex flex-col bg-[#FDFCF8] md:hidden">
      <PanelTopBar title="Public Profile Preview" onBack={onClose} />
      <div className="flex-1 overflow-y-auto pb-20">
        {/* Cover & Logo Header */}
        <div className="relative h-32 w-full bg-[#F8E0C8]">
          {coverUrl ? (
            <img src={coverUrl} alt="Factory cover" className="h-full w-full object-cover" />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-[12px] font-medium text-[#5C5852]">
              STITCHGRID Verified Supplier Showcase
            </div>
          )}
        </div>
        <div className="border-b border-[#E9DCCB] bg-white px-4 pb-3 pt-2">
          <div className="-mt-8 flex items-end justify-between gap-3">
            <div className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-2xl border-2 border-white bg-[#FDFCF8] shadow-sm">
              {logoUrl ? (
                <img src={logoUrl} alt="Company logo" className="h-full w-full object-contain p-1" />
              ) : (
                <span className="material-symbols-outlined text-[30px] text-[#D68B0E]">storefront</span>
              )}
            </div>
            <span
              className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold"
              style={{ backgroundColor: verifiedBadge.bg, color: verifiedBadge.color }}
            >
              <span className="material-symbols-outlined text-[13px]">{verifiedBadge.icon}</span>
              {verifiedBadge.label}
            </span>
          </div>
          <h2 className="mt-2 text-[17px] font-bold text-[#17181C]">{merged?.name || "Supplier Organization"}</h2>
          <p className="text-[12px] text-[#5C5852]">
            {[merged?.city, merged?.country || "India"].filter(Boolean).join(", ")}
            {allCats.length ? ` • ${allCats.join(", ")}` : ""}
          </p>
        </div>

        {/* 5 Tabs */}
        <div className="sticky top-[54px] z-10 flex gap-1.5 overflow-x-auto border-b border-[#E9DCCB] bg-white px-4 py-2 no-scrollbar">
          {(["Overview", "Products", "Capabilities", "Factory", "Reviews"] as const).map((item) => {
            const active = tab === item;
            return (
              <button
                key={item}
                type="button"
                onClick={() => setTab(item)}
                className={`shrink-0 rounded-full px-3.5 py-1.5 text-[12px] font-semibold transition ${
                  active
                    ? "bg-[#D68B0E] text-white"
                    : "border border-[#E9DCCB] bg-[#FDFCF8] text-[#17181C]"
                }`}
              >
                {item}
              </button>
            );
          })}
        </div>

        {loading && !detail ? (
          <div className="p-8 text-center text-[13px] text-[#6E685F]">Loading supplier profile preview...</div>
        ) : (
          <div className="p-4 space-y-3">
            {tab === "Overview" && (
              <>
                <div className="rounded-2xl border border-[#E9DCCB] bg-white p-4">
                  <h3 className="text-[14px] font-semibold text-[#17181C]">About Company</h3>
                  <p className="mt-1.5 text-[13px] leading-relaxed text-[#5C5852]">
                    {merged?.description?.trim() || "No company overview added yet."}
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  {[
                    { label: "Years in Business", value: merged?.yearsInBusiness ? `${merged.yearsInBusiness} yrs` : "—" },
                    {
                      label: "Monthly Capacity",
                      value: merged?.supplierProfile?.productionCapacity
                        ? `${Number(merged.supplierProfile.productionCapacity).toLocaleString("en-IN")} pcs`
                        : "—",
                    },
                    {
                      label: "Minimum Order Qty",
                      value: merged?.supplierProfile?.moq ? `${merged.supplierProfile.moq} pcs` : "—",
                    },
                    {
                      label: "Sample / Lead Time",
                      value: merged?.supplierProfile?.leadTimeDays
                        ? `${merged.supplierProfile.leadTimeDays} days`
                        : "—",
                    },
                  ].map((stat) => (
                    <div key={stat.label} className="rounded-2xl border border-[#E9DCCB] bg-white p-3">
                      <p className="text-[11px] font-medium text-[#6E685F]">{stat.label}</p>
                      <p className="mt-1 text-[14px] font-bold text-[#17181C]">{stat.value}</p>
                    </div>
                  ))}
                </div>
                {certs.length > 0 && (
                  <div className="rounded-2xl border border-[#E9DCCB] bg-white p-4">
                    <h3 className="text-[14px] font-semibold text-[#17181C]">Certifications ({certs.length})</h3>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {certs.map((c) => (
                        <span
                          key={c.id}
                          className="inline-flex items-center gap-1 rounded-full bg-[#E6F4EE] px-2.5 py-1 text-[11px] font-semibold text-[#008F55]"
                        >
                          <span className="material-symbols-outlined text-[13px]">verified</span>
                          {c.name}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}

            {tab === "Products" && (
              products.length === 0 ? (
                <div className="rounded-2xl border border-[#E9DCCB] bg-white p-6 text-center text-[13px] text-[#6E685F]">
                  No active products in catalog yet.
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3">
                  {products.map((item) => {
                    const img = resolveMediaUrl(item.imageUrl || item.images?.[0]?.url);
                    return (
                      <div key={item.id} className="overflow-hidden rounded-2xl border border-[#E9DCCB] bg-white">
                        <div className="h-32 bg-[#FDFCF8] flex items-center justify-center">
                          {img ? (
                            <img src={img} alt={item.name} className="h-full w-full object-contain p-1.5" />
                          ) : (
                            <span className="material-symbols-outlined text-[28px] text-[#D68B0E]">checkroom</span>
                          )}
                        </div>
                        <div className="p-2.5">
                          <p className="line-clamp-2 text-[12.5px] font-semibold text-[#17181C]">{item.name}</p>
                          <p className="mt-1 text-[13px] font-bold text-[#D68B0E]">
                            {item.basePrice ? `₹${Number(item.basePrice).toLocaleString("en-IN")}` : "Request Quote"}
                          </p>
                          <p className="text-[11px] text-[#6E685F]">
                            MOQ {item.moq || 1} {item.unit || "pcs"}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )
            )}

            {tab === "Capabilities" && (
              <div className="rounded-2xl border border-[#E9DCCB] bg-white p-4 space-y-3">
                <div>
                  <p className="text-[11px] font-semibold uppercase text-[#6E685F]">Business Categories</p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {allCats.length ? (
                      allCats.map((cat) => (
                        <span
                          key={cat}
                          className="rounded-full bg-[#F8E0C8] px-3 py-1 text-[11px] font-semibold text-[#17181C]"
                        >
                          {cat}
                        </span>
                      ))
                    ) : (
                      <span className="text-[12px] text-[#6E685F]">No categories configured</span>
                    )}
                  </div>
                </div>
                <div className="border-t border-[#F3EADB] pt-3 space-y-2 text-[13px]">
                  <div className="flex justify-between">
                    <span className="text-[#5C5852]">Registered Address</span>
                    <span className="font-medium text-[#17181C] text-right max-w-[60%]">
                      {merged?.address || "—"}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#5C5852]">GSTIN / Tax ID</span>
                    <span className="font-medium text-[#17181C]">{merged?.taxId || "—"}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#5C5852]">Legal Name</span>
                    <span className="font-medium text-[#17181C]">{merged?.legalName || merged?.name || "—"}</span>
                  </div>
                </div>
              </div>
            )}

            {tab === "Factory" && (
              factoryPhotos.length === 0 ? (
                <div className="rounded-2xl border border-[#E9DCCB] bg-white p-6 text-center text-[13px] text-[#6E685F]">
                  No factory or work-process photos uploaded yet.
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2.5">
                  {factoryPhotos.map((photo) => {
                    const src = resolveMediaUrl(photo.url);
                    return (
                      <button
                        key={photo.id}
                        type="button"
                        onClick={() => setLightboxUrl(src)}
                        className="overflow-hidden rounded-2xl border border-[#E9DCCB] bg-white"
                      >
                        <img src={src} alt={photo.caption || "Factory"} className="h-32 w-full object-cover" />
                      </button>
                    );
                  })}
                </div>
              )
            )}

            {tab === "Reviews" && (
              <div className="space-y-3">
                <div className="rounded-2xl border border-[#E9DCCB] bg-white p-4 flex items-center justify-between">
                  <div>
                    <p className="text-[11px] font-semibold uppercase text-[#6E685F]">Verified Buyer Rating</p>
                    <p className="mt-0.5 text-[20px] font-bold text-[#17181C]">
                      {detail?.publicRating ? `${Number(detail.publicRating).toFixed(1)} / 5` : "No ratings yet"}
                    </p>
                  </div>
                  <span className="text-[12px] font-medium text-[#5C5852]">
                    {buyerReviews.length} buyer reviews
                  </span>
                </div>
                {buyerReviews.map((rev) => (
                  <div key={rev.id} className="rounded-2xl border border-[#E9DCCB] bg-white p-3.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[13px] font-semibold text-[#17181C]">{rev.buyer?.name || "Verified Buyer"}</span>
                      <span className="text-[12px] font-bold text-[#D68B0E]">{"★".repeat(rev.rating)}</span>
                    </div>
                    {rev.comment && <p className="mt-1 text-[12.5px] text-[#5C5852]">{rev.comment}</p>}
                  </div>
                ))}
                {testimonials.map((t) => (
                  <div key={t.id} className="rounded-2xl border border-[#E9DCCB] bg-white p-3.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[13px] font-semibold text-[#17181C]">{t.customerName}</span>
                      <span className="text-[12px] font-bold text-[#D68B0E]">{"★".repeat(t.rating)}</span>
                    </div>
                    <p className="mt-1 text-[12.5px] text-[#5C5852]">{t.comment}</p>
                    <span className="mt-2 inline-block rounded-full bg-[#FDF6EA] px-2.5 py-0.5 text-[10px] font-semibold text-[#D68B0E]">
                      Supplier Testimonial
                    </span>
                  </div>
                ))}
                {buyerReviews.length === 0 && testimonials.length === 0 && (
                  <div className="rounded-2xl border border-[#E9DCCB] bg-white p-6 text-center text-[13px] text-[#6E685F]">
                    No reviews or testimonials yet.
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {lightboxUrl && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/85 p-4"
          onClick={() => setLightboxUrl(null)}
        >
          <img src={lightboxUrl} alt="Full view" className="max-h-[85vh] max-w-full rounded-xl object-contain" />
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 4. Company Information Panel                                               */
/* -------------------------------------------------------------------------- */
export function CompanyInformationPanel({
  organizationId,
  profile,
  onBack,
  onSaved,
}: {
  organizationId: string;
  profile: OrgProfileData | null;
  onBack: () => void;
  onSaved: () => Promise<void> | void;
}) {
  const [name, setName] = useState(profile?.name || "");
  const [legalName, setLegalName] = useState(profile?.legalName || "");
  const [taxId, setTaxId] = useState(profile?.taxId || "");
  const [years, setYears] = useState(
    profile?.yearsInBusiness !== null && profile?.yearsInBusiness !== undefined ? String(profile.yearsInBusiness) : ""
  );
  const [description, setDescription] = useState(profile?.description || "");
  const [address, setAddress] = useState(profile?.address || "");
  const [city, setCity] = useState(profile?.city || "");
  const [country, setCountry] = useState(profile?.country || "India");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    if (!profile) return;
    setName(profile.name || "");
    setLegalName(profile.legalName || "");
    setTaxId(profile.taxId || "");
    setYears(
      profile.yearsInBusiness !== null && profile.yearsInBusiness !== undefined
        ? String(profile.yearsInBusiness)
        : ""
    );
    setDescription(profile.description || "");
    setAddress(profile.address || "");
    setCity(profile.city || "");
    setCountry(profile.country || "India");
  }, [profile]);

  const taxValid = useMemo(() => {
    const v = taxId.trim();
    if (!v) return false;
    return country === "India" ? /^[0-9A-Z]{15}$/i.test(v) : /^[A-Z0-9][A-Z0-9/-]{3,29}$/i.test(v);
  }, [taxId, country]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSuccess("");
    if (name.trim().length < 2) return setError("Enter your organization / company name.");
    if (!taxId.trim()) return setError("Enter your GSTIN / Tax Identification.");
    if (!taxValid) {
      return setError(
        country === "India"
          ? `Indian GSTIN must be exactly 15 characters (currently ${taxId.trim().length}).`
          : "Enter a valid tax identification number."
      );
    }
    if (!years.trim() || !Number.isInteger(Number(years)) || Number(years) < 0 || Number(years) > 150) {
      return setError("Years in business must be a whole number from 0 to 150.");
    }
    if (address.trim().length < 5) return setError("Enter your registered address / factory location.");
    if (city.trim().length < 2) return setError("Enter your primary operating city.");

    setSaving(true);
    try {
      const updated = await api.put<OrgProfileData>("/organization-profile", {
        organizationId,
        name: name.trim(),
        legalName: legalName.trim(),
        taxId: taxId.trim().toUpperCase(),
        yearsInBusiness: Number(years),
        description: description.trim(),
        address: address.trim(),
        city: city.trim(),
        country: country.trim() || "India",
      });
      try {
        const raw = localStorage.getItem("sg_membership");
        if (raw) {
          const m = JSON.parse(raw);
          m.organization = { ...(m.organization || {}), id: organizationId, name: updated.name || name.trim() };
          localStorage.setItem("sg_membership", JSON.stringify(m));
        }
      } catch {
        // Ignore storage error
      }
      setSuccess("Company information saved successfully.");
      await onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save company information.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[65] flex flex-col bg-[#FDFCF8] md:hidden">
      <PanelTopBar title="Company Information" onBack={onBack} />
      <form onSubmit={handleSave} className="flex-1 overflow-y-auto px-4 py-4 pb-24 space-y-3">
        {error && <div className="rounded-xl border border-[#FECACA] bg-[#FEE2E2] p-3 text-[12px] font-medium text-[#B91C1C]">{error}</div>}
        {success && <div className="rounded-xl border border-[#A7F3D0] bg-[#E6F4EE] p-3 text-[12px] font-medium text-[#008F55]">{success}</div>}

        <div className="rounded-2xl border border-[#E9DCCB] bg-white p-4 space-y-3">
          <h3 className="text-[14px] font-semibold text-[#17181C]">Basic Information</h3>
          <div>
            <label className="block text-[11px] font-semibold uppercase text-[#5C5852]">Organization / Company Name *</label>
            <input value={name} onChange={(e) => setName(e.target.value)} className="mt-1 h-11 w-full rounded-xl border border-[#E9DCCB] bg-white px-3 text-[13px] text-[#17181C] outline-none focus:border-[#D68B0E]" />
          </div>
          <div>
            <label className="block text-[11px] font-semibold uppercase text-[#5C5852]">Legal Name</label>
            <input value={legalName} onChange={(e) => setLegalName(e.target.value)} className="mt-1 h-11 w-full rounded-xl border border-[#E9DCCB] bg-white px-3 text-[13px] text-[#17181C] outline-none focus:border-[#D68B0E]" />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-semibold uppercase text-[#5C5852]">GSTIN / Tax ID *</label>
              <input value={taxId} onChange={(e) => setTaxId(e.target.value.toUpperCase())} className="mt-1 h-11 w-full rounded-xl border border-[#E9DCCB] bg-white px-3 text-[13px] text-[#17181C] outline-none focus:border-[#D68B0E]" />
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase text-[#5C5852]">Years in Business *</label>
              <input type="number" min={0} max={150} value={years} onChange={(e) => setYears(e.target.value)} className="mt-1 h-11 w-full rounded-xl border border-[#E9DCCB] bg-white px-3 text-[13px] text-[#17181C] outline-none focus:border-[#D68B0E]" />
            </div>
          </div>
          <div>
            <label className="block text-[11px] font-semibold uppercase text-[#5C5852]">Company Description</label>
            <textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Describe your manufacturing specialization..." className="mt-1 w-full rounded-xl border border-[#E9DCCB] bg-white p-3 text-[13px] text-[#17181C] outline-none focus:border-[#D68B0E]" />
          </div>
        </div>

        <div className="rounded-2xl border border-[#E9DCCB] bg-white p-4 space-y-3">
          <h3 className="text-[14px] font-semibold text-[#17181C]">Factory Location</h3>
          <div>
            <label className="block text-[11px] font-semibold uppercase text-[#5C5852]">Registered Address / Factory *</label>
            <input value={address} onChange={(e) => setAddress(e.target.value)} className="mt-1 h-11 w-full rounded-xl border border-[#E9DCCB] bg-white px-3 text-[13px] text-[#17181C] outline-none focus:border-[#D68B0E]" />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-semibold uppercase text-[#5C5852]">City *</label>
              <input value={city} onChange={(e) => setCity(e.target.value)} className="mt-1 h-11 w-full rounded-xl border border-[#E9DCCB] bg-white px-3 text-[13px] text-[#17181C] outline-none focus:border-[#D68B0E]" />
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase text-[#5C5852]">Country *</label>
              <input value={country} onChange={(e) => setCountry(e.target.value)} className="mt-1 h-11 w-full rounded-xl border border-[#E9DCCB] bg-white px-3 text-[13px] text-[#17181C] outline-none focus:border-[#D68B0E]" />
            </div>
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="flex min-h-[46px] w-full items-center justify-center rounded-xl bg-[#D68B0E] text-[14px] font-semibold text-white disabled:opacity-60"
        >
          {saving ? "Saving..." : "Save Company Information"}
        </button>
      </form>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 5. Factory Settings Panel                                                  */
/* -------------------------------------------------------------------------- */
export function FactorySettingsPanel({
  organizationId,
  profile,
  onBack,
  onSaved,
}: {
  organizationId: string;
  profile: OrgProfileData | null;
  onBack: () => void;
  onSaved: () => Promise<void> | void;
}) {
  const [name, setName] = useState(profile?.name || "");
  const [legalName, setLegalName] = useState(profile?.legalName || "");
  const [taxId, setTaxId] = useState(profile?.taxId || "");
  const [city, setCity] = useState(profile?.city || "");
  const [country, setCountry] = useState(profile?.country || "India");
  const [address, setAddress] = useState(profile?.address || "");
  const [serviceableRegions, setServiceableRegions] = useState(profile?.serviceableRegions || "");
  const [years, setYears] = useState(profile?.yearsInBusiness != null ? String(profile.yearsInBusiness) : "");
  const [capacity, setCapacity] = useState(profile?.supplierProfile?.productionCapacity != null ? String(profile.supplierProfile.productionCapacity) : "");
  const [description, setDescription] = useState(profile?.description || "");
  const [categories, setCategories] = useState((profile?.supplierProfile?.categories || []).join(", "));
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  useEffect(() => {
    setName(profile?.name || "");
    setLegalName(profile?.legalName || "");
    setTaxId(profile?.taxId || "");
    setCity(profile?.city || "");
    setCountry(profile?.country || "India");
    setAddress(profile?.address || "");
    setServiceableRegions(profile?.serviceableRegions || "");
    setYears(profile?.yearsInBusiness != null ? String(profile.yearsInBusiness) : "");
    setCapacity(profile?.supplierProfile?.productionCapacity != null ? String(profile.supplierProfile.productionCapacity) : "");
    setDescription(profile?.description || "");
    setCategories((profile?.supplierProfile?.categories || []).join(", "));
  }, [profile]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    if (name.trim().length < 2) return setMsg({ type: "err", text: "Enter a valid organization / company name." });
    if (years && (!Number.isInteger(Number(years)) || Number(years) < 0 || Number(years) > 150)) return setMsg({ type: "err", text: "Years in business must be a whole number from 0 to 150." });
    if (capacity && (!Number.isFinite(Number(capacity)) || Number(capacity) < 0)) return setMsg({ type: "err", text: "Enter a valid monthly production capacity." });
    setSaving(true);
    try {
      await api.put("/organization-profile", {
        organizationId,
        name: name.trim(),
        legalName: legalName.trim(),
        taxId: taxId.trim().toUpperCase(),
        city: city.trim(),
        country: country.trim() || "India",
        address: address.trim(),
        serviceableRegions: serviceableRegions.trim(),
        yearsInBusiness: years === "" ? undefined : Number(years),
        productionCapacity: capacity === "" ? undefined : Number(capacity),
        description: description.trim(),
        categories: categories.split(",").map((c) => c.trim()).filter(Boolean),
      });
      setMsg({ type: "ok", text: "Factory settings saved successfully." });
      await onSaved();
    } catch (err) {
      setMsg({ type: "err", text: err instanceof Error ? err.message : "Failed to save factory settings." });
    } finally {
      setSaving(false);
    }
  };

  const fieldClass = "mt-1 h-[50px] w-full rounded-[13px] border border-[#E5E5E5] bg-white px-3.5 text-[14px] text-[#252525] outline-none focus:border-[#D68B0E] focus:ring-1 focus:ring-[#D68B0E]/20";
  const labelClass = "block text-[11px] font-bold uppercase tracking-[0.01em] text-[#62666D]";

  return (
    <div className="fixed inset-0 z-[65] flex flex-col bg-[#F4F6FB] md:hidden">
      <PanelTopBar title="Factory Settings" onBack={onBack} />
      <div className="shrink-0 px-6 pt-5 pb-4">
        <h1 className="text-[21px] font-extrabold leading-tight text-[#17181C]">Company Profile & Factory Settings</h1>
        <p className="mt-5 text-[14px] leading-[1.55] text-[#777E88]">Manage your factory details, production capacities, GST verification, and manufacturing capabilities.</p>
      </div>
      <form onSubmit={handleSave} className="min-h-0 flex-1 overflow-y-auto px-3 pb-24">
        {msg && <div className={`mb-3 rounded-xl border p-3 text-[12px] font-medium ${msg.type === "ok" ? "border-[#A7F3D0] bg-[#E6F4EE] text-[#008F55]" : "border-[#FECACA] bg-[#FEE2E2] text-[#B91C1C]"}`}>{msg.text}</div>}
        <div className="rounded-[22px] border border-[#E2E5E9] bg-white px-3 py-4 shadow-[0_1px_3px_rgba(23,24,28,0.03)]">
          <div className="mb-4 flex items-center justify-between gap-3 border-b border-[#E5E5E5] pb-4">
            <div className="min-w-0">
              <h2 className="text-[16px] font-extrabold text-[#17181C]">Verification Status</h2>
              <p className="mt-1 text-[13px] text-[#777E88]">{profile?.verificationStatus === "APPROVED" ? "Enterprise identity verified" : profile?.verificationStatus === "REJECTED" ? "Verification needs attention" : "Pending identity & GST verification"}</p>
            </div>
            <span className={`shrink-0 rounded-full px-4 py-3 text-[11px] font-bold ${profile?.verificationStatus === "APPROVED" ? "bg-[#E8F6EF] text-[#267B54]" : "bg-[#FFF3DE] text-[#94600C]"}`}>{profile?.verificationStatus || "PENDING"}</span>
          </div>
          <div className="space-y-5">
            <div><label className={labelClass}>Organization / Company Name</label><input value={name} onChange={(e) => setName(e.target.value)} placeholder="Enter company name" className={fieldClass} /></div>
            <div><label className={labelClass}>Legal Name</label><input value={legalName} onChange={(e) => setLegalName(e.target.value)} placeholder="Registered legal name (optional)" className={fieldClass} /></div>
            <div><label className={labelClass}>GSTIN / Tax Identification</label><input value={taxId} onChange={(e) => setTaxId(e.target.value.toUpperCase())} placeholder="Enter GSTIN / Tax ID" className={fieldClass} /></div>
            <div><label className={labelClass}>Primary Operating City</label><input value={city} onChange={(e) => setCity(e.target.value)} placeholder="Enter operating city" className={fieldClass} /></div>
            <div><label className={labelClass}>Country</label><input value={country} onChange={(e) => setCountry(e.target.value)} placeholder="Country" className={fieldClass} /></div>
            <div><label className={labelClass}>Registered Address / Factory Location</label><input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Enter registered / factory address" className={fieldClass} /></div>
            <div><label className={labelClass}>Serviceable Regions</label><input value={serviceableRegions} onChange={(e) => setServiceableRegions(e.target.value)} placeholder="e.g. Delhi NCR, UP, Haryana" className={fieldClass} /></div>
          </div>
          <div className="my-5 border-t border-[#E5E5E5]" />
          <h2 className="mb-4 text-[16px] font-extrabold text-[#17181C]">Manufacturing Capabilities</h2>
          <div className="space-y-5">
            <div><label className={labelClass}>Years in Business</label><input type="number" min={0} max={150} value={years} onChange={(e) => setYears(e.target.value)} placeholder="e.g. 3" className={fieldClass} /></div>
            <div><label className={labelClass}>Monthly Production Capacity (pcs)</label><input type="number" min={0} value={capacity} onChange={(e) => setCapacity(e.target.value)} placeholder="e.g. 10000" className={fieldClass} /></div>
            <div><label className={labelClass}>Factory Bio / Equipment & Specializations</label><textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Describe machinery, facilities and specialization" className="mt-1 min-h-[72px] w-full rounded-[13px] border border-[#E5E5E5] bg-white px-3.5 py-3 text-[14px] text-[#252525] outline-none focus:border-[#D68B0E] focus:ring-1 focus:ring-[#D68B0E]/20" /></div>
            <div><label className={labelClass}>Garment Categories & Capabilities (Comma Separated)</label><input value={categories} onChange={(e) => setCategories(e.target.value)} placeholder="e.g. Buttons, Elastic Bands, Labels & Tags" className={fieldClass} /></div>
          </div>
          <div className="mt-5 flex justify-end border-t border-[#E5E5E5] pt-4">
            <button type="submit" disabled={saving} className="flex min-h-[54px] min-w-[190px] items-center justify-center gap-3 rounded-[13px] bg-[#D68B0E] px-6 text-[14px] font-bold text-white shadow-sm disabled:opacity-60">
              <span className="material-symbols-outlined text-[22px]">save</span>{saving ? "Saving Changes..." : "Save Changes"}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 6. Business Categories Panel                                               */
/* -------------------------------------------------------------------------- */
const CATEGORY_OPTIONS = [
  { name: "Garments", description: "Manufacturing of finished garments (T-shirts, Shirts, Dresses, etc.)", icon: "checkroom" },
  { name: "Fabrics", description: "Manufacturing or sourcing of fabrics (Cotton, Denim, Polyester, etc.)", icon: "texture" },
  { name: "Sampling", description: "Sample development and pattern making (Proto, Fit, Size Set, etc.)", icon: "design_services" },
  { name: "Trims", description: "Supply of garment accessories (Buttons, Zippers, Labels, Threads, etc.)", icon: "style" },
] as const;

export function BusinessCategoriesPanel({
  organizationId,
  profile,
  onBack,
  onSaved,
}: {
  organizationId: string;
  profile: OrgProfileData | null;
  onBack: () => void;
  onSaved: () => Promise<void> | void;
}) {
  const [selected, setSelected] = useState<string[]>(
    (profile?.supplierProfile?.businessCategories || []).map((c) => c.category)
  );
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  useEffect(() => {
    const existing = (profile?.supplierProfile?.businessCategories || []).map((c) => c.category);
    if (existing.length) setSelected(existing);
  }, [profile]);

  const toggle = (name: string) =>
    setSelected((prev) => (prev.includes(name) ? prev.filter((x) => x !== name) : [...prev, name]));

  const handleSave = async () => {
    if (!selected.length) {
      setMsg({ type: "err", text: "Choose at least one business category your company works in." });
      return;
    }
    setSaving(true);
    setMsg(null);
    try {
      await api.put("/organization-profile", { organizationId, businessCategories: selected });
      setMsg({ type: "ok", text: "Business categories updated." });
      await onSaved();
    } catch (err) {
      setMsg({ type: "err", text: err instanceof Error ? err.message : "Unable to save categories." });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[65] flex flex-col bg-[#FDFCF8] md:hidden">
      <PanelTopBar title="Business Categories" onBack={onBack} />
      <div className="flex-1 overflow-y-auto px-4 py-4 pb-24 space-y-3">
        <div>
          <h2 className="text-[18px] font-bold text-[#17181C]">Business Categories</h2>
          <p className="text-[13px] text-[#5C5852]">Select all business types your company works in.</p>
        </div>

        {msg && (
          <div
            className={`rounded-xl border p-3 text-[12px] font-medium ${
              msg.type === "ok"
                ? "border-[#A7F3D0] bg-[#E6F4EE] text-[#008F55]"
                : "border-[#FECACA] bg-[#FEE2E2] text-[#B91C1C]"
            }`}
          >
            {msg.text}
          </div>
        )}

        <div className="space-y-2.5">
          {CATEGORY_OPTIONS.map((opt) => {
            const active = selected.includes(opt.name);
            return (
              <button
                key={opt.name}
                type="button"
                onClick={() => toggle(opt.name)}
                className={`flex w-full items-center gap-3 rounded-2xl border p-3.5 text-left transition ${
                  active ? "border-[#D68B0E] bg-[#FDF6EA]" : "border-[#E9DCCB] bg-white"
                }`}
              >
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#F8E0C8] text-[#D68B0E]">
                  <span className="material-symbols-outlined text-[24px]">{opt.icon}</span>
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-[14px] font-bold text-[#17181C]">{opt.name}</p>
                  <p className="mt-0.5 text-[12px] leading-snug text-[#5C5852]">{opt.description}</p>
                </div>
                <span
                  className={`material-symbols-outlined text-[22px] ${
                    active ? "text-[#D68B0E]" : "text-[#8F877D]"
                  }`}
                >
                  {active ? "check_box" : "check_box_outline_blank"}
                </span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="flex min-h-[46px] w-full items-center justify-center rounded-xl bg-[#D68B0E] text-[14px] font-semibold text-white disabled:opacity-60"
        >
          {saving ? "Saving..." : "Save Categories"}
        </button>

        <Link
          href="/catalog"
          className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#E9DCCB] bg-white text-[13px] font-semibold text-[#17181C]"
        >
          <span className="material-symbols-outlined text-[18px] text-[#D68B0E]">inventory_2</span>
          Manage Category Products in Catalog
        </Link>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 7. Reviews & Ratings Panel                                                 */
/* -------------------------------------------------------------------------- */
export function ReviewsManagementPanel({
  organizationId,
  onBack,
}: {
  organizationId: string;
  onBack: () => void;
}) {
  const [items, setItems] = useState<SupplierTestimonial[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [customerName, setCustomerName] = useState("");
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const rows = await api.get<SupplierTestimonial[]>(
        `/supplier-testimonials?organizationId=${encodeURIComponent(organizationId)}`
      );
      setItems(Array.isArray(rows) ? rows : []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to load reviews.");
    } finally {
      setLoading(false);
    }
  }, [organizationId]);

  useEffect(() => {
    void load();
  }, [load]);

  const openCreate = () => {
    setEditingId(null);
    setCustomerName("");
    setRating(5);
    setComment("");
    setModalOpen(true);
  };

  const openEdit = (row: SupplierTestimonial) => {
    setEditingId(row.id);
    setCustomerName(row.customerName);
    setRating(row.rating);
    setComment(row.comment);
    setModalOpen(true);
  };

  const save = async () => {
    if (customerName.trim().length < 2 || comment.trim().length < 3) {
      setError("Enter a customer name and short testimonial.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const payload = {
        customerName: customerName.trim(),
        rating,
        comment: comment.trim(),
        ...(!editingId ? { organizationId } : {}),
      };
      if (editingId) {
        await api.patch(`/supplier-testimonials/${encodeURIComponent(editingId)}`, payload);
      } else {
        await api.post("/supplier-testimonials", payload);
      }
      setModalOpen(false);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to save review.");
    } finally {
      setBusy(false);
    }
  };

  const remove = async (item: SupplierTestimonial) => {
    if (!window.confirm(`Remove the testimonial from ${item.customerName}?`)) return;
    setBusy(true);
    try {
      await api.delete(`/supplier-testimonials/${encodeURIComponent(item.id)}`);
      setItems((prev) => prev.filter((r) => r.id !== item.id));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to delete testimonial.");
    } finally {
      setBusy(false);
    }
  };

  const average = items.length ? items.reduce((s, r) => s + r.rating, 0) / items.length : 0;

  return (
    <div className="fixed inset-0 z-[65] flex flex-col bg-[#FDFCF8] md:hidden">
      <PanelTopBar title="Reviews & Ratings" onBack={onBack} />
      <div className="flex-1 overflow-y-auto px-4 py-4 pb-24 space-y-3">
        {error && <div className="rounded-xl border border-[#FECACA] bg-[#FEE2E2] p-3 text-[12px] text-[#B91C1C]">{error}</div>}

        <div className="rounded-2xl border border-[#E9DCCB] bg-white p-3.5 flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#F8E0C8] text-[#D68B0E]">
            <span className="material-symbols-outlined text-[22px]">star</span>
          </div>
          <div>
            <p className="text-[14px] font-semibold text-[#17181C]">Supplier Reviews & Ratings</p>
            <p className="text-[12px] text-[#5C5852]">Add customer testimonials and ratings to build buyer trust.</p>
          </div>
        </div>

        <div className="rounded-2xl border border-[#E9DCCB] bg-white p-3.5 flex items-center gap-3">
          <div className="w-[42%] border-r border-[#E9DCCB] pr-2 text-center">
            <p className="text-[20px] font-bold text-[#17181C]">{items.length ? `${average.toFixed(1)} / 5` : "— / 5"}</p>
            <p className="text-[14px] text-[#D68B0E]">★★★★★</p>
            <p className="text-[11px] text-[#6E685F]">{items.length} testimonials</p>
          </div>
          <div className="flex-1 space-y-1.5">
            {[5, 4, 3, 2, 1].map((star) => {
              const count = items.filter((i) => i.rating === star).length;
              const pct = items.length ? Math.round((count / items.length) * 100) : 0;
              return (
                <div key={star} className="flex items-center gap-1.5 text-[10px]">
                  <span className="w-6 font-semibold text-[#5C5852]">{star} ★</span>
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#E9DCCB]">
                    <div className="h-full rounded-full bg-[#D68B0E]" style={{ width: `${pct}%` }} />
                  </div>
                  <span className="w-7 text-right text-[#6E685F]">{pct}%</span>
                </div>
              );
            })}
          </div>
        </div>

        <button
          type="button"
          onClick={openCreate}
          disabled={busy}
          className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl bg-[#D68B0E] text-[13.5px] font-semibold text-white"
        >
          <span className="material-symbols-outlined text-[18px]">add</span>
          Add Review
        </button>

        {loading ? (
          <div className="py-8 text-center text-[13px] text-[#6E685F]">Loading testimonials...</div>
        ) : items.length === 0 ? (
          <div className="rounded-2xl border border-[#E9DCCB] bg-white p-6 text-center text-[13px] text-[#6E685F]">
            No testimonials added yet.
          </div>
        ) : (
          items.map((item) => (
            <div key={item.id} className="rounded-2xl border border-[#E9DCCB] bg-white p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-[13.5px] font-semibold text-[#17181C]">{item.customerName}</p>
                  <p className="text-[11px] text-[#6E685F]">{new Date(item.createdAt).toLocaleDateString("en-IN")}</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[12px] font-bold text-[#D68B0E]">{"★".repeat(item.rating)}</span>
                  <button type="button" onClick={() => openEdit(item)} className="text-[#D68B0E]">
                    <span className="material-symbols-outlined text-[18px]">edit</span>
                  </button>
                  <button type="button" onClick={() => void remove(item)} className="text-[#B91C1C]">
                    <span className="material-symbols-outlined text-[18px]">delete</span>
                  </button>
                </div>
              </div>
              <p className="text-[12.5px] text-[#5C5852]">{item.comment}</p>
            </div>
          ))
        )}
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-[80] flex items-end bg-black/45">
          <div className="w-full rounded-t-3xl bg-white p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-[16px] font-bold text-[#17181C]">{editingId ? "Edit Review" : "Add Review"}</h3>
              <button type="button" onClick={() => setModalOpen(false)}>
                <span className="material-symbols-outlined text-[22px] text-[#5C5852]">close</span>
              </button>
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase text-[#5C5852]">Customer Name *</label>
              <input value={customerName} onChange={(e) => setCustomerName(e.target.value)} className="mt-1 h-11 w-full rounded-xl border border-[#E9DCCB] px-3 text-[13px] outline-none focus:border-[#D68B0E]" />
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase text-[#5C5852]">Rating *</label>
              <div className="mt-1 flex gap-2">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setRating(star)}
                    className={`text-[24px] ${star <= rating ? "text-[#D68B0E]" : "text-[#E9DCCB]"}`}
                  >
                    ★
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase text-[#5C5852]">Testimonial *</label>
              <textarea rows={3} value={comment} onChange={(e) => setComment(e.target.value)} className="mt-1 w-full rounded-xl border border-[#E9DCCB] p-3 text-[13px] outline-none focus:border-[#D68B0E]" />
            </div>
            <button
              type="button"
              onClick={save}
              disabled={busy}
              className="flex min-h-[44px] w-full items-center justify-center rounded-xl bg-[#D68B0E] text-[14px] font-semibold text-white disabled:opacity-60"
            >
              {busy ? "Saving..." : editingId ? "Save Changes" : "Save Review"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 8. Photos & Factory Gallery Panel                                          */
/* -------------------------------------------------------------------------- */
export function BusinessGalleryPanel({
  organizationId,
  onBack,
  onChanged,
}: {
  organizationId: string;
  onBack: () => void;
  onChanged: () => Promise<void> | void;
}) {
  const [items, setItems] = useState<GalleryItem[]>([]);
  const [activeTab, setActiveTab] = useState<"company" | "factory" | "work">("company");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const rows = await api.get<GalleryItem[]>(`/business-gallery?organizationId=${encodeURIComponent(organizationId)}`);
      setItems(Array.isArray(rows) ? rows : []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to load business gallery.");
    } finally {
      setLoading(false);
    }
  }, [organizationId]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleUploadFile = async (mediaType: GalleryItem["mediaType"], file?: File | null) => {
    if (!file || busy) return;
    setBusy(true);
    setError("");
    try {
      const dataUrl = await fileToDataUrl(file);
      const uploaded = await api.post<{ url: string; filename: string }>("/upload", {
        filename: file.name || `business-${Date.now()}.jpg`,
        data: dataUrl,
        label: mediaType,
      });
      const saved = await api.post<GalleryItem>("/business-gallery", {
        organizationId,
        mediaType,
        url: uploaded.url.startsWith("/") ? resolveMediaUrl(uploaded.url) : uploaded.url,
        fileName: uploaded.filename,
      });
      setItems((prev) =>
        mediaType === "COMPANY_LOGO" || mediaType === "COVER_PHOTO"
          ? [...prev.filter((i) => i.mediaType !== mediaType), saved]
          : [...prev, saved]
      );
      await onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Image upload failed.");
    } finally {
      setBusy(false);
    }
  };

  const handleRemove = async (item: GalleryItem) => {
    if (!window.confirm("Remove this photo from your business profile?")) return;
    setBusy(true);
    try {
      await api.delete(`/business-gallery/${encodeURIComponent(item.id)}`);
      setItems((prev) => prev.filter((x) => x.id !== item.id));
      await onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to remove photo.");
    } finally {
      setBusy(false);
    }
  };

  const logo = items.find((i) => i.mediaType === "COMPANY_LOGO");
  const cover = items.find((i) => i.mediaType === "COVER_PHOTO");
  const activeType: GalleryItem["mediaType"] =
    activeTab === "company" ? "COMPANY_PHOTO" : activeTab === "factory" ? "FACTORY_PHOTO" : "WORK_PROCESS";
  const gallery = items.filter((i) => i.mediaType === activeType);

  return (
    <div className="fixed inset-0 z-[65] flex flex-col bg-[#FDFCF8] md:hidden">
      <PanelTopBar title="Photos & Factory Gallery" onBack={onBack} />
      <div className="flex-1 overflow-y-auto px-4 py-4 pb-24 space-y-3">
        <div className="flex gap-2">
          {[
            { key: "company" as const, label: "Company" },
            { key: "factory" as const, label: "Factory" },
            { key: "work" as const, label: "Work Process" },
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`flex-1 rounded-xl py-2 text-[12.5px] font-semibold ${
                activeTab === tab.key
                  ? "bg-[#D68B0E] text-white"
                  : "border border-[#E9DCCB] bg-white text-[#17181C]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {error && <div className="rounded-xl border border-[#FECACA] bg-[#FEE2E2] p-3 text-[12px] text-[#B91C1C]">{error}</div>}

        {loading ? (
          <div className="py-10 text-center text-[13px] text-[#6E685F]">Loading gallery...</div>
        ) : (
          <>
            {activeTab === "company" && (
              <div className="space-y-3">
                <div className="rounded-2xl border border-[#E9DCCB] bg-white p-3.5">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[12.5px] font-semibold text-[#17181C]">Company Logo</span>
                    <label className="cursor-pointer rounded-lg bg-[#FDF6EA] px-2.5 py-1 text-[11.5px] font-semibold text-[#D68B0E]">
                      {logo ? "Change Logo" : "Upload Logo"}
                      <input type="file" accept="image/*" className="hidden" onChange={(e) => void handleUploadFile("COMPANY_LOGO", e.target.files?.[0])} />
                    </label>
                  </div>
                  <div className="flex h-24 items-center justify-center rounded-xl border border-dashed border-[#E9DCCB] bg-[#FDFCF8]">
                    {logo ? (
                      <img src={resolveMediaUrl(logo.url)} alt="Logo" className="h-20 w-20 object-contain" />
                    ) : (
                      <span className="material-symbols-outlined text-[32px] text-[#D68B0E]">domain</span>
                    )}
                  </div>
                </div>

                <div className="rounded-2xl border border-[#E9DCCB] bg-white p-3.5">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[12.5px] font-semibold text-[#17181C]">Cover Photo</span>
                    <label className="cursor-pointer rounded-lg bg-[#FDF6EA] px-2.5 py-1 text-[11.5px] font-semibold text-[#D68B0E]">
                      {cover ? "Change Cover" : "Upload Cover"}
                      <input type="file" accept="image/*" className="hidden" onChange={(e) => void handleUploadFile("COVER_PHOTO", e.target.files?.[0])} />
                    </label>
                  </div>
                  <div className="flex h-32 items-center justify-center overflow-hidden rounded-xl border border-dashed border-[#E9DCCB] bg-[#FDFCF8]">
                    {cover ? (
                      <img src={resolveMediaUrl(cover.url)} alt="Cover" className="h-full w-full object-cover" />
                    ) : (
                      <span className="text-[12px] text-[#6E685F]">Add company cover photo</span>
                    )}
                  </div>
                </div>
              </div>
            )}

            <div className="rounded-2xl border border-[#E9DCCB] bg-white p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[12.5px] font-semibold text-[#17181C]">
                  {activeTab === "company" ? `Company Photos (${gallery.length}/10)` : `${activeTab === "factory" ? "Factory" : "Work Process"} Photos (${gallery.length}/20)`}
                </span>
                {busy && <span className="text-[11px] font-semibold text-[#D68B0E]">Uploading...</span>}
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                {gallery.map((photo) => (
                  <div key={photo.id} className="relative h-28 overflow-hidden rounded-xl border border-[#E9DCCB]">
                    <img src={resolveMediaUrl(photo.url)} alt="Gallery" className="h-full w-full object-cover" />
                    <button
                      type="button"
                      onClick={() => void handleRemove(photo)}
                      disabled={busy}
                      className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-white/90 text-[#17181C] shadow"
                    >
                      <span className="material-symbols-outlined text-[15px]">close</span>
                    </button>
                  </div>
                ))}
                <label className="flex h-28 cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-[#D68B0E]/60 bg-[#FDFCF8] text-[#D68B0E]">
                  <span className="material-symbols-outlined text-[24px]">add</span>
                  <span className="mt-1 text-[11.5px] font-semibold">Add Photo</span>
                  <input type="file" accept="image/*" className="hidden" disabled={busy} onChange={(e) => void handleUploadFile(activeType, e.target.files?.[0])} />
                </label>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 9. Certifications Panel                                                    */
/* -------------------------------------------------------------------------- */
export function CertificationsPanel({
  organizationId,
  onBack,
  onChanged,
}: {
  organizationId: string;
  onBack: () => void;
  onChanged: () => Promise<void> | void;
}) {
  const [items, setItems] = useState<CertificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [issuer, setIssuer] = useState("");
  const [category, setCategory] = useState("");
  const [number, setNumber] = useState("");
  const [docData, setDocData] = useState<string | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const rows = await api.get<CertificationItem[]>(`/certifications?organizationId=${encodeURIComponent(organizationId)}`);
      setItems(Array.isArray(rows) ? rows : []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to load certifications.");
    } finally {
      setLoading(false);
    }
  }, [organizationId]);

  useEffect(() => {
    void load();
  }, [load]);

  const save = async () => {
    if (name.trim().length < 2) {
      setError("Enter certificate name.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      let documentUrl: string | undefined;
      if (docData) {
        const uploaded = await api.post<{ url: string }>("/upload", {
          filename: `certificate-${Date.now()}.jpg`,
          data: docData,
          label: "SUPPLIER_CERTIFICATE",
        });
        documentUrl = uploaded.url.startsWith("/") ? resolveMediaUrl(uploaded.url) : uploaded.url;
      }
      const payload = {
        organizationId,
        name: name.trim(),
        issuer: issuer.trim() || undefined,
        category: category.trim() || undefined,
        certificateNumber: number.trim() || undefined,
        documentUrl,
      };
      if (editingId) {
        await api.patch(`/certifications/${encodeURIComponent(editingId)}`, payload);
      } else {
        await api.post("/certifications", payload);
      }
      setModalOpen(false);
      setEditingId(null);
      setName("");
      setIssuer("");
      setCategory("");
      setNumber("");
      setDocData(null);
      await load();
      await onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to save certificate.");
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: string) => {
    if (!window.confirm("Delete this certificate?")) return;
    setBusy(true);
    try {
      await api.delete(`/certifications/${encodeURIComponent(id)}`);
      setItems((prev) => prev.filter((x) => x.id !== id));
      await onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to delete certificate.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[65] flex flex-col bg-[#F4F6FB] md:hidden">
      <PanelTopBar title="Certifications" onBack={onBack} />
      <div className="flex-1 overflow-y-auto px-4 pt-7 pb-24 space-y-4">
        <button
          type="button"
          onClick={() => {
            setEditingId(null);
            setName("");
            setIssuer("");
            setCategory("");
            setNumber("");
            setDocData(null);
            setModalOpen(true);
          }}
          className="mx-auto flex min-h-[54px] min-w-[266px] items-center justify-center gap-2 rounded-[14px] bg-[#D68B0E] px-6 text-[14px] font-bold text-white shadow-sm active:bg-[#B87409]"
        >
          <span className="material-symbols-outlined text-[21px]">add</span>
          Add Certificate
        </button>

        <p className="mx-auto max-w-[620px] text-center text-[13px] leading-[1.55] text-[#858B95]">
          Upload your business, ethical sourcing and quality certificates. Buyers can see them on your public profile.
        </p>

        {error && <div className="rounded-xl border border-[#FECACA] bg-[#FEE2E2] p-3 text-[12px] text-[#B91C1C]">{error}</div>}

        {loading ? (
          <div className="py-16 text-center text-[13px] text-[#6E685F]">Loading certifications...</div>
        ) : items.length === 0 ? (
          <div className="flex min-h-[220px] flex-col items-center justify-center gap-3 pt-6 text-center">
            <span className="material-symbols-outlined text-[43px] text-[#A3A0AA]">workspace_premium</span>
            <p className="text-[14px] text-[#858B95]">No certificates added yet.</p>
          </div>
        ) : (
          items.map((cert) => (
            <div key={cert.id} className="flex items-center gap-3 rounded-2xl border border-[#E9DCCB] bg-white p-3">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[#FDFCF8] border border-[#E9DCCB]">
                {cert.documentUrl ? (
                  <img src={resolveMediaUrl(cert.documentUrl)} alt={cert.name} className="h-full w-full object-cover" />
                ) : (
                  <span className="material-symbols-outlined text-[24px] text-[#D68B0E]">workspace_premium</span>
                )}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-[13.5px] font-bold text-[#17181C] truncate">{cert.name}</p>
                <p className="text-[11.5px] text-[#5C5852] truncate">{cert.category || cert.issuer || "Business Certification"}</p>
                <span className="mt-1 inline-block rounded-full bg-[#E6F4EE] px-2 py-0.5 text-[10px] font-semibold text-[#008F55]">
                  Visible to buyers
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditingId(cert.id);
                  setName(cert.name);
                  setIssuer(cert.issuer || "");
                  setCategory(cert.category || "");
                  setNumber(cert.certificateNumber || "");
                  setDocData(null);
                  setModalOpen(true);
                }}
                className="text-[#D68B0E] p-1"
              >
                <span className="material-symbols-outlined text-[18px]">edit</span>
              </button>
              <button type="button" onClick={() => void remove(cert.id)} className="text-[#B91C1C] p-1">
                <span className="material-symbols-outlined text-[18px]">delete</span>
              </button>
            </div>
          ))
        )}
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-[80] flex items-end bg-black/45">
          <div className="w-full rounded-t-3xl bg-white p-5 space-y-3 max-h-[88vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-[16px] font-bold text-[#17181C]">{editingId ? "Edit Certificate" : "Add Certificate"}</h3>
              <button type="button" onClick={() => setModalOpen(false)}>
                <span className="material-symbols-outlined text-[22px] text-[#5C5852]">close</span>
              </button>
            </div>
            <label className="flex h-24 cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-[#D68B0E]/60 bg-[#FDFCF8]">
              {docData ? (
                <img src={docData} alt="Preview" className="h-full w-full object-contain p-1" />
              ) : (
                <>
                  <span className="material-symbols-outlined text-[24px] text-[#D68B0E]">upload_file</span>
                  <span className="text-[11.5px] font-semibold text-[#D68B0E]">Attach Certificate Image (Optional)</span>
                </>
              )}
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (file) setDocData(await fileToDataUrl(file));
                }}
              />
            </label>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Certificate Name (e.g. ISO 9001) *" className="h-11 w-full rounded-xl border border-[#E9DCCB] px-3 text-[13px] outline-none focus:border-[#D68B0E]" />
            <input value={issuer} onChange={(e) => setIssuer(e.target.value)} placeholder="Issuing Organization (e.g. Sedex)" className="h-11 w-full rounded-xl border border-[#E9DCCB] px-3 text-[13px] outline-none focus:border-[#D68B0E]" />
            <input value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Category (e.g. Quality Management)" className="h-11 w-full rounded-xl border border-[#E9DCCB] px-3 text-[13px] outline-none focus:border-[#D68B0E]" />
            <input value={number} onChange={(e) => setNumber(e.target.value)} placeholder="Certificate Number (Optional)" className="h-11 w-full rounded-xl border border-[#E9DCCB] px-3 text-[13px] outline-none focus:border-[#D68B0E]" />
            <button
              type="button"
              onClick={save}
              disabled={busy}
              className="flex min-h-[44px] w-full items-center justify-center rounded-xl bg-[#D68B0E] text-[14px] font-semibold text-white disabled:opacity-60"
            >
              {busy ? "Saving..." : editingId ? "Save Changes" : "Save Certificate"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 10. Reels & Viral Trends Panels                                            */
/* -------------------------------------------------------------------------- */
type SupplierReelItem = {
  id: string;
  title: string;
  videoUrl: string;
  durationSeconds: number;
  status: string;
  moderationNote?: string | null;
  impressionCount: number;
  viewCount: number;
  createdAt: string;
  organization?: { name: string; city?: string | null; country?: string | null };
  products?: { catalogItem: { id: string; name: string; imageUrl?: string | null } }[];
};

export function ReelsPanel({ onBack }: { onBack: () => void }) {
  const [reels, setReels] = useState<SupplierReelItem[]>([]);
  const [catalog, setCatalog] = useState<PublicCatalogItem[]>([]);
  const [title, setTitle] = useState("");
  const [selectedProducts, setSelectedProducts] = useState<string[]>([]);
  const [editingReel, setEditingReel] = useState<SupplierReelItem | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editProducts, setEditProducts] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [r, c] = await Promise.all([
        api.get<SupplierReelItem[]>("/supplier/reels"),
        api.get<PublicCatalogItem[]>("/catalog-items").catch(() => []),
      ]);
      setReels(Array.isArray(r) ? r : []);
      setCatalog(Array.isArray(c) ? c.filter((x) => x.isActive !== false) : []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to load your Reels.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const toggleProduct = (id: string, editing = false) => {
    const setter = editing ? setEditProducts : setSelectedProducts;
    setter((current) => current.includes(id)
      ? current.filter((value) => value !== id)
      : current.length < 20 ? [...current, id] : current);
  };

  const handleUploadVideo = async (file?: File | null) => {
    if (!file) return;
    if (!title.trim()) {
      setError("Enter a collection name before uploading a video.");
      return;
    }
    if (!file.type.startsWith("video/")) {
      setError("Please select an MP4, MOV or WEBM video.");
      return;
    }
    if (file.size > 30 * 1024 * 1024) {
      setError("Please select a video under 30 MB.");
      return;
    }
    setUploading(true);
    setError("");
    setSuccess("");
    try {
      const durationSeconds = await getVideoDurationSeconds(file);
      if (durationSeconds < 15 || durationSeconds > 60) {
        throw new Error("Video duration must be between 15 and 60 seconds.");
      }
      const dataUrl = await fileToDataUrl(file);
      const uploaded = await api.post<{ url: string; durationSeconds?: number | null }>("/upload", {
        filename: file.name || `supplier-reel-${Date.now()}.mp4`,
        data: dataUrl,
        label: "SUPPLIER_REEL",
      });
      const verifiedDuration = uploaded.durationSeconds ?? durationSeconds;
      if (verifiedDuration < 15 || verifiedDuration > 60) {
        throw new Error("The uploaded video must be between 15 and 60 seconds.");
      }
      await api.post("/supplier/reels", {
        title: title.trim(),
        videoUrl: uploaded.url.startsWith("/") ? resolveMediaUrl(uploaded.url) : uploaded.url,
        durationSeconds: verifiedDuration,
        productIds: selectedProducts,
      });
      setTitle("");
      setSelectedProducts([]);
      setSuccess("Reel submitted. It is now pending admin approval.");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to upload Reel.");
    } finally {
      setUploading(false);
    }
  };

  const openEdit = (reel: SupplierReelItem) => {
    setEditingReel(reel);
    setEditTitle(reel.title);
    setEditProducts((reel.products || []).map((item) => item.catalogItem.id));
    setError("");
  };

  const saveEdit = async () => {
    if (!editingReel || !editTitle.trim()) {
      setError("Collection name is required.");
      return;
    }
    setSavingEdit(true);
    setError("");
    try {
      await api.patch(`/supplier/reels/${encodeURIComponent(editingReel.id)}`, {
        title: editTitle.trim(),
        productIds: editProducts,
      });
      setEditingReel(null);
      setSuccess("Reel details updated and sent for admin review again.");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to update Reel.");
    } finally {
      setSavingEdit(false);
    }
  };

  const deleteReel = async (id: string) => {
    if (!window.confirm("Delete this Reel from your profile?")) return;
    setError("");
    try {
      await api.delete(`/supplier/reels/${encodeURIComponent(id)}`);
      setReels((prev) => prev.filter((reel) => reel.id !== id));
      setSuccess("Reel deleted.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to delete Reel.");
    }
  };

  const productPicker = (values: string[], editing = false) => (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <p className="text-[11px] font-extrabold uppercase tracking-wide text-[#5C5852]">Link Products (Optional)</p>
        <span className="text-[11px] font-bold text-[#8A8175]">{values.length}/20</span>
      </div>
      {catalog.length ? (
        <div className="max-h-36 overflow-y-auto rounded-xl border border-[#E9DCCB] bg-white p-2">
          {catalog.slice(0, 30).map((item) => {
            const checked = values.includes(item.id);
            return (
              <button key={item.id} type="button" onClick={() => toggleProduct(item.id, editing)} className="flex min-h-10 w-full items-center gap-2 border-b border-[#F3EDE5] py-1.5 text-left last:border-0">
                <span className={`material-symbols-outlined text-[19px] ${checked ? "text-[#D68B0E]" : "text-[#9A948C]"}`}>{checked ? "check_box" : "check_box_outline_blank"}</span>
                <span className="min-w-0 flex-1 truncate text-[12px] font-medium text-[#17181C]">{item.name}</span>
                <span className="text-[10px] text-[#8A8175]">{item.itemType}</span>
              </button>
            );
          })}
        </div>
      ) : (
        <p className="text-[12px] leading-5 text-[#77716A]">Add products to your catalog first, or upload a collection Reel without product links.</p>
      )}
      {catalog.length > 30 && <p className="text-[10px] text-[#8A8175]">Showing first 30 catalog products.</p>}
    </div>
  );

  return (
    <div className="fixed inset-0 z-[65] flex flex-col bg-[#F4F6FB] md:hidden">
      <PanelTopBar title="Factory Reels" onBack={onBack} />
      <div className="flex-1 overflow-y-auto px-4 py-5 pb-28 space-y-4">
        {error && <div className="rounded-xl border border-[#FECACA] bg-[#FFF1F0] p-3 text-[12px] text-[#B42318]">{error}</div>}
        {success && <div className="rounded-xl border border-[#B7E4CD] bg-[#EAF7F0] p-3 text-[12px] font-medium text-[#087443]">{success}</div>}

        <section className="space-y-2">
          <h1 className="text-[22px] font-extrabold leading-tight text-[#17181C]">Showcase Your Collections</h1>
          <p className="text-[14px] leading-[1.5] text-[#6E7682]">Upload a short collection video to feature your company on the buyer homepage.</p>
        </section>

        <section className="space-y-3 rounded-[22px] border border-[#E8DDEE] bg-[#FBF5FF] p-4">
          <div className="flex h-[54px] w-[54px] items-center justify-center rounded-2xl bg-[#F1E7FF] text-[#D68B0E]">
            <span className="material-symbols-outlined text-[29px]">video_call</span>
          </div>
          <h2 className="text-[19px] font-extrabold text-[#17181C]">Upload Reel</h2>
          <p className="text-[12.5px] leading-5 text-[#6E7682]">Direct video upload · 15–60 seconds · MP4, MOV or WEBM · Max 30 MB</p>
          <label className="block space-y-1.5">
            <span className="text-[11px] font-extrabold tracking-wide text-[#5C5852]">COLLECTION NAME</span>
            <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} placeholder="e.g. Banarasi Silk Collection" className="h-[50px] w-full rounded-2xl border border-[#DAD7DE] bg-white px-3 text-[14px] text-[#17181C] outline-none focus:border-[#D68B0E]" />
          </label>
          {productPicker(selectedProducts)}
          <label className={`flex min-h-[56px] w-full cursor-pointer items-center justify-center gap-2 rounded-2xl bg-[#D68B0E] px-3 text-center text-[14px] font-extrabold text-white shadow-sm ${uploading ? "pointer-events-none opacity-60" : ""}`}>
            <span className="material-symbols-outlined text-[21px]">{uploading ? "hourglass_top" : "cloud_upload"}</span>
            {uploading ? "Uploading Reel..." : "Choose Video & Upload"}
            <input type="file" accept="video/mp4,video/quicktime,video/webm" className="hidden" disabled={uploading} onChange={(e) => { const file = e.target.files?.[0]; void handleUploadVideo(file); e.currentTarget.value = ""; }} />
          </label>
        </section>

        <div className="flex items-center justify-between pt-1">
          <h2 className="text-[19px] font-extrabold text-[#17181C]">My Reels</h2>
          <span className="text-[12px] font-semibold text-[#737B86]">{reels.length} uploaded</span>
        </div>
        {loading ? (
          <div className="rounded-2xl border border-[#E5E7EB] bg-white py-10 text-center text-[13px] text-[#737B86]">Loading Reels...</div>
        ) : reels.length === 0 ? (
          <div className="rounded-2xl border border-[#E5E7EB] bg-white px-5 py-8 text-center">
            <span className="material-symbols-outlined text-[34px] text-[#A1A1AA]">movie</span>
            <p className="mt-2 text-[15px] font-extrabold text-[#17181C]">No Reels uploaded yet</p>
            <p className="mt-2 text-[12px] leading-5 text-[#777F89]">Your approved Reels will appear in Viral Trends on the buyer homepage.</p>
          </div>
        ) : reels.map((reel) => {
          const status = reel.status === "APPROVED"
            ? "bg-[#E8F6EF] text-[#008F55]"
            : reel.status === "REJECTED"
              ? "bg-[#FEE2E2] text-[#B42318]"
              : reel.status === "HIDDEN"
                ? "bg-[#F1F2F4] text-[#5C626B]"
                : "bg-[#FFF4DF] text-[#9A6108]";
          const label = reel.status === "APPROVED" ? "Approved" : reel.status === "REJECTED" ? "Rejected" : reel.status === "HIDDEN" ? "Hidden" : "Pending review";
          return (
            <article key={reel.id} className="flex items-center gap-3 rounded-2xl border border-[#E5E7EB] bg-white p-3">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#FFF4DF] text-[#D68B0E]"><span className="material-symbols-outlined text-[25px]">movie</span></div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-bold text-[#17181C]">{reel.title}</p>
                <p className="mt-1 text-[10.5px] text-[#777F89]">{reel.durationSeconds}s · {reel.impressionCount} impressions · {reel.viewCount} views</p>
                <span className={`mt-1 inline-flex rounded-full px-2 py-1 text-[9.5px] font-bold ${status}`}>{label}</span>
                {reel.moderationNote && <p className="mt-1 text-[10.5px] text-[#B42318]">{reel.moderationNote}</p>}
              </div>
              <button type="button" onClick={() => openEdit(reel)} aria-label="Edit reel" className="p-1 text-[#D68B0E]"><span className="material-symbols-outlined text-[20px]">edit</span></button>
              <button type="button" onClick={() => void deleteReel(reel.id)} aria-label="Delete reel" className="p-1 text-[#B42318]"><span className="material-symbols-outlined text-[20px]">delete</span></button>
            </article>
          );
        })}
      </div>

      {editingReel && (
        <div className="fixed inset-0 z-[80] flex items-end justify-center bg-black/45 p-0" role="dialog" aria-modal="true" aria-label="Edit Reel details">
          <div className="max-h-[88vh] w-full overflow-y-auto rounded-t-[24px] bg-white p-5 pb-8 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-[17px] font-extrabold text-[#17181C]">Edit Reel Details</h2>
              <button type="button" onClick={() => setEditingReel(null)} className="p-1 text-[#6E685F]" aria-label="Close edit dialog"><span className="material-symbols-outlined">close</span></button>
            </div>
            <label className="mb-4 block space-y-1.5">
              <span className="text-[11px] font-extrabold text-[#5C5852]">COLLECTION NAME</span>
              <input value={editTitle} onChange={(e) => setEditTitle(e.target.value)} maxLength={120} className="h-12 w-full rounded-xl border border-[#E9DCCB] px-3 text-[14px] outline-none focus:border-[#D68B0E]" />
            </label>
            {productPicker(editProducts, true)}
            <p className="my-3 text-[11px] text-[#77716A]">Saving changes sends the Reel back to admin review.</p>
            <button type="button" disabled={savingEdit} onClick={() => void saveEdit()} className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#D68B0E] text-[14px] font-bold text-white disabled:opacity-60">
              <span className="material-symbols-outlined">{savingEdit ? "hourglass_top" : "save"}</span>
              {savingEdit ? "Saving..." : "Save Changes"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export function ViralTrendsPanel({ onBack, onOpenReels }: { onBack: () => void; onOpenReels: () => void }) {
  const [myReels, setMyReels] = useState<SupplierReelItem[]>([]);
  const [trending, setTrending] = useState<SupplierReelItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [mine, feed] = await Promise.all([
        api.get<SupplierReelItem[]>("/supplier/reels"),
        api.get<{ items?: SupplierReelItem[] } | SupplierReelItem[]>("/reels/feed?limit=12").catch(() => ({ items: [] })),
      ]);
      setMyReels(Array.isArray(mine) ? mine : []);
      setTrending(Array.isArray(feed) ? feed : Array.isArray(feed?.items) ? feed.items : []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to load Viral Trends data.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const approvedCount = myReels.filter((reel) => reel.status === "APPROVED").length;
  const totalViews = myReels.reduce((sum, reel) => sum + Number(reel.viewCount || 0), 0);
  const totalImpressions = myReels.reduce((sum, reel) => sum + Number(reel.impressionCount || 0), 0);

  return (
    <div className="fixed inset-0 z-[65] flex flex-col bg-[#F4F6FB] md:hidden">
      <PanelTopBar title="Viral Trends" onBack={onBack} />
      <div className="flex-1 overflow-y-auto px-4 py-4 pb-24 space-y-4">
        <div className="flex items-center gap-3 rounded-[22px] border border-[#E5E7EB] bg-white p-4">
          <div className="flex h-[72px] w-[72px] shrink-0 items-center justify-center rounded-2xl bg-[#FFF4DF] text-[#D68B0E]">
            <span className="material-symbols-outlined text-[36px]">trending_up</span>
          </div>
          <div className="min-w-0">
            <h2 className="text-[17px] font-extrabold leading-tight text-[#17181C]">Viral Trends Performance</h2>
            <p className="mt-1 text-[12.5px] leading-[1.5] text-[#6E685F]">Approved Supplier Reels appear in Viral Trends on the Buyer Marketplace.</p>
          </div>
        </div>

        {error && (
          <div className="rounded-xl border border-[#FECACA] bg-white p-3 text-[12px] text-[#B42318]">
            <p>{error}</p>
            <button type="button" onClick={() => void load()} className="mt-2 font-bold text-[#D68B0E]">Try Again</button>
          </div>
        )}

        <div className="grid grid-cols-3 gap-2.5">
          <div className="rounded-2xl border border-[#E5E7EB] bg-white px-2 py-4 text-center">
            <p className="text-[20px] font-extrabold text-[#D68B0E] tabular-nums">{loading ? "—" : `${approvedCount}/${myReels.length}`}</p>
            <p className="mt-1 text-[11.5px] font-semibold text-[#6E685F]">Live Reels</p>
          </div>
          <div className="rounded-2xl border border-[#E5E7EB] bg-white px-2 py-4 text-center">
            <p className="text-[20px] font-extrabold text-[#D68B0E] tabular-nums">{loading ? "—" : totalViews.toLocaleString("en-IN")}</p>
            <p className="mt-1 text-[11.5px] font-semibold text-[#6E685F]">Total Views</p>
          </div>
          <div className="rounded-2xl border border-[#E5E7EB] bg-white px-2 py-4 text-center">
            <p className="text-[20px] font-extrabold text-[#D68B0E] tabular-nums">{loading ? "—" : totalImpressions.toLocaleString("en-IN")}</p>
            <p className="mt-1 text-[11.5px] font-semibold text-[#6E685F]">Impressions</p>
          </div>
        </div>

        <button type="button" onClick={onOpenReels} className="flex min-h-[58px] w-full items-center justify-center gap-2 rounded-2xl bg-[#D68B0E] px-4 text-[15px] font-bold text-white shadow-sm active:opacity-90">
          <span className="material-symbols-outlined text-[21px]">video_call</span>
          Upload &amp; Manage Your Reels
        </button>

        <section className="space-y-3">
          <h3 className="text-[16px] font-extrabold text-[#17181C]">Your Reels in Viral Trends</h3>
          {loading ? (
            <div className="rounded-2xl border border-[#E5E7EB] bg-white py-10 text-center text-[13px] text-[#858B95]">Loading your Reels...</div>
          ) : myReels.length === 0 ? (
            <div className="rounded-2xl border border-[#E5E7EB] bg-white px-4 py-8 text-center">
              <span className="material-symbols-outlined text-[34px] text-[#A1A1AA]">movie</span>
              <p className="mt-2 text-[14px] font-bold text-[#17181C]">No Reels submitted yet</p>
              <p className="mt-2 text-[12.5px] leading-[1.5] text-[#858B95]">Upload a 15–60s video showcasing your garment or fabric collections to feature in Viral Trends.</p>
            </div>
          ) : (
            myReels.map((reel) => {
              const status = reel.status === "APPROVED"
                ? { label: "Live in Viral Trends", classes: "bg-[#E8F6EF] text-[#008F55]" }
                : reel.status === "REJECTED"
                  ? { label: "Rejected", classes: "bg-[#FEE2E2] text-[#B42318]" }
                  : reel.status === "HIDDEN"
                    ? { label: "Hidden", classes: "bg-[#F3F4F6] text-[#52525B]" }
                    : { label: "Pending Review", classes: "bg-[#FFF4DF] text-[#9A6108]" };
              return (
                <div key={reel.id} className="rounded-2xl border border-[#E5E7EB] bg-white p-3.5">
                  <div className="flex items-center gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#FFF4DF] text-[#D68B0E]">
                      <span className="material-symbols-outlined text-[23px]">play_circle</span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13.5px] font-bold text-[#17181C]">{reel.title}</p>
                      <p className="mt-1 text-[11px] text-[#858B95]">{reel.durationSeconds}s · {Number(reel.viewCount || 0).toLocaleString("en-IN")} views · {Number(reel.impressionCount || 0).toLocaleString("en-IN")} impressions</p>
                    </div>
                    <span className={`shrink-0 rounded-full px-2 py-1 text-[9.5px] font-bold ${status.classes}`}>{status.label}</span>
                  </div>
                  {reel.moderationNote && <p className="mt-2 rounded-lg bg-[#FFFAF2] p-2 text-[11px] text-[#6E685F]">{reel.moderationNote}</p>}
                </div>
              );
            })
          )}
        </section>

        <section className="space-y-3">
          <h3 className="text-[16px] font-extrabold text-[#17181C]">Featured Marketplace Viral Trends</h3>
          {loading ? (
            <div className="rounded-2xl border border-[#E5E7EB] bg-white py-8 text-center text-[13px] text-[#858B95]">Loading marketplace trends...</div>
          ) : trending.length === 0 ? (
            <div className="rounded-2xl border border-[#E5E7EB] bg-white p-6 text-center text-[12.5px] text-[#858B95]">No active public Viral Trends reels available yet.</div>
          ) : (
            trending.map((reel) => {
              const preview = reel.products?.[0]?.catalogItem?.imageUrl;
              return (
                <button key={reel.id} type="button" onClick={() => {
                  if (reel.videoUrl) window.open(resolveMediaUrl(reel.videoUrl), "_blank", "noopener,noreferrer");
                }} className="flex w-full items-center gap-3 rounded-2xl border border-[#E5E7EB] bg-white p-3.5 text-left">
                  {preview ? (
                    <img src={resolveMediaUrl(preview)} alt="" className="h-[66px] w-[66px] shrink-0 rounded-xl bg-[#FFF4DF] object-cover" />
                  ) : (
                    <span className="material-symbols-outlined flex h-[66px] w-[66px] shrink-0 items-center justify-center rounded-xl bg-[#FFF4DF] text-[27px] text-[#D68B0E]">local_fire_department</span>
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] font-bold text-[#17181C]">{reel.title}</span>
                    <span className="mt-1 block truncate text-[12px] text-[#858B95]">{reel.organization?.name || "Verified Supplier"}{reel.organization?.city ? ` · ${reel.organization.city}` : ""}</span>
                    <span className="mt-1 block text-[11.5px] font-semibold text-[#9A6108]">{Number(reel.viewCount || 0).toLocaleString("en-IN")} views · {reel.products?.length || 0} linked products</span>
                  </span>
                  <span className="material-symbols-outlined shrink-0 text-[20px] text-[#D68B0E]">open_in_new</span>
                </button>
              );
            })
          )}
        </section>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 11. Trendy Collection Panel                                                */
/* -------------------------------------------------------------------------- */
type TrendyCol = {
  id: string;
  imageUrl: string;
  images?: string[] | null;
  imageNames?: string[] | null;
  productLinks?: { imageUrl: string; productId: string }[] | null;
  isActive: boolean;
  status: string;
  moderationNote?: string | null;
};

export function TrendyCollectionPanel({
  organizationId,
  onBack,
}: {
  organizationId: string;
  onBack: () => void;
}) {
  const [collection, setCollection] = useState<TrendyCol | null>(null);
  const [catalog, setCatalog] = useState<PublicCatalogItem[]>([]);
  const [photos, setPhotos] = useState<string[]>([]);
  const [imageNames, setImageNames] = useState<string[]>([]);
  const [links, setLinks] = useState<{ imageUrl: string; productId: string }[]>([]);
  const [productPickerIndex, setProductPickerIndex] = useState<number | null>(null);
  const [isActive, setIsActive] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [col, cat] = await Promise.all([
        api.get<TrendyCol | null>("/trendy-collections/mine").catch(() => null),
        api.get<PublicCatalogItem[]>(`/catalog-items?organizationId=${encodeURIComponent(organizationId)}`).catch(() => []),
      ]);
      setCollection(col);
      const imgs = col?.images?.length ? col.images.slice(0, 3) : col?.imageUrl ? [col.imageUrl] : [];
      setPhotos(imgs);
      setImageNames(imgs.map((_, i) => String(col?.imageNames?.[i] || `Collection ${i + 1}`)));
      setLinks(Array.isArray(col?.productLinks) ? col.productLinks : []);
      setIsActive(!!col?.isActive);
      setCatalog(Array.isArray(cat) ? cat.filter((p) => p.isActive !== false && p.moderationStatus === "APPROVED") : []);
    } finally {
      setLoading(false);
    }
  }, [organizationId]);

  useEffect(() => {
    void load();
  }, [load]);

  const addPhoto = async (file?: File | null) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setMsg({ type: "err", text: "Please choose a JPG, PNG or WebP image." });
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setMsg({ type: "err", text: "Image must be 5 MB or smaller." });
      return;
    }
    if (photos.length >= 3) {
      setMsg({ type: "err", text: "Maximum 3 images are allowed." });
      return;
    }
    try {
      const dataUrl = await fileToDataUrl(file);
      setPhotos((prev) => [...prev, dataUrl].slice(0, 3));
      setImageNames((prev) => [...prev, `Collection ${prev.length + 1}`].slice(0, 3));
      setMsg(null);
    } catch {
      setMsg({ type: "err", text: "Unable to read this image. Please try another file." });
    }
  };

  const replacePhoto = async (index: number, file?: File | null) => {
    if (!file) return;
    if (!file.type.startsWith("image/") || file.size > 5 * 1024 * 1024) {
      setMsg({ type: "err", text: "Choose a JPG, PNG or WebP image up to 5 MB." });
      return;
    }
    try {
      const dataUrl = await fileToDataUrl(file);
      const oldPhoto = photos[index];
      setPhotos((prev) => prev.map((photo, i) => i === index ? dataUrl : photo));
      setLinks((prev) => prev.filter((link) => link.imageUrl !== oldPhoto));
      setMsg(null);
    } catch {
      setMsg({ type: "err", text: "Unable to read this image. Please try another file." });
    }
  };

  const togglePublish = async (value: boolean) => {
    if (!collection || collection.status !== "APPROVED") {
      setMsg({ type: "err", text: "Your collection can be published after admin approval." });
      return;
    }
    const persistedImages = collection.images?.length ? collection.images.slice(0, 3) : [collection.imageUrl];
    const persistedLinks = persistedImages.map((image, index) => ({
      imageUrl: image,
      productId: links.find((link) => link.imageUrl === photos[index])?.productId
        || collection.productLinks?.find((link) => link.imageUrl === image)?.productId || "",
    })).filter((link) => link.productId);
    if (persistedLinks.length !== persistedImages.length) {
      setMsg({ type: "err", text: "Link an approved product to every image before publishing." });
      return;
    }
    setSaving(true);
    setMsg(null);
    try {
      const saved = await api.put<TrendyCol>("/trendy-collections/mine", {
        imageUrl: persistedImages[0],
        images: persistedImages,
        imageNames: persistedImages.map((_, index) => (collection.imageNames?.[index] || imageNames[index] || "").trim()),
        productLinks: persistedLinks,
        isActive: value,
      });
      setCollection(saved);
      setIsActive(!!saved.isActive);
      setMsg({ type: "ok", text: value ? "Collection published on buyer home." : "Collection hidden from buyer home." });
    } catch (e) {
      setMsg({ type: "err", text: e instanceof Error ? e.message : "Unable to update publish status." });
    } finally {
      setSaving(false);
    }
  };

  const save = async () => {
    setMsg(null);
    if (!photos.length) {
      if (!collection) return setMsg({ type: "err", text: "Add at least 1 collection photo first." });
      setSaving(true);
      try {
        await api.delete("/trendy-collections/mine");
        setCollection(null);
        setMsg({ type: "ok", text: "Collection removed." });
      } catch (e) {
        setMsg({ type: "err", text: e instanceof Error ? e.message : "Failed to remove collection." });
      } finally {
        setSaving(false);
      }
      return;
    }
    if (imageNames.some((n) => n.trim().length < 3 || n.trim().length > 25)) {
      return setMsg({ type: "err", text: "Each collection photo needs a name between 3 and 25 characters." });
    }
    if (photos.some((p) => !links.some((l) => l.imageUrl === p && l.productId))) {
      return setMsg({ type: "err", text: "Link an approved catalog product to every collection photo." });
    }
    const selectedProductIds = photos.map((photo) => links.find((link) => link.imageUrl === photo)?.productId || "");
    if (new Set(selectedProductIds).size !== selectedProductIds.length) {
      return setMsg({ type: "err", text: "Each collection image must be linked to a different product." });
    }
    setSaving(true);
    try {
      const uploadedUrls: string[] = [];
      for (let i = 0; i < photos.length; i += 1) {
        const raw = photos[i];
        if (!raw.startsWith("data:")) {
          uploadedUrls.push(raw);
        } else {
          const up = await api.post<{ url: string }>("/upload", {
            filename: `trendy-${Date.now()}-${i + 1}.jpg`,
            data: raw,
            label: "TRENDY_COLLECTION",
          });
          uploadedUrls.push(up.url);
        }
      }
      const mappedLinks = uploadedUrls.map((url, idx) => ({
        imageUrl: url,
        productId: links.find((l) => l.imageUrl === photos[idx])?.productId || "",
      }));
      await api.put("/trendy-collections/mine", {
        imageUrl: uploadedUrls[0],
        images: uploadedUrls,
        imageNames: imageNames.map((n) => n.trim()),
        productLinks: mappedLinks,
        isActive: collection?.isActive ?? false,
      });
      setMsg({ type: "ok", text: "Trendy Collection saved and submitted for review." });
      await load();
    } catch (e) {
      setMsg({ type: "err", text: e instanceof Error ? e.message : "Unable to save collection." });
    } finally {
      setSaving(false);
    }
  };

  const statusLabel = collection?.status === "APPROVED" ? "Approved"
    : collection?.status === "REJECTED" ? "Rejected"
    : collection?.status === "HIDDEN" ? "Hidden by admin"
    : collection ? "Pending admin review" : "Not submitted";
  const statusTone = collection?.status === "APPROVED" ? "text-[#008F55]"
    : collection?.status === "REJECTED" || collection?.status === "HIDDEN" ? "text-[#B42318]" : "text-[#9A6708]";

  return (
    <div className="fixed inset-0 z-[65] flex flex-col bg-[#F4F6FB] md:hidden">
      <PanelTopBar title="Trendy Collection" onBack={onBack} />
      <div className="flex-1 overflow-y-auto px-4 py-4 pb-24 space-y-3">
        {msg && (
          <div className={`rounded-xl border p-3 text-[12px] font-medium ${
            msg.type === "ok" ? "border-[#A7F3D0] bg-[#E6F4EE] text-[#008F55]" : "border-[#FECACA] bg-[#FEE2E2] text-[#B91C1C]"
          }`}>{msg.text}</div>
        )}

        {loading ? (
          <div className="py-12 text-center text-[13px] text-[#6E685F]">Loading collection...</div>
        ) : (
          <div className="rounded-[22px] border border-[#E3E5EA] bg-white p-3.5 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[15px] font-bold text-[#17181C]">Collection Gallery</h3>
              <span className="text-[11px] text-[#858B95]">{photos.length}/3 images</span>
            </div>
            <div className="rounded-xl border border-[#F8E0C8] bg-[#FFFAF2] px-3 py-2.5">
              <p className="text-[11.5px] font-bold text-[#9A6108]">Image upload guide</p>
              <p className="mt-1 text-[11px] leading-[1.5] text-[#6E685F]">Recommended: 1200 × 1500 px (4:5 portrait) • JPG, PNG or WebP • Maximum 5 MB per image.</p>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {photos.map((photo, idx) => {
                const linked = links.find((link) => link.imageUrl === photo)?.productId || "";
                return (
                  <div key={`${photo.slice(0, 24)}-${idx}`} className={`relative aspect-[4/5] overflow-hidden rounded-2xl border-2 bg-[#F8F7FB] ${idx === 0 ? "border-[#D68B0E]" : "border-[#E9DCCB]"}`}>
                    <img src={resolveMediaUrl(photo)} alt={imageNames[idx] || `Collection ${idx + 1}`} className="h-full w-full object-cover" />
                    <span className="absolute left-2 top-2 flex h-7 w-7 items-center justify-center rounded-full bg-black/70 text-[12px] font-bold text-white">{idx + 1}</span>
                    {idx === 0 && <span className="absolute left-10 top-2 rounded-full bg-[#D68B0E] px-2 py-1 text-[9px] font-bold text-white">★ Front · Cover</span>}
                    <button type="button" onClick={() => {
                      setPhotos((prev) => prev.filter((_, i) => i !== idx));
                      setImageNames((prev) => prev.filter((_, i) => i !== idx));
                      setLinks((prev) => prev.filter((link) => link.imageUrl !== photo));
                    }} disabled={saving} aria-label="Remove image" className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full bg-[#B42358] text-white shadow">
                      <span className="material-symbols-outlined text-[16px]">close</span>
                    </button>
                    <div className="absolute inset-x-2 bottom-2 space-y-1.5">
                      <input value={imageNames[idx] || ""} onChange={(e) => setImageNames((prev) => prev.map((value, i) => i === idx ? e.target.value : value))} maxLength={25} placeholder="Image name (3–25 chars)" className="h-9 w-full rounded-lg border border-[#E9DCCB] bg-white px-2 text-[11px] font-semibold text-[#17181C] outline-none focus:border-[#D68B0E]" />
                      <button type="button" onClick={() => setProductPickerIndex(idx)} disabled={saving} className="flex h-9 w-full items-center justify-center gap-1 rounded-lg bg-[#D68B0E] px-1.5 text-[11px] font-bold text-white">
                        <span className="material-symbols-outlined text-[14px]">link</span>
                        <span className="truncate">{catalog.find((product) => product.id === linked)?.name || "Link Product"}</span>
                      </button>
                      <label className="flex h-8 cursor-pointer items-center justify-center gap-1 rounded-lg bg-[#17181C]/90 text-[10.5px] font-semibold text-white">
                        <span className="material-symbols-outlined text-[13px]">refresh</span> Replace
                        <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" disabled={saving} onChange={(e) => { void replacePhoto(idx, e.target.files?.[0]); e.currentTarget.value = ""; }} />
                      </label>
                    </div>
                  </div>
                );
              })}
              {photos.length < 3 && (
                <label className="flex aspect-[4/5] cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[#D68B0E] bg-[#FFFCF7] text-center text-[#D68B0E]">
                  <span className="material-symbols-outlined text-[34px]">add_circle</span>
                  <span className="text-[13px] font-bold">Add Images</span>
                  <span className="text-[11px] text-[#858B95]">Up to {3 - photos.length} more</span>
                  <input type="file" accept="image/jpeg,image/png,image/webp" multiple className="hidden" disabled={saving} onChange={(e) => {
                    const files = Array.from(e.target.files || []);
                    files.slice(0, 3 - photos.length).forEach((file) => void addPhoto(file));
                    e.currentTarget.value = "";
                  }} />
                </label>
              )}
            </div>

            {collection && (
              <div className="flex items-center justify-between gap-3 rounded-xl border border-[#E5E7EB] bg-[#FAFAFC] p-3">
                <div className="min-w-0">
                  <p className="text-[13px] font-bold text-[#17181C]">Admin review status</p>
                  <p className={`mt-1 text-[12px] font-bold ${statusTone}`}>{statusLabel}</p>
                  {collection.moderationNote && <p className="mt-1 text-[11px] text-[#6E685F]">{collection.moderationNote}</p>}
                </div>
                <span className={`material-symbols-outlined text-[29px] ${collection.status === "APPROVED" ? "text-[#008F55]" : "text-[#9A6708]"}`}>
                  {collection.status === "APPROVED" ? "verified" : "pending"}
                </span>
              </div>
            )}

            <div className="flex items-center justify-between gap-3 border-t border-[#ECEEF1] pt-3">
              <div className="min-w-0">
                <p className="text-[13px] font-bold text-[#17181C]">Publish collection</p>
                <p className="mt-1 text-[11px] leading-[1.45] text-[#858B95]">{collection?.status === "APPROVED" ? "Show or hide your approved collection on the buyer home page." : "Available after admin approval."}</p>
              </div>
              <button type="button" role="switch" aria-checked={isActive} onClick={() => void togglePublish(!isActive)} disabled={saving || collection?.status !== "APPROVED"} className={`relative h-7 w-12 shrink-0 rounded-full transition ${isActive ? "bg-[#D68B0E]" : "bg-[#D1D5DB]"} disabled:opacity-50`}>
                <span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all ${isActive ? "left-6" : "left-1"}`} />
              </button>
            </div>

            <button type="button" onClick={() => void save()} disabled={saving} className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#D68B0E] text-[14px] font-bold text-white shadow-sm disabled:opacity-60">
              <span className="material-symbols-outlined text-[19px]">{saving ? "hourglass_top" : "cloud_upload"}</span>
              {saving ? "Saving..." : !photos.length && collection ? "Remove Collection" : "Save Gallery"}
            </button>
          </div>
        )}

        <p className="px-3 text-center text-[11px] leading-[1.55] text-[#858B95]">Maximum 3 images per supplier. New or edited galleries require admin approval before appearing publicly.</p>
      </div>

      {productPickerIndex !== null && (
        <div className="fixed inset-0 z-[90] flex items-end bg-black/45" onClick={() => setProductPickerIndex(null)}>
          <div className="max-h-[75vh] w-full rounded-t-3xl bg-white p-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="text-[15px] font-bold text-[#17181C]">Link an Existing Product</h3>
              <button type="button" onClick={() => setProductPickerIndex(null)} aria-label="Close product picker"><span className="material-symbols-outlined text-[22px]">close</span></button>
            </div>
            <p className="py-2 text-[11.5px] text-[#6E685F]">Choose a different approved product for this collection image.</p>
            <div className="overflow-y-auto">
              {catalog.filter((product) => !links.some((link) => link.productId === product.id && link.imageUrl !== photos[productPickerIndex])).map((product) => (
                <button key={product.id} type="button" onClick={() => {
                  const photo = photos[productPickerIndex];
                  setLinks((prev) => [...prev.filter((link) => link.imageUrl !== photo && link.productId !== product.id), { imageUrl: photo, productId: product.id }]);
                  setProductPickerIndex(null);
                }} className="flex min-h-[62px] w-full items-center gap-3 border-b border-[#F1F1F1] py-2 text-left">
                  {product.imageUrl ? <img src={resolveMediaUrl(product.imageUrl)} alt="" className="h-11 w-11 rounded-lg object-cover" /> : <span className="material-symbols-outlined flex h-11 w-11 items-center justify-center rounded-lg bg-[#FFFAF2] text-[#D68B0E]">inventory_2</span>}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[12.5px] font-bold text-[#17181C]">{product.name}</span>
                    <span className="block text-[10.5px] text-[#6E685F]">{product.category?.name || product.itemType || "Catalog product"}</span>
                  </span>
                  <span className="material-symbols-outlined text-[#9CA3AF]">chevron_right</span>
                </button>
              ))}
              {!catalog.length && <p className="py-8 text-center text-[12px] text-[#6E685F]">No approved products found. Add and get a product approved in Product & Portfolio first.</p>}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
