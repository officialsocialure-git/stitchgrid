"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { useSearchParams, useRouter } from "next/navigation";
import { api } from "@/services/api";
import { useNotifications } from "@/hooks/useNotifications";
import { useRealtimeSync } from "@/hooks/useRealtimeSync";
import { SupplierConstantMobileHeader } from "./SupplierConstantMobileHeader";
import {
  formatOfferDate,
  formatOfferMoney,
  formatRfqCode,
  getOfferStatusTone,
  OfferStatus,
  readStoredQuoteHistory,
  resolveOfferImageUrl,
  SupplierOfferRow,
  SupplierRfq,
} from "./supplierOffersTypes";

const NotificationsModal = dynamic(
  () => import("./SupplierProfileSubpanels").then((m) => m.NotificationsModal),
  { ssr: false }
);
const SupplierRevisedQuoteView = dynamic(
  () => import("./SupplierOfferSubViews").then((m) => m.SupplierRevisedQuoteView),
  { ssr: false }
);
const SupplierReviseQuoteFormView = dynamic(
  () => import("./SupplierOfferSubViews").then((m) => m.SupplierReviseQuoteFormView),
  { ssr: false }
);
const SupplierRfqDetailsView = dynamic(
  () => import("./SupplierOfferSubViews").then((m) => m.SupplierRfqDetailsView),
  { ssr: false }
);

type FilterTab = "All" | "Pending" | "Accepted" | "Rejected" | "Expired";
type SortMode = "NEWEST" | "AMOUNT_DESC" | "DELIVERY_ASC";
type SubViewMode = "details" | "revised" | "revise" | null;

const MAIN_FILTERS: readonly FilterTab[] = ["All", "Pending", "Accepted", "Rejected"];

function QuoteHeroIllustration() {
  return (
    <svg viewBox="0 0 140 110" className="h-[92px] w-[118px] shrink-0" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="sgQuotePad" x1="20" y1="12" x2="110" y2="98" gradientUnits="userSpaceOnUse">
          <stop stopColor="#F8E0C8" />
          <stop offset="1" stopColor="#FDF6EA" />
        </linearGradient>
        <linearGradient id="sgQuoteAccent" x1="28" y1="20" x2="96" y2="85" gradientUnits="userSpaceOnUse">
          <stop stopColor="#F59E0B" />
          <stop offset="1" stopColor="#D68B0E" />
        </linearGradient>
      </defs>
      {/* Background soft bubble */}
      <ellipse cx="76" cy="58" rx="52" ry="42" fill="#F8E0C8" fillOpacity="0.65" />
      {/* Clipboard card */}
      <rect x="28" y="16" width="66" height="80" rx="12" fill="url(#sgQuoteAccent)" />
      <rect x="33" y="23" width="56" height="67" rx="8" fill="#FFFFFF" />
      {/* Top clip */}
      <rect x="48" y="10" width="26" height="10" rx="5" fill="#B87309" />
      {/* QUOTE badge pill */}
      <rect x="42" y="29" width="38" height="14" rx="4" fill="#F8E0C8" />
      <text x="61" y="39.5" textAnchor="middle" fill="#B87309" fontSize="8.5" fontWeight="900">
        QUOTE
      </text>
      {/* Lines */}
      <rect x="42" y="49" width="38" height="4" rx="2" fill="#E9DCCB" />
      <rect x="42" y="58" width="30" height="4" rx="2" fill="#E9DCCB" />
      <rect x="42" y="67" width="34" height="4" rx="2" fill="#E9DCCB" />
      {/* Gold Check Coin */}
      <circle cx="93" cy="72" r="18" fill="#D68B0E" stroke="#FFFFFF" strokeWidth="3" />
      <path d="M86 72L90.8 76.8L100.5 67" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      {/* Pencil */}
      <g transform="translate(88 22) rotate(24)">
        <rect x="0" y="0" width="9" height="32" rx="3" fill="#F59E0B" />
        <path d="M0 32L4.5 39L9 32H0Z" fill="#17181C" />
      </g>
      {/* Sparkles */}
      <path d="M18 28L20 22L22 28L28 30L22 32L20 38L18 32L12 30L18 28Z" fill="#D68B0E" fillOpacity="0.65" />
      <circle cx="118" cy="24" r="3" fill="#D68B0E" fillOpacity="0.55" />
    </svg>
  );
}

