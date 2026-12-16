"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/hooks/useAuth";
import { useNotifications } from "@/hooks/useNotifications";
import { useRealtimeSync } from "@/hooks/useRealtimeSync";
import {
  fetchSupplierOrdersDataset,
  formatDaysRemaining,
  formatSupplierDate,
  formatSupplierMoney,
  getOrderPrimarySummary,
  isUrgentDispatch,
  requestBuyerDeliveryAddress,
  SUPPLIER_TO_SHIP_STATUSES,
  SupplierOrderRecord,
  updateSupplierOrderStatus,
} from "./supplierOrderService";
import {
  FallbackGarmentIcon,
  SupplierNotificationsSheet,
  SupplierOrdersMobileHeader,
  SupplierOrdersSearchBar,
} from "./SupplierOrdersMobileChrome";

type ToShipTab = "ALL" | "URGENT" | "ADDRESS_PENDING";
type SortMode = "DATE_ASC" | "NEWEST" | "AMOUNT_DESC";

function TruckOutlineIcon({
  className = "h-[14px] w-[14px]",
  color = "currentColor",
}: {
  className?: string;
  color?: string;
}) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <path
        d="M3 5C1.9 5 1 5.9 1 7V17H3C3 18.66 4.34 20 6 20C7.66 20 9 18.66 9 17H15C15 18.66 16.34 20 18 20C19.66 20 21 18.66 21 17H23V12L20 8H16V5H3ZM3 7H14V15H8.5C8 14.39 7.06 14 6 14C4.94 14 4 14.39 3.5 15H3V7ZM16 10H19L21 12.6V15H20.5C20 14.39 19.06 14 18 14C16.94 14 16 14.39 15.5 15H16V10ZM6 15.5C6.83 15.5 7.5 16.17 7.5 17C7.5 17.83 6.83 18.5 6 18.5C5.17 18.5 4.5 17.83 4.5 17C4.5 16.17 5.17 15.5 6 15.5ZM18 15.5C18.83 15.5 19.5 16.17 19.5 17C19.5 17.83 18.83 18.5 18 18.5C17.17 18.5 16.5 17.83 16.5 17C16.5 16.17 17.17 15.5 18 15.5Z"
        fill={color}
      />
    </svg>
  );
}

