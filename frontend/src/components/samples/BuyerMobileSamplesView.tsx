"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { api } from "@/services/api";
import { readBuyerAuthScope } from "@/services/buyerCheckout.service";
import { resolveMediaUrl } from "@/components/marketplace/homeConfig";
import { useRealtimeSync } from "@/hooks/useRealtimeSync";
import { useNotifications } from "@/hooks/useNotifications";

type Attachment = {
  url: string;
  label?: string;
  filename?: string;
  size?: number;
  mimeType?: string;
};

type SampleHistoryEntry = {
  action?: string;
  status?: string;
  note?: string;
  createdAt?: string;
  actorRole?: string;
};

type SampleRecord = {
  id: string;
  status: string;
  createdAt: string;
  updatedAt?: string;
  purchaseOrderId: string;
  notes?: string | null;
  description?: string;
  sampleType?: string;
  sampleName?: string;
  quantity?: string;
  photos?: Attachment[];
  files?: Attachment[];
  buyerFeedback?: string | null;
  supplierNote?: string | null;
  history?: SampleHistoryEntry[];
  parsedMeta?: Record<string, any>;
  purchaseOrder?: {
    poNumber?: string;
    expectedDate?: string | null;
    buyer?: { id?: string; name?: string };
    supplier?: { id?: string; name?: string; city?: string };
    items?: { id: string; name: string; quantity: number }[];
    quotation?: {
      rfq?: {
        id?: string;
        title?: string;
        sampleImageUrl?: string | null;
        items?: Array<{
          catalogItem?: {
            imageUrl?: string | null;
            images?: Array<{ imageUrl: string }>;
          } | null;
        }>;
      } | null;
    } | null;
  };
};

type OrderSummary = {
  id: string;
  poNumber: string;
  status: string;
  supplier?: { name?: string };
  buyer?: { name?: string };
  items?: { name: string; quantity: number }[];
  expectedDate?: string | null;
};

type SampleDetailsTab =
  | "Details"
  | "Sample Photos"
  | "Buyer Reference"
  | "Supplier Note"
  | "Files"
  | "History";

const SAMPLE_TYPES = ["Final Sample", "First Sample", "Color Sample", "Size Set", "Lab Dip"];
const BUYER_STATUS_TABS = ["All", "New Samples", "Checking", "Approved", "Changes Needed"];
const SAMPLE_TOPICS = ["sample:created", "sample:updated", "payment:updated", "order:updated"];

function formatDashDate(value?: string | null): string {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  const day = String(d.getDate()).padStart(2, "0");
  const mon = d.toLocaleDateString("en-IN", { month: "short" });
  const yr = d.getFullYear();
  return `${day}-${mon}-${yr}`;
}

function deriveBuyerStatusLabel(status: string): string {
  const s = String(status || "").toUpperCase();
  if (s === "APPROVED") return "Approved";
  if (s === "REVISION_REQUIRED" || s === "REJECTED") return "Changes Needed";
  if (s === "IN_PROGRESS" || s === "DISPATCHED") return "Checking";
  return "New Samples";
}

function getStatusPillStyle(status: string): {
  label: string;
  bgClass: string;
  textClass: string;
  icon?: string;
} {
  const s = String(status || "").toUpperCase();
  if (s === "APPROVED") {
    return {
      label: "Approved",
      bgClass: "bg-[#E8F6EF]",
      textClass: "text-[#008F55]",
      icon: "check",
    };
  }
  if (s === "REVISION_REQUIRED" || s === "REJECTED") {
    return {
      label: "Changes Needed",
      bgClass: "bg-[#FDECEC]",
      textClass: "text-[#B42318]",
      icon: "sync",
    };
  }
  if (s === "IN_PROGRESS" || s === "DISPATCHED") {
    return {
      label: "Checking",
      bgClass: "bg-[#F8E0C8]/80",
      textClass: "text-[#9A5B00]",
      icon: "hourglass_top",
    };
  }
  return {
    label: "New Sample",
    bgClass: "bg-[#FFF3DE]",
    textClass: "text-[#9A5B00]",
  };
}

