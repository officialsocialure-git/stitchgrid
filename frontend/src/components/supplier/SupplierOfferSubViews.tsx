"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/services/api";
import { SupplierConstantMobileHeader } from "./SupplierConstantMobileHeader";
import {
  buildQuoteTimeline,
  formatOfferDate,
  formatOfferMoney,
  formatRfqCode,
  parseProductDetails,
  parseRfqDescription,
  parseSpecificationText,
  resolveOfferImageUrl,
  savePreRevisionSnapshot,
  SupplierQuote,
  SupplierRfq,
} from "./supplierOffersTypes";

function SubViewTopBar({
  title,
  unreadCount,
  onBack,
  onOpenNotifications,
}: {
  title: string;
  unreadCount: number;
  onBack: () => void;
  onOpenNotifications: () => void;
}) {
  return (
    <div className="sticky top-0 z-30 bg-white">
      <SupplierConstantMobileHeader
        unreadCount={unreadCount}
        onOpenNotifications={onOpenNotifications}
      />
      <div className="flex items-center gap-2 border-b border-[#E9DCCB]/80 bg-white px-4 py-2.5">
        <button
          type="button"
          onClick={onBack}
          aria-label={`Back from ${title}`}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[#17181C] active:bg-[#FDF6EA]"
        >
          <svg viewBox="0 0 24 24" className="h-[20px] w-[20px]" fill="none" aria-hidden="true">
            <path
              d="M20 11H7.83L13.42 5.41L12 4L4 12L12 20L13.41 18.59L7.83 13H20V11Z"
              fill="#17181C"
            />
          </svg>
        </button>
        <h1 className="truncate text-[16px] font-semibold text-[#17181C]">{title}</h1>
      </div>
    </div>
  );
}

function SharedRfqSummaryCard({
  rfq,
  quote,
  badgeLabel,
  badgeTone,
}: {
  rfq: SupplierRfq;
  quote: SupplierQuote | null;
  badgeLabel: string;
  badgeTone: "green" | "red" | "gold";
}) {
  const image = resolveOfferImageUrl(rfq.sampleImageUrl);
  const qty = Number(
    rfq.targetQuantity || rfq.items?.reduce((sum, item) => sum + Number(item.quantity || 0), 0) || 0
  );
  const unit = rfq.items?.[0]?.unit || "piece";
  const badgeCls =
    badgeTone === "green"
      ? "bg-[#E8F6EF] text-[#008F55]"
      : badgeTone === "red"
        ? "bg-[#FDE6E6] text-[#C52222]"
        : "bg-[#F8E0C8] text-[#A85A00]";

  return (
    <div className="flex items-center gap-3 rounded-[18px] border border-[#E9DCCB] bg-white p-3 shadow-[0_2px_8px_rgba(23,24,28,0.03)]">
      <div className="flex h-[96px] w-[90px] shrink-0 items-center justify-center overflow-hidden rounded-[14px] border border-[#E9DCCB] bg-[#FDFCF8] p-1">
        {image ? (
          <img src={image} alt={rfq.title} className="h-full w-full object-contain" />
        ) : (
          <svg viewBox="0 0 24 24" className="h-9 w-9" fill="none" aria-hidden="true">
            <path
              d="M16 4H13.5C13.5 4.83 12.83 5.5 12 5.5C11.17 5.5 10.5 4.83 10.5 4H8L2 7L3.5 11L6 9.5V20H18V9.5L20.5 11L22 7L16 4Z"
              fill="#D68B0E"
            />
          </svg>
        )}
      </div>
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex items-center justify-between gap-2">
          <span className="truncate text-[13px] font-extrabold text-[#D68B0E]">
            {formatRfqCode(rfq.id)}
          </span>
          <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10.5px] font-bold ${badgeCls}`}>
            {badgeLabel}
          </span>
        </div>
        <h2 className="line-clamp-2 text-[15px] font-extrabold leading-snug text-[#17181C]">
          {rfq.title || quote?.items?.[0]?.description || "Apparel RFQ"}
        </h2>
        <div className="flex items-center gap-1 text-[12px] text-[#5C5852]">
          <span>
            Buyer: <strong className="font-bold text-[#17181C]">{rfq.buyer?.name || "Buyer"}</strong>
          </span>
          <svg viewBox="0 0 24 24" className="h-[14px] w-[14px] shrink-0" fill="none" aria-hidden="true">
            <path
              d="M23 12L20.56 9.21L20.9 5.52L17.29 4.7L15.4 1.5L12 2.96L8.6 1.5L6.71 4.69L3.1 5.5L3.44 9.2L1 12L3.44 14.79L3.1 18.49L6.71 19.31L8.6 22.5L12 21.03L15.4 22.49L17.29 19.3L20.9 18.48L20.56 14.79L23 12ZM10.09 16.72L6.29 12.91L7.77 11.43L10.09 13.76L15.94 7.89L17.42 9.37L10.09 16.72Z"
              fill="#D68B0E"
            />
          </svg>
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#3F3D39]">
          <span className="inline-flex items-center gap-1">
            <svg viewBox="0 0 24 24" className="h-[13px] w-[13px] text-[#5C5852]" fill="none" aria-hidden="true">
              <path
                d="M12 2L20.5 6.9V17.1L12 22L3.5 17.1V6.9L12 2ZM12 4.3L5.6 8L12 11.7L18.4 8L12 4.3ZM5.5 10.2V15.9L11 19.1V13.4L5.5 10.2ZM13 19.1L18.5 15.9V10.2L13 13.4V19.1Z"
                fill="currentColor"
              />
            </svg>
            Qty:{" "}
            <strong className="font-bold text-[#17181C]">
              {qty.toLocaleString("en-IN")} {unit}
            </strong>
          </span>
          <span className="inline-flex items-center gap-1">
            <svg viewBox="0 0 24 24" className="h-[13px] w-[13px] text-[#5C5852]" fill="none" aria-hidden="true">
              <path
                d="M19 4H18V2H16V4H8V2H6V4H5C3.89 4 3 4.9 3 6V20C3 21.1 3.89 22 5 22H19C20.1 22 21 21.1 21 20V6C21 4.9 20.1 4 19 4ZM19 20H5V10H19V20ZM19 8H5V6H19V8Z"
                fill="currentColor"
              />
            </svg>
            Delivery: <strong className="font-bold text-[#17181C]">{formatOfferDate(rfq.targetDate)}</strong>
          </span>
        </div>
      </div>
    </div>
  );
}

async function navigateToBuyerChat(
  router: ReturnType<typeof useRouter>,
  buyerOrgId: string | undefined,
  orgId: string
) {
  try {
    const conversations = await api.get<{ id: string; buyerOrgId: string; supplierOrgId: string }[]>(
      "/conversations"
    );
    const match = (Array.isArray(conversations) ? conversations : []).find(
      (c) => c.buyerOrgId === buyerOrgId && c.supplierOrgId === orgId
    );
    router.push(match ? `/messages?conversationId=${encodeURIComponent(match.id)}` : "/messages");
  } catch {
    router.push("/messages");
  }
}

/* -------------------------------------------------------------------------- */
/* Screen 2: RFQ Details                                                      */
/* -------------------------------------------------------------------------- */
export function SupplierRfqDetailsView({
  rfq,
  quote,
  orgId,
  unreadCount,
  hasRevisions,
  onBack,
  onOpenRevise,
  onOpenRevisedDetails,
  onOpenNotifications,
}: {
  rfq: SupplierRfq;
  quote: SupplierQuote | null;
  orgId: string;
  unreadCount: number;
  hasRevisions: boolean;
  onBack: () => void;
  onOpenRevise: () => void;
  onOpenRevisedDetails: () => void;
  onOpenNotifications: () => void;
}) {
  const router = useRouter();
  const [openingChat, setOpeningChat] = useState(false);

  const qty = Number(
    rfq.targetQuantity || rfq.items?.reduce((sum, item) => sum + Number(item.quantity || 0), 0) || 0
  );
  const unitPrice = Number(quote?.items?.[0]?.unitPrice || (qty ? Number(quote?.totalAmount || 0) / qty : 0));
  const isExpired =
    !!quote?.validityUntil &&
    new Date(quote.validityUntil).getTime() < Date.now() &&
    quote.status !== "ACCEPTED";
  const statusLabel =
    quote?.status === "ACCEPTED"
      ? "Awarded to You"
      : quote?.status === "REJECTED"
        ? "Not Selected"
        : quote?.status === "WITHDRAWN"
          ? "Withdrawn"
          : isExpired
            ? "Expired"
            : quote?.status === "REVISED"
              ? "Revised"
              : "Pending";
  const badgeTone =
    quote?.status === "ACCEPTED" ? "green" : quote?.status === "REJECTED" ? "red" : "gold";
  const canRevise =
    !!quote &&
    rfq.status === "OPEN" &&
    quote.status !== "ACCEPTED" &&
    quote.status !== "REJECTED" &&
    quote.status !== "WITHDRAWN" &&
    !isExpired;

  const specifications = (rfq.items || []).map((item) => ({
    name: item.name || "Product",
    details: parseSpecificationText([item.specifications, item.description].filter(Boolean).join("\n")),
  }));

  const image = resolveOfferImageUrl(rfq.sampleImageUrl);

  return (
    <div className="fixed inset-0 z-[55] flex flex-col bg-[#FDFCF8] md:hidden">
      <SubViewTopBar
        title="RFQ Details"
        unreadCount={unreadCount}
        onBack={onBack}
        onOpenNotifications={onOpenNotifications}
      />

      <div className="flex-1 overflow-y-auto px-3.5 py-3.5 pb-24 space-y-3">
        <SharedRfqSummaryCard
          rfq={rfq}
          quote={quote}
          badgeLabel={statusLabel}
          badgeTone={badgeTone}
        />

        {hasRevisions && (
          <button
            type="button"
            onClick={onOpenRevisedDetails}
            className="flex w-full items-center justify-between rounded-[14px] border border-[#F8E0C8] bg-[#FDF6EA] px-3.5 py-2.5 text-[12.5px] font-bold text-[#D68B0E]"
          >
            <span className="inline-flex items-center gap-2">
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" aria-hidden="true">
                <path
                  d="M13 3C8.03 3 4 7.03 4 12H1L4.89 15.89L4.96 16.03L9 12H6C6 8.13 9.13 5 13 5C16.87 5 20 8.13 20 12C20 15.87 16.87 19 13 19C11.07 19 9.32 18.21 8.06 16.94L6.64 18.36C8.27 19.99 10.51 21 13 21C17.97 21 22 16.97 22 12C22 7.03 17.97 3 13 3ZM12 8V13L16.28 15.54L17 14.33L13.5 12.25V8H12Z"
                  fill="#D68B0E"
                />
              </svg>
              View Quote History &amp; Revision Details
            </span>
            <span>→</span>
          </button>
        )}

        {/* Quote Summary Card */}
        <div className="overflow-hidden rounded-[18px] border border-[#F8E0C8] bg-white shadow-[0_2px_6px_rgba(23,24,28,0.03)]">
          <div className="flex items-center gap-2 border-b border-[#F8E0C8] bg-[#FDF6EA] px-3.5 py-2.5">
            <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" aria-hidden="true">
              <path
                d="M19 3H14.82C14.4 1.84 13.3 1 12 1C10.7 1 9.6 1.84 9.18 3H5C3.9 3 3 3.9 3 5V19C3 20.1 3.9 21 5 21H19C20.1 21 21 20.1 21 19V5C21 3.9 20.1 3 19 3ZM12 3C12.55 3 13 3.45 13 4C13 4.55 12.55 5 12 5C11.45 5 11 4.55 11 4C11 3.45 11.45 3 12 3ZM19 19H5V5H7V7H17V5H19V19ZM7 11H17V13H7V11ZM7 15H14V17H7V15Z"
                fill="#D68B0E"
              />
            </svg>
            <h3 className="text-[15px] font-extrabold text-[#17181C]">Quote Summary</h3>
          </div>
          <div className="flex items-center justify-between gap-2 p-3.5">
            <div className="flex flex-1 items-center gap-2.5 min-w-0">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#FDF6EA] text-[#D68B0E] text-[18px] font-extrabold">
                ₹
              </div>
              <div className="min-w-0">
                <p className="truncate text-[16px] font-extrabold text-[#D68B0E]">
                  {quote ? formatOfferMoney(unitPrice, quote.currency) : formatOfferMoney(rfq.targetPrice)}
                </p>
                <p className="text-[11px] text-[#5C5852]">
                  {quote ? "Your Quoted Price" : "Buyer Target Price"}
                </p>
              </div>
            </div>
            <div className="h-10 w-[1px] shrink-0 bg-[#E9DCCB]" />
            <div className="flex flex-1 items-center gap-2.5 min-w-0 pl-1">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#FDF6EA] text-[#D68B0E]">
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" aria-hidden="true">
                  <path
                    d="M12 3C7.58 3 4 4.79 4 7V17C4 19.21 7.58 21 12 21C16.42 21 20 19.21 20 17V7C20 4.79 16.42 3 12 3ZM18 17C18 17.5 15.87 19 12 19C8.13 19 6 17.5 6 17V14.77C7.61 15.55 9.72 16 12 16C14.28 16 16.39 15.55 18 14.77V17ZM18 12.45C16.7 13.4 14.42 14 12 14C9.58 14 7.3 13.4 6 12.45V9.64C7.47 10.47 9.61 11 12 11C14.39 11 16.53 10.47 18 9.64V12.45ZM12 9C8.13 9 6 7.5 6 7C6 6.5 8.13 5 12 5C15.87 5 18 6.5 18 7C18 7.5 15.87 9 12 9Z"
                    fill="#D68B0E"
                  />
                </svg>
              </div>
              <div className="min-w-0">
                <p className="truncate text-[16px] font-extrabold text-[#D68B0E]">
                  {quote
                    ? formatOfferMoney(quote.totalAmount, quote.currency)
                    : formatOfferMoney(Number(rfq.targetPrice || 0) * qty)}
                </p>
                <p className="text-[11px] text-[#5C5852]">
                  {quote ? "Your Total Quote" : "Total (Estimated)"}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* RFQ Description Card */}
        {!!rfq.description && (
          <div className="rounded-[18px] border border-[#E9DCCB] bg-white p-3.5 space-y-2.5">
            <div className="flex items-center gap-2">
              <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" aria-hidden="true">
                <path
                  d="M14 2H6C4.9 2 4 2.9 4 4V20C4 21.1 4.9 22 6 22H18C19.1 22 20 21.1 20 20V8L14 2ZM18 20H6V4H13V9H18V20ZM8 12H16V14H8V12ZM8 16H14V18H8V16Z"
                  fill="#D68B0E"
                />
              </svg>
              <h3 className="text-[15px] font-extrabold text-[#17181C]">RFQ Description</h3>
            </div>
            <div className="space-y-2">
              {parseRfqDescription(rfq.description).map((row, idx) => (
                <div
                  key={`${row.label}-${idx}`}
                  className="flex items-start gap-2.5 rounded-[12px] border border-[#F3EADB] bg-[#FDFCF8] p-2.5"
                >
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-[#F8E0C8]/70 text-[#D68B0E]">
                    {/payment/i.test(row.label) ? (
                      <svg viewBox="0 0 24 24" className="h-[17px] w-[17px]" fill="none" aria-hidden="true">
                        <path
                          d="M20 4H4C2.89 4 2.01 4.89 2.01 6L2 18C2 19.11 2.89 20 4 20H20C21.11 20 22 19.11 22 18V6C22 4.89 21.11 4 20 4ZM20 18H4V12H20V18ZM20 8H4V6H20V8Z"
                          fill="currentColor"
                        />
                      </svg>
                    ) : /contact|phone/i.test(row.label) ? (
                      <svg viewBox="0 0 24 24" className="h-[17px] w-[17px]" fill="none" aria-hidden="true">
                        <path
                          d="M12 12C14.21 12 16 10.21 16 8C16 5.79 14.21 4 12 4C9.79 4 8 5.79 8 8C8 10.21 9.79 12 12 12ZM12 14C9.33 14 4 15.34 4 18V20H20V18C20 15.34 14.67 14 12 14Z"
                          fill="currentColor"
                        />
                      </svg>
                    ) : /location|address/i.test(row.label) ? (
                      <svg viewBox="0 0 24 24" className="h-[17px] w-[17px]" fill="none" aria-hidden="true">
                        <path
                          d="M12 2C8.13 2 5 5.13 5 9C5 14.25 12 22 12 22C12 22 19 14.25 19 9C19 5.13 15.87 2 12 2ZM12 11.5C10.62 11.5 9.5 10.38 9.5 9C9.5 7.62 10.62 6.5 12 6.5C13.38 6.5 14.5 7.62 14.5 9C14.5 10.38 13.38 11.5 12 11.5Z"
                          fill="currentColor"
                        />
                      </svg>
                    ) : /date/i.test(row.label) ? (
                      <svg viewBox="0 0 24 24" className="h-[17px] w-[17px]" fill="none" aria-hidden="true">
                        <path
                          d="M19 4H18V2H16V4H8V2H6V4H5C3.89 4 3 4.9 3 6V20C3 21.1 3.89 22 5 22H19C20.1 22 21 21.1 21 20V6C21 4.9 20.1 4 19 4ZM19 20H5V10H19V20ZM19 8H5V6H19V8Z"
                          fill="currentColor"
                        />
                      </svg>
                    ) : (
                      <svg viewBox="0 0 24 24" className="h-[17px] w-[17px]" fill="none" aria-hidden="true">
                        <path
                          d="M14 2H6C4.9 2 4 2.9 4 4V20C4 21.1 4.9 22 6 22H18C19.1 22 20 21.1 20 20V8L14 2ZM18 20H6V4H13V9H18V20ZM8 12H16V14H8V12ZM8 16H14V18H8V16Z"
                          fill="currentColor"
                        />
                      </svg>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[10.5px] font-bold uppercase tracking-wide text-[#5C5852]">
                      {row.label}
                    </p>
                    <p className="mt-0.5 break-words text-[13px] font-semibold text-[#17181C]">
                      {row.value}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Product Specifications Card */}
        <div className="rounded-[18px] border border-[#E9DCCB] bg-white p-3.5 space-y-2">
          <div className="flex items-center gap-2 pb-1">
            <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" aria-hidden="true">
              <path
                d="M12 2L20.5 6.9V17.1L12 22L3.5 17.1V6.9L12 2ZM12 4.3L5.6 8L12 11.7L18.4 8L12 4.3ZM5.5 10.2V15.9L11 19.1V13.4L5.5 10.2ZM13 19.1L18.5 15.9V10.2L13 13.4V19.1Z"
                fill="#D68B0E"
              />
            </svg>
            <h3 className="text-[15px] font-extrabold text-[#17181C]">Product Specifications</h3>
          </div>

          <div className="divide-y divide-[#F3EADB] text-[12.5px]">
            <div className="flex items-start justify-between gap-3 py-2">
              <span className="text-[#5C5852]">Product Type</span>
              <span className="max-w-[58%] text-right font-bold text-[#17181C]">
                {rfq.garmentType || rfq.items?.[0]?.name || rfq.title}
              </span>
            </div>
            <div className="flex items-start justify-between gap-3 py-2">
              <span className="text-[#5C5852]">Fabric</span>
              <span className="max-w-[58%] text-right font-bold text-[#17181C]">
                {rfq.fabricSpec || "Not specified"}
              </span>
            </div>
            <div className="flex items-start justify-between gap-3 py-2">
              <span className="text-[#5C5852]">Quantity</span>
              <span className="max-w-[58%] text-right font-bold text-[#17181C]">
                {qty.toLocaleString("en-IN")} {rfq.items?.[0]?.unit || "piece"}
              </span>
            </div>
          </div>

          {specifications.map((group, idx) => (
            <div key={`${group.name}-${idx}`} className="rounded-[12px] border border-[#F3EADB] bg-[#FDFCF8] p-2.5 space-y-1.5">
              <p className="text-[12.5px] font-extrabold text-[#17181C]">{group.name}</p>
              {group.details.length > 0 ? (
                group.details.map((d, di) => (
                  <div key={`${d.label}-${di}`}>
                    <p className="text-[10px] font-bold uppercase tracking-wide text-[#5C5852]">{d.label}</p>
                    <p className="whitespace-pre-line text-[12px] font-semibold text-[#17181C]">{d.value}</p>
                  </div>
                ))
              ) : (
                <p className="text-[12px] text-[#5C5852]">Standard specifications</p>
              )}
            </div>
          ))}
        </div>

        {/* Reference Images */}
        <div className="rounded-[18px] border border-[#E9DCCB] bg-white p-3.5 space-y-2.5">
          <h3 className="text-[15px] font-extrabold text-[#17181C]">Reference Images (Buyer Sample)</h3>
          {image ? (
            <img
              src={image}
              alt="Buyer reference"
              className="h-44 w-full rounded-[12px] bg-[#FDFCF8] object-contain border border-[#E9DCCB]"
            />
          ) : (
            <p className="py-5 text-center text-[12.5px] text-[#5C5852]">
              Buyer has not uploaded a sample image.
            </p>
          )}
        </div>

        {/* Submitted Quotation Summary */}
        {quote && (
          <div className="rounded-[18px] border border-[#E9DCCB] bg-white p-3.5 space-y-1.5">
            <h3 className="text-[15px] font-extrabold text-[#17181C] pb-1">Your Submitted Quotation</h3>
            <div className="divide-y divide-[#F3EADB] text-[12.5px]">
              <div className="flex justify-between py-2">
                <span className="text-[#5C5852]">Bulk Production</span>
                <strong className="text-[#17181C]">{quote.leadTimeDays || "—"} Days</strong>
              </div>
              <div className="flex justify-between py-2">
                <span className="text-[#5C5852]">Pre-Prod Sample</span>
                <strong className="text-[#17181C]">{quote.sampleLeadDays || 7} Days</strong>
              </div>
              <div className="flex justify-between gap-4 py-2">
                <span className="text-[#5C5852]">Payment Terms</span>
                <strong className="text-right text-[#17181C]">{quote.terms || "Not specified"}</strong>
              </div>
              <div className="flex justify-between py-2">
                <span className="text-[#5C5852]">Minimum Order</span>
                <strong className="text-[#17181C]">
                  {quote.moq ? `${Number(quote.moq).toLocaleString("en-IN")} pcs` : "Not specified"}
                </strong>
              </div>
              <div className="flex justify-between py-2">
                <span className="text-[#5C5852]">Sample Cost</span>
                <strong className="text-[#17181C]">{formatOfferMoney(quote.sampleCost, quote.currency)}</strong>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Sticky Footer */}
      <div className="flex items-center gap-2.5 border-t border-[#E9DCCB] bg-white px-3.5 py-3 pb-[max(12px,env(safe-area-inset-bottom))]">
        {quote?.status === "ACCEPTED" ? (
          <button
            type="button"
            onClick={() => router.push("/orders")}
            className="flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-full bg-[#D68B0E] text-[13.5px] font-extrabold text-white active:opacity-85"
          >
            <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" aria-hidden="true">
              <path
                d="M12 2L20.5 6.9V17.1L12 22L3.5 17.1V6.9L12 2ZM12 4.3L5.6 8L12 11.7L18.4 8L12 4.3ZM5.5 10.2V15.9L11 19.1V13.4L5.5 10.2ZM13 19.1L18.5 15.9V10.2L13 13.4V19.1Z"
                fill="#FFFFFF"
              />
            </svg>
            Go to Orders
          </button>
        ) : canRevise ? (
          <button
            type="button"
            onClick={onOpenRevise}
            className="flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-full border-[1.5px] border-[#D68B0E] bg-white text-[13.5px] font-extrabold text-[#D68B0E] active:bg-[#FDF6EA]"
          >
            <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" aria-hidden="true">
              <path d="M2.01 21L23 12L2.01 3L2 10L17 12L2 14L2.01 21Z" fill="#D68B0E" />
            </svg>
            Revise Quote
          </button>
        ) : (
          <button
            type="button"
            onClick={onBack}
            className="flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-full border-[1.5px] border-[#D68B0E] bg-white text-[13.5px] font-extrabold text-[#D68B0E]"
          >
            Back to My Offers
          </button>
        )}

        <button
          type="button"
          disabled={openingChat}
          onClick={() => {
            setOpeningChat(true);
            void navigateToBuyerChat(router, rfq.buyerOrgId, orgId).finally(() => setOpeningChat(false));
          }}
          className="flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-full bg-[#D68B0E] text-[13.5px] font-extrabold text-white active:opacity-85 disabled:opacity-70"
        >
          <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" aria-hidden="true">
            <path
              d="M20 2H4C2.9 2 2 2.9 2 4V22L6 18H20C21.1 18 22 17.1 22 16V4C22 2.9 21.1 2 20 2ZM18 14H6V12H18V14ZM18 11H6V9H18V11ZM18 8H6V6H18V8Z"
              fill="#FFFFFF"
            />
          </svg>
          {openingChat ? "Opening..." : "Chat with Buyer"}
        </button>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Screen 3: Revised Quote Details                                            */
/* -------------------------------------------------------------------------- */
export function SupplierRevisedQuoteView({
  rfq,
  quote,
  orgId,
  unreadCount,
  onBack,
  onReviseAgain,
  onViewRfqSpecs,
  onOpenNotifications,
}: {
  rfq: SupplierRfq;
  quote: SupplierQuote;
  orgId: string;
  unreadCount: number;
  onBack: () => void;
  onReviseAgain: () => void;
  onViewRfqSpecs: () => void;
  onOpenNotifications: () => void;
}) {
  const router = useRouter();
  const [openingChat, setOpeningChat] = useState(false);

  const qty = Number(
    rfq.targetQuantity || rfq.items?.reduce((sum, item) => sum + Number(item.quantity || 0), 0) || 0
  );
  const unitPrice = Number(quote.items?.[0]?.unitPrice || (qty ? Number(quote.totalAmount) / qty : 0));
  const timeline = useMemo(() => buildQuoteTimeline(orgId, quote, qty), [orgId, quote, qty]);

  const isExpired =
    !!quote.validityUntil &&
    new Date(quote.validityUntil).getTime() < Date.now() &&
    quote.status !== "ACCEPTED";
  const badgeLabel =
    quote.status === "ACCEPTED"
      ? "Accepted"
      : quote.status === "REJECTED"
        ? "Rejected"
        : isExpired
          ? "Expired"
          : "Pending";
  const badgeTone =
    quote.status === "ACCEPTED" ? "green" : quote.status === "REJECTED" ? "red" : "gold";
  const canRevise =
    rfq.status === "OPEN" &&
    quote.status !== "ACCEPTED" &&
    quote.status !== "REJECTED" &&
    quote.status !== "WITHDRAWN" &&
    !isExpired;

  return (
    <div className="fixed inset-0 z-[55] flex flex-col bg-[#FDFCF8] md:hidden">
      <SubViewTopBar
        title="Revised Quote Details"
        unreadCount={unreadCount}
        onBack={onBack}
        onOpenNotifications={onOpenNotifications}
      />

      <div className="flex-1 overflow-y-auto px-3.5 py-3.5 pb-24 space-y-3">
        <SharedRfqSummaryCard
          rfq={rfq}
          quote={quote}
          badgeLabel={badgeLabel}
          badgeTone={badgeTone}
        />

        {/* Quote History Timeline Card */}
        <div className="overflow-hidden rounded-[18px] border border-[#E9DCCB] bg-white shadow-[0_2px_6px_rgba(23,24,28,0.03)]">
          <div className="flex items-center justify-between gap-2 border-b border-[#F8E0C8] bg-[#FDF6EA] px-3.5 py-2.5">
            <div className="flex items-center gap-2">
              <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" aria-hidden="true">
                <path
                  d="M19 3H14.82C14.4 1.84 13.3 1 12 1C10.7 1 9.6 1.84 9.18 3H5C3.9 3 3 3.9 3 5V19C3 20.1 3.9 21 5 21H19C20.1 21 21 20.1 21 19V5C21 3.9 20.1 3 19 3ZM12 3C12.55 3 13 3.45 13 4C13 4.55 12.55 5 12 5C11.45 5 11 4.55 11 4C11 3.45 11.45 3 12 3ZM19 19H5V5H7V7H17V5H19V19ZM7 11H17V13H7V11ZM7 15H14V17H7V15Z"
                  fill="#D68B0E"
                />
              </svg>
              <h3 className="text-[15px] font-extrabold text-[#17181C]">Quote History</h3>
            </div>
            <button
              type="button"
              onClick={onViewRfqSpecs}
              className="text-[11.5px] font-bold text-[#D68B0E] underline"
            >
              View RFQ Specs
            </button>
          </div>

          <div className="p-3.5 space-y-2.5">
            {timeline.map((entry, idx) => {
              const isLast = idx === timeline.length - 1;
              return (
                <div key={`${entry.revision}-${idx}`} className="flex items-stretch gap-3">
                  {/* Vertical rail + circle */}
                  <div className="flex flex-col items-center pt-2">
                    <span
                      className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-2 ${
                        entry.isCurrent
                          ? "border-[#D68B0E] bg-[#FDF6EA]"
                          : "border-[#D68B0E]/60 bg-white"
                      }`}
                    >
                      <span
                        className={`h-2 w-2 rounded-full ${
                          entry.isCurrent ? "bg-[#D68B0E]" : "bg-[#D68B0E]/45"
                        }`}
                      />
                    </span>
                    {!isLast && <span className="mt-1 w-[1.5px] flex-1 bg-[#E9DCCB]" />}
                  </div>

                  {/* Entry Box */}
                  <div
                    className={`flex flex-1 items-center justify-between gap-2 rounded-[12px] p-2.5 ${
                      entry.isCurrent
                        ? "border border-[#F8E0C8] bg-[#FDF6EA]"
                        : "border border-[#F3EADB] bg-[#FDFCF8]"
                    }`}
                  >
                    <div className="min-w-0">
                      <p
                        className={`text-[13px] font-bold ${
                          entry.isCurrent ? "text-[#A85A00]" : "text-[#17181C]"
                        }`}
                      >
                        {entry.label}
                      </p>
                      <p className="mt-0.5 text-[12px] font-extrabold text-[#17181C]">
                        {formatOfferMoney(entry.unitPrice, quote.currency)} / pc{" "}
                        <span className="font-semibold text-[#5C5852]">|</span> Total:{" "}
                        {formatOfferMoney(entry.totalAmount, quote.currency)}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full border border-[#E9DCCB] bg-white px-2 py-0.5 text-[10.5px] font-semibold text-[#5C5852]">
                      {formatOfferDate(entry.date)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Your Revised Quotation Card */}
        <div className="rounded-[18px] border border-[#E9DCCB] bg-white p-3.5 space-y-2 shadow-[0_2px_6px_rgba(23,24,28,0.03)]">
          <div className="flex items-center gap-2 pb-1">
            <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" aria-hidden="true">
              <path
                d="M12 2L20.5 6.9V17.1L12 22L3.5 17.1V6.9L12 2ZM12 4.3L5.6 8L12 11.7L18.4 8L12 4.3ZM5.5 10.2V15.9L11 19.1V13.4L5.5 10.2ZM13 19.1L18.5 15.9V10.2L13 13.4V19.1Z"
                fill="#D68B0E"
              />
            </svg>
            <h3 className="text-[15px] font-extrabold text-[#17181C]">Your Revised Quotation</h3>
          </div>

          <div className="divide-y divide-[#F3EADB] text-[12.5px]">
            <div className="flex justify-between py-2">
              <span className="text-[#5C5852]">Revised Price (per piece)</span>
              <strong className="font-extrabold text-[#17181C]">
                {formatOfferMoney(unitPrice, quote.currency)}
              </strong>
            </div>
            <div className="flex justify-between py-2">
              <span className="text-[#5C5852]">Total Quote</span>
              <strong className="font-extrabold text-[#17181C]">
                {formatOfferMoney(quote.totalAmount, quote.currency)}
              </strong>
            </div>
            <div className="flex justify-between py-2">
              <span className="text-[#5C5852]">Bulk Production</span>
              <strong className="font-bold text-[#17181C]">{quote.leadTimeDays || "—"} Days</strong>
            </div>
            <div className="flex justify-between py-2">
              <span className="text-[#5C5852]">Pre-Prod Sample</span>
              <strong className="font-bold text-[#17181C]">{quote.sampleLeadDays || 7} Days</strong>
            </div>
            <div className="flex justify-between gap-4 py-2">
              <span className="text-[#5C5852]">Payment Terms</span>
              <strong className="text-right font-bold text-[#17181C]">
                {quote.terms || "Not specified"}
              </strong>
            </div>
            <div className="flex justify-between py-2">
              <span className="text-[#5C5852]">Minimum Order</span>
              <strong className="font-bold text-[#17181C]">
                {quote.moq ? `${Number(quote.moq).toLocaleString("en-IN")} pcs` : `${qty} pcs`}
              </strong>
            </div>
            <div className="flex justify-between py-2">
              <span className="text-[#5C5852]">Sample Cost</span>
              <strong className="font-bold text-[#17181C]">
                {formatOfferMoney(quote.sampleCost, quote.currency)}
              </strong>
            </div>
          </div>
        </div>

        {/* Revision Note Card */}
        <div className="rounded-[16px] border border-[#F8E0C8] bg-[#FDF6EA] p-3.5 space-y-1.5">
          <div className="flex items-center gap-2">
            <svg viewBox="0 0 24 24" className="h-[17px] w-[17px]" fill="none" aria-hidden="true">
              <path
                d="M19 3H14.82C14.4 1.84 13.3 1 12 1C10.7 1 9.6 1.84 9.18 3H5C3.9 3 3 3.9 3 5V19C3 20.1 3.9 21 5 21H19C20.1 21 21 20.1 21 19V5C21 3.9 20.1 3 19 3ZM12 3C12.55 3 13 3.45 13 4C13 4.55 12.55 5 12 5C11.45 5 11 4.55 11 4C11 3.45 11.45 3 12 3ZM17 17H7V15H17V17ZM17 13H7V11H17V13ZM17 9H7V7H17V9Z"
                fill="#D68B0E"
              />
            </svg>
            <h3 className="text-[14px] font-extrabold text-[#17181C]">Revision Note</h3>
          </div>
          <p className="text-[12.5px] leading-[18px] text-[#3F3D39]">
            {quote.terms?.trim() ||
              `Revised price to ${formatOfferMoney(unitPrice, quote.currency)} per piece (${formatOfferMoney(quote.totalAmount, quote.currency)} total).`}
          </p>
        </div>
      </div>

      {/* Sticky Footer */}
      <div className="flex items-center gap-2.5 border-t border-[#E9DCCB] bg-white px-3.5 py-3 pb-[max(12px,env(safe-area-inset-bottom))]">
        {canRevise ? (
          <button
            type="button"
            onClick={onReviseAgain}
            className="flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-full bg-[#D68B0E] text-[13.5px] font-extrabold text-white active:opacity-85"
          >
            <svg viewBox="0 0 24 24" className="h-[17px] w-[17px]" fill="none" aria-hidden="true">
              <path
                d="M14.06 9.02L14.98 9.94L5.92 19H5V18.08L14.06 9.02ZM17.66 3C17.41 3 17.15 3.1 16.96 3.29L15.13 5.12L18.88 8.87L20.71 7.04C21.1 6.65 21.1 6.02 20.71 5.63L18.37 3.29C18.17 3.09 17.92 3 17.66 3ZM14.06 6.19L3 17.25V21H6.75L17.81 9.94L14.06 6.19Z"
                fill="#FFFFFF"
              />
            </svg>
            Revise Again
          </button>
        ) : (
          <button
            type="button"
            onClick={onBack}
            className="flex min-h-[48px] flex-1 items-center justify-center rounded-full border-[1.5px] border-[#D68B0E] bg-white text-[13.5px] font-extrabold text-[#D68B0E]"
          >
            Back to My Offers
          </button>
        )}

        <button
          type="button"
          disabled={openingChat}
          onClick={() => {
            setOpeningChat(true);
            void navigateToBuyerChat(router, rfq.buyerOrgId, orgId).finally(() => setOpeningChat(false));
          }}
          className="flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-full bg-[#D68B0E] text-[13.5px] font-extrabold text-white active:opacity-85 disabled:opacity-70"
        >
          <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" aria-hidden="true">
            <path
              d="M20 2H4C2.9 2 2 2.9 2 4V22L6 18H20C21.1 18 22 17.1 22 16V4C22 2.9 21.1 2 20 2ZM18 14H6V12H18V14ZM18 11H6V9H18V11ZM18 8H6V6H18V8Z"
              fill="#FFFFFF"
            />
          </svg>
          {openingChat ? "Opening..." : "Chat with Buyer"}
        </button>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Screen 4: Revise Your Quote Form                                           */
/* -------------------------------------------------------------------------- */
export function SupplierReviseQuoteFormView({
  rfq,
  quote,
  orgId,
  unreadCount,
  onBack,
  onBackToPrevious,
  previousLabel,
  onSubmitted,
  onOpenNotifications,
}: {
  rfq: SupplierRfq;
  quote: SupplierQuote;
  orgId: string;
  unreadCount: number;
  onBack: () => void;
  onBackToPrevious: () => void;
  previousLabel: string;
  onSubmitted: (updatedQuote: SupplierQuote) => void;
  onOpenNotifications: () => void;
}) {
  const sourceLines = rfq.items?.length
    ? rfq.items
    : [
        {
          id: undefined,
          name: rfq.title || "Garment Lot",
          quantity: rfq.targetQuantity || 1,
          unit: "pieces",
        },
      ];

  const [singlePrice, setSinglePrice] = useState(
    String(quote.items?.[0]?.unitPrice ?? rfq.targetPrice ?? 180)
  );
  const [linePrices, setLinePrices] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      sourceLines.map((line, idx) => {
        const key = line.id || `line-${idx}`;
        const existingItem =
          quote.items?.find((q) => q.rfqItemId === line.id) || quote.items?.[idx];
        return [key, String(existingItem?.unitPrice ?? rfq.targetPrice ?? 180)];
      })
    )
  );
  const [deliveryDays, setDeliveryDays] = useState(String(quote.leadTimeDays || 21));
  const [sampleCost, setSampleCost] = useState(String(quote.sampleCost ?? 0));
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const totalAmount = useMemo(() => {
    return sourceLines.reduce((sum, line, idx) => {
      const key = line.id || `line-${idx}`;
      const unitVal = Number(linePrices[key] ?? singlePrice ?? 0);
      const lineQty = Math.max(1, Number(line.quantity || rfq.targetQuantity || 1));
      return sum + (Number.isFinite(unitVal) ? unitVal * lineQty : 0);
    }, 0);
  }, [sourceLines, linePrices, singlePrice, rfq.targetQuantity]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    const days = Number(deliveryDays);
    const sample = Number(sampleCost);

    const quoteItems = sourceLines.map((line, idx) => {
      const key = line.id || `line-${idx}`;
      const unitPrice = Number(linePrices[key] ?? singlePrice);
      return {
        rfqItemId: line.id,
        description: line.name || rfq.title || "Product",
        quantity: Math.max(1, Number(line.quantity || rfq.targetQuantity || 1)),
        unitPrice,
      };
    });

    if (
      quoteItems.some((item) => !Number.isFinite(item.unitPrice) || item.unitPrice <= 0) ||
      !Number.isInteger(days) ||
      days <= 0 ||
      !Number.isFinite(sample) ||
      sample < 0
    ) {
      setError("Please enter a valid positive price for every product, delivery time, and sample cost.");
      return;
    }

    const totalQty = quoteItems.reduce((sum, item) => sum + item.quantity, 0);
    savePreRevisionSnapshot(orgId, quote, totalQty);

    const payload = {
      rfqId: rfq.id,
      supplierOrgId: orgId,
      totalAmount: quoteItems.reduce((sum, line) => sum + line.quantity * line.unitPrice, 0),
      currency: quote.currency || "INR",
      leadTimeDays: days,
      sampleCost: sample,
      sampleLeadDays: quote.sampleLeadDays || 7,
      moq: quote.moq || Math.max(...quoteItems.map((l) => l.quantity)),
      terms: note.trim() || quote.terms || undefined,
      items: quoteItems,
    };

    try {
      setSaving(true);
      const updated = await api.put<SupplierQuote>(
        `/quotations/${encodeURIComponent(quote.id)}`,
        payload
      );
      if (typeof window !== "undefined") {
        window.alert("Your revised quotation has been submitted to the buyer.");
      }
      onSubmitted(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to submit revised quotation.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[55] flex flex-col bg-[#FDFCF8] md:hidden">
      <SubViewTopBar
        title="Revise Your Quote"
        unreadCount={unreadCount}
        onBack={onBack}
        onOpenNotifications={onOpenNotifications}
      />

      <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-3.5 py-3.5 pb-10 space-y-3">
        <SharedRfqSummaryCard rfq={rfq} quote={quote} badgeLabel="Pending" badgeTone="gold" />

        <div className="rounded-[18px] border border-[#E9DCCB] bg-white p-4 space-y-3.5 shadow-[0_2px_6px_rgba(23,24,28,0.03)]">
          <h2 className="text-[17px] font-extrabold text-[#17181C]">Revise Your Quote</h2>

          {error && (
            <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-3 text-[12px] font-semibold text-[#B91C1C]">
              {error}
            </div>
          )}

          {sourceLines.map((line, idx) => {
            const key = line.id || `line-${idx}`;
            const details = parseProductDetails(line, rfq);
            const unitLabel = details.unit || "pieces";
            const lineQty = Number(line.quantity || rfq.targetQuantity || 1);

            return (
              <div key={key} className="space-y-2.5">
                <div>
                  <label className="block text-[12px] font-bold text-[#17181C] mb-1.5">
                    {line.name || "Product"} · {lineQty.toLocaleString("en-IN")} {unitLabel} (₹ /{" "}
                    {unitLabel}) <span className="text-[#D92D20]">*</span>
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={linePrices[key] ?? singlePrice}
                    onChange={(e) => {
                      const val = e.target.value;
                      setLinePrices((prev) => ({ ...prev, [key]: val }));
                      if (idx === 0) setSinglePrice(val);
                    }}
                    placeholder="Enter unit price"
                    className="h-11 w-full rounded-[11px] border border-[#E9DCCB] bg-white px-3 text-[15px] font-bold text-[#17181C] outline-none focus:border-[#D68B0E]"
                  />
                </div>

                {/* Product Details Subcard */}
                <div className="rounded-[12px] border border-[#E9DCCB] bg-[#FDFCF8] p-3 space-y-1.5">
                  <div className="flex items-center gap-1.5 pb-0.5">
                    <svg viewBox="0 0 24 24" className="h-[17px] w-[17px]" fill="none" aria-hidden="true">
                      <path
                        d="M12 2L20.5 6.9V17.1L12 22L3.5 17.1V6.9L12 2ZM12 4.3L5.6 8L12 11.7L18.4 8L12 4.3ZM5.5 10.2V15.9L11 19.1V13.4L5.5 10.2ZM13 19.1L18.5 15.9V10.2L13 13.4V19.1Z"
                        fill="#D68B0E"
                      />
                    </svg>
                    <span className="text-[13px] font-extrabold text-[#17181C]">Product Details</span>
                  </div>
                  {details.category && (
                    <div className="flex justify-between text-[12px]">
                      <span className="text-[#5C5852]">Category</span>
                      <strong className="font-bold text-[#17181C]">{details.category}</strong>
                    </div>
                  )}
                  {details.colour && (
                    <div className="flex justify-between text-[12px]">
                      <span className="text-[#5C5852]">Selected Colour</span>
                      <strong className="font-bold text-[#17181C]">{details.colour}</strong>
                    </div>
                  )}
                  {details.purchaseType && (
                    <div className="flex justify-between text-[12px]">
                      <span className="text-[#5C5852]">Purchase Type</span>
                      <strong className="font-bold text-[#17181C]">{details.purchaseType}</strong>
                    </div>
                  )}
                  <div className="flex justify-between text-[12px]">
                    <span className="text-[#5C5852]">Quantity</span>
                    <strong className="font-bold text-[#17181C]">
                      {details.quantity || `${lineQty.toLocaleString("en-IN")} ${unitLabel}`}
                    </strong>
                  </div>
                </div>
              </div>
            );
          })}

          {/* Total Quotation Amount Box */}
          <div>
            <label className="block text-[12.5px] font-bold text-[#17181C] mb-1.5">
              Total Quotation Amount (₹)
            </label>
            <div className="rounded-[12px] border border-[#F8E0C8] bg-[#FDF6EA] px-3.5 py-3 text-[18px] font-extrabold text-[#D68B0E]">
              {formatOfferMoney(totalAmount, quote.currency)}
            </div>
          </div>

          {/* Delivery Time Pills */}
          <div>
            <label className="block text-[12.5px] font-bold text-[#17181C] mb-1.5">
              Delivery Time
            </label>
            <div className="grid grid-cols-4 gap-2">
              {["15", "21", "30", "45"].map((v) => {
                const active = deliveryDays === v;
                return (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setDeliveryDays(v)}
                    className={`rounded-full border py-2 text-[12px] font-bold transition ${
                      active
                        ? "border-[#D68B0E] bg-[#FDF6EA] text-[#D68B0E]"
                        : "border-[#E9DCCB] bg-white text-[#3F3D39]"
                    }`}
                  >
                    {v} Days
                  </button>
                );
              })}
            </div>
          </div>

          {/* Sample Cost */}
          <div>
            <label className="block text-[12.5px] font-bold text-[#17181C] mb-1.5">
              Sample Cost (₹)
            </label>
            <input
              type="number"
              min="0"
              step="1"
              value={sampleCost}
              onChange={(e) => setSampleCost(e.target.value)}
              placeholder="0"
              className="h-11 w-full rounded-[11px] border border-[#E9DCCB] bg-white px-3 text-[14px] font-semibold text-[#17181C] outline-none focus:border-[#D68B0E]"
            />
          </div>

          {/* Optional Note */}
          <div>
            <label className="block text-[12.5px] font-bold text-[#17181C] mb-1.5">
              Note (Optional)
            </label>
            <textarea
              rows={3}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Additional details for buyer..."
              className="w-full rounded-[11px] border border-[#E9DCCB] bg-white p-3 text-[13.5px] text-[#17181C] outline-none focus:border-[#D68B0E]"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="flex min-h-[48px] w-full items-center justify-center rounded-full bg-[#D68B0E] text-[14.5px] font-extrabold text-white shadow-sm active:opacity-85 disabled:opacity-60"
        >
          {saving ? "Updating Quote..." : "Update & Submit Quote"}
        </button>

        <button
          type="button"
          onClick={onBackToPrevious}
          className="block w-full py-2 text-center text-[13px] font-bold text-[#5C5852] active:text-[#D68B0E]"
        >
          {previousLabel}
        </button>
      </form>
    </div>
  );
}
