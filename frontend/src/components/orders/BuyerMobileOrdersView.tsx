"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { api } from "@/services/api";
import { readBuyerAuthScope } from "@/services/buyerCheckout.service";
import { resolveMediaUrl } from "@/components/marketplace/homeConfig";
import { useRealtimeSync } from "@/hooks/useRealtimeSync";

type OrderMilestone = {
  id: string;
  title: string;
  status: string;
  dueDate?: string | null;
  completedAt?: string | null;
};

type OrderItemLine = {
  id: string;
  name: string;
  quantity: number;
  unitPrice?: number | string | null;
};

type OrderSampleInfo = {
  id: string;
  status: string;
  sampleName?: string;
  sampleType?: string;
  purchaseOrderId?: string;
  notes?: string | null;
  parsedMeta?: {
    samplePrice?: number | string;
    samplePaymentStatus?: string;
  };
};

type OrderQcReport = {
  id: string;
  status: string;
  totalQuantity: number;
  inspectedQuantity: number;
  passedQuantity: number;
  defectiveQuantity: number;
  checklist?: Record<string, boolean>;
  photos?: string[];
  remarks?: string | null;
  submittedAt: string;
};

type OrderEvent = {
  id: string;
  eventType: string;
  note?: string | null;
  createdAt: string;
};

type OrderPaymentMilestone = {
  id: string;
  title: string;
  sequence: number;
  percentage: number | string;
  amount: number | string;
  status: string;
};

type OrderPaymentTransaction = {
  id: string;
  amount: number | string;
  currency: string;
  status: string;
  createdAt: string;
  refunds?: { id: string; amount: number | string; status: string; createdAt: string }[];
};

type BuyerOrderRecord = {
  id: string;
  poNumber: string;
  status: string;
  totalAmount: number | string;
  currency?: string;
  expectedDate?: string | null;
  dispatchDate?: string | null;
  deliveryDate?: string | null;
  trackingNumber?: string | null;
  createdAt: string;
  buyerOrgId: string;
  supplierOrgId: string;
  buyerReviewSubmitted?: boolean;
  deliveryAddressStatus?: string;
  deliveryRecipientName?: string | null;
  deliveryPhone?: string | null;
  deliveryAddressLine?: string | null;
  deliveryCity?: string | null;
  deliveryState?: string | null;
  deliveryPostalCode?: string | null;
  deliveryCountry?: string | null;
  supplier?: { id: string; name: string; city?: string | null; country?: string | null; verificationStatus?: string };
  items?: OrderItemLine[];
  quotation?: {
    rfq?: {
      id: string;
      title?: string;
      sampleImageUrl?: string | null;
      items?: Array<{
        catalogItem?: {
          imageUrl?: string | null;
          images?: Array<{ imageUrl: string }>;
        } | null;
      }>;
    } | null;
    items?: Array<{
      rfqItem?: {
        catalogItem?: {
          imageUrl?: string | null;
          images?: Array<{ imageUrl: string }>;
        } | null;
      } | null;
    }>;
  } | null;
  milestones?: OrderMilestone[];
  samples?: OrderSampleInfo[];
  qcReports?: OrderQcReport[];
  events?: OrderEvent[];
  paymentPlan?: {
    totalAmount: number | string;
    currency: string;
    milestones: OrderPaymentMilestone[];
  } | null;
  paymentTransactions?: OrderPaymentTransaction[];
};

type OrderFilterKey =
  | "ALL"
  | "IN_PROGRESS"
  | "TO_PAY"
  | "SAMPLE"
  | "IN_PRODUCTION"
  | "TO_SHIP"
  | "TO_RECEIVE"
  | "TO_REVIEW"
  | "COMPLETED"
  | "REFUND";

const VALID_FILTER_KEYS = new Set<OrderFilterKey>([
  "ALL",
  "IN_PROGRESS",
  "TO_PAY",
  "SAMPLE",
  "IN_PRODUCTION",
  "TO_SHIP",
  "TO_RECEIVE",
  "TO_REVIEW",
  "COMPLETED",
  "REFUND",
]);

const ORDER_SYNC_TOPICS = [
  "order:created",
  "order:updated",
  "payment:updated",
  "payment:refund_updated",
  "sample:created",
  "sample:updated",
  "qc:submitted",
  "qc:reviewed",
  "milestone:updated",
];

function formatCompactMoney(value: number | string | null | undefined, currency = "INR"): string {
  const amount = Number(value || 0);
  if (currency === "INR" && amount >= 100000) {
    return `₹${(amount / 100000).toFixed(2)}L`;
  }
  try {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency,
      maximumFractionDigits: 0,
    }).format(amount);
  } catch {
    return `₹${amount.toLocaleString("en-IN")}`;
  }
}

function formatShortDayMonth(value?: string | null): string {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short" });
}

function formatExpectedDelivery(value?: string | null): string {
  if (!value) return "Not scheduled";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "Not scheduled";
  return d.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
}

function getOrderImage(order?: BuyerOrderRecord | null): string {
  const rfqImages =
    order?.quotation?.rfq?.items?.map(
      (i) => i.catalogItem?.imageUrl || i.catalogItem?.images?.[0]?.imageUrl
    ) || [];
  const quoteImages =
    order?.quotation?.items?.map(
      (i) => i.rfqItem?.catalogItem?.imageUrl || i.rfqItem?.catalogItem?.images?.[0]?.imageUrl
    ) || [];
  const found = [...rfqImages, ...quoteImages].find(Boolean) || order?.quotation?.rfq?.sampleImageUrl;
  return found ? resolveMediaUrl(found) : "";
}

function parseSampleMeta(sample: OrderSampleInfo): { samplePrice: number; samplePaymentStatus: string } {
  if (sample.parsedMeta) {
    return {
      samplePrice: Number(sample.parsedMeta.samplePrice || 0),
      samplePaymentStatus: String(sample.parsedMeta.samplePaymentStatus || sample.status || "").toUpperCase(),
    };
  }
  try {
    const parsed = sample.notes ? JSON.parse(sample.notes) : {};
    return {
      samplePrice: Number(parsed?.samplePrice || 0),
      samplePaymentStatus: String(parsed?.samplePaymentStatus || sample.status || "").toUpperCase(),
    };
  } catch {
    return {
      samplePrice: 0,
      samplePaymentStatus: String(sample.status || "").toUpperCase(),
    };
  }
}

function getDueStage(order: BuyerOrderRecord): {
  kind: "SAMPLE" | "PRODUCTION" | "FINAL" | null;
  label: string;
  amount: number;
} {
  let unpaidSample = 0;
  for (const s of order.samples || []) {
    const meta = parseSampleMeta(s);
    if (meta.samplePrice > 0 && !["PAID", "COMPLETED"].includes(meta.samplePaymentStatus)) {
      unpaidSample = meta.samplePrice;
      break;
    }
  }
  const payable = (order.paymentPlan?.milestones || []).filter((m) =>
    ["DUE", "APPROVED", "FAILED", "PAYMENT_PENDING"].includes(String(m.status).toUpperCase())
  );
  const prodDue = payable.find((m) => /production|advance/i.test(m.title));
  const finalDue = payable.find((m) => !/production|advance/i.test(m.title));

  const sampleEligible = !["PO_CREATED", "PENDING_ACCEPTANCE", "CANCELLED"].includes(order.status);
  const hasSamplePrice = (order.samples || []).some((s) => parseSampleMeta(s).samplePrice > 0);
  const prodEligible =
    !hasSamplePrice ||
    [
      "SAMPLE_APPROVED",
      "PRODUCTION_STARTED",
      "IN_PRODUCTION",
      "QC_PENDING",
      "QC",
      "READY_TO_DISPATCH",
      "DISPATCHED",
      "DELIVERED",
      "COMPLETED",
    ].includes(order.status);

  if (sampleEligible && unpaidSample > 0) {
    return { kind: "SAMPLE", label: "Sample Payment", amount: unpaidSample };
  }
  if (prodDue && prodEligible) {
    return { kind: "PRODUCTION", label: "Production Payment", amount: Number(prodDue.amount || order.totalAmount || 0) };
  }
  if (finalDue && prodEligible) {
    return { kind: "FINAL", label: "Final Payment", amount: Number(finalDue.amount || order.totalAmount || 0) };
  }
  return { kind: null, label: "", amount: Number(order.totalAmount || 0) };
}

