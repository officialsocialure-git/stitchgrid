"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/hooks/useAuth";
import { useNotifications } from "@/hooks/useNotifications";
import { useRealtimeSync } from "@/hooks/useRealtimeSync";
import {
  fetchSupplierOrdersDataset,
  formatSupplierDate,
  formatSupplierMoney,
  getOrderPrimarySummary,
  SupplierReturnEntry,
} from "./supplierOrderService";
import {
  FallbackGarmentIcon,
  SupplierNotificationsSheet,
  SupplierOrdersMobileHeader,
  SupplierOrdersSearchBar,
} from "./SupplierOrdersMobileChrome";

type ReturnsTab = "ALL" | "RETURN_REQUESTED" | "REFUNDED" | "CANCELLED";

function badgeForCategory(cat: SupplierReturnEntry["category"]) {
  if (cat === "RETURN_REQUESTED") {
    return { label: "Return Requested", bg: "#FEE2E2", fg: "#B91C1C" };
  }
  if (cat === "REFUNDED") {
    return { label: "Refunded", bg: "#E8F6EF", fg: "#008F55" };
  }
  return { label: "Cancelled", bg: "#FDFCF8", fg: "#3F3D39", border: "#E9DCCB" };
}

export function SupplierReturnsMobileView() {
  const router = useRouter();
  const { membership } = useAuth();
  const {
    notifications,
    unreadCount: liveUnreadCount,
    loading: notificationsLoading,
    markRead,
    clearAll,
    refresh: refreshNotifications,
  } = useNotifications();

  const [entries, setEntries] = useState<SupplierReturnEntry[]>([]);
  const [datasetUnread, setDatasetUnread] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState<ReturnsTab>("ALL");
  const [filterOpen, setFilterOpen] = useState(false);
  const [activeEntry, setActiveEntry] = useState<SupplierReturnEntry | null>(null);
  const [notificationsOpen, setNotificationsOpen] = useState(false);

  const supplierOrgId = membership?.organizationId || membership?.organization?.id || "";

  const load = useCallback(
    async (quiet = false) => {
      if (!quiet) setLoading(true);
      else setRefreshing(true);
      setError("");
      try {
        const data = await fetchSupplierOrdersDataset(supplierOrgId);
        setEntries(data.returnEntries);
        setDatasetUnread(data.unreadNotifications);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Unable to load returns and cancellations.");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [supplierOrgId]
  );

  useEffect(() => {
    void load(false);
  }, [load]);

  useRealtimeSync({
    topics: [
      "order:created",
      "order:updated",
      "payment:updated",
      "payment:refund_updated",
      "sample:created",
      "sample:updated",
      "qc:submitted",
      "qc:reviewed",
      "milestone:updated",
    ],
    onSync: () => {
      void load(true);
      void refreshNotifications();
    },
    pollIntervalMs: 25000,
    enabled: !!supplierOrgId,
  });

  const counts = useMemo(
    () => ({
      ALL: entries.length,
      RETURN_REQUESTED: entries.filter((e) => e.category === "RETURN_REQUESTED").length,
      REFUNDED: entries.filter((e) => e.category === "REFUNDED").length,
      CANCELLED: entries.filter((e) => e.category === "CANCELLED").length,
    }),
    [entries]
  );

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return entries.filter((entry) => {
      if (tab !== "ALL" && entry.category !== tab) return false;
      if (!q) return true;
      const summary = getOrderPrimarySummary(entry.order);
      return [
        entry.order.poNumber,
        entry.order.buyer?.name || "",
        entry.reason,
        summary.title,
      ].some((v) => v.toLowerCase().includes(q));
    });
  }, [entries, search, tab]);

  const unreadBadgeCount = liveUnreadCount || datasetUnread;

  return (
    <section className="md:hidden -mx-4 -mt-4 min-h-[calc(100dvh-64px)] bg-[#FDFCF8] pb-8 text-[#17181C]">
      <SupplierOrdersMobileHeader
        title="Returns"
        subtitle="Manage return, refund and cancellation requests"
        unreadCount={unreadBadgeCount}
        pillBack
        onOpenNotifications={() => setNotificationsOpen(true)}
      />

      {loading && !entries.length ? (
        <div className="space-y-3 px-3.5 pt-3.5">
          {[1, 2].map((i) => (
            <div key={i} className="h-56 animate-pulse rounded-[16px] border border-[#E9DCCB] bg-white p-3.5" />
          ))}
        </div>
      ) : error && !entries.length ? (
        <div className="flex flex-col items-center justify-center px-7 py-16 text-center">
          <svg viewBox="0 0 24 24" className="h-[38px] w-[38px]" fill="none" aria-hidden="true">
            <path
              d="M19.35 10.04C18.67 6.59 15.64 4 12 4C9.11 4 6.6 5.64 5.35 8.04C2.34 8.36 0 10.91 0 14C0 17.31 2.69 20 6 20H19C21.76 20 24 17.76 24 15C24 12.36 21.95 10.22 19.35 10.04ZM19 18H6C3.79 18 2 16.21 2 14C2 11.95 3.53 10.24 5.56 10.03L6.63 9.92L7.13 8.97C8.08 7.14 9.94 6 12 6C14.62 6 16.88 7.86 17.39 10.43L17.69 11.93L19.22 12.04C20.78 12.14 22 13.45 22 15C22 16.65 20.65 18 19 18ZM11 10H13V14H11V10ZM11 15H13V17H11V15Z"
              fill="#8F877D"
            />
          </svg>
          <p className="mt-2.5 text-[16px] font-extrabold text-[#17181C]">Unable to load Returns</p>
          <p className="mt-1 text-[13px] leading-[19px] text-[#5C5852]">{error}</p>
          <button
            type="button"
            onClick={() => void load(false)}
            className="mt-4 rounded-[10px] bg-[#D68B0E] px-5 py-2.5 text-[13px] font-bold text-white"
          >
            Try Again
          </button>
        </div>
      ) : (
        <div className="px-4 pt-3 space-y-3">
          <SupplierOrdersSearchBar
            search={search}
            onChangeSearch={setSearch}
            placeholder="Search PO, buyer or product"
            onPressFilter={() => setFilterOpen(true)}
            filterIcon="tune"
            filterActive={tab !== "ALL"}
          />

          {/* Horizontal Pills: All / Return Requests / Refunded / Cancelled */}
          <div className="flex items-center gap-2 overflow-x-auto pb-0.5 no-scrollbar" role="tablist">
            {(
              [
                { key: "ALL" as const, label: "All", count: counts.ALL },
                { key: "RETURN_REQUESTED" as const, label: "Return Requests", count: counts.RETURN_REQUESTED },
                { key: "REFUNDED" as const, label: "Refunded", count: counts.REFUNDED },
                { key: "CANCELLED" as const, label: "Cancelled", count: counts.CANCELLED },
              ] as const
            ).map((t) => {
              const active = tab === t.key;
              return (
                <button
                  key={t.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setTab(t.key)}
                  className={`shrink-0 rounded-full border px-3.5 py-2 text-[12px] font-semibold leading-none transition ${
                    active
                      ? "border-[#D68B0E] bg-[#D68B0E] text-white"
                      : "border-[#E9DCCB] bg-white text-[#3F3D39]"
                  }`}
                >
                  {t.label} ({t.count})
                </button>
              );
            })}
          </div>

          {refreshing && (
            <p className="text-center text-[11px] font-medium text-[#8F877D]">Refreshing returns...</p>
          )}

          {filteredEntries.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-[16px] border border-[#E9DCCB] bg-white px-5 py-8 text-center shadow-[0_2px_6px_rgba(23,24,28,0.03)]">
              <svg viewBox="0 0 24 24" className="h-9 w-9" fill="none" aria-hidden="true">
                <path
                  d="M19 8L15 12H18C18 15.31 15.31 18 12 18C10.99 18 10.03 17.75 9.2 17.3L7.74 18.76C8.97 19.54 10.43 20 12 20C16.42 20 20 16.42 20 12H23L19 8ZM6 12C6 8.69 8.69 6 12 6C13.01 6 13.97 6.25 14.8 6.7L16.26 5.24C15.03 4.46 13.57 4 12 4C7.58 4 4 7.58 4 12H1L5 16L9 12H6Z"
                  fill="#8F877D"
                />
              </svg>
              <p className="mt-2.5 text-[14.5px] font-semibold text-[#17181C]">No returns or cancellations</p>
              <p className="mt-1 text-[12.5px] leading-[18px] text-[#5C5852]">
                Any buyer refund requests, processed refunds, or cancelled purchase orders will appear here.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredEntries.map((entry, idx) => {
                const summary = getOrderPrimarySummary(entry.order);
                const badge = badgeForCategory(entry.category);
                const datePrefix =
                  entry.category === "REFUNDED"
                    ? "Refunded on:"
                    : entry.category === "CANCELLED"
                      ? "Cancelled on:"
                      : "Requested on:";

                return (
                  <article
                    key={`${entry.order.id}-${entry.refund?.id || entry.category}-${idx}`}
                    className="rounded-[16px] border border-[#E9DCCB] bg-white p-3 shadow-[0_2px_6px_rgba(23,24,28,0.03)] space-y-2.5"
                  >
                    {/* Header Row */}
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="min-w-0 flex-1">
                        <h2 className="truncate text-[14.5px] font-semibold text-[#17181C]">
                          PO #{entry.order.poNumber}
                        </h2>
                        <div className="mt-0.5 flex items-center gap-1.5 text-[12px] text-[#5C5852]">
                          <svg viewBox="0 0 24 24" className="h-[14px] w-[14px] shrink-0 text-[#5C5852]" fill="none" aria-hidden="true">
                            <path
                              d="M12 7V3H2V21H22V7H12ZM6 19H4V17H6V19ZM6 15H4V13H6V15ZM6 11H4V9H6V11ZM6 7H4V5H6V7ZM10 19H8V17H10V19ZM10 15H8V13H10V15ZM10 11H8V9H10V11ZM10 7H8V5H10V7ZM20 19H12V17H14V15H12V13H14V11H12V9H20V19ZM18 11H16V13H18V11ZM18 15H16V17H18V15Z"
                              fill="currentColor"
                            />
                          </svg>
                          <span className="truncate">Buyer: {entry.order.buyer?.name || "Enterprise Buyer"}</span>
                        </div>
                      </div>
                      <span
                        className="shrink-0 rounded-full px-2.5 py-1 text-[11px] font-medium leading-none"
                        style={{
                          backgroundColor: badge.bg,
                          color: badge.fg,
                          border: badge.border ? `1px solid ${badge.border}` : undefined,
                        }}
                      >
                        {badge.label}
                      </span>
                    </div>

                    {/* Product Row */}
                    <div className="flex items-center gap-3">
                      <div className="flex h-[72px] w-[72px] shrink-0 items-center justify-center overflow-hidden rounded-[12px] border border-[#E9DCCB] bg-[#FDFCF8] p-1">
                        {summary.imageUri ? (
                          <img src={summary.imageUri} alt={summary.title} className="h-full w-full object-contain" />
                        ) : (
                          <FallbackGarmentIcon size={30} />
                        )}
                      </div>
                      <div className="min-w-0 flex-1 space-y-[3px]">
                        <p className="truncate text-[15px] font-bold text-[#17181C]">{summary.title}</p>
                        <p className="text-[12.5px] text-[#5C5852]">
                          Quantity:{" "}
                          <strong className="font-bold text-[#17181C]">
                            {summary.totalQty.toLocaleString("en-IN")} pcs
                          </strong>
                        </p>
                        <p className="text-[12.5px] text-[#5C5852]">
                          Amount:{" "}
                          <strong className="font-bold text-[#17181C]">
                            {formatSupplierMoney(entry.amount, entry.currency)}
                          </strong>
                        </p>
                      </div>
                    </div>

                    <div className="h-[1px] bg-[#F3EADB]" />

                    {/* Reason & Date */}
                    <div className="space-y-1.5">
                      {entry.category !== "REFUNDED" && (
                        <div className="flex items-start gap-2 text-[12.5px]">
                          <svg viewBox="0 0 24 24" className="mt-0.5 h-[15px] w-[15px] shrink-0" fill="none" aria-hidden="true">
                            <path
                              d="M21.41 11.58L12.41 2.58C12.05 2.22 11.55 2 11 2H4C2.9 2 2 2.9 2 4V11C2 11.55 2.22 12.05 2.59 12.42L11.59 21.42C11.95 21.78 12.45 22 13 22C13.55 22 14.05 21.78 14.41 21.41L21.41 14.41C21.78 14.05 22 13.55 22 13C22 12.45 21.77 11.94 21.41 11.58ZM13 20.01L4 11V4H11L20 13L13 20.01ZM6.5 5.5C5.67 5.5 5 6.17 5 7C5 7.83 5.67 8.5 6.5 8.5C7.33 8.5 8 7.83 8 7C8 6.17 7.33 5.5 6.5 5.5Z"
                              fill="#D68B0E"
                            />
                          </svg>
                          <p className="line-clamp-2 text-[#5C5852]">
                            Reason: <span className="font-semibold text-[#17181C]">{entry.reason}</span>
                          </p>
                        </div>
                      )}
                      <div className="flex items-center gap-2 text-[12.5px]">
                        <svg viewBox="0 0 24 24" className="h-[15px] w-[15px] shrink-0" fill="none" aria-hidden="true">
                          <path
                            d="M19 4H18V2H16V4H8V2H6V4H5C3.89 4 3 4.9 3 6V20C3 21.1 3.89 22 5 22H19C20.1 22 21 21.1 21 20V6C21 4.9 20.1 4 19 4ZM19 20H5V10H19V20ZM19 8H5V6H19V8Z"
                            fill="#D68B0E"
                          />
                        </svg>
                        <p className="text-[#5C5852]">
                          {datePrefix}{" "}
                          <span className="font-semibold text-[#17181C]">
                            {formatSupplierDate(entry.eventDate)}
                          </span>
                        </p>
                      </div>
                    </div>

                    {/* Buttons */}
                    <div className="flex gap-2.5 pt-0.5">
                      <Link
                        href={`/production?orderId=${encodeURIComponent(entry.order.id)}`}
                        className="flex min-h-[42px] flex-1 items-center justify-center rounded-[10px] border border-[#E9DCCB] bg-white px-2.5 text-[13px] font-bold text-[#17181C] active:opacity-80"
                      >
                        View Details
                      </Link>
                      {entry.category !== "CANCELLED" && (
                        <button
                          type="button"
                          onClick={() => setActiveEntry(entry)}
                          className="flex min-h-[42px] flex-1 items-center justify-center rounded-[10px] bg-[#D68B0E] px-2.5 text-[13px] font-bold text-white active:opacity-85"
                        >
                          {entry.category === "RETURN_REQUESTED" ? "Respond" : "View Refund"}
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Filter Bottom Sheet */}
      {filterOpen && (
        <div
          className="fixed inset-0 z-[80] flex items-end bg-[#111827]/45"
          role="dialog"
          aria-modal="true"
          onClick={() => setFilterOpen(false)}
        >
          <div
            className="w-full rounded-t-[22px] bg-white px-[18px] pt-2.5 pb-7 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[#E9DCCB]" />
            <div className="flex items-center justify-between border-b border-[#F3EADB] pb-3">
              <h3 className="text-[16px] font-extrabold text-[#17181C]">Filter Returns</h3>
              <button type="button" onClick={() => setFilterOpen(false)} aria-label="Close">
                <svg viewBox="0 0 24 24" className="h-[22px] w-[22px] text-[#5C5852]" fill="none" aria-hidden="true">
                  <path
                    d="M19 6.41L17.59 5L12 10.59L6.41 5L5 6.41L10.59 12L5 17.59L6.41 19L12 13.41L17.59 19L19 17.59L13.41 12L19 6.41Z"
                    fill="currentColor"
                  />
                </svg>
              </button>
            </div>
            {(
              [
                ["ALL", `All (${counts.ALL})`],
                ["RETURN_REQUESTED", `Return Requests (${counts.RETURN_REQUESTED})`],
                ["REFUNDED", `Refunded (${counts.REFUNDED})`],
                ["CANCELLED", `Cancelled (${counts.CANCELLED})`],
              ] as const
            ).map(([key, label]) => {
              const selected = tab === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    setTab(key);
                    setFilterOpen(false);
                  }}
                  className="flex min-h-[48px] w-full items-center justify-between border-b border-[#F3EADB] last:border-b-0"
                >
                  <span className={`text-[14px] ${selected ? "font-bold text-[#D68B0E]" : "font-semibold text-[#3F3D39]"}`}>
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
      )}

      {/* Respond / View Refund Details Sheet */}
      {activeEntry && (
        <div
          className="fixed inset-0 z-[85] flex items-end bg-[#111827]/45"
          role="dialog"
          aria-modal="true"
          onClick={() => setActiveEntry(null)}
        >
          <div
            className="w-full rounded-t-[22px] bg-white px-[18px] pt-2.5 pb-7 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[#E9DCCB]" />
            <div className="flex items-center justify-between border-b border-[#F3EADB] pb-3">
              <h3 className="text-[16px] font-extrabold text-[#17181C]">
                {activeEntry.category === "RETURN_REQUESTED"
                  ? `Respond to Request · PO #${activeEntry.order.poNumber}`
                  : `Refund Details · PO #${activeEntry.order.poNumber}`}
              </h3>
              <button type="button" onClick={() => setActiveEntry(null)} aria-label="Close">
                <svg viewBox="0 0 24 24" className="h-[22px] w-[22px] text-[#5C5852]" fill="none" aria-hidden="true">
                  <path
                    d="M19 6.41L17.59 5L12 10.59L6.41 5L5 6.41L10.59 12L5 17.59L6.41 19L12 13.41L17.59 19L19 17.59L13.41 12L19 6.41Z"
                    fill="currentColor"
                  />
                </svg>
              </button>
            </div>

            <div className="space-y-3 pt-3">
              <div className="rounded-[12px] border border-[#E9DCCB] bg-[#FDFCF8] p-3.5 space-y-1.5 text-[13px] text-[#3F3D39]">
                <p>
                  Buyer: <strong className="font-bold text-[#17181C]">{activeEntry.order.buyer?.name || "Buyer"}</strong>
                </p>
                <p>
                  Amount:{" "}
                  <strong className="font-bold text-[#17181C]">
                    {formatSupplierMoney(activeEntry.amount, activeEntry.currency)}
                  </strong>
                </p>
                <p>
                  Status:{" "}
                  <strong className="font-bold text-[#17181C]">
                    {(activeEntry.refund?.status || activeEntry.category).replaceAll("_", " ")}
                  </strong>
                </p>
                <p>
                  Reason: <strong className="font-bold text-[#17181C]">{activeEntry.reason}</strong>
                </p>
                <p>
                  Date:{" "}
                  <strong className="font-bold text-[#17181C]">
                    {formatSupplierDate(activeEntry.eventDate, true)}
                  </strong>
                </p>
              </div>

              <div className="flex gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    const orderId = activeEntry.order.id;
                    setActiveEntry(null);
                    router.push(`/payments?orderId=${encodeURIComponent(orderId)}`);
                  }}
                  className="flex min-h-[42px] flex-1 items-center justify-center rounded-[10px] border border-[#E9DCCB] bg-white text-[13px] font-bold text-[#17181C]"
                >
                  Payment Status
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveEntry(null);
                    router.push("/messages");
                  }}
                  className="flex min-h-[42px] flex-1 items-center justify-center rounded-[10px] bg-[#D68B0E] text-[13px] font-bold text-white"
                >
                  Message Buyer
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <SupplierNotificationsSheet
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
