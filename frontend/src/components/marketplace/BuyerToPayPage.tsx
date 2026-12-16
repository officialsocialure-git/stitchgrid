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
type DuePayment = { kind: "SAMPLE" | "PRODUCTION" | "FINAL" | null; label: string; amount: number; sampleId?: string; milestoneId?: string; milestoneTitle?: string };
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

function dueStage(order: OrderRecord): DuePayment {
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
  const dueSample = (order.samples || []).find((sample) => {
    let meta = sample.parsedMeta;
    if (!meta) { try { meta = sample.notes ? JSON.parse(sample.notes) : {}; } catch { meta = {}; } }
    const amount = Number(meta?.samplePrice || 0);
    const status = String(meta?.samplePaymentStatus || sample.status || "").toUpperCase();
    return amount > 0 && !["PAID", "COMPLETED"].includes(status);
  });
  if (eligible && sampleAmount > 0 && dueSample) return { kind: "SAMPLE" as const, label: "Sample Payment", amount: sampleAmount, sampleId: dueSample.id };
  if (production && productionEligible) return { kind: "PRODUCTION" as const, label: "Production Payment", amount: Number(production.amount || order.totalAmount || 0), milestoneId: production.id, milestoneTitle: production.title };
  if (final && productionEligible) return { kind: "FINAL" as const, label: "Final Payment", amount: Number(final.amount || order.totalAmount || 0), milestoneId: final.id, milestoneTitle: final.title };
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
  const [mockPaymentsEnabled, setMockPaymentsEnabled] = useState(false);
  const [paymentTarget, setPaymentTarget] = useState<{ order: OrderRecord; due: DuePayment } | null>(null);
  const [paymentDialogStep, setPaymentDialogStep] = useState<"prompt" | "outcome">("outcome");
  const [paymentBusy, setPaymentBusy] = useState(false);
  const [paymentMessage, setPaymentMessage] = useState("");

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
        api.get<{ orders?: any[]; mockPaymentsEnabled?: boolean }>("/payments/dashboard").catch(() => ({ orders: [], mockPaymentsEnabled: false })),
      ]);
      setMockPaymentsEnabled(Boolean(paymentResult?.mockPaymentsEnabled));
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

  const runTestPayment = async (outcome: "SUCCESS" | "FAILED" | "PENDING") => {
    if (!paymentTarget) return;
    if (!mockPaymentsEnabled) {
      setPaymentMessage("Sandbox mode is disabled. No payment was attempted.");
      setPaymentTarget(null);
      return;
    }
    setPaymentBusy(true);
    setPaymentMessage("");
    try {
      const endpoint = paymentTarget.due.kind === "SAMPLE"
        ? `/payments/samples/${paymentTarget.due.sampleId}/test-payment`
        : `/payments/milestones/${paymentTarget.due.milestoneId}/test-payment`;
      const result = await api.post<{ message?: string }>(endpoint, { outcome });
      setPaymentTarget(null);
      await load();
      setPaymentMessage(result?.message || (outcome === "SUCCESS" ? "Test payment successful." : outcome === "FAILED" ? "Test payment failed." : "Test payment is pending."));
    } catch (e) {
      setPaymentMessage(e instanceof Error ? e.message : "Test payment could not be completed.");
    } finally {
      setPaymentBusy(false);
    }
  };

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
        <div className="flex h-[52px] items-center gap-2 border-b border-[#E9DCCB] bg-white px-4">
          <button type="button" onClick={() => router.back()} aria-label="Go back" className="grid h-10 w-10 -ml-2 place-items-center text-[#17181C]"><span className="material-symbols-outlined text-[20px]">arrow_back</span></button>
          <h1 className="text-[18px] font-semibold tracking-[-0.2px]">To Pay</h1>
        </div>

        <div className="border-b border-[#E9DCCB] bg-white px-4 pt-3 pb-3 space-y-2.5">
          <div className="flex items-center gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {tabs.map((tab) => (
              <button key={tab.key} type="button" onClick={() => setActiveTab(tab.key)}
                className={`shrink-0 min-h-[36px] rounded-full border px-3.5 py-1.5 text-[12px] font-medium transition ${activeTab === tab.key ? "border-[#D68B0E] bg-[#D68B0E] text-white font-semibold" : "border-[#E9DCCB] bg-white text-[#17181C] hover:bg-[#FFF7EA]"}`}>
                {tab.label} ({counts[tab.key]})
              </button>
            ))}
          </div>
          <label className="flex h-[42px] items-center gap-2.5 rounded-[12px] border border-[#E9DCCB] bg-[#FDFCF8] px-3 focus-within:border-[#D68B0E]">
            <span className="material-symbols-outlined text-[18px] text-[#5C5852]">search</span>
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search by Order ID, Supplier..." className="min-w-0 flex-1 bg-transparent text-[13px] outline-none placeholder:text-[#8F877D]" />
            {search && <button type="button" onClick={() => setSearch("")} className="text-[12px] font-semibold text-[#A66B08]">Clear</button>}
          </label>
        </div>

        <main className="min-h-[calc(100dvh-250px)] space-y-3 bg-[#FDFCF8] px-4 py-3">
          {loading ? (
            <div className="space-y-3">{[0, 1].map((key) => <div key={key} className="h-[196px] animate-pulse rounded-[16px] border border-[#E9DCCB] bg-white" />)}</div>
          ) : error ? (
            <div className="rounded-[16px] border border-rose-200 bg-white p-4 text-center">
              <p className="text-[14px] font-semibold text-[#17181C]">Unable to load payments</p><p className="mt-1.5 text-[12.5px] text-[#5C5852]">{error}</p>
              <button type="button" onClick={() => { setLoading(true); void load(); }} className="mt-3 min-h-[42px] rounded-[12px] bg-[#D68B0E] px-5 text-[13.5px] font-semibold text-white">Try Again</button>
            </div>
          ) : filtered.length === 0 ? (
            <div className="rounded-[16px] border border-[#E9DCCB] bg-white px-4 py-8 text-center">
              <span className="material-symbols-outlined text-[36px] text-[#D68B0E]">payments</span>
              <h2 className="mt-2.5 text-[14.5px] font-semibold">No pending payments</h2>
              <p className="mt-1 text-[12.5px] text-[#5C5852]">Orders awaiting sample, production, or final milestone payments appear here.</p>
              <button type="button" onClick={() => router.push("/payments")} className="mt-4 min-h-[42px] rounded-[12px] border border-[#D68B0E] px-4 text-[13.5px] font-semibold text-[#A66B08]">Open Payments</button>
            </div>
          ) : (
            filtered.map((order) => {
              const due = dueStage(order);
              const item = order.items?.[0];
              const title = item?.name || order.quotation?.rfq?.title || "Production Order";
              const quantity = (order.items || []).reduce((sum, row) => sum + Number(row.quantity || 0), 0);
              const image = imageFor(order);
              return (
                <article key={order.id} className="rounded-[16px] border border-[#E9DCCB] bg-white p-3 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h2 className="break-all text-[13.5px] font-semibold text-[#17181C]">#{order.poNumber}</h2>
                      <p className="mt-0.5 truncate text-[12px] text-[#5C5852]">{order.supplier?.name || "Verified Supplier"}</p>
                    </div>
                    <span className="shrink-0 rounded-full bg-[#F8E0C8] px-2.5 py-1 text-[11px] font-medium text-[#9A5B00]">{due.label}</span>
                  </div>

                  <button type="button" onClick={() => router.push(`/orders?orderId=${encodeURIComponent(order.id)}`)} className="flex w-full items-center gap-3 text-left">
                    <div className="h-16 w-16 shrink-0 overflow-hidden rounded-[10px] border border-[#E9DCCB] bg-[#FDFCF8]">
                      {image ? <img src={image} alt={title} className="h-full w-full object-contain p-0.5" /> : <div className="grid h-full w-full place-items-center"><span className="material-symbols-outlined text-[24px] text-[#D68B0E]">checkroom</span></div>}
                    </div>
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <p className="line-clamp-2 text-[13.5px] font-semibold text-[#17181C]">{title}</p>
                      <p className="text-[12px] text-[#5C5852]">Qty: {quantity.toLocaleString("en-IN")} pcs</p>
                      <p className="text-[15.5px] font-semibold text-[#17181C]">{money(due.amount || order.totalAmount, order.currency)}</p>
                    </div>
                    <span className="material-symbols-outlined text-[18px] text-[#5C5852]">chevron_right</span>
                  </button>

                  <div className="grid grid-cols-2 gap-2.5 pt-0.5">
                    <button type="button" onClick={() => { setPaymentMessage(""); setPaymentDialogStep(due.kind === "SAMPLE" ? "outcome" : "prompt"); setPaymentTarget({ order, due }); }} className="min-h-[42px] rounded-[12px] bg-[#D68B0E] px-3 text-[13.5px] font-semibold text-white transition hover:bg-[#B87409]">Pay Now</button>
                    <button type="button" onClick={() => router.push(`/orders?orderId=${encodeURIComponent(order.id)}`)} className="min-h-[42px] rounded-[12px] border border-[#E9DCCB] bg-white px-3 text-[13.5px] font-semibold text-[#17181C] transition hover:border-[#D68B0E]">View Details</button>
                  </div>
                </article>
              );
            })
          )}
          {!loading && !error && filtered.length > 0 && (
            <button type="button" onClick={() => { setRefreshing(true); void load(); }} className="mx-auto flex min-h-[40px] items-center gap-1.5 py-2 text-[12.5px] font-semibold text-[#A66B08]">
              <span className={`material-symbols-outlined text-[18px] ${refreshing ? "animate-spin" : ""}`}>refresh</span> Refresh payments
            </button>
          )}
        </main>
      </div>
      <div className="md:hidden">
        <BuyerMobileBottomNav activeTab="orders" />
      </div>
      {paymentTarget && (
        <div className="fixed inset-0 z-[150] flex items-center justify-center bg-black/45 px-5" onClick={() => !paymentBusy && setPaymentTarget(null)}>
          <section role="dialog" aria-modal="true" aria-labelledby="test-payment-title" className="w-full max-w-[440px] rounded-[4px] bg-white px-5 py-6 shadow-2xl" onClick={(event) => event.stopPropagation()}>
            <h2 id="test-payment-title" className="text-[20px] font-medium text-[#292929]">{paymentTarget.due.kind === "SAMPLE" ? "Sample sandbox payment" : paymentDialogStep === "prompt" ? "Payment due" : "Test payment"}</h2>
            <p className="mt-3 text-[15px] leading-[21px] text-[#666]">{paymentTarget.due.kind === "SAMPLE" ? "Choose a simulated test outcome. No real money will be collected." : paymentDialogStep === "prompt" ? `${paymentTarget.due.milestoneTitle || paymentTarget.due.label} for PO #${paymentTarget.order.poNumber} is ready for payment (${money(paymentTarget.due.amount, paymentTarget.order.currency)}). Would you like to test the payment now?` : "Choose a test result. This simulator does not collect real money."}</p>
            {!mockPaymentsEnabled && <p className="mt-3 text-[12px] text-[#B42318]">Sandbox is disabled on the backend.</p>}
            <div className="mt-7 flex flex-wrap items-center justify-end gap-x-5 gap-y-3 text-[13px] font-semibold uppercase tracking-wide">
              {paymentDialogStep === "prompt" && paymentTarget.due.kind !== "SAMPLE" ? <>
                <button type="button" disabled={paymentBusy} onClick={() => setPaymentTarget(null)} className="min-h-10 px-2 text-[#777] disabled:opacity-50">Later</button>
                <button type="button" disabled={paymentBusy || !mockPaymentsEnabled} onClick={() => setPaymentDialogStep("outcome")} className="min-h-10 px-2 text-[#008F55] disabled:opacity-40">Pay now</button>
              </> : <>
                <button type="button" disabled={paymentBusy} onClick={() => setPaymentTarget(null)} className="min-h-10 px-2 text-[#777] disabled:opacity-50">Cancel</button>
                <button type="button" disabled={paymentBusy || !mockPaymentsEnabled} onClick={() => void runTestPayment("SUCCESS")} className="min-h-10 px-2 text-[#008F55] disabled:opacity-40">{paymentBusy ? "Please wait…" : "Success"}</button>
                <button type="button" disabled={paymentBusy || !mockPaymentsEnabled} onClick={() => void runTestPayment("FAILED")} className="min-h-10 px-2 text-[#B42318] disabled:opacity-40">Failed</button>
                <button type="button" disabled={paymentBusy || !mockPaymentsEnabled} onClick={() => void runTestPayment("PENDING")} className="min-h-10 px-2 text-[#8A650E] disabled:opacity-40">Pending</button>
              </>}
            </div>
          </section>
        </div>
      )}
      {paymentMessage && <div role="status" className="fixed bottom-20 left-1/2 z-[160] w-[calc(100%-32px)] max-w-[480px] -translate-x-1/2 rounded-[12px] border border-[#E9DCCB] bg-white px-4 py-3 text-[13px] font-medium text-[#17181C] shadow-lg">{paymentMessage}<button type="button" onClick={() => setPaymentMessage("")} className="ml-3 font-bold text-[#A66B08]">OK</button></div>}
      <div className="hidden md:block mx-auto max-w-3xl p-8 text-center text-sm text-[#6B7280]">
        This dedicated To Pay screen is optimized for the STITCHGRID mobile web experience. <a className="font-bold text-[#A66B08] underline" href="/payments">Open Payments on desktop</a>.
      </div>
    </div>
  );
}
