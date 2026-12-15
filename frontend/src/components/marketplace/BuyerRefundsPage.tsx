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
    <div className="min-h-[100dvh] bg-[#FDFCF8] text-[#17181C] md:hidden">
      <BuyerMobileHeader />
      <div className="flex h-[52px] items-center gap-2 border-b border-[#E9DCCB] bg-white px-4">
        <button type="button" onClick={() => router.back()} aria-label="Go back" className="grid h-10 w-10 -ml-2 place-items-center"><span className="material-symbols-outlined text-[20px]">arrow_back</span></button>
        <h1 className="text-[18px] font-semibold tracking-[-0.2px]">Refunds</h1>
      </div>
      <section className="flex flex-col gap-2.5 border-b border-[#E9DCCB] bg-white px-4 py-2.5">
        <div className="flex items-center gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {([{ key: "ALL", label: "All" }, { key: "REQUESTED", label: "Requested" }, { key: "PROCESSING", label: "Processing" }, { key: "COMPLETED", label: "Completed" }] as const).map((tab) => (
            <button key={tab.key} type="button" onClick={() => setActiveTab(tab.key)} className={`shrink-0 min-h-[36px] rounded-full border px-3 py-1.5 text-[12px] font-medium ${activeTab === tab.key ? "border-[#D68B0E] bg-[#D68B0E] font-semibold text-white" : "border-[#E9DCCB] bg-white text-[#17181C]"}`}>
              {tab.label} ({counts[tab.key]})
            </button>
          ))}
        </div>
        <label className="flex h-[42px] items-center gap-2 rounded-[12px] border border-[#E9DCCB] bg-[#FDFCF8] px-3">
          <span className="material-symbols-outlined text-[18px] text-[#5C5852]">search</span>
          <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search by Order ID, Supplier..." className="min-w-0 flex-1 bg-transparent p-0 text-[13px] outline-none placeholder:text-[#8F877D]" />
          {search && <button type="button" onClick={() => setSearch("")} className="text-[#8F877D]"><span className="material-symbols-outlined text-[16px]">close</span></button>}
        </label>
      </section>

      {loading ? (
        <main className="min-h-[calc(100dvh-285px)] space-y-3 bg-[#FDFCF8] p-4 pb-[calc(84px+env(safe-area-inset-bottom))]">{[0,1].map((i) => <div key={i} className="h-[190px] animate-pulse rounded-[16px] border border-[#E9DCCB] bg-white" />)}</main>
      ) : error ? (
        <main className="flex min-h-[calc(100dvh-285px)] flex-col items-center justify-center gap-2.5 bg-[#FDFCF8] px-4 pb-[calc(84px+env(safe-area-inset-bottom))] text-center">
          <span className="material-symbols-outlined text-[30px] text-[#8F877D]">cloud_alert</span><p className="text-[14.5px] font-semibold">Unable to load refunds</p><p className="text-[12.5px] leading-[18px] text-[#5C5852]">{error}</p><button type="button" onClick={() => void load()} className="min-h-[42px] rounded-[12px] bg-[#D68B0E] px-5 text-[13.5px] font-semibold text-white">Try Again</button>
        </main>
      ) : filtered.length === 0 ? (
        <main className="flex min-h-[calc(100dvh-285px)] flex-col items-center justify-center gap-2.5 bg-[#FDFCF8] px-4 pb-[calc(84px+env(safe-area-inset-bottom))] text-center">
          <span className="material-symbols-outlined text-[36px] text-[#D68B0E]">cached</span>
          <p className="text-[14.5px] font-semibold">No refunds found</p>
          <p className="max-w-[340px] text-[12.5px] leading-[18px] text-[#5C5852]">Any refund requests or completed refunds for your orders will be tracked here.</p>
          <button type="button" onClick={() => router.push("/buyer/payment-history")} className="mt-1 min-h-[42px] rounded-[12px] border border-[#D68B0E] px-4 text-[13.5px] font-semibold text-[#A66B08]">View Payment History</button>
        </main>
      ) : (
        <main className="min-h-[calc(100dvh-285px)] space-y-3 bg-[#FDFCF8] px-4 py-3 pb-[calc(84px+env(safe-area-inset-bottom))]">
          {filtered.map((entry) => {
            const summary = refundSummary(entry.order);
            const completed = entry.status === "COMPLETED";
            const rejected = entry.status === "REJECTED";
            const statusLabel = completed ? "Refund Completed" : rejected ? "Refund Declined" : entry.status === "PROCESSING" ? "Refund Processing" : "Refund Requested";
            const tone = completed ? "bg-[#E8F6EF] text-[#008F55]" : rejected ? "bg-[#FEE2E2] text-[#B91C1C]" : "bg-[#FEF3C7] text-[#B45309]";
            return (
              <article key={entry.refundId} className="flex flex-col gap-2.5 rounded-[16px] border border-[#E9DCCB] bg-white p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0"><h2 className="text-[13.5px] font-semibold">#{entry.order.poNumber}</h2><p className="mt-0.5 truncate text-[12px] font-normal text-[#5C5852]">{entry.order.supplier?.name || "Verified Supplier"}</p></div>
                  <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-medium ${tone}`}>{statusLabel}</span>
                </div>
                <div className="flex items-center gap-3 py-1">
                  <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-[10px] border border-[#E9DCCB] bg-[#FDFCF8] p-1">{summary.image ? <img src={summary.image} alt={summary.title} className="h-full w-full object-contain" /> : <span className="material-symbols-outlined text-[24px] text-[#D68B0E]">checkroom</span>}</div>
                  <div className="min-w-0 flex-1 space-y-0.5"><p className="line-clamp-2 text-[13.5px] font-semibold">{summary.title}</p><p className="text-[12px] text-[#5C5852]">Qty: {summary.qty.toLocaleString("en-IN")} pcs</p><p className="text-[15.5px] font-semibold">{money(entry.amount, entry.currency)}</p></div>
                </div>
                {completed ? <div className="flex items-center gap-[5px] py-[2px] text-[#008F55]"><span className="material-symbols-outlined text-[16px]">check_circle</span><span className="text-[12px] font-medium">Refunded on {dateLabel(entry.createdAt)}</span></div> : !rejected ? (
                  <div className="flex items-start px-1 pt-1">
                    {stepsFor(entry.status).map((step, index, arr) => <div key={step.label} className="relative flex flex-1 flex-col items-center gap-1">
                      {index < arr.length - 1 && <span className={`absolute left-1/2 top-[8px] h-[2px] w-full ${step.done || step.active ? "bg-[#D68B0E]" : "bg-[#E5E5E5]"}`} />}
                      <span className={`relative z-[1] h-[16px] w-[16px] rounded-full border-2 ${step.done || step.active ? "border-[#D68B0E] bg-[#D68B0E]" : "border-[#D5D5D5] bg-white"}`} />
                      <span className={`text-center text-[10.5px] font-medium leading-tight ${step.done || step.active ? "text-[#A66B08]" : "text-[#777777]"}`}>{step.label}</span>
                    </div>)}
                  </div>
                ) : null}
                <button type="button" onClick={() => router.push(`/orders?orderId=${encodeURIComponent(entry.order.id)}`)} className={`min-h-[42px] w-full rounded-[12px] text-[13.5px] font-semibold ${completed ? "border border-[#D68B0E] bg-white text-[#A66B08]" : "bg-[#D68B0E] text-white"}`}>{completed ? "View Details" : "View Refund Details"}</button>
              </article>
            );
          })}
          <button type="button" onClick={() => { setRefreshing(true); void load(true); }} className="mx-auto flex min-h-[40px] items-center gap-1.5 py-2 text-[12.5px] font-semibold text-[#A66B08]"><span className={`material-symbols-outlined text-[18px] ${refreshing ? "animate-spin" : ""}`}>refresh</span>Refresh refunds</button>
        </main>
      )}
      <BuyerMobileBottomNav activeTab="orders" />
    </div>
  );
}