export function SupplierToShipMobileView() {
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

  const [orders, setOrders] = useState<SupplierOrderRecord[]>([]);
  const [datasetUnread, setDatasetUnread] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState<ToShipTab>("ALL");
  const [sortBy, setSortBy] = useState<SortMode>("DATE_ASC");
  const [filterOpen, setFilterOpen] = useState(false);

  const [addressOrder, setAddressOrder] = useState<SupplierOrderRecord | null>(null);
  const [dispatchOrder, setDispatchOrder] = useState<SupplierOrderRecord | null>(null);
  const [courierDraft, setCourierDraft] = useState("");
  const [trackingDraft, setTrackingDraft] = useState("");
  const [noteDraft, setNoteDraft] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notificationsOpen, setNotificationsOpen] = useState(false);

  const supplierOrgId = membership?.organizationId || membership?.organization?.id || "";

  const notify = (title: string, msg: string) => {
    if (typeof window !== "undefined") window.alert(`${title}: ${msg}`);
  };

  const load = useCallback(
    async (quiet = false) => {
      if (!quiet) setLoading(true);
      else setRefreshing(true);
      setError("");
      try {
        const data = await fetchSupplierOrdersDataset(supplierOrgId);
        const readyOrders = data.orders.filter((o) => SUPPLIER_TO_SHIP_STATUSES.has(o.status));
        setOrders(readyOrders);
        setDatasetUnread(data.unreadNotifications);
        setAddressOrder((curr) => (curr ? readyOrders.find((o) => o.id === curr.id) || curr : null));
        setDispatchOrder((curr) => (curr ? readyOrders.find((o) => o.id === curr.id) || curr : null));
      } catch (e) {
        setError(e instanceof Error ? e.message : "Unable to load To Ship orders.");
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
      ALL: orders.length,
      URGENT: orders.filter((o) => isUrgentDispatch(o.expectedDate)).length,
      ADDRESS_PENDING: orders.filter((o) => o.deliveryAddressStatus !== "CONFIRMED").length,
    }),
    [orders]
  );

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = orders.filter((order) => {
      if (tab === "URGENT" && !isUrgentDispatch(order.expectedDate)) return false;
      if (tab === "ADDRESS_PENDING" && order.deliveryAddressStatus === "CONFIRMED") return false;
      if (!q) return true;
      const summary = getOrderPrimarySummary(order);
      return [
        order.poNumber,
        order.buyer?.name || "",
        summary.title,
        ...(order.items || []).map((i) => i.name),
      ].some((v) => v.toLowerCase().includes(q));
    });

    if (sortBy === "NEWEST") {
      return [...list].sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
    }
    if (sortBy === "AMOUNT_DESC") {
      return [...list].sort((a, b) => Number(b.totalAmount || 0) - Number(a.totalAmount || 0));
    }
    return [...list].sort(
      (a, b) =>
        new Date(a.expectedDate || a.createdAt).getTime() -
        new Date(b.expectedDate || b.createdAt).getTime()
    );
  }, [orders, search, tab, sortBy]);

  const handleRequestAddress = async (order: SupplierOrderRecord) => {
    try {
      setBusyId(order.id);
      await requestBuyerDeliveryAddress(order.id);
      await load(true);
      notify("Address Requested", "The buyer has been notified to submit their delivery address.");
    } catch (e) {
      notify("Unable to request address", e instanceof Error ? e.message : "Please try again.");
    } finally {
      setBusyId(null);
    }
  };

  const handleDispatch = async () => {
    if (!dispatchOrder) return;
    if (dispatchOrder.deliveryAddressStatus !== "CONFIRMED") {
      notify(
        "Delivery Address Needed",
        "Please request and confirm the buyer delivery address before dispatching."
      );
      return;
    }
    const tracking = trackingDraft.trim();
    const courier = courierDraft.trim();
    const noteParts = [
      courier ? `Courier: ${courier}` : null,
      tracking ? `Tracking: ${tracking}` : null,
      noteDraft.trim() || "Supplier dispatched shipment after buyer delivery address confirmation.",
    ].filter(Boolean);

    try {
      setBusyId(dispatchOrder.id);
      await updateSupplierOrderStatus(dispatchOrder.id, {
        status: "DISPATCHED",
        ...(tracking ? { trackingNumber: tracking } : {}),
        note: noteParts.join(" | "),
      });
      const po = dispatchOrder.poNumber;
      setDispatchOrder(null);
      setCourierDraft("");
      setTrackingDraft("");
      setNoteDraft("");
      await load(true);
      notify("Shipment Dispatched", `PO #${po} is now marked as Shipped.`);
    } catch (e) {
      notify("Dispatch failed", e instanceof Error ? e.message : "Please try again.");
    } finally {
      setBusyId(null);
    }
  };

  const unreadBadgeCount = liveUnreadCount || datasetUnread;

  return (
    <section className="md:hidden -mx-4 -mt-4 min-h-[calc(100dvh-64px)] bg-[#FDFCF8] pb-8 text-[#17181C]">
      <SupplierOrdersMobileHeader
        title="To Ship Orders"
        subtitle="Orders ready for dispatch"
        unreadCount={unreadBadgeCount}
        onOpenNotifications={() => setNotificationsOpen(true)}
      />

      {loading && !orders.length ? (
        <div className="space-y-3 px-4 pt-3">
          {[1, 2].map((i) => (
            <div key={i} className="h-56 animate-pulse rounded-[16px] border border-[#E9DCCB] bg-white p-3" />
          ))}
        </div>
      ) : error && !orders.length ? (
        <div className="flex flex-col items-center justify-center px-4 py-14 text-center">
          <svg viewBox="0 0 24 24" className="h-9 w-9" fill="none" aria-hidden="true">
            <path
              d="M19.35 10.04C18.67 6.59 15.64 4 12 4C9.11 4 6.6 5.64 5.35 8.04C2.34 8.36 0 10.91 0 14C0 17.31 2.69 20 6 20H19C21.76 20 24 17.76 24 15C24 12.36 21.95 10.22 19.35 10.04ZM19 18H6C3.79 18 2 16.21 2 14C2 11.95 3.53 10.24 5.56 10.03L6.63 9.92L7.13 8.97C8.08 7.14 9.94 6 12 6C14.62 6 16.88 7.86 17.39 10.43L17.69 11.93L19.22 12.04C20.78 12.14 22 13.45 22 15C22 16.65 20.65 18 19 18ZM11 10H13V14H11V10ZM11 15H13V17H11V15Z"
              fill="#8F877D"
            />
          </svg>
          <p className="mt-2.5 text-[14.5px] font-semibold text-[#17181C]">Unable to load To Ship Orders</p>
          <p className="mt-1 text-[12.5px] leading-[18px] text-[#5C5852]">{error}</p>
          <button
            type="button"
            onClick={() => void load(false)}
            className="mt-4 min-h-[42px] rounded-[12px] bg-[#D68B0E] px-5 text-[13.5px] font-semibold text-white"
          >
            Try Again
          </button>
        </div>
      ) : (
        <div className="px-4 pt-3 space-y-3">
          <SupplierOrdersSearchBar
            search={search}
            onChangeSearch={setSearch}
            placeholder="Search by PO No., Buyer or Product"
            onPressFilter={() => setFilterOpen(true)}
            filterIcon="funnel"
            filterActive={sortBy !== "DATE_ASC"}
          />

          {/* 3 Equal-Width Soft Active Pills matching reference */}
          <div className="flex gap-2" role="tablist">
            {(
              [
                { key: "ALL" as const, label: "All", count: counts.ALL },
                { key: "URGENT" as const, label: "Urgent", count: counts.URGENT },
                { key: "ADDRESS_PENDING" as const, label: "Address Pending", count: counts.ADDRESS_PENDING },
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
                  className={`flex-1 min-w-0 truncate rounded-[10px] border px-2 py-[9px] text-[12.5px] font-bold transition ${
                    active
                      ? "border-[#E9DCCB] bg-[#F8E0C8] text-[#D68B0E]"
                      : "border-[#E9DCCB] bg-white text-[#3F3D39]"
                  }`}
                >
                  {t.label} ({t.count})
                </button>
              );
            })}
          </div>

          {refreshing && (
            <p className="text-center text-[11px] font-medium text-[#8F877D]">Refreshing orders...</p>
          )}

          {filteredOrders.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-[16px] border border-[#E9DCCB] bg-white px-6 py-8 text-center shadow-[0_2px_6px_rgba(23,24,28,0.03)]">
              <TruckOutlineIcon className="h-[38px] w-[38px]" color="#8F877D" />
              <p className="mt-2.5 text-[15.5px] font-extrabold text-[#17181C]">No orders ready to ship</p>
              <p className="mt-1 text-[13px] leading-[19px] text-[#5C5852]">
                Orders whose quality checks have been approved by the buyer will appear here for dispatch.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredOrders.map((order) => {
                const summary = getOrderPrimarySummary(order);
                const addressConfirmed = order.deliveryAddressStatus === "CONFIRMED";
                const addressRequested = order.deliveryAddressStatus === "REQUESTED";
                const daysLabel = formatDaysRemaining(order.expectedDate);

                return (
                  <article
                    key={order.id}
                    className="rounded-[16px] border border-[#E9DCCB] bg-white p-[14px] shadow-[0_2px_6px_rgba(23,24,28,0.03)] space-y-2.5"
                  >
                    {/* Header Row */}
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="min-w-0 flex-1">
                        <h2 className="truncate text-[16px] font-extrabold text-[#17181C]">
                          PO #{order.poNumber}
                        </h2>
                        <p className="mt-0.5 text-[12px] text-[#5C5852]">
                          Placed on {formatSupplierDate(order.createdAt)}
                        </p>
                      </div>
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-[20px] bg-[#F8E0C8] px-2.5 py-1 text-[12px] font-bold text-[#D68B0E]">
                        <TruckOutlineIcon className="h-[14px] w-[14px]" color="#D68B0E" />
                        To Ship
                      </span>
                    </div>

                    {/* Product Row */}
                    <div className="flex items-center gap-3">
                      <div className="flex h-[68px] w-[68px] shrink-0 items-center justify-center overflow-hidden rounded-[12px] border border-[#E9DCCB] bg-[#FDFCF8] p-1">
                        {summary.imageUri ? (
                          <img src={summary.imageUri} alt={summary.title} className="h-full w-full object-contain" />
                        ) : (
                          <FallbackGarmentIcon size={30} />
                        )}
                      </div>
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <p className="truncate text-[15px] font-bold text-[#17181C]">{summary.title}</p>
                        <p className="truncate text-[12.5px] text-[#5C5852]">Ref: {summary.subtitleCode}</p>
                        <p className="text-[12.5px] text-[#5C5852]">
                          Qty: {summary.totalQty.toLocaleString("en-IN")} pcs
                        </p>
                      </div>
                      <span className="shrink-0 text-[16px] font-extrabold text-[#17181C]">
                        {formatSupplierMoney(order.totalAmount, order.currency)}
                      </span>
                    </div>

                    {/* Key-Value Details Table */}
                    <div className="border-t border-[#F3EADB] pt-1 divide-y divide-[#F3EADB]">
                      <Link
                        href={`/production?orderId=${encodeURIComponent(order.id)}`}
                        className="flex min-h-[34px] items-center justify-between gap-2 py-1.5"
                      >
                        <div className="flex items-center gap-1.5 text-[12.5px] text-[#3F3D39]">
                          <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" fill="none" aria-hidden="true">
                            <path
                              d="M12 5.9C13.16 5.9 14.1 6.84 14.1 8C14.1 9.16 13.16 10.1 12 10.1C10.84 10.1 9.9 9.16 9.9 8C9.9 6.84 10.84 5.9 12 5.9ZM12 14.9C14.97 14.9 18.1 16.36 18.1 17V18.1H5.9V17C5.9 16.36 9.03 14.9 12 14.9ZM12 4C9.79 4 8 5.79 8 8C8 10.21 9.79 12 12 12C14.21 12 16 10.21 16 8C16 5.79 14.21 4 12 4ZM12 13C9.33 13 4 14.34 4 17V20H20V17C20 14.34 14.67 13 12 13Z"
                              fill="#3F3D39"
                            />
                          </svg>
                          <span>Buyer</span>
                        </div>
                        <div className="flex items-center gap-0.5 min-w-0">
                          <span className="truncate text-[13px] font-bold text-[#17181C]">
                            {order.buyer?.name || "Enterprise Buyer"}
                          </span>
                          <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0 text-[#5C5852]" fill="none" aria-hidden="true">
                            <path d="M10 6L8.59 7.41L13.17 12L8.59 16.59L10 18L16 12L10 6Z" fill="currentColor" />
                          </svg>
                        </div>
                      </Link>

                      <div className="flex min-h-[34px] items-center justify-between gap-2 py-1.5">
                        <div className="flex items-center gap-1.5 text-[12.5px] text-[#3F3D39]">
                          <TruckOutlineIcon className="h-4 w-4 shrink-0" color="#3F3D39" />
                          <span>Dispatch Status</span>
                        </div>
                        <span className="rounded-full bg-[#E8F6EF] px-2.5 py-[3px] text-[11.5px] font-bold text-[#008F55]">
                          Ready to Dispatch
                        </span>
                      </div>

                      <div className="flex min-h-[34px] items-center justify-between gap-2 py-1.5">
                        <div className="flex items-center gap-1.5 text-[12.5px] text-[#3F3D39]">
                          <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" fill="none" aria-hidden="true">
                            <path
                              d="M12 2C8.13 2 5 5.13 5 9C5 14.25 12 22 12 22C12 22 19 14.25 19 9C19 5.13 15.87 2 12 2ZM12 11.5C10.62 11.5 9.5 10.38 9.5 9C9.5 7.62 10.62 6.5 12 6.5C13.38 6.5 14.5 7.62 14.5 9C14.5 10.38 13.38 11.5 12 11.5Z"
                              fill="#3F3D39"
                            />
                          </svg>
                          <span>Delivery Address</span>
                        </div>
                        {addressConfirmed ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#E8F6EF] px-2.5 py-[3px] text-[11.5px] font-bold text-[#008F55]">
                            <svg viewBox="0 0 24 24" className="h-[13px] w-[13px]" fill="none" aria-hidden="true">
                              <path
                                d="M12 2C6.48 2 2 6.48 2 12C2 17.52 6.48 22 12 22C17.52 22 22 17.52 22 12C22 6.48 17.52 2 12 2ZM10 17L5 12L6.41 10.59L10 14.17L17.59 6.58L19 8L10 17Z"
                                fill="#008F55"
                              />
                            </svg>
                            Address Confirmed
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#FEF3C7] px-2.5 py-[3px] text-[11.5px] font-bold text-[#92400E]">
                            {addressRequested ? "Requested · Pending" : "Address Pending"}
                          </span>
                        )}
                      </div>

                      <div className="flex min-h-[34px] items-center justify-between gap-2 py-1.5">
                        <div className="flex items-center gap-1.5 text-[12.5px] text-[#3F3D39]">
                          <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" fill="none" aria-hidden="true">
                            <path
                              d="M19 4H18V2H16V4H8V2H6V4H5C3.89 4 3 4.9 3 6V20C3 21.1 3.89 22 5 22H19C20.1 22 21 21.1 21 20V6C21 4.9 20.1 4 19 4ZM19 20H5V10H19V20ZM19 8H5V6H19V8Z"
                              fill="#3F3D39"
                            />
                          </svg>
                          <span>Target Dispatch Date</span>
                        </div>
                        <span className="text-[12.5px] font-bold text-[#17181C]">
                          {formatSupplierDate(order.expectedDate)}{" "}
                          {daysLabel && <span className="text-[#D68B0E]">{daysLabel}</span>}
                        </span>
                      </div>
                    </div>

                    {/* 3-Button Action Row */}
                    <div className="flex gap-2 pt-0.5">
                      <button
                        type="button"
                        onClick={() => setAddressOrder(order)}
                        className="flex min-h-[42px] flex-1 items-center justify-center rounded-[10px] border border-[#E9DCCB] bg-white px-1.5 py-1.5 text-center text-[11.5px] font-bold leading-tight text-[#D68B0E] active:opacity-80"
                      >
                        View Delivery Address
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setCourierDraft("");
                          setTrackingDraft("");
                          setNoteDraft("");
                          setDispatchOrder(order);
                        }}
                        className="flex min-h-[42px] flex-[1.15] items-center justify-center gap-1 rounded-[10px] bg-[#D68B0E] px-2 py-1.5 text-center text-[11.5px] font-bold leading-tight text-white active:opacity-85"
                      >
                        <TruckOutlineIcon className="h-4 w-4 shrink-0" color="#FFFFFF" />
                        <span>Dispatch Shipment</span>
                      </button>

                      <Link
                        href={`/payments?orderId=${encodeURIComponent(order.id)}`}
                        className="flex min-h-[42px] flex-1 items-center justify-center rounded-[10px] border border-[#E9DCCB] bg-white px-1.5 py-1.5 text-center text-[11.5px] font-bold leading-tight text-[#D68B0E] active:opacity-80"
                      >
                        View Payment Status
                      </Link>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Sort Bottom Sheet */}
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
              <h3 className="text-[16px] font-extrabold text-[#17181C]">Sort To Ship Orders</h3>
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
                ["DATE_ASC", "Earliest Target Dispatch Date"],
                ["NEWEST", "Newest Purchase Order"],
                ["AMOUNT_DESC", "Highest Order Value"],
              ] as const
            ).map(([key, label]) => {
              const selected = sortBy === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    setSortBy(key);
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

      {/* Delivery Address Viewer / Request Modal */}
      {addressOrder && (
        <div
          className="fixed inset-0 z-[85] flex items-end bg-[#111827]/45"
          role="dialog"
          aria-modal="true"
          onClick={() => setAddressOrder(null)}
        >
          <div
            className="w-full rounded-t-[22px] bg-white px-[18px] pt-2.5 pb-7 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[#E9DCCB]" />
            <div className="flex items-center justify-between border-b border-[#F3EADB] pb-3">
              <h3 className="text-[16px] font-extrabold text-[#17181C]">
                Delivery Address · PO #{addressOrder.poNumber}
              </h3>
              <button type="button" onClick={() => setAddressOrder(null)} aria-label="Close">
                <svg viewBox="0 0 24 24" className="h-[22px] w-[22px] text-[#5C5852]" fill="none" aria-hidden="true">
                  <path
                    d="M19 6.41L17.59 5L12 10.59L6.41 5L5 6.41L10.59 12L5 17.59L6.41 19L12 13.41L17.59 19L19 17.59L13.41 12L19 6.41Z"
                    fill="currentColor"
                  />
                </svg>
              </button>
            </div>
            {addressOrder.deliveryAddressStatus === "CONFIRMED" ? (
              <div className="mt-3 rounded-[12px] border border-[#B6E0CB] bg-[#E8F6EF] p-3.5 space-y-1.5">
                <p className="text-[14px] font-extrabold text-[#008F55]">
                  {addressOrder.deliveryRecipientName || "Buyer Recipient"} ·{" "}
                  {addressOrder.deliveryPhone || "—"}
                </p>
                <p className="text-[13px] leading-[19px] text-[#008F55]">
                  {[
                    addressOrder.deliveryAddressLine,
                    addressOrder.deliveryCity,
                    addressOrder.deliveryState,
                    addressOrder.deliveryPostalCode,
                    addressOrder.deliveryCountry,
                  ]
                    .filter(Boolean)
                    .join(", ")}
                </p>
                {addressOrder.deliveryLatitude != null && addressOrder.deliveryLongitude != null && (
                  <a
                    href={`https://www.google.com/maps/search/?api=1&query=${addressOrder.deliveryLatitude},${addressOrder.deliveryLongitude}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-block pt-1 text-[13px] font-bold text-[#D68B0E] underline"
                  >
                    Open Location Pin in Maps
                  </a>
                )}
              </div>
            ) : (
              <div className="mt-3 rounded-[12px] border border-[#FDE68A] bg-[#FFFBEB] p-3.5 space-y-2">
                <p className="text-[14px] font-extrabold text-[#92400E]">
                  Buyer delivery address not submitted yet
                </p>
                <p className="text-[12.5px] leading-[18px] text-[#92400E]">
                  {addressOrder.deliveryAddressStatus === "REQUESTED"
                    ? "You have already requested the delivery address. The buyer has been notified to submit it."
                    : "Request the delivery address from the buyer before dispatching this order."}
                </p>
                <button
                  type="button"
                  disabled={busyId === addressOrder.id || addressOrder.deliveryAddressStatus === "REQUESTED"}
                  onClick={() => void handleRequestAddress(addressOrder)}
                  className="flex min-h-[44px] w-full items-center justify-center rounded-[11px] bg-[#D68B0E] text-[13.5px] font-bold text-white disabled:opacity-55"
                >
                  {busyId === addressOrder.id
                    ? "Requesting..."
                    : addressOrder.deliveryAddressStatus === "REQUESTED"
                      ? "Address Requested"
                      : "Request Buyer Address"}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Dispatch Shipment Modal */}
      {dispatchOrder && (
        <div
          className="fixed inset-0 z-[85] flex items-end bg-[#111827]/45"
          role="dialog"
          aria-modal="true"
          onClick={() => setDispatchOrder(null)}
        >
          <div
            className="w-full rounded-t-[22px] bg-white px-[18px] pt-2.5 pb-7 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[#E9DCCB]" />
            <div className="flex items-center justify-between border-b border-[#F3EADB] pb-3">
              <h3 className="text-[16px] font-extrabold text-[#17181C]">
                Dispatch Shipment · PO #{dispatchOrder.poNumber}
              </h3>
              <button type="button" onClick={() => setDispatchOrder(null)} aria-label="Close">
                <svg viewBox="0 0 24 24" className="h-[22px] w-[22px] text-[#5C5852]" fill="none" aria-hidden="true">
                  <path
                    d="M19 6.41L17.59 5L12 10.59L6.41 5L5 6.41L10.59 12L5 17.59L6.41 19L12 13.41L17.59 19L19 17.59L13.41 12L19 6.41Z"
                    fill="currentColor"
                  />
                </svg>
              </button>
            </div>

            {dispatchOrder.deliveryAddressStatus !== "CONFIRMED" ? (
              <div className="mt-3 rounded-[12px] border border-[#FDE68A] bg-[#FFFBEB] p-3.5 space-y-2">
                <p className="text-[14px] font-extrabold text-[#92400E]">Buyer delivery address required</p>
                <p className="text-[12.5px] leading-[18px] text-[#92400E]">
                  Request the delivery address from the buyer first. Dispatch unlocks automatically once submitted.
                </p>
                <button
                  type="button"
                  disabled={busyId === dispatchOrder.id || dispatchOrder.deliveryAddressStatus === "REQUESTED"}
                  onClick={() => void handleRequestAddress(dispatchOrder)}
                  className="flex min-h-[44px] w-full items-center justify-center rounded-[11px] bg-[#D68B0E] text-[13.5px] font-bold text-white disabled:opacity-55"
                >
                  {busyId === dispatchOrder.id
                    ? "Requesting..."
                    : dispatchOrder.deliveryAddressStatus === "REQUESTED"
                      ? "Address Requested · Waiting for Buyer"
                      : "Request Buyer Address"}
                </button>
              </div>
            ) : (
              <div className="space-y-2.5 pt-3">
                <div>
                  <label className="block text-[12.5px] font-bold text-[#3F3D39] mb-1">
                    Courier / Logistics Partner (Optional)
                  </label>
                  <input
                    value={courierDraft}
                    onChange={(e) => setCourierDraft(e.target.value)}
                    placeholder="e.g. BlueDart, Delhivery, SafeExpress"
                    className="min-h-[44px] w-full rounded-[10px] border border-[#E9DCCB] px-3 text-[13.5px] text-[#17181C] outline-none focus:border-[#D68B0E]"
                  />
                </div>
                <div>
                  <label className="block text-[12.5px] font-bold text-[#3F3D39] mb-1">
                    Tracking / AWB Number (Optional)
                  </label>
                  <input
                    value={trackingDraft}
                    onChange={(e) => setTrackingDraft(e.target.value)}
                    placeholder="Enter tracking number"
                    className="min-h-[44px] w-full rounded-[10px] border border-[#E9DCCB] px-3 text-[13.5px] text-[#17181C] outline-none focus:border-[#D68B0E]"
                  />
                </div>
                <div>
                  <label className="block text-[12.5px] font-bold text-[#3F3D39] mb-1">
                    Dispatch Note (Optional)
                  </label>
                  <input
                    value={noteDraft}
                    onChange={(e) => setNoteDraft(e.target.value)}
                    placeholder="Packing cartons, challan or invoice reference"
                    className="min-h-[44px] w-full rounded-[10px] border border-[#E9DCCB] px-3 text-[13.5px] text-[#17181C] outline-none focus:border-[#D68B0E]"
                  />
                </div>
                <button
                  type="button"
                  disabled={busyId === dispatchOrder.id}
                  onClick={() => void handleDispatch()}
                  className="mt-1 flex min-h-[44px] w-full items-center justify-center rounded-[11px] bg-[#D68B0E] text-[13.5px] font-bold text-white disabled:opacity-70"
                >
                  {busyId === dispatchOrder.id ? "Dispatching..." : "Confirm & Mark Dispatched"}
                </button>
              </div>
            )}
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
