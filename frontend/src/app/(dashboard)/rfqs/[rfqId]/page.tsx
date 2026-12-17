"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, CalendarDays, Heart, Layers3, ShoppingCart, Tag, Building2, FileText, Image as ImageIcon, ArrowLeftRight } from "lucide-react";
import { marketplaceService } from "@/services/marketplace.service";
import { useRealtimeSync } from "@/hooks/useRealtimeSync";
import type { Rfq } from "@/types";

const formatDate = (value?: string) => {
  if (!value) return "Flexible";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Flexible"
    : date.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
};

const money = (value: number, currency = "INR") =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency, maximumFractionDigits: 0 }).format(value || 0);

const statusFor = (rfq: Rfq) => {
  if (rfq.status === "AWARDED") return "Awarded";
  if (rfq.status === "CLOSED" || rfq.status === "CANCELLED") return "Closed";
  if (rfq.quotations?.length) return "Quotes Received";
  if (rfq.status === "DRAFT") return "Draft";
  return "Open";
};

export default function BuyerRfqDetailsPage() {
  const params = useParams<{ rfqId: string }>();
  const router = useRouter();
  const [rfq, setRfq] = useState<Rfq | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadRfq = useCallback(async () => {
    if (!params?.rfqId) return;
    try {
      setLoading(true);
      setError("");
      const data = await marketplaceService.getRfqDetails(params.rfqId);
      setRfq(data || null);
      if (!data) setError("This request could not be found or is no longer available.");
    } catch (err: any) {
      setError(err?.message || "Unable to load request details. Please try again.");
    } finally {
      setLoading(false);
    }
  }, [params?.rfqId]);

  useEffect(() => { void loadRfq(); }, [loadRfq]);
  useRealtimeSync({
    topics: ["rfq:updated", "quotation:created", "quotation:updated"],
    onSync: loadRfq,
    pollIntervalMs: 30000,
  });

  const notes = useMemo(
    () => String(rfq?.description || "").split(/\s*\|\s*/).filter(Boolean).join("\n"),
    [rfq?.description]
  );

  const goBack = () => {
    if (window.history.length > 1) router.back();
    else router.push("/rfqs");
  };

  if (loading) {
    return (
      <div className="mx-auto min-h-[70vh] max-w-[760px] space-y-4 bg-[#FDFCF8] p-4">
        <div className="h-12 animate-pulse rounded-2xl bg-[#F8E0C8]" />
        <div className="h-8 w-3/4 animate-pulse rounded-lg bg-[#F8E0C8]" />
        <div className="h-64 animate-pulse rounded-2xl bg-white" />
        <div className="h-32 animate-pulse rounded-2xl bg-white" />
      </div>
    );
  }

  if (!rfq) {
    return (
      <div className="mx-auto flex min-h-[65vh] max-w-[516px] flex-col items-center justify-center bg-[#FDFCF8] px-6 text-center">
        <div className="mb-3 rounded-2xl bg-[#F8E0C8] p-4 text-[#A66B08]"><FileText size={28} /></div>
        <h1 className="text-lg font-bold text-[#17181C]">Request unavailable</h1>
        <p className="mt-2 text-sm text-[#6B6258]">{error || "We couldn't find this RFQ."}</p>
        <button onClick={() => router.push("/rfqs")} className="mt-5 rounded-xl bg-[#D68B0E] px-5 py-3 text-sm font-bold text-white">Back to My Requests</button>
      </div>
    );
  }

  const quoteCount = rfq.quotations?.length || 0;
  const status = statusFor(rfq);
  const statusTone = status === "Awarded" ? "bg-[#E5F5EB] text-[#087443]" : status === "Quotes Received" ? "bg-[#F8E0C8] text-[#8A5200]" : status === "Open" ? "bg-[#FFF4D6] text-[#8A5200]" : "bg-[#F1EEE8] text-[#625B52]";
  const rfqCode = `#RFQ-${rfq.id.slice(-4).toUpperCase()}`;

  return (
    <div className="-mx-4 -mt-4 min-h-full bg-[#FDFCF8] pb-[calc(104px+env(safe-area-inset-bottom,0px))] md:mx-auto md:mt-0 md:max-w-4xl md:bg-transparent md:pb-8">
      <header className="sticky top-0 z-30 flex h-[58px] items-center justify-between border-b border-[#E9DCCB] bg-white px-4 md:hidden">
        <button type="button" onClick={goBack} aria-label="Go back" className="flex h-10 w-10 items-center justify-start text-[#17181C]"><ArrowLeft size={25} /></button>
        <h1 className="text-[17px] font-bold text-[#17181C]">RFQ Details</h1>
        <div className="flex items-center gap-4">
          <Link href="/buyer/wishlist" aria-label="Wishlist" className="text-[#17181C]"><Heart size={23} /></Link>
          <Link href="/buyer/cart" aria-label="Cart" className="relative text-[#17181C]"><ShoppingCart size={23} /><span className="absolute -right-2 -top-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#D68B0E] px-1 text-[9px] font-bold text-white">0</span></Link>
        </div>
      </header>

      <div className="mx-auto max-w-[516px] space-y-4 px-4 py-5 md:max-w-4xl md:space-y-5 md:px-6 md:py-6">
        <div className="hidden items-center gap-3 md:flex">
          <button onClick={goBack} className="rounded-xl border border-[#E9DCCB] bg-white p-2 text-[#8A5200]"><ArrowLeft size={20} /></button>
          <h1 className="text-xl font-bold text-[#17181C]">RFQ Details</h1>
        </div>

        <section className="space-y-3">
          <div>
            <h2 className="text-[21px] font-extrabold leading-[1.2] tracking-tight text-[#17181C] md:text-2xl">{rfq.title}</h2>
            <p className="mt-2 text-[13px] text-[#6B7280]">RFQ {rfqCode} · Created {formatDate(rfq.createdAt)}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-[#FFF3DF] px-3 py-1.5 text-[12px] font-bold text-[#8A5200]">RFQ {rfqCode}</span>
            <span className={`rounded-full px-3 py-1.5 text-[12px] font-bold ${statusTone}`}>{status}</span>
          </div>
        </section>

        <div className="overflow-hidden rounded-[18px] border border-[#E9DCCB] bg-white">
          {rfq.sampleImageUrl ? (
            <img src={rfq.sampleImageUrl} alt={rfq.title} className="h-[230px] w-full object-cover md:h-[320px]" />
          ) : (
            <div className="flex h-[190px] items-center justify-center bg-[#FAF3E8] text-[#C28A2C]"><ImageIcon size={42} /></div>
          )}
        </div>

        <section className="grid grid-cols-2 gap-3">
          <div className="flex min-h-[76px] items-center gap-3 rounded-[16px] bg-[#FFF7EC] px-3 py-3">
            <Layers3 className="shrink-0 text-[#B8790B]" size={25} />
            <div className="min-w-0"><p className="text-[12px] text-[#737373]">Target Quantity</p><p className="text-[15px] font-extrabold text-[#17181C]">{Number(rfq.targetQuantity || 0).toLocaleString("en-IN")} {rfq.items?.[0]?.unit || "piece"}</p></div>
          </div>
          <div className="flex min-h-[76px] items-center gap-3 rounded-[16px] bg-[#FFF7EC] px-3 py-3">
            <CalendarDays className="shrink-0 text-[#B8790B]" size={25} />
            <div className="min-w-0"><p className="text-[12px] text-[#737373]">Target Delivery</p><p className="text-[15px] font-extrabold text-[#17181C]">{formatDate(rfq.targetDate)}</p></div>
          </div>
        </section>

        <section className="space-y-1.5">
          <h3 className="text-[13px] font-extrabold uppercase tracking-wide text-[#8A5200]">Product Category / Type</h3>
          <div className="rounded-[13px] border border-[#E9DCCB] bg-white px-4 py-3 text-[14px] text-[#17181C]">{rfq.garmentType || rfq.items?.[0]?.name || "Garment"}</div>
        </section>

        {rfq.fabricSpec && <section className="space-y-1.5">
          <h3 className="text-[13px] font-extrabold uppercase tracking-wide text-[#8A5200]">Fabric &amp; Material Spec</h3>
          <div className="rounded-[13px] border border-[#E9DCCB] bg-white px-4 py-3 text-[14px] leading-relaxed text-[#17181C]">{rfq.fabricSpec}</div>
        </section>}

        {notes && <section className="space-y-1.5">
          <h3 className="text-[13px] font-extrabold uppercase tracking-wide text-[#8A5200]">Production Specifications &amp; Notes</h3>
          <div className="whitespace-pre-line break-words rounded-[13px] border border-[#E9DCCB] bg-white px-4 py-3 text-[13.5px] leading-[1.55] text-[#343434]">{notes}</div>
        </section>}

        <section className="space-y-2">
          <h3 className="text-[13px] font-extrabold uppercase tracking-wide text-[#8A5200]">Request Items</h3>
          {(rfq.items?.length ? rfq.items : [{ name: rfq.title, quantity: rfq.targetQuantity, unit: "piece" }]).map((item, index) => (
            <div key={(item as any).id || index} className="flex items-center gap-3 rounded-[14px] border border-[#E9DCCB] bg-white p-3">
              <Tag size={22} className="shrink-0 text-[#B8790B]" />
              <p className="min-w-0 flex-1 text-[13.5px] font-medium text-[#17181C]">{item.name}</p>
              <span className="shrink-0 rounded-lg bg-[#FFF4E3] px-2.5 py-2 text-[12px] font-bold text-[#8A5200]">{Number(item.quantity || 0).toLocaleString("en-IN")} {item.unit || "piece"}</span>
            </div>
          ))}
        </section>

        <section className="space-y-2">
          <h3 className="text-[13px] font-extrabold uppercase tracking-wide text-[#8A5200]">Received Supplier Quotes ({quoteCount})</h3>
          {quoteCount ? rfq.quotations!.map((quote) => (
            <div key={quote.id} className="flex items-center gap-3 rounded-[14px] border border-[#E9DCCB] bg-white p-3">
              <Building2 size={23} className="shrink-0 text-[#B8790B]" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13.5px] font-semibold text-[#17181C]">{quote.supplier?.name || "Textile Supplier"}</p>
                <p className="mt-0.5 text-[11.5px] text-[#737373]">{quote.leadTimeDays || 15} days · {quote.supplier?.city || "India"}</p>
              </div>
              <p className="shrink-0 text-[16px] font-extrabold text-[#B8790B]">{money(quote.totalAmount, quote.currency || "INR")}</p>
            </div>
          )) : <div className="rounded-[14px] border border-dashed border-[#E9DCCB] bg-white px-4 py-5 text-center text-[13px] text-[#77736E]">No supplier quotes received yet.</div>}
        </section>
      </div>

      <footer className="fixed inset-x-0 bottom-0 z-40 border-t border-[#E9DCCB] bg-white/95 px-4 pb-[calc(12px+env(safe-area-inset-bottom,0px))] pt-3 backdrop-blur md:static md:mx-auto md:max-w-4xl md:border-0 md:bg-transparent md:px-6 md:pb-6">
        <div className="mx-auto flex max-w-[516px] items-center gap-3 md:max-w-none">
          <button type="button" onClick={() => router.push("/rfqs")} className="min-h-[48px] w-[30%] rounded-[14px] bg-[#FFF4E5] text-[14px] font-bold text-[#8A5200]">Close</button>
          <Link href={`/quotations?rfqId=${encodeURIComponent(rfq.id)}`} className={`flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-[14px] bg-[#D68B0E] px-3 text-[14px] font-bold text-white shadow-sm transition hover:bg-[#B87409] ${quoteCount === 0 ? "opacity-60" : ""}`} aria-disabled={quoteCount === 0} onClick={(event) => { if (quoteCount === 0) event.preventDefault(); }}>
            <ArrowLeftRight size={19} /> Compare Quotes
          </Link>
        </div>
      </footer>
    </div>
  );
}
