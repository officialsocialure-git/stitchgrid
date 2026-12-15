"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/services/api";
import { readBuyerAuthScope } from "@/services/buyerCheckout.service";
import { resolveMediaUrl } from "@/components/marketplace/homeConfig";
import { BuyerMobileHeader } from "@/components/marketplace/BuyerMobileHeader";
import { BuyerMobileBottomNav } from "@/components/marketplace/BuyerMobileBottomNav";
import { useRealtimeSync } from "@/hooks/useRealtimeSync";

type ReceiveTab = "ALL" | "SHIPPED" | "IN_TRANSIT" | "OUT_FOR_DELIVERY";
type ReceiveOrder = {
  id: string;
  poNumber: string;
  status: string;
  totalAmount: number | string;
  currency?: string;
  buyerOrgId: string;
  dispatchDate?: string | null;
  deliveryDate?: string | null;
  trackingNumber?: string | null;
  supplier?: { name?: string };
  items?: { name?: string; quantity?: number }[];
  quotation?: {
    rfq?: {
      title?: string;
      sampleImageUrl?: string | null;
      items?: Array<{ catalogItem?: { imageUrl?: string | null; images?: Array<{ imageUrl: string }> } | null }>;
    } | null;
    items?: Array<{ rfqItem?: { catalogItem?: { imageUrl?: string | null; images?: Array<{ imageUrl: string }> } | null } }>;
  } | null;
};

const RECEIVE_TOPICS = ["order:created", "order:updated", "payment:updated", "payment:refund_updated", "sample:created", "sample:updated", "qc:submitted", "qc:reviewed", "milestone:updated"];

function receiveStage(order: ReceiveOrder): Exclude<ReceiveTab, "ALL"> {
  if (order.trackingNumber && /out/i.test(order.trackingNumber)) return "OUT_FOR_DELIVERY";
  if (order.dispatchDate) return "IN_TRANSIT";
  return "SHIPPED";
}

function receiveSteps(stage: Exclude<ReceiveTab, "ALL">) {
  if (stage === "OUT_FOR_DELIVERY") return [
    { label: "Shipped", state: "done" }, { label: "In Transit", state: "done" },
    { label: "Out for Delivery", state: "active" }, { label: "Delivered", state: "pending" },
  ];
  if (stage === "IN_TRANSIT") return [
    { label: "Shipped", state: "done" }, { label: "In Transit", state: "active" },
    { label: "Out for Delivery", state: "pending" }, { label: "Delivered", state: "pending" },
  ];
  return [
    { label: "Shipped", state: "active" }, { label: "In Transit", state: "pending" },
    { label: "Out for Delivery", state: "pending" }, { label: "Delivered", state: "pending" },
  ];
}

function formatMoney(value: number | string, currency = "INR") {
  try { return new Intl.NumberFormat("en-IN", { style: "currency", currency, maximumFractionDigits: 0 }).format(Number(value || 0)); }
  catch { return `₹${Number(value || 0).toLocaleString("en-IN")}`; }
}

function summaryFor(order: ReceiveOrder) {
  const itemLines = order.items || [];
  const title = itemLines.length === 1 ? itemLines[0].name || "Production Order"
    : itemLines.length > 1 ? `${itemLines[0].name || "Product"} +${itemLines.length - 1} more`
    : order.quotation?.rfq?.title || "Production Order";
  const imageCandidates = [
    ...(order.quotation?.rfq?.items || []).map((item) => item.catalogItem?.imageUrl || item.catalogItem?.images?.[0]?.imageUrl),
    ...(order.quotation?.items || []).map((item) => item.rfqItem?.catalogItem?.imageUrl || item.rfqItem?.catalogItem?.images?.[0]?.imageUrl),
    order.quotation?.rfq?.sampleImageUrl,
  ];
  const rawImage = imageCandidates.find(Boolean);
  return {
    title,
    quantity: itemLines.reduce((sum, item) => sum + Number(item.quantity || 0), 0),
    image: rawImage ? resolveMediaUrl(rawImage) : "",
  };
}

