"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/services/api";
import { readBuyerAuthScope } from "@/services/buyerCheckout.service";
import { resolveMediaUrl } from "@/components/marketplace/homeConfig";
import { BuyerMobileHeader } from "@/components/marketplace/BuyerMobileHeader";
import { BuyerMobileBottomNav } from "@/components/marketplace/BuyerMobileBottomNav";
import { useRealtimeSync } from "@/hooks/useRealtimeSync";

type RefundTab = "ALL" | "REQUESTED" | "PROCESSING" | "COMPLETED";
type RefundOrder = {
  id: string; poNumber: string; buyerOrgId: string; currency?: string; totalAmount: number | string;
  supplier?: { name?: string }; items?: Array<{ name?: string; quantity?: number }>;
  quotation?: { rfq?: { title?: string; sampleImageUrl?: string | null; items?: Array<{ catalogItem?: { imageUrl?: string | null; images?: Array<{ imageUrl: string }> } | null }> } | null };
  paymentPlan?: { milestones?: Array<{ id: string; title: string }> } | null;
  paymentTransactions?: Array<{ id: string; currency?: string; refunds?: Array<{ id: string; amount: number | string; status: string; reason?: string | null; createdAt: string }> }>;
};
type RefundEntry = { refundId: string; order: RefundOrder; amount: number; currency: string; status: "REQUESTED" | "UNDER_REVIEW" | "PROCESSING" | "COMPLETED" | "REJECTED"; reason?: string | null; createdAt: string };
const TOPICS = ["order:created", "order:updated", "payment:updated", "payment:refund_updated", "payment:setup_updated"];

function money(value: number | string, currency = "INR") {
  try { return new Intl.NumberFormat("en-IN", { style: "currency", currency, maximumFractionDigits: 0 }).format(Number(value || 0)); }
  catch { return `₹${Number(value || 0).toLocaleString("en-IN")}`; }
}
function dateLabel(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}
function refundSummary(order: RefundOrder) {
  const items = order.items || [];
  const image = order.quotation?.rfq?.items?.map((item) => item.catalogItem?.imageUrl || item.catalogItem?.images?.[0]?.imageUrl).find(Boolean) || order.quotation?.rfq?.sampleImageUrl;
  return {
    title: items.length === 1 ? items[0].name || "Order item" : items.length > 1 ? `${items[0].name || "Order item"} +${items.length - 1} more` : order.quotation?.rfq?.title || "Purchase order",
    qty: items.reduce((sum, item) => sum + Number(item.quantity || 0), 0),
    image: image ? resolveMediaUrl(image) : "",
  };
}
function stepsFor(status: RefundEntry["status"]) {
  return status === "PROCESSING"
    ? [{ label: "Requested", done: true }, { label: "Under Review", done: true }, { label: "Processing", active: true }, { label: "Completed" }]
    : status === "UNDER_REVIEW"
      ? [{ label: "Requested", done: true }, { label: "Under Review", active: true }, { label: "Processing" }, { label: "Completed" }]
      : [{ label: "Requested", active: true }, { label: "Under Review" }, { label: "Processing" }, { label: "Completed" }];
}

