"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/hooks/useAuth";
import { useNotifications } from "@/hooks/useNotifications";
import { useRealtimeSync } from "@/hooks/useRealtimeSync";
import { HeaderBellIcon } from "@/components/supplier/SupplierProfileIcons";
import { NotificationsModal } from "@/components/supplier/SupplierProfileSubpanels";
import {
  fetchSupplierOrdersDataset,
  formatSupplierDate,
  getOrderPrimarySummary,
  getProductionProgress,
  parseSampleMeta,
  SUPPLIER_ACTIVE_PROD_STATUSES,
  SUPPLIER_IN_PRODUCTION_STATUSES,
  SUPPLIER_QC_STATUSES,
  SUPPLIER_SAMPLING_STATUSES,
  SupplierOrderRecord,
  updateSupplierOrderStatus,
} from "./supplierOrderService";
import { SupplierQcSubmitModal } from "./SupplierQcSubmitModal";

type InProdTab = "ALL" | "SAMPLING" | "PRODUCTION" | "QC";

function stagePillMeta(status: string) {
  if (SUPPLIER_QC_STATUSES.has(status)) {
    return { label: "QC Review", bg: "#FEF3C7", fg: "#92400E", border: "#FDE68A" };
  }
  if (SUPPLIER_SAMPLING_STATUSES.has(status)) {
    return { label: "Sampling", bg: "#FDF6EA", fg: "#D68B0E", border: "#F8E0C8" };
  }
  return { label: "In Production", bg: "#FDF6EA", fg: "#D68B0E", border: "#F8E0C8" };
}

function HangerIcon({ className = "w-3 h-3", color = "currentColor" }: { className?: string; color?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <path
        d="M12 4.5C10.9 4.5 10 5.4 10 6.5H8.5C8.5 4.57 10.07 3 12 3C13.93 3 15.5 4.57 15.5 6.5C15.5 7.95 14.61 9.1 13.3 9.72L21.1 15.54C21.67 15.96 22 16.63 22 17.34V18.5C22 19.33 21.33 20 20.5 20H3.5C2.67 20 2 19.33 2 18.5V17.34C2 16.63 2.33 15.96 2.9 15.54L11.25 9.31V8.42C12.71 8.22 13.9 7.49 13.9 6.5C13.9 5.4 13.05 4.5 12 4.5ZM12 10.8L4.2 16.62C4.07 16.71 4 16.86 4 17.02V18H20V17.02C20 16.86 19.93 16.71 19.8 16.62L12 10.8Z"
        fill={color}
      />
    </svg>
  );
}

function CogIcon({ className = "w-3 h-3", color = "currentColor" }: { className?: string; color?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <path
        d="M19.14 12.94C19.18 12.64 19.2 12.32 19.2 12C19.2 11.68 19.18 11.36 19.13 11.06L21.16 9.48C21.34 9.34 21.39 9.07 21.28 8.87L19.36 5.55C19.24 5.33 18.99 5.26 18.77 5.33L16.38 6.29C15.88 5.91 15.35 5.59 14.76 5.35L14.4 2.81C14.36 2.57 14.16 2.4 13.92 2.4H10.08C9.84 2.4 9.64 2.57 9.6 2.81L9.24 5.35C8.65 5.59 8.11 5.92 7.62 6.29L5.23 5.33C5 5.25 4.76 5.33 4.64 5.55L2.72 8.87C2.6 9.08 2.66 9.34 2.84 9.48L4.87 11.06C4.82 11.36 4.8 11.69 4.8 12C4.8 12.31 4.82 12.64 4.87 12.94L2.84 14.52C2.66 14.66 2.61 14.93 2.72 15.13L4.64 18.45C4.76 18.67 5.01 18.74 5.23 18.67L7.62 17.71C8.12 18.09 8.65 18.41 9.24 18.65L9.6 21.19C9.64 21.43 9.84 21.6 10.08 21.6H13.92C14.16 21.6 14.36 21.43 14.4 21.19L14.76 18.65C15.35 18.41 15.89 18.09 16.38 17.71L18.77 18.67C19 18.75 19.24 18.67 19.36 18.45L21.28 15.13C21.4 14.91 21.34 14.66 21.16 14.52L19.14 12.94ZM12 15.6C10.02 15.6 8.4 13.98 8.4 12C8.4 10.02 10.02 8.4 12 8.4C13.98 8.4 15.6 10.02 15.6 12C15.6 13.98 13.98 15.6 12 15.6Z"
        fill={color}
      />
    </svg>
  );
}

