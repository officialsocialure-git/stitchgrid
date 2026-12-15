"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { api } from "@/services/api";
import { marketplaceService } from "@/services/marketplace.service";
import { getSelectedAddress } from "@/services/buyerCheckout.service";
import { useRealtimeSync } from "@/hooks/useRealtimeSync";
import { resolveMediaUrl } from "@/components/marketplace/homeConfig";

type OfferQuoteItem = {
  id: string;
  rfqItemId?: string;
  description: string;
  quantity: number;
  unitPrice: number | string;
};

type OfferSupplierMedia = {
  id: string;
  mediaType: string;
  url: string;
  sortOrder?: number;
};

type OfferQuote = {
  id: string;
  supplierOrgId: string;
  totalAmount: number | string;
  currency?: string;
  leadTimeDays: number;
  sampleCost?: number | string | null;
  sampleLeadDays?: number | null;
  moq?: number | null;
  terms?: string | null;
  validityUntil?: string | null;
  status: string;
  items?: OfferQuoteItem[];
  rfqId?: string;
  rfqTitle?: string;
  rfqTargetDate?: string | null;
  rfqFabricSpec?: string | null;
  supplier?: {
    id: string;
    name: string;
    city?: string | null;
    country?: string | null;
    verificationStatus?: string;
    publicRating?: { average: number | null; count: number };
    businessMedia?: OfferSupplierMedia[];
  };
};

type OfferRfqItem = {
  id: string;
  catalogItemId?: string | null;
  name: string;
  quantity: number;
  unit: string;
  specifications?: string | null;
};

type OfferRfq = {
  submissionGroupId?: string | null;
  id: string;
  title: string;
  status: string;
  targetQuantity: number;
  targetDate?: string | null;
  sampleImageUrl?: string | null;
  fabricSpec?: string | null;
  description?: string | null;
  items?: OfferRfqItem[];
  quotations?: OfferQuote[];
};

type Props = {
  organizationId?: string;
};

const formatMoney = (value: number | string | null | undefined, currency = "INR") =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(Number(value || 0));

const formatDateLabel = (value?: string | null) => {
  if (!value) return "Flexible";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Flexible"
    : date.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
};

const rfqCode = (id: string) => `RFQ-${String(id || "").slice(-4).toUpperCase()}`;

const getSupplierImage = (quote: OfferQuote) => {
  const media = quote.supplier?.businessMedia || [];
  const preferred = ["COMPANY_PHOTO", "FACTORY_PHOTO", "COMPANY_LOGO"];
  for (const type of preferred) {
    const found = media.find((item) => item.mediaType === type && item.url);
    if (found) return resolveMediaUrl(found.url);
  }
  return "";
};

const getUnitPrice = (quote: OfferQuote, quantity: number) => {
  const itemPrice = Number(quote.items?.[0]?.unitPrice || 0);
  return itemPrice || (quantity > 0 ? Number(quote.totalAmount || 0) / quantity : 0);
};