function getStatusPill(order: BuyerOrderRecord, forcedFilter?: OrderFilterKey): {
  label: string;
  bgClass: string;
  textClass: string;
} {
  const s = String(order.status || "").toUpperCase();
  const due = getDueStage(order);

  if (forcedFilter === "TO_PAY" && due.kind) {
    return { label: "To Pay", bgClass: "bg-[#FEEBEB]", textClass: "text-[#B42318]" };
  }
  if (s === "ACCEPTED" || s === "SAMPLE_PENDING" || s === "SAMPLE_APPROVED") {
    return { label: "Sample", bgClass: "bg-[#E4F6EC]", textClass: "text-[#008F55]" };
  }
  if (s === "READY_TO_DISPATCH") {
    return { label: "To Ship", bgClass: "bg-[#E5F0FF]", textClass: "text-[#1D4ED8]" };
  }
  if (s === "DISPATCHED") {
    return { label: "To Receive", bgClass: "bg-[#E0F2FE]", textClass: "text-[#0369A1]" };
  }
  if (s === "DELIVERED" || s === "COMPLETED") {
    return {
      label: s === "COMPLETED" ? "Completed" : "Delivered",
      bgClass: "bg-[#E4F6EC]",
      textClass: "text-[#008F55]",
    };
  }
  if (s === "CANCELLED") {
    return { label: "Cancelled", bgClass: "bg-[#FDECEC]", textClass: "text-[#B42318]" };
  }
  if (due.kind && ["PO_CREATED", "PENDING_ACCEPTANCE"].includes(s)) {
    return { label: "To Pay", bgClass: "bg-[#FEEBEB]", textClass: "text-[#B42318]" };
  }
  if (s === "QC_PENDING" || s === "QC") {
    return { label: "Quality Check", bgClass: "bg-[#FEF3C7]", textClass: "text-[#92400E]" };
  }
  if (s === "PRODUCTION_STARTED" || s === "IN_PRODUCTION") {
    return { label: "In Production", bgClass: "bg-[#FDF2DC]", textClass: "text-[#9A5B00]" };
  }
  return { label: "Pending", bgClass: "bg-[#FFF3DE]", textClass: "text-[#9A5B00]" };
}

type ProgressStep = {
  label: string;
  dateText: string;
  state: "done" | "active" | "pending";
};

function buildProductionSteps(order: BuyerOrderRecord): ProgressStep[] {
  const s = String(order.status || "").toUpperCase();
  const findEventDate = (re: RegExp) => {
    const ev = (order.events || []).find((e) => re.test(e.eventType) || re.test(e.note || ""));
    return ev ? formatShortDayMonth(ev.createdAt) : "";
  };

  const step2Reached = ![
    "PO_CREATED",
    "PENDING_ACCEPTANCE",
    "CANCELLED",
  ].includes(s);
  const step2Done = [
    "QC_PENDING",
    "QC",
    "READY_TO_DISPATCH",
    "DISPATCHED",
    "DELIVERED",
    "COMPLETED",
  ].includes(s);

  const step3Reached = [
    "QC_PENDING",
    "QC",
    "READY_TO_DISPATCH",
    "DISPATCHED",
    "DELIVERED",
    "COMPLETED",
  ].includes(s);
  const step3Done = ["READY_TO_DISPATCH", "DISPATCHED", "DELIVERED", "COMPLETED"].includes(s);

  const step4Reached = ["READY_TO_DISPATCH", "DISPATCHED", "DELIVERED", "COMPLETED"].includes(s);
  const step4Done = ["DISPATCHED", "DELIVERED", "COMPLETED"].includes(s);

  const step5Done = ["DELIVERED", "COMPLETED"].includes(s);
  const step5Reached = ["DISPATCHED", "DELIVERED", "COMPLETED"].includes(s);

  return [
    {
      label: "Order Placed",
      dateText: formatShortDayMonth(order.createdAt),
      state: "done",
    },
    {
      label: "Production In Progress",
      dateText: step2Reached
        ? findEventDate(/production|sample|accepted/i) ||
          formatShortDayMonth(order.milestones?.[0]?.completedAt || order.createdAt)
        : "",
      state: step2Done ? "done" : step2Reached ? "active" : "pending",
    },
    {
      label: "Quality Check",
      dateText: step3Reached
        ? formatShortDayMonth(order.qcReports?.[0]?.submittedAt) || findEventDate(/qc|quality/i)
        : "",
      state: step3Done ? "done" : step3Reached ? "active" : "pending",
    },
    {
      label: "Dispatch",
      dateText: step4Reached
        ? formatShortDayMonth(order.dispatchDate) || findEventDate(/dispatch|ship/i)
        : "",
      state: step4Done ? "done" : step4Reached ? "active" : "pending",
    },
    {
      label: "Delivery",
      dateText: step5Done
        ? formatShortDayMonth(order.deliveryDate || order.expectedDate)
        : step5Reached && order.expectedDate
          ? formatShortDayMonth(order.expectedDate)
          : "",
      state: step5Done ? "done" : step5Reached ? "active" : "pending",
    },
  ];
}

