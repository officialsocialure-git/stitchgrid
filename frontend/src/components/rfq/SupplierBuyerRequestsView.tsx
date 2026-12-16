"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Rfq } from "@/types";
import { marketplaceService } from "@/services/marketplace.service";
import { api } from "@/services/api";
import { SupplierConstantMobileHeader } from "@/components/supplier/SupplierConstantMobileHeader";

interface SupplierBuyerRequestsViewProps {
  rfqs: Rfq[];
  loading: boolean;
  onRefresh: () => Promise<void> | void;
  membership: any;
}

const money = (value: number) => "₹" + Number(value || 0).toLocaleString("en-IN");
const formatDate = (value?: string | Date) => {
  if (!value) return "Not specified";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Not specified" : date.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
};
const rfqCode = (id: string) => `RFQ #RFQ-${String(id || "").slice(-4).toUpperCase()}`;

export function SupplierBuyerRequestsView({ rfqs, loading, onRefresh, membership }: SupplierBuyerRequestsViewProps) {
  const router = useRouter();
  const autoOpenedRfqRef = useRef<string>("");
  const [chatStarting, setChatStarting] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedStatus, setSelectedStatus] = useState<string[]>([]);
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);
  const [viewedIds, setViewedIds] = useState<Set<string>>(new Set());
  const [selectedRfq, setSelectedRfq] = useState<Rfq | null>(null);
  const [isEditingQuote, setIsEditingQuote] = useState(false);
  const [linePrices, setLinePrices] = useState<Record<string, string>>({});
  const [pricePerPiece, setPricePerPiece] = useState("180");
  const [deliveryTime, setDeliveryTime] = useState("21");
  const [sampleCost, setSampleCost] = useState("0");
  const [note, setNote] = useState("");
  const [submittingQuote, setSubmittingQuote] = useState(false);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [quoteSuccess, setQuoteSuccess] = useState<string | null>(null);

  const supplierOrgId = membership?.organizationId || membership?.organization?.id;

  useEffect(() => {
    try {
      const stored = localStorage.getItem("stitchgrid_viewed_rfqs");
      if (stored) setViewedIds(new Set(JSON.parse(stored)));
    } catch { /* ignore invalid local state */ }
  }, []);

  const getOwnQuote = (rfq: Rfq) => (rfq.quotations || []).find((q: any) =>
    supplierOrgId && (q.supplierOrgId === supplierOrgId || q.supplier?.id === supplierOrgId)
  ) || null;

  const getStatus = (rfq: Rfq): "New" | "Viewed" | "Quote Sent" => {
    if (getOwnQuote(rfq)) return "Quote Sent";
    return viewedIds.has(rfq.id) ? "Viewed" : "New";
  };

  const getGarment = (rfq: Rfq) => rfq.garmentType || rfq.items?.[0]?.name || "Apparel";
  const getFabric = (rfq: Rfq) => rfq.fabricSpec || rfq.items?.[0]?.description || "Not specified";
  const getLocation = (rfq: Rfq) => rfq.buyer?.city
    ? `${rfq.buyer.city}, ${rfq.buyer.country === "IN" || !rfq.buyer.country ? "UP" : rfq.buyer.country}`
    : "Not specified";
  const getBuyer = (rfq: Rfq) => rfq.buyer?.name || "Buyer";

  const markViewed = (id: string) => {
    setViewedIds(previous => {
      const next = new Set(previous);
      next.add(id);
      try { localStorage.setItem("stitchgrid_viewed_rfqs", JSON.stringify(Array.from(next))); } catch { /* ignore */ }
      return next;
    });
  };

  const openDetails = (rfq: Rfq) => {
    setSelectedRfq(rfq);
    setIsEditingQuote(false);
    setQuoteError(null);
    setQuoteSuccess(null);
    markViewed(rfq.id);
  };

  const openQuote = (rfq: Rfq) => {
    const existing = getOwnQuote(rfq);
    setSelectedRfq(rfq);
    setIsEditingQuote(true);
    setQuoteError(null);
    setQuoteSuccess(null);
    setLinePrices(Object.fromEntries((rfq.items || []).map((line: any, index: number) => {
      const key = line.id || `line-${index}`;
      const quoteLine = existing?.items?.find((item: any) => item.rfqItemId === line.id) || existing?.items?.[index];
      return [key, String(quoteLine?.unitPrice ?? rfq.targetPrice ?? 180)];
    })));
    setPricePerPiece(String(existing?.items?.[0]?.unitPrice ?? rfq.targetPrice ?? 180));
    setDeliveryTime(String(existing?.leadTimeDays || 21));
    setSampleCost(String(existing?.sampleCost ?? 0));
    setNote("");
  };

  useEffect(() => {
    if (typeof window === "undefined" || !rfqs.length) return;
    const params = new URLSearchParams(window.location.search);
    const quoteRfqId = params.get("quoteRfqId") || "";
    const rfqId = params.get("rfqId") || "";
    const targetId = quoteRfqId || rfqId;
    if (!targetId) return;
    const key = `${quoteRfqId ? "quote" : "view"}:${targetId}`;
    if (autoOpenedRfqRef.current === key) return;
    const targetRfq = rfqs.find((r) => r.id === targetId);
    if (!targetRfq) return;
    autoOpenedRfqRef.current = key;
    if (quoteRfqId) {
      openQuote(targetRfq);
    } else {
      openDetails(targetRfq);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rfqs]);

  const handleChatBuyer = async (rfq: Rfq) => {
    const buyerOrgId = (rfq as any).buyerOrgId || rfq.buyer?.id;
    if (!buyerOrgId || !supplierOrgId || chatStarting) {
      router.push("/messages");
      return;
    }
    setChatStarting(true);
    try {
      const conv = await api.post<{ id?: string }>("/conversations", {
        buyerOrgId,
        supplierOrgId,
      });
      router.push(
        conv?.id ? `/messages?conversationId=${encodeURIComponent(conv.id)}` : "/messages"
      );
    } catch {
      router.push("/messages");
    } finally {
      setChatStarting(false);
    }
  };

  const quoteLines = selectedRfq?.items?.length
    ? selectedRfq.items
    : selectedRfq ? [{ id: undefined, name: selectedRfq.title || "Garment Lot", quantity: selectedRfq.targetQuantity || 1, unit: "pcs" }] : [];

  const totalAmount = useMemo(() => quoteLines.reduce((sum: number, line: any, index: number) => {
    const key = line.id || `line-${index}`;
    return sum + Math.max(1, Number(line.quantity || selectedRfq?.targetQuantity || 1)) * Number(linePrices[key] ?? pricePerPiece ?? 0);
  }, 0), [quoteLines, linePrices, pricePerPiece, selectedRfq?.targetQuantity]);

  const submitQuote = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selectedRfq || !supplierOrgId) return;
    const items = quoteLines.map((line: any, index: number) => {
      const key = line.id || `line-${index}`;
      return {
        rfqItemId: line.id,
        description: line.name || selectedRfq.title || "Product",
        quantity: Math.max(1, Number(line.quantity || selectedRfq.targetQuantity || 1)),
        unitPrice: Number(linePrices[key] ?? pricePerPiece),
      };
    });
    if (items.some(line => !Number.isFinite(line.unitPrice) || line.unitPrice <= 0) ||
      !Number.isInteger(Number(deliveryTime)) || Number(deliveryTime) <= 0 ||
      !Number.isFinite(Number(sampleCost)) || Number(sampleCost) < 0) {
      setQuoteError("Please enter a valid price, delivery time and sample cost.");
      return;
    }

    try {
      setSubmittingQuote(true);
      setQuoteError(null);
      const existing = getOwnQuote(selectedRfq);
      const payload = {
        rfqId: selectedRfq.id,
        supplierOrgId,
        totalAmount: items.reduce((sum, line) => sum + line.quantity * line.unitPrice, 0),
        currency: "INR",
        leadTimeDays: Number(deliveryTime),
        sampleCost: Number(sampleCost),
        sampleLeadDays: 7,
        moq: Math.max(...items.map(line => line.quantity)),
        terms: note.trim(),
        items,
      };
      if (existing?.id) await api.put(`/quotations/${existing.id}`, payload);
      else await marketplaceService.submitQuote(payload);
      setQuoteSuccess(`Quotation for ${money(payload.totalAmount)} submitted successfully.`);
      setIsEditingQuote(false);
      await onRefresh();
    } catch (error: any) {
      setQuoteError(error?.message || "Failed to submit quote. Please try again.");
    } finally {
      setSubmittingQuote(false);
    }
  };

  const openRfqs = rfqs.filter(rfq => rfq.status === "OPEN");
  const counts = {
    all: openRfqs.length,
    new: openRfqs.filter(rfq => getStatus(rfq) === "New").length,
    viewed: openRfqs.filter(rfq => getStatus(rfq) === "Viewed").length,
    quoteSent: openRfqs.filter(rfq => getStatus(rfq) === "Quote Sent").length,
  };
  const filteredRfqs = openRfqs.filter(rfq => {
    const status = getStatus(rfq);
    const query = searchQuery.trim().toLowerCase();
    if (query && ![rfqCode(rfq.id), rfq.id, rfq.title, getGarment(rfq), getFabric(rfq), getLocation(rfq), getBuyer(rfq)]
      .some(value => String(value || "").toLowerCase().includes(query))) return false;
    if (selectedStatus.length > 0 && !selectedStatus.includes("ALL") && !selectedStatus.includes(status.toUpperCase().replace(" ", "_"))) return false;
    return true;
  });

  const statusStyle = (status: string) => status === "Quote Sent"
    ? "bg-[#FDF6EA] text-[#D68B0E] border border-[#F8E0C8]"
    : status === "Viewed" ? "bg-[#EAF4FF] text-[#2464A5]" : "bg-[#F8E0C8] text-[#B87500]";

  const descriptionParts = (selectedRfq?.description || "")
    .split("|")
    .map(part => part.trim())
    .filter(Boolean)
    .map(part => {
      const separator = part.indexOf(":");
      if (separator <= 0) return { label: "", value: part };

      const label = part.slice(0, separator).trim();
      let value = part.slice(separator + 1).trim();

      // For size breakdowns, show only sizes that have an actual requested quantity.
      if (label.toLowerCase() === "sizes") {
        value = value
          .split(",")
          .map(size => size.trim())
          .filter(size => {
            const sizeSeparator = size.indexOf(":");
            return sizeSeparator < 0 || size.slice(sizeSeparator + 1).trim().length > 0;
          })
          .join(", ");
      }

      return { label, value };
    })
    .filter(part => part.value.length > 0);

  return (
    <div className="mx-auto w-full max-w-[840px] max-md:-mx-4 max-md:-mt-4 max-md:w-[calc(100%+2rem)] max-md:px-4 bg-[#FDFCF8] pb-24 md:pb-10">
      <div className="mb-3 max-md:-mx-4 flex items-center gap-2.5 border-b border-[#E9DCCB] bg-white px-4 py-3">
        <button type="button" onClick={() => window.history.back()} aria-label="Go back" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[#17181C] active:bg-[#FDF6EA]">
          <span className="material-symbols-outlined text-[20px]">arrow_back</span>
        </button>
        <h1 className="text-[18px] font-semibold text-[#17181C]">Buyer Requests</h1>
        <button type="button" onClick={() => setMobileFilterOpen(value => !value)} aria-label="Filters" className={`ml-auto flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${mobileFilterOpen ? "border-[#D68B0E] bg-[#F8E0C8] text-[#A96800]" : "border-[#E9DCCB] bg-white text-[#343434]"}`}>
          <span className="material-symbols-outlined text-[20px]">tune</span>
        </button>
      </div>

      {mobileFilterOpen && (
        <div className="mb-3 rounded-[16px] border border-[#E9DCCB] bg-white p-3">
          <div className="grid grid-cols-2 gap-x-4 gap-y-3">
            {([
              ["ALL", `All Requests (${counts.all})`],
              ["NEW", `New (${counts.new})`],
              ["VIEWED", `Viewed (${counts.viewed})`],
              ["QUOTE_SENT", `Quote Sent (${counts.quoteSent})`],
            ] as [string, string][]).map(([value, label]) => (
              <label key={value} className="flex items-center gap-2 text-sm text-[#343434]">
                <input
                  type="checkbox"
                  checked={value === "ALL" ? selectedStatus.includes("ALL") || selectedStatus.length === 0 : selectedStatus.includes(value)}
                  onChange={event => setSelectedStatus(current => {
                    if (value === "ALL") return event.target.checked ? ["ALL"] : [];
                    const next = event.target.checked ? [...current.filter(item => item !== "ALL"), value] : current.filter(item => item !== value);
                    return next;
                  })}
                  className="h-4 w-4 rounded border-[#CFC7BB] accent-[#D68B0E]"
                />
                {label}
              </label>
            ))}
          </div>
        </div>
      )}

      <div className="space-y-3">
        {loading ? [1, 2, 3].map(value => <div key={value} className="h-28 animate-pulse rounded-[16px] bg-white shadow-sm" />) :
          filteredRfqs.length === 0 ? (
            <div className="rounded-[16px] border border-dashed border-[#E9DCCB] bg-white px-5 py-10 text-center">
              <span className="material-symbols-outlined text-[32px] text-[#D68B0E]">inventory_2</span>
              <p className="mt-2 text-[13.5px] font-semibold text-[#17181C]">No buyer requests found</p>
              <p className="mt-1 text-[12px] text-[#5C5852]">Try changing your search or filters.</p>
            </div>
          ) : filteredRfqs.map(rfq => {
            const status = getStatus(rfq);
            const quote = getOwnQuote(rfq);
            const quantity = Number(rfq.targetQuantity || rfq.items?.[0]?.quantity || 0);
            const unit = rfq.items?.[0]?.unit || "pieces";
            const image = (rfq as any).sampleImageUrl;
            const imageUrl = image ? (String(image).startsWith("http") ? image : `${process.env.NEXT_PUBLIC_API_URL?.replace("/api", "") || ""}${String(image).startsWith("/") ? "" : "/"}${image}`) : "";
            const unitPrice = Number(quote?.items?.[0]?.unitPrice || (quantity ? Number(quote?.totalAmount || 0) / quantity : 0));
            return (
              <button key={rfq.id} type="button" onClick={() => openDetails(rfq)} className="flex w-full items-center gap-3 rounded-[16px] border border-[#E9DCCB] bg-white p-3 text-left shadow-[0_2px_5px_rgba(0,0,0,0.04)] transition hover:border-[#D68B0E]/50">
                {imageUrl ? <img src={imageUrl} alt="" className="h-16 w-16 shrink-0 rounded-[10px] bg-[#FDFCF8] object-contain border border-[#E9DCCB]/60" /> :
                  <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-[10px] bg-[#FDF6EA] text-[#D68B0E]"><span className="material-symbols-outlined text-[24px]">checkroom</span></div>}
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-[12.5px] font-semibold text-[#D68B0E]">{rfqCode(rfq.id)}</span>
                    <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${statusStyle(status)}`}>{status}</span>
                  </div>
                  <h3 className="line-clamp-1 text-[13.5px] font-semibold leading-snug text-[#17181C]">{rfq.title || getGarment(rfq)}</h3>
                  {quote ? (
                    <p className="truncate text-[12px] text-[#5C5852]">Your Quote: <strong className="font-medium text-[#17181C]">{money(unitPrice)} / {unit}</strong> <span className="px-1 text-[#C8C2BA]">|</span> Total: <strong className="font-medium text-[#17181C]">{money(Number(quote.totalAmount))}</strong></p>
                  ) : <p className="line-clamp-1 text-[12px] text-[#5C5852]">Fabric: <strong className="font-medium text-[#17181C]">{getFabric(rfq)}</strong></p>}
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-[#5C5852]">
                    <span className="inline-flex min-w-0 items-center gap-1"><span className="material-symbols-outlined text-[14px]">inventory_2</span><span className="truncate">Qty: <strong className="font-medium text-[#17181C]">{quantity.toLocaleString("en-IN")} {unit}</strong></span></span>
                    <span className="inline-flex min-w-0 items-center gap-1"><span className="material-symbols-outlined text-[14px]">calendar_month</span><span className="truncate">Delivery: <strong className="font-medium text-[#17181C]">{formatDate(rfq.targetDate)}</strong></span></span>
                  </div>
                  <div className="flex items-center justify-end"><span className="material-symbols-outlined text-[18px] text-[#D68B0E]">chevron_right</span></div>
                </div>
              </button>
            );
          })}
      </div>

      {selectedRfq && (
        <div className="fixed inset-0 z-[100] flex flex-col overflow-y-auto bg-[#FDFCF8]">
          <div className="sticky top-0 z-20 md:hidden">
            <SupplierConstantMobileHeader />
          </div>
          <div className="sticky top-[54px] md:top-0 z-10 flex h-[54px] shrink-0 items-center justify-between border-b border-[#E9DCCB] bg-white px-4">
            <button type="button" onClick={() => { setSelectedRfq(null); setIsEditingQuote(false); }} className="flex h-9 w-9 items-center justify-center"><span className="material-symbols-outlined text-2xl">arrow_back</span></button>
            <span className="w-9" />
          </div>
          <div className="mx-auto w-full max-w-[560px] flex-1 space-y-3 px-4 py-4 pb-10">
            <h1 className="text-[22px] font-extrabold text-[#17181C]">{isEditingQuote ? (getOwnQuote(selectedRfq) ? "Revise Your Quote" : "Send Your Quote") : "RFQ Details"}</h1>
            <p className="text-xs text-[#5C5852]">{isEditingQuote ? "Share your pricing and delivery details with the buyer." : "Complete details of the buyer's request for quotation."}</p>

            <div className="rounded-2xl border border-[#E9DCCB] bg-white p-3 shadow-sm">
              <div className="flex items-center gap-3">
                {(selectedRfq as any).sampleImageUrl ? <img src={(selectedRfq as any).sampleImageUrl} alt="" className="h-24 w-24 rounded-xl object-cover" /> : <div className="flex h-24 w-24 items-center justify-center rounded-xl bg-[#F5F2ED] text-[#D68B0E]"><span className="material-symbols-outlined text-4xl">checkroom</span></div>}
                <div className="min-w-0 flex-1">
                  <span className="text-xs font-extrabold text-[#D68B0E]">{rfqCode(selectedRfq.id)}</span>
                  <h2 className="mt-1 text-base font-extrabold text-[#17181C]">{selectedRfq.title || getGarment(selectedRfq)}</h2>
                  <p className="mt-1 truncate text-xs text-[#5C5852]">Buyer: <strong>{getBuyer(selectedRfq)}</strong></p>
                  <p className="mt-1 text-[11px] text-[#5C5852]">Qty: <strong>{Number(selectedRfq.targetQuantity || selectedRfq.items?.[0]?.quantity || 0).toLocaleString("en-IN")} {selectedRfq.items?.[0]?.unit || "pieces"}</strong> · Delivery: <strong>{formatDate(selectedRfq.targetDate)}</strong></p>
                </div>
              </div>
            </div>

            {isEditingQuote ? (
              <form onSubmit={submitQuote} className="space-y-3 rounded-2xl border border-[#E9DCCB] bg-white p-4">
                {quoteLines.map((line: any, index: number) => {
                  const key = line.id || `line-${index}`;
                  const qty = Math.max(1, Number(line.quantity || selectedRfq.targetQuantity || 1));
                  return <div key={key}>
                    <label className="mb-2 block text-xs font-bold text-[#17181C]">{line.name || selectedRfq.title || "Product"} · {qty.toLocaleString("en-IN")} {line.unit || "pieces"} (₹ / unit) *</label>
                    <input type="number" min="0.01" step="0.01" required value={linePrices[key] ?? pricePerPiece} onChange={event => setLinePrices(previous => ({ ...previous, [key]: event.target.value }))} className="h-12 w-full rounded-xl border border-[#E4DED5] bg-white px-4 text-base outline-none focus:border-[#D68B0E]" />
                    <div className="mt-2 rounded-xl bg-[#FFF1DD] p-3">
                      <p className="text-xs font-bold text-[#B87500]">Product Details</p>
                      <div className="mt-2 flex justify-between text-xs"><span className="text-[#5C5852]">Quantity</span><strong>{qty.toLocaleString("en-IN")} {line.unit || "pieces"}</strong></div>
                    </div>
                  </div>;
                })}
                <div>
                  <label className="mb-2 block text-xs font-bold">Total Quotation Amount (₹)</label>
                  <div className="rounded-xl bg-[#FFF1DD] px-4 py-3 text-lg font-extrabold text-[#B87500]">{money(totalAmount)}</div>
                </div>
                <div>
                  <label className="mb-2 block text-xs font-bold">Delivery Time</label>
                  <div className="grid grid-cols-4 gap-2">{["15", "21", "30", "45"].map(days => <button key={days} type="button" onClick={() => setDeliveryTime(days)} className={`rounded-xl border px-1 py-3 text-xs ${deliveryTime === days ? "border-[#D68B0E] bg-[#D68B0E] font-bold text-white" : "border-[#E9DCCB] bg-white text-[#4B4844]"}`}>{days} Days</button>)}</div>
                </div>
                <div><label className="mb-2 block text-xs font-bold">Sample Cost (₹)</label><input type="number" min="0" step="0.01" value={sampleCost} onChange={event => setSampleCost(event.target.value)} className="h-12 w-full rounded-xl border border-[#E4DED5] px-4 outline-none focus:border-[#D68B0E]" /></div>
                <div><label className="mb-2 block text-xs font-bold">Note (Optional)</label><textarea value={note} onChange={event => setNote(event.target.value)} rows={3} placeholder="Additional details for buyer..." className="w-full rounded-xl border border-[#E4DED5] p-3 text-sm outline-none focus:border-[#D68B0E]" /></div>
                {quoteError && <p className="rounded-lg bg-red-50 p-3 text-xs text-red-700">{quoteError}</p>}
                {quoteSuccess && <p className="rounded-lg bg-emerald-50 p-3 text-xs text-emerald-700">{quoteSuccess}</p>}
                <button type="submit" disabled={submittingQuote} className="h-14 w-full rounded-2xl bg-[#D68B0E] text-sm font-extrabold text-white disabled:opacity-60">{submittingQuote ? "Submitting..." : getOwnQuote(selectedRfq) ? "Update & Submit Quote" : "Submit Quote"}</button>
                <button type="button" onClick={() => setIsEditingQuote(false)} className="w-full py-2 text-sm font-bold text-[#77736E]">Back to RFQ Details</button>
              </form>
            ) : (
              <>
                <div className="overflow-hidden rounded-2xl border border-[#E9DCCB] bg-white shadow-[0_2px_8px_rgba(23,24,28,0.04)]">
                  <div className="flex items-center gap-2 border-b border-[#F0E8DC] bg-[#FFFAF2] px-4 py-3">
                    <span className="material-symbols-outlined text-[19px] text-[#C17B08]">description</span>
                    <h3 className="text-sm font-extrabold text-[#17181C]">Buyer Requirements</h3>
                    <span className="ml-auto rounded-full bg-[#F8E0C8] px-2.5 py-1 text-[10px] font-bold text-[#9A6107]">RFQ DETAILS</span>
                  </div>
                  {descriptionParts.length > 0 ? (
                    <div className="divide-y divide-[#F0ECE6] px-4">
                      {descriptionParts.map((part, index) => (
                        <div key={index} className="grid grid-cols-[minmax(88px,0.72fr)_minmax(0,1.6fr)] items-start gap-3 py-3">
                          {part.label ? (
                            <p className="pt-0.5 text-[10px] font-bold uppercase leading-4 tracking-[0.05em] text-[#9A7A4D]">{part.label}</p>
                          ) : (
                            <span className="text-[10px] text-[#9A7A4D]">DETAIL</span>
                          )}
                          <p className="min-w-0 break-words text-[13px] font-medium leading-[1.6] text-[#303039]">{part.value}</p>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="px-4 py-4 text-sm leading-6 text-[#77736E]">No additional description provided.</p>
                  )}
                </div>
                <div className="rounded-2xl border border-[#E9DCCB] bg-white p-4">
                  <h3 className="mb-3 text-sm font-extrabold">Product Specifications</h3>
                  {[
                    ["Product Type", getGarment(selectedRfq)],
                    ["Fabric", getFabric(selectedRfq)],
                    ["Quantity", `${Number(selectedRfq.targetQuantity || selectedRfq.items?.[0]?.quantity || 0).toLocaleString("en-IN")} ${selectedRfq.items?.[0]?.unit || "pieces"}`],
                    ["Delivery Date", formatDate(selectedRfq.targetDate)],
                    ["Delivery Location", getLocation(selectedRfq)],
                    ["Sample Required", "As per RFQ"],
                  ].map(([label, value]) => <div key={label} className="flex justify-between gap-3 border-b border-[#F0ECE6] py-2.5 text-xs last:border-0"><span className="text-[#5C5852]">{label}</span><strong className="text-right text-[#17181C]">{value}</strong></div>)}
                </div>
                <div className="flex flex-col sm:flex-row gap-2.5">
                  {selectedRfq.status === "OPEN" && (
                    <button type="button" onClick={() => openQuote(selectedRfq)} className="h-12 flex-1 rounded-full max-md:rounded-[12px] border border-[#D68B0E] bg-[#D68B0E] text-sm font-bold text-white shadow-sm hover:bg-[#BF7908]">
                      {getOwnQuote(selectedRfq) ? "Revise Quote" : "Send Quote"}
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={chatStarting}
                    onClick={() => void handleChatBuyer(selectedRfq)}
                    className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-full max-md:rounded-[12px] border border-[#D68B0E] bg-white px-4 text-sm font-bold text-[#D68B0E] hover:bg-[#FDF6EA] disabled:opacity-60"
                  >
                    <span className="material-symbols-outlined text-[18px]">chat</span>
                    <span>{chatStarting ? "Opening..." : "Chat with Buyer"}</span>
                  </button>
                </div>
                {quoteSuccess && <p className="rounded-lg bg-emerald-50 p-3 text-xs text-emerald-700">{quoteSuccess}</p>}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