export function SupplierMobileOffersView({ organizationId }: { organizationId?: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const {
    notifications,
    unreadCount,
    loading: notificationsLoading,
    markRead,
    clearAll,
    refresh: refreshNotifications,
  } = useNotifications();

  const [rows, setRows] = useState<SupplierOfferRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [selectedFilters, setSelectedFilters] = useState<FilterTab[]>(["All"]);
  const [sortBy, setSortBy] = useState<SortMode>("NEWEST");
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);

  const [activeRfqId, setActiveRfqId] = useState<string | null>(searchParams.get("rfqId"));
  const [subViewMode, setSubViewMode] = useState<SubViewMode>(
    (searchParams.get("view") as SubViewMode) || null
  );
  const [reviseReturnTarget, setReviseReturnTarget] = useState<"details" | "revised" | "list">("list");

  useEffect(() => {
    const paramRfqId = searchParams.get("rfqId");
    const paramView = searchParams.get("view") as SubViewMode;
    setActiveRfqId(paramRfqId);
    setSubViewMode(paramRfqId ? paramView || "details" : null);
  }, [searchParams]);

  const resolvedOrgId = useMemo(() => {
    if (organizationId) return organizationId;
    if (typeof window !== "undefined") {
      try {
        const raw = localStorage.getItem("sg_membership");
        const m = raw ? JSON.parse(raw) : null;
        return String(m?.organizationId || m?.organization?.id || "");
      } catch {
        return "";
      }
    }
    return "";
  }, [organizationId]);

  const load = useCallback(
    async (quiet = false) => {
      if (!resolvedOrgId) {
        setLoading(false);
        return;
      }
      if (!quiet) setLoading(true);
      else setRefreshing(true);
      setError("");
      try {
        const rawData = await api.get<SupplierRfq[] | { data?: SupplierRfq[] }>(
          `/rfqs?organizationId=${encodeURIComponent(resolvedOrgId)}`
        );
        const data: SupplierRfq[] = Array.isArray(rawData)
          ? rawData
          : Array.isArray((rawData as any)?.data)
            ? (rawData as any).data
            : [];
        const now = Date.now();
        const next: SupplierOfferRow[] = data.flatMap((rfq) => {
          const quote = (rfq.quotations || []).find((q) => q.supplierOrgId === resolvedOrgId);
          if (!quote) return [];
          const expired =
            !!quote.validityUntil &&
            new Date(quote.validityUntil).getTime() < now &&
            quote.status !== "ACCEPTED";
          const status: OfferStatus = expired
            ? "Expired"
            : quote.status === "ACCEPTED"
              ? "Accepted"
              : quote.status === "REJECTED" || (rfq.status === "AWARDED" && quote.status !== "ACCEPTED")
                ? "Rejected"
                : "Pending";
          return [{ rfq, quote, status }];
        });

        next.sort(
          (a, b) =>
            new Date(b.quote.updatedAt || b.rfq.targetDate || 0).getTime() -
            new Date(a.quote.updatedAt || a.rfq.targetDate || 0).getTime()
        );
        setRows(next);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Unable to load your offers.");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [resolvedOrgId]
  );

  useEffect(() => {
    void load(false);
  }, [load]);

  useRealtimeSync({
    topics: ["rfq:created", "rfq:updated", "quotation:created", "quotation:updated", "order:created"],
    onSync: () => {
      void load(true);
      void refreshNotifications();
    },
    pollIntervalMs: 25000,
    enabled: !!resolvedOrgId,
  });

  const counts = useMemo(
    () => ({
      All: rows.length,
      Pending: rows.filter((x) => x.status === "Pending").length,
      Accepted: rows.filter((x) => x.status === "Accepted").length,
      Rejected: rows.filter((x) => x.status === "Rejected").length,
      Expired: rows.filter((x) => x.status === "Expired").length,
    }),
    [rows]
  );

  const visibleRows = useMemo(() => {
    const list = rows.filter((row) => {
      if (selectedFilters.includes("All") || selectedFilters.length === 0) return true;
      return selectedFilters.includes(row.status);
    });

    if (sortBy === "AMOUNT_DESC") {
      return [...list].sort(
        (a, b) => Number(b.quote.totalAmount || 0) - Number(a.quote.totalAmount || 0)
      );
    }
    if (sortBy === "DELIVERY_ASC") {
      return [...list].sort(
        (a, b) =>
          new Date(a.rfq.targetDate || a.quote.updatedAt || 0).getTime() -
          new Date(b.rfq.targetDate || b.quote.updatedAt || 0).getTime()
      );
    }
    return list;
  }, [rows, selectedFilters, sortBy]);

  const activeRow = useMemo(
    () => (activeRfqId ? rows.find((r) => r.rfq.id === activeRfqId) || null : null),
    [rows, activeRfqId]
  );

  const isQuoteRevised = (row: SupplierOfferRow) =>
    row.quote.status === "REVISED" ||
    (row.quote.revision ?? 1) > 1 ||
    readStoredQuoteHistory(resolvedOrgId, row.quote.id).length > 0;

  const openDetailsForRow = (row: SupplierOfferRow) => {
    setActiveRfqId(row.rfq.id);
    const nextMode: SubViewMode = isQuoteRevised(row) ? "revised" : "details";
    setSubViewMode(nextMode);
    router.push(`/quotations?rfqId=${encodeURIComponent(row.rfq.id)}&view=${nextMode}`);
  };

  const openReviseForRow = (row: SupplierOfferRow, returnTo: "details" | "revised" | "list") => {
    setActiveRfqId(row.rfq.id);
    setReviseReturnTarget(returnTo);
    setSubViewMode("revise");
    router.push(`/quotations?rfqId=${encodeURIComponent(row.rfq.id)}&view=revise`);
  };

  const closeSubView = () => {
    setActiveRfqId(null);
    setSubViewMode(null);
    router.replace("/quotations");
  };

  return (
    <section className="md:hidden -mx-4 -mt-4 min-h-[calc(100dvh-64px)] bg-[#FDFCF8] pb-24 text-[#17181C]">
      {/* Constant Supplier Mobile Header */}
      <SupplierConstantMobileHeader
        unreadCount={unreadCount}
        onOpenNotifications={() => setNotificationsOpen(true)}
      />

      {/* Hero Banner matching Screen 1 in Golden Theme */}
      <div className="border-b border-[#F8E0C8] bg-gradient-to-br from-[#FFFFFF] via-[#FDFCF8] to-[#F8E0C8]/75 px-4 py-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0 flex-1 pr-1">
            <h1 className="text-[18px] font-semibold tracking-[-0.015em] text-[#17181C] leading-tight">
              My Offers (Quotes)
            </h1>
            <p className="mt-1 text-[12.5px] leading-[18px] text-[#5C5852]">
              Track and manage all the quotes you have submitted to buyers.
            </p>
          </div>
          <QuoteHeroIllustration />
        </div>
      </div>

      <div className="px-4 pt-3 space-y-3">
        {/* Status tabs retained as shown in the reference */}
        <div className="grid grid-cols-4 gap-1.5" role="tablist" aria-label="Offer status">
          {MAIN_FILTERS.map((item) => {
            const active = selectedFilters.includes(item) || (selectedFilters.length === 0 && item === "All");
            return (
              <button
                key={item}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedFilters([item])}
                className={`min-h-[40px] truncate rounded-full border px-1.5 text-[11px] font-semibold transition ${
                  active
                    ? "border-[#D68B0E] bg-[#FDF6EA] text-[#D68B0E]"
                    : "border-[#E9DCCB] bg-white text-[#17181C]"
                }`}
              >
                {item} ({counts[item]})
              </button>
            );
          })}
        </div>

        {refreshing && (
          <p className="text-center text-[11px] font-medium text-[#8F877D]">Refreshing offers...</p>
        )}

        {/* Listing Content */}
        {loading && !rows.length ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-36 animate-pulse rounded-[18px] border border-[#E9DCCB] bg-white p-3" />
            ))}
          </div>
        ) : error && !rows.length ? (
          <div className="flex flex-col items-center justify-center rounded-[18px] border border-[#E9DCCB] bg-white p-7 text-center">
            <p className="text-[16px] font-extrabold text-[#17181C]">Couldn&apos;t load My Offers</p>
            <p className="mt-1.5 text-[13px] text-[#5C5852]">{error}</p>
            <button
              type="button"
              onClick={() => void load(false)}
              className="mt-4 rounded-xl bg-[#D68B0E] px-5 py-2.5 text-[13px] font-bold text-white"
            >
              Try Again
            </button>
          </div>
        ) : visibleRows.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-[18px] border border-[#E9DCCB] bg-white px-6 py-10 text-center">
            <svg viewBox="0 0 24 24" className="h-[38px] w-[38px] text-[#8F877D]" fill="none" aria-hidden="true">
              <path
                d="M14 2H6C4.9 2 4 2.9 4 4V20C4 21.1 4.9 22 6 22H18C19.1 22 20 21.1 20 20V8L14 2ZM18 20H6V4H13V9H18V20ZM8 12H16V14H8V12ZM8 16H14V18H8V16Z"
                fill="currentColor"
              />
            </svg>
            <p className="mt-3 text-[16px] font-extrabold text-[#17181C]">
              {rows.length ? "No matching offers" : "No offers submitted yet"}
            </p>
            <p className="mt-1 text-[13px] text-[#5C5852]">
              {rows.length
                ? "Try another status or search term."
                : "Your submitted quotations for Buyer Requests will appear here."}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {visibleRows.map((row) => {
              const tone = getOfferStatusTone(row.status);
              const qty = Number(row.rfq.targetQuantity || row.quote.items?.[0]?.quantity || 0);
              const unitPrice = Number(
                row.quote.items?.[0]?.unitPrice || (qty ? Number(row.quote.totalAmount) / qty : 0)
              );
              const canRevise =
                row.rfq.status === "OPEN" &&
                row.quote.status !== "ACCEPTED" &&
                row.quote.status !== "REJECTED" &&
                row.quote.status !== "WITHDRAWN" &&
                row.status !== "Expired";
              const img = resolveOfferImageUrl(row.rfq.sampleImageUrl);

              return (
                <article
                  key={row.quote.id || row.rfq.id}
                  className="rounded-[16px] border border-[#E9DCCB] bg-white p-3 shadow-[0_2px_10px_rgba(23,24,28,0.05)]"
                >
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => openDetailsForRow(row)}
                      className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-[10px] border border-[#E9DCCB]/70 bg-[#FDFCF8] p-1"
                    >
                      {img ? (
                        <img src={img} alt={row.rfq.title} className="h-full w-full object-contain" />
                      ) : (
                        <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" aria-hidden="true">
                          <path
                            d="M16 4H13.5C13.5 4.83 12.83 5.5 12 5.5C11.17 5.5 10.5 4.83 10.5 4H8L2 7L3.5 11L6 9.5V20H18V9.5L20.5 11L22 7L16 4Z"
                            fill="#D68B0E"
                          />
                        </svg>
                      )}
                    </button>

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center justify-between gap-1.5">
                        <button
                          type="button"
                          onClick={() => openDetailsForRow(row)}
                          className="truncate text-[12.5px] font-semibold text-[#D68B0E]"
                        >
                          {formatRfqCode(row.rfq.id)}
                        </button>
                        <span
                          className="shrink-0 rounded-full px-2.5 py-[3px] text-[11px] font-medium"
                          style={{ backgroundColor: tone.bg, color: tone.fg }}
                        >
                          {row.status}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => openDetailsForRow(row)}
                          className="min-w-0 flex-1 text-left"
                        >
                          <h2 className="line-clamp-2 text-[14px] font-semibold leading-tight text-[#17181C]">
                            {row.rfq.title}
                          </h2>
                        </button>
                        <button
                          type="button"
                          onClick={() => openDetailsForRow(row)}
                          aria-label={`View details for ${row.rfq.title}`}
                          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[#17181C] active:bg-[#FDF6EA]"
                        >
                          <svg viewBox="0 0 24 24" className="h-[19px] w-[19px]" fill="none" aria-hidden="true">
                            <path d="M10 6L8.59 7.41L13.17 12L8.59 16.59L10 18L16 12L10 6Z" fill="currentColor" />
                          </svg>
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-2 text-[11px] text-[#3F3D39]">
                        <span>
                          Your Quote:{" "}
                          <strong className="font-bold text-[#D68B0E]">
                            {formatOfferMoney(unitPrice, row.quote.currency)} / pc
                          </strong>
                        </span>
                        <span className="text-[#E9DCCB]">|</span>
                        <span>
                          Total:{" "}
                          <strong className="font-bold text-[#D68B0E]">
                            {formatOfferMoney(row.quote.totalAmount, row.quote.currency)}
                          </strong>
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-2 text-[11px] text-[#5C5852]">
                        <span>
                          Qty: <strong className="font-bold text-[#17181C]">{qty.toLocaleString("en-IN")} pcs</strong>
                        </span>
                        <span className="text-[#E9DCCB]">|</span>
                        <span>
                          Delivery:{" "}
                          <strong className="font-bold text-[#17181C]">
                            {formatOfferDate(row.rfq.targetDate)}
                          </strong>
                        </span>
                      </div>

                      {canRevise && (
                        <div className="pt-1.5">
                          <button
                            type="button"
                            onClick={() => openReviseForRow(row, "list")}
                            className="inline-flex h-[32px] min-w-[144px] items-center justify-center gap-1.5 rounded-full bg-[#D68B0E] px-4 text-[11.5px] font-bold text-white shadow-xs active:opacity-85"
                          >
                            <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" aria-hidden="true">
                              <path d="M10 6L8.59 7.41L13.17 12L8.59 16.59L10 18L16 12L10 6Z" fill="#FFFFFF" />
                            </svg>
                            Revise Quote
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Advanced Filters Bottom Sheet */}
      {advancedOpen && (
        <div
          className="fixed inset-0 z-[80] flex items-end bg-[#111827]/45"
          role="dialog"
          aria-modal="true"
          onClick={() => setAdvancedOpen(false)}
        >
          <div
            className="w-full rounded-t-[22px] bg-white px-4 pt-2.5 pb-7 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto h-1 w-10 rounded-full bg-[#E9DCCB]" />
            <div className="flex items-center justify-between border-b border-[#F3EADB] pb-2.5">
              <h3 className="text-[16px] font-extrabold text-[#17181C]">Filter &amp; Sort Offers</h3>
              <button
                type="button"
                onClick={() => {
                  setSelectedFilters(["All"]);
                  setSortBy("NEWEST");
                  setAdvancedOpen(false);
                }}
                className="text-[12.5px] font-bold text-[#D68B0E]"
              >
                Reset All
              </button>
            </div>

            <div>
              <p className="text-[11.5px] font-bold uppercase tracking-wide text-[#5C5852] mb-2">
                Quote Status
              </p>
              <div className="grid grid-cols-2 gap-x-4 gap-y-3">
                {MAIN_FILTERS.map((st) => {
                  const checked = selectedFilters.includes(st);
                  return (
                    <label key={st} className="flex min-h-8 items-center gap-2 text-[13px] font-semibold text-[#3F3D39]">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(event) => {
                          setSelectedFilters((current) => {
                            if (st === "All") return event.target.checked ? ["All"] : [];
                            const next = event.target.checked
                              ? [...current.filter((item) => item !== "All"), st]
                              : current.filter((item) => item !== st);
                            return next;
                          });
                        }}
                        className="h-4 w-4 rounded border-[#CFC7BB] accent-[#D68B0E]"
                      />
                      <span>{st} ({counts[st]})</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div>
              <p className="text-[11.5px] font-bold uppercase tracking-wide text-[#5C5852] mb-2">
                Sort Offers By
              </p>
              <div className="divide-y divide-[#F3EADB]">
                {(
                  [
                    ["NEWEST", "Newest Updated Quote"],
                    ["AMOUNT_DESC", "Highest Total Quote Value"],
                    ["DELIVERY_ASC", "Earliest Target Delivery Date"],
                  ] as const
                ).map(([key, label]) => {
                  const selected = sortBy === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => {
                        setSortBy(key);
                        setAdvancedOpen(false);
                      }}
                      className="flex min-h-[44px] w-full items-center justify-between text-left"
                    >
                      <span
                        className={`text-[13.5px] ${
                          selected ? "font-bold text-[#D68B0E]" : "font-semibold text-[#3F3D39]"
                        }`}
                      >
                        {label}
                      </span>
                      <span
                        className={`flex h-5 w-5 items-center justify-center rounded-full border-2 ${
                          selected ? "border-[#D68B0E]" : "border-[#8F877D]"
                        }`}
                      >
                        {selected && <span className="h-2.5 w-2.5 rounded-full bg-[#D68B0E]" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Subview Screen 2: RFQ Details */}
      {activeRow && subViewMode === "details" && (
        <SupplierRfqDetailsView
          rfq={activeRow.rfq}
          quote={activeRow.quote}
          orgId={resolvedOrgId}
          unreadCount={unreadCount}
          hasRevisions={isQuoteRevised(activeRow)}
          onBack={closeSubView}
          onOpenRevise={() => openReviseForRow(activeRow, "details")}
          onOpenRevisedDetails={() => {
            setSubViewMode("revised");
            router.push(`/quotations?rfqId=${encodeURIComponent(activeRow.rfq.id)}&view=revised`);
          }}
          onOpenNotifications={() => setNotificationsOpen(true)}
        />
      )}

      {/* Subview Screen 3: Revised Quote Details */}
      {activeRow && subViewMode === "revised" && (
        <SupplierRevisedQuoteView
          rfq={activeRow.rfq}
          quote={activeRow.quote}
          orgId={resolvedOrgId}
          unreadCount={unreadCount}
          onBack={closeSubView}
          onReviseAgain={() => openReviseForRow(activeRow, "revised")}
          onViewRfqSpecs={() => {
            setSubViewMode("details");
            router.push(`/quotations?rfqId=${encodeURIComponent(activeRow.rfq.id)}&view=details`);
          }}
          onOpenNotifications={() => setNotificationsOpen(true)}
        />
      )}

      {/* Subview Screen 4: Revise Your Quote Form */}
      {activeRow && subViewMode === "revise" && (
        <SupplierReviseQuoteFormView
          rfq={activeRow.rfq}
          quote={activeRow.quote}
          orgId={resolvedOrgId}
          unreadCount={unreadCount}
          onBack={closeSubView}
          onBackToPrevious={() => {
            if (reviseReturnTarget === "revised" || isQuoteRevised(activeRow)) {
              setSubViewMode("revised");
              router.replace(
                `/quotations?rfqId=${encodeURIComponent(activeRow.rfq.id)}&view=revised`
              );
            } else if (reviseReturnTarget === "details") {
              setSubViewMode("details");
              router.replace(
                `/quotations?rfqId=${encodeURIComponent(activeRow.rfq.id)}&view=details`
              );
            } else {
              closeSubView();
            }
          }}
          previousLabel={
            reviseReturnTarget === "revised" || isQuoteRevised(activeRow)
              ? "Back to Revised Quote Details"
              : reviseReturnTarget === "details"
                ? "Back to RFQ Details"
                : "Back to My Offers"
          }
          onSubmitted={async () => {
            await load(true);
            setSubViewMode("revised");
            router.replace(`/quotations?rfqId=${encodeURIComponent(activeRow.rfq.id)}&view=revised`);
          }}
          onOpenNotifications={() => setNotificationsOpen(true)}
        />
      )}

      <NotificationsModal
        visible={notificationsOpen}
        notifications={notifications}
        loading={notificationsLoading}
        onClose={() => setNotificationsOpen(false)}
        onMarkRead={markRead}
        onClearAll={clearAll}
      />
    </section>
  );
}