export function BuyerMobileOffersView({ organizationId }: Props) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rfqIdParam = searchParams.get("rfqId") || "";
  const quotationIdParam = searchParams.get("quotationId") || "";
  const tabParam = searchParams.get("tab") === "ALL" ? "ALL" : "COMPARE";

  const [rfqs, setRfqs] = useState<OfferRfq[]>([]);
  const [activeRfqId, setActiveRfqId] = useState(rfqIdParam);
  const [selectedQuoteId, setSelectedQuoteId] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [rfqPickerOpen, setRfqPickerOpen] = useState(false);
  const [detailQuote, setDetailQuote] = useState<OfferQuote | null>(null);
  const [activeTab, setActiveTab] = useState<"COMPARE" | "ALL">(tabParam);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [issuedPoNumber, setIssuedPoNumber] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [toastMsg, setToastMsg] = useState<{ tone: "success" | "error"; text: string } | null>(
    null
  );

  const showToast = useCallback((tone: "success" | "error", text: string) => {
    setToastMsg({ tone, text });
    window.setTimeout(() => {
      setToastMsg((prev) => (prev?.text === text ? null : prev));
    }, 3400);
  }, []);

  const loadOffers = useCallback(
    async (quiet = false) => {
      if (!quiet) setLoading(true);
      setError("");
      try {
        let orgId = organizationId || "";
        if (!orgId && typeof window !== "undefined") {
          try {
            const raw = localStorage.getItem("sg_membership");
            const parsed = raw ? JSON.parse(raw) : null;
            orgId = parsed?.organizationId || parsed?.organization?.id || "";
          } catch {
            orgId = "";
          }
        }
        if (!orgId) {
          throw new Error("Buyer organization membership was not found. Please sign in again.");
        }

        const data = await api.get<OfferRfq[]>(
          `/rfqs?organizationId=${encodeURIComponent(orgId)}`
        );
        const list = Array.isArray(data) ? data : [];
        setRfqs(list);

        const requested = rfqIdParam && list.some((r) => r.id === rfqIdParam) ? rfqIdParam : "";
        const current =
          (activeRfqId && list.some((r) => r.id === activeRfqId) ? activeRfqId : "") ||
          requested ||
          list.find((r) => (r.quotations || []).length > 0)?.id ||
          list[0]?.id ||
          "";
        setActiveRfqId(current);

        const currentRfq = list.find((r) => r.id === current);
        const currentQuotes = currentRfq?.quotations || [];
        setSelectedQuoteId(
          (quotationIdParam && currentQuotes.some((q) => q.id === quotationIdParam)
            ? quotationIdParam
            : "") ||
            currentQuotes.find((q) => q.status === "ACCEPTED")?.id ||
            (currentQuotes.some((q) => q.id === selectedQuoteId)
              ? selectedQuoteId
              : currentQuotes.find((q) => ["SUBMITTED", "REVISED"].includes(q.status))?.id ||
                currentQuotes[0]?.id ||
                "")
        );
      } catch (e) {
        setError(e instanceof Error ? e.message : "Unable to load supplier offers.");
      } finally {
        setLoading(false);
      }
    },
    [organizationId, rfqIdParam, quotationIdParam, activeRfqId, selectedQuoteId]
  );

  useEffect(() => {
    if (rfqIdParam) setActiveRfqId(rfqIdParam);
  }, [rfqIdParam]);

  useEffect(() => {
    setActiveTab(tabParam);
  }, [tabParam]);

  useEffect(() => {
    void loadOffers(false);
  }, [loadOffers]);

  useRealtimeSync({
    topics: ["rfq:created", "rfq:updated", "quotation:created", "quotation:updated", "order:created"],
    onSync: () => void loadOffers(true),
    pollIntervalMs: 25000,
  });

  const activeRfq = rfqs.find((r) => r.id === activeRfqId) || null;
  const quotes: OfferQuote[] = (activeRfq?.quotations || []).map((q) => ({
    ...q,
    rfqId: activeRfq?.id,
    rfqTitle: activeRfq?.title,
    rfqTargetDate: activeRfq?.targetDate,
    rfqFabricSpec: activeRfq?.fabricSpec,
  }));

  const selectedQuote =
    quotes.find((q) => q.id === selectedQuoteId) ||
    quotes.find((q) => q.status === "ACCEPTED") ||
    quotes[0] ||
    null;

  const accepted = quotes.some((q) => q.status === "ACCEPTED");
  const canAccept =
    !!selectedQuote &&
    ["SUBMITTED", "REVISED"].includes(selectedQuote.status) &&
    !quotes.some((q) => q.status === "ACCEPTED");

  const comparableQuotes = quotes.filter((q) => !["REJECTED", "WITHDRAWN"].includes(q.status));
  const visibleQuotes = activeTab === "COMPARE" ? comparableQuotes : quotes;

  const bestValueId = useMemo(() => {
    if (comparableQuotes.length < 2) return "";
    const productMix = comparableQuotes.map((q) =>
      (q.items || []).map((item) => item.description).sort().join("|")
    );
    if (new Set(productMix).size > 1) return "";
    return (
      [...comparableQuotes].sort((a, b) => Number(a.totalAmount) - Number(b.totalAmount))[0]?.id ||
      ""
    );
  }, [comparableQuotes]);

  const chooseRfq = (rfq: OfferRfq) => {
    setActiveRfqId(rfq.id);
    const nextQuotes = rfq.quotations || [];
    setSelectedQuoteId(
      nextQuotes.find((q) => q.status === "ACCEPTED")?.id ||
        nextQuotes.find((q) => ["SUBMITTED", "REVISED"].includes(q.status))?.id ||
        nextQuotes[0]?.id ||
        ""
    );
    setActiveTab("COMPARE");
    setRfqPickerOpen(false);
  };

  const handleShareQuotes = async () => {
    if (!activeRfq) return;
    const text = `Supplier quotations for ${activeRfq.title} (${rfqCode(
      activeRfq.id
    )}) – ${quotes.length} quote(s) received on STITCHGRID.`;
    try {
      if (typeof navigator !== "undefined" && navigator.share) {
        await navigator.share({ title: `Supplier Quotes (${rfqCode(activeRfq.id)})`, text });
        return;
      }
      if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        showToast("success", "Quote summary copied to clipboard.");
        return;
      }
      showToast("success", text);
    } catch {
      // User dismissed share sheet
    }
  };

  const handleAcceptConfirmed = async () => {
    if (!selectedQuote || !activeRfq || !canAccept || busy) return;
    try {
      setBusy(true);
      const selectedAddress = getSelectedAddress();
      const po = await marketplaceService.createPurchaseOrder(
        selectedQuote.id,
        selectedQuote.rfqTargetDate || activeRfq.targetDate || undefined,
        selectedAddress
          ? {
              recipientName: selectedAddress.fullName,
              phone: selectedAddress.phone,
              addressLine: [
                selectedAddress.addressLine,
                selectedAddress.locality,
                selectedAddress.district,
              ]
                .filter(Boolean)
                .join(", "),
              city: selectedAddress.city,
              state: selectedAddress.state,
              postalCode: selectedAddress.pincode,
              country: "India",
            }
          : undefined
      );
      setConfirmOpen(false);
      setDetailQuote(null);
      setIssuedPoNumber(po?.poNumber || "created");
      await loadOffers(true);
    } catch (e) {
      showToast("error", e instanceof Error ? e.message : "Unable to issue Purchase Order.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="md:hidden -m-4 min-h-[calc(100dvh-132px)] bg-[#FDFCF8] text-[#17181C] flex flex-col">
      {/* Main Scrollable Container */}
      <div
        className={`flex-1 px-3.5 pt-2.5 space-y-3 ${
          !!activeRfq && !loading && !error && quotes.length > 0 ? "pb-28" : "pb-6"
        }`}
      >
        {loading ? (
          <div className="space-y-3 pt-1" aria-label="Loading supplier offers">
            <div className="h-12 rounded-xl bg-white border border-[#E9DCCB] animate-pulse" />
            <div className="h-11 rounded-full bg-white border border-[#E9DCCB] animate-pulse" />
            <div className="h-32 rounded-2xl bg-white border border-[#E9DCCB] animate-pulse" />
            <div className="h-32 rounded-2xl bg-white border border-[#E9DCCB] animate-pulse" />
          </div>
        ) : error ? (
          <div className="rounded-[15px] border border-[#E9DCCB] bg-white p-6 text-center flex flex-col items-center gap-2.5">
            <span className="material-symbols-outlined text-[30px] text-[#6E685F]">
              cloud_off
            </span>
            <p className="text-[15px] font-extrabold text-[#17181C]">
              Couldn&apos;t load supplier quotes
            </p>
            <p className="text-[12.5px] text-[#5C5852] leading-relaxed">{error}</p>
            <button
              type="button"
              onClick={() => void loadOffers(false)}
              className="mt-1 rounded-[10px] bg-[#F8E0C8] px-4 py-2 text-[13px] font-bold text-[#D68B0E]"
            >
              Try Again
            </button>
          </div>
        ) : !activeRfq ? (
          <div className="rounded-[15px] border border-[#E9DCCB] bg-white p-6 text-center flex flex-col items-center gap-2.5">
            <span className="material-symbols-outlined text-[32px] text-[#8F877D]">
              description
            </span>
            <p className="text-[15px] font-extrabold text-[#17181C]">No requests available</p>
            <p className="text-[12.5px] text-[#5C5852] leading-relaxed">
              Post a buyer request to receive supplier quotations.
            </p>
            <button
              type="button"
              onClick={() => router.push("/rfqs")}
              className="mt-2 rounded-[11px] bg-[#D68B0E] px-5 py-2.5 text-[13px] font-bold text-white"
            >
              Go to My Requests
            </button>
          </div>
        ) : (
          <>
            {/* Title Row */}
            <div className="flex items-center gap-2 min-h-[50px]">
              <button
                type="button"
                onClick={() => router.push("/rfqs")}
                aria-label="Back to My Requests"
                className="w-[34px] h-10 shrink-0 flex items-center justify-center text-[#17181C]"
              >
                <span className="material-symbols-outlined text-[23px]">arrow_back</span>
              </button>

              <button
                type="button"
                onClick={() => setRfqPickerOpen(true)}
                className="flex-1 min-w-0 text-left"
              >
                <div className="flex items-center gap-1">
                  <h1 className="text-[16px] font-semibold text-[#17181C] truncate leading-tight">
                    Supplier Quotes ({rfqCode(activeRfq.id)})
                  </h1>
                  {rfqs.length > 1 && (
                    <span className="material-symbols-outlined text-[18px] text-[#D68B0E] shrink-0">
                      expand_more
                    </span>
                  )}
                </div>
                <p className="text-[12.5px] text-[#5C5852] truncate mt-0.5">
                  {activeRfq.title} • Qty:{" "}
                  {Number(activeRfq.targetQuantity || 0).toLocaleString("en-IN")}{" "}
                  {activeRfq.items?.[0]?.unit || "pcs"}
                </p>
              </button>

              <button
                type="button"
                onClick={() => void handleShareQuotes()}
                aria-label="Share supplier quotes"
                className="w-10 h-10 -mr-1.5 shrink-0 flex items-center justify-center text-[#17181C]"
              >
                <span className="material-symbols-outlined text-[20px]">share</span>
              </button>
            </div>

            {/* Segmented Pill Tabs */}
            <div className="flex items-center bg-white rounded-full border border-[#E9DCCB] p-[3px] gap-[3px] min-h-[44px] shadow-[0_2px_6px_rgba(23,24,28,0.04)]">
              <button
                type="button"
                onClick={() => {
                  setActiveTab("COMPARE");
                  if (selectedQuote && !comparableQuotes.some((q) => q.id === selectedQuote.id)) {
                    setSelectedQuoteId(comparableQuotes[0]?.id || "");
                  }
                }}
                className={`flex-1 min-h-[36px] rounded-full px-2 text-[13px] font-bold transition-colors ${
                  activeTab === "COMPARE"
                    ? "bg-[#D68B0E] text-white"
                    : "bg-transparent text-[#17181C]"
                }`}
              >
                Compare Quotes
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("ALL")}
                className={`flex-1 min-h-[36px] rounded-full px-2 text-[13px] font-bold transition-colors ${
                  activeTab === "ALL"
                    ? "bg-[#D68B0E] text-white"
                    : "bg-transparent text-[#17181C]"
                }`}
              >
                All Quotes ({quotes.length})
              </button>
            </div>

            {/* Product Summary Strip */}
            <div className="flex items-center gap-3 py-1 min-h-[68px]">
              {activeRfq.sampleImageUrl ? (
                <img
                  src={resolveMediaUrl(activeRfq.sampleImageUrl)}
                  alt={activeRfq.items?.[0]?.name || activeRfq.title}
                  className="w-16 h-16 rounded-[10px] bg-white border border-[#E9DCCB] object-contain p-0.5 shrink-0"
                />
              ) : (
                <div className="w-16 h-16 rounded-[10px] bg-white border border-[#E9DCCB] flex items-center justify-center shrink-0 shadow-[0_1px_2px_rgba(23,24,28,0.03)]">
                  <span className="material-symbols-outlined text-[24px] text-[#D68B0E]">
                    checkroom
                  </span>
                </div>
              )}
              <div className="flex-1 min-w-0 space-y-0.5">
                <p className="text-[13.5px] font-semibold text-[#17181C] leading-snug">
                  {activeRfq.items?.[0]?.name || activeRfq.title}
                </p>
                {!!activeRfq.fabricSpec && (
                  <p className="text-[12px] text-[#3F3D39] line-clamp-2 leading-[16px]">
                    Fabric: {activeRfq.fabricSpec}
                  </p>
                )}
                <p className="text-[12px] text-[#3F3D39]">
                  Qty: {Number(activeRfq.targetQuantity || 0).toLocaleString("en-IN")}{" "}
                  {activeRfq.items?.[0]?.unit || "pcs"}
                </p>
              </div>
            </div>

            {/* Quotes List / Empty Tab State */}
            {visibleQuotes.length === 0 ? (
              <div className="rounded-[15px] border border-[#E9DCCB] bg-white p-6 text-center flex flex-col items-center gap-2">
                <span className="material-symbols-outlined text-[31px] text-[#8F877D]">
                  compare_arrows
                </span>
                <p className="text-[15px] font-extrabold text-[#17181C]">
                  {activeTab === "COMPARE" ? "No active quotes to compare" : "No quotations received"}
                </p>
                <p className="text-[12.5px] text-[#5C5852] leading-relaxed">
                  Supplier quotations for this RFQ will appear here as soon as they are submitted.
                </p>
              </div>
            ) : (
              <div className="space-y-3.5 pt-1">
                {visibleQuotes.map((quote) => {
                  const isSelected = selectedQuoteId === quote.id;
                  const best = quote.id === bestValueId;
                  const imageUrl = getSupplierImage(quote);
                  const rating = quote.supplier?.publicRating;
                  const price = getUnitPrice(
                    quote,
                    Number(quote.items?.[0]?.quantity || activeRfq.targetQuantity || 0)
                  );
                  const companyLocation = [quote.supplier?.city, quote.supplier?.country]
                    .filter(Boolean)
                    .join(", ");

                  return (
                    <div
                      key={quote.id}
                      role="radio"
                      aria-checked={isSelected}
                      tabIndex={0}
                      onClick={() => setSelectedQuoteId(quote.id)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          setSelectedQuoteId(quote.id);
                        }
                      }}
                      className={`relative rounded-[16px] bg-white p-3 space-y-2 cursor-pointer transition-all ${
                        isSelected
                          ? "border-[1.5px] border-[#D68B0E] shadow-[0_3px_12px_rgba(214,139,14,0.16)]"
                          : "border border-[#E9DCCB] shadow-[0_2px_8px_rgba(23,24,28,0.05)]"
                      }`}
                    >
                      {best && (
                        <span className="absolute -top-[11px] left-3 z-10 rounded-full bg-[#D68B0E] px-2.5 py-[2.5px] text-[11px] font-medium text-white">
                          Best Value
                        </span>
                      )}

                      <div className="flex items-center gap-2.5">
                        {imageUrl ? (
                          <img
                            src={imageUrl}
                            alt={quote.supplier?.name || "Supplier"}
                            className="w-16 h-16 rounded-[10px] bg-[#E9DCCB] object-cover shrink-0"
                          />
                        ) : (
                          <div className="w-16 h-16 rounded-[10px] bg-[#E9DCCB] flex items-center justify-center shrink-0">
                            <span className="material-symbols-outlined text-[22px] text-[#8F877D]">
                              factory
                            </span>
                          </div>
                        )}

                        <div className="flex-1 min-w-0 space-y-0.5">
                          <div className="flex items-center gap-1">
                            <p className="text-[13.5px] font-semibold text-[#17181C] truncate">
                              {quote.supplier?.name || "Supplier"}
                            </p>
                            {quote.supplier?.verificationStatus === "APPROVED" && (
                              <span
                                className="material-symbols-outlined text-[15px] text-[#D68B0E] shrink-0"
                                style={{ fontVariationSettings: "'FILL' 1" }}
                              >
                                verified
                              </span>
                            )}
                          </div>
                          <p className="text-[12px] text-[#5C5852] truncate">
                            {companyLocation || "Location not provided"}
                          </p>
                          <div className="flex items-center gap-1 min-h-[16px]">
                            {rating?.count ? (
                              <>
                                <span
                                  className="material-symbols-outlined text-[14px] text-[#E7A62B]"
                                  style={{ fontVariationSettings: "'FILL' 1" }}
                                >
                                  star
                                </span>
                                <span className="text-[12px] font-semibold text-[#A16C08]">
                                  {Number(rating.average || 0).toFixed(1)}
                                </span>
                                <span className="text-[12px] text-[#5C5852]">({rating.count})</span>
                              </>
                            ) : (
                              <span className="text-[12px] text-[#5C5852]">No reviews yet</span>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-col items-end justify-between min-w-[92px] shrink-0 gap-1">
                          <span
                            className="material-symbols-outlined text-[20px]"
                            style={{ color: isSelected ? "#D68B0E" : "#8F877D" }}
                          >
                            {isSelected ? "radio_button_checked" : "radio_button_unchecked"}
                          </span>
                          <div className="text-right leading-tight">
                            <div className="flex items-baseline justify-end gap-0.5">
                              <span className="text-[15.5px] font-semibold text-[#17181C]">
                                {quote.items && quote.items.length > 1
                                  ? "Multi"
                                  : formatMoney(price, quote.currency)}
                              </span>
                              {(!quote.items || quote.items.length <= 1) && (
                                <span className="text-[11px] font-semibold text-[#5C5852]">
                                  {" "}
                                  / pc
                                </span>
                              )}
                            </div>
                            <p className="text-[10.5px] font-semibold text-[#5C5852] mt-0.5">
                              {formatMoney(Number(quote.totalAmount), quote.currency)} Total
                            </p>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-3.5 pt-2 border-t border-[#FDFCF8]">
                        <div className="flex items-center gap-1.5 flex-1 min-w-0">
                          <span className="material-symbols-outlined text-[16px] text-[#3F3D39]">
                            local_shipping
                          </span>
                          <span className="text-[11.5px] font-medium text-[#17181C] truncate">
                            Bulk: {quote.leadTimeDays} Days
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 flex-1 min-w-0">
                          <span className="material-symbols-outlined text-[16px] text-[#3F3D39]">
                            inventory_2
                          </span>
                          <span className="text-[11.5px] font-medium text-[#17181C] truncate">
                            Sample:{" "}
                            {quote.sampleLeadDays ? `${quote.sampleLeadDays} Days` : "Not specified"}
                          </span>
                        </div>
                      </div>

                      {quote.status === "ACCEPTED" ? (
                        <div className="flex items-center justify-center gap-1.5 rounded-[9px] bg-[#E8F6EF] py-1.5 px-2">
                          <span
                            className="material-symbols-outlined text-[16px] text-[#008F55]"
                            style={{ fontVariationSettings: "'FILL' 1" }}
                          >
                            check_circle
                          </span>
                          <span className="text-[11px] font-bold text-[#008F55]">
                            Accepted • Purchase Order Issued
                          </span>
                        </div>
                      ) : quote.status === "REJECTED" ? (
                        <div className="rounded-[8px] bg-[#FFF0F0] py-1.5 px-2 text-center">
                          <span className="text-[11px] font-bold text-[#B42318]">
                            Not selected
                          </span>
                        </div>
                      ) : quote.status === "WITHDRAWN" ? (
                        <div className="rounded-[8px] bg-[#E9DCCB] py-1.5 px-2 text-center">
                          <span className="text-[11px] font-bold text-[#5C5852]">
                            Withdrawn by supplier
                          </span>
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>

      {/* Fixed Sticky Action Footer above Shared Bottom Navigation */}
      {!!activeRfq && !loading && !error && quotes.length > 0 && (
        <div
          className="fixed left-0 right-0 z-40 bg-[#FDFCF8] border-t border-[#E9DCCB] px-3.5 pt-2 pb-2.5 space-y-2"
          style={{ bottom: "calc(62px + env(safe-area-inset-bottom, 0px))" }}
        >
          <p className="text-[13px] font-extrabold text-[#17181C]">
            {selectedQuote ? "1 Supplier Selected" : "Select a Supplier"}
          </p>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              disabled={!selectedQuote}
              onClick={() => selectedQuote && setDetailQuote(selectedQuote)}
              className="flex-1 min-h-[42px] rounded-[12px] border-[1.4px] border-[#D68B0E] bg-white text-[13.5px] font-semibold text-[#D68B0E] flex items-center justify-center disabled:opacity-45"
            >
              View Details
            </button>
            {accepted ? (
              <button
                type="button"
                onClick={() => router.push("/orders")}
                className="flex-1 min-h-[42px] rounded-[12px] bg-[#D68B0E] text-white text-[13.5px] font-semibold flex items-center justify-center gap-1.5 px-3 shadow-[0_2px_6px_rgba(214,139,14,0.25)]"
              >
                <span className="material-symbols-outlined text-[18px]">inventory_2</span>
                <span>View Order</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={!canAccept || busy}
                onClick={() => setConfirmOpen(true)}
                className="flex-1 min-h-[42px] rounded-[12px] bg-[#D68B0E] text-white text-[13.5px] font-semibold flex items-center justify-center gap-1.5 px-3 shadow-[0_2px_6px_rgba(214,139,14,0.25)] disabled:opacity-45"
              >
                <span className="material-symbols-outlined text-[18px]">check_circle</span>
                <span>{busy ? "Processing..." : "Accept Quote"}</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toastMsg && (
        <div
          role="status"
          className={`fixed left-4 right-4 z-[75] rounded-xl px-4 py-2.5 text-[12.5px] font-bold shadow-lg ${
            toastMsg.tone === "success"
              ? "bg-[#008F55] text-white"
              : "bg-[#B42318] text-white"
          }`}
          style={{ bottom: "calc(162px + env(safe-area-inset-bottom, 0px))" }}
        >
          {toastMsg.text}
        </div>
      )}

      {/* Quote Detail Full-Screen Modal */}
      {detailQuote && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Quote Detail"
          className="fixed inset-0 z-[65] bg-white flex flex-col"
          style={{
            paddingTop: "env(safe-area-inset-top, 0px)",
            paddingBottom: "env(safe-area-inset-bottom, 0px)",
          }}
        >
          <div className="flex items-center justify-between px-4 py-2.5 border-b border-[#FDFCF8]">
            <button
              type="button"
              onClick={() => setDetailQuote(null)}
              aria-label="Back to quotes"
              className="w-10 h-10 -ml-2 flex items-center justify-center text-[#17181C]"
            >
              <span className="material-symbols-outlined text-[20px]">arrow_back</span>
            </button>
            <h2 className="flex-1 text-[18px] font-semibold text-[#17181C] ml-1">Quote Detail</h2>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => void handleShareQuotes()}
                aria-label="Share quote"
                className="w-10 h-10 flex items-center justify-center text-[#17181C]"
              >
                <span className="material-symbols-outlined text-[20px]">share</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setDetailQuote(null);
                  router.push("/buyer/wishlist");
                }}
                aria-label="Saved Wishlist"
                className="w-10 h-10 -mr-2 flex items-center justify-center text-[#17181C]"
              >
                <span className="material-symbols-outlined text-[20px]">favorite_border</span>
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto px-4 pt-3.5 pb-6 space-y-3.5">
            {/* Supplier Header Card */}
            <div className="flex items-center gap-2.5">
              {getSupplierImage(detailQuote) ? (
                <img
                  src={getSupplierImage(detailQuote)}
                  alt={detailQuote.supplier?.name || "Supplier"}
                  className="w-20 h-[58px] rounded-[10px] bg-[#E9DCCB] object-cover shrink-0"
                />
              ) : (
                <div className="w-20 h-[58px] rounded-[10px] bg-[#E9DCCB] flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[28px] text-[#8F877D]">
                    factory
                  </span>
                </div>
              )}

              <div className="flex-1 min-w-0 space-y-0.5">
                <div className="flex items-center gap-1">
                  <p className="text-[14.5px] font-extrabold text-[#17181C] truncate">
                    {detailQuote.supplier?.name || "Supplier"}
                  </p>
                  {detailQuote.supplier?.verificationStatus === "APPROVED" && (
                    <span
                      className="material-symbols-outlined text-[16px] text-[#D68B0E] shrink-0"
                      style={{ fontVariationSettings: "'FILL' 1" }}
                    >
                      verified
                    </span>
                  )}
                </div>
                <p className="text-[12px] text-[#5C5852] truncate">
                  {[detailQuote.supplier?.city, detailQuote.supplier?.country]
                    .filter(Boolean)
                    .join(", ") || "Location not provided"}
                </p>
                <div className="flex items-center gap-1 min-h-[16px]">
                  {detailQuote.supplier?.publicRating?.count ? (
                    <>
                      <span
                        className="material-symbols-outlined text-[14px] text-[#E7A62B]"
                        style={{ fontVariationSettings: "'FILL' 1" }}
                      >
                        star
                      </span>
                      <span className="text-[11.5px] font-extrabold text-[#A16C08]">
                        {Number(detailQuote.supplier.publicRating.average || 0).toFixed(1)}
                      </span>
                      <span className="text-[11px] text-[#5C5852]">
                        ({detailQuote.supplier.publicRating.count} Reviews)
                      </span>
                    </>
                  ) : (
                    <span className="text-[11px] text-[#5C5852]">No reviews yet</span>
                  )}
                </div>
              </div>

              <div className="flex flex-col items-end gap-1.5 shrink-0">
                {detailQuote.id === bestValueId && (
                  <span className="rounded-full bg-[#D68B0E] px-2.5 py-1 text-[10.5px] font-extrabold text-white">
                    Best Value
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => {
                    const supplierName = detailQuote.supplier?.name || "";
                    setDetailQuote(null);
                    router.push(
                      supplierName
                        ? `/buyer/products?q=${encodeURIComponent(supplierName)}`
                        : "/buyer/products"
                    );
                  }}
                  className="rounded-full border border-[#D68B0E] bg-white px-3 py-1 text-[11.5px] font-bold text-[#D68B0E]"
                >
                  View Supplier
                </button>
              </div>
            </div>

            <h3 className="text-[14.5px] font-semibold text-[#17181C] pt-1">Quote Summary</h3>

            <div
              className="flex items-center gap-2.5 rounded-[16px] border border-[#F8E0C8] p-3"
              style={{
                background: "linear-gradient(90deg, #FDF7EC 0%, #FFFFFF 100%)",
              }}
            >
              {activeRfq?.sampleImageUrl ? (
                <img
                  src={resolveMediaUrl(activeRfq.sampleImageUrl)}
                  alt={activeRfq?.items?.[0]?.name || detailQuote.rfqTitle || "Product"}
                  className="w-16 h-16 rounded-[10px] bg-white border border-[#E9DCCB]/70 object-contain shrink-0 p-0.5"
                />
              ) : (
                <div className="w-16 h-16 rounded-[10px] bg-white border border-[#E9DCCB]/70 flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[24px] text-[#D68B0E]">
                    checkroom
                  </span>
                </div>
              )}

              <div className="flex-1 min-w-0 space-y-0.5">
                <p className="text-[13.5px] font-semibold text-[#17181C] truncate">
                  {activeRfq?.items?.[0]?.name ||
                    detailQuote.rfqTitle ||
                    activeRfq?.title ||
                    "Garment Order"}
                </p>
                <p className="text-[12.5px] text-[#3F3D39]">
                  Qty:{" "}
                  {Number(
                    activeRfq?.targetQuantity || detailQuote.items?.[0]?.quantity || 0
                  ).toLocaleString("en-IN")}{" "}
                  {activeRfq?.items?.[0]?.unit || "pcs"}
                </p>
              </div>

              <div className="text-right shrink-0">
                <div className="flex items-baseline justify-end gap-0.5">
                  <span className="text-[15.5px] font-semibold text-[#D68B0E]">
                    {detailQuote.items && detailQuote.items.length > 1
                      ? "Multi"
                      : formatMoney(
                          getUnitPrice(
                            detailQuote,
                            Number(
                              detailQuote.items?.[0]?.quantity || activeRfq?.targetQuantity || 0
                            )
                          ),
                          detailQuote.currency
                        )}
                  </span>
                  {(!detailQuote.items || detailQuote.items.length <= 1) && (
                    <span className="text-[11.5px] font-bold text-[#D68B0E]"> / pc</span>
                  )}
                </div>
                <p className="text-[11px] font-semibold text-[#D68B0E] mt-0.5">
                  {formatMoney(detailQuote.totalAmount, detailQuote.currency)} Total
                </p>
              </div>
            </div>

            {/* Specification Rows */}
            <div className="bg-white rounded-[16px] border border-[#E9DCCB] px-3.5 divide-y divide-[#EFE7DA]">
              <div className="min-h-[46px] flex items-center justify-between gap-3 py-2">
                <div className="flex items-center gap-2 text-[#3F3D39]">
                  <span className="material-symbols-outlined text-[18px]">calendar_today</span>
                  <span className="text-[13px] font-medium">Bulk Production</span>
                </div>
                <span className="text-[13px] font-bold text-[#17181C] text-right">
                  {detailQuote.leadTimeDays} Days
                </span>
              </div>

              <div className="min-h-[46px] flex items-center justify-between gap-3 py-2">
                <div className="flex items-center gap-2 text-[#3F3D39]">
                  <span className="material-symbols-outlined text-[18px]">inventory_2</span>
                  <span className="text-[13px] font-medium">Pre-Prod Sample</span>
                </div>
                <span className="text-[13px] font-bold text-[#17181C] text-right">
                  {detailQuote.sampleLeadDays
                    ? `${detailQuote.sampleLeadDays} Days`
                    : "Not specified"}
                </span>
              </div>

              <div className="min-h-[46px] flex items-center justify-between gap-3 py-2">
                <div className="flex items-center gap-2 text-[#3F3D39]">
                  <span className="material-symbols-outlined text-[18px]">layers</span>
                  <span className="text-[13px] font-medium">Fabric Spec</span>
                </div>
                <span className="text-[13px] font-bold text-[#17181C] text-right line-clamp-2 max-w-[56%]">
                  {detailQuote.rfqFabricSpec || activeRfq?.fabricSpec || "As per RFQ"}
                </span>
              </div>

              <div className="min-h-[46px] flex items-center justify-between gap-3 py-2">
                <div className="flex items-center gap-2 text-[#3F3D39]">
                  <span className="material-symbols-outlined text-[18px]">description</span>
                  <span className="text-[13px] font-medium">Payment Terms</span>
                </div>
                <span className="text-[13px] font-bold text-[#17181C] text-right line-clamp-2 max-w-[56%]">
                  {detailQuote.terms || "Standard terms"}
                </span>
              </div>

              <div className="min-h-[46px] flex items-center justify-between gap-3 py-2">
                <div className="flex items-center gap-2 text-[#3F3D39]">
                  <span className="material-symbols-outlined text-[18px]">deployed_code</span>
                  <span className="text-[13px] font-medium">Minimum Order</span>
                </div>
                <span className="text-[13px] font-bold text-[#17181C] text-right">
                  {detailQuote.moq
                    ? `${Number(detailQuote.moq).toLocaleString("en-IN")} pcs`
                    : "Not specified"}
                </span>
              </div>

              {Number(detailQuote.sampleCost || 0) > 0 && (
                <div className="min-h-[46px] flex items-center justify-between gap-3 py-2">
                  <div className="flex items-center gap-2 text-[#3F3D39]">
                    <span className="material-symbols-outlined text-[18px]">payments</span>
                    <span className="text-[13px] font-medium">Sample Cost</span>
                  </div>
                  <span className="text-[13px] font-bold text-[#17181C] text-right">
                    {formatMoney(detailQuote.sampleCost, detailQuote.currency)}
                  </span>
                </div>
              )}

              {!!detailQuote.validityUntil && (
                <div className="min-h-[46px] flex items-center justify-between gap-3 py-2">
                  <div className="flex items-center gap-2 text-[#3F3D39]">
                    <span className="material-symbols-outlined text-[18px]">schedule</span>
                    <span className="text-[13px] font-medium">Quote Valid Until</span>
                  </div>
                  <span className="text-[13px] font-bold text-[#17181C] text-right">
                    {formatDateLabel(detailQuote.validityUntil)}
                  </span>
                </div>
              )}
            </div>

            {!!detailQuote.items?.length && (
              <div className="space-y-2 py-1">
                <p className="text-[12px] font-semibold text-[#5C5852]">Product Lines</p>
                {detailQuote.items.map((item, idx) => (
                  <div
                    key={item.id || idx}
                    className="rounded-[12px] bg-[#FAF6EE] border border-[#E9DCCB]/70 px-3.5 py-3 space-y-0.5"
                  >
                    <p className="text-[13px] font-bold text-[#17181C]">{item.description}</p>
                    <p className="text-[12px] text-[#5C5852]">
                      {Number(item.quantity).toLocaleString("en-IN")} pcs ×{" "}
                      {formatMoney(item.unitPrice, detailQuote.currency)}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2.5 px-4 pt-2.5 pb-3 border-t border-[#E9DCCB] bg-white">
            <button
              type="button"
              onClick={() => setDetailQuote(null)}
              className="flex-1 min-h-[42px] rounded-[12px] border border-[#D68B0E] bg-white text-[13.5px] font-semibold text-[#D68B0E]"
            >
              Back to Quotes
            </button>
            {accepted ? (
              <button
                type="button"
                onClick={() => {
                  setDetailQuote(null);
                  router.push("/orders");
                }}
                className="flex-[1.3] min-h-[42px] rounded-[12px] bg-[#D68B0E] text-white text-[13.5px] font-semibold flex items-center justify-center gap-1.5 px-3"
              >
                <span className="material-symbols-outlined text-[18px]">inventory_2</span>
                <span>View Order</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={
                  !["SUBMITTED", "REVISED"].includes(detailQuote.status) || busy
                }
                onClick={() => {
                  setSelectedQuoteId(detailQuote.id);
                  setConfirmOpen(true);
                }}
                className="flex-[1.3] min-h-[42px] rounded-[12px] bg-[#D68B0E] text-white text-[13.5px] font-semibold flex items-center justify-center gap-1.5 px-3 disabled:opacity-45"
              >
                <span className="material-symbols-outlined text-[18px]">check</span>
                <span>{busy ? "Processing..." : "Accept This Quote"}</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* RFQ Picker Bottom Sheet Modal */}
      {rfqPickerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Select Buyer Request"
          className="fixed inset-0 z-[70] bg-[#17181C]/50 flex items-end justify-center"
          onClick={() => setRfqPickerOpen(false)}
        >
          <div
            className="w-full max-w-[516px] bg-white rounded-t-[24px] px-[18px] pt-3 pb-6 max-h-[78dvh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-[43px] h-[5px] rounded-full bg-[#E9DCCB] mx-auto mb-3.5" />
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-[17px] font-extrabold text-[#17181C]">Select Buyer Request</h3>
              <button
                type="button"
                onClick={() => setRfqPickerOpen(false)}
                aria-label="Close"
                className="w-9 h-9 flex items-center justify-center text-[#5C5852]"
              >
                <span className="material-symbols-outlined text-[22px]">close</span>
              </button>
            </div>
            <div className="overflow-y-auto divide-y divide-[#E9DCCB] max-h-[380px]">
              {rfqs.length === 0 ? (
                <p className="py-4 text-[12px] text-[#5C5852]">No requests available.</p>
              ) : (
                rfqs.map((r) => {
                  const isCurrent = r.id === activeRfqId;
                  return (
                    <button
                      key={r.id}
                      type="button"
                      role="radio"
                      aria-checked={isCurrent}
                      onClick={() => chooseRfq(r)}
                      className="w-full min-h-[58px] py-2 flex items-center justify-between gap-3 text-left"
                    >
                      <div className="flex-1 min-w-0">
                        <p className="text-[13px] font-bold text-[#17181C] truncate">{r.title}</p>
                        <p className="text-[11px] text-[#5C5852] mt-0.5">
                          {r.quotations?.length || 0} quotations · {rfqCode(r.id)}
                        </p>
                      </div>
                      <span
                        className="material-symbols-outlined text-[21px] shrink-0"
                        style={{ color: isCurrent ? "#D68B0E" : "#8F877D" }}
                      >
                        {isCurrent ? "radio_button_checked" : "radio_button_unchecked"}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* Confirm Accept Quote Modal */}
      {confirmOpen && selectedQuote && activeRfq && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Accept supplier quotation?"
          className="fixed inset-0 z-[75] bg-[#17181C]/50 flex items-center justify-center p-4"
          onClick={() => !busy && setConfirmOpen(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-[#E9DCCB] bg-white p-5 space-y-3.5 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-[16px] font-extrabold text-[#17181C]">
              Accept supplier quotation?
            </h3>
            <p className="text-[12.5px] text-[#5C5852] leading-relaxed">
              This will issue a Purchase Order to{" "}
              <strong className="text-[#17181C]">
                {selectedQuote.supplier?.name || "the selected supplier"}
              </strong>{" "}
              for{" "}
              <strong className="text-[#17181C]">
                {selectedQuote.rfqTitle || activeRfq.title}
              </strong>
              . Other supplier RFQs in this cart submission remain separate.
            </p>
            <div className="rounded-xl border border-[#E9DCCB] bg-[#FDFCF8] p-3 flex items-center justify-between text-[12px]">
              <span className="text-[#5C5852]">Contract Total</span>
              <span className="font-extrabold text-[#D68B0E]">
                {formatMoney(selectedQuote.totalAmount, selectedQuote.currency)}
              </span>
            </div>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={busy}
                onClick={() => setConfirmOpen(false)}
                className="rounded-xl border border-[#E9DCCB] px-4 py-2 text-[12.5px] font-bold text-[#17181C]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleAcceptConfirmed()}
                className="rounded-xl bg-[#D68B0E] px-4 py-2 text-[12.5px] font-bold text-white disabled:opacity-50"
              >
                {busy ? "Processing..." : "Accept & Issue PO"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PO Issued Confirmation Modal */}
      {issuedPoNumber && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Purchase Order issued"
          className="fixed inset-0 z-[80] bg-[#17181C]/50 flex items-center justify-center p-4"
          onClick={() => setIssuedPoNumber(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-[#E9DCCB] bg-white p-5 space-y-3.5 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2.5">
              <span
                className="material-symbols-outlined text-[24px] text-[#008F55]"
                style={{ fontVariationSettings: "'FILL' 1" }}
              >
                check_circle
              </span>
              <h3 className="text-[16px] font-extrabold text-[#17181C]">
                Purchase Order issued
              </h3>
            </div>
            <p className="text-[12.5px] text-[#5C5852] leading-relaxed">
              PO <strong className="text-[#17181C]">{issuedPoNumber}</strong> has been issued and
              sent to the supplier.
            </p>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setIssuedPoNumber(null);
                  void loadOffers(true);
                }}
                className="rounded-xl border border-[#E9DCCB] px-4 py-2 text-[12.5px] font-bold text-[#17181C]"
              >
                Done
              </button>
              <button
                type="button"
                onClick={() => {
                  setIssuedPoNumber(null);
                  router.push("/orders");
                }}
                className="rounded-xl bg-[#D68B0E] px-4 py-2 text-[12.5px] font-bold text-white"
              >
                View My Orders
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