export default function BuyerRefundsPage() {
  const router = useRouter();
  const [refunds, setRefunds] = useState<RefundEntry[]>([]);
  const [activeTab, setActiveTab] = useState<RefundTab>("ALL");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    setError("");
    try {
      const scope = readBuyerAuthScope();
      if (!scope.isAuthenticated || !scope.isBuyer || !scope.buyerOrgId) {
        router.replace(`/login?redirect=${encodeURIComponent("/buyer/refunds")}`);
        return;
      }
      const [ordersResponse, paymentResponse] = await Promise.all([
        api.get<RefundOrder[]>("/purchase-orders"),
        api.get<{ orders?: RefundOrder[] }>("/payments/dashboard").catch(() => ({ orders: [] })),
      ]);
      const payments = new Map<string, RefundOrder>((paymentResponse?.orders || []).filter((order) => order.buyerOrgId === scope.buyerOrgId).map((order) => [order.id, order] as const));
      const buyerOrders = (Array.isArray(ordersResponse) ? ordersResponse : []).filter((order) => order.buyerOrgId === scope.buyerOrgId).map((order) => ({
        ...order,
        paymentTransactions: payments.get(order.id)?.paymentTransactions || [],
        paymentPlan: payments.get(order.id)?.paymentPlan || null,
      }));
      const entries: RefundEntry[] = [];
      for (const order of buyerOrders) {
        for (const transaction of order.paymentTransactions || []) {
          for (const refund of transaction.refunds || []) {
            const raw = String(refund.status || "REQUESTED").toUpperCase();
            const status: RefundEntry["status"] = ["PROCESSED", "COMPLETED"].includes(raw) ? "COMPLETED" : raw === "UNDER_REVIEW" ? "UNDER_REVIEW" : raw === "PROCESSING" ? "PROCESSING" : raw === "REJECTED" ? "REJECTED" : "REQUESTED";
            entries.push({ refundId: refund.id, order, amount: Number(refund.amount || 0), currency: transaction.currency || order.currency || "INR", status, reason: refund.reason, createdAt: refund.createdAt });
          }
        }
      }
      entries.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      setRefunds(entries);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to load refunds.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [router]);

  useEffect(() => { void load(); }, [load]);
  useRealtimeSync({ topics: TOPICS, onSync: () => load(true), pollIntervalMs: 30000 });

  const counts = useMemo(() => ({
    ALL: refunds.length,
    REQUESTED: refunds.filter((entry) => entry.status === "REQUESTED").length,
    PROCESSING: refunds.filter((entry) => ["PROCESSING", "UNDER_REVIEW"].includes(entry.status)).length,
    COMPLETED: refunds.filter((entry) => entry.status === "COMPLETED").length,
  }), [refunds]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return refunds.filter((entry) => {
      if (activeTab === "COMPLETED" && entry.status !== "COMPLETED") return false;
      if (activeTab === "REQUESTED" && entry.status !== "REQUESTED") return false;
      if (activeTab === "PROCESSING" && !["PROCESSING", "UNDER_REVIEW"].includes(entry.status)) return false;
      if (!query) return true;
      const summary = refundSummary(entry.order);
      return [entry.order.poNumber, entry.order.supplier?.name, summary.title].some((value) => String(value || "").toLowerCase().includes(query));
    });
  }, [refunds, activeTab, search]);

  return (
    <div className="min-h-[100dvh] bg-white text-[#17181C] md:hidden">
      <BuyerMobileHeader />
      <div className="flex h-[46px] items-center gap-[10px] border-b border-[#FDFCF8] bg-white px-[14px]">
        <button type="button" onClick={() => router.back()} aria-label="Go back" className="p-[2px]"><span className="material-symbols-outlined text-[22px]">arrow_back</span></button>
        <h1 className="text-[18px] font-bold tracking-[-0.2px]">Refunds</h1>
      </div>
      <section className="flex flex-col gap-[10px] border-b border-[#FDFCF8] bg-white px-[14px] pt-[10px] pb-[10px]">
        <div className="flex items-center gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {([{ key: "ALL", label: "All" }, { key: "REQUESTED", label: "Requested" }, { key: "PROCESSING", label: "Processing" }, { key: "COMPLETED", label: "Completed" }] as const).map((tab) => (
            <button key={tab.key} type="button" onClick={() => setActiveTab(tab.key)} className={`shrink-0 rounded-full border px-3 py-[6px] text-[12px] font-semibold ${activeTab === tab.key ? "border-[#D68B0E] bg-[#D68B0E] font-bold text-white" : "border-[#E9DCCB] bg-white text-[#3F3D39]"}`}>
              {tab.label} ({counts[tab.key]})
            </button>
          ))}
        </div>
        <label className="flex h-10 items-center gap-2 rounded-[10px] border border-[#E9DCCB] bg-[#FDFCF8] px-3">
          <span className="material-symbols-outlined text-[18px] text-[#5C5852]">search</span>
          <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search by Order ID, Supplier..." className="min-w-0 flex-1 bg-transparent p-0 text-[13px] outline-none placeholder:text-[#8F877D]" />
          {search && <button type="button" onClick={() => setSearch("")} className="text-[#8F877D]"><span className="material-symbols-outlined text-[16px]">close</span></button>}
        </label>
      </section>

      {loading ? (
        <main className="min-h-[calc(100dvh-285px)] space-y-3 bg-[#F7F7F9] p-[14px] pb-[100px]">{[0,1].map((i) => <div key={i} className="h-[190px] animate-pulse rounded-[14px] border border-[#E9DCCB] bg-white" />)}</main>
      ) : error ? (
        <main className="flex min-h-[calc(100dvh-285px)] flex-col items-center justify-center gap-[10px] bg-white px-7 pb-[100px] text-center">
          <span className="material-symbols-outlined text-[34px] text-[#8F877D]">cloud_alert</span><p className="text-[17px] font-extrabold">Unable to load refunds</p><p className="text-[13px] leading-[19px] text-[#5C5852]">{error}</p><button type="button" onClick={() => void load()} className="rounded-[10px] bg-[#D68B0E] px-5 py-[10px] text-[13.5px] font-bold text-white">Try Again</button>
        </main>
      ) : filtered.length === 0 ? (
        <main className="flex min-h-[calc(100dvh-285px)] flex-col items-center justify-center gap-[10px] bg-white px-7 pb-[100px] text-center">
          <span className="material-symbols-outlined text-[44px] text-[#D6B06B]">cached</span>
          <p className="text-[17px] font-extrabold">No refunds found</p>
          <p className="max-w-[340px] text-[13px] leading-[19px] text-[#777777]">Any refund requests or completed refunds for your orders will be tracked here.</p>
          <button type="button" onClick={() => router.push("/buyer/payment-history")} className="mt-[6px] rounded-[10px] border border-[#D68B0E] px-4 py-[9px] text-[13px] font-bold text-[#A66B08]">View Payment History</button>
        </main>
      ) : (
        <main className="min-h-[calc(100dvh-285px)] space-y-3 bg-[#F7F7F9] p-[14px] pb-[calc(100px+env(safe-area-inset-bottom))]">
          {filtered.map((entry) => {
            const summary = refundSummary(entry.order);
            const completed = entry.status === "COMPLETED";
            const rejected = entry.status === "REJECTED";
            const statusLabel = completed ? "Refund Completed" : rejected ? "Refund Declined" : entry.status === "PROCESSING" ? "Refund Processing" : "Refund Requested";
            const tone = completed ? "bg-[#E8F6EF] text-[#008F55]" : rejected ? "bg-[#FEE2E2] text-[#B91C1C]" : "bg-[#FEF3C7] text-[#B45309]";
            return (
              <article key={entry.refundId} className="flex flex-col gap-2 rounded-[14px] border border-[#E9DCCB] bg-white p-[13px]">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0"><h2 className="text-[14.5px] font-extrabold">#{entry.order.poNumber}</h2><p className="mt-[1px] truncate text-[12.5px] font-medium text-[#3F3D39]">{entry.order.supplier?.name || "Verified Supplier"}</p></div>
                  <span className={`shrink-0 rounded-full px-[10px] py-1 text-[11px] font-bold ${tone}`}>{statusLabel}</span>
                </div>
                <div className="flex items-center gap-3 py-[6px]">
                  <div className="flex h-[62px] w-[62px] shrink-0 items-center justify-center overflow-hidden rounded-[10px] border border-[#FDFCF8] bg-[#FDFCF8] p-1">{summary.image ? <img src={summary.image} alt={summary.title} className="h-full w-full object-contain" /> : <span className="material-symbols-outlined text-[28px] text-[#8F877D]">checkroom</span>}</div>
                  <div className="min-w-0 flex-1"><p className="line-clamp-2 text-[13.5px] font-bold">{summary.title}</p><p className="text-[12px] text-[#5C5852]">Qty: {summary.qty.toLocaleString("en-IN")} pcs</p><p className="mt-[1px] text-[15px] font-extrabold">{money(entry.amount, entry.currency)}</p></div>
                </div>
                {completed ? <div className="flex items-center gap-[5px] py-[2px] text-[#008F55]"><span className="material-symbols-outlined text-[16px]">check_circle</span><span className="text-[12px] font-semibold">Refunded on {dateLabel(entry.createdAt)}</span></div> : !rejected ? (
                  <div className="flex items-start px-1 pt-1">
                    {stepsFor(entry.status).map((step, index, arr) => <div key={step.label} className="relative flex flex-1 flex-col items-center gap-1">
                      {index < arr.length - 1 && <span className={`absolute left-1/2 top-[8px] h-[2px] w-full ${step.done || step.active ? "bg-[#D68B0E]" : "bg-[#E5E5E5]"}`} />}
                      <span className={`relative z-[1] h-[16px] w-[16px] rounded-full border-2 ${step.done || step.active ? "border-[#D68B0E] bg-[#D68B0E]" : "border-[#D5D5D5] bg-white"}`} />
                      <span className={`text-center text-[9px] leading-tight ${step.done || step.active ? "font-semibold text-[#A66B08]" : "text-[#777777]"}`}>{step.label}</span>
                    </div>)}
                  </div>
                ) : null}
                <button type="button" onClick={() => router.push(`/orders?orderId=${encodeURIComponent(entry.order.id)}`)} className={`h-10 w-full rounded-[10px] text-[13px] font-bold ${completed ? "border border-[#D68B0E] bg-white text-[#A66B08]" : "bg-[#D68B0E] text-white"}`}>{completed ? "View Details" : "View Refund Details"}</button>
              </article>
            );
          })}
          <button type="button" onClick={() => { setRefreshing(true); void load(true); }} className="mx-auto flex items-center gap-2 py-2 text-[12px] font-semibold text-[#A66B08]"><span className={`material-symbols-outlined text-[17px] ${refreshing ? "animate-spin" : ""}`}>refresh</span>Refresh refunds</button>
        </main>
      )}
      <BuyerMobileBottomNav activeTab="orders" />
    </div>
  );
}
