"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/services/api";
import { readBuyerAuthScope } from "@/services/buyerCheckout.service";
import { resolveMediaUrl } from "@/components/marketplace/homeConfig";
import { BuyerMobileHeader } from "@/components/marketplace/BuyerMobileHeader";
import { BuyerMobileBottomNav } from "@/components/marketplace/BuyerMobileBottomNav";
import { useRealtimeSync } from "@/hooks/useRealtimeSync";

type TabKey = "ALL" | "SAMPLE" | "PRODUCTION" | "FINAL";
const TO_PAY_TOPICS = ["order:created", "order:updated", "payment:updated", "payment:refund_updated", "sample:created", "sample:updated", "milestone:updated"];
type OrderRecord = {
  id: string;
  poNumber: string;
  status: string;
  totalAmount: number | string;
  currency?: string;
  buyerOrgId: string;
  supplier?: { name?: string };
  items?: { name?: string; quantity?: number }[];
  quotation?: { rfq?: { title?: string; sampleImageUrl?: string | null; items?: { catalogItem?: { imageUrl?: string | null; images?: { imageUrl: string }[] } }[] }; items?: { rfqItem?: { catalogItem?: { imageUrl?: string | null; images?: { imageUrl: string }[] } } }[] } | null;
  samples?: { id: string; status: string; notes?: string | null; parsedMeta?: { samplePrice?: number | string; samplePaymentStatus?: string } }[];
  paymentPlan?: { milestones?: { id: string; title: string; sequence: number; amount: number | string; status: string }[] } | null;
};

function money(value: number | string | null | undefined, currency = "INR") {
  try { return new Intl.NumberFormat("en-IN", { style: "currency", currency, maximumFractionDigits: 0 }).format(Number(value || 0)); }
  catch { return `₹${Number(value || 0).toLocaleString("en-IN")}`; }
}

function imageFor(order: OrderRecord) {
  const fromRfq = order.quotation?.rfq?.items?.map((item) => item.catalogItem?.imageUrl || item.catalogItem?.images?.[0]?.imageUrl) || [];
  const fromQuote = order.quotation?.items?.map((item) => item.rfqItem?.catalogItem?.imageUrl || item.rfqItem?.catalogItem?.images?.[0]?.imageUrl) || [];
  const image = [...fromRfq, ...fromQuote].find(Boolean) || order.quotation?.rfq?.sampleImageUrl;
  return image ? resolveMediaUrl(image) : "";
}

function dueStage(order: OrderRecord) {
  let sampleAmount = 0;
  for (const sample of order.samples || []) {
    let meta = sample.parsedMeta;
    if (!meta) {
      try { meta = sample.notes ? JSON.parse(sample.notes) : {}; } catch { meta = {}; }
    }
    const amount = Number(meta?.samplePrice || 0);
    const status = String(meta?.samplePaymentStatus || sample.status || "").toUpperCase();
    if (amount > 0 && !["PAID", "COMPLETED"].includes(status)) { sampleAmount = amount; break; }
  }
  const payable = (order.paymentPlan?.milestones || []).filter((m) => ["DUE", "APPROVED", "FAILED", "PAYMENT_PENDING"].includes(String(m.status).toUpperCase()));
  const production = payable.find((m) => /production|advance/i.test(m.title));
  const final = payable.find((m) => !/production|advance/i.test(m.title));
  const eligible = !["PO_CREATED", "PENDING_ACCEPTANCE", "CANCELLED"].includes(order.status);
  const hasSample = (order.samples || []).some((s) => {
    let meta = s.parsedMeta;
    if (!meta) { try { meta = s.notes ? JSON.parse(s.notes) : {}; } catch { meta = {}; } }
    return Number(meta?.samplePrice || 0) > 0;
  });
  const productionEligible = !hasSample || ["SAMPLE_APPROVED", "PRODUCTION_STARTED", "IN_PRODUCTION", "QC_PENDING", "QC", "READY_TO_DISPATCH", "DISPATCHED", "DELIVERED", "COMPLETED"].includes(order.status);
  if (eligible && sampleAmount > 0) return { kind: "SAMPLE" as const, label: "Sample Payment", amount: sampleAmount };
  if (production && productionEligible) return { kind: "PRODUCTION" as const, label: "Production Payment", amount: Number(production.amount || order.totalAmount || 0) };
  if (final && productionEligible) return { kind: "FINAL" as const, label: "Final Payment", amount: Number(final.amount || order.totalAmount || 0) };
  return { kind: null, label: "", amount: Number(order.totalAmount || 0) };
}

