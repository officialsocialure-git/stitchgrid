"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/hooks/useAuth";
import { useRealtimeSync } from "@/hooks/useRealtimeSync";
import {
  fetchSupplierOrdersDataset,
  formatSupplierDate,
  formatSupplierMoney,
  getOrderPrimarySummary,
  type SupplierOrderRecord,
} from "./supplierOrderService";

const FILTERS = [
  ["ALL", "All Orders"], ["NEW", "New Orders"], ["IN_PRODUCTION_PIPELINE", "In Production (All Stages)"],
  ["PENDING_ACCEPTANCE", "Pending Acceptance"], ["ACCEPTED", "Accepted"], ["SAMPLE_PENDING", "Sample Pending"],
  ["SAMPLE_APPROVED", "Sample Approved"], ["PRODUCTION_STARTED", "Production Started"], ["IN_PRODUCTION", "In Production"],
  ["QC_PENDING", "QC Pending"], ["QC", "QC"], ["READY_TO_DISPATCH", "Ready to Dispatch"],
  ["DISPATCHED", "Dispatched"], ["DELIVERED", "Delivered"], ["COMPLETED", "Completed"], ["RETURNS", "Returns & Cancellations"], ["CANCELLED", "Cancelled"],
] as const;
type FilterKey = typeof FILTERS[number][0];

