"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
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

export type SupplierPanelKey =
  | "company-information"
  | "factory-settings"
  | "photos"
  | "reels"
  | "certifications"
  | "trendy-collection"
  | "viral-trends"
  | "business-categories"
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
    <div className="sticky top-0 z-20 flex h-[54px] items-center justify-between border-b border-[#E9DCCB] bg-white px-4">
      <div className="flex items-center gap-2.5 min-w-0">
        <button
          type="button"
          onClick={onBack}
          aria-label="Go back"
          className="flex h-10 w-10 items-center justify-center rounded-xl text-[#17181C] active:bg-[#FDFCF8]"
        >
          <span className="material-symbols-outlined text-[21px]">arrow_back</span>
        </button>
        <span className="truncate text-[17px] font-bold text-[#17181C]">{title}</span>
      </div>
      <Link href="/dashboard" className="text-[15px] font-extrabold tracking-tight select-none">
        <span className="text-[#17181C]">STITCH</span>
        <span className="text-[#D68B0E]">GRID</span>
      </Link>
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
              <button
                key={item.id}
                type="button"
                onClick={() => unread && void onMarkRead(item.id)}
                className={`w-full rounded-2xl border p-3.5 text-left transition ${
                  unread ? "border-[#D68B0E]/45 bg-[#FDF6EA]" : "border-[#E9DCCB] bg-white"
                }`}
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
  const [capacity, setCapacity] = useState(
    profile?.supplierProfile?.productionCapacity ? String(profile.supplierProfile.productionCapacity) : ""
  );
  const [moq, setMoq] = useState(profile?.supplierProfile?.moq ? String(profile.supplierProfile.moq) : "");
  const [leadTime, setLeadTime] = useState(
    profile?.supplierProfile?.leadTimeDays ? String(profile.supplierProfile.leadTimeDays) : ""
  );
  const [categories, setCategories] = useState(
    (profile?.supplierProfile?.categories || []).join(", ")
  );
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  useEffect(() => {
    if (!profile?.supplierProfile) return;
    setCapacity(profile.supplierProfile.productionCapacity ? String(profile.supplierProfile.productionCapacity) : "");
    setMoq(profile.supplierProfile.moq ? String(profile.supplierProfile.moq) : "");
    setLeadTime(profile.supplierProfile.leadTimeDays ? String(profile.supplierProfile.leadTimeDays) : "");
    setCategories((profile.supplierProfile.categories || []).join(", "));
  }, [profile]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    try {
      await api.put("/organization-profile", {
        organizationId,
        productionCapacity: Number(capacity) || 0,
        moq: Number(moq) || 0,
        leadTimeDays: Number(leadTime) || 0,
        categories: categories
          .split(",")
          .map((c) => c.trim())
          .filter(Boolean),
      });
      setMsg({ type: "ok", text: "Factory capabilities saved successfully." });
      await onSaved();
    } catch (err) {
      setMsg({ type: "err", text: err instanceof Error ? err.message : "Failed to save factory settings." });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[65] flex flex-col bg-[#FDFCF8] md:hidden">
      <PanelTopBar title="Factory Settings" onBack={onBack} />
      <form onSubmit={handleSave} className="flex-1 overflow-y-auto px-4 py-4 pb-24 space-y-3">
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
        <div className="rounded-2xl border border-[#E9DCCB] bg-white p-4 space-y-3">
          <h3 className="text-[14px] font-semibold text-[#17181C]">Production & MOQ Capabilities</h3>
          <div>
            <label className="block text-[11px] font-semibold uppercase text-[#5C5852]">Monthly Production Capacity (Units)</label>
            <input type="number" min={0} value={capacity} onChange={(e) => setCapacity(e.target.value)} placeholder="e.g. 50000" className="mt-1 h-11 w-full rounded-xl border border-[#E9DCCB] px-3 text-[13px] outline-none focus:border-[#D68B0E]" />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-semibold uppercase text-[#5C5852]">Default MOQ (pcs)</label>
              <input type="number" min={0} value={moq} onChange={(e) => setMoq(e.target.value)} placeholder="e.g. 200" className="mt-1 h-11 w-full rounded-xl border border-[#E9DCCB] px-3 text-[13px] outline-none focus:border-[#D68B0E]" />
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase text-[#5C5852]">Lead Time (Days)</label>
              <input type="number" min={0} value={leadTime} onChange={(e) => setLeadTime(e.target.value)} placeholder="e.g. 21" className="mt-1 h-11 w-full rounded-xl border border-[#E9DCCB] px-3 text-[13px] outline-none focus:border-[#D68B0E]" />
            </div>
          </div>
          <div>
            <label className="block text-[11px] font-semibold uppercase text-[#5C5852]">Specialized Product Lines (Comma-separated)</label>
            <input value={categories} onChange={(e) => setCategories(e.target.value)} placeholder="e.g. Knitwear, Fleece Hoodies, Woven Shirts" className="mt-1 h-11 w-full rounded-xl border border-[#E9DCCB] px-3 text-[13px] outline-none focus:border-[#D68B0E]" />
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="flex min-h-[46px] w-full items-center justify-center rounded-xl bg-[#D68B0E] text-[14px] font-semibold text-white disabled:opacity-60"
        >
          {saving ? "Saving..." : "Save Factory Settings"}
        </button>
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
    <div className="fixed inset-0 z-[65] flex flex-col bg-[#FDFCF8] md:hidden">
      <PanelTopBar title="Certifications" onBack={onBack} />
      <div className="flex-1 overflow-y-auto px-4 py-4 pb-24 space-y-3">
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
          className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl bg-[#D68B0E] text-[13.5px] font-semibold text-white"
        >
          <span className="material-symbols-outlined text-[18px]">add</span>
          Add Certificate
        </button>

        {error && <div className="rounded-xl border border-[#FECACA] bg-[#FEE2E2] p-3 text-[12px] text-[#B91C1C]">{error}</div>}

        {loading ? (
          <div className="py-10 text-center text-[13px] text-[#6E685F]">Loading certifications...</div>
        ) : items.length === 0 ? (
          <div className="rounded-2xl border border-[#E9DCCB] bg-white p-6 text-center text-[13px] text-[#6E685F]">
            No certificates added yet. Upload ISO, OEKO-TEX, GOTS or Sedex credentials.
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
  organization?: { name: string; city?: string | null };
  products?: { catalogItem: { id: string; name: string } }[];
};

export function ReelsPanel({ onBack }: { onBack: () => void }) {
  const [reels, setReels] = useState<SupplierReelItem[]>([]);
  const [catalog, setCatalog] = useState<PublicCatalogItem[]>([]);
  const [title, setTitle] = useState("");
  const [selectedProducts, setSelectedProducts] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [r, c] = await Promise.all([
        api.get<SupplierReelItem[]>("/supplier/reels"),
        api.get<PublicCatalogItem[]>("/catalog-items").catch(() => []),
      ]);
      setReels(Array.isArray(r) ? r : []);
      setCatalog(Array.isArray(c) ? c.filter((x) => x.isActive !== false) : []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to load Reels.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleUploadVideo = async (file?: File | null) => {
    if (!file) return;
    if (!title.trim()) {
      setError("Enter a collection name before uploading a video.");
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
      if (durationSeconds && (durationSeconds < 15 || durationSeconds > 60)) {
        throw new Error("Video duration must be between 15 and 60 seconds.");
      }
      const dataUrl = await fileToDataUrl(file);
      const uploaded = await api.post<{ url: string; durationSeconds?: number | null }>("/upload", {
        filename: file.name || `supplier-reel-${Date.now()}.mp4`,
        data: dataUrl,
        label: "SUPPLIER_REEL",
      });
      await api.post("/supplier/reels", {
        title: title.trim(),
        videoUrl: uploaded.url.startsWith("/") ? resolveMediaUrl(uploaded.url) : uploaded.url,
        durationSeconds: uploaded.durationSeconds ?? (durationSeconds || 20),
        productIds: selectedProducts,
      });
      setTitle("");
      setSelectedProducts([]);
      setSuccess("Reel submitted and queued for admin review.");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to upload Reel.");
    } finally {
      setUploading(false);
    }
  };

  const deleteReel = async (id: string) => {
    if (!window.confirm("Delete this Reel from your profile?")) return;
    try {
      await api.delete(`/supplier/reels/${encodeURIComponent(id)}`);
      setReels((prev) => prev.filter((r) => r.id !== id));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to delete Reel.");
    }
  };

  return (
    <div className="fixed inset-0 z-[65] flex flex-col bg-[#FDFCF8] md:hidden">
      <PanelTopBar title="Factory Reels" onBack={onBack} />
      <div className="flex-1 overflow-y-auto px-4 py-4 pb-24 space-y-3">
        {error && <div className="rounded-xl border border-[#FECACA] bg-[#FEE2E2] p-3 text-[12px] text-[#B91C1C]">{error}</div>}
        {success && <div className="rounded-xl border border-[#A7F3D0] bg-[#E6F4EE] p-3 text-[12px] text-[#008F55]">{success}</div>}

        <div className="rounded-2xl border border-[#F8E0C8] bg-white p-4 space-y-3">
          <h3 className="text-[14px] font-bold text-[#17181C]">Upload Collection Reel</h3>
          <p className="text-[11.5px] text-[#5C5852]">15–60 seconds • MP4, MOV or WEBM • Max 30 MB</p>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Collection Name (e.g. Summer Linen Drops)"
            className="h-11 w-full rounded-xl border border-[#E9DCCB] px-3 text-[13px] outline-none focus:border-[#D68B0E]"
          />
          {catalog.length > 0 && (
            <div className="max-h-28 overflow-y-auto rounded-xl border border-[#E9DCCB] p-2 space-y-1">
              <p className="text-[10.5px] font-semibold uppercase text-[#6E685F]">Link Products (Optional)</p>
              {catalog.slice(0, 15).map((item) => {
                const checked = selectedProducts.includes(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() =>
                      setSelectedProducts((prev) =>
                        prev.includes(item.id) ? prev.filter((id) => id !== item.id) : [...prev, item.id].slice(0, 20)
                      )
                    }
                    className="flex w-full items-center gap-2 py-1 text-left text-[12px]"
                  >
                    <span className={`material-symbols-outlined text-[18px] ${checked ? "text-[#D68B0E]" : "text-[#8F877D]"}`}>
                      {checked ? "check_box" : "check_box_outline_blank"}
                    </span>
                    <span className="truncate text-[#17181C]">{item.name}</span>
                  </button>
                );
              })}
            </div>
          )}
          <label className="flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#D68B0E] text-[13.5px] font-semibold text-white">
            <span className="material-symbols-outlined text-[18px]">video_call</span>
            {uploading ? "Uploading Reel..." : "Choose Video & Upload"}
            <input type="file" accept="video/*" className="hidden" disabled={uploading} onChange={(e) => void handleUploadVideo(e.target.files?.[0])} />
          </label>
        </div>

        <h3 className="text-[14px] font-bold text-[#17181C]">My Reels ({reels.length})</h3>
        {loading ? (
          <div className="py-8 text-center text-[13px] text-[#6E685F]">Loading Reels...</div>
        ) : reels.length === 0 ? (
          <div className="rounded-2xl border border-[#E9DCCB] bg-white p-6 text-center text-[13px] text-[#6E685F]">
            No Reels uploaded yet.
          </div>
        ) : (
          reels.map((reel) => (
            <div key={reel.id} className="flex items-center gap-3 rounded-2xl border border-[#E9DCCB] bg-white p-3">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#FDF6EA] text-[#D68B0E]">
                <span className="material-symbols-outlined text-[24px]">smart_display</span>
              </div>
              <div className="flex-1 min-w-0">
                <p className="truncate text-[13.5px] font-semibold text-[#17181C]">{reel.title}</p>
                <p className="text-[11px] text-[#6E685F]">
                  {reel.durationSeconds}s • {reel.viewCount} views • {reel.status}
                </p>
              </div>
              <button type="button" onClick={() => void deleteReel(reel.id)} className="text-[#B91C1C] p-1">
                <span className="material-symbols-outlined text-[19px]">delete</span>
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

export function ViralTrendsPanel({ onBack, onOpenReels }: { onBack: () => void; onOpenReels: () => void }) {
  const [myReels, setMyReels] = useState<SupplierReelItem[]>([]);
  const [trending, setTrending] = useState<SupplierReelItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      api.get<SupplierReelItem[]>("/supplier/reels").catch(() => []),
      api.get<{ items?: SupplierReelItem[] } | SupplierReelItem[]>("/reels/feed?limit=12").catch(() => ({ items: [] })),
    ])
      .then(([mine, feed]) => {
        setMyReels(Array.isArray(mine) ? mine : []);
        const list = Array.isArray(feed) ? feed : Array.isArray(feed?.items) ? feed.items : [];
        setTrending(list);
      })
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="fixed inset-0 z-[65] flex flex-col bg-[#FDFCF8] md:hidden">
      <PanelTopBar title="Viral Trends" onBack={onBack} />
      <div className="flex-1 overflow-y-auto px-4 py-4 pb-24 space-y-3">
        <div className="rounded-2xl border border-[#F8E0C8] bg-[#FDF6EA] p-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-[14px] font-bold text-[#17181C]">Trending Buyer Showcase</p>
            <p className="text-[12px] text-[#5C5852]">Your approved Reels compete in Viral Trends discovery.</p>
          </div>
          <button
            type="button"
            onClick={onOpenReels}
            className="shrink-0 rounded-xl bg-[#D68B0E] px-3 py-2 text-[12px] font-semibold text-white"
          >
            Upload Reel
          </button>
        </div>

        <div className="rounded-2xl border border-[#E9DCCB] bg-white p-3.5 flex justify-between text-center">
          <div>
            <p className="text-[16px] font-bold text-[#17181C]">{myReels.length}</p>
            <p className="text-[11px] text-[#6E685F]">Your Reels</p>
          </div>
          <div>
            <p className="text-[16px] font-bold text-[#008F55]">
              {myReels.filter((r) => r.status === "APPROVED").length}
            </p>
            <p className="text-[11px] text-[#6E685F]">Live in Feed</p>
          </div>
          <div>
            <p className="text-[16px] font-bold text-[#D68B0E]">
              {myReels.reduce((s, r) => s + (r.viewCount || 0), 0)}
            </p>
            <p className="text-[11px] text-[#6E685F]">Total Views</p>
          </div>
        </div>

        <h3 className="text-[14px] font-bold text-[#17181C]">Trending Feed ({trending.length})</h3>
        {loading ? (
          <div className="py-8 text-center text-[13px] text-[#6E685F]">Loading trending showcase...</div>
        ) : trending.length === 0 ? (
          <div className="rounded-2xl border border-[#E9DCCB] bg-white p-6 text-center text-[13px] text-[#6E685F]">
            No trending Reels live right now.
          </div>
        ) : (
          trending.map((reel) => (
            <div key={reel.id} className="rounded-2xl border border-[#E9DCCB] bg-white p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[13.5px] font-semibold text-[#17181C] truncate">{reel.title}</p>
                <span className="shrink-0 text-[11px] font-semibold text-[#D68B0E]">{reel.viewCount} views</span>
              </div>
              <p className="text-[11.5px] text-[#5C5852]">
                {reel.organization?.name || "Verified Supplier"} • {reel.durationSeconds}s
              </p>
              {reel.videoUrl && (
                <video src={resolveMediaUrl(reel.videoUrl)} controls playsInline className="w-full max-h-56 rounded-xl bg-black" />
              )}
            </div>
          ))
        )}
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
      setCatalog(Array.isArray(cat) ? cat.filter((p) => p.isActive !== false && p.moderationStatus === "APPROVED") : []);
    } finally {
      setLoading(false);
    }
  }, [organizationId]);

  useEffect(() => {
    void load();
  }, [load]);

  const addPhoto = async (file?: File | null) => {
    if (!file || photos.length >= 3) return;
    const dataUrl = await fileToDataUrl(file);
    setPhotos((prev) => [...prev, dataUrl].slice(0, 3));
    setImageNames((prev) => [...prev, `Look ${prev.length + 1}`].slice(0, 3));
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

  return (
    <div className="fixed inset-0 z-[65] flex flex-col bg-[#FDFCF8] md:hidden">
      <PanelTopBar title="Trendy Collection" onBack={onBack} />
      <div className="flex-1 overflow-y-auto px-4 py-4 pb-24 space-y-3">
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
        <div className="rounded-2xl border border-[#E9DCCB] bg-white p-4">
          <p className="text-[13.5px] font-bold text-[#17181C]">Featured Creator Showcase (Up to 3 Photos)</p>
          <p className="mt-1 text-[12px] text-[#5C5852]">
            Status: <span className="font-semibold text-[#D68B0E]">{collection?.status || "Not submitted"}</span>
          </p>
        </div>

        {loading ? (
          <div className="py-8 text-center text-[13px] text-[#6E685F]">Loading collection...</div>
        ) : (
          <>
            {photos.map((photo, idx) => {
              const linked = links.find((l) => l.imageUrl === photo)?.productId || "";
              return (
                <div key={`${photo.slice(0, 24)}-${idx}`} className="rounded-2xl border border-[#E9DCCB] bg-white p-3.5 space-y-2.5">
                  <div className="relative h-36 overflow-hidden rounded-xl bg-[#FDFCF8]">
                    <img src={resolveMediaUrl(photo)} alt={`Collection ${idx + 1}`} className="h-full w-full object-contain" />
                    <button
                      type="button"
                      onClick={() => {
                        setPhotos((prev) => prev.filter((_, i) => i !== idx));
                        setImageNames((prev) => prev.filter((_, i) => i !== idx));
                        setLinks((prev) => prev.filter((l) => l.imageUrl !== photo));
                      }}
                      className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full bg-white text-[#B91C1C] shadow"
                    >
                      <span className="material-symbols-outlined text-[16px]">delete</span>
                    </button>
                  </div>
                  <input
                    value={imageNames[idx] || ""}
                    onChange={(e) =>
                      setImageNames((prev) => prev.map((v, i) => (i === idx ? e.target.value : v)))
                    }
                    placeholder="Photo label (3–25 chars)"
                    className="h-10 w-full rounded-xl border border-[#E9DCCB] px-3 text-[12.5px] outline-none focus:border-[#D68B0E]"
                  />
                  <select
                    value={linked}
                    onChange={(e) => {
                      const productId = e.target.value;
                      setLinks((prev) => [
                        ...prev.filter((l) => l.imageUrl !== photo),
                        ...(productId ? [{ imageUrl: photo, productId }] : []),
                      ]);
                    }}
                    className="h-10 w-full rounded-xl border border-[#E9DCCB] bg-white px-3 text-[12.5px] outline-none focus:border-[#D68B0E]"
                  >
                    <option value="">Link an approved catalog product...</option>
                    {catalog.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>
              );
            })}

            {photos.length < 3 && (
              <label className="flex h-24 cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-[#D68B0E] bg-white text-[#D68B0E]">
                <span className="material-symbols-outlined text-[24px]">add_photo_alternate</span>
                <span className="mt-1 text-[12.5px] font-semibold">Add Collection Photo ({photos.length}/3)</span>
                <input type="file" accept="image/*" className="hidden" onChange={(e) => void addPhoto(e.target.files?.[0])} />
              </label>
            )}

            <button
              type="button"
              onClick={save}
              disabled={saving}
              className="flex min-h-[46px] w-full items-center justify-center rounded-xl bg-[#D68B0E] text-[14px] font-semibold text-white disabled:opacity-60"
            >
              {saving ? "Saving..." : "Save Trendy Collection"}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
