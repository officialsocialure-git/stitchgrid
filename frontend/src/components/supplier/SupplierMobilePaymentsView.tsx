"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { paymentService } from "@/features/payments/payment.service";
import { marketplaceService } from "@/services/marketplace.service";
import { api } from "@/services/api";
import { API_BASE_URL } from "@/constants";
import { useRealtimeSync } from "@/hooks/useRealtimeSync";
import { useNotifications } from "@/hooks/useNotifications";
import { SupplierConstantMobileHeader } from "./SupplierConstantMobileHeader";

type AnyRecord = Record<string, any>;
const money = (value: number | string | undefined, currency = "INR") =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency, maximumFractionDigits: 0 }).format(Number(value || 0));

export default function SupplierMobilePaymentsView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const requestedOrderId = searchParams.get("orderId") || "";
  const { unreadCount } = useNotifications();
  const [dashboard, setDashboard] = useState<AnyRecord | null>(null);
  const [orders, setOrders] = useState<AnyRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [tab, setTab] = useState<"status" | "history">("status");
  const [productionAmounts, setProductionAmounts] = useState<Record<string, string>>({});
  const [proofFiles, setProofFiles] = useState<Record<string, File>>({});
  const [proofNotes, setProofNotes] = useState<Record<string, string>>({});
  const [proofUrls, setProofUrls] = useState<Record<string, string>>({});
  const [setup, setSetup] = useState({ accountHolderName: "", bankName: "", bankAccountLast4: "", ifscMasked: "" });

  const load = useCallback(async () => {
    setError("");
    try {
      const [data, purchaseOrders] = await Promise.all([
        paymentService.dashboard(),
        api.get<AnyRecord[]>("/purchase-orders").catch(() => [] as AnyRecord[]),
      ]);
      const details = new Map<string, AnyRecord>((Array.isArray(purchaseOrders) ? purchaseOrders : []).map((order: AnyRecord) => [order.id, order] as const));
      const supplierOrders = (data.orders || []).map((order: AnyRecord) => ({
        ...details.get(order.id), ...order,
        items: details.get(order.id)?.items || order.items,
      }));
      setDashboard(data);
      setOrders(supplierOrders);
      const profile = data.supplierSetup || {};
      setSetup({
        accountHolderName: profile.accountHolderName || "",
        bankName: profile.bankName || "",
        bankAccountLast4: profile.bankAccountLast4 || "",
        ifscMasked: profile.ifscMasked || "",
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to load supplier payments.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);
  useRealtimeSync({
    topics: ["payment:created", "payment:updated", "payment:setup_updated", "milestone:updated", "order:created", "order:updated"],
    onSync: load,
    pollIntervalMs: 30000,
  });

  const totals = useMemo(() => {
    const milestones = orders.flatMap(order => order.paymentPlan?.milestones || []);
    const received = milestones.filter((m: AnyRecord) => ["PAID", "RELEASED"].includes(m.status))
      .reduce((sum: number, m: AnyRecord) => sum + Number(m.amount || 0), 0);
    const unpaid = orders.reduce((sum: number, order: AnyRecord) => {
      const paid = (order.paymentPlan?.milestones || []).filter((m: AnyRecord) => ["PAID", "RELEASED"].includes(m.status))
        .reduce((n: number, m: AnyRecord) => n + Number(m.amount || 0), 0);
      return sum + Math.max(0, Number(order.paymentPlan?.totalAmount ?? order.totalAmount ?? 0) - paid);
    }, 0);
    return { received, unpaid };
  }, [orders]);

  const transactions = useMemo(() => orders.flatMap(order =>
    (order.paymentTransactions || []).map((transaction: AnyRecord) => ({ order, transaction }))
  ).sort((a, b) => new Date(b.transaction.capturedAt || b.transaction.createdAt).getTime() -
    new Date(a.transaction.capturedAt || a.transaction.createdAt).getTime()), [orders]);

  const requestProduction = async (order: AnyRecord) => {
    const value = Number(productionAmounts[order.id]);
    const orderTotal = Number(order.paymentPlan?.totalAmount ?? order.totalAmount ?? 0);
    if (!Number.isFinite(value) || value <= 0 || value >= orderTotal) {
      setError("Enter an amount greater than ₹0 and less than the total order value.");
      return;
    }
    setBusy(order.id); setError("");
    try {
      await paymentService.setProductionAmount(order.id, value);
      setProductionAmounts(s => ({ ...s, [order.id]: "" }));
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to send production payment request."); }
    finally { setBusy(""); }
  };

  const uploadProof = async (milestoneId: string, file?: File) => {
    if (!file) return;
    setBusy("upload-" + milestoneId); setError("");
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ""));
        reader.onerror = () => reject(new Error("Unable to read selected file."));
        reader.readAsDataURL(file);
      });
      const uploaded = await marketplaceService.uploadFile(file.name, dataUrl, "Milestone Proof");
      setProofFiles(s => ({ ...s, [milestoneId]: file }));
      setProofUrls(s => ({ ...s, [milestoneId]: uploaded.url }));
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to upload milestone proof."); }
    finally { setBusy(""); }
  };

  const submitProof = async (milestoneId: string) => {
    if (!proofUrls[milestoneId] || !proofNotes[milestoneId]?.trim()) {
      setError("Attach a proof file and enter a completion note before submitting.");
      return;
    }
    setBusy(milestoneId); setError("");
    try {
      await paymentService.submitProof(milestoneId, proofUrls[milestoneId], proofNotes[milestoneId].trim());
      await load();
      setProofFiles(s => { const next = { ...s }; delete next[milestoneId]; return next; });
      setProofNotes(s => ({ ...s, [milestoneId]: "" }));
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to submit milestone proof."); }
    finally { setBusy(""); }
  };

  const saveSetup = async (event: React.FormEvent) => {
    event.preventDefault(); setBusy("setup"); setError("");
    try {
      await paymentService.updateSupplierSetup(setup);
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to save payment details."); }
    finally { setBusy(""); }
  };

  const profile = dashboard?.supplierSetup || {};
  const setupComplete = profile.status === "VERIFIED";
  const focusedOrder = requestedOrderId ? orders.find(order => order.id === requestedOrderId) : null;

  return (
    <div className="md:hidden -mx-4 -mt-4 min-h-[calc(100dvh-56px)] bg-[#FDFCF8] pb-24 text-[#17181C]">
      <SupplierConstantMobileHeader unreadCount={unreadCount} />
      <main className="space-y-3 px-4 py-3">
        {!requestedOrderId && <h1 className="text-[18px] font-semibold tracking-tight text-[#17181C]">Payments &amp; Earnings</h1>}
        {error && <div role="alert" className="rounded-[12px] border border-[#FECACA] bg-[#FEF2F2] p-3 text-[12.5px] text-[#DC2626]">{error}</div>}
        {loading ? <div className="space-y-3"><div className="h-24 animate-pulse rounded-[16px] bg-white border border-[#E9DCCB]"/><div className="h-48 animate-pulse rounded-[16px] bg-white border border-[#E9DCCB]"/></div> : (
          requestedOrderId ? (
            focusedOrder ? (() => {
              const order = focusedOrder;
              const total = Number(order.paymentPlan?.totalAmount ?? order.totalAmount ?? 0);
              const production = (order.paymentPlan?.milestones || []).find((milestone: AnyRecord) => milestone.title === "Production Payment");
              const existingAmount = Number(production?.amount || 0);
              const draft = Number(productionAmounts[order.id] || 0);
              const validDraft = Number.isFinite(draft) && draft > 0 && draft < total;
              const remaining = existingAmount > 0 ? Math.max(0, total - existingAmount) : validDraft ? Math.max(0, total - draft) : 0;
              const product = (order.items || []).map((item: AnyRecord) => `${Number(item.quantity || 0).toLocaleString("en-IN")} pcs ${item.name}`).join(", ") || "Garment Production Order";
              const canSet = ["SAMPLE_APPROVED", "PRODUCTION_STARTED", "IN_PRODUCTION"].includes(order.status) && existingAmount <= 0;
              return (
                <>
                  <div className="space-y-1 pb-1">
                    <h1 className="text-[22px] font-bold tracking-tight text-[#17181C]">Set First Payment</h1>
                    <p className="text-[14px] leading-[22px] text-[#5C5852]">Set the first production payment for this purchase order. The remaining amount becomes the final payment.</p>
                  </div>
                  <article className="space-y-4 rounded-[20px] border border-[#E9DCCB] bg-white p-4 shadow-sm">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 space-y-2">
                        <p className="text-[16px] font-bold text-[#D68B0E]">{order.poNumber}</p>
                        <h2 className="text-[16px] font-bold leading-6 text-[#17181C]">{product}</h2>
                        <p className="text-[13px] text-[#5C5852]">Buyer: {order.buyer?.name || "Buyer"}</p>
                        <p className="text-[13px] text-[#5C5852]">Order value: {money(total, order.currency)}</p>
                      </div>
                      <span className="shrink-0 rounded-full bg-[#FDF6EA] px-3 py-1.5 text-[10px] font-bold text-[#8A5700]">{String(order.status || "").replaceAll("_", " ")}</span>
                    </div>
                    {existingAmount > 0 ? (
                      <div className="flex gap-3 rounded-[16px] border border-[#B7E4CC] bg-[#F0FBF5] p-4">
                        <span className="material-symbols-outlined text-[23px] text-[#008F55]">check_circle</span>
                        <div className="space-y-1">
                          <h3 className="text-[15px] font-bold text-[#17181C]">First payment request sent</h3>
                          <p className="text-[13px] text-[#5C5852]">First Production Payment: {money(existingAmount, order.currency)}</p>
                          <p className="text-[13px] text-[#5C5852]">Final Payment remaining: {money(remaining, order.currency)}</p>
                          <p className="text-[13px] text-[#5C5852]">The buyer has been notified. You can track the payment status in Payments &amp; Earnings.</p>
                        </div>
                      </div>
                    ) : canSet ? (
                      <>
                        <div className="flex gap-3 rounded-[16px] border border-[#E9DCCB] bg-[#F8E0C8]/45 p-4">
                          <span className="material-symbols-outlined mt-0.5 text-[23px] text-[#D68B0E]">info</span>
                          <div className="space-y-1">
                            <h3 className="text-[15px] font-bold text-[#17181C]">First Payment (Production Advance)</h3>
                            <p className="text-[13px] leading-[22px] text-[#5C5852]">Decide how much advance you need to start bulk production. The buyer will see this amount in their payment screen and receive a notification.</p>
                          </div>
                        </div>
                        <div className="grid grid-cols-3 gap-2 rounded-[16px] border border-[#E9DCCB] p-3">
                          <div><p className="text-[11px] text-[#6E685F]">Order Value</p><p className="mt-1 text-[13px] font-bold text-[#17181C]">{money(total, order.currency)}</p></div>
                          <div><p className="text-[11px] text-[#6E685F]">First Payment</p><p className="mt-1 text-[13px] font-bold text-[#17181C]">{validDraft ? money(draft, order.currency) : "—"}</p></div>
                          <div><p className="text-[11px] text-[#6E685F]">Remaining (Final)</p><p className="mt-1 text-[13px] font-bold text-[#17181C]">{validDraft ? money(remaining, order.currency) : "—"}</p></div>
                        </div>
                        <section className="space-y-4 rounded-[16px] border border-[#E9DCCB] p-3.5">
                          <h3 className="text-[16px] font-bold text-[#17181C]">Enter First Payment Amount</h3>
                          <input inputMode="decimal" value={productionAmounts[order.id] || ""} onChange={event => setProductionAmounts(current => ({ ...current, [order.id]: event.target.value.replace(/[^0-9.]/g, "") }))} placeholder="Enter amount (₹)" className="min-h-[54px] w-full rounded-[14px] border border-[#E9DCCB] bg-white px-4 text-[16px] outline-none focus:border-[#D68B0E]" />
                          <div className="flex flex-wrap gap-2.5">
                            {[10, 20, 30, 50].map(percent => {
                              const suggested = Math.round(total * percent) / 100;
                              return <button key={percent} type="button" onClick={() => setProductionAmounts(current => ({ ...current, [order.id]: String(suggested) }))} className="min-h-[42px] rounded-full bg-[#F8E0C8] px-4 text-[13px] font-bold text-[#8A5700]">{percent}% ({money(suggested, order.currency)})</button>;
                            })}
                          </div>
                          <p className="text-[13px] leading-[22px] text-[#6E685F]">Choose any amount greater than ₹0 and less than the total order value. The remaining balance will be the Final Payment.</p>
                          <button type="button" disabled={busy === order.id || !validDraft} onClick={() => void requestProduction(order)} className="flex min-h-[58px] w-full items-center justify-center gap-2 rounded-[14px] bg-[#D68B0E] px-4 text-[15px] font-bold text-white disabled:opacity-50">
                            <span className="material-symbols-outlined text-[20px]">send</span>{busy === order.id ? "Sending..." : "Request First Payment"}
                          </button>
                        </section>
                      </>
                    ) : (
                      <div className="flex gap-3 rounded-[16px] border border-[#E9DCCB] bg-[#FDFCF8] p-4">
                        <span className="material-symbols-outlined text-[23px] text-[#8A5700]">lock_clock</span>
                        <div className="space-y-1"><h3 className="text-[15px] font-bold text-[#17181C]">First payment is not available yet</h3><p className="text-[13px] leading-[21px] text-[#5C5852]">The buyer must approve the sample first. Once the order status changes to Sample Approved, you can decide the Production Advance amount here.</p><p className="text-[12px] text-[#5C5852]">Current order status: {String(order.status || "").replaceAll("_", " ")}</p></div>
                      </div>
                    )}
                  </article>
                </>
              );
            })() : <div className="rounded-[16px] border border-dashed border-[#E9DCCB] bg-white p-6 text-center text-[13px] text-[#5C5852]">This purchase order could not be found in your supplier account.</div>
          ) : (
          <>
            <section className="flex items-center rounded-[16px] border border-[#E9DCCB] bg-[#F8E0C8]/75 p-3">
              <div className="min-w-0 flex-1 pr-3"><p className="text-[12px] font-semibold leading-4 text-[#8A5700]">Buyer Payments Marked Successful</p><p className="mt-1.5 text-[20px] font-bold text-[#17181C]">{money(totals.received)}</p></div>
              <div className="h-12 w-px bg-[#DCC49F]"/>
              <div className="min-w-0 flex-1 pl-3"><p className="text-[12px] font-semibold leading-4 text-[#8A5700]">Unpaid Order Balance</p><p className="mt-1.5 text-[20px] font-bold text-[#17181C]">{money(totals.unpaid)}</p></div>
            </section>
            {!setupComplete && <section className="rounded-[16px] border border-[#E9DCCB] bg-white p-3">
              <div className="flex items-center justify-between gap-2"><div><h2 className="text-[14.5px] font-semibold text-[#17181C]">Bank &amp; Payment Setup</h2><p className="mt-0.5 text-[12px] text-[#5C5852]">Settlement details and verification</p></div><span className="rounded-full bg-[#FDF6EA] border border-[#F8E0C8] px-2.5 py-0.5 text-[11px] font-medium text-[#9A5B00]">{profile.status || "INCOMPLETE"}</span></div>
              <form onSubmit={saveSetup} className="mt-3 grid gap-2.5">
                <input required placeholder="Account holder name" value={setup.accountHolderName} onChange={e => setSetup(s => ({...s,accountHolderName:e.target.value}))} className="min-h-[42px] rounded-[12px] border border-[#E9DCCB] px-3 text-[13px]"/>
                <input required placeholder="Bank name" value={setup.bankName} onChange={e => setSetup(s => ({...s,bankName:e.target.value}))} className="min-h-[42px] rounded-[12px] border border-[#E9DCCB] px-3 text-[13px]"/>
                <div className="grid grid-cols-2 gap-2.5"><input required maxLength={4} pattern="\d{4}" placeholder="Last 4 digits" value={setup.bankAccountLast4} onChange={e => setSetup(s => ({...s,bankAccountLast4:e.target.value.replace(/\D/g,"").slice(0,4)}))} className="min-h-[42px] min-w-0 rounded-[12px] border border-[#E9DCCB] px-3 text-[13px]"/><input required placeholder="IFSC (masked)" value={setup.ifscMasked} onChange={e => setSetup(s => ({...s,ifscMasked:e.target.value.toUpperCase()}))} className="min-h-[42px] min-w-0 rounded-[12px] border border-[#E9DCCB] px-3 text-[13px]"/></div>
                <button disabled={busy === "setup"} className="min-h-[44px] rounded-[12px] bg-[#D68B0E] px-4 text-[13.5px] font-semibold text-white disabled:opacity-60">{busy === "setup" ? "Saving..." : "Save Payment Details"}</button>
              </form>
            </section>}
            <div className="flex rounded-full border border-[#E9DCCB] bg-white p-1">
              <button type="button" onClick={() => setTab("status")} className={`min-h-[40px] flex-1 rounded-full text-[13px] font-semibold ${tab === "status" ? "bg-[#D68B0E] text-white" : "text-[#17181C]"}`}>Payment Status</button>
              <button type="button" onClick={() => setTab("history")} className={`min-h-[40px] flex-1 rounded-full text-[13px] font-semibold ${tab === "history" ? "bg-[#D68B0E] text-white" : "text-[#17181C]"}`}>Payment History</button>
            </div>
            {tab === "status" ? (
              orders.length ? orders.map(order => {
                const milestones = [...(order.paymentPlan?.milestones || [])].sort((a: AnyRecord,b: AnyRecord) => a.sequence-b.sequence);
                const paid = milestones.filter((m: AnyRecord) => ["PAID","RELEASED"].includes(m.status)).reduce((sum: number,m: AnyRecord) => sum+Number(m.amount||0),0);
                const total = Number(order.paymentPlan?.totalAmount ?? order.totalAmount ?? 0);
                const completed = milestones.filter((m: AnyRecord) => ["PAID","RELEASED"].includes(m.status)).length;
                const production = milestones.find((m: AnyRecord) => m.title === "Production Payment");
                const needsProduction = order.status === "SAMPLE_APPROVED" && (!production || Number(production.amount || 0) <= 0);
                return <article key={order.id} className="space-y-3 rounded-[16px] border border-[#E9DCCB] bg-white p-3 shadow-sm">
                  <div className="flex items-start justify-between gap-2"><div className="min-w-0"><p className="text-[12.5px] font-semibold text-[#D68B0E]">{order.poNumber}</p><h2 className="mt-0.5 text-[14px] font-semibold leading-5 text-[#17181C]">{(order.items || []).map((item: AnyRecord) => `${Number(item.quantity || 0).toLocaleString("en-IN")} pcs ${item.name}`).join(", ") || "Garment Production Order"}</h2><p className="mt-1 text-[12px] text-[#5C5852]">Buyer: {order.buyer?.name || "Buyer"}</p></div><span className="shrink-0 rounded-full bg-[#FDF6EA] border border-[#F8E0C8] px-2.5 py-0.5 text-[11px] font-medium text-[#8A5700]">{String(order.status || "").replaceAll("_"," ")}</span></div>
                  <div className="grid grid-cols-3 gap-2 border-y border-[#E9DCCB] py-2.5">{[["Order value",money(total,order.currency)],["Paid so far",money(paid,order.currency)],["Unpaid balance",money(Math.max(0,total-paid),order.currency)]].map(([label,value]) => <div key={label}><p className="text-[11px] leading-4 text-[#5C5852]">{label}</p><p className="mt-0.5 break-words text-[13px] font-semibold text-[#17181C]">{value}</p></div>)}</div>
                  {needsProduction && <section className="space-y-2.5 rounded-[12px] border border-[#E9DCCB] bg-[#FDFCF8] p-3"><h3 className="text-[14px] font-semibold text-[#17181C]">Set Production Payment</h3><p className="text-[12.5px] leading-5 text-[#5C5852]">Sample approved. Enter the agreed production advance. Remaining balance becomes due after QC and dispatch.</p><input inputMode="decimal" value={productionAmounts[order.id] || ""} onChange={e => setProductionAmounts(s => ({...s,[order.id]:e.target.value}))} placeholder="Production payment amount (INR)" className="min-h-[44px] w-full rounded-[12px] border border-[#E9DCCB] bg-white px-3 text-[13px]"/><button type="button" disabled={busy === order.id} onClick={() => void requestProduction(order)} className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-[12px] bg-[#D68B0E] px-3 text-[13.5px] font-semibold text-white disabled:opacity-60"><span className="material-symbols-outlined text-[18px]">check_circle</span><span>{busy === order.id ? "Sending..." : "Send Production Payment Request"}</span></button></section>}
                  <div className="flex items-center justify-between gap-2"><h3 className="text-[13.5px] font-semibold text-[#17181C]">Payment milestones</h3><span className="text-[12px] font-semibold text-[#D68B0E]">{completed} of {milestones.length} successful</span></div>
                  {!milestones.length ? <p className="text-[12.5px] text-[#5C5852]">Payment milestones will appear once the buyer creates the payment schedule.</p> : milestones.map((m: AnyRecord) => {
                    const previous = milestones.find((item: AnyRecord) => item.sequence === m.sequence-1);
                    const canSubmit = m.sequence > 1 && ["UPCOMING","REJECTED","PROOF_SUBMITTED"].includes(m.status) && previous?.status === "PAID";
                    const isMilestonePaid = ["PAID","RELEASED"].includes(m.status);
                    return <div key={m.id} className="flex items-start gap-2.5 rounded-[12px] border border-[#E9DCCB] p-3"><div className={`pt-0.5 ${isMilestonePaid ? "text-[#008F55]" : "text-[#D68B0E]"}`}><span className="material-symbols-outlined text-[18px]">{isMilestonePaid ? "check_circle" : "payments"}</span></div><div className="min-w-0 flex-1"><p className="text-[13px] font-semibold text-[#17181C]">{m.sequence}. {m.title}</p><p className="mt-0.5 text-[12px] text-[#5C5852]">{Number(m.percentage || 0)}% · {money(m.amount,order.currency)}</p>{m.rejectionReason && <p className="mt-1 text-[12px] text-[#DC2626]">Buyer feedback: {m.rejectionReason}</p>}{m.proofUrl && <a href={m.proofUrl.startsWith("/uploads/") ? API_BASE_URL.replace(/\/api\/?$/,"")+m.proofUrl : m.proofUrl} target="_blank" rel="noreferrer" className="mt-1 inline-block text-[12px] font-semibold text-[#D68B0E] underline">View submitted proof</a>}{canSubmit && <div className="mt-2 space-y-2"><input type="file" accept="image/*,.pdf" onChange={e => void uploadProof(m.id,e.target.files?.[0])} className="w-full text-[12px]"/>{proofFiles[m.id] && <p className="text-[12px] text-[#5C5852]">{proofFiles[m.id].name}</p>}<input value={proofNotes[m.id] || ""} onChange={e => setProofNotes(s => ({...s,[m.id]:e.target.value}))} placeholder="Completion note" className="min-h-[42px] w-full rounded-[12px] border border-[#E9DCCB] px-3 text-[13px]"/><button type="button" disabled={!proofUrls[m.id] || busy === m.id} onClick={() => void submitProof(m.id)} className="min-h-[40px] rounded-[12px] bg-[#D68B0E] px-4 text-[13px] font-semibold text-white disabled:opacity-50">{busy === m.id ? "Submitting..." : m.status === "PROOF_SUBMITTED" ? "Update Proof" : "Submit Proof"}</button></div>}</div><span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${isMilestonePaid ? "bg-[#E8F6EF] text-[#008F55]" : "bg-[#FDF6EA] text-[#8A5700]"}`}>{String(m.status || "").replaceAll("_"," ")}</span></div>;
                  })}
                </article>;
              }) : <div className="rounded-[16px] border border-dashed border-[#E9DCCB] bg-white p-6 text-center text-[13px] text-[#5C5852]">No supplier payments yet. Payment schedules for your purchase orders will appear here.</div>
            ) : transactions.length ? transactions.map(({order,transaction}) => <article key={transaction.id} className="space-y-2.5 rounded-[16px] border border-[#E9DCCB] bg-white p-3"><div className="flex items-start justify-between gap-2"><div><p className="text-[16px] font-semibold text-[#D68B0E]">{money(transaction.amount,transaction.currency)}</p><p className="mt-0.5 text-[12px] text-[#5C5852]">{order.poNumber} · {transaction.paymentMethod === "SAMPLE_PAYMENT" ? "Sample Payment" : order.paymentPlan?.milestones?.find((m: AnyRecord) => m.id === transaction.paymentMilestoneId)?.title || "Order payment"}</p></div><span className="rounded-full bg-[#FDF6EA] border border-[#F8E0C8] px-2.5 py-0.5 text-[11px] font-medium text-[#8A5700]">{String(transaction.status || "").replaceAll("_"," ")}</span></div><div className="flex justify-between gap-3 text-[12px]"><span className="text-[#5C5852]">Buyer</span><strong className="font-medium text-[#17181C]">{order.buyer?.name || "Buyer"}</strong></div><div className="flex justify-between gap-3 text-[12px]"><span className="text-[#5C5852]">Date</span><strong className="font-medium text-[#17181C]">{new Date(transaction.capturedAt || transaction.createdAt).toLocaleDateString("en-IN")}</strong></div><div className="flex justify-between gap-3 text-[12px]"><span className="text-[#5C5852]">Payment type</span><strong className="text-right font-medium text-[#17181C]">{transaction.provider === "MOCK_TEST" ? "TEST SIMULATOR" : [transaction.provider,transaction.paymentMethod].filter(Boolean).join(" · ") || "—"}</strong></div><div className="flex justify-between gap-3 text-[12px]"><span className="text-[#5C5852]">Transaction ID</span><strong className="break-all text-right font-medium text-[#17181C]">{transaction.razorpayPaymentId || transaction.id}</strong></div></article>) : <div className="rounded-[16px] border border-dashed border-[#E9DCCB] bg-white p-6 text-center text-[13px] text-[#5C5852]">No transactions yet. Verified and attempted transactions will appear here.</div>}
          </>
          )
        )}
      </main>
    </div>
  );
}