export default function SupplierMyOrdersMobileView() {
  const router = useRouter();
  const { membership } = useAuth();
  const [orders, setOrders] = useState<SupplierOrderRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<FilterKey>("ALL");
  const [filterOpen, setFilterOpen] = useState(false);
  const [sortBy, setSortBy] = useState<"NEWEST" | "DELIVERY_ASC" | "AMOUNT_DESC">("NEWEST");

  const orgId = membership?.organizationId || membership?.organization?.id || "";
  const load = useCallback(async (quiet = false) => {
    if (quiet) setRefreshing(true); else setLoading(true);
    setError("");
    try {
      const data = await fetchSupplierOrdersDataset(orgId);
      setOrders(data.orders);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to load your purchase orders.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [orgId]);

  useEffect(() => { void load(); }, [load]);
  useRealtimeSync({
    topics: ["order:created", "order:updated", "payment:updated", "payment:refund_updated", "sample:created", "sample:updated", "qc:submitted", "qc:reviewed", "milestone:updated"],
    onSync: () => { void load(true); },
    pollIntervalMs: 25000,
    enabled: !!orgId,
  });

  const visibleOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = orders.filter(order => {
      const summary = getOrderPrimarySummary(order);
      const matchesSearch = !q || [order.poNumber, summary.title, order.buyer?.name || "", ...(order.items || []).map(item => item.name)].some(value => value.toLowerCase().includes(q));
      const status = order.status;
      const matchesFilter = filter === "ALL" ||
        (filter === "NEW" && ["PO_CREATED", "PENDING_ACCEPTANCE"].includes(status)) ||
        (filter === "IN_PRODUCTION_PIPELINE" && ["ACCEPTED", "SAMPLE_PENDING", "SAMPLE_APPROVED", "PRODUCTION_STARTED", "IN_PRODUCTION", "QC_PENDING", "QC"].includes(status)) ||
        (filter === "RETURNS" && (status === "CANCELLED" || (order.paymentTransactions || []).some(tx => (tx.refunds || []).length > 0))) ||
        (filter === "IN_PRODUCTION" && status === "IN_PRODUCTION") ||
        (filter === "QC_PENDING" && status === "QC_PENDING") || status === filter;
      return matchesSearch && matchesFilter;
    });
    if (sortBy === "DELIVERY_ASC") list = [...list].sort((a,b) => new Date(a.expectedDate || a.createdAt).getTime() - new Date(b.expectedDate || b.createdAt).getTime());
    if (sortBy === "AMOUNT_DESC") list = [...list].sort((a,b) => Number(b.totalAmount || 0) - Number(a.totalAmount || 0));
    if (sortBy === "NEWEST") list = [...list].sort((a,b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    return list;
  }, [orders, search, filter, sortBy]);

  const countLabel = filter === "ALL" ? orders.length : visibleOrders.length;
  const applyAction = async (order: SupplierOrderRecord, nextStatus: string) => {
    if (nextStatus === "PAYMENT") { router.push(`/payments?orderId=${encodeURIComponent(order.id)}`); return; }
    if (nextStatus === "SAMPLES") { router.push(`/samples?orderId=${encodeURIComponent(order.id)}`); return; }
    if (nextStatus === "PRODUCTION") { router.push(`/orders?stage=in-production`); return; }
    if (nextStatus === "DETAILS") { router.push(`/production?orderId=${encodeURIComponent(order.id)}`); return; }
  };

  return (
    <section className="md:hidden -mx-4 -mt-4 min-h-[calc(100dvh-128px)] bg-[#FDFCF8] pb-5 text-[#17181C]">
      <div className="relative mx-0 flex min-h-[205px] items-start overflow-hidden bg-gradient-to-br from-[#FFF8ED] via-[#F8E0C8] to-[#F4D5A7] px-4 py-6">
        <div className="relative z-[1] max-w-[62%]">
          <h1 className="text-[25px] font-extrabold leading-tight tracking-tight text-[#17181C]">Purchase Orders</h1>
          <p className="mt-3 text-[15px] leading-[1.5] text-[#51483D]">Track, manage and fulfill your confirmed orders.</p>
        </div>
        <div aria-hidden="true" className="absolute -right-5 bottom-0 flex h-[175px] w-[48%] items-end justify-center opacity-90">
          <div className="relative mb-3 flex h-[128px] w-[90px] items-center justify-center rounded-t-[44px] border border-[#C99B63] bg-[#FFF9EF] shadow-lg">
            <div className="absolute -top-5 h-7 w-4 rounded-t-full bg-[#C18B4D]"/>
            <div className="absolute left-1/2 top-0 h-full w-px bg-[#D6B17F]"/>
            <div className="absolute left-3 top-8 h-1 w-16 bg-[#D6B17F]"/>
          </div>
          <div className="absolute bottom-4 right-0 flex flex-col gap-1">
            <div className="h-5 w-28 rounded-full bg-[#D6A45E] shadow-md"/>
            <div className="h-5 w-32 rounded-full bg-[#E4B875] shadow-md"/>
            <div className="h-5 w-24 rounded-full bg-[#B9874D] shadow-md"/>
          </div>
          <div className="absolute bottom-4 left-0 flex h-12 items-end gap-1">
            <div className="h-7 w-4 rounded-t-md bg-[#B9874D]"/><div className="h-10 w-5 rounded-t-md bg-[#D6A45E]"/>
          </div>
        </div>
        <div className="absolute -right-8 -top-12 h-44 w-44 rounded-full bg-white/35 blur-2xl"/>
      </div>

      <div className="space-y-3 px-3.5 pt-3.5">
        <div className="grid grid-cols-[minmax(0,1fr)_54px] gap-2.5">
          <label className="flex min-h-[54px] min-w-0 items-center gap-3 rounded-[17px] border border-[#E3DED5] bg-white px-3.5 shadow-sm">
            <span className="material-symbols-outlined text-[27px] text-[#69717D]">search</span>
            <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search by PO ID, product or buyer..." className="w-full min-w-0 bg-transparent text-[14px] text-[#17181C] outline-none placeholder:text-[#777B82]"/>
            {search && <button type="button" onClick={() => setSearch("")} aria-label="Clear search" className="text-[#777B82]"><span className="material-symbols-outlined">close</span></button>}
          </label>
          <button type="button" onClick={() => setFilterOpen(true)} aria-label="Filter purchase orders" className="flex min-h-[54px] items-center justify-center rounded-[17px] border border-[#E3DED5] bg-white text-[#5C5852] shadow-sm"><span className="material-symbols-outlined text-[28px]">filter_list</span></button>
        </div>

        {(filter !== "ALL" || sortBy !== "NEWEST") && <div className="flex items-center justify-between rounded-xl bg-[#F8E0C8]/60 px-3 py-2 text-[12px]"><span className="font-semibold text-[#8A5700]">{FILTERS.find(f => f[0] === filter)?.[1]} · {countLabel} orders</span><button type="button" onClick={() => {setFilter("ALL");setSortBy("NEWEST");}} className="font-bold text-[#A86A08]">Reset</button></div>}

        {error && <div role="alert" className="rounded-xl border border-[#E8B9A7] bg-[#FFF4EF] p-3 text-[12px] text-[#A33D25]">{error}<button onClick={() => void load()} className="ml-2 font-bold underline">Retry</button></div>}
        {loading ? <div className="space-y-3">{[1,2,3].map(n => <div key={n} className="h-[230px] animate-pulse rounded-[24px] border border-[#E9DCCB] bg-white"/> )}</div>
        : visibleOrders.length === 0 ? <div className="flex min-h-[245px] flex-col items-center justify-center rounded-[22px] border border-[#E9DCCB] bg-white px-6 text-center"><span className="material-symbols-outlined text-[42px] text-[#C18A34]">inventory_2</span><h2 className="mt-3 text-[16px] font-bold">{orders.length ? "No matching purchase orders" : "No purchase orders found"}</h2><p className="mt-1.5 text-[13px] leading-5 text-[#69717D]">{orders.length ? "Try changing your search or filter." : "Purchase orders issued when buyers accept your quotations will appear here."}</p>{(search || filter !== "ALL") && <button onClick={() => {setSearch("");setFilter("ALL");}} className="mt-3 rounded-xl bg-[#F8E0C8] px-4 py-2 text-[13px] font-bold text-[#8A5700]">Clear filters</button>}</div>
        : <div className="space-y-3.5">
          {visibleOrders.map(order => {
            const summary = getOrderPrimarySummary(order);
            const qty = summary.totalQty || 0;
            const productName = (order.items || []).map(item => item.name).filter(Boolean).join(", ") || summary.title;
            return <article key={order.id} className="overflow-hidden rounded-[25px] border border-[#E5E0D7] bg-white p-3.5 shadow-[0_1px_3px_rgba(30,24,16,0.07)]">
              <div className="flex items-start gap-3">
                {summary.imageUri ? <img src={summary.imageUri} alt={productName} className="h-[112px] w-[112px] shrink-0 rounded-[15px] bg-[#F7F4EE] object-contain"/> : <div className="flex h-[112px] w-[112px] shrink-0 items-center justify-center rounded-[15px] bg-[#FBF4E9] text-[#C18A34]"><span className="material-symbols-outlined text-[43px]">checkroom</span></div>}
                <div className="min-w-0 flex-1 pt-0.5">
                  <h2 className="line-clamp-2 text-[17px] font-extrabold leading-[1.25] text-[#17181C]">{productName}</h2>
                  <p className="mt-3 text-[13px] text-[#69717D]">Total: {qty.toLocaleString("en-IN")} pcs</p>
                  <p className="mt-1 text-[16px] font-extrabold text-[#A96A08]">Cost: {formatSupplierMoney(order.totalAmount, order.currency)}</p>
                  <p className="mt-1 text-[12.5px] text-[#69717D]">Target: {formatSupplierDate(order.expectedDate)}</p>
                </div>
              </div>
              {order.status === "ACCEPTED" && <div className="mt-3 rounded-xl border border-[#F1D8A9] bg-[#FFF9ED] px-3 py-2 text-[11.5px] leading-4 text-[#8A5700]">Awaiting buyer sample request. Sample price can be set once the request is created.</div>}
              {(order.status === "QC_PENDING" || order.status === "QC") && <div className="mt-3 rounded-xl border border-[#F1D8A9] bg-[#FFF9ED] px-3 py-2 text-[11.5px] leading-4 text-[#8A5700]">QC report submitted · Awaiting buyer approval.</div>}
              {order.status === "READY_TO_DISPATCH" && <div className="mt-3 rounded-xl border border-[#F1D8A9] bg-[#FFF9ED] px-3 py-2 text-[11.5px] leading-4 text-[#8A5700]">{order.deliveryAddressStatus === "CONFIRMED" ? "Buyer delivery address received · Ready to dispatch." : order.deliveryAddressStatus === "REQUESTED" ? "Delivery address requested · Waiting for buyer." : "Buyer delivery address is required before dispatch."}</div>}
              {order.status === "COMPLETED" && <div className="mt-3 rounded-xl bg-[#EFF8F2] px-3 py-2 text-[12px] font-semibold text-[#008F55]">Order completed successfully.</div>}
              {order.status === "CANCELLED" && <div className="mt-3 rounded-xl bg-[#FFF1EF] px-3 py-2 text-[12px] font-semibold text-[#B42318]">This purchase order was cancelled.</div>}
              <div className="my-4 h-px bg-[#E9E5DE]"/>
              <div className="grid grid-cols-3 gap-2">
                <button type="button" onClick={() => applyAction(order,"PAYMENT")} className="flex min-h-[105px] flex-col items-center justify-center gap-2 rounded-[17px] bg-[#FFF4E3] px-1.5 text-center text-[#17181C] active:bg-[#F8E0C8]">
                  <span className="material-symbols-outlined text-[34px] text-[#A96A08]">account_balance_wallet</span><span className="text-[12.5px] font-bold leading-[1.2]">Set First Payment</span>
                </button>
                <button type="button" onClick={() => applyAction(order,"SAMPLES")} className="flex min-h-[105px] flex-col items-center justify-center gap-2 rounded-[17px] bg-[#FFF4E3] px-1.5 text-center text-[#17181C] active:bg-[#F8E0C8]">
                  <span className="material-symbols-outlined text-[34px] text-[#A96A08]">checkroom</span><span className="text-[12.5px] font-bold leading-[1.2]">View Samples</span>
                </button>
                <button type="button" onClick={() => applyAction(order,"PAYMENT")} className="flex min-h-[105px] flex-col items-center justify-center gap-2 rounded-[17px] bg-[#FFF4E3] px-1.5 text-center text-[#17181C] active:bg-[#F8E0C8]">
                  <span className="material-symbols-outlined text-[34px] text-[#A96A08]">account_balance_wallet</span><span className="text-[12.5px] font-bold leading-[1.2]">Payment Status</span>
                </button>
              </div>
            </article>;
          })}
        </div>}
        <div className="pb-3 text-center text-[11px] text-[#8F877D]">{refreshing ? "Refreshing orders..." : `${visibleOrders.length} purchase order${visibleOrders.length === 1 ? "" : "s"}`}</div>
      </div>

      {filterOpen && <div className="fixed inset-0 z-[110] flex items-end justify-center bg-black/45 md:hidden" onClick={() => setFilterOpen(false)}>
        <div role="dialog" aria-modal="true" aria-label="Filter Purchase Orders" className="max-h-[78dvh] w-full max-w-[516px] overflow-hidden rounded-t-[26px] bg-white p-4 pb-8" onClick={e => e.stopPropagation()}>
          <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-[#E9DCCB]"/>
          <div className="mb-3 flex items-center justify-between"><h2 className="text-[17px] font-bold">Filter Purchase Orders</h2><button onClick={() => setFilterOpen(false)} aria-label="Close filter" className="text-[#5C5852]"><span className="material-symbols-outlined">close</span></button></div>
          <div className="max-h-[58dvh] space-y-1 overflow-y-auto">{FILTERS.map(([value,label]) => <button key={value} type="button" onClick={() => {setFilter(value);setFilterOpen(false);}} className="flex min-h-[45px] w-full items-center justify-between border-b border-[#F0ECE5] px-2 text-left text-[13px]"><span className={filter===value?"font-bold text-[#A96A08]":"text-[#272727]"}>{label}</span><span className={`material-symbols-outlined ${filter===value?"text-[#D68B0E]":"text-[#B9B2A8]"}`}>{filter===value?"radio_button_checked":"radio_button_unchecked"}</span></button>)}</div>
          <div className="mt-3 border-t border-[#EEE8DF] pt-3"><p className="mb-2 text-[12px] font-bold text-[#5C5852]">Sort orders</p><div className="grid grid-cols-3 gap-2">{[["NEWEST","Newest"],["DELIVERY_ASC","Delivery"],["AMOUNT_DESC","Amount"]].map(([value,label])=><button key={value} onClick={()=>setSortBy(value as any)} className={`min-h-[39px] rounded-xl border text-[11.5px] font-bold ${sortBy===value?"border-[#D68B0E] bg-[#FFF4E3] text-[#A96A08]":"border-[#E9DCCB] text-[#5C5852]"}`}>{label}</button>)}</div></div>
        </div>
      </div>}
    </section>
  );
}