function getSampleProductName(sample: SampleRecord): string {
  const raw =
    sample.sampleName ||
    sample.parsedMeta?.sampleName ||
    sample.purchaseOrder?.items?.[0]?.name ||
    "Apparel Sample";
  return raw
    .replace(/\s*\(Cut, Sew.*$/i, "")
    .replace(/(?:\s*-\s*Supplier Quote)+\s*$/i, "")
    .trim();
}

function getSampleType(sample: SampleRecord): string {
  if (sample.sampleType) return sample.sampleType;
  if (sample.parsedMeta?.sampleType) return String(sample.parsedMeta.sampleType);
  const raw = String(sample.notes || "").toLowerCase();
  if (raw.includes("first")) return "First Sample";
  if (raw.includes("color") || raw.includes("swatch")) return "Color Sample";
  if (raw.includes("lab dip")) return "Lab Dip";
  if (raw.includes("size set")) return "Size Set";
  return "Final Sample";
}

function getSampleOrderPo(sample: SampleRecord): string {
  return sample.purchaseOrder?.poNumber || `SG-PO-${String(sample.purchaseOrderId || "").slice(-4)}`;
}

function getSampleShortOrderPo(sample: SampleRecord): string {
  return getSampleOrderPo(sample).replace(/^SG-/, "");
}

function getSampleThumbnail(sample: SampleRecord): string {
  const photo = sample.photos?.[0]?.url || sample.parsedMeta?.photos?.[0]?.url;
  if (photo) return resolveMediaUrl(photo);
  const rfqCatalogImg = sample.purchaseOrder?.quotation?.rfq?.items
    ?.map((it) => it.catalogItem?.imageUrl || it.catalogItem?.images?.[0]?.imageUrl)
    .find(Boolean);
  if (rfqCatalogImg) return resolveMediaUrl(rfqCatalogImg);
  const rfqSampleImg = sample.purchaseOrder?.quotation?.rfq?.sampleImageUrl;
  return rfqSampleImg ? resolveMediaUrl(rfqSampleImg) : "";
}

function getSamplePhotos(sample: SampleRecord): Attachment[] {
  const list =
    Array.isArray(sample.photos) && sample.photos.length > 0
      ? sample.photos
      : Array.isArray(sample.parsedMeta?.photos)
        ? sample.parsedMeta.photos
        : [];
  return list.map((p: Attachment) => ({
    ...p,
    url: resolveMediaUrl(p.url),
  }));
}

function getSampleFiles(sample: SampleRecord): Attachment[] {
  const raw = Array.isArray(sample.files)
    ? sample.files
    : Array.isArray(sample.parsedMeta?.files)
      ? sample.parsedMeta.files
      : [];
  return raw.map((f: Attachment) => ({
    ...f,
    url: resolveMediaUrl(f.url),
  }));
}

type Props = {
  onOpenRequestModal: () => void;
};

export function BuyerMobileSamplesView({ onOpenRequestModal }: Props) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const routeOrderId = searchParams.get("orderId") || "";
  const routePoNumber = searchParams.get("poNumber") || "";
  const sampleIdParam = searchParams.get("sampleId") || "";

  const { notifications, markRead } = useNotifications();
  const [samples, setSamples] = useState<SampleRecord[]>([]);
  const [orders, setOrders] = useState<OrderSummary[]>([]);
  const [mockPaymentsEnabled, setMockPaymentsEnabled] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Filters matching mobile app
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string[]>([]);
  const [sampleTypeFilter, setSampleTypeFilter] = useState<string[]>([]);
  const [sortBy, setSortBy] = useState<"newest" | "oldest">("newest");
  const [filterOpen, setFilterOpen] = useState(false);
  const [draftStatus, setDraftStatus] = useState<string[]>([]);
  const [draftType, setDraftType] = useState<string[]>([]);
  const [draftSort, setDraftSort] = useState<"newest" | "oldest">("newest");

  // Detail & Lightbox states
  const [selectedId, setSelectedId] = useState<string>(sampleIdParam);
  const [detailsTab, setDetailsTab] = useState<SampleDetailsTab>("Details");
  const [activePhotoIndex, setActivePhotoIndex] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  // Actions state
  const [feedbackAction, setFeedbackAction] = useState<"REVISION_REQUIRED" | "REJECTED" | null>(
    null
  );
  const [feedbackText, setFeedbackText] = useState("");
  const [payModalOpen, setPayModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [toast, setToast] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  const autoOpenedOrderKey = useRef("");
  const promptedSamplePaymentIds = useRef(new Set<string>());

  const showToast = useCallback((tone: "success" | "error", text: string) => {
    setToast({ tone, text });
    window.setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 3500);
  }, []);

  const loadData = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    setError("");
    try {
      const scope = readBuyerAuthScope();
      if (!scope.isAuthenticated || !scope.isBuyer) {
        setSamples([]);
        setLoading(false);
        return;
      }
      const [sampleData, orderData, paymentDash] = await Promise.all([
        api.get<SampleRecord[]>("/samples"),
        api.get<OrderSummary[]>("/purchase-orders").catch(() => [] as OrderSummary[]),
        api
          .get<{ mockPaymentsEnabled?: boolean }>("/payments/dashboard")
          .catch(() => ({ mockPaymentsEnabled: false })),
      ]);
      setSamples(Array.isArray(sampleData) ? sampleData : []);
      setOrders(Array.isArray(orderData) ? orderData : []);
      setMockPaymentsEnabled(Boolean(paymentDash?.mockPaymentsEnabled));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to load samples.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData(false);
  }, [loadData]);

  useRealtimeSync({
    topics: SAMPLE_TOPICS,
    onSync: () => void loadData(true),
    pollIntervalMs: 25000,
  });

  // Match the native app: prompt once when a supplier-set sample price becomes due.
  useEffect(() => {
    if (!mockPaymentsEnabled || !samples.length || payModalOpen) return;
    const dueSample = samples.find((sample) => {
      const price = Number(sample.parsedMeta?.samplePrice || 0);
      const status = String(sample.parsedMeta?.samplePaymentStatus || "").toUpperCase();
      return price > 0 && status !== "PAID" && !promptedSamplePaymentIds.current.has(sample.id);
    });
    if (!dueSample) return;
    promptedSamplePaymentIds.current.add(dueSample.id);
    setSelectedId(dueSample.id);
    setPayModalOpen(true);
  }, [samples, mockPaymentsEnabled, payModalOpen]);

  // Acknowledge sample-received alerts on visit
  useEffect(() => {
    notifications
      .filter((n) => n.title === "Sample received" && !n.readAt)
      .forEach((n) => {
        markRead(n.id).catch(() => {});
      });
  }, [notifications, markRead]);

  // Sync URL ?sampleId= changes cleanly
  useEffect(() => {
    setSelectedId(sampleIdParam);
  }, [sampleIdParam]);

  // Auto deep-link when ?orderId= or ?poNumber= is supplied (matches SamplesScreen.tsx)
  useEffect(() => {
    if (sampleIdParam) return;
    const targetOrderId =
      routeOrderId ||
      orders.find(
        (o) => String(o.poNumber).toLowerCase() === String(routePoNumber || "").toLowerCase()
      )?.id;
    if (!targetOrderId) return;

    const orderSamples = samples
      .filter((s) => s.purchaseOrderId === targetOrderId)
      .filter((s) => String(s.status).toUpperCase() === "DISPATCHED")
      .sort(
        (a, b) =>
          new Date(b.updatedAt || b.createdAt).getTime() -
          new Date(a.updatedAt || a.createdAt).getTime()
      );
    const target = orderSamples[0];
    const key = target ? `${targetOrderId}:${target.id}` : "";
    if (target && autoOpenedOrderKey.current !== key) {
      autoOpenedOrderKey.current = key;
      setSelectedId(target.id);
      setDetailsTab("Details");
      setActivePhotoIndex(0);
    }
  }, [routeOrderId, routePoNumber, sampleIdParam, orders, samples]);

  const selectedSample = useMemo(
    () => samples.find((s) => s.id === selectedId) || null,
    [samples, selectedId]
  );

  const visibleSamples = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...samples]
      .filter((sample) => {
        const po = getSampleOrderPo(sample);
        const supplierName = sample.purchaseOrder?.supplier?.name || "";
        const name = getSampleProductName(sample);
        const type = getSampleType(sample);
        const fabric = String(sample.parsedMeta?.specifications?.fabric || "");
        const matchesSearch =
          !q ||
          [name, supplierName, po, type, sample.quantity || "", fabric].some((v) =>
            String(v).toLowerCase().includes(q)
          );
        if (!matchesSearch) return false;
        if (
          sampleTypeFilter.length > 0 &&
          !sampleTypeFilter.some((t) => type.toLowerCase().includes(t.toLowerCase()))
        ) {
          return false;
        }
        if (
          statusFilter.length > 0 &&
          !statusFilter.includes(deriveBuyerStatusLabel(sample.status))
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) =>
        sortBy === "newest"
          ? new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
          : new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
      );
  }, [samples, search, sampleTypeFilter, statusFilter, sortBy]);

  const openSampleDetail = (sample: SampleRecord) => {
    setSelectedId(sample.id);
    setDetailsTab("Details");
    setActivePhotoIndex(0);
    setFeedbackAction(null);
    setFeedbackText("");
    router.push(`/samples?sampleId=${encodeURIComponent(sample.id)}`);
  };

  const closeSampleDetail = () => {
    setSelectedId("");
    setFeedbackAction(null);
    setFeedbackText("");
    setLightboxOpen(false);
    router.push("/samples");
  };

  const performSampleAction = async (
    sample: SampleRecord,
    status: "APPROVED" | "REVISION_REQUIRED" | "REJECTED",
    extra: Record<string, unknown> = {}
  ) => {
    if (submitting) return;
    try {
      setSubmitting(true);
      await api.patch(`/samples/${encodeURIComponent(sample.id)}`, { status, ...extra });
      await loadData(true);
      setFeedbackAction(null);
      setFeedbackText("");
      showToast(
        "success",
        status === "APPROVED"
          ? "Sample approved successfully."
          : status === "REVISION_REQUIRED"
            ? "Revision request sent to supplier."
            : "Sample rejected and feedback sent to supplier."
      );
    } catch (e) {
      showToast("error", e instanceof Error ? e.message : "Unable to update sample.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleRunSamplePayment = async (outcome: "SUCCESS" | "FAILED" | "PENDING") => {
    if (!selectedSample || submitting) return;
    try {
      setSubmitting(true);
      const res = await api.post<{ message?: string }>(
        `/payments/samples/${encodeURIComponent(selectedSample.id)}/test-payment`,
        { outcome }
      );
      setPayModalOpen(false);
      await loadData(true);
      showToast(
        outcome === "FAILED" ? "error" : "success",
        res?.message ||
          (outcome === "SUCCESS"
            ? "Sample payment successful."
            : outcome === "FAILED"
              ? "Sample payment failed."
              : "Sample payment pending.")
      );
    } catch (e) {
      showToast(
        "error",
        e instanceof Error ? e.message : "Sample payment could not be completed."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const triggerDownload = async (url: string, filename: string) => {
    try {
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } catch {
      window.open(url, "_blank", "noopener,noreferrer");
    }
  };

  const activeFilterCount =
    statusFilter.length + sampleTypeFilter.length + (search.trim() ? 1 : 0);

  return (
    <div className="md:hidden -m-4 min-h-[calc(100dvh-132px)] bg-[#FDFCF8] text-[#17181C] px-4 pt-3 pb-24 space-y-3">
      {/* ==================== MY SAMPLES LISTING (REFERENCE IMAGE 1) ==================== */}
      <div className="flex items-center justify-between min-h-[40px]">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => router.back()}
            aria-label="Go back"
            className="w-10 h-10 -ml-2 flex items-center justify-center text-[#17181C]"
          >
            <span className="material-symbols-outlined text-[20px]">arrow_back</span>
          </button>
          <h1 className="text-[18px] font-semibold tracking-tight text-[#17181C]">My Samples</h1>
        </div>

        <button
          type="button"
          onClick={() => {
            setDraftStatus(statusFilter);
            setDraftType(sampleTypeFilter);
            setDraftSort(sortBy);
            setFilterOpen(true);
          }}
          aria-label="Filter and search samples"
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
          {activeFilterCount > 0 && (
            <span className="absolute top-1 right-0 w-2 h-2 rounded-full bg-[#D68B0E]" />
          )}
        </button>
      </div>

      {/* Active filter summary strip when user applies filters */}
      {activeFilterCount > 0 && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-[#E9DCCB] bg-white px-3 py-2 text-[12px]">
          <span className="text-[#17181C] font-semibold truncate">
            {[...statusFilter, ...sampleTypeFilter, search.trim() ? `"${search.trim()}"` : ""]
              .filter(Boolean)
              .join(" · ")}
          </span>
          <button
            type="button"
            onClick={() => {
              setSearch("");
              setStatusFilter([]);
              setSampleTypeFilter([]);
            }}
            className="font-bold text-[#D68B0E] shrink-0"
          >
            Clear
          </button>
        </div>
      )}

      {/* Samples Feed */}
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
            Couldn&apos;t load samples
          </p>
          <p className="text-[12.5px] text-[#5C5852]">{error}</p>
          <button
            type="button"
            onClick={() => void loadData(false)}
            className="rounded-xl bg-[#D68B0E] px-4 py-2 text-[12.5px] font-bold text-white"
          >
            Try Again
          </button>
        </div>
      ) : visibleSamples.length === 0 ? (
        <div className="rounded-[16px] border border-[#E9DCCB] bg-white p-7 text-center space-y-2.5">
          <span className="material-symbols-outlined text-[34px] text-[#8F877D]">checkroom</span>
          <p className="text-[15px] font-extrabold text-[#17181C]">No samples found</p>
          <p className="text-[12.5px] text-[#5C5852]">
            {activeFilterCount > 0
              ? "Try changing your search or filters."
              : "Request a sample from one of your active purchase orders."}
          </p>
          {activeFilterCount > 0 ? (
            <button
              type="button"
              onClick={() => {
                setSearch("");
                setStatusFilter([]);
                setSampleTypeFilter([]);
              }}
              className="mt-1 rounded-xl bg-[#D68B0E] px-4 py-2 text-[12.5px] font-bold text-white"
            >
              Clear Filters
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenRequestModal}
              className="mt-1 rounded-xl bg-[#D68B0E] px-4 py-2 text-[12.5px] font-bold text-white"
            >
              Request Sample
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {visibleSamples.map((sample) => {
            const thumb = getSampleThumbnail(sample);
            const title = getSampleProductName(sample);
            const poDisplay = getSampleOrderPo(sample);
            const dueDate = formatDashDate(
              sample.parsedMeta?.dueDate || sample.purchaseOrder?.expectedDate
            );
            const pill = getStatusPillStyle(sample.status);
            const isApproved = sample.status === "APPROVED";

            return (
              <div
                key={sample.id}
                role="button"
                tabIndex={0}
                onClick={() => openSampleDetail(sample)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    openSampleDetail(sample);
                  }
                }}
                className="rounded-[16px] bg-white border border-[#E9DCCB] p-3 shadow-[0_1px_4px_rgba(23,24,28,0.04)] cursor-pointer active:scale-[0.995] transition-transform"
              >
                <div className="flex items-start gap-3">
                  {/* Left Product Photo */}
                  <div className="w-16 h-16 rounded-[10px] bg-[#FDFCF8] border border-[#E9DCCB]/70 overflow-hidden flex items-center justify-center shrink-0 p-0.5">
                    {thumb ? (
                      <img src={thumb} alt={title} className="w-full h-full object-contain" />
                    ) : (
                      <span className="material-symbols-outlined text-[26px] text-[#D68B0E]">
                        checkroom
                      </span>
                    )}
                  </div>

                  {/* Right Card Body */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-[13.5px] font-semibold text-[#17181C] leading-snug line-clamp-2">
                        {title}
                      </p>
                      <span
                        className={`shrink-0 inline-flex items-center gap-1 rounded-full px-2.5 py-[2.5px] text-[11px] font-medium ${pill.bgClass} ${pill.textClass}`}
                      >
                        {pill.icon && (
                          <span className="material-symbols-outlined text-[14px]">
                            {pill.icon}
                          </span>
                        )}
                        <span>{pill.label}</span>
                      </span>
                    </div>

                    <p className="text-[12.5px] text-[#5C5852] mt-0.5 truncate">
                      Sample #{poDisplay}
                    </p>
                    <p className="text-[12.5px] text-[#5C5852]">
                      Qty: {sample.quantity || "5 pcs"}
                    </p>

                    <div className="flex items-center justify-between mt-1">
                      <div className="flex items-center gap-1.5 text-[#17181C]">
                        <span className="material-symbols-outlined text-[15px] text-[#5C5852]">
                          calendar_today
                        </span>
                        <span className="text-[12.5px] font-medium">{dueDate}</span>
                      </div>
                      <span className="material-symbols-outlined text-[18px] text-[#9A5B00]/80">
                        chevron_right
                      </span>
                    </div>
                  </div>
                </div>

                {/* Green approval banner matching Reference Image 1 */}
                {isApproved && (
                  <div className="mt-3 rounded-[10px] bg-[#E8F6EF] px-3 py-2 flex items-center gap-2">
                    <span
                      className="material-symbols-outlined text-[17px] text-[#008F55] shrink-0"
                      style={{ fontVariationSettings: "'FILL' 1" }}
                    >
                      check_circle
                    </span>
                    <span className="text-[12px] font-medium text-[#008F55]">
                      Sample approved by buyer
                    </span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* ==================== SAMPLE DETAILS VIEW (REFERENCE IMAGE 2) ==================== */}
      {selectedSample && (() => {
        const photos = getSamplePhotos(selectedSample);
        const rfqRefImage = selectedSample.purchaseOrder?.quotation?.rfq?.sampleImageUrl
          ? resolveMediaUrl(selectedSample.purchaseOrder.quotation.rfq.sampleImageUrl)
          : "";
        const heroImages = photos.length > 0 ? photos : rfqRefImage ? [{ url: rfqRefImage, label: "Buyer Reference" }] : [];
        const safeIdx = heroImages.length ? Math.min(activePhotoIndex, heroImages.length - 1) : 0;
        const heroCurrent = heroImages[safeIdx] || null;
        const filesList = [...getSampleFiles(selectedSample), ...photos];
        const historyList = [...(selectedSample.history || [])].reverse();
        const specs = selectedSample.parsedMeta?.specifications || {};
        const pill = getStatusPillStyle(selectedSample.status);
        const samplePrice = Number(selectedSample.parsedMeta?.samplePrice || 0);
        const samplePaymentStatus = String(
          selectedSample.parsedMeta?.samplePaymentStatus || ""
        ).toUpperCase();
        const isActionableDispatched = selectedSample.status === "DISPATCHED";

        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Sample Details"
            className="fixed left-0 right-0 bottom-0 z-[55] bg-[#FDFCF8] flex flex-col text-[#17181C]"
            style={{
              top: "calc(54px + env(safe-area-inset-top, 0px))",
              paddingBottom: "env(safe-area-inset-bottom, 0px)",
            }}
          >
            {/* Sample Details Subheader */}
            <div className="px-4 py-2 flex items-center justify-between gap-2 shrink-0 bg-[#FDFCF8]">
              <div className="flex items-center gap-1.5 min-w-0">
                <button
                  type="button"
                  onClick={closeSampleDetail}
                  aria-label="Back to My Samples"
                  className="w-10 h-10 -ml-2 flex items-center justify-center text-[#17181C] shrink-0"
                >
                  <span className="material-symbols-outlined text-[20px]">arrow_back</span>
                </button>
                <h2 className="text-[18px] font-semibold text-[#17181C] truncate">
                  Sample Details
                </h2>
              </div>

              <span
                className={`shrink-0 inline-flex items-center gap-1 rounded-full px-2.5 py-[3px] text-[11px] font-medium ${pill.bgClass} ${pill.textClass}`}
              >
                {pill.icon && (
                  <span className="material-symbols-outlined text-[14px]">{pill.icon}</span>
                )}
                <span>{pill.label}</span>
              </span>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto px-4 pb-6 space-y-3">
              {/* Hero Photo Gallery */}
              <div>
                <div className="relative h-[196px] rounded-[16px] overflow-hidden bg-white border border-[#E9DCCB]">
                  {heroCurrent?.url ? (
                    <button
                      type="button"
                      onClick={() => setLightboxOpen(true)}
                      className="w-full h-full block"
                      aria-label="Preview sample photo"
                    >
                      <img
                        src={heroCurrent.url}
                        alt={heroCurrent.label || "Sample photo"}
                        className="w-full h-full object-cover"
                      />
                    </button>
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center text-center px-4">
                      <span className="material-symbols-outlined text-[36px] text-[#8F877D]">
                        checkroom
                      </span>
                      <p className="text-[13px] font-bold text-[#17181C] mt-1">
                        Sample View (0/0)
                      </p>
                      <p className="text-[11.5px] text-[#5C5852]">
                        Photos pending from supplier
                      </p>
                    </div>
                  )}

                  {heroImages.length > 1 && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          setActivePhotoIndex(
                            (prev) => (prev - 1 + heroImages.length) % heroImages.length
                          )
                        }
                        aria-label="Previous sample photo"
                        className="absolute left-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-white/95 shadow-sm flex items-center justify-center text-[#17181C]"
                      >
                        <span className="material-symbols-outlined text-[20px]">chevron_left</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setActivePhotoIndex((prev) => (prev + 1) % heroImages.length)
                        }
                        aria-label="Next sample photo"
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-white/95 shadow-sm flex items-center justify-center text-[#17181C]"
                      >
                        <span className="material-symbols-outlined text-[20px]">
                          chevron_right
                        </span>
                      </button>
                    </>
                  )}

                  {heroCurrent && (
                    <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 rounded-full bg-[#17181C]/75 px-3 py-0.5 text-[11.5px] font-semibold text-white whitespace-nowrap">
                      {heroCurrent.label || "Sample View"} ({safeIdx + 1}/{heroImages.length})
                    </div>
                  )}
                </div>

                {/* Pagination Dots */}
                {heroImages.length > 1 && (
                  <div className="flex items-center justify-center gap-1.5 pt-2">
                    {heroImages.map((_, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setActivePhotoIndex(idx)}
                        aria-label={`View photo ${idx + 1}`}
                        className={`rounded-full transition-all ${
                          idx === safeIdx
                            ? "w-2 h-2 bg-[#B87409]"
                            : "w-1.5 h-1.5 bg-[#E9DCCB]"
                        }`}
                      />
                    ))}
                  </div>
                )}
              </div>

              {/* Title + Status Pill + Metadata */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-[16.5px] font-extrabold text-[#17181C] leading-snug">
                    {getSampleProductName(selectedSample)}
                  </h3>
                  <span
                    className={`shrink-0 inline-flex items-center gap-1 rounded-full px-2.5 py-[2.5px] text-[11px] font-semibold ${pill.bgClass} ${pill.textClass}`}
                  >
                    {pill.icon && (
                      <span className="material-symbols-outlined text-[12px]">{pill.icon}</span>
                    )}
                    <span>{pill.label}</span>
                  </span>
                </div>

                <div className="space-y-1.5 text-[13px] text-[#5C5852]">
                  <div className="flex items-center gap-2">
                    <span className="material-symbols-outlined text-[16px] text-[#6E685F]">
                      domain
                    </span>
                    <span>
                      Supplier:{" "}
                      <strong className="font-bold text-[#17181C]">
                        {selectedSample.purchaseOrder?.supplier?.name || "—"}
                      </strong>
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="material-symbols-outlined text-[16px] text-[#6E685F]">
                      person
                    </span>
                    <span>
                      Buyer:{" "}
                      <strong className="font-bold text-[#17181C]">
                        {selectedSample.purchaseOrder?.buyer?.name || "—"}
                      </strong>
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="material-symbols-outlined text-[16px] text-[#6E685F]">
                      description
                    </span>
                    <strong className="font-bold text-[#17181C]">
                      {getSampleShortOrderPo(selectedSample)}
                    </strong>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="material-symbols-outlined text-[16px] text-[#6E685F]">
                      layers
                    </span>
                    <span>
                      Sample Type:{" "}
                      <strong className="font-bold text-[#17181C]">
                        {getSampleType(selectedSample)}
                      </strong>
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="material-symbols-outlined text-[16px] text-[#6E685F]">
                      inventory_2
                    </span>
                    <span>
                      Qty:{" "}
                      <strong className="font-bold text-[#17181C]">
                        {selectedSample.quantity || "5 pcs"}
                      </strong>
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="material-symbols-outlined text-[16px] text-[#6E685F]">
                      calendar_today
                    </span>
                    <span>
                      Sent on:{" "}
                      <strong className="font-bold text-[#17181C]">
                        {formatDashDate(selectedSample.createdAt)}
                      </strong>
                    </span>
                  </div>
                </div>
              </div>

              {/* 2x3 Tab Pills matching Reference Image 2 */}
              <div className="grid grid-cols-3 gap-2 pt-0.5">
                {(
                  [
                    { key: "Details", icon: "list_alt" },
                    { key: "Sample Photos", icon: "photo_library" },
                    { key: "Buyer Reference", icon: "bookmark_border" },
                    { key: "Supplier Note", icon: "sticky_note_2" },
                    { key: "Files", icon: "attach_file" },
                    { key: "History", icon: "schedule" },
                  ] as { key: SampleDetailsTab; icon: string }[]
                ).map((tab) => {
                  const isActive = detailsTab === tab.key;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setDetailsTab(tab.key)}
                      className={`min-h-[38px] rounded-[10px] border px-2 py-1.5 text-[11.5px] flex items-center justify-center gap-1 transition ${
                        isActive
                          ? "bg-[#F8E0C8] border-[#F8E0C8] text-[#B87409] font-bold"
                          : "bg-white border-[#E9DCCB] text-[#17181C] font-medium"
                      }`}
                    >
                      <span className="material-symbols-outlined text-[15px] shrink-0">
                        {tab.icon}
                      </span>
                      <span className="truncate">{tab.key}</span>
                    </button>
                  );
                })}
              </div>

              {/* Active Tab Panel */}
              {detailsTab === "Details" && (
                <div className="rounded-[16px] bg-white border border-[#E9DCCB] px-3.5 py-3 divide-y divide-[#F2EBE1]">
                  <p className="text-[11px] font-bold tracking-wider uppercase text-[#6E685F] pb-2">
                    SAMPLE INFORMATION
                  </p>
                  <div className="py-2.5 flex items-center justify-between gap-3 text-[13px]">
                    <span className="text-[#6E685F]">Product</span>
                    <span className="font-bold text-[#17181C] text-right">
                      {getSampleProductName(selectedSample)}
                    </span>
                  </div>
                  {specs.fabric && (
                    <div className="py-2.5 flex items-center justify-between gap-3 text-[13px]">
                      <span className="text-[#6E685F]">Fabric</span>
                      <span className="font-bold text-[#17181C] text-right">{specs.fabric}</span>
                    </div>
                  )}
                  {specs.color && (
                    <div className="py-2.5 flex items-center justify-between gap-3 text-[13px]">
                      <span className="text-[#6E685F]">Color</span>
                      <span className="font-bold text-[#17181C] text-right">{specs.color}</span>
                    </div>
                  )}
                  {specs.sizes && (
                    <div className="py-2.5 flex items-center justify-between gap-3 text-[13px]">
                      <span className="text-[#6E685F]">Sizes</span>
                      <span className="font-bold text-[#17181C] text-right">{specs.sizes}</span>
                    </div>
                  )}
                  {specs.finish && (
                    <div className="py-2.5 flex items-center justify-between gap-3 text-[13px]">
                      <span className="text-[#6E685F]">Finish</span>
                      <span className="font-bold text-[#17181C] text-right">{specs.finish}</span>
                    </div>
                  )}
                  <div className="py-2.5 flex items-center justify-between gap-3 text-[13px]">
                    <span className="text-[#6E685F]">Quantity</span>
                    <span className="font-bold text-[#17181C] text-right">
                      {selectedSample.quantity || "5 pcs"}
                    </span>
                  </div>
                  <div className="py-2.5 flex items-center justify-between gap-3 text-[13px]">
                    <span className="text-[#6E685F]">Order ID</span>
                    <span className="font-bold text-[#17181C] text-right">
                      {getSampleOrderPo(selectedSample)}
                    </span>
                  </div>
                  <div className="py-2.5 flex items-center justify-between gap-3 text-[13px]">
                    <span className="text-[#6E685F]">Sample Type</span>
                    <span className="font-bold text-[#17181C] text-right">
                      {getSampleType(selectedSample)}
                    </span>
                  </div>
                  <div className="py-2.5 flex items-center justify-between gap-3 text-[13px]">
                    <span className="text-[#6E685F]">Due Date</span>
                    <span className="font-bold text-[#17181C] text-right">
                      {formatDashDate(
                        selectedSample.parsedMeta?.dueDate ||
                          selectedSample.purchaseOrder?.expectedDate
                      )}
                    </span>
                  </div>
                  {samplePrice > 0 && (
                    <div className="py-2.5 flex items-center justify-between gap-3 text-[13px]">
                      <span className="text-[#6E685F]">Sample Price</span>
                      <span className="font-bold text-[#17181C] text-right">
                        ₹{samplePrice.toLocaleString("en-IN")}
                      </span>
                    </div>
                  )}
                  {(samplePrice > 0 || samplePaymentStatus) && (
                    <div className="py-2.5 flex items-center justify-between gap-3 text-[13px]">
                      <span className="text-[#6E685F]">Sample Payment</span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          samplePaymentStatus === "PAID"
                            ? "bg-[#E8F6EF] text-[#008F55]"
                            : "bg-[#FFF3DE] text-[#9A5B00]"
                        }`}
                      >
                        {samplePaymentStatus
                          ? samplePaymentStatus.replaceAll("_", " ")
                          : "DUE"}
                      </span>
                    </div>
                  )}
                  {samplePrice > 0 && samplePaymentStatus !== "PAID" && (
                    <div className="pt-3">
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => {
                          if (!mockPaymentsEnabled) {
                            showToast("error", "Sandbox sample payment is not enabled on the backend yet. Please enable MOCK_PAYMENTS_ENABLED for the test environment.");
                            return;
                          }
                          setPayModalOpen(true);
                        }}
                        className="w-full h-10 rounded-xl bg-[#D68B0E] text-white text-[13px] font-bold"
                      >
                        Pay Sample Amount (₹{samplePrice.toLocaleString("en-IN")})
                      </button>
                    </div>
                  )}
                </div>
              )}

              {detailsTab === "Sample Photos" && (
                <div className="rounded-[16px] bg-white border border-[#E9DCCB] p-3.5 space-y-2.5">
                  <p className="text-[11px] font-bold tracking-wider uppercase text-[#6E685F]">
                    SAMPLE PHOTOS ({photos.length})
                  </p>
                  {photos.length === 0 ? (
                    <p className="text-[12.5px] text-[#5C5852]">
                      The supplier has not uploaded sample photos yet.
                    </p>
                  ) : (
                    <div className="grid grid-cols-3 gap-2">
                      {photos.map((photo, idx) => (
                        <button
                          key={photo.url + idx}
                          type="button"
                          onClick={() => {
                            setActivePhotoIndex(idx);
                            setLightboxOpen(true);
                          }}
                          className={`aspect-square rounded-[10px] overflow-hidden border-2 ${
                            idx === safeIdx ? "border-[#D68B0E]" : "border-[#E9DCCB]"
                          }`}
                        >
                          <img
                            src={photo.url}
                            alt={photo.label || `Sample ${idx + 1}`}
                            className="w-full h-full object-cover"
                          />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {detailsTab === "Buyer Reference" && (
                <div className="rounded-[16px] bg-white border border-[#E9DCCB] p-3.5 space-y-2.5">
                  <p className="text-[11px] font-bold tracking-wider uppercase text-[#6E685F]">
                    BUYER&apos;S ORIGINAL RFQ REFERENCE
                  </p>
                  {rfqRefImage ? (
                    <img
                      src={rfqRefImage}
                      alt="Buyer RFQ reference"
                      className="w-full h-48 rounded-[12px] border border-[#E9DCCB] bg-[#FDFCF8] object-contain"
                    />
                  ) : (
                    <p className="text-[12.5px] text-[#5C5852]">
                      Buyer did not upload a reference image with this RFQ.
                    </p>
                  )}
                  <p className="text-[11.5px] text-[#6E6852] leading-relaxed">
                    This is the design reference shared by the buyer. Supplier&apos;s actual
                    sample photos are shown separately under Sample Photos.
                  </p>
                </div>
              )}

              {detailsTab === "Supplier Note" && (
                <div className="rounded-[16px] bg-white border border-[#E9DCCB] p-3.5 space-y-3">
                  <p className="text-[11px] font-bold tracking-wider uppercase text-[#6E685F]">
                    SUPPLIER / FACTORY NOTES
                  </p>
                  <p className="text-[13px] text-[#17181C] leading-relaxed bg-[#FDFCF8] rounded-xl border border-[#E9DCCB] p-3">
                    {selectedSample.supplierNote || "The supplier has not added a note yet."}
                  </p>
                  {selectedSample.buyerFeedback && (
                    <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 space-y-1">
                      <p className="text-[11px] font-bold uppercase text-rose-800">
                        BUYER FEEDBACK / CHANGES REQUESTED
                      </p>
                      <p className="text-[12.5px] text-rose-900">{selectedSample.buyerFeedback}</p>
                    </div>
                  )}
                </div>
              )}

              {detailsTab === "Files" && (
                <div className="rounded-[16px] bg-white border border-[#E9DCCB] p-3.5 space-y-2.5">
                  <p className="text-[11px] font-bold tracking-wider uppercase text-[#6E685F]">
                    FILES &amp; ATTACHMENTS ({filesList.length})
                  </p>
                  {filesList.length === 0 ? (
                    <p className="text-[12.5px] text-[#5C5852]">
                      No sample files or photos have been uploaded yet.
                    </p>
                  ) : (
                    <div className="divide-y divide-[#F2EBE1]">
                      {filesList.map((file, idx) => (
                        <button
                          key={file.url + idx}
                          type="button"
                          onClick={() =>
                            void triggerDownload(
                              file.url,
                              file.filename || file.label || `sample-file-${idx + 1}`
                            )
                          }
                          className="w-full py-2.5 flex items-center gap-3 text-left"
                        >
                          <span className="material-symbols-outlined text-[22px] text-[#D68B0E] shrink-0">
                            description
                          </span>
                          <div className="flex-1 min-w-0">
                            <p className="text-[13px] font-bold text-[#17181C] truncate">
                              {file.filename || file.label || "Sample attachment"}
                            </p>
                            <p className="text-[11px] text-[#5C5852]">
                              {file.size
                                ? `${(file.size / 1024 / 1024).toFixed(1)} MB`
                                : "Attachment"}
                            </p>
                          </div>
                          <span className="material-symbols-outlined text-[20px] text-[#5C5852] shrink-0">
                            download
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {detailsTab === "History" && (
                <div className="rounded-[16px] bg-white border border-[#E9DCCB] p-3.5 space-y-3">
                  <p className="text-[11px] font-bold tracking-wider uppercase text-[#6E685F]">
                    SAMPLE HISTORY
                  </p>
                  {historyList.length === 0 ? (
                    <p className="text-[12.5px] text-[#5C5852]">
                      No sample history has been recorded yet.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {historyList.map((entry, idx) => (
                        <div key={String(entry.createdAt) + idx} className="flex items-start gap-2.5">
                          <span className="w-5 h-5 rounded-full bg-[#D68B0E] text-white flex items-center justify-center shrink-0 mt-0.5">
                            <span className="material-symbols-outlined text-[13px]">check</span>
                          </span>
                          <div className="flex-1 min-w-0">
                            <p className="text-[13px] font-bold text-[#17181C]">
                              {entry.action || entry.status || "Sample updated"}
                            </p>
                            {entry.note && (
                              <p className="text-[12px] text-[#5C5852] mt-0.5">{entry.note}</p>
                            )}
                            <p className="text-[11px] text-[#6E685F] mt-0.5">
                              {formatDashDate(entry.createdAt)}
                              {entry.actorRole ? ` • ${entry.actorRole}` : ""}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Inline Feedback Form when Asking for Changes or Rejecting */}
              {isActionableDispatched && feedbackAction && (
                <div className="rounded-[14px] bg-white border border-[#F8E0C8] p-3.5 space-y-2.5">
                  <p className="text-[11px] font-bold uppercase text-[#17181C]">
                    {feedbackAction === "REJECTED"
                      ? "REASON FOR REJECTION"
                      : "CHANGES REQUIRED FROM SUPPLIER"}
                  </p>
                  <p className="text-[12px] text-[#5C5852]">
                    {feedbackAction === "REJECTED"
                      ? "Explain why this sample does not meet your requirements."
                      : "Tell the supplier exactly what needs correction."}
                  </p>
                  <textarea
                    rows={3}
                    maxLength={5000}
                    value={feedbackText}
                    onChange={(e) => setFeedbackText(e.target.value)}
                    placeholder={
                      feedbackAction === "REJECTED"
                        ? "e.g. Fabric quality is below approved standard..."
                        : "e.g. Please correct sleeve length and stitching..."
                    }
                    className="w-full rounded-xl border border-[#E9DCCB] p-2.5 text-[12.5px] outline-none focus:border-[#D68B0E]"
                  />
                  <p className="text-[11px] text-[#6E685F]">
                    {feedbackText.trim().length}/5000 characters · Minimum 5 characters
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setFeedbackAction(null);
                        setFeedbackText("");
                      }}
                      className="flex-1 h-10 rounded-xl border border-[#E9DCCB] text-[12.5px] font-bold text-[#5C5852]"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={submitting || feedbackText.trim().length < 5}
                      onClick={() =>
                        void performSampleAction(selectedSample, feedbackAction, {
                          feedback: feedbackText.trim(),
                        })
                      }
                      className={`flex-[1.5] h-10 rounded-xl text-white text-[12.5px] font-bold disabled:opacity-45 ${
                        feedbackAction === "REJECTED" ? "bg-[#B42318]" : "bg-[#D68B0E]"
                      }`}
                    >
                      {submitting
                        ? "Saving..."
                        : feedbackAction === "REJECTED"
                          ? "Submit Rejection"
                          : "Send Revision Request"}
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Bottom 3-Button Action Footer (Reference Image 2) */}
            {isActionableDispatched && (
              <div className="bg-white border-t border-[#E9DCCB] px-4 py-2.5 flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() =>
                    void performSampleAction(selectedSample, "APPROVED", {
                      feedback: "Sample approved by buyer.",
                    })
                  }
                  className="flex-1 min-h-[42px] rounded-[12px] bg-[#A36606] text-white text-[13px] font-semibold flex items-center justify-center gap-1 disabled:opacity-45"
                >
                  <span className="material-symbols-outlined text-[16px]">check</span>
                  <span>{submitting ? "Saving..." : "Approve"}</span>
                </button>

                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => {
                    if (feedbackAction !== "REVISION_REQUIRED") {
                      setFeedbackText("");
                      setFeedbackAction("REVISION_REQUIRED");
                      return;
                    }
                    if (feedbackText.trim().length < 5) {
                      showToast("error", "Please enter at least 5 characters of feedback.");
                      return;
                    }
                    void performSampleAction(selectedSample, "REVISION_REQUIRED", {
                      feedback: feedbackText.trim(),
                    });
                  }}
                  className="flex-1 min-h-[42px] rounded-[12px] border border-[#D68B0E] bg-white text-[#A36606] text-[13px] font-semibold flex items-center justify-center gap-1 leading-tight text-center px-1.5 disabled:opacity-45"
                >
                  <span className="material-symbols-outlined text-[16px] shrink-0">refresh</span>
                  <span>{feedbackAction === "REVISION_REQUIRED" ? "Send Changes" : "Ask for Changes"}</span>
                </button>

                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => {
                    if (feedbackAction !== "REJECTED") {
                      setFeedbackText("");
                      setFeedbackAction("REJECTED");
                      return;
                    }
                    if (feedbackText.trim().length < 5) {
                      showToast("error", "Please provide a rejection reason (min 5 chars).");
                      return;
                    }
                    void performSampleAction(selectedSample, "REJECTED", {
                      feedback: feedbackText.trim(),
                    });
                  }}
                  className="flex-1 min-h-[42px] rounded-[12px] border border-[#D68B0E] bg-white text-[#A36606] text-[13px] font-semibold flex items-center justify-center gap-1 disabled:opacity-45"
                >
                  <span className="material-symbols-outlined text-[16px]">close</span>
                  <span>{feedbackAction === "REJECTED" ? "Confirm Reject" : "Reject"}</span>
                </button>
              </div>
            )}

            {/* Lightbox Viewer */}
            {lightboxOpen && heroCurrent && (
              <div
                role="dialog"
                aria-modal="true"
                aria-label="Sample Photo Viewer"
                className="fixed inset-0 z-[80] bg-black flex flex-col text-white"
              >
                <div className="flex items-center justify-between px-4 py-3">
                  <button
                    type="button"
                    onClick={() => setLightboxOpen(false)}
                    aria-label="Close photo viewer"
                    className="w-10 h-10 flex items-center justify-center"
                  >
                    <span className="material-symbols-outlined text-[24px]">close</span>
                  </button>
                  <span className="text-[13.5px] font-bold">
                    {safeIdx + 1} / {heroImages.length}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      void triggerDownload(
                        heroCurrent.url,
                        `stitchgrid-sample-${safeIdx + 1}.jpg`
                      )
                    }
                    aria-label="Download current sample photo"
                    className="w-10 h-10 flex items-center justify-center"
                  >
                    <span className="material-symbols-outlined text-[22px]">download</span>
                  </button>
                </div>

                <div className="flex-1 relative flex items-center justify-center p-4">
                  <img
                    src={heroCurrent.url}
                    alt={heroCurrent.label || "Sample photo"}
                    className="max-w-full max-h-full object-contain"
                  />
                  {heroImages.length > 1 && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          setActivePhotoIndex(
                            (prev) => (prev - 1 + heroImages.length) % heroImages.length
                          )
                        }
                        className="absolute left-3 w-10 h-10 rounded-full bg-white/20 flex items-center justify-center"
                      >
                        <span className="material-symbols-outlined">chevron_left</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setActivePhotoIndex((prev) => (prev + 1) % heroImages.length)
                        }
                        className="absolute right-3 w-10 h-10 rounded-full bg-white/20 flex items-center justify-center"
                      >
                        <span className="material-symbols-outlined">chevron_right</span>
                      </button>
                    </>
                  )}
                </div>

                <p className="text-center text-[13px] text-white/85 pb-6">
                  {heroCurrent.label || "Sample Photo"}
                </p>
              </div>
            )}
          </div>
        );
      })()}

      {/* Filter & Search Bottom Sheet */}
      {filterOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Filter Samples"
          className="fixed inset-0 z-[70] bg-[#17181C]/50 flex items-end justify-center"
          onClick={() => setFilterOpen(false)}
        >
          <div
            className="w-full max-w-[516px] bg-white rounded-t-[24px] px-4 pt-3 pb-6 max-h-[84dvh] flex flex-col space-y-3.5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 rounded-full bg-[#E9DCCB] mx-auto shrink-0" />
            <div className="flex items-center justify-between shrink-0">
              <h3 className="text-[16.5px] font-extrabold text-[#17181C]">Filter Samples</h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setFilterOpen(false);
                    onOpenRequestModal();
                  }}
                  className="rounded-lg bg-[#FFF4DF] px-2.5 py-1 text-[11.5px] font-bold text-[#B87409]"
                >
                  + Request Sample
                </button>
                <button
                  type="button"
                  onClick={() => setFilterOpen(false)}
                  className="w-8 h-8 flex items-center justify-center text-[#5C5852]"
                >
                  <span className="material-symbols-outlined text-[21px]">close</span>
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2 rounded-xl border border-[#E9DCCB] bg-[#FDFCF8] px-3 h-11 shrink-0">
              <span className="material-symbols-outlined text-[19px] text-[#8F877D]">search</span>
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by sample name, supplier, PO..."
                className="flex-1 bg-transparent text-[13px] outline-none"
              />
              {search && (
                <button type="button" onClick={() => setSearch("")} className="text-[#8F877D]">
                  <span className="material-symbols-outlined text-[18px]">close</span>
                </button>
              )}
            </div>

            <div className="overflow-y-auto space-y-3 pr-1">
              <div className="space-y-1.5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#6E685F]">
                  FILTER BY STATUS
                </p>
                <div className="flex flex-wrap gap-2">
                  {BUYER_STATUS_TABS.filter((t) => t !== "All").map((tab) => {
                    const active = draftStatus.includes(tab);
                    return (
                      <button
                        key={tab}
                        type="button"
                        onClick={() =>
                          setDraftStatus((curr) =>
                            curr.includes(tab) ? curr.filter((x) => x !== tab) : [...curr, tab]
                          )
                        }
                        className={`rounded-full px-3 py-1.5 text-[12px] font-bold border ${
                          active
                            ? "bg-[#D68B0E] border-[#D68B0E] text-white"
                            : "bg-[#FDFCF8] border-[#E9DCCB] text-[#17181C]"
                        }`}
                      >
                        {tab}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#6E685F]">
                  SAMPLE TYPE
                </p>
                <div className="flex flex-wrap gap-2">
                  {SAMPLE_TYPES.map((type) => {
                    const active = draftType.includes(type);
                    return (
                      <button
                        key={type}
                        type="button"
                        onClick={() =>
                          setDraftType((curr) =>
                            curr.includes(type) ? curr.filter((x) => x !== type) : [...curr, type]
                          )
                        }
                        className={`rounded-full px-3 py-1.5 text-[12px] font-bold border ${
                          active
                            ? "bg-[#D68B0E] border-[#D68B0E] text-white"
                            : "bg-[#FDFCF8] border-[#E9DCCB] text-[#17181C]"
                        }`}
                      >
                        {type}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#6E685F]">
                  SORT BY
                </p>
                <div className="flex gap-2">
                  {(
                    [
                      { label: "Newest First", value: "newest" },
                      { label: "Oldest First", value: "oldest" },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setDraftSort(opt.value)}
                      className={`rounded-full px-3.5 py-1.5 text-[12px] font-bold border ${
                        draftSort === opt.value
                          ? "bg-[#D68B0E] border-[#D68B0E] text-white"
                          : "bg-[#FDFCF8] border-[#E9DCCB] text-[#17181C]"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 pt-2 border-t border-[#E9DCCB] shrink-0">
              <button
                type="button"
                onClick={() => {
                  setDraftStatus([]);
                  setDraftType([]);
                  setDraftSort("newest");
                }}
                className="flex-1 h-11 rounded-xl border border-[#E9DCCB] text-[13px] font-bold text-[#17181C]"
              >
                Reset
              </button>
              <button
                type="button"
                onClick={() => {
                  setStatusFilter(draftStatus);
                  setSampleTypeFilter(draftType);
                  setSortBy(draftSort);
                  setFilterOpen(false);
                }}
                className="flex-1 h-11 rounded-xl bg-[#D68B0E] text-[13px] font-bold text-white"
              >
                Apply
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Sample Sandbox Test Payment Sheet (matches mobile app mockPaymentsEnabled flow) */}
      {payModalOpen && selectedSample && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Sample Payment"
          className="fixed inset-0 z-[80] bg-[#17181C]/50 flex items-center justify-center p-4"
          onClick={() => !submitting && setPayModalOpen(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-[#E9DCCB] bg-white p-5 space-y-3.5 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-[16px] font-extrabold text-[#17181C]">Choose test result</h3>
            <p className="text-[12.5px] text-[#5C5852]">
              Simulate the sample payment for ₹
              {Number(selectedSample.parsedMeta?.samplePrice || 0).toLocaleString("en-IN")}. No
              real money will be collected.
            </p>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleRunSamplePayment("SUCCESS")}
                className="h-10 rounded-xl bg-[#008F55] text-white text-[12.5px] font-bold"
              >
                Success
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleRunSamplePayment("FAILED")}
                className="h-10 rounded-xl bg-[#B42318] text-white text-[12.5px] font-bold"
              >
                Failed
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleRunSamplePayment("PENDING")}
                className="h-10 rounded-xl bg-[#D68B0E] text-white text-[12.5px] font-bold"
              >
                Pending
              </button>
            </div>
            <button
              type="button"
              disabled={submitting}
              onClick={() => setPayModalOpen(false)}
              className="w-full h-9 rounded-xl border border-[#E9DCCB] text-[12.5px] font-bold text-[#5C5852]"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Toast */}
      {toast && (
        <div
          role="status"
          className={`fixed left-4 right-4 z-[85] rounded-xl px-4 py-2.5 text-[12.5px] font-bold text-white shadow-lg ${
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