export default function BuyerToPayPage() {
  const router = useRouter();
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [activeTab, setActiveTab] = useState<TabKey>("ALL");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      const scope = readBuyerAuthScope();
      if (!scope.isAuthenticated || !scope.isBuyer || !scope.buyerOrgId) {
        router.replace(`/login?redirect=${encodeURIComponent("/buyer/to-pay")}`);
        return;
      }
      const [ordersResult, samplesResult, paymentResult] = await Promise.all([
        api.get<OrderRecord[]>("/purchase-orders"),
        api.get<any[]>("/samples").catch(() => []),
        api.get<{ orders?: any[] }>("/payments/dashboard").catch(() => ({ orders: [] })),
      ]);
      const samplesByOrder = new Map<string, any[]>();
      (Array.isArray(samplesResult) ? samplesResult : []).forEach((sample) => {
        if (!sample.purchaseOrderId) return;
        samplesByOrder.set(sample.purchaseOrderId, [...(samplesByOrder.get(sample.purchaseOrderId) || []), sample]);
      });
      const paymentByOrder = new Map<string, any>();
      (Array.isArray(paymentResult?.orders) ? paymentResult.orders : []).forEach((item) => {
        if (item?.buyerOrgId === scope.buyerOrgId) paymentByOrder.set(item.id, item);
      });
      const buyerOrders = (Array.isArray(ordersResult) ? ordersResult : [])
        .filter((order) => order.buyerOrgId === scope.buyerOrgId)
        .map((order) => {
          const payment = paymentByOrder.get(order.id);
          return { ...order, samples: samplesByOrder.get(order.id) || order.samples || [], paymentPlan: payment?.paymentPlan || null };
        })
        .filter((order) => dueStage(order).kind !== null);
      setOrders(buyerOrders);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to load pending payments.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [router]);

  useEffect(() => { void load(); }, [load]);
  useRealtimeSync({ topics: TO_PAY_TOPICS, onSync: load, pollIntervalMs: 30000 });

  const counts = useMemo(() => {
    const result = { ALL: orders.length, SAMPLE: 0, PRODUCTION: 0, FINAL: 0 };
    orders.forEach((order) => { const kind = dueStage(order).kind; if (kind) result[kind] += 1; });
    return result;
  }, [orders]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return orders.filter((order) => {
      const due = dueStage(order);
      if (activeTab !== "ALL" && due.kind !== activeTab) return false;
      if (!query) return true;
      const title = order.items?.[0]?.name || order.quotation?.rfq?.title || "Production Order";
      return [order.poNumber, order.supplier?.name, title].some((value) => String(value || "").toLowerCase().includes(query));
    });
  }, [orders, activeTab, search]);

  const tabs: { key: TabKey; label: string }[] = [
    { key: "ALL", label: "All" }, { key: "SAMPLE", label: "Sample" },
    { key: "PRODUCTION", label: "Production" }, { key: "FINAL", label: "Final" },
  ];

  return (
    <div className="min-h-[100dvh] bg-[#FDFCF8] text-[#17181C] pb-[calc(82px+env(safe-area-inset-bottom))] md:pb-0">
      <div className="md:hidden">
        <BuyerMobileHeader />
      </div>
      <div className="mx-auto w-full max-w-3xl md:hidden">
        <div className="flex h-[68px] items-center gap-4 border-b border-[#E9DCCB] bg-white px-5">
          <button type="button" onClick={() => router.back()} aria-label="Go back" className="grid h-10 w-8 place-items-center text-[#17181C]"><span className="material-symbols-outlined text-[28px]">arrow_back</span></button>
          <h1 className="text-[22px] font-extrabold tracking-tight">To Pay</h1>
        </div>

        <div className="border-b border-[#F0E7DB] bg-white px-4 pt-4 pb-4">
          <div className="flex items-center gap-2 overflow-x-auto pb-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {tabs.map((tab) => (
              <button key={tab.key} type="button" onClick={() => setActiveTab(tab.key)}
                className={`shrink-0 rounded-full border px-5 py-2.5 text-[14px] font-semibold transition ${activeTab === tab.key ? "border-[#D68B0E] bg-[#D68B0E] text-white shadow-sm" : "border-[#E9DCCB] bg-white text-[#34343A] hover:bg-[#FFF7EA]"}`}>
                {tab.label} ({counts[tab.key]})
              </button>
            ))}
          </div>
          <label className="flex h-[54px] items-center gap-3 rounded-xl border border-[#E9DCCB] bg-[#FDFCF8] px-4 focus-within:border-[#D68B0E] focus-within:ring-2 focus-within:ring-[#D68B0E]/10">
            <span className="material-symbols-outlined text-[22px] text-[#747984]">search</span>
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search by Order ID, Supplier..." className="min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-[#9297A1]" />
            {search && <button type="button" onClick={() => setSearch("")} className="text-sm font-semibold text-[#A66B08]">Clear</button>}
          </label>
        </div>

        <main className="min-h-[calc(100dvh-250px)] space-y-4 bg-[#F7F7F9] px-4 py-5">
          {loading ? (
            <div className="space-y-4">{[0, 1].map((key) => <div key={key} className="h-[250px] animate-pulse rounded-[22px] border border-[#E9DCCB] bg-white" />)}</div>
          ) : error ? (
            <div className="rounded-2xl border border-rose-200 bg-white p-6 text-center">
              <p className="font-bold text-[#17181C]">Unable to load payments</p><p className="mt-2 text-sm text-[#6B7280]">{error}</p>
              <button type="button" onClick={() => { setLoading(true); void load(); }} className="mt-4 rounded-xl bg-[#D68B0E] px-6 py-3 font-bold text-white">Try Again</button>
            </div>
          ) : filtered.length === 0 ? (
            <div className="rounded-2xl border border-[#E9DCCB] bg-white px-6 py-12 text-center">
              <span className="material-symbols-outlined text-[46px] text-[#D68B0E]">payments</span>
              <h2 className="mt-3 text-lg font-extrabold">No pending payments</h2>
              <p className="mt-2 text-sm leading-6 text-[#777B84]">Orders awaiting sample, production, or final milestone payments appear here.</p>
              <button type="button" onClick={() => router.push("/payments")} className="mt-5 rounded-xl border border-[#D68B0E] px-5 py-3 text-sm font-bold text-[#A66B08]">Open Payments</button>
            </div>
          ) : (
            filtered.map((order) => {
              const due = dueStage(order);
              const item = order.items?.[0];
              const title = item?.name || order.quotation?.rfq?.title || "Production Order";
              const quantity = (order.items || []).reduce((sum, row) => sum + Number(row.quantity || 0), 0);
              const image = imageFor(order);
              return (
                <article key={order.id} className="rounded-[22px] border border-[#E4E4E8] bg-white p-4 shadow-[0_1px_2px_rgba(20,20,30,0.03)]">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="break-all text-[20px] font-extrabold tracking-tight">#{order.poNumber}</h2>
                      <p className="mt-1 truncate text-[15px] text-[#5E626B]">{order.supplier?.name || "Verified Supplier"}</p>
                    </div>
                    <span className="shrink-0 rounded-full bg-[#FCEBD0] px-3 py-2 text-[12px] font-bold text-[#9A6208]">{due.label}</span>
                  </div>

                  <button type="button" onClick={() => router.push(`/orders?orderId=${encodeURIComponent(order.id)}`)} className="mt-5 flex w-full items-center gap-3 text-left">
                    <div className="h-[92px] w-[104px] shrink-0 overflow-hidden rounded-xl border border-[#E9DCCB] bg-[#F8F6F2]">
                      {image ? <img src={image} alt={title} className="h-full w-full object-cover" /> : <div className="grid h-full w-full place-items-center"><span className="material-symbols-outlined text-[36px] text-[#C6A66B]">checkroom</span></div>}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="line-clamp-2 text-[17px] font-bold">{title}</p>
                      <p className="mt-1 text-[14px] text-[#7A7E87]">Qty: {quantity.toLocaleString("en-IN")} pcs</p>
                      <p className="mt-1 text-[21px] font-extrabold">{money(due.amount || order.totalAmount, order.currency)}</p>
                    </div>
                    <span className="material-symbols-outlined text-[26px] text-[#777B84]">chevron_right</span>
                  </button>

                  <div className="mt-5 grid grid-cols-2 gap-3">
                    <button type="button" onClick={() => router.push(`/payments?orderId=${encodeURIComponent(order.id)}`)} className="h-[54px] rounded-xl bg-[#D68B0E] px-3 text-[15px] font-extrabold text-white shadow-sm transition hover:bg-[#B97708] active:scale-[0.99]">Pay Now</button>
                    <button type="button" onClick={() => router.push(`/orders?orderId=${encodeURIComponent(order.id)}`)} className="h-[54px] rounded-xl border border-[#D9D9DE] bg-white px-3 text-[15px] font-bold text-[#252832] transition hover:border-[#D68B0E] active:scale-[0.99]">View Details</button>
                  </div>
                </article>
              );
            })
          )}
          {!loading && !error && filtered.length > 0 && (
            <button type="button" onClick={() => { setRefreshing(true); void load(); }} className="mx-auto flex items-center gap-2 py-3 text-sm font-semibold text-[#A66B08]">
              <span className={`material-symbols-outlined text-[18px] ${refreshing ? "animate-spin" : ""}`}>refresh</span> Refresh payments
            </button>
          )}
        </main>
      </div>
      <div className="md:hidden">
        <BuyerMobileBottomNav activeTab="orders" />
      </div>
      <div className="hidden md:block mx-auto max-w-3xl p-8 text-center text-sm text-[#6B7280]">
        This dedicated To Pay screen is optimized for the STITCHGRID mobile web experience. <a className="font-bold text-[#A66B08] underline" href="/payments">Open Payments on desktop</a>.
      </div>
    </div>
  );
}
