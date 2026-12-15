"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/services/api";
import { readBuyerAuthScope } from "@/services/buyerCheckout.service";
import { resolveMediaUrl } from "@/components/marketplace/homeConfig";
import { BuyerMobileHeader } from "@/components/marketplace/BuyerMobileHeader";
import { BuyerMobileBottomNav } from "@/components/marketplace/BuyerMobileBottomNav";
import { useRealtimeSync } from "@/hooks/useRealtimeSync";

type ReviewTab = "PENDING" | "REVIEWED";
type ReviewOrder = {
  id: string;
  poNumber: string;
  status: string;
  totalAmount: number | string;
  currency?: string;
  buyerOrgId: string;
  buyerReviewSubmitted?: boolean;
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

const REVIEW_TOPICS = ["order:created", "order:updated", "payment:updated", "payment:refund_updated", "sample:created", "sample:updated", "qc:submitted", "qc:reviewed", "milestone:updated"];

function formatMoney(value: number | string, currency = "INR") {
  try { return new Intl.NumberFormat("en-IN", { style: "currency", currency, maximumFractionDigits: 0 }).format(Number(value || 0)); }
  catch { return `₹${Number(value || 0).toLocaleString("en-IN")}`; }
}

function getSummary(order: ReviewOrder) {
  const items = order.items || [];
  const imageCandidates = [
    ...(order.quotation?.rfq?.items || []).map((item) => item.catalogItem?.imageUrl || item.catalogItem?.images?.[0]?.imageUrl),
    ...(order.quotation?.items || []).map((item) => item.rfqItem?.catalogItem?.imageUrl || item.rfqItem?.catalogItem?.images?.[0]?.imageUrl),
    order.quotation?.rfq?.sampleImageUrl,
  ];
  const rawImage = imageCandidates.find(Boolean);
  return {
    title: items.length === 1 ? items[0].name || "Production Order" : items.length > 1 ? `${items[0].name || "Product"} +${items.length - 1} more` : order.quotation?.rfq?.title || "Production Order",
    quantity: items.reduce((sum, item) => sum + Number(item.quantity || 0), 0),
    image: rawImage ? resolveMediaUrl(rawImage) : "",
  };
}

export default function BuyerToReviewPage() {
  const router = useRouter();
  const [orders, setOrders] = useState<ReviewOrder[]>([]);
  const [activeTab, setActiveTab] = useState<ReviewTab>("PENDING");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [reviewOrder, setReviewOrder] = useState<ReviewOrder | null>(null);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    setError("");
    try {
      const scope = readBuyerAuthScope();
      if (!scope.isAuthenticated || !scope.isBuyer || !scope.buyerOrgId) {
        router.replace(`/login?redirect=${encodeURIComponent("/buyer/to-review")}`);
        return;
      }
      const result = await api.get<ReviewOrder[]>("/purchase-orders");
      setOrders((Array.isArray(result) ? result : []).filter((order) =>
        order.buyerOrgId === scope.buyerOrgId && ["DELIVERED", "COMPLETED"].includes(order.status)
      ));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to load reviewable orders.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [router]);

  useEffect(() => { void load(); }, [load]);
  useRealtimeSync({ topics: REVIEW_TOPICS, onSync: () => load(true), pollIntervalMs: 30000 });

  const counts = useMemo(() => ({
    PENDING: orders.filter((order) => !order.buyerReviewSubmitted).length,
    REVIEWED: orders.filter((order) => Boolean(order.buyerReviewSubmitted)).length,
  }), [orders]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return orders.filter((order) => {
      const reviewed = Boolean(order.buyerReviewSubmitted);
      if (activeTab === "PENDING" && reviewed) return false;
      if (activeTab === "REVIEWED" && !reviewed) return false;
      if (!query) return true;
      const summary = getSummary(order);
      return [order.poNumber, order.supplier?.name, summary.title].some((value) => String(value || "").toLowerCase().includes(query));
    });
  }, [orders, activeTab, search]);

  const openReview = (order: ReviewOrder, stars = 5) => {
    setReviewOrder(order);
    setRating(stars);
    setComment("");
  };

  const submitReview = async () => {
    if (!reviewOrder || submitting) return;
    const scope = readBuyerAuthScope();
    if (!scope.buyerOrgId) return;
    setSubmitting(true);
    try {
      await api.post(`/orders/${encodeURIComponent(reviewOrder.id)}/reviews`, {
        reviewerOrgId: scope.buyerOrgId,
        rating,
        ...(comment.trim() ? { comment: comment.trim() } : {}),
      });
      setOrders((previous) => previous.map((order) => order.id === reviewOrder.id ? { ...order, buyerReviewSubmitted: true } : order));
      setReviewOrder(null);
      setComment("");
      window.alert("Thank you for reviewing this supplier.");
    } catch (e) {
      window.alert(e instanceof Error ? e.message : "Unable to submit review. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-[100dvh] bg-white text-[#17181C] md:hidden">
      <BuyerMobileHeader />
      <div className="flex h-[52px] items-center gap-2 border-b border-[#E9DCCB] bg-white px-4">
        <button type="button" onClick={() => router.back()} aria-label="Go back" className="grid h-10 w-10 -ml-2 place-items-center text-[#17181C]">
          <span className="material-symbols-outlined text-[20px]">arrow_back</span>
        </button>
        <h1 className="text-[18px] font-semibold tracking-[-0.2px]">To Review</h1>
      </div>

      <section className="flex flex-col gap-2.5 border-b border-[#E9DCCB] bg-white px-4 py-2.5">
        <div className="flex items-center gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {([{ key: "PENDING", label: "Pending Review" }, { key: "REVIEWED", label: "Reviewed" }] as const).map((tab) => (
            <button key={tab.key} type="button" onClick={() => setActiveTab(tab.key)}
              className={`shrink-0 min-h-[36px] rounded-full border px-3 py-1.5 text-[12px] font-medium ${activeTab === tab.key ? "border-[#D68B0E] bg-[#D68B0E] font-semibold text-white" : "border-[#E9DCCB] bg-white text-[#17181C]"}`}>
              {tab.label} ({counts[tab.key]})
            </button>
          ))}
        </div>
        <label className="flex h-[42px] items-center gap-2 rounded-[12px] border border-[#E9DCCB] bg-[#FDFCF8] px-3">
          <span className="material-symbols-outlined text-[18px] text-[#5C5852]">search</span>
          <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search by Order ID, Supplier..." className="min-w-0 flex-1 bg-transparent p-0 text-[13px] text-[#17181C] outline-none placeholder:text-[#8F877D]" />
          {search && <button type="button" onClick={() => setSearch("")} className="text-[#8F877D]"><span className="material-symbols-outlined text-[16px]">close</span></button>}
        </label>
      </section>

      {loading ? (
        <main className="min-h-[calc(100dvh-285px)] space-y-3 bg-[#FDFCF8] p-4 pb-[calc(84px+env(safe-area-inset-bottom))]">
          {[0, 1].map((item) => <div key={item} className="h-[190px] animate-pulse rounded-[16px] border border-[#E9DCCB] bg-white" />)}
        </main>
      ) : error ? (
        <main className="flex min-h-[calc(100dvh-285px)] flex-col items-center justify-center gap-2.5 bg-[#FDFCF8] px-4 pb-[calc(84px+env(safe-area-inset-bottom))] text-center">
          <span className="material-symbols-outlined text-[30px] text-[#8F877D]">cloud_alert</span>
          <p className="text-[14.5px] font-semibold">Unable to load orders</p>
          <p className="text-[12.5px] leading-[18px] text-[#5C5852]">{error}</p>
          <button type="button" onClick={() => void load(false)} className="mt-1 min-h-[42px] rounded-[12px] bg-[#D68B0E] px-5 text-[13.5px] font-semibold text-white">Try Again</button>
        </main>
      ) : filtered.length === 0 ? (
        <main className="flex min-h-[calc(100dvh-285px)] flex-col items-center justify-center gap-2.5 bg-[#FDFCF8] px-4 pb-[calc(84px+env(safe-area-inset-bottom))] text-center">
          <span className="material-symbols-outlined text-[36px] text-[#D68B0E]">star</span>
          <p className="text-[14.5px] font-semibold">{activeTab === "PENDING" ? "No pending reviews" : "No submitted reviews yet"}</p>
          <p className="max-w-[340px] text-[12.5px] leading-[18px] text-[#5C5852]">{activeTab === "PENDING" ? "Delivered and completed purchase orders ready for your feedback appear here." : "Orders you have reviewed will appear in this list."}</p>
        </main>
      ) : (
        <main className="min-h-[calc(100dvh-285px)] space-y-3 bg-[#FDFCF8] px-4 py-3 pb-[calc(84px+env(safe-area-inset-bottom))]">
          {filtered.map((order) => {
            const summary = getSummary(order);
            const reviewed = Boolean(order.buyerReviewSubmitted);
            return (
              <article key={order.id} className="flex flex-col gap-2.5 rounded-[16px] border border-[#E9DCCB] bg-white p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="text-[13.5px] font-semibold">#{order.poNumber}</h2>
                    <p className="mt-0.5 truncate text-[12px] font-normal text-[#5C5852]">{order.supplier?.name || "Verified Supplier"}</p>
                  </div>
                  <span className="shrink-0 rounded-full bg-[#E8F6EF] px-2.5 py-1 text-[11px] font-medium text-[#008F55]">Delivered</span>
                </div>
                <button type="button" onClick={() => router.push(`/orders?orderId=${encodeURIComponent(order.id)}`)} className="flex items-center gap-3 py-1 text-left">
                  <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-[10px] border border-[#E9DCCB] bg-[#FDFCF8] p-1">
                    {summary.image ? <img src={summary.image} alt={summary.title} className="h-full w-full object-contain" /> : <span className="material-symbols-outlined text-[24px] text-[#D68B0E]">checkroom</span>}
                  </div>
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <p className="line-clamp-2 text-[13.5px] font-semibold">{summary.title}</p>
                    <p className="text-[12px] text-[#5C5852]">Qty: {summary.quantity.toLocaleString("en-IN")} pcs</p>
                    <p className="text-[15.5px] font-semibold">{formatMoney(order.totalAmount, order.currency)}</p>
                  </div>
                  <span className="material-symbols-outlined text-[18px] text-[#5C5852]">chevron_right</span>
                </button>
                {reviewed ? (
                  <div className="mt-0.5 flex items-center justify-between">
                    <div className="flex items-center gap-[5px] text-[#008F55]">
                      <span className="material-symbols-outlined text-[16px]">check_circle</span>
                      <span className="text-[12.5px] font-semibold">Review Submitted</span>
                    </div>
                    <button type="button" onClick={() => router.push(`/orders?orderId=${encodeURIComponent(order.id)}`)} className="min-h-[40px] rounded-[12px] border border-[#E9DCCB] px-3.5 text-[13px] font-semibold">View Details</button>
                  </div>
                ) : (
                  <div className="mt-[2px] flex flex-col items-center gap-2">
                    <p className="text-[12.5px] font-semibold">Rate your experience</p>
                    <div className="flex items-center justify-center gap-2">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button key={star} type="button" onClick={() => openReview(order, star)} aria-label={`Rate ${star} stars`} className="text-[#D68B0E] p-1">
                          <span className="material-symbols-outlined text-[22px]">star</span>
                        </button>
                      ))}
                    </div>
                    <button type="button" onClick={() => openReview(order)} className="mt-[2px] min-h-[42px] w-full rounded-[12px] bg-[#D68B0E] text-[13.5px] font-semibold text-white">Write a Review</button>
                  </div>
                )}
              </article>
            );
          })}
          <button type="button" onClick={() => { setRefreshing(true); void load(true); }} className="mx-auto flex min-h-[40px] items-center gap-1.5 py-2 text-[12.5px] font-semibold text-[#A66B08]">
            <span className={`material-symbols-outlined text-[18px] ${refreshing ? "animate-spin" : ""}`}>refresh</span> Refresh orders
          </button>
        </main>
      )}

      {reviewOrder && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-[rgba(17,24,39,0.5)] p-[18px]" onMouseDown={(event) => { if (event.target === event.currentTarget) setReviewOrder(null); }}>
          <section role="dialog" aria-modal="true" aria-labelledby="review-modal-title" className="flex w-full max-w-[440px] flex-col gap-3 rounded-[18px] bg-white p-[18px] shadow-xl">
            <div className="flex items-center justify-between">
              <div>
                <h2 id="review-modal-title" className="text-[17px] font-extrabold">Review Supplier</h2>
                <p className="mt-[1px] text-[12px] text-[#5C5852]">#{reviewOrder.poNumber}</p>
              </div>
              <button type="button" onClick={() => setReviewOrder(null)} aria-label="Close review" className="text-[#5C5852]"><span className="material-symbols-outlined text-[22px]">close</span></button>
            </div>
            <p className="text-center text-[13px] font-semibold text-[#3F3D39]">Tap to adjust star rating</p>
            <div className="flex justify-center gap-[10px]">
              {[1, 2, 3, 4, 5].map((star) => (
                <button key={star} type="button" onClick={() => setRating(star)} aria-label={`${star} stars`} className={star <= rating ? "text-[#D68B0E]" : "text-[#8F877D]"}>
                  <span className="material-symbols-outlined text-[32px]">{star <= rating ? "star" : "star_outline"}</span>
                </button>
              ))}
            </div>
            <textarea value={comment} onChange={(event) => setComment(event.target.value)} placeholder="Share feedback on garment quality, communication, and delivery..." className="min-h-[88px] resize-y rounded-[10px] border border-[#E9DCCB] bg-[#FDFCF8] p-3 text-[13.5px] text-[#17181C] outline-none placeholder:text-[#8F877D] focus:border-[#D68B0E]" />
            <button type="button" disabled={submitting} onClick={() => void submitReview()} className="flex h-[46px] items-center justify-center rounded-[10px] bg-[#D68B0E] text-[14.5px] font-bold text-white disabled:opacity-60">{submitting ? "Submitting..." : "Submit Review"}</button>
          </section>
        </div>
      )}

      <BuyerMobileBottomNav activeTab="orders" />
    </div>
  );
}
