"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { api } from "@/services/api";
import { readBuyerAuthScope } from "@/services/buyerCheckout.service";
import { BuyerMobileHeader } from "@/components/marketplace/BuyerMobileHeader";
import { BuyerMobileBottomNav } from "@/components/marketplace/BuyerMobileBottomNav";
import { useRealtimeSync } from "@/hooks/useRealtimeSync";

type PaymentRefund = { id: string; amount: number | string; status: string; reason?: string | null; createdAt: string };
type PaymentTransaction = { id: string; amount: number | string; currency: string; status: string; provider: string; paymentMethod?: string | null; razorpayPaymentId?: string | null; createdAt: string; capturedAt?: string | null; refunds?: PaymentRefund[]; paymentMilestoneId?: string | null };
type PaymentOrder = { id: string; poNumber: string; buyerOrgId: string; supplier?: { name?: string }; paymentPlan?: { milestones?: Array<{ id: string; title: string }> } | null; paymentTransactions?: PaymentTransaction[] };
type TransactionRow = { order: PaymentOrder; transaction: PaymentTransaction; milestoneTitle: string };
const TOPICS = ["payment:updated", "payment:refund_updated", "payment:setup_updated", "order:created", "order:updated"];
function money(value: number | string, currency = "INR") { try { return new Intl.NumberFormat("en-IN", { style: "currency", currency, maximumFractionDigits: 0 }).format(Number(value || 0)); } catch { return `₹${Number(value || 0).toLocaleString("en-IN")}`; } }
function dateLabel(value: string) { const date = new Date(value); return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }); }
function statusTone(status: string) {
  if (["PAID", "RELEASED", "PROCESSED", "COMPLETED"].includes(status)) return "bg-[#E8F6EF] text-[#008F55]";
  if (["FAILED", "REFUNDED", "REJECTED"].includes(status)) return "bg-[#FDECEC] text-[#B42318]";
  return "bg-[#FFF3DE] text-[#9A5B00]";
}

export default function BuyerPaymentHistoryPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const orderId = searchParams.get("orderId") || "";
  const [items, setItems] = useState<TransactionRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      const scope = readBuyerAuthScope();
      if (!scope.isAuthenticated || !scope.isBuyer || !scope.buyerOrgId) {
        router.replace(`/login?redirect=${encodeURIComponent("/buyer/payment-history")}`);
        return;
      }
      const dashboard = await api.get<{ orders?: PaymentOrder[] }>("/payments/dashboard");
      const orders = (dashboard?.orders || []).filter((order) => order.buyerOrgId === scope.buyerOrgId && (!orderId || order.id === orderId));
      const rows = orders.flatMap((order) => (order.paymentTransactions || []).map((transaction) => ({
        order, transaction,
        milestoneTitle: transaction.paymentMethod === "SAMPLE_PAYMENT" ? "Sample Payment" : order.paymentPlan?.milestones?.find((milestone) => milestone.id === transaction.paymentMilestoneId)?.title || "Order payment",
      })));
      rows.sort((a, b) => new Date(b.transaction.createdAt).getTime() - new Date(a.transaction.createdAt).getTime());
      setItems(rows);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to load payment history.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [router, orderId]);

  useEffect(() => { void load(); }, [load]);
  useRealtimeSync({ topics: TOPICS, onSync: () => void load(), pollIntervalMs: 30000 });
  const transactionCount = useMemo(() => items.length, [items]);

  return (
    <div className="min-h-[100dvh] bg-[#F5F6FA] text-[#17181C] md:hidden">
      <BuyerMobileHeader />
      <main className="min-h-[calc(100dvh-180px)] px-[14px] pt-[18px] pb-[calc(100px+env(safe-area-inset-bottom))]">
        <div className="mb-[14px]">
          <h1 className="text-[23px] font-bold tracking-[-0.3px]">Transactions</h1>
          <p className="mt-[5px] text-[13px] leading-[19px] text-[#737780]">Verified payments, failed attempts and refund request updates for your orders.</p>
        </div>
        {loading ? <div className="space-y-3">{[0,1,2].map((i) => <div key={i} className="h-[180px] animate-pulse rounded-[16px] border border-[#E5E7EB] bg-white" />)}</div>
        : error ? <div className="rounded-[16px] border border-[#E5E7EB] bg-white p-6 text-center"><p className="font-bold">Couldn't load payment history</p><p className="mt-2 text-[13px] text-[#737780]">{error}</p><button type="button" onClick={() => void load()} className="mt-3 rounded-[10px] bg-[#D68B0E] px-4 py-2 text-[13px] font-bold text-white">Try Again</button></div>
        : transactionCount === 0 ? <div className="rounded-[16px] border border-[#E5E7EB] bg-white p-6 text-center"><span className="material-symbols-outlined text-[32px] text-[#8F877D]">receipt_long</span><p className="mt-2 text-[15px] font-bold">No transactions yet</p><p className="mt-1 text-[13px] leading-[19px] text-[#737780]">Test payment attempts and their simulated results will appear here.</p></div>
        : <div className="space-y-3">
          {items.map(({ order, transaction, milestoneTitle }) => (
            <article key={transaction.id} className="rounded-[16px] border border-[#E1E4E8] bg-white p-[14px]">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0"><h2 className="text-[20px] font-bold text-[#D68B0E]">{money(transaction.amount, transaction.currency)}</h2><p className="mt-[4px] text-[12px] leading-[18px] text-[#737780]">{order.poNumber} · {milestoneTitle}</p></div>
                <span className={`shrink-0 rounded-full px-[9px] py-[5px] text-[10px] font-bold ${statusTone(transaction.status)}`}>{transaction.status.replaceAll("_", " ")}</span>
              </div>
              <div className="my-[10px] h-px bg-[#E5E7EB]" />
              <Info label="Supplier" value={order.supplier?.name || "Supplier"} />
              <Info label="Date" value={dateLabel(transaction.capturedAt || transaction.createdAt)} />
              <Info label="Payment type" value={transaction.provider === "MOCK_TEST" ? "TEST SIMULATOR · NO REAL MONEY" : [transaction.provider, transaction.paymentMethod].filter(Boolean).join(" · ")} />
              <Info label="Transaction ID" value={transaction.razorpayPaymentId || transaction.id} />
              {(transaction.refunds || []).map((refund) => <div key={refund.id} className="mt-2 rounded-[10px] bg-[#FDFCF8] p-[10px]"><p className="text-[12px] font-bold">Refund · {money(refund.amount, transaction.currency)}</p><p className="mt-1 text-[11px] leading-4 text-[#737780]">{refund.status.replaceAll("_", " ")}{refund.reason ? ` · ${refund.reason}` : ""}</p></div>)}
            </article>
          ))}
        </div>}
        <button type="button" onClick={() => { setRefreshing(true); void load(); }} className="mx-auto mt-4 flex items-center gap-2 py-2 text-[12px] font-semibold text-[#A66B08]"><span className={`material-symbols-outlined text-[17px] ${refreshing ? "animate-spin" : ""}`}>refresh</span>Refresh transactions</button>
      </main>
      <BuyerMobileBottomNav activeTab="orders" />
    </div>
  );
}
function Info({ label, value }: { label: string; value: string }) {
  return <div className="flex items-start justify-between gap-3 py-[5px]"><span className="shrink-0 text-[12px] text-[#737780]">{label}</span><span className="min-w-0 break-all text-right text-[12px] font-semibold text-[#17181C]">{value}</span></div>;
}