export function BuyerMobileOrdersView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const orderIdParam = searchParams.get("orderId") || "";
  const filterParamRaw = (searchParams.get("filter") || "").toUpperCase() as OrderFilterKey;

  const [orders, setOrders] = useState<BuyerOrderRecord[]>([]);
  const [selectedOrderDetail, setSelectedOrderDetail] = useState<BuyerOrderRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [error, setError] = useState("");

  const [filterKey, setFilterKey] = useState<OrderFilterKey>(
    VALID_FILTER_KEYS.has(filterParamRaw) ? filterParamRaw : "ALL"
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);
  const [draftFilterKey, setDraftFilterKey] = useState<OrderFilterKey>(filterKey);

  const [infoSheetOpen, setInfoSheetOpen] = useState(false);
  const [supplierSheetOpen, setSupplierSheetOpen] = useState(false);
  const [qcModalOrder, setQcModalOrder] = useState<BuyerOrderRecord | null>(null);
  const [qcFeedback, setQcFeedback] = useState("");
  const [reviewModalOrder, setReviewModalOrder] = useState<BuyerOrderRecord | null>(null);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState("");

  const [busyId, setBusyId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  const showToast = useCallback((tone: "success" | "error", text: string) => {
    setToast({ tone, text });
    window.setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 3400);
  }, []);

  useEffect(() => {
    if (filterParamRaw && VALID_FILTER_KEYS.has(filterParamRaw)) {
      setFilterKey(filterParamRaw);
    }
  }, [filterParamRaw]);

  const loadOrders = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    setError("");
    try {
      const scope = readBuyerAuthScope();
      if (!scope.isBuyer || !scope.buyerOrgId) {
        setOrders([]);
        setLoading(false);
        return;
      }

      const [poList, sampleList, payDash] = await Promise.all([
        api.get<BuyerOrderRecord[]>("/purchase-orders"),
        api.get<OrderSampleInfo[]>("/samples").catch(() => [] as OrderSampleInfo[]),
        api.get<{ orders?: BuyerOrderRecord[] }>("/payments/dashboard").catch(() => ({ orders: [] })),
      ]);

      const samplesByOrder = new Map<string, OrderSampleInfo[]>();
      for (const s of Array.isArray(sampleList) ? sampleList : []) {
        if (s.purchaseOrderId) {
          samplesByOrder.set(s.purchaseOrderId, [
            ...(samplesByOrder.get(s.purchaseOrderId) || []),
            s,
          ]);
        }
      }

      const payByOrder = new Map<string, BuyerOrderRecord>();
      for (const p of Array.isArray(payDash?.orders) ? payDash.orders : []) {
        if (p?.buyerOrgId === scope.buyerOrgId) payByOrder.set(p.id, p);
      }

      const merged = (Array.isArray(poList) ? poList : [])
        .filter((o) => o.buyerOrgId === scope.buyerOrgId)
        .map((o) => {
          const pay = payByOrder.get(o.id);
          return {
            ...o,
            samples: samplesByOrder.get(o.id) || o.samples || [],
            paymentPlan: pay?.paymentPlan || null,
            paymentTransactions: pay?.paymentTransactions || [],
          };
        });

      setOrders(merged);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to load your purchase orders.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOrders(false);
  }, [loadOrders]);

  useRealtimeSync({
    topics: ORDER_SYNC_TOPICS,
    onSync: () => void loadOrders(true),
    pollIntervalMs: 25000,
  });

  // Load full single-order details (with full events timeline) whenever orderIdParam is active
  useEffect(() => {
    if (!orderIdParam) {
      setSelectedOrderDetail(null);
      return;
    }
    let cancelled = false;
    setDetailLoading(true);
    const listMatch = orders.find((o) => o.id === orderIdParam);
    if (listMatch) setSelectedOrderDetail(listMatch);

    api
      .get<BuyerOrderRecord>(`/purchase-orders/${encodeURIComponent(orderIdParam)}`)
      .then((detail) => {
        if (cancelled) return;
        setSelectedOrderDetail({
          ...detail,
          quotation: detail.quotation || listMatch?.quotation || null,
          samples: listMatch?.samples || detail.samples || [],
          paymentPlan: listMatch?.paymentPlan || null,
          paymentTransactions: listMatch?.paymentTransactions || [],
          buyerReviewSubmitted: listMatch?.buyerReviewSubmitted ?? detail.buyerReviewSubmitted,
        });
      })
      .catch(() => {
        // Fallback to listMatch if already loaded
      })
      .finally(() => {
        if (!cancelled) setDetailLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [orderIdParam, orders]);

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orders.filter((order) => {
      const s = String(order.status || "").toUpperCase();
      const due = getDueStage(order);
      const hasRefund = (order.paymentTransactions || []).some(
        (tx) => (tx.refunds || []).length > 0 || tx.status === "REFUNDED"
      );

      if (filterKey === "IN_PROGRESS" && ["DELIVERED", "COMPLETED", "CANCELLED"].includes(s)) {
        return false;
      }
      if (filterKey === "TO_PAY" && !due.kind) return false;
      if (
        filterKey === "SAMPLE" &&
        !["ACCEPTED", "SAMPLE_PENDING", "SAMPLE_APPROVED"].includes(s)
      ) {
        return false;
      }
      if (
        filterKey === "IN_PRODUCTION" &&
        !["PRODUCTION_STARTED", "IN_PRODUCTION", "QC_PENDING", "QC"].includes(s)
      ) {
        return false;
      }
      if (filterKey === "TO_SHIP" && s !== "READY_TO_DISPATCH") return false;
      if (filterKey === "TO_RECEIVE" && s !== "DISPATCHED") return false;
      if (
        filterKey === "TO_REVIEW" &&
        (!["DELIVERED", "COMPLETED"].includes(s) || order.buyerReviewSubmitted)
      ) {
        return false;
      }
      if (filterKey === "COMPLETED" && !["DELIVERED", "COMPLETED"].includes(s)) return false;
      if (filterKey === "REFUND" && !hasRefund) return false;

      if (q) {
        const hay = [
          order.poNumber,
          order.supplier?.name,
          order.quotation?.rfq?.title,
          ...(order.items || []).map((i) => i.name),
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [orders, filterKey, searchQuery]);

  const handleBuyerStatusAction = async (order: BuyerOrderRecord, nextStatus: string) => {
    if (busyId) return;
    try {
      setBusyId(order.id);
      await api.patch(`/purchase-orders/${encodeURIComponent(order.id)}/status`, {
        status: nextStatus,
        note: `Buyer updated order status to ${nextStatus}`,
      });
      await loadOrders(true);
      showToast(
        "success",
        nextStatus === "SAMPLE_APPROVED"
          ? "Pre-production sample approved."
          : nextStatus === "DELIVERED"
            ? "Delivery confirmed."
            : "Payment released & order completed."
      );
    } catch (e) {
      showToast("error", e instanceof Error ? e.message : "Unable to update order.");
    } finally {
      setBusyId(null);
    }
  };

  const handleReviewQc = async (decision: "APPROVE" | "REJECT") => {
    if (!qcModalOrder || busyId) return;
    if (decision === "REJECT" && qcFeedback.trim().length < 5) {
      showToast("error", "Please enter at least 5 characters explaining the QC issue.");
      return;
    }
    const report = qcModalOrder.qcReports?.find((r) => r.status === "SUBMITTED");
    if (!report) {
      showToast("error", "Pending QC inspection report was not found.");
      return;
    }
    try {
      setBusyId(qcModalOrder.id);
      await api.patch(`/quality-checks/${encodeURIComponent(report.id)}/review`, {
        decision: decision === "APPROVE" ? "APPROVE" : "RECHECK",
        feedback: qcFeedback.trim() || undefined,
      });
      setQcModalOrder(null);
      setQcFeedback("");
      await loadOrders(true);
      showToast(
        "success",
        decision === "APPROVE" ? "Quality check approved." : "QC recheck requested."
      );
    } catch (e) {
      showToast("error", e instanceof Error ? e.message : "Unable to review quality check.");
    } finally {
      setBusyId(null);
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewModalOrder || busyId) return;
    const scope = readBuyerAuthScope();
    if (!scope.buyerOrgId) return;
    try {
      setBusyId(reviewModalOrder.id);
      await api.post(`/orders/${encodeURIComponent(reviewModalOrder.id)}/reviews`, {
        reviewerOrgId: scope.buyerOrgId,
        rating: reviewRating,
        ...(reviewComment.trim() ? { comment: reviewComment.trim() } : {}),
      });
      setReviewModalOrder(null);
      setReviewRating(5);
      setReviewComment("");
      await loadOrders(true);
      showToast("success", "Thank you for reviewing your supplier.");
    } catch (e) {
      showToast("error", e instanceof Error ? e.message : "Unable to submit review.");
    } finally {
      setBusyId(null);
    }
  };

  const activeOrder =
    selectedOrderDetail || orders.find((o) => o.id === orderIdParam) || null;

  /* ==================== ORDER DETAILS VIEW ==================== */
  if (orderIdParam) {
    if (detailLoading && !activeOrder) {
      return (
        <div className="md:hidden -m-4 min-h-[calc(100dvh-132px)] bg-[#FDFCF8] px-4 pt-3 pb-24 space-y-3">
          <div className="h-10 rounded-xl bg-white border border-[#E9DCCB] animate-pulse" />
          <div className="h-28 rounded-2xl bg-white border border-[#E9DCCB] animate-pulse" />
          <div className="h-32 rounded-2xl bg-white border border-[#E9DCCB] animate-pulse" />
          <div className="h-44 rounded-2xl bg-white border border-[#E9DCCB] animate-pulse" />
        </div>
      );
    }

    if (!activeOrder) {
      return (
        <div className="md:hidden -m-4 min-h-[calc(100dvh-132px)] bg-[#FDFCF8] px-4 pt-3 pb-24">
          <div className="flex items-center justify-between pb-3">
            <button
              type="button"
              onClick={() => router.push("/orders")}
              aria-label="Back to My Orders"
              className="w-10 h-10 -ml-2 flex items-center justify-center text-[#17181C]"
            >
              <span className="material-symbols-outlined text-[20px]">arrow_back</span>
            </button>
            <h1 className="text-[18px] font-semibold text-[#17181C]">Order Details</h1>
            <button
              type="button"
              onClick={() => router.push("/resources")}
              className="text-[14px] font-semibold text-[#B87409]"
            >
              Help
            </button>
          </div>
          <div className="rounded-2xl border border-[#E9DCCB] bg-white p-6 text-center space-y-3">
            <p className="text-sm font-bold text-[#17181C]">Order not found</p>
            <button
              type="button"
              onClick={() => router.push("/orders")}
              className="rounded-xl bg-[#D68B0E] px-5 py-2.5 text-xs font-bold text-white"
            >
              Back to My Orders
            </button>
          </div>
        </div>
      );
    }

    const photo = getOrderImage(activeOrder);
    const totalQty = (activeOrder.items || []).reduce(
      (sum, item) => sum + Number(item.quantity || 0),
      0
    );
    const productName = activeOrder.items?.length
      ? activeOrder.items.map((i) => i.name).filter(Boolean).join(", ")
      : activeOrder.quotation?.rfq?.title || "Production Order";
    const pill = getStatusPill(activeOrder);
    const steps = buildProductionSteps(activeOrder);
    const dueStage = getDueStage(activeOrder);
    const pendingQcReport = activeOrder.qcReports?.find((r) => r.status === "SUBMITTED");

    return (
      <div className="md:hidden -m-4 min-h-[calc(100dvh-132px)] bg-[#FDFCF8] px-4 pt-3 pb-24 space-y-3 text-[#17181C]">
        {/* Header Bar */}
        <div className="flex items-center justify-between min-h-[40px]">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => router.push("/orders")}
              aria-label="Back to My Orders"
              className="w-10 h-10 -ml-2 flex items-center justify-center text-[#17181C]"
            >
              <span className="material-symbols-outlined text-[20px]">arrow_back</span>
            </button>
            <h1 className="text-[18px] font-semibold tracking-tight text-[#17181C]">
              Order Details
            </h1>
          </div>
          <button
            type="button"
            onClick={() => router.push("/resources")}
            className="min-h-[40px] px-2 text-[13.5px] font-semibold text-[#B87409]"
          >
            Help
          </button>
        </div>

        {/* Summary Card */}
        <section className="rounded-[16px] bg-white border border-[#E9DCCB] p-3 flex items-start gap-3 shadow-[0_1px_4px_rgba(23,24,28,0.04)]">
          <div className="w-16 h-16 rounded-[10px] bg-[#FDFCF8] border border-[#E9DCCB]/70 overflow-hidden flex items-center justify-center shrink-0 p-1">
            {photo ? (
              <img src={photo} alt={productName} className="w-full h-full object-contain" />
            ) : (
              <span className="material-symbols-outlined text-[26px] text-[#8F877D]">
                checkroom
              </span>
            )}
          </div>
          <div className="flex-1 min-w-0 space-y-0.5">
            <p className="text-[13.5px] font-semibold text-[#17181C] leading-snug">
              Order #{activeOrder.poNumber}
            </p>
            <span
              className={`inline-block rounded-full px-2.5 py-[2px] text-[11px] font-medium ${pill.bgClass} ${pill.textClass}`}
            >
              {pill.label}
            </span>
            <p className="text-[13.5px] font-medium text-[#17181C] pt-0.5 leading-snug">
              {productName}
            </p>
            <p className="text-[12.5px] text-[#5C5852]">
              Qty: {totalQty.toLocaleString("en-IN")} pcs
            </p>
            <p className="text-[15.5px] font-semibold text-[#17181C] pt-0.5">
              {formatCompactMoney(activeOrder.totalAmount, activeOrder.currency)}
            </p>
          </div>
        </section>

        {/* Production Progress Horizontal 5-Step Tracker */}
        <section className="rounded-[16px] bg-white border border-[#E9DCCB] p-3 space-y-3 shadow-[0_1px_4px_rgba(23,24,28,0.04)]">
          <h2 className="text-[14.5px] font-semibold text-[#17181C] px-1">Production Progress</h2>

          <div className="relative grid grid-cols-5 gap-1 pt-0.5">
            {steps.map((step, idx) => {
              const isLast = idx === steps.length - 1;
              return (
                <div key={step.label} className="relative flex flex-col items-center text-center">
                  {!isLast && (
                    <span
                      aria-hidden="true"
                      className={`absolute top-[10px] left-[50%] w-full h-[2px] ${
                        step.state === "done" ? "bg-[#A36606]" : "bg-[#E5DDD0]"
                      }`}
                    />
                  )}
                  <span
                    className={`relative z-10 w-[22px] h-[22px] rounded-full flex items-center justify-center ${
                      step.state === "done"
                        ? "bg-[#A36606] text-white"
                        : step.state === "active"
                          ? "bg-[#A36606] ring-[3px] ring-white outline outline-[2px] outline-[#A36606]"
                          : "bg-white border-[1.5px] border-[#D5CEC4]"
                    }`}
                  >
                    {step.state === "done" && (
                      <span className="material-symbols-outlined text-[13px] font-bold">
                        check
                      </span>
                    )}
                  </span>

                  <span
                    className={`mt-2 text-[10.5px] leading-[1.2] px-0.5 ${
                      step.state === "pending"
                        ? "font-medium text-[#6E685F]"
                        : "font-bold text-[#17181C]"
                    }`}
                  >
                    {step.label}
                  </span>
                  {step.dateText && (
                    <span className="mt-1 text-[10px] text-[#6E685F] leading-none">
                      {step.dateText}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Action Menu Card */}
        <section className="rounded-[16px] bg-white border border-[#E9DCCB] overflow-hidden divide-y divide-[#EFE7DA] shadow-[0_1px_4px_rgba(23,24,28,0.04)]">
          <button
            type="button"
            onClick={() => setInfoSheetOpen(true)}
            className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left active:bg-[#FDFCF8]"
          >
            <div className="flex items-center gap-3">
              <span className="material-symbols-outlined text-[20px] text-[#B87409]">
                description
              </span>
              <span className="text-[14.5px] font-medium text-[#17181C]">Order Information</span>
            </div>
            <span className="material-symbols-outlined text-[20px] text-[#8F877D]">
              chevron_right
            </span>
          </button>

          <button
            type="button"
            onClick={() =>
              router.push(`/samples?orderId=${encodeURIComponent(activeOrder.id)}`)
            }
            className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left active:bg-[#FDFCF8]"
          >
            <div className="flex items-center gap-3">
              <span className="material-symbols-outlined text-[20px] text-[#B87409]">
                checkroom
              </span>
              <span className="text-[14.5px] font-medium text-[#17181C]">View Samples</span>
            </div>
            <span className="material-symbols-outlined text-[20px] text-[#8F877D]">
              chevron_right
            </span>
          </button>

          <button
            type="button"
            onClick={() =>
              router.push(`/buyer/payment-history?orderId=${encodeURIComponent(activeOrder.id)}`)
            }
            className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left active:bg-[#FDFCF8]"
          >
            <div className="flex items-center gap-3">
              <span className="material-symbols-outlined text-[20px] text-[#B87409]">
                credit_card
              </span>
              <span className="text-[14.5px] font-medium text-[#17181C]">Payment History</span>
            </div>
            <span className="material-symbols-outlined text-[20px] text-[#8F877D]">
              chevron_right
            </span>
          </button>

          <button
            type="button"
            onClick={() => setSupplierSheetOpen(true)}
            className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left active:bg-[#FDFCF8]"
          >
            <div className="flex items-center gap-3">
              <span className="material-symbols-outlined text-[20px] text-[#B87409]">
                storefront
              </span>
              <span className="text-[14.5px] font-medium text-[#17181C]">Supplier Details</span>
            </div>
            <span className="material-symbols-outlined text-[20px] text-[#8F877D]">
              chevron_right
            </span>
          </button>
        </section>

        {/* Expected Delivery Card */}
        <section className="rounded-[16px] bg-[#FDF3E3] border border-[#F8E0C8] px-3.5 py-3 flex items-center gap-3">
          <div className="w-10 h-10 rounded-[10px] bg-white flex items-center justify-center shrink-0 shadow-[0_1px_2px_rgba(23,24,28,0.05)]">
            <span className="material-symbols-outlined text-[20px] text-[#B87409]">
              calendar_today
            </span>
          </div>
          <div className="min-w-0">
            <p className="text-[12px] text-[#6E685F]">Expected Delivery</p>
            <p className="text-[15px] font-bold text-[#17181C]">
              {formatExpectedDelivery(activeOrder.deliveryDate || activeOrder.expectedDate)}
            </p>
          </div>
        </section>

        {/* Contextual Action CTAs when Buyer Action is Needed */}
        {activeOrder.status === "SAMPLE_PENDING" && (
          <button
            type="button"
            disabled={busyId === activeOrder.id}
            onClick={() => void handleBuyerStatusAction(activeOrder, "SAMPLE_APPROVED")}
            className="w-full h-11 rounded-xl bg-[#D68B0E] text-white text-[13.5px] font-bold flex items-center justify-center gap-2 disabled:opacity-50"
          >
            <span className="material-symbols-outlined text-[18px]">check_circle</span>
            <span>{busyId === activeOrder.id ? "Updating..." : "Approve PP Sample"}</span>
          </button>
        )}

        {(activeOrder.status === "QC_PENDING" || activeOrder.status === "QC") && pendingQcReport && (
          <button
            type="button"
            onClick={() => {
              setQcModalOrder(activeOrder);
              setQcFeedback("");
            }}
            className="w-full h-11 rounded-xl bg-[#D68B0E] text-white text-[13.5px] font-bold flex items-center justify-center gap-2"
          >
            <span className="material-symbols-outlined text-[18px]">fact_check</span>
            <span>Review Quality Check</span>
          </button>
        )}

        {dueStage.kind && (
          <button
            type="button"
            onClick={() =>
              router.push(
                `/buyer/to-pay?orderId=${encodeURIComponent(activeOrder.id)}&paymentType=${dueStage.kind}`
              )
            }
            className="w-full h-11 rounded-xl bg-[#D68B0E] text-white text-[13.5px] font-bold flex items-center justify-center gap-2"
          >
            <span className="material-symbols-outlined text-[18px]">payments</span>
            <span>
              Pay Now ({formatCompactMoney(dueStage.amount, activeOrder.currency)})
            </span>
          </button>
        )}

        {activeOrder.status === "DISPATCHED" && (
          <button
            type="button"
            disabled={busyId === activeOrder.id}
            onClick={() => void handleBuyerStatusAction(activeOrder, "DELIVERED")}
            className="w-full h-11 rounded-xl bg-[#008F55] text-white text-[13.5px] font-bold flex items-center justify-center gap-2 disabled:opacity-50"
          >
            <span className="material-symbols-outlined text-[18px]">inventory</span>
            <span>{busyId === activeOrder.id ? "Confirming..." : "Confirm Delivery Received"}</span>
          </button>
        )}

        {activeOrder.status === "DELIVERED" && (
          <button
            type="button"
            disabled={busyId === activeOrder.id}
            onClick={() => void handleBuyerStatusAction(activeOrder, "COMPLETED")}
            className="w-full h-11 rounded-xl bg-[#008F55] text-white text-[13.5px] font-bold flex items-center justify-center gap-2 disabled:opacity-50"
          >
            <span className="material-symbols-outlined text-[18px]">verified</span>
            <span>
              {busyId === activeOrder.id ? "Releasing..." : "Release Payment & Complete"}
            </span>
          </button>
        )}

        {["DELIVERED", "COMPLETED"].includes(activeOrder.status) &&
          !activeOrder.buyerReviewSubmitted && (
            <button
              type="button"
              onClick={() => {
                setReviewModalOrder(activeOrder);
                setReviewRating(5);
                setReviewComment("");
              }}
              className="w-full h-11 rounded-xl border border-[#D68B0E] bg-white text-[#D68B0E] text-[13.5px] font-bold flex items-center justify-center gap-2"
            >
              <span className="material-symbols-outlined text-[18px]">star</span>
              <span>Write a Review</span>
            </button>
          )}

        {/* Order Information Bottom Sheet */}
        {infoSheetOpen && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Order Information"
            className="fixed inset-0 z-[70] bg-[#17181C]/50 flex items-end justify-center"
            onClick={() => setInfoSheetOpen(false)}
          >
            <div
              className="w-full max-w-[516px] bg-white rounded-t-[24px] px-4 pt-3 pb-6 max-h-[82dvh] overflow-y-auto space-y-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="w-10 h-1 rounded-full bg-[#E9DCCB] mx-auto" />
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-[16.5px] font-extrabold text-[#17181C]">
                    Order Information
                  </h3>
                  <p className="text-[12px] text-[#5C5852]">PO #{activeOrder.poNumber}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setInfoSheetOpen(false)}
                  className="w-8 h-8 flex items-center justify-center text-[#5C5852]"
                >
                  <span className="material-symbols-outlined text-[21px]">close</span>
                </button>
              </div>

              <div className="rounded-xl border border-[#E9DCCB] bg-[#FDFCF8] p-3 space-y-2 text-[12.5px]">
                <div className="flex justify-between">
                  <span className="text-[#6E685F]">Placed On</span>
                  <span className="font-bold text-[#17181C]">
                    {formatShortDayMonth(activeOrder.createdAt) || "—"}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#6E685F]">Status</span>
                  <span className="font-bold text-[#17181C]">
                    {activeOrder.status.replaceAll("_", " ")}
                  </span>
                </div>
                {activeOrder.trackingNumber && (
                  <div className="flex justify-between">
                    <span className="text-[#6E685F]">Tracking No.</span>
                    <span className="font-bold text-[#17181C]">{activeOrder.trackingNumber}</span>
                  </div>
                )}
                {activeOrder.deliveryAddressLine && (
                  <div className="pt-1 border-t border-[#E9DCCB]">
                    <p className="text-[#6E685F]">Delivery Address</p>
                    <p className="font-semibold text-[#17181C] mt-0.5">
                      {[
                        activeOrder.deliveryRecipientName,
                        activeOrder.deliveryAddressLine,
                        activeOrder.deliveryCity,
                        activeOrder.deliveryState,
                        activeOrder.deliveryPostalCode,
                      ]
                        .filter(Boolean)
                        .join(", ")}
                    </p>
                  </div>
                )}
              </div>

              {!!activeOrder.items?.length && (
                <div className="space-y-2">
                  <p className="text-[12px] font-bold text-[#5C5852]">Line Items</p>
                  {activeOrder.items.map((it) => (
                    <div
                      key={it.id}
                      className="rounded-xl border border-[#E9DCCB] px-3 py-2.5 flex items-center justify-between text-[12.5px]"
                    >
                      <span className="font-semibold text-[#17181C]">{it.name}</span>
                      <span className="text-[#5C5852]">
                        {Number(it.quantity).toLocaleString("en-IN")} pcs
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Supplier Details Bottom Sheet */}
        {supplierSheetOpen && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Supplier Details"
            className="fixed inset-0 z-[70] bg-[#17181C]/50 flex items-end justify-center"
            onClick={() => setSupplierSheetOpen(false)}
          >
            <div
              className="w-full max-w-[516px] bg-white rounded-t-[24px] px-4 pt-3 pb-6 space-y-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="w-10 h-1 rounded-full bg-[#E9DCCB] mx-auto" />
              <div className="flex items-center justify-between">
                <h3 className="text-[16.5px] font-extrabold text-[#17181C]">Supplier Details</h3>
                <button
                  type="button"
                  onClick={() => setSupplierSheetOpen(false)}
                  className="w-8 h-8 flex items-center justify-center text-[#5C5852]"
                >
                  <span className="material-symbols-outlined text-[21px]">close</span>
                </button>
              </div>
              <div className="rounded-xl border border-[#E9DCCB] bg-[#FDFCF8] p-3.5 space-y-1.5">
                <div className="flex items-center gap-1.5">
                  <p className="text-[15px] font-extrabold text-[#17181C]">
                    {activeOrder.supplier?.name || "Verified Supplier"}
                  </p>
                  <span
                    className="material-symbols-outlined text-[16px] text-[#008F55]"
                    style={{ fontVariationSettings: "'FILL' 1" }}
                  >
                    verified
                  </span>
                </div>
                <p className="text-[12.5px] text-[#5C5852]">
                  {[activeOrder.supplier?.city, activeOrder.supplier?.country || "India"]
                    .filter(Boolean)
                    .join(", ")}
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setSupplierSheetOpen(false);
                    router.push("/messages");
                  }}
                  className="h-11 rounded-xl border border-[#D68B0E] text-[#D68B0E] text-[13px] font-bold flex items-center justify-center gap-1.5"
                >
                  <span className="material-symbols-outlined text-[18px]">chat</span>
                  <span>Message</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const name = activeOrder.supplier?.name || "";
                    setSupplierSheetOpen(false);
                    router.push(
                      name
                        ? `/buyer/products?q=${encodeURIComponent(name)}`
                        : "/buyer/products"
                    );
                  }}
                  className="h-11 rounded-xl bg-[#D68B0E] text-white text-[13px] font-bold flex items-center justify-center gap-1.5"
                >
                  <span className="material-symbols-outlined text-[18px]">storefront</span>
                  <span>View Catalog</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* QC Inspection Review Modal */}
        {qcModalOrder && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Review Quality Check"
            className="fixed inset-0 z-[75] bg-[#17181C]/50 flex items-end justify-center"
            onClick={() => !busyId && setQcModalOrder(null)}
          >
            <div
              className="w-full max-w-[516px] bg-white rounded-t-[24px] px-4 pt-3 pb-6 max-h-[85dvh] overflow-y-auto space-y-3.5"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="w-10 h-1 rounded-full bg-[#E9DCCB] mx-auto" />
              <div className="flex items-center justify-between">
                <h3 className="text-[16px] font-extrabold text-[#17181C]">
                  Quality Inspection Review
                </h3>
                <button
                  type="button"
                  onClick={() => setQcModalOrder(null)}
                  className="w-8 h-8 flex items-center justify-center text-[#5C5852]"
                >
                  <span className="material-symbols-outlined text-[21px]">close</span>
                </button>
              </div>
              {pendingQcReport && (
                <>
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-xl bg-[#FDFCF8] border border-[#E9DCCB] p-2.5">
                      <p className="text-[11px] text-[#6E685F]">Inspected</p>
                      <p className="text-[14px] font-extrabold text-[#17181C]">
                        {pendingQcReport.inspectedQuantity}
                      </p>
                    </div>
                    <div className="rounded-xl bg-[#E8F6EF] p-2.5">
                      <p className="text-[11px] text-[#008F55]">Passed</p>
                      <p className="text-[14px] font-extrabold text-[#008F55]">
                        {pendingQcReport.passedQuantity}
                      </p>
                    </div>
                    <div className="rounded-xl bg-[#FEEBEB] p-2.5">
                      <p className="text-[11px] text-[#B42318]">Defective</p>
                      <p className="text-[14px] font-extrabold text-[#B42318]">
                        {pendingQcReport.defectiveQuantity}
                      </p>
                    </div>
                  </div>
                  {pendingQcReport.remarks && (
                    <p className="text-[12.5px] text-[#5C5852] bg-[#FDFCF8] p-3 rounded-xl border border-[#E9DCCB]">
                      {pendingQcReport.remarks}
                    </p>
                  )}
                  {!!pendingQcReport.photos?.length && (
                    <div className="flex gap-2 overflow-x-auto pb-1">
                      {pendingQcReport.photos.map((url, idx) => (
                        <img
                          key={idx}
                          src={resolveMediaUrl(url)}
                          alt={`QC ${idx + 1}`}
                          className="w-20 h-20 rounded-xl object-cover border border-[#E9DCCB] shrink-0"
                        />
                      ))}
                    </div>
                  )}
                </>
              )}
              <textarea
                rows={2}
                value={qcFeedback}
                onChange={(e) => setQcFeedback(e.target.value)}
                placeholder="Optional feedback (required if requesting recheck)..."
                className="w-full rounded-xl border border-[#E9DCCB] px-3 py-2 text-[12.5px] outline-none focus:border-[#D68B0E]"
              />
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={!!busyId}
                  onClick={() => void handleReviewQc("REJECT")}
                  className="h-11 rounded-xl border border-rose-300 text-rose-700 text-[13px] font-bold"
                >
                  Request Recheck
                </button>
                <button
                  type="button"
                  disabled={!!busyId}
                  onClick={() => void handleReviewQc("APPROVE")}
                  className="h-11 rounded-xl bg-[#008F55] text-white text-[13px] font-bold"
                >
                  Approve QC
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Supplier Review Modal */}
        {reviewModalOrder && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Rate Supplier"
            className="fixed inset-0 z-[75] bg-[#17181C]/50 flex items-center justify-center p-4"
            onClick={() => !busyId && setReviewModalOrder(null)}
          >
            <form
              onSubmit={handleSubmitReview}
              className="w-full max-w-sm rounded-2xl border border-[#E9DCCB] bg-white p-5 space-y-4 shadow-xl"
              onClick={(e) => e.stopPropagation()}
            >
              <h3 className="text-[16px] font-extrabold text-[#17181C]">Rate Supplier</h3>
              <div className="flex items-center justify-center gap-2">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setReviewRating(star)}
                    className="p-1"
                  >
                    <span
                      className="material-symbols-outlined text-[28px]"
                      style={{
                        color: star <= reviewRating ? "#D68B0E" : "#D5CEC4",
                        fontVariationSettings: star <= reviewRating ? "'FILL' 1" : undefined,
                      }}
                    >
                      star
                    </span>
                  </button>
                ))}
              </div>
              <textarea
                rows={3}
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
                placeholder="Share feedback on quality and timeliness..."
                className="w-full rounded-xl border border-[#E9DCCB] px-3 py-2 text-[12.5px] outline-none focus:border-[#D68B0E]"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setReviewModalOrder(null)}
                  className="rounded-xl border border-[#E9DCCB] px-4 py-2 text-[12.5px] font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!!busyId}
                  className="rounded-xl bg-[#D68B0E] px-4 py-2 text-[12.5px] font-bold text-white"
                >
                  {busyId ? "Submitting..." : "Submit Review"}
                </button>
              </div>
            </form>
          </div>
        )}

        {toast && (
          <div
            role="status"
            className={`fixed left-4 right-4 z-[80] rounded-xl px-4 py-2.5 text-[12.5px] font-bold text-white shadow-lg ${
              toast.tone === "success" ? "bg-[#008F55]" : "bg-[#B42318]"
            }`}
            style={{ bottom: "calc(74px + env(safe-area-inset-bottom, 0px))" }}
          >
            {toast.text}
          </div>
        )}
      </div>
    );
  }

  /* ==================== MY ORDERS LIST VIEW (REFERENCE SCREENSHOT 1) ==================== */
  return (
    <div className="md:hidden -m-4 min-h-[calc(100dvh-132px)] bg-[#FDFCF8] px-4 pt-3 pb-24 space-y-3.5 text-[#17181C]">
      {/* Page Title & Filter Funnel Row */}
      <div className="flex items-center justify-between min-h-[40px]">
        <h1 className="text-[18px] font-semibold tracking-tight text-[#17181C]">My Orders</h1>
        <button
          type="button"
          onClick={() => {
            setDraftFilterKey(filterKey);
            setFilterSheetOpen(true);
          }}
          aria-label="Filter and search orders"
          className="relative w-10 h-10 -mr-2 flex items-center justify-center text-[#B87409]"
        >
          <svg
            viewBox="0 0 24 24"
            className="w-5 h-5"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M3 5h18l-7 8.2v5.3l-4 1.5v-6.8L3 5Z" />
          </svg>
          {(filterKey !== "ALL" || searchQuery.trim().length > 0) && (
            <span className="absolute top-1 right-0 w-2 h-2 rounded-full bg-[#D68B0E]" />
          )}
        </button>
      </div>
      <div className="-mx-4 border-b border-[#E9DCCB]" aria-hidden="true" />

      {/* Active Filter Pill Bar (Only shown when filtered) */}
      {(filterKey !== "ALL" || searchQuery.trim().length > 0) && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-[#E9DCCB] bg-white px-3 py-2 text-[12px]">
          <span className="font-semibold text-[#17181C] truncate">
            {filterKey !== "ALL" ? filterKey.replaceAll("_", " ") : "Search"}
            {searchQuery.trim() ? `: "${searchQuery.trim()}"` : ""}
          </span>
          <button
            type="button"
            onClick={() => {
              setFilterKey("ALL");
              setSearchQuery("");
            }}
            className="font-bold text-[#D68B0E] shrink-0"
          >
            Reset
          </button>
        </div>
      )}

      {/* Loading / Error / Empty / Order Cards */}
      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="h-[112px] rounded-[16px] border border-[#E9DCCB] bg-white animate-pulse"
            />
          ))}
        </div>
      ) : error ? (
        <div className="rounded-[16px] border border-[#E9DCCB] bg-white p-6 text-center space-y-2.5">
          <p className="text-[14.5px] font-extrabold text-[#17181C]">
            Couldn&apos;t load orders
          </p>
          <p className="text-[12.5px] text-[#5C5852]">{error}</p>
          <button
            type="button"
            onClick={() => void loadOrders(false)}
            className="rounded-xl bg-[#D68B0E] px-4 py-2 text-[12.5px] font-bold text-white"
          >
            Try Again
          </button>
        </div>
      ) : filteredOrders.length === 0 ? (
        <div className="rounded-[16px] border border-[#E9DCCB] bg-white p-7 text-center space-y-2.5">
          <span className="material-symbols-outlined text-[34px] text-[#8F877D]">
            inventory_2
          </span>
          <p className="text-[15px] font-extrabold text-[#17181C]">
            {orders.length === 0 ? "No purchase orders found" : "No orders match this filter"}
          </p>
          <p className="text-[12.5px] text-[#5C5852]">
            {orders.length === 0
              ? "Accept a supplier quotation from My Offers to issue your first order."
              : "Try clearing or changing your order filter."}
          </p>
          <button
            type="button"
            onClick={() =>
              orders.length === 0
                ? router.push("/quotations")
                : (setFilterKey("ALL"), setSearchQuery(""))
            }
            className="mt-1 rounded-xl bg-[#D68B0E] px-4 py-2 text-[12.5px] font-bold text-white"
          >
            {orders.length === 0 ? "View My Offers" : "Show All Orders"}
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredOrders.map((order) => {
            const photo = getOrderImage(order);
            const totalQty = (order.items || []).reduce(
              (sum, item) => sum + Number(item.quantity || 0),
              0
            );
            const productName = order.items?.length
              ? order.items.map((i) => i.name).filter(Boolean).join(", ")
              : order.quotation?.rfq?.title || "Production Order";
            const pill = getStatusPill(order, filterKey);
            const isAcceptedSample = order.status === "ACCEPTED";

            return (
              <div
                key={order.id}
                role="button"
                tabIndex={0}
                onClick={() => router.push(`/orders?orderId=${encodeURIComponent(order.id)}`)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    router.push(`/orders?orderId=${encodeURIComponent(order.id)}`);
                  }
                }}
                className="rounded-[16px] bg-white border border-[#E9DCCB] p-3 shadow-[0_1px_4px_rgba(23,24,28,0.04)] cursor-pointer active:scale-[0.995] transition-transform"
              >
                <div className="flex items-start gap-3">
                  {/* Product Thumbnail */}
                  <div className="w-16 h-16 rounded-[10px] bg-[#FDFCF8] border border-[#E9DCCB]/60 overflow-hidden flex items-center justify-center shrink-0 p-1">
                    {photo ? (
                      <img src={photo} alt={productName} className="w-full h-full object-contain" />
                    ) : (
                      <span className="material-symbols-outlined text-[26px] text-[#8F877D]">
                        checkroom
                      </span>
                    )}
                  </div>

                  {/* Order Info + Right Pill / Chevron */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-[13.5px] font-semibold text-[#17181C] leading-[1.25] break-words">
                        Order #{order.poNumber}
                      </p>
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-[3px] text-[11px] font-medium ${pill.bgClass} ${pill.textClass}`}
                      >
                        {pill.label}
                      </span>
                    </div>

                    <p className="text-[13.5px] font-medium text-[#17181C] truncate mt-1">
                      {productName}
                    </p>
                    <p className="text-[12.5px] text-[#5C5852] mt-0.5">
                      Qty: {totalQty.toLocaleString("en-IN")} pcs
                    </p>

                    <div className="flex items-center justify-between mt-1">
                      <span className="text-[15.5px] font-semibold text-[#17181C]">
                        {formatCompactMoney(order.totalAmount, order.currency)}
                      </span>
                      <span className="material-symbols-outlined text-[18px] text-[#9A5B00]/80">
                        chevron_right
                      </span>
                    </div>
                  </div>
                </div>

                {/* Payment Milestones summary — mirrors the native Buyer My Orders card */}
                {(() => {
                  const paymentMilestones = [...(order.paymentPlan?.milestones || [])].sort((a, b) => a.sequence - b.sequence);
                  const orderSample = (order.samples || []).find((sample) => {
                    const meta = parseSampleMeta(sample);
                    return meta.samplePrice > 0;
                  });
                  const sampleMeta = orderSample ? parseSampleMeta(orderSample) : null;
                  const sampleDue = Boolean(orderSample && sampleMeta && sampleMeta.samplePrice > 0 &&
                    !["PAID", "COMPLETED"].includes(sampleMeta.samplePaymentStatus) &&
                    !["PO_CREATED", "PENDING_ACCEPTANCE", "CANCELLED"].includes(order.status));
                  const sampleApprovalCompleted = !orderSample ||
                    ["SAMPLE_APPROVED", "PRODUCTION_STARTED", "IN_PRODUCTION", "QC_PENDING", "QC", "READY_TO_DISPATCH", "DISPATCHED", "DELIVERED", "COMPLETED"].includes(order.status);
                  const activeMilestones = paymentMilestones.filter((milestone) => {
                    const status = String(milestone.status).toUpperCase();
                    return ["DUE", "APPROVED", "FAILED", "PAYMENT_PENDING"].includes(status) &&
                      (!/production|advance/i.test(milestone.title) || sampleApprovalCompleted);
                  });
                  if (!sampleDue && activeMilestones.length === 0) return null;
                  return (
                    <section className="mt-3 rounded-[12px] border border-[#F0E6F5] bg-[#FFFCFF] px-3 py-2.5" onClick={(event) => event.stopPropagation()}>
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <span className="text-[11.5px] font-semibold text-[#76558C]">Payment Milestones</span>
                        <button type="button" onClick={() => router.push(`/buyer/payment-history?orderId=${encodeURIComponent(order.id)}`)} className="text-[11px] font-semibold text-[#76558C]">Payment History</button>
                      </div>
                      <div className="space-y-1.5">
                        {sampleDue && orderSample && sampleMeta && (
                          <button type="button" onClick={() => router.push(`/buyer/to-pay?orderId=${encodeURIComponent(order.id)}&paymentType=SAMPLE`)} className="flex min-h-[46px] w-full items-center gap-2.5 rounded-[9px] px-1.5 text-left active:bg-[#F8F0FA]">
                            <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[#D96A65] text-[11px] font-bold text-white">1</span>
                            <span className="min-w-0 flex-1">
                              <span className="block text-[11.5px] font-semibold text-[#29252D]">Sample Payment</span>
                              <span className="block text-[9.5px] leading-[13px] text-[#817987]">For sample production &amp; approval</span>
                            </span>
                            <span className="rounded-full bg-[#F5EAF8] px-2 py-1 text-[9px] font-medium text-[#76558C]">Due</span>
                            <span className="text-[11.5px] font-bold text-[#29252D]">{formatCompactMoney(sampleMeta.samplePrice, order.currency)}</span>
                            <span className="material-symbols-outlined text-[17px] text-[#76558C]">chevron_right</span>
                          </button>
                        )}
                        {activeMilestones.map((milestone, index) => {
                          const status = String(milestone.status).toUpperCase();
                          const isPending = status === "PAYMENT_PENDING";
                          const isFailed = status === "FAILED";
                          const paymentType = /production|advance/i.test(milestone.title) ? "PRODUCTION" : "FINAL";
                          return (
                            <button key={milestone.id} type="button" onClick={() => router.push(`/buyer/to-pay?orderId=${encodeURIComponent(order.id)}&paymentType=${paymentType}`)} className="flex min-h-[46px] w-full items-center gap-2.5 rounded-[9px] px-1.5 text-left active:bg-[#F8F0FA]">
                              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[#D96A65] text-[11px] font-bold text-white">{index + (sampleDue ? 2 : 1)}</span>
                              <span className="min-w-0 flex-1">
                                <span className="block text-[11.5px] font-semibold text-[#29252D]">{milestone.title}</span>
                                <span className="block text-[9.5px] leading-[13px] text-[#817987]">{/production|advance/i.test(milestone.title) ? "After sample approval" : "Final order balance"}</span>
                              </span>
                              <span className={`rounded-full px-2 py-1 text-[9px] font-medium ${isPending || isFailed ? "bg-[#FFF0E1] text-[#A66B08]" : "bg-[#F5EAF8] text-[#76558C]"}`}>{isPending ? "Processing" : isFailed ? "Retry" : "Due"}</span>
                              <span className="text-[11.5px] font-bold text-[#29252D]">{formatCompactMoney(milestone.amount, order.paymentPlan?.currency || order.currency)}</span>
                              <span className="material-symbols-outlined text-[17px] text-[#76558C]">chevron_right</span>
                            </button>
                          );
                        })}
                      </div>
                    </section>
                  );
                })()}

                {/* Inline Green Status Banner on Accepted Orders */}
                {isAcceptedSample && (
                  <div className="mt-3 rounded-[10px] bg-[#E8F6EF] px-3 py-2 flex items-center gap-2.5">
                    <span
                      className="material-symbols-outlined text-[17px] text-[#008F55] shrink-0"
                      style={{ fontVariationSettings: "'FILL' 1" }}
                    >
                      check_circle
                    </span>
                    <span className="text-[12px] font-medium text-[#008F55] leading-snug">
                      Order Accepted by Supplier · PP Sample in Progress
                    </span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Golden Order Filter Bottom Sheet */}
      {filterSheetOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Filter My Orders"
          className="fixed inset-0 z-[70] flex items-end justify-center bg-[#17181C]/45"
          onClick={() => setFilterSheetOpen(false)}
        >
          <div
            className="flex max-h-[86dvh] w-full max-w-[516px] flex-col overflow-hidden rounded-t-[24px] bg-white shadow-[0_-8px_32px_rgba(23,24,28,0.12)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#E9DCCB] px-5 py-4">
              <h3 className="text-[16px] font-semibold tracking-wide text-[#17181C]">FILTER BY</h3>
              <button
                type="button"
                onClick={() => setFilterSheetOpen(false)}
                aria-label="Close filters"
                className="flex h-9 w-9 items-center justify-center rounded-full text-[#17181C] active:bg-[#FDF6EA]"
              >
                <span className="material-symbols-outlined text-[24px]">close</span>
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
              <div className="mb-4 flex items-center gap-2 rounded-xl border border-[#E9DCCB] bg-[#FDFCF8] px-3 h-11">
                <span className="material-symbols-outlined text-[19px] text-[#A17A3B]">search</span>
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search orders"
                  className="flex-1 bg-transparent text-[13px] text-[#17181C] outline-none placeholder:text-[#8F877D]"
                />
                {searchQuery && (
                  <button type="button" onClick={() => setSearchQuery("")} aria-label="Clear search" className="text-[#8F877D]">
                    <span className="material-symbols-outlined text-[18px]">close</span>
                  </button>
                )}
              </div>

              <p className="mb-3 text-[15px] font-semibold text-[#17181C]">Status</p>
              <div className="space-y-1">
                {(
                  [
                    { key: "ALL", label: "All Orders" },
                    { key: "IN_PROGRESS", label: "In Progress" },
                    { key: "TO_PAY", label: "To Pay" },
                    { key: "SAMPLE", label: "Sample" },
                    { key: "IN_PRODUCTION", label: "In Production" },
                    { key: "TO_SHIP", label: "To Ship" },
                    { key: "TO_RECEIVE", label: "To Receive" },
                    { key: "TO_REVIEW", label: "To Review" },
                    { key: "COMPLETED", label: "Completed" },
                    { key: "REFUND", label: "Refund" },
                  ] as { key: OrderFilterKey; label: string }[]
                ).map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    role="radio"
                    aria-checked={draftFilterKey === opt.key}
                    onClick={() => setDraftFilterKey(opt.key)}
                    className="flex min-h-[48px] w-full items-center gap-3 text-left"
                  >
                    <span className={`flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full border-2 ${draftFilterKey === opt.key ? "border-[#D68B0E]" : "border-[#8F918F]"}`}>
                      {draftFilterKey === opt.key && <span className="h-[10px] w-[10px] rounded-full bg-[#D68B0E]" />}
                    </span>
                    <span className={`text-[14px] ${draftFilterKey === opt.key ? "font-semibold text-[#17181C]" : "font-normal text-[#5C5852]"}`}>{opt.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="flex gap-3 border-t border-[#E9DCCB] bg-white px-5 py-3 pb-[calc(12px+env(safe-area-inset-bottom,0px))] shadow-[0_-2px_8px_rgba(23,24,28,0.04)]">
              <button
                type="button"
                onClick={() => {
                  setDraftFilterKey("ALL");
                  setFilterKey("ALL");
                  setSearchQuery("");
                  setFilterSheetOpen(false);
                }}
                className="min-h-[48px] flex-1 rounded-[10px] border border-[#D68B0E] bg-white text-[14px] font-semibold text-[#A96C08] active:bg-[#FDF6EA]"
              >
                Clear
              </button>
              <button
                type="button"
                onClick={() => {
                  setFilterKey(draftFilterKey);
                  setFilterSheetOpen(false);
                }}
                className="min-h-[48px] flex-1 rounded-[10px] bg-[#D68B0E] text-[14px] font-semibold text-white shadow-[0_2px_5px_rgba(214,139,14,0.24)] active:bg-[#B87409]"
              >
                Apply
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