export default function BuyerToReceivePage() {
  const router = useRouter();
  const [orders, setOrders] = useState<ReceiveOrder[]>([]);
  const [activeTab, setActiveTab] = useState<ReceiveTab>("ALL");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);

  const load = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    setError("");
    try {
      const scope = readBuyerAuthScope();
      if (!scope.isAuthenticated || !scope.isBuyer || !scope.buyerOrgId) {
        router.replace(`/login?redirect=${encodeURIComponent("/buyer/to-receive")}`);
        return;
      }
      const result = await api.get<ReceiveOrder[]>("/purchase-orders");
      setOrders((Array.isArray(result) ? result : []).filter((order) =>
        order.buyerOrgId === scope.buyerOrgId && order.status === "DISPATCHED"
      ));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to load shipments.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [router]);

  useEffect(() => { void load(); }, [load]);
  useRealtimeSync({ topics: RECEIVE_TOPICS, onSync: () => load(true), pollIntervalMs: 30000 });

  const counts = useMemo(() => {
    const value = { ALL: orders.length, SHIPPED: 0, IN_TRANSIT: 0, OUT_FOR_DELIVERY: 0 };
    orders.forEach((order) => { value[receiveStage(order)] += 1; });
    return value;
  }, [orders]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return orders.filter((order) => {
      if (activeTab !== "ALL" && receiveStage(order) !== activeTab) return false;
      if (!query) return true;
      const summary = summaryFor(order);
      return [order.poNumber, order.supplier?.name, summary.title].some((item) => String(item || "").toLowerCase().includes(query));
    });
  }, [orders, activeTab, search]);

  const confirmDelivery = (order: ReceiveOrder) => {
    const accepted = window.confirm("Confirm delivery received? Please confirm only after you have physically received and checked all cartons for this order.");
    if (!accepted) return;
    void (async () => {
      try {
        setUpdatingOrderId(order.id);
        await api.patch(`/purchase-orders/${encodeURIComponent(order.id)}/status`, {
          status: "DELIVERED",
          note: "Buyer confirmed delivery received from To Receive.",
        });
        await load(true);
        window.alert("Delivery confirmed. Your order has moved to To Review.");
      } catch (e) {
        window.alert(e instanceof Error ? e.message : "Unable to confirm delivery. Please try again.");
      } finally {
        setUpdatingOrderId(null);
      }
    })();
  };

  const tabs: { key: ReceiveTab; label: string }[] = [
    { key: "ALL", label: "All" },
    { key: "SHIPPED", label: "Shipped" },
    { key: "IN_TRANSIT", label: "In Transit" },
    { key: "OUT_FOR_DELIVERY", label: "Out for Delivery" },
  ];

  return (
    <div className="min-h-[100dvh] bg-white text-[#17181C] md:hidden">
      <BuyerMobileHeader />
      <div className="flex h-[46px] items-center gap-[10px] border-b border-[#FDFCF8] bg-white px-[14px]">
        <button type="button" onClick={() => router.back()} aria-label="Go back" className="p-[2px] text-[#17181C]">
          <span className="material-symbols-outlined text-[22px]">arrow_back</span>
        </button>
        <h1 className="text-[18px] font-bold tracking-[-0.2px]">To Receive</h1>
      </div>

      <section className="flex flex-col gap-[10px] border-b border-[#FDFCF8] bg-white px-[14px] pt-[10px] pb-[10px]">
        <div className="flex items-center gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {tabs.map((tab) => (
            <button key={tab.key} type="button" onClick={() => setActiveTab(tab.key)}
              className={`shrink-0 rounded-full border px-3 py-[6px] text-[12px] font-semibold ${activeTab === tab.key ? "border-[#D68B0E] bg-[#D68B0E] font-bold text-white" : "border-[#E9DCCB] bg-white text-[#3F3D39]"}`}>
              {tab.label} ({counts[tab.key]})
            </button>
          ))}
        </div>
        <label className="flex h-10 items-center gap-2 rounded-[10px] border border-[#E9DCCB] bg-[#FDFCF8] px-3">
          <span className="material-symbols-outlined text-[18px] text-[#5C5852]">search</span>
          <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search by Order ID, Supplier..." className="min-w-0 flex-1 bg-transparent p-0 text-[13px] text-[#17181C] outline-none placeholder:text-[#8F877D]" />
          {search && <button type="button" onClick={() => setSearch("")} className="text-[#8F877D]"><span className="material-symbols-outlined text-[16px]">close</span></button>}
        </label>
      </section>

      {loading ? (
        <main className="flex min-h-[calc(100dvh-285px)] flex-col gap-3 bg-white p-[14px] pb-[100px]">
          {[0, 1].map((item) => <div key={item} className="h-[230px] animate-pulse rounded-[14px] border border-[#E9DCCB] bg-[#FDFCF8]" />)}
        </main>
      ) : error ? (
        <main className="flex min-h-[calc(100dvh-285px)] flex-col items-center justify-center gap-[10px] bg-white px-7 pb-[100px] text-center">
          <span className="material-symbols-outlined text-[34px] text-[#8F877D]">cloud_alert</span>
          <p className="text-[17px] font-extrabold">Unable to load shipments</p>
          <p className="text-[13px] leading-[19px] text-[#5C5852]">{error}</p>
          <button type="button" onClick={() => void load(false)} className="mt-1 rounded-[10px] bg-[#D68B0E] px-5 py-[10px] text-[13.5px] font-bold text-white">Try Again</button>
        </main>
      ) : filtered.length === 0 ? (
        <main className="flex min-h-[calc(100dvh-285px)] flex-col items-center justify-center gap-[10px] bg-white px-7 pb-[100px] text-center">
          <span className="material-symbols-outlined text-[44px] text-[#D68B0E]">local_shipping</span>
          <p className="text-[17px] font-extrabold text-[#17181C]">No shipments in transit</p>
          <p className="max-w-[340px] text-[13px] leading-[19px] text-[#777777]">Dispatched purchase orders on the way to your facility will appear here.</p>
        </main>
      ) : (
        <main className="min-h-[calc(100dvh-285px)] space-y-3 bg-[#F7F7F9] p-[14px] pb-[calc(100px+env(safe-area-inset-bottom))]">
          {filtered.map((order) => {
            const summary = summaryFor(order);
            const stage = receiveStage(order);
            const steps = receiveSteps(stage);
            const statusLabel = stage === "OUT_FOR_DELIVERY" ? "Out for Delivery" : stage === "IN_TRANSIT" ? "In Transit" : "Shipped";
            return (
              <article key={order.id} className="flex flex-col gap-2 rounded-[14px] border border-[#E9DCCB] bg-white p-[13px]">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="text-[14.5px] font-extrabold">#{order.poNumber}</h2>
                    <p className="mt-[1px] truncate text-[12.5px] font-medium text-[#3F3D39]">{order.supplier?.name || "Verified Supplier"}</p>
                  </div>
                  <span className="shrink-0 rounded-full bg-[#E8F6EF] px-[10px] py-1 text-[11px] font-bold text-[#008F55]">{statusLabel}</span>
                </div>
                <button type="button" onClick={() => router.push(`/orders?orderId=${encodeURIComponent(order.id)}`)} className="flex items-center gap-3 py-[6px] text-left">
                  <div className="flex h-[62px] w-[62px] shrink-0 items-center justify-center overflow-hidden rounded-[10px] border border-[#FDFCF8] bg-[#FDFCF8] p-1">
                    {summary.image ? <img src={summary.image} alt={summary.title} className="h-full w-full object-contain" /> : <span className="material-symbols-outlined text-[28px] text-[#8F877D]">checkroom</span>}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-2 text-[13.5px] font-bold">{summary.title}</p>
                    <p className="text-[12px] text-[#5C5852]">Qty: {summary.quantity.toLocaleString("en-IN")} pcs</p>
                    <p className="mt-[1px] text-[15px] font-extrabold">{formatMoney(order.totalAmount, order.currency)}</p>
                  </div>
                  <span className="material-symbols-outlined text-[20px] text-[#5C5852]">chevron_right</span>
                </button>
                <div className="mb-1 mt-[6px] flex items-start">
                  {steps.map((step, index) => (
                    <div key={step.label} className="flex min-w-0 flex-1 flex-col items-center">
                      <div className="flex w-full items-center">
                        <span className={`h-[1.5px] flex-1 ${index === 0 ? "bg-transparent" : steps[index - 1].state === "done" ? "bg-[#008F55]" : "bg-[#E9DCCB]"}`} />
                        <span className={`flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border-[1.5px] ${step.state === "done" ? "border-[#008F55] bg-[#008F55]" : step.state === "active" ? "border-[#D68B0E] bg-[#D68B0E]" : "border-[#E9DCCB] bg-white"}`}>
                          {step.state === "done" ? <span className="material-symbols-outlined text-[11px] text-white">check</span> : step.state === "active" ? <span className="h-[6px] w-[6px] rounded-full bg-white" /> : null}
                        </span>
                        <span className={`h-[1.5px] flex-1 ${index === 3 ? "bg-transparent" : step.state === "done" ? "bg-[#008F55]" : "bg-[#E9DCCB]"}`} />
                      </div>
                      <span className="mt-1 px-[2px] text-center text-[10px] font-medium leading-[12.5px] text-[#3F3D39]">{step.label}</span>
                    </div>
                  ))}
                </div>
                <div className="mt-1 grid grid-cols-2 gap-[10px]">
                  <button type="button" disabled={updatingOrderId === order.id} onClick={() => confirmDelivery(order)} className="min-h-10 rounded-[10px] bg-[#D68B0E] px-2 text-[12px] font-bold text-white disabled:opacity-60">
                    {updatingOrderId === order.id ? "Confirming..." : "Confirm Delivery Received"}
                  </button>
                  <button type="button" onClick={() => router.push(`/orders?orderId=${encodeURIComponent(order.id)}`)} className="h-10 rounded-[10px] border border-[#E9DCCB] bg-white text-[13px] font-bold text-[#17181C]">View Details</button>
                </div>
              </article>
            );
          })}
          <button type="button" onClick={() => { setRefreshing(true); void load(true); }} className="mx-auto flex items-center gap-2 py-2 text-[12px] font-semibold text-[#A66B08]">
            <span className={`material-symbols-outlined text-[17px] ${refreshing ? "animate-spin" : ""}`}>refresh</span> Refresh shipments
          </button>
        </main>
      )}

      <BuyerMobileBottomNav activeTab="orders" />
    </div>
  );
}
