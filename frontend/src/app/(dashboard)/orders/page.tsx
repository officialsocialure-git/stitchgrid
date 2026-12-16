"use client";

import React, { Suspense, useState, useEffect, useCallback } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import { useAuth } from "@/hooks/useAuth";
import { Badge } from "@/components/common/Badge";
import { Button } from "@/components/common/Button";
import { marketplaceService } from "@/services/marketplace.service";
import { useRealtimeSync } from "@/hooks/useRealtimeSync";
import { PaymentSetupReminder } from "@/features/payments/PaymentSetupReminder";
import { matchesOrderStage, SUPPLIER_ORDER_STAGES } from "@/components/supplier/supplierProfileUtils";

const BuyerMobileOrdersView = dynamic(
  () => import("@/components/orders/BuyerMobileOrdersView").then((m) => m.BuyerMobileOrdersView),
  { ssr: false }
);
const SupplierInProductionMobileView = dynamic(
  () =>
    import("@/components/orders/SupplierInProductionMobileView").then(
      (m) => m.SupplierInProductionMobileView
    ),
  { ssr: false }
);
const SupplierMyOrdersMobileView = dynamic(
  () => import("@/components/orders/SupplierMyOrdersMobileView"),
  { ssr: false }
);
const SupplierToShipMobileView = dynamic(
  () => import("@/components/orders/SupplierToShipMobileView").then((m) => m.SupplierToShipMobileView),
  { ssr: false }
);
const SupplierShippedMobileView = dynamic(
  () => import("@/components/orders/SupplierShippedMobileView").then((m) => m.SupplierShippedMobileView),
  { ssr: false }
);
const SupplierReturnsMobileView = dynamic(
  () => import("@/components/orders/SupplierReturnsMobileView").then((m) => m.SupplierReturnsMobileView),
  { ssr: false }
);
const SupplierQcSubmitModal = dynamic(
  () => import("@/components/orders/SupplierQcSubmitModal").then((m) => m.SupplierQcSubmitModal),
  { ssr: false }
);

interface LiveOrder {
  id: string;
  poNumber: string;
  supplier: string;
  buyer: string;
  city: string;
  items: string;
  amount: string;
  rawAmount: number;
  status: string;
  progress: number;
  currentMilestone: string;
  deliveryDate: string;
}

function OrdersPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { membership } = useAuth();
  const [orders, setOrders] = useState<LiveOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const activeStage = searchParams.get("stage");
  const [newOrdersFilterOpen, setNewOrdersFilterOpen] = useState(false);
  const [qcModalOrder, setQcModalOrder] = useState<{ id: string; poNumber: string } | null>(null);

  const isSupplier = membership?.role === "SUPPLIER";
  const isNewOrdersMobileView = isSupplier && activeStage === "new";
  const isInProductionMobileView = isSupplier && activeStage === "in-production";
  const isToShipMobileView = isSupplier && activeStage === "to-ship";
  const isShippedMobileView = isSupplier && activeStage === "shipped";
  const isReturnsMobileView = isSupplier && activeStage === "returns";
  const isDedicatedStageMobileView =
    isNewOrdersMobileView ||
    isInProductionMobileView ||
    isToShipMobileView ||
    isShippedMobileView ||
    isReturnsMobileView;

  const loadOrders = useCallback(async () => {
    try {
      setLoading(true);
      const data = await marketplaceService.listOrders();
      if (data && data.length > 0) {
        const mapped: LiveOrder[] = data.map((po: any) => {
          const amt = Number(po.totalAmount) || 710000;
          const status = po.status || "IN_PRODUCTION";
          let progress = 30;
          if (status === "PO_CREATED" || status === "PENDING_ACCEPTANCE") progress = 10;
          else if (status === "ACCEPTED") progress = 20;
          else if (status === "SAMPLE_PENDING") progress = 30;
          else if (status === "SAMPLE_APPROVED") progress = 45;
          else if (status === "PRODUCTION_STARTED" || status === "IN_PRODUCTION") progress = 65;
          else if (status === "QC_PENDING" || status === "QC") progress = 80;
          else if (status === "READY_TO_DISPATCH") progress = 90;
          else if (status === "DISPATCHED") progress = 95;
          else if (status === "DELIVERED" || status === "COMPLETED") progress = 100;

          const activeMilestone = po.milestones?.find((m: any) => m.status === "IN_PROGRESS")?.title ||
            (status === "COMPLETED" ? "Order Fulfilled & Payment Released" :
             status === "DELIVERED" ? "Delivered at Buyer Warehouse" :
             status === "DISPATCHED" ? "In Transit (Tracking Active)" :
             status === "READY_TO_DISPATCH" ? "Packed & Ready for Carrier" :
             status === "QC_PENDING" || status === "QC" ? "Quality Inspection (AQL 2.5)" :
             status === "PRODUCTION_STARTED" || status === "IN_PRODUCTION" ? "Bulk Production Lines Active" :
             status === "SAMPLE_APPROVED" ? "Pre-Production Sample Approved" :
             status === "SAMPLE_PENDING" ? "PP Sample in Review" :
             status === "ACCEPTED" ? "Order Accepted by Factory" : "Purchase Order Generated");

          const itemName = po.items?.[0]?.name ? `${po.items[0].quantity?.toLocaleString()} pcs ${po.items[0].name}` : "Apparel Production Lot";

          return {
            id: po.id,
            poNumber: po.poNumber || `SG-PO-${po.id.slice(0, 6)}`,
            supplier: po.supplier?.name || "Sri Balaji Garments",
            buyer: po.buyer?.name || "Asha Apparel Mills",
            city: po.supplier?.city || "Tirupur",
            items: itemName,
            amount: `₹${(amt / 100000).toFixed(2)}L`,
            rawAmount: amt,
            status,
            progress,
            currentMilestone: activeMilestone,
            deliveryDate: po.expectedDate ? new Date(po.expectedDate).toLocaleDateString("en-IN") : "18 Nov 2026",
          };
        });
        setOrders(mapped);
      } else {
        setOrders([]);
      }
    } catch (err) {
      console.error("Failed to load orders:", err);
      setOrders([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  useRealtimeSync({
    topics: ["order:created", "order:updated", "milestone:updated"],
    onSync: loadOrders,
    pollIntervalMs: 25000,
  });

  const filteredOrders = orders.filter((po) => {
    const query = searchQuery.trim().toLowerCase();
    const matchesSearch = !query || [po.poNumber, po.items, po.buyer, po.supplier].some((value) => value.toLowerCase().includes(query));
    const matchesStatus = statusFilter === "ALL" || po.status === statusFilter;
    const matchesStageFilter = !isSupplier || !activeStage || matchesOrderStage(po.status, activeStage);
    return matchesSearch && matchesStatus && matchesStageFilter;
  });

  const handleStatusChange = async (orderId: string, nextStatus: string) => {
    try {
      setUpdatingId(orderId);
      await marketplaceService.updateOrderStatus(orderId, nextStatus, { note: `Updated status to ${nextStatus}` });
      await loadOrders();
    } catch (err) {
      console.error("Failed to update status:", err);
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <>
      {!isSupplier && (
        <Suspense fallback={<div className="md:hidden p-4 text-xs text-[#5C5852]">Loading orders...</div>}>
          <BuyerMobileOrdersView />
        </Suspense>
      )}

      {isSupplier && !activeStage && <SupplierMyOrdersMobileView />}

      {isInProductionMobileView && (
        <Suspense fallback={<div className="md:hidden p-4 text-xs text-[#5C5852]">Loading In Production orders...</div>}>
          <SupplierInProductionMobileView />
        </Suspense>
      )}

      {isToShipMobileView && <SupplierToShipMobileView />}
      {isShippedMobileView && <SupplierShippedMobileView />}
      {isReturnsMobileView && <SupplierReturnsMobileView />}

      {isNewOrdersMobileView && (
        <section className="md:hidden -mx-4 -mt-4 min-h-[calc(100dvh-128px)] bg-[#FDFCF8]">
          <div className="flex items-start gap-2.5 border-b border-[#E9DCCB] bg-white px-4 py-3">
            <button type="button" onClick={() => router.back()} aria-label="Go back" className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[#17181C] active:bg-[#FDF6EA]">
              <span className="material-symbols-outlined text-[20px]">arrow_back</span>
            </button>
            <div className="min-w-0">
              <h1 className="text-[18px] leading-[1.25] font-semibold tracking-tight text-[#17181C]">New Orders</h1>
              <p className="mt-0.5 text-[12.5px] leading-[1.4] text-[#5C5852]">Purchase orders from buyers awaiting your acceptance.</p>
            </div>
          </div>

          <div className="px-4 py-3 space-y-3">
            <div className="grid grid-cols-[minmax(0,1fr)_44px] gap-2.5">
              <label className="flex min-h-[44px] min-w-0 items-center gap-2.5 rounded-[12px] border border-[#E9DCCB] bg-white px-3 shadow-[0_1px_2px_rgba(23,24,28,0.02)]">
                <span className="material-symbols-outlined text-[18px] text-[#5C5852]">search</span>
                <input type="search" value={searchQuery} onChange={(event) => setSearchQuery(event.target.value)} placeholder="Search PO, buyer or product" aria-label="Search PO, buyer or product" className="h-full w-full min-w-0 bg-transparent text-[13px] text-[#17181C] outline-none placeholder:text-[#8F877D]" />
              </label>
              <button type="button" onClick={() => setNewOrdersFilterOpen((open) => !open)} aria-label="Filter new orders" aria-expanded={newOrdersFilterOpen} className={`relative flex min-h-[44px] items-center justify-center rounded-[12px] border bg-white ${statusFilter !== "ALL" ? "border-[#D68B0E] bg-[#FDF6EA]" : "border-[#E9DCCB]"}`}>
                <span className="material-symbols-outlined text-[20px] text-[#D68B0E]">filter_alt</span>
              </button>
            </div>

            {newOrdersFilterOpen && (
              <div className="rounded-[16px] border border-[#E9DCCB] bg-white p-3 shadow-lg">
                <div className="mb-2 flex items-center justify-between"><span className="text-[13px] font-semibold text-[#17181C]">Filter orders</span><button type="button" onClick={() => { setStatusFilter("ALL"); setNewOrdersFilterOpen(false); }} className="text-[12px] font-semibold text-[#D68B0E]">Reset</button></div>
                <select value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value); setNewOrdersFilterOpen(false); }} aria-label="Filter by order status" className="min-h-[42px] w-full rounded-[12px] border border-[#E9DCCB] bg-[#FDFCF8] px-3 text-[13px] text-[#17181C] outline-none focus:border-[#D68B0E]">
                  <option value="ALL">All new orders</option><option value="PO_CREATED">PO Created</option><option value="PENDING_ACCEPTANCE">Pending Acceptance</option>
                </select>
              </div>
            )}

            {loading ? (
              <div className="mt-6 flex justify-center py-8"><span className="h-8 w-8 animate-spin rounded-full border-[3px] border-[#F8E0C8] border-t-[#D68B0E]" /></div>
            ) : filteredOrders.length === 0 ? (
              <div className="mt-3 flex min-h-[240px] flex-col items-center justify-center rounded-[16px] border border-[#E9DCCB] bg-white px-5 py-8 text-center">
                <span className="material-symbols-outlined text-[36px] leading-none text-[#8F877D]">download</span>
                <h2 className="mt-4 text-[14.5px] font-semibold leading-[1.3] text-[#17181C]">{searchQuery || statusFilter !== "ALL" ? "No matching new orders" : "No new purchase orders"}</h2>
                <p className="mt-1.5 max-w-[300px] text-[12.5px] leading-[1.45] text-[#5C5852]">{searchQuery || statusFilter !== "ALL" ? "Try adjusting your search or filter." : "New purchase orders issued when a buyer accepts your quotation will appear here."}</p>
                {(searchQuery || statusFilter !== "ALL") && <button type="button" onClick={() => { setSearchQuery(""); setStatusFilter("ALL"); }} className="mt-3 min-h-[40px] rounded-[12px] bg-[#F8E0C8] px-4 text-[13px] font-semibold text-[#9B6209]">Clear search &amp; filter</button>}
              </div>
            ) : (
              <div className="space-y-3">
                {filteredOrders.map((order) => (
                  <article key={order.id} className="rounded-[16px] border border-[#E9DCCB] bg-white p-3 shadow-sm">
                    <div className="flex items-start justify-between gap-2.5"><div className="min-w-0"><p className="text-[12.5px] font-semibold text-[#D68B0E]">PO #{order.poNumber}</p><h2 className="mt-0.5 text-[14px] font-semibold text-[#17181C]">{order.items}</h2><p className="mt-1 text-[12px] text-[#5C5852]">Buyer: {order.buyer}</p></div><span className="rounded-full bg-[#FDF6EA] border border-[#F8E0C8] px-2.5 py-0.5 text-[11px] font-medium text-[#D68B0E]">New</span></div>
                    <div className="mt-2.5 flex items-center justify-between text-[12.5px]"><span className="text-[#5C5852]">Delivery: <strong className="font-medium text-[#17181C]">{order.deliveryDate}</strong></span><strong className="text-[15px] font-semibold text-[#17181C]">{order.amount}</strong></div>
                    <div className="mt-3 flex gap-2.5"><button type="button" onClick={() => router.push(`/production?orderId=${order.id}`)} className="min-h-[42px] flex-1 rounded-[12px] border border-[#D68B0E] text-[13px] font-semibold text-[#D68B0E]">View Details</button><button type="button" disabled={updatingId === order.id} onClick={() => handleStatusChange(order.id, "ACCEPTED")} className="min-h-[42px] flex-1 rounded-[12px] bg-[#D68B0E] text-[13px] font-semibold text-white disabled:opacity-60">{updatingId === order.id ? "Accepting..." : "Accept Order"}</button></div>
                  </article>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      <div
        className={
          !isSupplier
            ? "hidden md:block space-y-4 sm:space-y-6 max-w-7xl mx-auto pb-24 sm:pb-0"
            : (isDedicatedStageMobileView || (isSupplier && !activeStage))
              ? "hidden md:block space-y-4 sm:space-y-6 max-w-7xl mx-auto pb-24 sm:pb-0"
              : "space-y-4 sm:space-y-6 max-w-7xl mx-auto pb-24 sm:pb-0"
        }
      >
      {isSupplier && <div className={isNewOrdersMobileView ? "hidden md:block" : ""}><PaymentSetupReminder placement="orders" /></div>}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-3 sm:pb-4 border-b border-surface-container-high">
        <div>
          <h1 className="font-extrabold text-3xl text-on-surface leading-[1.2]">
            {isSupplier ? "Purchase Orders (POs)" : "My Orders"}
          </h1>
          <p className="hidden sm:block text-sm text-secondary mt-1 leading-[1.5]">
            Active and fulfilled B2B garment manufacturing contracts secured by payment milestones.
          </p>
        </div>

        {!isSupplier ? (
          <Link href="/rfqs">
            <Button variant="primary" icon="add">
              Issue New Purchase Order
            </Button>
          </Link>
        ) : (
          <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-800 text-xs font-semibold">
            <span className="material-symbols-outlined text-[16px]">precision_manufacturing</span>
            <span>Supplier Fulfillment Mode</span>
          </div>
        )}
      </div>

      {isSupplier && activeStage && (
        <div className="flex items-center justify-between gap-2 rounded-2xl border border-[#E9DCCB] bg-[#FDF6EA] px-3.5 py-2.5 text-[12.5px]">
          <div className="flex items-center gap-2 min-w-0">
            <span className="material-symbols-outlined text-[18px] text-[#D68B0E]">filter_alt</span>
            <span className="truncate font-semibold text-[#17181C]">
              {SUPPLIER_ORDER_STAGES.find((s) => s.key === activeStage)?.label || "Filtered"} Orders
            </span>
          </div>
          <button
            type="button"
            onClick={() => router.replace("/orders")}
            className="shrink-0 rounded-lg bg-white px-2.5 py-1 text-[11.5px] font-semibold text-[#D68B0E] border border-[#E9DCCB]"
          >
            Show All
          </button>
        </div>
      )}

      {isSupplier && (
        <>
          <div className="sm:hidden flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
            {[
              { label: "All", href: "/orders", active: !activeStage },
              ...SUPPLIER_ORDER_STAGES.map((st) => ({
                label: st.label,
                href: `/orders?stage=${encodeURIComponent(st.key)}`,
                active: activeStage === st.key,
              })),
            ].map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={`shrink-0 rounded-full border px-3 py-1.5 text-[12px] font-semibold leading-none transition ${
                  item.active
                    ? "border-[#D68B0E] bg-[#D68B0E] text-white"
                    : "border-[#E9DCCB] bg-white text-[#3F3D39]"
                }`}
              >
                {item.label}
              </Link>
            ))}
          </div>
          <div className="sm:hidden grid grid-cols-[minmax(0,1fr)_auto] gap-2.5">
          <label className="relative block min-w-0">
            <span className="material-symbols-outlined absolute left-3.5 top-1/2 -translate-y-1/2 text-[21px] text-secondary">search</span>
            <input
              type="search"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Search by PO ID, product or buyer..."
              aria-label="Search purchase orders"
              className="h-12 w-full rounded-2xl border border-outline-variant/50 bg-surface-container-lowest pl-11 pr-3 text-sm text-on-surface shadow-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/10 placeholder:text-secondary/80"
            />
          </label>
          <label className="relative flex h-12 items-center gap-2 rounded-2xl border border-outline-variant/50 bg-surface-container-lowest px-3 shadow-sm">
            <span className="material-symbols-outlined text-[20px] text-secondary">filter_list</span>
            <select
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
              aria-label="Filter purchase orders by status"
              className="max-w-[88px] appearance-none bg-transparent pr-4 text-sm font-semibold text-on-surface outline-none"
            >
              <option value="ALL">Filter</option>
              <option value="PO_CREATED">PO Created</option>
              <option value="PENDING_ACCEPTANCE">Pending</option>
              <option value="ACCEPTED">Accepted</option>
              <option value="SAMPLE_PENDING">Sample Pending</option>
              <option value="SAMPLE_APPROVED">Sample Approved</option>
              <option value="PRODUCTION_STARTED">Production</option>
              <option value="IN_PRODUCTION">In Production</option>
              <option value="QC_PENDING">QC Pending</option>
              <option value="READY_TO_DISPATCH">Ready to Dispatch</option>
              <option value="DISPATCHED">Dispatched</option>
              <option value="DELIVERED">Delivered</option>
              <option value="COMPLETED">Completed</option>
            </select>
            <span className="material-symbols-outlined pointer-events-none absolute right-2 text-[18px] text-secondary">expand_more</span>
          </label>
        </div>
        </>
      )}

      {loading ? (
        <div className="p-12 text-center flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-3 border-primary/20 border-t-primary rounded-full animate-spin"></div>
          <span className="text-xs font-mono text-secondary">Loading purchase orders from database...</span>
        </div>
      ) : filteredOrders.length === 0 ? (
        <div className="p-12 text-center bg-surface-container-lowest rounded-2xl border border-outline-variant/30">
          <p className="text-sm font-bold text-on-surface">{orders.length === 0 ? "No purchase orders found" : "No matching orders"}</p>
          <p className="text-xs text-secondary mt-1">{orders.length === 0 ? "Accept an incoming quotation from the RFQ page to issue a purchase order." : "Try another search term or status filter."}</p>
          {orders.length > 0 ? <Button variant="outline" size="sm" className="mt-4" onClick={() => { setSearchQuery(""); setStatusFilter("ALL"); }}>Clear Search & Filter</Button> : <Link href="/quotations">
            <Button variant="outline" size="sm" className="mt-4" icon="compare_arrows">
              View RFQs & Quotations
            </Button>
          </Link>}
        </div>
      ) : (
        <div className="space-y-4">
          {filteredOrders.map((po) => {
            const isDelivered = po.status === "DELIVERED";
            const isQc = po.status === "QC";
            return (
              <div
                key={po.id}
                className={
                  isSupplier
                    ? "p-4 sm:p-5 max-md:p-3 rounded-[24px] max-md:rounded-[16px] bg-surface-container-lowest max-md:bg-white border border-outline-variant/40 max-md:border-[#E9DCCB] shadow-sm flex flex-col gap-4 max-md:gap-3"
                    : "p-4 sm:p-5 rounded-[24px] bg-surface-container-lowest border border-outline-variant/40 shadow-sm flex flex-col gap-4"
                }
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 max-md:gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 mb-2 max-md:mb-1.5">
                      <span className="font-mono text-xs font-bold text-primary">{po.poNumber}</span>
                      <Badge variant={isDelivered ? "success" : isQc ? "warning" : "primary"} size="sm">
                        {po.status}
                      </Badge>
                      <span className="hidden sm:inline text-xs text-secondary">
                        • {po.supplier} ({po.city})
                      </span>
                    </div>
                    <h3 className={isSupplier ? "font-bold text-lg max-md:text-[14px] max-md:font-semibold leading-[1.25] text-on-surface" : "font-bold text-lg leading-[1.2] text-on-surface"}>{po.items}</h3>
                    <p className={isSupplier ? "text-sm max-md:text-[12.5px] text-secondary mt-1 leading-[1.5]" : "text-sm text-secondary mt-1 leading-[1.5]"}>
                      Buyer: <strong className="text-on-surface">{po.buyer}</strong>
                    </p>
                  </div>

                  <div className="text-left sm:text-right flex sm:block items-end justify-between gap-2 pt-1">
                    <span className={isSupplier ? "text-2xl max-md:text-[16px] font-bold font-mono text-primary" : "text-2xl font-bold font-mono text-primary"}>{po.amount}</span>
                    <p className="text-xs text-secondary font-medium">Target: {po.deliveryDate}</p>
                  </div>
                </div>

                {/* Progress Bar */}
                <div className="bg-[#FDFCF8] p-3.5 sm:p-4 rounded-2xl border border-[#E9DCCB]">
                  <div className="flex items-center justify-between text-xs mb-1.5 font-mono">
                    <span className="text-primary font-bold">{po.currentMilestone}</span>
                    <span className="text-secondary">{po.progress}% Completed</span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-surface-container-high overflow-hidden">
                    <div
                      className="h-full bg-primary rounded-full transition-all"
                      style={{ width: `${po.progress}%` }}
                    ></div>
                  </div>
                </div>

                {/* Actions Bar */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-surface-container-high">
                  {/* Supplier Stage Stepper Buttons */}
                  {isSupplier && po.status !== "COMPLETED" && (
                    <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                      <span className="text-xs text-secondary font-medium">Supplier Action:</span>
                      {(po.status === "PO_CREATED" || po.status === "PENDING_ACCEPTANCE") && (
                        <Button
                          variant="primary"
                          size="sm"
                          icon="verified"
                          className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold shadow-md ring-2 ring-emerald-500/20"
                          loading={updatingId === po.id}
                          onClick={() => handleStatusChange(po.id, "ACCEPTED")}
                        >
                          Accept Order
                        </Button>
                      )}
                      {po.status === "ACCEPTED" && (
                        <Button
                          variant="primary"
                          size="sm"
                          icon="send"
                          loading={updatingId === po.id}
                          onClick={() => handleStatusChange(po.id, "SAMPLE_PENDING")}
                        >
                          Dispatch PP Sample
                        </Button>
                      )}
                      {po.status === "SAMPLE_APPROVED" && (
                        <Button
                          variant="primary"
                          size="sm"
                          icon="precision_manufacturing"
                          loading={updatingId === po.id}
                          onClick={() => handleStatusChange(po.id, "PRODUCTION_STARTED")}
                        >
                          Start Bulk Production
                        </Button>
                      )}
                      {(po.status === "PRODUCTION_STARTED" || po.status === "IN_PRODUCTION") && (
                        <Button
                          variant="outline"
                          size="sm"
                          icon="fact_check"
                          loading={updatingId === po.id}
                          onClick={() => setQcModalOrder({ id: po.id, poNumber: po.poNumber })}
                        >
                          Submit for Quality Inspection
                        </Button>
                      )}
                      {(po.status === "QC_PENDING" || po.status === "QC") && (
                        <Button
                          variant="primary"
                          size="sm"
                          icon="verified"
                          loading={updatingId === po.id}
                          onClick={() => handleStatusChange(po.id, "READY_TO_DISPATCH")}
                        >
                          Quality Check Passed
                        </Button>
                      )}
                      {po.status === "READY_TO_DISPATCH" && (
                        <Button
                          variant="primary"
                          size="sm"
                          icon="local_shipping"
                          loading={updatingId === po.id}
                          onClick={() => handleStatusChange(po.id, "DISPATCHED")}
                        >
                          Dispatch Shipment
                        </Button>
                      )}
                    </div>
                  )}

                  {/* Buyer Stage Stepper Buttons */}
                  {!isSupplier && (
                    <div className="flex flex-wrap items-center gap-2">
                      {(po.status === "PO_CREATED" || po.status === "PENDING_ACCEPTANCE") && (
                        <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-50 text-amber-800 text-xs font-semibold border border-amber-200">
                          <span className="material-symbols-outlined text-[16px] text-amber-600 animate-spin">sync</span>
                          <span>PO Issued • Awaiting Factory Order Acceptance</span>
                        </div>
                      )}
                      {po.status === "ACCEPTED" && (
                        <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-800 text-xs font-semibold border border-emerald-200">
                          <span className="material-symbols-outlined text-[16px] text-emerald-600">check_circle</span>
                          <span>Order Accepted by Supplier • PP Sample in Progress</span>
                        </div>
                      )}
                      {po.status === "SAMPLE_PENDING" && (
                        <Button
                          variant="primary"
                          size="sm"
                          icon="check_circle"
                          loading={updatingId === po.id}
                          onClick={() => handleStatusChange(po.id, "SAMPLE_APPROVED")}
                        >
                          Approve PP Sample
                        </Button>
                      )}
                      {po.status === "DISPATCHED" && (
                        <Button
                          variant="primary"
                          size="sm"
                          icon="inventory"
                          loading={updatingId === po.id}
                          onClick={() => handleStatusChange(po.id, "DELIVERED")}
                        >
                          Confirm Delivery Received
                        </Button>
                      )}
                      {po.status === "DELIVERED" && (
                        <Button
                          variant="primary"
                          size="sm"
                          icon="payments"
                          loading={updatingId === po.id}
                          onClick={() => handleStatusChange(po.id, "COMPLETED")}
                        >
                          Release Payment & Complete
                        </Button>
                      )}
                      {po.status === "COMPLETED" && (
                        <Link href={`/reviews?orderId=${po.id}`}>
                          <Button variant="outline" size="sm" icon="star">
                            Submit Supplier Review
                          </Button>
                        </Link>
                      )}
                    </div>
                  )}

                  <div className="grid grid-cols-3 sm:flex sm:items-center gap-2 ml-auto w-full sm:w-auto">
                    <Link href={`/production?orderId=${po.id}`}>
                      <Button variant="outline" size="sm" icon="factory" className="w-full h-[68px] sm:h-9 flex-col sm:flex-row justify-center gap-1 sm:gap-1.5 px-1 text-[10px] sm:text-xs leading-tight whitespace-normal">
                        Track Milestones
                      </Button>
                    </Link>
                    <Link href={`/samples?orderId=${encodeURIComponent(po.id)}`}>
                      <Button variant="ghost" size="sm" icon="checkroom" className="w-full h-[68px] sm:h-9 flex-col sm:flex-row justify-center gap-1 sm:gap-1.5 px-1 text-[10px] sm:text-xs leading-tight whitespace-normal">
                        View Samples
                      </Button>
                    </Link>
                    <Link href="/payments">
                      <Button variant="ghost" size="sm" icon="account_balance_wallet" className="w-full h-[68px] sm:h-9 flex-col sm:flex-row justify-center gap-1 sm:gap-1.5 px-1 text-[10px] sm:text-xs leading-tight whitespace-normal">
                        Secure Payment
                      </Button>
                    </Link>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
      </div>

      {qcModalOrder && (
        <SupplierQcSubmitModal
          visible={Boolean(qcModalOrder)}
          orderId={qcModalOrder.id}
          poNumber={qcModalOrder.poNumber}
          onClose={() => setQcModalOrder(null)}
          onSubmitted={() => {
            setQcModalOrder(null);
            void loadOrders();
          }}
        />
      )}
    </>
  );
}

export default function OrdersPage() {
  return (
    <Suspense fallback={<div className="p-6 text-center text-xs text-secondary">Loading orders...</div>}>
      <OrdersPageContent />
    </Suspense>
  );
}