function ShieldCheckIcon({ className = "w-3 h-3", color = "currentColor" }: { className?: string; color?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <path
        d="M12 2L4 5V11.09C4 16.14 7.41 20.85 12 22C16.59 20.85 20 16.14 20 11.09V5L12 2ZM18 11.09C18 15.09 15.45 18.79 12 19.92C8.55 18.79 6 15.1 6 11.09V6.39L12 4.14L18 6.39V11.09ZM10 14.17L7.41 11.59L6 13L10 17L18 9L16.59 7.58L10 14.17Z"
        fill={color}
      />
    </svg>
  );
}

function CheckIcon({ className = "w-3 h-3", color = "currentColor" }: { className?: string; color?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <path d="M9 16.17L4.83 12L3.41 13.41L9 19L21 7L19.59 5.59L9 16.17Z" fill={color} />
    </svg>
  );
}

function LayersOutlineIcon({ className = "w-4 h-4", color = "currentColor" }: { className?: string; color?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <path
        d="M11.99 18.54L4.62 12.81L3 14.07L12 21.07L21 14.07L19.37 12.8L11.99 18.54ZM12 16L19.36 10.27L21 9L12 2L3 9L4.63 10.27L12 16ZM12 4.53L17.74 9L12 13.47L6.26 9L12 4.53Z"
        fill={color}
      />
    </svg>
  );
}

function WalletOutlineIcon({ className = "w-4 h-4", color = "currentColor" }: { className?: string; color?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <path
        d="M21 18V19C21 20.1 20.1 21 19 21H5C3.89 21 3 20.1 3 19V5C3 3.9 3.89 3 5 3H19C20.1 3 21 3.9 21 5V6H12C10.89 6 10 6.9 10 8V16C10 17.1 10.89 18 12 18H21ZM12 16H22V8H12V16ZM16 13.5C15.17 13.5 14.5 12.83 14.5 12C14.5 11.17 15.17 10.5 16 10.5C16.83 10.5 17.5 11.17 17.5 12C17.5 12.83 16.83 13.5 16 13.5Z"
        fill={color}
      />
    </svg>
  );
}

function FactoryIcon({ className = "w-4 h-4", color = "currentColor" }: { className?: string; color?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <path
        d="M2 22V10L8 13V10L14 13V10L17 11.5L18 3H21L22 13V22H2ZM7 18H9V16H7V18ZM11 18H13V16H11V18ZM15 18H17V16H15V18Z"
        fill={color}
      />
    </svg>
  );
}

