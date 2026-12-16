"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/hooks/useAuth";
import { useNotifications } from "@/hooks/useNotifications";
import { useRealtimeSync } from "@/hooks/useRealtimeSync";
import {
  extractShippingCarrier,
  fetchSupplierOrdersDataset,
  formatSupplierDate,
  formatSupplierMoney,
  getOrderPrimarySummary,
  SUPPLIER_SHIPPED_STATUSES,
  SupplierOrderRecord,
} from "./supplierOrderService";
import {
  FallbackGarmentIcon,
  SupplierNotificationsSheet,
  SupplierOrdersMobileHeader,
  SupplierOrdersSearchBar,
} from "./SupplierOrdersMobileChrome";

type ShippedFilter = "ALL" | "IN_TRANSIT" | "DELIVERED";

function shortDayMonth(value?: string | null): string {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short" });
}

export function SupplierShippedMobileView() {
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
  const [stageCounts, setStageCounts] = useState({
    newCount: 0,
    inProductionCount: 0,
    toShipCount: 0,
    shippedCount: 0,
    returnsCount: 0,
  });
  const [datasetUnread, setDatasetUnread] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<ShippedFilter>("ALL");
  const [filterOpen, setFilterOpen] = useState(false);
  const [trackOrder, setTrackOrder] = useState<SupplierOrderRecord | null>(null);
  const [copiedPo, setCopiedPo] = useState<string | null>(null);
  const [notificationsOpen, setNotificationsOpen] = useState(false);

  const supplierOrgId = membership?.organizationId || membership?.organization?.id || "";

  const load = useCallback(
    async (quiet = false) => {
      if (!quiet) setLoading(true);
      else setRefreshing(true);
      setError("");
      try {
        const data = await fetchSupplierOrdersDataset(supplierOrgId);
        const shippedList = data.orders.filter((o) => SUPPLIER_SHIPPED_STATUSES.has(o.status));
        setOrders(shippedList);
        setStageCounts(data.stageCounts);
        setDatasetUnread(data.unreadNotifications);
        setTrackOrder((curr) => (curr ? shippedList.find((o) => o.id === curr.id) || curr : null));
      } catch (e) {
        setError(e instanceof Error ? e.message : "Unable to load shipped orders.");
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

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((order) => {
      const isDelivered = ["DELIVERED", "COMPLETED"].includes(order.status);
      if (statusFilter === "IN_TRANSIT" && isDelivered) return false;
      if (statusFilter === "DELIVERED" && !isDelivered) return false;
      if (!q) return true;
      const summary = getOrderPrimarySummary(order);
      return [
        order.poNumber,
        order.buyer?.name || "",
        order.trackingNumber || "",
        summary.title,
        ...(order.items || []).map((i) => i.name),
      ].some((v) => v.toLowerCase().includes(q));
    });
  }, [orders, search, statusFilter]);

  const copyTracking = async (trackingNo: string, poNumber: string) => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      try {
        await navigator.clipboard.writeText(trackingNo);
        setCopiedPo(poNumber);
        setTimeout(() => setCopiedPo((prev) => (prev === poNumber ? null : prev)), 2000);
        return;
      } catch {
        // Fallback alert
      }
    }
    if (typeof window !== "undefined") {
      window.alert(`Tracking · PO #${poNumber}: ${trackingNo}`);
    }
  };

  const stageNavTabs = [
    { key: "new", label: "New", count: stageCounts.newCount, route: "/orders?stage=new" },
    {
      key: "prod",
      label: "In Production",
      count: stageCounts.inProductionCount,
      route: "/orders?stage=in-production",
    },
    { key: "toship", label: "To Ship", count: stageCounts.toShipCount, route: "/orders?stage=to-ship" },
    {
      key: "shipped",
      label: "Shipped",
      count: stageCounts.shippedCount,
      route: "/orders?stage=shipped",
      active: true,
    },
    { key: "returns", label: "Returns", count: stageCounts.returnsCount, route: "/orders?stage=returns" },
  ];

  const unreadBadgeCount = liveUnreadCount || datasetUnread;

  return (
    <section className="md:hidden -mx-4 -mt-4 min-h-[calc(100dvh-64px)] bg-[#FDFCF8] pb-8 text-[#17181C]">
      <SupplierOrdersMobileHeader
        title="Shipped Orders"
        subtitle="Orders that have been dispatched to the buyer."
        unreadCount={unreadBadgeCount}
        onOpenNotifications={() => setNotificationsOpen(true)}
      />

      {loading && !orders.length ? (
        <div className="space-y-3 px-3.5 pt-3.5">
          {[1, 2].map((i) => (
            <div key={i} className="h-60 animate-pulse rounded-[16px] border border-[#E9DCCB] bg-white p-3" />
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
          <p className="mt-2.5 text-[14.5px] font-semibold text-[#17181C]">Unable to load Shipped Orders</p>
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
            placeholder="Search by PO number, buyer or product"
            onPressFilter={() => setFilterOpen(true)}
            filterIcon="funnel"
            filterActive={statusFilter !== "ALL"}
          />

          {/* 5-Stage Horizontal Stage Switcher Strip matching reference screenshot */}
          <div className="flex items-center gap-1.5 overflow-x-auto rounded-[12px] border border-[#E9DCCB] bg-white p-[5px] no-scrollbar">
            {stageNavTabs.map((st) => (
              <button
                key={st.key}
                type="button"
                onClick={() => {
                  if (!st.active) router.replace(st.route);
                }}
                className={`flex shrink-0 items-center gap-1.5 rounded-[9px] px-2.5 py-[7px] transition ${
                  st.active ? "bg-[#D68B0E]" : "hover:bg-[#FDF6EA]"
                }`}
              >
                <span
                  className={`text-[12px] font-bold whitespace-nowrap ${
                    st.active ? "text-white" : "text-[#3F3D39]"
                  }`}
                >
                  {st.label}
                </span>
                <span
                  className={`rounded-[10px] px-1.5 py-[1px] text-[11px] font-extrabold ${
                    st.active ? "bg-white/25 text-white" : "bg-[#FDFCF8] text-[#D68B0E]"
                  }`}
                >
                  {st.count}
                </span>
              </button>
            ))}
          </div>

          {refreshing && (
            <p className="text-center text-[11px] font-medium text-[#8F877D]">Refreshing orders...</p>
          )}

          {filteredOrders.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-[16px] border border-[#E9DCCB] bg-white px-6 py-8 text-center shadow-[0_2px_6px_rgba(23,24,28,0.03)]">
              <svg viewBox="0 0 24 24" className="h-[38px] w-[38px]" fill="none" aria-hidden="true">
                <path
                  d="M3 5C1.9 5 1 5.9 1 7V17H3C3 18.66 4.34 20 6 20C7.66 20 9 18.66 9 17H15C15 18.66 16.34 20 18 20C19.66 20 21 18.66 21 17H23V12L20 8H16V5H3ZM16 10H19L21 12.6V15H16V10Z"
                  fill="#8F877D"
                />
              </svg>
              <p className="mt-2.5 text-[15.5px] font-extrabold text-[#17181C]">No shipped orders found</p>
              <p className="mt-1 text-[13px] leading-[19px] text-[#5C5852]">
                Orders you dispatch to buyers will appear here with shipment tracking details.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredOrders.map((order) => {
                const summary = getOrderPrimarySummary(order);
                const isDelivered = ["DELIVERED", "COMPLETED"].includes(order.status);
                const dispatchDateVal = order.dispatchDate || order.updatedAt || order.createdAt;
                const carrier = extractShippingCarrier(order);
                const tracking = order.trackingNumber || "Pending AWB";

                const steps = [
                  { label: "Dispatched", date: shortDayMonth(dispatchDateVal), state: "done" as const },
                  {
                    label: "In Transit",
                    date: shortDayMonth(dispatchDateVal),
                    state: isDelivered ? ("done" as const) : ("active" as const),
                  },
                  {
                    label: "Out for Delivery",
                    date: isDelivered ? shortDayMonth(order.deliveryDate) : "—",
                    state: isDelivered ? ("done" as const) : ("pending" as const),
                  },
                  {
                    label: "Delivered",
                    date: isDelivered ? shortDayMonth(order.deliveryDate || order.updatedAt) : "—",
                    state: isDelivered ? ("done" as const) : ("pending" as const),
                  },
                ];

                return (
                  <article
                    key={order.id}
                    className="rounded-[16px] border border-[#E9DCCB] bg-white p-[14px] shadow-[0_2px_6px_rgba(23,24,28,0.03)] space-y-2.5"
                  >
                    {/* Header Row */}
                    <Link
                      href={`/production?orderId=${encodeURIComponent(order.id)}`}
                      className="flex items-center gap-2.5"
                    >
                      <div className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-[10px] bg-[#F8E0C8] text-[#D68B0E]">
                        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" aria-hidden="true">
                          <path
                            d="M12 2L20.5 6.9V17.1L12 22L3.5 17.1V6.9L12 2ZM12 4.3L5.6 8L12 11.7L18.4 8L12 4.3ZM5.5 10.2V15.9L11 19.1V13.4L5.5 10.2ZM13 19.1L18.5 15.9V10.2L13 13.4V19.1Z"
                            fill="#D68B0E"
                          />
                        </svg>
                      </div>
                      <div className="min-w-0 flex-1">
                        <h2 className="truncate text-[15px] font-extrabold text-[#17181C]">
                          PO #{order.poNumber}
                        </h2>
                        <p className="truncate text-[12.5px] text-[#5C5852]">
                          Buyer: {order.buyer?.name || "Enterprise Buyer"}
                        </p>
                      </div>
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#E8F6EF] px-2.5 py-1 text-[11.5px] font-bold text-[#008F55]">
                        <svg viewBox="0 0 24 24" className="h-[14px] w-[14px]" fill="none" aria-hidden="true">
                          <path
                            d="M3 5C1.9 5 1 5.9 1 7V17H3C3 18.66 4.34 20 6 20C7.66 20 9 18.66 9 17H15C15 18.66 16.34 20 18 20C19.66 20 21 18.66 21 17H23V12L20 8H16V5H3ZM3 7H14V15H8.5C8 14.39 7.06 14 6 14C4.94 14 4 14.39 3.5 15H3V7ZM16 10H19L21 12.6V15H20.5C20 14.39 19.06 14 18 14C16.94 14 16 14.39 15.5 15H16V10Z"
                            fill="#008F55"
                          />
                        </svg>
                        {isDelivered ? "Delivered" : "Shipped"}
                      </span>
                      <svg viewBox="0 0 24 24" className="h-[18px] w-[18px] shrink-0 text-[#5C5852]" fill="none" aria-hidden="true">
                        <path d="M10 6L8.59 7.41L13.17 12L8.59 16.59L10 18L16 12L10 6Z" fill="currentColor" />
                      </svg>
                    </Link>

                    {/* Inner Product Box */}
                    <div className="flex items-center gap-2.5 rounded-[12px] border border-[#E9DCCB]/70 bg-[#FDFCF8] p-[9px]">
                      <div className="flex h-[54px] w-[54px] shrink-0 items-center justify-center overflow-hidden rounded-[10px] border border-[#E9DCCB] bg-white p-[3px]">
                        {summary.imageUri ? (
                          <img src={summary.imageUri} alt={summary.title} className="h-full w-full object-contain" />
                        ) : (
                          <FallbackGarmentIcon size={26} />
                        )}
                      </div>
                      <div className="min-w-0 flex-1 space-y-[3px]">
                        <p className="truncate text-[14px] font-bold text-[#17181C]">{summary.title}</p>
                        <p className="text-[12.5px] text-[#3F3D39]">
                          Qty: {summary.totalQty.toLocaleString("en-IN")} pcs &nbsp;|&nbsp; Amount:{" "}
                          <strong className="font-extrabold text-[#17181C]">
                            {formatSupplierMoney(order.totalAmount, order.currency)}
                          </strong>
                        </p>
                      </div>
                    </div>

                    {/* 3-Column Shipment Metadata */}
                    <div className="flex items-center py-1">
                      <div className="flex flex-1 items-start gap-1.5 min-w-0 px-0.5">
                        <svg viewBox="0 0 24 24" className="mt-0.5 h-[15px] w-[15px] shrink-0 text-[#5C5852]" fill="none" aria-hidden="true">
                          <path
                            d="M19 4H18V2H16V4H8V2H6V4H5C3.89 4 3 4.9 3 6V20C3 21.1 3.89 22 5 22H19C20.1 22 21 21.1 21 20V6C21 4.9 20.1 4 19 4ZM19 20H5V10H19V20ZM19 8H5V6H19V8Z"
                            fill="currentColor"
                          />
                        </svg>
                        <div className="min-w-0 flex-1">
                          <p className="text-[10.5px] text-[#5C5852]">Dispatch Date</p>
                          <p className="truncate text-[11.5px] font-bold text-[#17181C]">
                            {formatSupplierDate(dispatchDateVal)}
                          </p>
                        </div>
                      </div>

                      <div className="mx-1 h-7 w-[1px] shrink-0 bg-[#E9DCCB]" />

                      <div className="flex flex-1 items-start gap-1.5 min-w-0 px-0.5">
                        <svg viewBox="0 0 24 24" className="mt-0.5 h-[15px] w-[15px] shrink-0 text-[#5C5852]" fill="none" aria-hidden="true">
                          <path
                            d="M3 5C1.9 5 1 5.9 1 7V17H3C3 18.66 4.34 20 6 20C7.66 20 9 18.66 9 17H15C15 18.66 16.34 20 18 20C19.66 20 21 18.66 21 17H23V12L20 8H16V5H3ZM16 10H19L21 12.6V15H16V10Z"
                            fill="currentColor"
                          />
                        </svg>
                        <div className="min-w-0 flex-1">
                          <p className="text-[10.5px] text-[#5C5852]">Shipping Via</p>
                          <p className="truncate text-[11.5px] font-bold text-[#17181C]">{carrier}</p>
                        </div>
                      </div>

                      <div className="mx-1 h-7 w-[1px] shrink-0 bg-[#E9DCCB]" />

                      <div className="flex flex-1 items-start gap-1.5 min-w-0 px-0.5">
                        <svg viewBox="0 0 24 24" className="mt-0.5 h-[15px] w-[15px] shrink-0 text-[#5C5852]" fill="none" aria-hidden="true">
                          <path
                            d="M12 2L20.5 6.9V17.1L12 22L3.5 17.1V6.9L12 2ZM12 4.3L5.6 8L12 11.7L18.4 8L12 4.3ZM5.5 10.2V15.9L11 19.1V13.4L5.5 10.2ZM13 19.1L18.5 15.9V10.2L13 13.4V19.1Z"
                            fill="currentColor"
                          />
                        </svg>
                        <div className="min-w-0 flex-1">
                          <p className="text-[10.5px] text-[#5C5852]">Tracking No.</p>
                          <button
                            type="button"
                            onClick={() =>
                              order.trackingNumber &&
                              void copyTracking(order.trackingNumber, order.poNumber)
                            }
                            className="flex max-w-full items-center gap-0.5 text-left"
                          >
                            <span
                              className={`truncate text-[11.5px] font-bold ${
                                order.trackingNumber ? "text-[#D68B0E] underline" : "text-[#17181C]"
                              }`}
                            >
                              {copiedPo === order.poNumber ? "Copied!" : tracking}
                            </span>
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* 4-Stage Horizontal Delivery Stepper */}
                    <div className="flex pt-1">
                      {steps.map((step, idx) => {
                        const isLast = idx === steps.length - 1;
                        const prevDone = idx > 0 && steps[idx - 1].state === "done";
                        return (
                          <div key={step.label} className="flex flex-1 flex-col items-center min-w-0">
                            <div className="flex w-full items-center">
                              <div
                                className={`h-[2px] flex-1 ${
                                  idx === 0
                                    ? "bg-transparent"
                                    : prevDone
                                      ? "bg-[#D68B0E]"
                                      : "bg-[#E9DCCB]"
                                }`}
                              />
                              <div
                                className={`flex h-[19px] w-[19px] shrink-0 items-center justify-center rounded-full ${
                                  step.state === "done"
                                    ? "bg-[#D68B0E] border border-[#D68B0E]"
                                    : step.state === "active"
                                      ? "bg-white border-2 border-[#D68B0E]"
                                      : "bg-[#E9DCCB] border border-[#E9DCCB]"
                                }`}
                              >
                                {step.state === "done" ? (
                                  <svg viewBox="0 0 24 24" className="h-[11px] w-[11px]" fill="none" aria-hidden="true">
                                    <path
                                      d="M9 16.17L4.83 12L3.41 13.41L9 19L21 7L19.59 5.59L9 16.17Z"
                                      fill="#FFFFFF"
                                    />
                                  </svg>
                                ) : step.state === "active" ? (
                                  <span className="h-2 w-2 rounded-full bg-[#D68B0E]" />
                                ) : null}
                              </div>
                              <div
                                className={`h-[2px] flex-1 ${
                                  isLast
                                    ? "bg-transparent"
                                    : step.state === "done"
                                      ? "bg-[#D68B0E]"
                                      : "bg-[#E9DCCB]"
                                }`}
                              />
                            </div>
                            <p className="mt-1.5 w-full truncate text-center text-[10.5px] font-bold text-[#17181C]">
                              {step.label}
                            </p>
                            <p className="mt-0.5 text-[10px] text-[#5C5852]">{step.date}</p>
                          </div>
                        );
                      })}
                    </div>

                    {/* 3-Button Action Row */}
                    <div className="flex gap-2 pt-0.5">
                      <Link
                        href={`/production?orderId=${encodeURIComponent(order.id)}`}
                        className="flex min-h-[40px] flex-1 items-center justify-center gap-1 rounded-[10px] border border-[#E9DCCB] bg-white px-1.5 py-1 text-center text-[11px] font-bold leading-tight text-[#D68B0E] active:opacity-80"
                      >
                        <svg viewBox="0 0 24 24" className="h-[15px] w-[15px] shrink-0" fill="none" aria-hidden="true">
                          <path
                            d="M14 2H6C4.9 2 4 2.9 4 4V20C4 21.1 4.9 22 6 22H18C19.1 22 20 21.1 20 20V8L14 2ZM18 20H6V4H13V9H18V20ZM8 12H16V14H8V12ZM8 16H14V18H8V16Z"
                            fill="#D68B0E"
                          />
                        </svg>
                        <span>View Shipment Details</span>
                      </Link>

                      <button
                        type="button"
                        onClick={() => setTrackOrder(order)}
                        className="flex min-h-[40px] flex-[1.05] items-center justify-center gap-1 rounded-[10px] bg-[#D68B0E] px-2 py-1 text-[11.5px] font-bold text-white active:opacity-85"
                      >
                        <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" fill="none" aria-hidden="true">
                          <path
                            d="M12 2C8.13 2 5 5.13 5 9C5 14.25 12 22 12 22C12 22 19 14.25 19 9C19 5.13 15.87 2 12 2ZM12 11.5C10.62 11.5 9.5 10.38 9.5 9C9.5 7.62 10.62 6.5 12 6.5C13.38 6.5 14.5 7.62 14.5 9C14.5 10.38 13.38 11.5 12 11.5Z"
                            fill="#FFFFFF"
                          />
                        </svg>
                        <span className="truncate">Track Delivery</span>
                      </button>

                      <Link
                        href={`/payments?orderId=${encodeURIComponent(order.id)}`}
                        className="flex min-h-[40px] flex-1 items-center justify-center gap-1 rounded-[10px] border border-[#E9DCCB] bg-white px-1.5 py-1 text-center text-[11px] font-bold leading-tight text-[#D68B0E] active:opacity-80"
                      >
                        <svg viewBox="0 0 24 24" className="h-[15px] w-[15px] shrink-0" fill="none" aria-hidden="true">
                          <path
                            d="M21 18V19C21 20.1 20.1 21 19 21H5C3.89 21 3 20.1 3 19V5C3 3.9 3.89 3 5 3H19C20.1 3 21 3.9 21 5V6H12C10.89 6 10 6.9 10 8V16C10 17.1 10.89 18 12 18H21ZM12 16H22V8H12V16ZM16 13.5C15.17 13.5 14.5 12.83 14.5 12C14.5 11.17 15.17 10.5 16 10.5C16.83 10.5 17.5 11.17 17.5 12C17.5 12.83 16.83 13.5 16 13.5Z"
                            fill="#D68B0E"
                          />
                        </svg>
                        <span>View Payment Status</span>
                      </Link>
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
              <h3 className="text-[16px] font-extrabold text-[#17181C]">Filter Shipped Orders</h3>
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
                ["ALL", "All Shipped Orders"],
                ["IN_TRANSIT", "In Transit (Awaiting Delivery)"],
                ["DELIVERED", "Delivered / Completed"],
              ] as const
            ).map(([key, label]) => {
              const selected = statusFilter === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    setStatusFilter(key);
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

      {/* Track Delivery Live Sheet */}
      {trackOrder && (
        <div
          className="fixed inset-0 z-[85] flex items-end bg-[#111827]/45"
          role="dialog"
          aria-modal="true"
          onClick={() => setTrackOrder(null)}
        >
          <div
            className="w-full rounded-t-[22px] bg-white px-[18px] pt-2.5 pb-7 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[#E9DCCB]" />
            <div className="flex items-center justify-between border-b border-[#F3EADB] pb-3">
              <h3 className="text-[16px] font-extrabold text-[#17181C]">
                Delivery Tracking · PO #{trackOrder.poNumber}
              </h3>
              <button type="button" onClick={() => setTrackOrder(null)} aria-label="Close">
                <svg viewBox="0 0 24 24" className="h-[22px] w-[22px] text-[#5C5852]" fill="none" aria-hidden="true">
                  <path
                    d="M19 6.41L17.59 5L12 10.59L6.41 5L5 6.41L10.59 12L5 17.59L6.41 19L12 13.41L17.59 19L19 17.59L13.41 12L19 6.41Z"
                    fill="currentColor"
                  />
                </svg>
              </button>
            </div>
            <div className="space-y-2.5 pt-3">
              <div className="rounded-[12px] border border-[#E9DCCB] bg-[#FDFCF8] p-3 space-y-1 text-[13px] text-[#3F3D39]">
                <p>
                  Status:{" "}
                  <strong className="font-extrabold text-[#D68B0E]">
                    {trackOrder.status.replaceAll("_", " ")}
                  </strong>
                </p>
                <p>Courier: {extractShippingCarrier(trackOrder)}</p>
                <p>Tracking Number: {trackOrder.trackingNumber || "Not assigned"}</p>
                <p>Dispatched: {formatSupplierDate(trackOrder.dispatchDate, true)}</p>
                {trackOrder.deliveryDate && (
                  <p>Delivered: {formatSupplierDate(trackOrder.deliveryDate, true)}</p>
                )}
              </div>

              {trackOrder.deliveryAddressLine && (
                <div className="rounded-[12px] border border-[#E9DCCB] bg-[#FDFCF8] p-3 space-y-1 text-[13px] text-[#3F3D39]">
                  <p className="text-[12.5px] font-extrabold text-[#17181C]">Buyer Destination</p>
                  <p>
                    {trackOrder.deliveryRecipientName} · {trackOrder.deliveryPhone}
                  </p>
                  <p>
                    {[
                      trackOrder.deliveryAddressLine,
                      trackOrder.deliveryCity,
                      trackOrder.deliveryState,
                      trackOrder.deliveryPostalCode,
                    ]
                      .filter(Boolean)
                      .join(", ")}
                  </p>
                  {trackOrder.deliveryLatitude != null && trackOrder.deliveryLongitude != null && (
                    <a
                      href={`https://www.google.com/maps/search/?api=1&query=${trackOrder.deliveryLatitude},${trackOrder.deliveryLongitude}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-block pt-0.5 text-[12.5px] font-bold text-[#D68B0E] underline"
                    >
                      Open Destination Pin
                    </a>
                  )}
                </div>
              )}

              <div className="flex gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    const id = trackOrder.id;
                    setTrackOrder(null);
                    router.push(`/production?orderId=${encodeURIComponent(id)}`);
                  }}
                  className="flex min-h-[42px] flex-1 items-center justify-center rounded-[10px] border border-[#E9DCCB] text-[13px] font-bold text-[#D68B0E]"
                >
                  Full Milestones
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const id = trackOrder.id;
                    setTrackOrder(null);
                    router.push(`/production?orderId=${encodeURIComponent(id)}`);
                  }}
                  className="flex min-h-[42px] flex-1 items-center justify-center rounded-[10px] bg-[#D68B0E] text-[13px] font-bold text-white"
                >
                  Order Details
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