export function SupplierInProductionMobileView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const qcPoNumber = searchParams.get("qcPoNumber") || "";
  const autoOpenedQcPoRef = useRef<string | null>(null);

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
  const [tab, setTab] = useState<InProdTab>("ALL");
  const [qcOrder, setQcOrder] = useState<SupplierOrderRecord | null>(null);
  const [firstPaymentOrder, setFirstPaymentOrder] = useState<SupplierOrderRecord | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [notificationsOpen, setNotificationsOpen] = useState(false);

  const supplierOrgId = membership?.organizationId || membership?.organization?.id || "";

  const load = useCallback(
    async (quiet = false) => {
      if (!quiet) setLoading(true);
      else setRefreshing(true);
      setError("");
      try {
        const data = await fetchSupplierOrdersDataset(supplierOrgId);
        setOrders(data.orders.filter((o) => SUPPLIER_IN_PRODUCTION_STATUSES.has(o.status)));
        setDatasetUnread(data.unreadNotifications);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Unable to load production orders.");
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

  useEffect(() => {
    if (!qcPoNumber || autoOpenedQcPoRef.current === qcPoNumber) return;
    const target = orders.find((order) => order.poNumber === qcPoNumber);
    if (!target) return;
    autoOpenedQcPoRef.current = qcPoNumber;
    setQcOrder(target);
  }, [orders, qcPoNumber]);

  const counts = useMemo(
    () => ({
      ALL: orders.length,
      SAMPLING: orders.filter((o) => SUPPLIER_SAMPLING_STATUSES.has(o.status)).length,
      PRODUCTION: orders.filter((o) => SUPPLIER_ACTIVE_PROD_STATUSES.has(o.status)).length,
      QC: orders.filter((o) => SUPPLIER_QC_STATUSES.has(o.status)).length,
    }),
    [orders]
  );

  const visibleOrders = useMemo(() => {
    if (tab === "SAMPLING") return orders.filter((o) => SUPPLIER_SAMPLING_STATUSES.has(o.status));
    if (tab === "PRODUCTION") {
      return orders.filter((o) => SUPPLIER_ACTIVE_PROD_STATUSES.has(o.status));
    }
    if (tab === "QC") return orders.filter((o) => SUPPLIER_QC_STATUSES.has(o.status));
    return orders;
  }, [orders, tab]);

  const startBulkProduction = async (order: SupplierOrderRecord) => {
    try {
      setUpdatingId(order.id);
      await updateSupplierOrderStatus(order.id, {
        status: "PRODUCTION_STARTED",
        note: `Supplier started bulk production for PO #${order.poNumber}.`,
      });
      await load(true);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Unable to start bulk production.";
      if (typeof window !== "undefined") window.alert(msg);
    } finally {
      setUpdatingId(null);
    }
  };

  const renderPrimaryBottomLeftAction = (order: SupplierOrderRecord) => {
    if (SUPPLIER_ACTIVE_PROD_STATUSES.has(order.status)) {
      return (
        <button
          type="button"
          onClick={() => setQcOrder(order)}
          aria-label={`Submit quality inspection for PO ${order.poNumber}`}
          className="flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-[10px] bg-[#D68B0E] px-2 text-[12px] font-bold text-white active:opacity-85"
        >
          <ShieldCheckIcon className="h-4 w-4 shrink-0" color="#FFFFFF" />
          <span className="truncate">Submit for Quality Inspection</span>
        </button>
      );
    }

    if (order.status === "SAMPLE_APPROVED") {
      const prodMilestone = (order.paymentPlan?.milestones || []).find((m) =>
        /production|advance/i.test(m.title)
      );
      const hasProductionAmount = Number(prodMilestone?.amount || 0) > 0;
      const productionPaid =
        hasProductionAmount &&
        ["PAID", "RELEASED"].includes(String(prodMilestone?.status || "").toUpperCase());

      if (hasProductionAmount && !productionPaid) {
        return (
          <button
            type="button"
            onClick={() => router.push(`/payments?orderId=${encodeURIComponent(order.id)}`)}
            className="flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-[10px] bg-[#D68B0E] px-2 text-[12px] font-bold text-white active:opacity-85"
          >
            <WalletOutlineIcon className="h-4 w-4 shrink-0" color="#FFFFFF" />
            <span className="truncate">View Payment Request</span>
          </button>
        );
      }

      const busy = updatingId === order.id;
      return (
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            if (!hasProductionAmount) setFirstPaymentOrder(order);
            else if (productionPaid) void startBulkProduction(order);
          }}
          className="flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-[10px] bg-[#D68B0E] px-2 text-[12px] font-bold text-white active:opacity-85 disabled:opacity-70"
        >
          {busy ? (
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
          ) : (
            <>
              <FactoryIcon className="h-4 w-4 shrink-0" color="#FFFFFF" />
              <span className="truncate">Start Bulk Production</span>
            </>
          )}
        </button>
      );
    }

    if (SUPPLIER_QC_STATUSES.has(order.status)) {
      return (
        <button
          type="button"
          onClick={() => router.push(`/production?orderId=${encodeURIComponent(order.id)}`)}
          className="flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-[10px] border border-[#FDE68A] bg-[#FEF3C7] px-2 text-[11.5px] font-bold text-[#92400E] active:opacity-80"
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" fill="none" aria-hidden="true">
            <path
              d="M12 2C6.5 2 2 6.5 2 12C2 17.5 6.5 22 12 22C13.19 22 14.34 21.78 15.4 21.39C14.7 20.66 14.2 19.72 14.07 18.67C13.41 18.89 12.72 19 12 19C8.13 19 5 15.87 5 12C5 8.13 8.13 5 12 5C15.87 5 19 8.13 19 12C19 12.34 18.97 12.68 18.92 13C19.86 13.14 20.73 13.5 21.48 14.04C21.81 13.38 22 12.71 22 12C22 6.5 17.5 2 12 2ZM12.5 7H11V13L16.2 16.2L17 14.9L12.5 12.2V7ZM20.75 16L17.4 19.35L15.75 17.7L14.5 18.95L17.4 21.85L22 17.25L20.75 16Z"
              fill="#92400E"
            />
          </svg>
          <span className="truncate">Awaiting Buyer QC Review</span>
        </button>
      );
    }

    return (
      <Link
        href={`/samples?orderId=${encodeURIComponent(order.id)}`}
        className="flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-[10px] bg-[#D68B0E] px-2 text-[12px] font-bold text-white active:opacity-85"
      >
        <HangerIcon className="h-4 w-4 shrink-0" color="#FFFFFF" />
        <span className="truncate">Update PP Sample</span>
      </Link>
    );
  };

  const unreadBadgeCount = liveUnreadCount || datasetUnread;

  return (
    <section className="md:hidden -mx-4 -mt-4 min-h-[calc(100dvh-64px)] bg-[#FDFCF8] pb-8 text-[#17181C]">
      {/* Mobile-app matched Header + Subheader */}
      <header className="sticky top-0 z-30 bg-white border-b border-[#E9DCCB]/70">
        <div className="flex h-[52px] items-center justify-between px-4">
          <Link href="/dashboard" className="text-[21px] font-black tracking-[0.02em] leading-none select-none">
            <span className="text-[#17181C]">STITCH</span>
            <span className="text-[#D68B0E]">GRID</span>
          </Link>
          <button
            type="button"
            onClick={() => setNotificationsOpen(true)}
            aria-label="Notifications"
            className="relative flex h-[38px] w-[38px] items-center justify-center rounded-full active:opacity-65"
          >
            <HeaderBellIcon className="h-[25px] w-[25px]" />
            {unreadBadgeCount > 0 && (
              <span className="absolute right-0 top-[1px] flex h-[19px] min-w-[19px] items-center justify-center rounded-full border-[1.5px] border-white bg-[#D68B0E] px-1 text-[10px] font-extrabold text-white">
                {unreadBadgeCount > 99 ? "99+" : unreadBadgeCount}
              </span>
            )}
          </button>
        </div>

        <div className="flex items-start gap-3 px-3.5 pt-1 pb-3">
          <button
            type="button"
            onClick={() => router.back()}
            aria-label="Back from In Production"
            className="mt-0.5 flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[10px] text-[#17181C] active:bg-[#FDF6EA]"
          >
            <svg viewBox="0 0 24 24" className="h-[22px] w-[22px]" fill="none" aria-hidden="true">
              <path
                d="M20 11H7.83L13.42 5.41L12 4L4 12L12 20L13.41 18.59L7.83 13H20V11Z"
                fill="#17181C"
              />
            </svg>
          </button>
          <div className="min-w-0 flex-1">
            <h1 className="text-[21px] font-extrabold leading-[1.2] tracking-[-0.015em] text-[#17181C] truncate">
              In Production
            </h1>
            <p className="mt-0.5 text-[13px] leading-[18px] text-[#5C5852]">
              Orders that are in sampling, production or QC stage.
            </p>
          </div>
        </div>
      </header>

      {loading && !orders.length ? (
        <div className="space-y-3 px-3.5 pt-3.5">
          {[1, 2].map((i) => (
            <div key={i} className="h-64 animate-pulse rounded-[16px] border border-[#E9DCCB] bg-white p-3.5" />
          ))}
        </div>
      ) : error && !orders.length ? (
        <div className="flex flex-col items-center justify-center px-7 py-16 text-center">
          <svg viewBox="0 0 24 24" className="h-[38px] w-[38px]" fill="none" aria-hidden="true">
            <path
              d="M19.35 10.04C18.67 6.59 15.64 4 12 4C9.11 4 6.6 5.64 5.35 8.04C2.34 8.36 0 10.91 0 14C0 17.31 2.69 20 6 20H19C21.76 20 24 17.76 24 15C24 12.36 21.95 10.22 19.35 10.04ZM19 18H6C3.79 18 2 16.21 2 14C2 11.95 3.53 10.24 5.56 10.03L6.63 9.92L7.13 8.97C8.08 7.14 9.94 6 12 6C14.62 6 16.88 7.86 17.39 10.43L17.69 11.93L19.22 12.04C20.78 12.14 22 13.45 22 15C22 16.65 20.65 18 19 18ZM11 10H13V14H11V10ZM11 15H13V17H11V15Z"
              fill="#8F877D"
            />
          </svg>
          <p className="mt-2.5 text-[16px] font-extrabold text-[#17181C]">Unable to load In Production orders</p>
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
        <div className="px-3.5 pt-5 space-y-4">
          {/* Horizontal Filter Pills: All / Sampling / Production / QC */}
          <div className="flex items-center gap-2.5 overflow-x-auto py-1 no-scrollbar" role="tablist">
            {(
              [
                { key: "ALL" as const, label: "All", count: counts.ALL },
                { key: "SAMPLING" as const, label: "Sampling", count: counts.SAMPLING },
                { key: "PRODUCTION" as const, label: "Production", count: counts.PRODUCTION },
                { key: "QC" as const, label: "QC", count: counts.QC },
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
                  className={`shrink-0 rounded-[20px] border px-[15px] py-[9px] text-[12.5px] font-bold leading-none transition ${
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
            <p className="text-center text-[11px] font-medium text-[#8F877D]">Refreshing orders...</p>
          )}

          {visibleOrders.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-[16px] border border-[#E9DCCB] bg-white px-6 py-8 text-center">
              <FactoryIcon className="h-[38px] w-[38px]" color="#8F877D" />
              <p className="mt-2.5 text-[15.5px] font-extrabold text-[#17181C]">No orders in this stage</p>
              <p className="mt-1 text-[13px] leading-[19px] text-[#5C5852]">
                Orders in sampling, active production, or quality inspection will appear here.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {visibleOrders.map((order) => {
                const summary = getOrderPrimarySummary(order);
                const progress = getProductionProgress(order.status);
                const pill = stagePillMeta(order.status);

                const sampleDone = !["ACCEPTED", "SAMPLE_PENDING"].includes(order.status);
                const prodActive = SUPPLIER_ACTIVE_PROD_STATUSES.has(order.status);
                const prodDone = SUPPLIER_QC_STATUSES.has(order.status);
                const qcActive = SUPPLIER_QC_STATUSES.has(order.status);

                const samplePaid = (order.samples || []).some((sm) => {
                  const m = parseSampleMeta(sm);
                  return m.samplePrice === 0 || ["PAID", "COMPLETED"].includes(m.samplePaymentStatus);
                });
                const planMilestones = [...(order.paymentPlan?.milestones || [])].sort(
                  (a, b) => a.sequence - b.sequence
                );
                const prodPlan = planMilestones.find((m) => /production|advance/i.test(m.title));
                const finalPlan = planMilestones.find((m) => /final/i.test(m.title)) || planMilestones[1];
                const prodPaid =
                  !!prodPlan && ["PAID", "RELEASED"].includes(String(prodPlan.status).toUpperCase());
                const finalPaid =
                  !!finalPlan && ["PAID", "RELEASED"].includes(String(finalPlan.status).toUpperCase());

                const paymentItems = [
                  { label: "Sample Payment", paid: samplePaid },
                  { label: "Production Payment", paid: prodPaid },
                  { label: "Final Payment", paid: finalPaid },
                ];
                const paidCount = paymentItems.filter((p) => p.paid).length;
                const hasProductionAmount = Number(prodPlan?.amount || 0) > 0;

                return (
                  <article
                    key={order.id}
                    className="rounded-[16px] border border-[#E9DCCB] bg-white p-[14px] shadow-[0_2px_6px_rgba(23,24,28,0.03)] space-y-3"
                  >
                    {/* Card Top Row */}
                    <Link
                      href={`/production?orderId=${encodeURIComponent(order.id)}`}
                      className="flex items-center gap-3"
                    >
                      <div className="flex h-[68px] w-[68px] shrink-0 items-center justify-center overflow-hidden rounded-[12px] border border-[#E9DCCB] bg-[#FDFCF8] p-1">
                        {summary.imageUri ? (
                          <img
                            src={summary.imageUri}
                            alt={summary.title}
                            className="h-full w-full object-contain"
                          />
                        ) : (
                          <svg viewBox="0 0 24 24" className="h-[30px] w-[30px]" fill="none" aria-hidden="true">
                            <path
                              d="M16 4H13.5C13.5 4.83 12.83 5.5 12 5.5C11.17 5.5 10.5 4.83 10.5 4H8L2 7L3.5 11L6 9.5V20H18V9.5L20.5 11L22 7L16 4ZM16 18H8V7.8L6.1 8.95L5.2 6.75L8.35 5.18C8.93 6.26 10.35 7 12 7C13.65 7 15.07 6.26 15.65 5.18L18.8 6.75L17.9 8.95L16 7.8V18Z"
                              fill="#D68B0E"
                            />
                          </svg>
                        )}
                      </div>

                      <div className="min-w-0 flex-1 space-y-[3px]">
                        <div className="flex items-center justify-between gap-2">
                          <h2 className="truncate text-[16px] font-extrabold text-[#17181C]">
                            {order.poNumber}
                          </h2>
                          <span
                            className="shrink-0 rounded-[20px] border px-2.5 py-1 text-[11.5px] font-bold leading-none"
                            style={{
                              backgroundColor: pill.bg,
                              color: pill.fg,
                              borderColor: pill.border,
                            }}
                          >
                            {pill.label}
                          </span>
                        </div>
                        <p className="truncate text-[12.5px] text-[#3F3D39]">
                          Buyer: {order.buyer?.name || "Enterprise Buyer"}
                        </p>
                        <p className="truncate text-[12.5px] text-[#3F3D39]">
                          Product: {summary.title} | Qty: {summary.totalQty.toLocaleString("en-IN")} pcs
                        </p>
                        <div className="flex items-center gap-1.5 pt-0.5 text-[12.5px] text-[#3F3D39]">
                          <svg viewBox="0 0 24 24" className="h-[14px] w-[14px] shrink-0" fill="none" aria-hidden="true">
                            <path
                              d="M19 4H18V2H16V4H8V2H6V4H5C3.89 4 3 4.9 3 6V20C3 21.1 3.89 22 5 22H19C20.1 22 21 21.1 21 20V6C21 4.9 20.1 4 19 4ZM19 20H5V10H19V20ZM19 8H5V6H19V8Z"
                              fill="#5C5852"
                            />
                          </svg>
                          <span className="truncate">Target Delivery: {formatSupplierDate(order.expectedDate)}</span>
                        </div>
                      </div>
                    </Link>

                    {/* 3-Step Stage Pills: Sample -> Production -> QC */}
                    <div className="flex items-center">
                      <StageBox
                        title="Sample"
                        state={sampleDone ? "Approved" : "In Progress"}
                        tone={sampleDone ? "green" : "gold"}
                        icon={sampleDone ? "check" : "hanger"}
                      />
                      <div className={`h-[1.5px] w-[10px] shrink-0 ${sampleDone ? "bg-[#D68B0E]" : "bg-[#E9DCCB]"}`} />
                      <StageBox
                        title="Production"
                        state={prodDone ? "Completed" : prodActive ? "In Progress" : "Pending"}
                        tone={prodDone ? "green" : prodActive ? "gold" : "muted"}
                        icon={prodDone ? "check" : "cog"}
                      />
                      <div className={`h-[1.5px] w-[10px] shrink-0 ${prodDone ? "bg-[#D68B0E]" : "bg-[#E9DCCB]"}`} />
                      <StageBox
                        title="QC"
                        state={qcActive ? "In Review" : "Pending"}
                        tone={qcActive ? "gold" : "muted"}
                        icon="shield"
                      />
                    </div>

                    {/* Production Progress Bar */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[13px] font-bold text-[#17181C]">Production Progress</span>
                        <span className="text-[13px] font-extrabold text-[#17181C]">{progress}%</span>
                      </div>
                      <div className="h-[7px] w-full overflow-hidden rounded-full bg-[#F3EADB]">
                        <div
                          className="h-full rounded-full bg-[#D68B0E] transition-all duration-300"
                          style={{ width: `${progress}%` }}
                        />
                      </div>
                    </div>

                    {/* Payment Milestones Row */}
                    <div className="space-y-2 pt-0.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[13px] font-bold text-[#17181C]">Payment Milestones</span>
                        <span className="text-[12.5px] font-bold text-[#17181C]">{paidCount} of 3 Paid</span>
                      </div>
                      <div className="flex gap-1.5">
                        {paymentItems.map((item) => (
                          <div key={item.label} className="flex flex-1 items-start gap-[5px] min-w-0">
                            {item.paid ? (
                              <svg
                                viewBox="0 0 24 24"
                                className="mt-0.5 h-[17px] w-[17px] shrink-0"
                                fill="none"
                                aria-hidden="true"
                              >
                                <path
                                  d="M12 2C6.48 2 2 6.48 2 12C2 17.52 6.48 22 12 22C17.52 22 22 17.52 22 12C22 6.48 17.52 2 12 2ZM10 17L5 12L6.41 10.59L10 14.17L17.59 6.58L19 8L10 17Z"
                                  fill="#008F55"
                                />
                              </svg>
                            ) : (
                              <span className="mt-[2px] h-[15px] w-[15px] shrink-0 rounded-full border-[1.5px] border-[#8F877D]" />
                            )}
                            <div className="min-w-0 flex-1">
                              <p className="text-[11px] font-semibold leading-[14px] text-[#17181C]">
                                {item.label}
                              </p>
                              <p
                                className={`mt-0.5 text-[10.5px] font-semibold ${
                                  item.paid ? "text-[#008F55]" : "text-[#5C5852]"
                                }`}
                              >
                                {item.paid ? "Paid" : "Pending"}
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* 2x2 Action Button Grid */}
                    <div className="space-y-2 pt-0.5">
                      <div className="flex gap-2">
                        <Link
                          href={`/samples?orderId=${encodeURIComponent(order.id)}`}
                          className="flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-[10px] border border-[#E9DCCB] bg-white px-2 text-[12px] font-bold text-[#D68B0E] active:opacity-80"
                        >
                          <LayersOutlineIcon className="h-4 w-4 shrink-0" color="#D68B0E" />
                          <span className="truncate">View Samples</span>
                        </Link>
                        <Link
                          href={`/payments?orderId=${encodeURIComponent(order.id)}`}
                          className="flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-[10px] border border-[#E9DCCB] bg-white px-2 text-[12px] font-bold text-[#D68B0E] active:opacity-80"
                        >
                          <WalletOutlineIcon className="h-4 w-4 shrink-0" color="#D68B0E" />
                          <span className="truncate">View Payment Status</span>
                        </Link>
                      </div>

                      <div className="flex gap-2">
                        {renderPrimaryBottomLeftAction(order)}
                        {!hasProductionAmount && (
                          <Link
                            href={`/payments?orderId=${encodeURIComponent(order.id)}`}
                            className="flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-[10px] border border-[#E9DCCB] bg-white px-2 text-[12px] font-bold text-[#D68B0E] active:opacity-80"
                          >
                            <WalletOutlineIcon className="h-4 w-4 shrink-0" color="#D68B0E" />
                            <span className="truncate">Set First Payment</span>
                          </Link>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* First Payment Required Modal */}
      {firstPaymentOrder && (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center bg-[#111827]/60 p-[22px]"
          role="dialog"
          aria-modal="true"
          onClick={() => setFirstPaymentOrder(null)}
        >
          <div
            className="relative w-full max-w-[460px] rounded-[22px] bg-white px-5 pt-7 pb-[18px] text-center shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              aria-label="Close"
              onClick={() => setFirstPaymentOrder(null)}
              className="absolute right-3.5 top-3.5 flex h-[34px] w-[34px] items-center justify-center rounded-full bg-[#E9DCCB] text-[#5C5852]"
            >
              <svg viewBox="0 0 24 24" className="h-[22px] w-[22px]" fill="none" aria-hidden="true">
                <path
                  d="M19 6.41L17.59 5L12 10.59L6.41 5L5 6.41L10.59 12L5 17.59L6.41 19L12 13.41L17.59 19L19 17.59L13.41 12L19 6.41Z"
                  fill="currentColor"
                />
              </svg>
            </button>

            <div className="relative mx-auto my-[18px] flex h-[92px] w-[92px] items-center justify-center rounded-full bg-[#FDFCF8] border border-[#E9DCCB]">
              <WalletOutlineIcon className="h-[42px] w-[42px]" color="#D68B0E" />
              <div className="absolute right-[5px] bottom-[4px] flex h-[30px] w-[30px] items-center justify-center rounded-full border-2 border-[#F8E0C8] bg-white">
                <span className="text-[15px] font-extrabold text-[#D68B0E]">₹</span>
              </div>
            </div>

            <h2 className="text-[22px] font-extrabold leading-[28px] text-[#17181C]">
              First Payment Required
            </h2>
            <p className="mt-3 mb-6 text-[15px] leading-[22px] text-[#5C5852]">
              To start bulk production, the buyer needs to complete the first production payment.
            </p>

            <button
              type="button"
              onClick={() => {
                const orderId = firstPaymentOrder.id;
                setFirstPaymentOrder(null);
                router.push(`/payments?orderId=${encodeURIComponent(orderId)}`);
              }}
              className="flex min-h-[54px] w-full items-center justify-center gap-2 rounded-[9px] bg-[#D68B0E] px-3 text-[15px] font-extrabold text-white active:opacity-85"
            >
              <WalletOutlineIcon className="h-[19px] w-[19px]" color="#FFFFFF" />
              <span>Go to First Payment</span>
              <svg viewBox="0 0 24 24" className="h-[19px] w-[19px]" fill="none" aria-hidden="true">
                <path d="M4 11H16.17L10.58 5.41L12 4L20 12L12 20L10.59 18.59L16.17 13H4V11Z" fill="#FFFFFF" />
              </svg>
            </button>

            <button
              type="button"
              onClick={() => setFirstPaymentOrder(null)}
              className="mt-3 flex min-h-[48px] w-full items-center justify-center rounded-[9px] border border-[#E9DCCB] text-[15px] font-bold text-[#5C5852] active:opacity-75"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* QC Report Submission Modal */}
      <SupplierQcSubmitModal
        visible={!!qcOrder}
        orderId={qcOrder?.id || ""}
        poNumber={qcOrder?.poNumber || ""}
        onClose={() => setQcOrder(null)}
        onSubmitted={() => {
          setQcOrder(null);
          void load(true);
        }}
      />

      {/* Notifications Drawer */}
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

function StageBox({
  title,
  state,
  tone,
  icon,
}: {
  title: string;
  state: string;
  tone: "green" | "gold" | "muted";
  icon: "check" | "hanger" | "cog" | "shield";
}) {
  const boxCls =
    tone === "green"
      ? "bg-[#E8F6EF] border-[#B6E0CB]"
      : tone === "gold"
        ? "bg-[#FDFCF8] border-[#F8E0C8]"
        : "bg-[#FDFCF8] border-[#E9DCCB]";
  const dotBg = tone === "green" ? "#008F55" : tone === "gold" ? "#D68B0E" : "#8F877D";
  const stateCls =
    tone === "green" ? "text-[#008F55]" : tone === "gold" ? "text-[#D68B0E]" : "text-[#5C5852]";

  return (
    <div className={`flex flex-1 min-w-0 items-center gap-1.5 rounded-[12px] border px-2 py-[7px] ${boxCls}`}>
      <div
        className="flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full"
        style={{ backgroundColor: dotBg }}
      >
        {icon === "check" ? (
          <CheckIcon className="h-3 w-3" color="#FFFFFF" />
        ) : icon === "hanger" ? (
          <HangerIcon className="h-3 w-3" color="#FFFFFF" />
        ) : icon === "cog" ? (
          <CogIcon className="h-3 w-3" color="#FFFFFF" />
        ) : (
          <ShieldCheckIcon className="h-3 w-3" color="#FFFFFF" />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[11.5px] font-bold leading-tight text-[#17181C]">{title}</p>
        <p className={`truncate text-[10.5px] font-semibold leading-tight ${stateCls}`}>{state}</p>
      </div>
    </div>
  );
}
