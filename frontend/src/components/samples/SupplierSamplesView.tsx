"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { api } from "@/services/api";
import { marketplaceService } from "@/services/marketplace.service";
import { SOCKET_SERVER_URL } from "@/constants";

export type SupplierSampleTab = "All" | "To Make" | "Sent" | "Waiting for Buyer" | "Approved";

export interface SupplierSampleItem {
  id: string;
  productName: string;
  supplierName: string;
  buyerName: string;
  orderId: string;
  purchaseOrderId: string;
  sampleType: string;
  quantity: string;
  dueDate: string;
  sentDate: string;
  rawDate: Date;
  status: "To Make" | "Sent" | "Waiting for Buyer" | "Approved";
  backendStatus: string;
  fabric: string;
  color: string;
  sizes: string;
  finish: string;
  buyerNote: string;
  rfqReferenceUrl: string;
  rawSample: any;
  photos: { url: string; label: string; filename?: string; size?: number }[];
}

interface SupplierSamplesViewProps {
  samples: SupplierSampleItem[];
  loading: boolean;
  onRefresh: () => Promise<void> | void;
}

const SAMPLE_TYPE_FILTERS = ["Final Sample", "First Sample", "Color Sample", "Size Set", "Lab Dip"] as const;
const SUPPLIER_STATUS_FILTERS: Exclude<SupplierSampleTab, "All">[] = [
  "To Make",
  "Sent",
  "Waiting for Buyer",
  "Approved",
];

function resolveSampleAssetUrl(url?: string | null): string {
  if (!url) return "";
  if (/^(https?:|data:|blob:)/i.test(url)) return url;
  const origin = SOCKET_SERVER_URL.replace(/\/$/, "");
  return `${origin}${url.startsWith("/") ? "" : "/"}${url}`;
}

function formatDayMonthYear(value?: string | Date | null): string {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  const day = String(d.getDate()).padStart(2, "0");
  const month = d.toLocaleString("en-US", { month: "short" });
  const year = d.getFullYear();
  return `${day}-${month}-${year}`;
}

export function SupplierSamplesView({
  samples,
  loading,
  onRefresh,
}: SupplierSamplesViewProps) {
  const searchParams = useSearchParams();
  const autoOpenedKeyRef = useRef("");

  const [selectedSampleId, setSelectedSampleId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<string[]>([]);
  const [sampleTypeFilter, setSampleTypeFilter] = useState<string[]>([]);
  const [sortBy, setSortBy] = useState<"newest" | "oldest">("newest");
  const [searchQuery, setSearchQuery] = useState("");

  const [filterOpen, setFilterOpen] = useState(false);
  const [draftStatusFilter, setDraftStatusFilter] = useState<string[]>([]);
  const [draftTypeFilter, setDraftTypeFilter] = useState<string[]>([]);
  const [draftSortBy, setDraftSortBy] = useState<"newest" | "oldest">("newest");

  // Details tabs matching Mobile App: Sample Photos | Buyer Reference | Details | Buyer Note | Files | History
  const [detailsTab, setDetailsTab] = useState<
    "Sample Photos" | "Buyer Reference" | "Details" | "Buyer Note" | "Files" | "History"
  >("Sample Photos");
  const [localPhotos, setLocalPhotos] = useState<
    { url: string; label: string; filename?: string; size?: number }[]
  >([]);
  const [activePhotoIndex, setActivePhotoIndex] = useState(0);
  const [imageViewerOpen, setImageViewerOpen] = useState(false);
  const [viewerIndex, setViewerIndex] = useState(0);

  const [specsDraft, setSpecsDraft] = useState({
    fabric: "",
    color: "",
    sizes: "",
    finish: "",
  });
  const [samplePriceDraft, setSamplePriceDraft] = useState("");
  const [supplierNoteDraft, setSupplierNoteDraft] = useState("");

  const [uploadingPhotos, setUploadingPhotos] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [feedbackBanner, setFeedbackBanner] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const selectedSample = useMemo(
    () => samples.find((s) => s.id === selectedSampleId) || null,
    [samples, selectedSampleId]
  );

  // Sync URL deep-links (?sampleId=..., ?orderId=..., ?poNumber=...) cleanly once
  const syncDetailsState = (sample: SupplierSampleItem) => {
    setSelectedSampleId(sample.id);
    setDetailsTab("Sample Photos");
    setActivePhotoIndex(0);
    setLocalPhotos(sample.photos?.length ? [...sample.photos] : []);
    const spec = sample.rawSample?.parsedMeta?.specifications || {};
    setSpecsDraft({
      fabric: spec.fabric || (sample.fabric !== "Not provided" ? sample.fabric : ""),
      color: spec.color || (sample.color !== "Not provided" ? sample.color : ""),
      sizes: spec.sizes || (sample.sizes !== "Not provided" ? sample.sizes : ""),
      finish: spec.finish || (sample.finish !== "Not provided" ? sample.finish : ""),
    });
    setSamplePriceDraft(String(sample.rawSample?.parsedMeta?.samplePrice ?? ""));
    setSupplierNoteDraft(sample.rawSample?.supplierNote || "");
    setFeedbackBanner(null);
  };

  useEffect(() => {
    if (!samples.length) return;
    const paramSampleId = searchParams.get("sampleId");
    const paramOrderId = searchParams.get("orderId");
    const paramPoNumber = searchParams.get("poNumber");
    if (!paramSampleId && !paramOrderId && !paramPoNumber) return;

    const match = samples.find(
      (s) =>
        (paramSampleId && s.id === paramSampleId) ||
        (paramOrderId && s.purchaseOrderId === paramOrderId) ||
        (paramPoNumber &&
          s.orderId.toLowerCase() === paramPoNumber.replace(/^SG-/i, "").toLowerCase())
    );
    const key = match ? `${paramSampleId || paramOrderId || paramPoNumber}:${match.id}` : "";
    if (match && autoOpenedKeyRef.current !== key) {
      autoOpenedKeyRef.current = key;
      syncDetailsState(match);
    }
  }, [samples, searchParams]);

  // Keep selected Sample refreshed when samples update from backend
  useEffect(() => {
    if (!selectedSample) return;
    const spec = selectedSample.rawSample?.parsedMeta?.specifications || {};
    setSamplePriceDraft(String(selectedSample.rawSample?.parsedMeta?.samplePrice ?? ""));
    if (!supplierNoteDraft && selectedSample.rawSample?.supplierNote) {
      setSupplierNoteDraft(selectedSample.rawSample.supplierNote);
    }
    if (spec.fabric || spec.color || spec.sizes || spec.finish) {
      setSpecsDraft((curr) => ({
        fabric: curr.fabric || spec.fabric || "",
        color: curr.color || spec.color || "",
        sizes: curr.sizes || spec.sizes || "",
        finish: curr.finish || spec.finish || "",
      }));
    }
  }, [selectedSample]);

  useEffect(() => {
    if (!filterOpen && !imageViewerOpen) return;
    const prevOverflow = document.body.style.overflow;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setFilterOpen(false);
        setImageViewerOpen(false);
      }
    };
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [filterOpen, imageViewerOpen]);

  const visibleSamples = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...samples]
      .filter((s) => {
        if (q) {
          const hit = [s.productName, s.buyerName, s.orderId, s.sampleType, s.quantity, s.fabric]
            .some((v) => String(v || "").toLowerCase().includes(q));
          if (!hit) return false;
        }
        if (
          sampleTypeFilter.length > 0 &&
          !sampleTypeFilter.some((t) => s.sampleType.toLowerCase().includes(t.toLowerCase()))
        ) {
          return false;
        }
        if (statusFilter.length > 0 && !statusFilter.includes(s.status)) {
          return false;
        }
        return true;
      })
      .sort((a, b) =>
        sortBy === "newest"
          ? b.rawDate.getTime() - a.rawDate.getTime()
          : a.rawDate.getTime() - b.rawDate.getTime()
      );
  }, [samples, searchQuery, sampleTypeFilter, statusFilter, sortBy]);

  const activeFilterCount = statusFilter.length + sampleTypeFilter.length + (sortBy !== "newest" ? 1 : 0);

  const handleOpenFilter = () => {
    setDraftStatusFilter(statusFilter);
    setDraftTypeFilter(sampleTypeFilter);
    setDraftSortBy(sortBy);
    setFilterOpen(true);
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || !files.length || !selectedSample) return;
    const room = Math.max(0, 10 - localPhotos.length);
    if (room === 0) {
      setFeedbackBanner({ type: "err", text: "You can upload up to 10 sample photos." });
      return;
    }

    const labels = ["Front View", "Back View", "Fabric Texture", "Stitching Detail", "Close-up", "Label"];
    setUploadingPhotos(true);
    setFeedbackBanner(null);

    try {
      const slice = Array.from(files).slice(0, room);
      const uploaded: { url: string; label: string; filename?: string }[] = [];
      for (let i = 0; i < slice.length; i += 1) {
        const file = slice[i];
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ""));
          reader.onerror = () => reject(new Error(`Unable to read ${file.name}`));
          reader.readAsDataURL(file);
        });
        const label = labels[(localPhotos.length + i) % labels.length];
        const res = await marketplaceService.uploadFile(file.name, dataUrl, label);
        if (res?.url) {
          uploaded.push({
            url: resolveSampleAssetUrl(res.url),
            label: res.label || label,
            filename: res.filename || file.name,
          });
        }
      }
      setLocalPhotos((curr) => {
        const next = [...curr, ...uploaded].slice(0, 10);
        if (uploaded.length) setActivePhotoIndex(Math.min(9, next.length - 1));
        return next;
      });
      setFeedbackBanner({
        type: "ok",
        text: `${uploaded.length} photo(s) added. Tap Save as Draft or Submit to Buyer to save.`,
      });
    } catch (err) {
      setFeedbackBanner({
        type: "err",
        text: err instanceof Error ? err.message : "Unable to upload sample photos.",
      });
    } finally {
      setUploadingPhotos(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleSaveDraft = async () => {
    if (!selectedSample) return;
    setSubmitting(true);
    setFeedbackBanner(null);
    try {
      await api.patch(`/samples/${encodeURIComponent(selectedSample.id)}`, {
        photos: localPhotos.map((p) => ({ url: p.url, label: p.label || "Sample Photo" })),
        specifications: specsDraft,
      });
      await onRefresh();
      setFeedbackBanner({
        type: "ok",
        text: "Draft saved. Sample photos and specifications have been saved.",
      });
    } catch (err) {
      setFeedbackBanner({
        type: "err",
        text: err instanceof Error ? err.message : "Unable to save draft.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitToBuyer = async () => {
    if (!selectedSample) return;
    if (!localPhotos.length) {
      setFeedbackBanner({
        type: "err",
        text: "Upload at least one sample photo before submitting to the buyer.",
      });
      return;
    }
    setSubmitting(true);
    setFeedbackBanner(null);
    try {
      await api.patch(`/samples/${encodeURIComponent(selectedSample.id)}`, {
        status: "DISPATCHED",
        photos: localPhotos.map((p) => ({ url: p.url, label: p.label || "Sample Photo" })),
        specifications: specsDraft,
        supplierNote: "Sample photos submitted to buyer for review.",
      });
      await onRefresh();
      setSelectedSampleId(null);
    } catch (err) {
      setFeedbackBanner({
        type: "err",
        text: err instanceof Error ? err.message : "Unable to submit sample to buyer.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleSetSamplePrice = async () => {
    if (!selectedSample) return;
    const price = Number(samplePriceDraft);
    if (!Number.isFinite(price) || price <= 0) {
      setFeedbackBanner({ type: "err", text: "Enter a sample price greater than zero." });
      return;
    }
    setSubmitting(true);
    setFeedbackBanner(null);
    try {
      await api.patch(`/samples/${encodeURIComponent(selectedSample.id)}`, { samplePrice: price });
      await onRefresh();
      setFeedbackBanner({
        type: "ok",
        text: "Sample price saved. Buyer has been notified that sample payment is due.",
      });
    } catch (err) {
      setFeedbackBanner({
        type: "err",
        text: err instanceof Error ? err.message : "Unable to set sample price.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveSupplierNote = async () => {
    if (!selectedSample) return;
    setSubmitting(true);
    setFeedbackBanner(null);
    try {
      await api.patch(`/samples/${encodeURIComponent(selectedSample.id)}`, {
        supplierNote: supplierNoteDraft.trim(),
      });
      await onRefresh();
      setFeedbackBanner({ type: "ok", text: "Your supplier note has been saved for the buyer." });
    } catch (err) {
      setFeedbackBanner({
        type: "err",
        text: err instanceof Error ? err.message : "Unable to save note.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const renderStatusPill = (status: SupplierSampleItem["status"]) => {
    if (status === "Approved") {
      return (
        <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#B6E0CB] bg-[#E8F6EF] px-2.5 py-[3px] text-[11px] font-bold text-[#008F55]">
          <svg viewBox="0 0 24 24" className="h-[13px] w-[13px]" fill="none" aria-hidden="true">
            <path
              d="M12 2C6.48 2 2 6.48 2 12C2 17.52 6.48 22 12 22C17.52 22 22 17.52 22 12C22 6.48 17.52 2 12 2ZM10 17L5 12L6.41 10.59L10 14.17L17.59 6.58L19 8L10 17Z"
              fill="#008F55"
            />
          </svg>
          <span>Approved</span>
        </span>
      );
    }
    if (status === "Sent") {
      return (
        <span className="inline-flex shrink-0 items-center rounded-full border border-[#C9D9F0] bg-[#EAF2FF] px-2.5 py-[3px] text-[11px] font-bold text-[#2457A6]">
          Sent
        </span>
      );
    }
    if (status === "Waiting for Buyer") {
      return (
        <span className="inline-flex shrink-0 items-center rounded-full border border-[#F8E0C8] bg-[#FDF6EA] px-2.5 py-[3px] text-[11px] font-bold text-[#D68B0E]">
          Waiting for Buyer
        </span>
      );
    }
    return (
      <span className="inline-flex shrink-0 items-center rounded-full border border-[#F1E1A5] bg-[#FFF8E7] px-2.5 py-[3px] text-[11px] font-bold text-[#A85A00]">
        To Make
      </span>
    );
  };

  const frameClass =
    "-mx-4 -mt-4 sm:-mx-6 lg:mx-auto lg:mt-2 lg:w-full lg:max-w-[516px] lg:rounded-2xl lg:border lg:border-[#E9DCCB] lg:shadow-sm bg-[#FDFCF8] min-h-[calc(100dvh-118px)] lg:min-h-[760px] pb-24 lg:pb-8 text-[#17181C]";

  /* ------------------------------------------------------------------------ */
  /* Screen 2: Sample Details View                                            */
  /* ------------------------------------------------------------------------ */
  if (selectedSample) {
    const heroPhoto =
      localPhotos[activePhotoIndex] ||
      localPhotos[0] ||
      (selectedSample.rfqReferenceUrl
        ? { url: selectedSample.rfqReferenceUrl, label: "Buyer Reference" }
        : null);
    const meta = selectedSample.rawSample?.parsedMeta || {};
    const specs = meta.specifications || {};
    const rawFiles: any[] = [
      ...(Array.isArray(selectedSample.rawSample?.files) ? selectedSample.rawSample.files : []),
      ...(Array.isArray(selectedSample.photos) ? selectedSample.photos : []),
    ];
    const historyEntries: any[] = Array.isArray(selectedSample.rawSample?.history)
      ? [...selectedSample.rawSample.history].reverse()
      : [];
    const agreedSamplePrice = Number(meta.samplePrice || 0);
    const samplePaymentStatus = meta.samplePaymentStatus
      ? String(meta.samplePaymentStatus).replaceAll("_", " ")
      : "";
    const buyerFeedbackText = selectedSample.rawSample?.buyerFeedback;

    return (
      <section className={frameClass}>
        {/* Subheader: <- Sample Details + Status Badge */}
        <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
          <button
            type="button"
            onClick={() => {
              setSelectedSampleId(null);
              setFeedbackBanner(null);
            }}
            className="flex items-center gap-2 text-[#17181C] active:opacity-75"
          >
            <svg viewBox="0 0 24 24" className="h-[22px] w-[22px]" fill="none" aria-hidden="true">
              <path
                d="M20 11H7.83L13.42 5.41L12 4L4 12L12 20L13.41 18.59L7.83 13H20V11Z"
                fill="#17181C"
              />
            </svg>
            <span className="text-[18px] font-black tracking-tight">Sample Details</span>
          </button>

          {renderStatusPill(selectedSample.status)}
        </div>

        <div className="px-3.5 space-y-3">
          {feedbackBanner && (
            <div
              className={`rounded-xl border p-3 text-[12px] font-semibold flex items-center justify-between gap-2 ${
                feedbackBanner.type === "ok"
                  ? "border-[#B6E0CB] bg-[#E8F6EF] text-[#008F55]"
                  : "border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]"
              }`}
            >
              <span>{feedbackBanner.text}</span>
              <button
                type="button"
                onClick={() => setFeedbackBanner(null)}
                aria-label="Dismiss message"
                className="text-current opacity-70"
              >
                ×
              </button>
            </div>
          )}

          {/* Top Product Summary & Hero Photo Carousel Card */}
          <div className="rounded-[18px] border border-[#E9DCCB] bg-white p-3 space-y-2.5 shadow-[0_2px_8px_rgba(23,24,28,0.04)]">
            <div className="relative flex h-[178px] w-full items-center justify-center overflow-hidden rounded-[12px] bg-[#17181C]">
              {heroPhoto ? (
                <button
                  type="button"
                  onClick={() => {
                    if (localPhotos.length) {
                      setViewerIndex(activePhotoIndex);
                      setImageViewerOpen(true);
                    }
                  }}
                  aria-label="Open full screen sample photo"
                  className="h-full w-full flex items-center justify-center"
                >
                  <img
                    src={heroPhoto.url}
                    alt={selectedSample.productName}
                    className="h-full w-full object-contain"
                  />
                </button>
              ) : (
                <div className="flex flex-col items-center justify-center gap-1 text-center text-[#8F877D]">
                  <span className="material-symbols-outlined text-[34px]">checkroom</span>
                  <span className="text-[14px] font-bold text-[#FDFCF8]">Sample View (0/0)</span>
                  <span className="text-[11.5px]">Photos pending from supplier</span>
                </div>
              )}

              {localPhotos.length > 1 && (
                <>
                  <button
                    type="button"
                    aria-label="Previous sample photo"
                    onClick={() =>
                      setActivePhotoIndex((i) => (i - 1 + localPhotos.length) % localPhotos.length)
                    }
                    className="absolute left-2 top-1/2 -translate-y-1/2 flex h-9 w-9 items-center justify-center rounded-full bg-black/55 text-white"
                  >
                    <span className="material-symbols-outlined text-[22px]">chevron_left</span>
                  </button>
                  <button
                    type="button"
                    aria-label="Next sample photo"
                    onClick={() => setActivePhotoIndex((i) => (i + 1) % localPhotos.length)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 flex h-9 w-9 items-center justify-center rounded-full bg-black/55 text-white"
                  >
                    <span className="material-symbols-outlined text-[22px]">chevron_right</span>
                  </button>
                </>
              )}

              {heroPhoto && (
                <div className="pointer-events-none absolute inset-x-2.5 bottom-2 rounded-[9px] bg-black/65 py-1 text-center text-[11.5px] font-bold text-white">
                  {heroPhoto.label || "Supplier Sample"} (
                  {localPhotos.length ? `${activePhotoIndex + 1}/${localPhotos.length}` : "1/1"})
                </div>
              )}
            </div>

            <div className="flex items-start justify-between gap-2 pt-0.5">
              <h2 className="text-[16px] font-extrabold leading-snug text-[#17181C]">
                {selectedSample.productName}
              </h2>
              {renderStatusPill(selectedSample.status)}
            </div>

            <div className="space-y-1.5 text-[12px] text-[#3F3D39]">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[16px] text-[#5C5852]">factory</span>
                <span>
                  Supplier: <strong className="font-bold text-[#17181C]">{selectedSample.supplierName}</strong>
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[16px] text-[#5C5852]">person</span>
                <span>
                  Buyer: <strong className="font-bold text-[#17181C]">{selectedSample.buyerName}</strong>
                </span>
                <svg viewBox="0 0 24 24" className="h-[14px] w-[14px] shrink-0" fill="none" aria-hidden="true">
                  <path
                    d="M23 12L20.56 9.21L20.9 5.52L17.29 4.7L15.4 1.5L12 2.96L8.6 1.5L6.71 4.69L3.1 5.5L3.44 9.2L1 12L3.44 14.79L3.1 18.49L6.71 19.31L8.6 22.5L12 21.03L15.4 22.49L17.29 19.3L20.9 18.48L20.56 14.79L23 12ZM10.09 16.72L6.29 12.91L7.77 11.43L10.09 13.76L15.94 7.89L17.42 9.37L10.09 16.72Z"
                    fill="#D68B0E"
                  />
                </svg>
              </div>
              <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 pt-0.5">
                <div className="flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[15px] text-[#5C5852]">receipt_long</span>
                  <strong className="font-bold text-[#17181C]">{selectedSample.orderId}</strong>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[15px] text-[#5C5852]">inventory_2</span>
                  <span>
                    Qty: <strong className="font-bold text-[#17181C]">{selectedSample.quantity}</strong>
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[15px] text-[#5C5852]">sell</span>
                  <strong className="font-bold text-[#17181C]">{selectedSample.sampleType}</strong>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[15px] text-[#5C5852]">calendar_month</span>
                  <strong className="font-bold text-[#17181C]">{selectedSample.dueDate}</strong>
                </div>
              </div>
              <div className="flex items-center gap-2 pt-0.5">
                <span className="material-symbols-outlined text-[15px] text-[#5C5852]">send</span>
                <span>
                  Sent on: <strong className="font-bold text-[#17181C]">{selectedSample.sentDate}</strong>
                </span>
              </div>
            </div>
          </div>

          {/* 6-Tab Selector Grid matching reference screenshot */}
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { key: "Sample Photos", icon: "photo_library" },
                { key: "Buyer Reference", icon: "layers" },
                { key: "Details", icon: "info" },
                { key: "Buyer Note", icon: "chat_bubble" },
                { key: "Files", icon: "attach_file" },
                { key: "History", icon: "history" },
              ] as const
            ).map((t) => {
              const active = detailsTab === t.key;
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setDetailsTab(t.key)}
                  className={`flex min-h-[36px] items-center justify-center gap-1 rounded-[9px] border px-2 py-1.5 text-[11px] font-bold transition ${
                    active
                      ? "border-[#D68B0E] bg-[#D68B0E] text-white shadow-xs"
                      : "border-[#E9DCCB] bg-white text-[#17181C]"
                  }`}
                >
                  <span className="material-symbols-outlined text-[14px]">{t.icon}</span>
                  <span className="truncate">{t.key}</span>
                </button>
              );
            })}
          </div>

          {/* Tab 1: Sample Photos */}
          {detailsTab === "Sample Photos" && (
            <div className="space-y-3">
              <div className="rounded-[18px] border border-[#E9DCCB] bg-white p-3.5 space-y-2.5 shadow-[0_2px_6px_rgba(23,24,28,0.03)]">
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-[19px] text-[#D68B0E]">upload</span>
                  <h3 className="text-[14.5px] font-extrabold text-[#17181C]">Upload Sample Photos</h3>
                </div>
                <p className="text-[11.5px] leading-relaxed text-[#5C5852]">
                  Add clear photos of the sample (front, back, fabric, close-up, etc.). JPG or PNG, up to 10 photos.
                </p>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={handlePhotoUpload}
                />

                <button
                  type="button"
                  disabled={uploadingPhotos || localPhotos.length >= 10}
                  onClick={() => fileInputRef.current?.click()}
                  className="flex min-h-[112px] w-full flex-col items-center justify-center gap-1.5 rounded-[12px] border-[1.5px] border-dashed border-[#E9DCCB] bg-[#FDFCF8] p-4 text-center active:border-[#D68B0E] disabled:opacity-60"
                >
                  <span className="material-symbols-outlined text-[30px] text-[#D68B0E]">
                    {uploadingPhotos ? "hourglass_top" : "cloud_upload"}
                  </span>
                  <span className="text-[13.5px] font-extrabold text-[#17181C]">
                    {uploadingPhotos ? "Uploading photos..." : "Choose Photos"}
                  </span>
                  <span className="text-[11.5px] text-[#5C5852]">Select images from your device</span>
                </button>

                {localPhotos.length > 0 ? (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {localPhotos.map((photo, index) => (
                      <div key={`${photo.url}-${index}`} className="relative">
                        <button
                          type="button"
                          onClick={() => setActivePhotoIndex(index)}
                          aria-label={`Select sample photo ${index + 1}`}
                          className={`block h-[66px] w-[66px] overflow-hidden rounded-[9px] bg-[#FDFCF8] ${
                            activePhotoIndex === index
                              ? "border-[2.5px] border-[#D68B0E]"
                              : "border border-[#E9DCCB]"
                          }`}
                        >
                          <img
                            src={photo.url}
                            alt={photo.label || `Sample ${index + 1}`}
                            className="h-full w-full object-contain"
                          />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setLocalPhotos((curr) => {
                              const next = curr.filter((_, i) => i !== index);
                              if (activePhotoIndex >= next.length) {
                                setActivePhotoIndex(Math.max(0, next.length - 1));
                              }
                              return next;
                            })
                          }
                          aria-label={`Remove sample photo ${index + 1}`}
                          className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full border border-[#E9DCCB] bg-white text-[11px] font-bold text-[#B42318] shadow"
                        >
                          ×
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="rounded-[9px] bg-[#FDFCF8] p-3 text-[12px] text-[#6E685F]">
                    No photos uploaded yet. Select files above to preview front, back, fabric and close-up angles.
                  </p>
                )}
              </div>

              {/* Sample Specifications (Optional) */}
              <div className="rounded-[18px] border border-[#E9DCCB] bg-white p-3.5 space-y-2.5 shadow-[0_2px_6px_rgba(23,24,28,0.03)]">
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-[19px] text-[#D68B0E]">deployed_code</span>
                  <h3 className="text-[14.5px] font-extrabold text-[#17181C]">
                    Sample Specifications (Optional)
                  </h3>
                </div>
                <p className="text-[11.5px] text-[#5C5852]">
                  Add the actual sample details so the buyer can review them.
                </p>

                <div className="space-y-2">
                  <input
                    type="text"
                    value={specsDraft.fabric}
                    onChange={(e) => setSpecsDraft((s) => ({ ...s, fabric: e.target.value }))}
                    placeholder="Fabric (e.g. 100% cotton)"
                    className="h-10 w-full rounded-[10px] border border-[#E9DCCB] bg-white px-3 text-[13px] text-[#17181C] outline-none placeholder:text-[#8F877D] focus:border-[#D68B0E]"
                  />
                  <input
                    type="text"
                    value={specsDraft.color}
                    onChange={(e) => setSpecsDraft((s) => ({ ...s, color: e.target.value }))}
                    placeholder="Color (e.g. Navy Blue)"
                    className="h-10 w-full rounded-[10px] border border-[#E9DCCB] bg-white px-3 text-[13px] text-[#17181C] outline-none placeholder:text-[#8F877D] focus:border-[#D68B0E]"
                  />
                  <input
                    type="text"
                    value={specsDraft.sizes}
                    onChange={(e) => setSpecsDraft((s) => ({ ...s, sizes: e.target.value }))}
                    placeholder="Sizes (e.g. S, M, L, XL)"
                    className="h-10 w-full rounded-[10px] border border-[#E9DCCB] bg-white px-3 text-[13px] text-[#17181C] outline-none placeholder:text-[#8F877D] focus:border-[#D68B0E]"
                  />
                  <input
                    type="text"
                    value={specsDraft.finish}
                    onChange={(e) => setSpecsDraft((s) => ({ ...s, finish: e.target.value }))}
                    placeholder="Finish (e.g. Bio-washed)"
                    className="h-10 w-full rounded-[10px] border border-[#E9DCCB] bg-white px-3 text-[13px] text-[#17181C] outline-none placeholder:text-[#8F877D] focus:border-[#D68B0E]"
                  />
                </div>
              </div>

              {/* Save as Draft & Submit to Buyer Buttons */}
              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={submitting || uploadingPhotos}
                  onClick={() => void handleSaveDraft()}
                  className="flex min-h-[46px] items-center justify-center rounded-[12px] border border-[#E9DCCB] bg-white text-[13.5px] font-extrabold text-[#D68B0E] active:bg-[#FDF6EA] disabled:opacity-60"
                >
                  {submitting ? "Saving..." : "Save as Draft"}
                </button>
                <button
                  type="button"
                  disabled={submitting || uploadingPhotos}
                  onClick={() => void handleSubmitToBuyer()}
                  className="flex min-h-[46px] items-center justify-center rounded-[12px] bg-[#D68B0E] text-[13.5px] font-extrabold text-white shadow-xs active:opacity-85 disabled:opacity-60"
                >
                  {submitting ? "Submitting..." : "Submit to Buyer"}
                </button>
              </div>
            </div>
          )}

          {/* Tab 2: Buyer Reference */}
          {detailsTab === "Buyer Reference" && (
            <div className="rounded-[18px] border border-[#E9DCCB] bg-white p-4 space-y-3 shadow-[0_2px_6px_rgba(23,24,28,0.03)]">
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#6E685F]">
                Buyer&apos;s Original RFQ Reference
              </p>
              {selectedSample.rfqReferenceUrl ? (
                <img
                  src={selectedSample.rfqReferenceUrl}
                  alt="Buyer RFQ reference"
                  className="h-60 w-full rounded-xl border border-[#E9DCCB] bg-[#FDFCF8] object-contain"
                />
              ) : (
                <p className="py-6 text-center text-[13px] text-[#5C5852]">
                  Buyer did not upload a reference image with this RFQ.
                </p>
              )}
              <p className="text-[12px] leading-relaxed text-[#5C5852]">
                This is the design reference shared by the buyer. Supplier&apos;s actual sample photos are shown separately under Sample Photos.
              </p>
            </div>
          )}

          {/* Tab 3: Details */}
          {detailsTab === "Details" && (
            <div className="rounded-[18px] border border-[#E9DCCB] bg-white p-4 space-y-3 shadow-[0_2px_6px_rgba(23,24,28,0.03)]">
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#6E685F]">
                Sample Information
              </p>
              <div className="divide-y divide-[#F3EADB] text-[13px]">
                <div className="flex justify-between gap-3 py-2">
                  <span className="text-[#5C5852]">Product</span>
                  <strong className="text-right text-[#17181C]">{selectedSample.productName}</strong>
                </div>
                {!!specs.fabric && (
                  <div className="flex justify-between gap-3 py-2">
                    <span className="text-[#5C5852]">Fabric</span>
                    <strong className="text-right text-[#17181C]">{specs.fabric}</strong>
                  </div>
                )}
                {!!specs.color && (
                  <div className="flex justify-between gap-3 py-2">
                    <span className="text-[#5C5852]">Color</span>
                    <strong className="text-right text-[#17181C]">{specs.color}</strong>
                  </div>
                )}
                {!!specs.sizes && (
                  <div className="flex justify-between gap-3 py-2">
                    <span className="text-[#5C5852]">Sizes</span>
                    <strong className="text-right text-[#17181C]">{specs.sizes}</strong>
                  </div>
                )}
                {!!specs.finish && (
                  <div className="flex justify-between gap-3 py-2">
                    <span className="text-[#5C5852]">Finish</span>
                    <strong className="text-right text-[#17181C]">{specs.finish}</strong>
                  </div>
                )}
                <div className="flex justify-between gap-3 py-2">
                  <span className="text-[#5C5852]">Quantity</span>
                  <strong className="text-[#17181C]">{selectedSample.quantity}</strong>
                </div>
                <div className="flex justify-between gap-3 py-2">
                  <span className="text-[#5C5852]">Order ID</span>
                  <strong className="text-[#17181C]">
                    {selectedSample.rawSample?.purchaseOrder?.poNumber || selectedSample.orderId}
                  </strong>
                </div>
                <div className="flex justify-between gap-3 py-2">
                  <span className="text-[#5C5852]">Sample Type</span>
                  <strong className="text-[#17181C]">{selectedSample.sampleType}</strong>
                </div>
                <div className="flex justify-between gap-3 py-2">
                  <span className="text-[#5C5852]">Due Date</span>
                  <strong className="text-[#17181C]">{selectedSample.dueDate}</strong>
                </div>
                {agreedSamplePrice > 0 && (
                  <div className="flex justify-between gap-3 py-2">
                    <span className="text-[#5C5852]">Sample Price</span>
                    <strong className="text-[#17181C]">
                      ₹{agreedSamplePrice.toLocaleString("en-IN")}
                    </strong>
                  </div>
                )}
                {!!samplePaymentStatus && (
                  <div className="flex justify-between gap-3 py-2">
                    <span className="text-[#5C5852]">Sample Payment</span>
                    <span className="rounded bg-[#E8F6EF] px-2 py-0.5 text-[11px] font-extrabold text-[#008F55]">
                      {samplePaymentStatus}
                    </span>
                  </div>
                )}
              </div>

              {selectedSample.backendStatus !== "APPROVED" && agreedSamplePrice > 0 ? (
                <div className="rounded-xl border border-[#F8E0C8] bg-[#FDF6EA] p-3 space-y-1">
                  <p className="text-[11px] font-extrabold uppercase tracking-wide text-[#A85A00]">
                    Sample Price From Accepted Quotation
                  </p>
                  <p className="text-[13px] font-bold text-[#17181C]">
                    Agreed sample price: ₹{agreedSamplePrice.toLocaleString("en-IN")}
                  </p>
                  <p className="text-[11.5px] text-[#5C5852]">
                    This price was submitted with your quotation and shared with the buyer.
                  </p>
                </div>
              ) : selectedSample.backendStatus !== "APPROVED" ? (
                <div className="space-y-2 border-t border-[#F3EADB] pt-3">
                  <label className="block text-[11px] font-extrabold uppercase tracking-wide text-[#5C5852]">
                    Sample Price (INR)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="1"
                    value={samplePriceDraft}
                    onChange={(e) => setSamplePriceDraft(e.target.value)}
                    placeholder="Enter sample amount"
                    className="h-11 w-full rounded-xl border border-[#E9DCCB] bg-white px-3 text-[13.5px] text-[#17181C] outline-none focus:border-[#D68B0E]"
                  />
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void handleSetSamplePrice()}
                    className="flex h-11 w-full items-center justify-center rounded-xl bg-[#D68B0E] text-[13.5px] font-extrabold text-white disabled:opacity-60"
                  >
                    {submitting ? "Saving..." : "Set Sample Price"}
                  </button>
                </div>
              ) : null}
            </div>
          )}

          {/* Tab 4: Buyer Note */}
          {detailsTab === "Buyer Note" && (
            <div className="rounded-[18px] border border-[#E9DCCB] bg-white p-4 space-y-3 shadow-[0_2px_6px_rgba(23,24,28,0.03)]">
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#6E685F]">
                Buyer Request Notes
              </p>
              <div className="rounded-xl border border-[#E9DCCB] bg-[#FDFCF8] p-3 text-[13px] leading-relaxed text-[#3F3D39]">
                {selectedSample.buyerNote || "No buyer specifications were provided."}
              </div>

              {!!buyerFeedbackText && (
                <div className="rounded-xl border border-[#F2C6C2] bg-[#FDECEC] p-3 space-y-1">
                  <p className="text-[11px] font-extrabold uppercase tracking-wide text-[#B42318]">
                    Buyer Changes Requested
                  </p>
                  <p className="text-[13px] text-[#7A271A]">{buyerFeedbackText}</p>
                </div>
              )}

              <div className="space-y-2 pt-1">
                <label className="block text-[11px] font-extrabold uppercase tracking-wider text-[#5C5852]">
                  Your Note to the Buyer
                </label>
                <textarea
                  rows={3}
                  value={supplierNoteDraft}
                  onChange={(e) => setSupplierNoteDraft(e.target.value)}
                  placeholder="Add production progress, fabric observations or sample details..."
                  className="w-full rounded-xl border border-[#E9DCCB] bg-white p-3 text-[13px] text-[#17181C] outline-none focus:border-[#D68B0E]"
                />
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleSaveSupplierNote()}
                  className="flex h-11 w-full items-center justify-center rounded-xl bg-[#D68B0E] text-[13.5px] font-extrabold text-white disabled:opacity-60"
                >
                  {submitting ? "Saving..." : "Save Supplier Note"}
                </button>
              </div>
            </div>
          )}

          {/* Tab 5: Files */}
          {detailsTab === "Files" && (
            <div className="rounded-[18px] border border-[#E9DCCB] bg-white p-4 space-y-2.5 shadow-[0_2px_6px_rgba(23,24,28,0.03)]">
              {rawFiles.length === 0 ? (
                <p className="py-5 text-center text-[13px] text-[#5C5852]">
                  No sample files or photos have been uploaded yet.
                </p>
              ) : (
                rawFiles.map((file, idx) => {
                  const href = resolveSampleAssetUrl(file.url);
                  return (
                    <a
                      key={`${file.url}-${idx}`}
                      href={href}
                      target="_blank"
                      rel="noreferrer"
                      download={file.filename || undefined}
                      className="flex items-center gap-3 rounded-xl border border-[#E9DCCB] bg-[#FDFCF8] p-3 active:bg-[#FDF6EA]"
                    >
                      <span className="material-symbols-outlined text-[24px] text-[#D68B0E]">
                        description
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13px] font-bold text-[#17181C]">
                          {file.filename || file.label || "Sample attachment"}
                        </p>
                        <p className="text-[11px] text-[#5C5852]">
                          {file.size ? `${(file.size / 1024 / 1024).toFixed(1)} MB` : "Attachment"}
                        </p>
                      </div>
                      <span className="material-symbols-outlined text-[20px] text-[#5C5852]">
                        download
                      </span>
                    </a>
                  );
                })
              )}
            </div>
          )}

          {/* Tab 6: History */}
          {detailsTab === "History" && (
            <div className="rounded-[18px] border border-[#E9DCCB] bg-white p-4 space-y-3 shadow-[0_2px_6px_rgba(23,24,28,0.03)]">
              {historyEntries.length === 0 ? (
                <p className="py-5 text-center text-[13px] text-[#5C5852]">
                  No sample history has been recorded yet.
                </p>
              ) : (
                historyEntries.map((entry, idx) => (
                  <div key={`${entry.createdAt || ""}-${idx}`} className="flex items-start gap-3">
                    <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#D68B0E] text-white">
                      <span className="material-symbols-outlined text-[14px]">check</span>
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[13px] font-bold text-[#17181C]">
                        {entry.action || entry.status || "Sample updated"}
                      </p>
                      {!!entry.note && (
                        <p className="mt-0.5 text-[12px] text-[#5C5852]">{entry.note}</p>
                      )}
                      <p className="mt-0.5 text-[11px] text-[#8F877D]">
                        {formatDayMonthYear(entry.createdAt)}
                        {entry.actorRole ? ` • ${entry.actorRole}` : ""}
                      </p>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>

        {/* Fullscreen Photo Viewer Modal */}
        {imageViewerOpen && localPhotos.length > 0 && (
          <div className="fixed inset-0 z-[95] flex flex-col bg-[#17181C] text-white">
            <div className="flex items-center justify-between px-4 py-3 bg-black/40">
              <button
                type="button"
                onClick={() => setImageViewerOpen(false)}
                aria-label="Close photo viewer"
                className="flex h-10 w-10 items-center justify-center rounded-full bg-white/15"
              >
                <span className="material-symbols-outlined text-[22px]">close</span>
              </button>
              <span className="text-[14px] font-bold">
                {viewerIndex + 1} / {localPhotos.length}
              </span>
              <a
                href={localPhotos[viewerIndex]?.url}
                download={localPhotos[viewerIndex]?.filename || `sample-photo-${viewerIndex + 1}.jpg`}
                target="_blank"
                rel="noreferrer"
                aria-label="Download current sample photo"
                className="flex h-10 w-10 items-center justify-center rounded-full bg-white/15"
              >
                <span className="material-symbols-outlined text-[21px]">download</span>
              </a>
            </div>
            <div className="relative flex flex-1 items-center justify-center p-4">
              <img
                src={localPhotos[viewerIndex]?.url}
                alt={localPhotos[viewerIndex]?.label || "Sample photo"}
                className="max-h-full max-w-full object-contain"
              />
              {localPhotos.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      setViewerIndex((i) => (i - 1 + localPhotos.length) % localPhotos.length)
                    }
                    className="absolute left-3 flex h-10 w-10 items-center justify-center rounded-full bg-white/20"
                  >
                    <span className="material-symbols-outlined">chevron_left</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewerIndex((i) => (i + 1) % localPhotos.length)}
                    className="absolute right-3 flex h-10 w-10 items-center justify-center rounded-full bg-white/20"
                  >
                    <span className="material-symbols-outlined">chevron_right</span>
                  </button>
                </>
              )}
            </div>
            <p className="pb-6 text-center text-[13px] font-semibold text-white/90">
              {localPhotos[viewerIndex]?.label || "Sample Photo"}
            </p>
          </div>
        )}
      </section>
    );
  }

  /* ------------------------------------------------------------------------ */
  /* Screen 1: Samples Listing View                                           */
  /* ------------------------------------------------------------------------ */
  return (
    <section className={frameClass}>
      {/* Golden Hero Banner matching reference image */}
      <div className="relative overflow-hidden border-b border-[#F8E0C8] bg-gradient-to-r from-[#FFFDF9] via-[#FFF7E6] to-[#F8E0C8] px-4 py-4">
        <img
          src="https://res.cloudinary.com/yvf288wf/image/upload/v1797488612/stitchgrid/static/frontend/supplier-samples-hero-917E6AAC.jpg"
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute right-0 top-0 h-full w-[55%] object-cover object-right opacity-95"
          style={{
            WebkitMaskImage: "linear-gradient(to right, transparent 0%, black 34%)",
            maskImage: "linear-gradient(to right, transparent 0%, black 34%)",
          }}
        />
        <div className="relative z-10 max-w-[58%] space-y-1.5">
          <h1 className="text-[18px] font-semibold tracking-tight text-[#17181C] leading-tight">
            Samples
          </h1>
          <p className="text-[12.5px] leading-[17.5px] text-[#3F3D39]">
            Review prototype specifications, inspect buyer feedback, and dispatch physical samples.
          </p>
        </div>
      </div>

      <div className="px-4 pt-3 space-y-3">
        {/* Search & Filter Row */}
        <div className="flex items-center gap-2.5">
          <div className="flex min-h-[44px] flex-1 items-center gap-2 rounded-[12px] border border-[#E9DCCB] bg-white px-3 shadow-[0_1px_4px_rgba(23,24,28,0.03)]">
            <svg viewBox="0 0 24 24" className="h-[18px] w-[18px] shrink-0 text-[#D68B0E]" fill="none" aria-hidden="true">
              <path
                d="M15.5 14H14.71L14.43 13.73C15.41 12.59 16 11.11 16 9.5C16 5.91 13.09 3 9.5 3C5.91 3 3 5.91 3 9.5C3 13.09 5.91 16 9.5 16C11.11 16 12.59 15.41 13.73 14.43L14 14.71V15.5L19 20.49L20.49 19L15.5 14ZM9.5 14C7.01 14 5 11.99 5 9.5C5 7.01 7.01 5 9.5 5C11.99 5 14 7.01 14 9.5C14 11.99 11.99 14 9.5 14Z"
                fill="currentColor"
              />
            </svg>
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by sample, buyer or order..."
              aria-label="Search by sample, buyer or order"
              className="h-9 w-full min-w-0 bg-transparent text-[13px] text-[#17181C] outline-none placeholder:text-[#6E685F]"
            />
            {searchQuery.length > 0 && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="Clear search"
                className="text-[#8F877D]"
              >
                <span className="material-symbols-outlined text-[18px]">cancel</span>
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={handleOpenFilter}
            aria-label="Filter samples"
            className={`relative flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-[12px] border transition ${
              activeFilterCount > 0
                ? "border-[#D68B0E] bg-[#FDF6EA] text-[#D68B0E]"
                : "border-[#E9DCCB] bg-white text-[#3F3D39]"
            }`}
          >
            <span className="material-symbols-outlined text-[20px]">tune</span>
            {activeFilterCount > 0 && (
              <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-[#D68B0E]" />
            )}
          </button>
        </div>

        {/* Samples List */}
        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-32 animate-pulse rounded-[16px] border border-[#E9DCCB] bg-white"
              />
            ))}
          </div>
        ) : visibleSamples.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-[16px] border border-[#E9DCCB] bg-white px-5 py-8 text-center space-y-2">
            <span className="material-symbols-outlined text-[32px] text-[#8F877D]">checkroom</span>
            <p className="text-[14.5px] font-semibold text-[#17181C]">No samples found</p>
            <p className="text-[12.5px] text-[#5C5852]">
              {searchQuery || statusFilter.length > 0 || sampleTypeFilter.length > 0
                ? "Try changing your search or filters."
                : "Sample requests from buyers will appear here."}
            </p>
            {(searchQuery || statusFilter.length > 0 || sampleTypeFilter.length > 0) && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  setStatusFilter([]);
                  setSampleTypeFilter([]);
                }}
                className="mt-1 rounded-xl bg-[#FDF6EA] px-4 py-2 text-[12.5px] font-extrabold text-[#D68B0E]"
              >
                Clear Filters
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            {visibleSamples.map((sample) => {
              const hasActualSample = sample.photos.length > 0;
              const thumbUrl = hasActualSample
                ? sample.photos[0].url
                : sample.rfqReferenceUrl;

              return (
                <article
                  key={sample.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => syncDetailsState(sample)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") syncDetailsState(sample);
                  }}
                  className="flex cursor-pointer items-center gap-2.5 rounded-[18px] border border-[#E9DCCB] bg-white p-3 shadow-[0_2px_8px_rgba(23,24,28,0.04)] active:opacity-90"
                >
                  {/* Thumbnail with Actual Sample / Buyer Reference pill */}
                  <div className="relative flex h-[106px] w-[92px] shrink-0 items-center justify-center overflow-hidden rounded-[13px] border border-[#E9DCCB]/70 bg-[#FDFCF8]">
                    {thumbUrl ? (
                      <img
                        src={thumbUrl}
                        alt={sample.productName}
                        className="h-full w-full object-contain"
                      />
                    ) : (
                      <span className="material-symbols-outlined text-[36px] text-[#D68B0E]">
                        checkroom
                      </span>
                    )}
                    {thumbUrl && (
                      <span className="absolute inset-x-1 bottom-1 truncate rounded-full bg-[#17181C]/75 px-1.5 py-[2px] text-center text-[9.5px] font-extrabold text-white">
                        {hasActualSample ? "Actual Sample" : "Buyer Reference"}
                      </span>
                    )}
                  </div>

                  {/* Card Details */}
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <h2 className="line-clamp-2 text-[15px] font-extrabold leading-[1.2] text-[#17181C]">
                        {sample.productName}
                      </h2>
                      {renderStatusPill(sample.status)}
                    </div>

                    <div className="flex items-center gap-1 text-[11.5px] text-[#5C5852]">
                      <span className="material-symbols-outlined text-[14px] text-[#5C5852]">
                        apartment
                      </span>
                      <span className="truncate">
                        Buyer:{" "}
                        <strong className="font-bold text-[#17181C]">{sample.buyerName}</strong>
                      </span>
                      <svg viewBox="0 0 24 24" className="h-[13.5px] w-[13.5px] shrink-0" fill="none" aria-hidden="true">
                        <path
                          d="M23 12L20.56 9.21L20.9 5.52L17.29 4.7L15.4 1.5L12 2.96L8.6 1.5L6.71 4.69L3.1 5.5L3.44 9.2L1 12L3.44 14.79L3.1 18.49L6.71 19.31L8.6 22.5L12 21.03L15.4 22.49L17.29 19.3L20.9 18.48L20.56 14.79L23 12ZM10.09 16.72L6.29 12.91L7.77 11.43L10.09 13.76L15.94 7.89L17.42 9.37L10.09 16.72Z"
                          fill="#D68B0E"
                        />
                      </svg>
                    </div>

                    <div className="grid grid-cols-2 gap-x-2 gap-y-1 pt-0.5 text-[11px] text-[#3F3D39]">
                      <div className="flex min-w-0 items-center gap-1">
                        <span className="material-symbols-outlined text-[13.5px] text-[#5C5852]">
                          receipt_long
                        </span>
                        <strong className="truncate font-bold text-[#17181C]">{sample.orderId}</strong>
                      </div>
                      <div className="flex min-w-0 items-center gap-1">
                        <span className="material-symbols-outlined text-[13.5px] text-[#5C5852]">
                          inventory_2
                        </span>
                        <span className="truncate">
                          Qty: <strong className="font-bold text-[#17181C]">{sample.quantity}</strong>
                        </span>
                      </div>
                      <div className="flex min-w-0 items-center gap-1">
                        <span className="material-symbols-outlined text-[13.5px] text-[#5C5852]">
                          sell
                        </span>
                        <strong className="truncate font-bold text-[#17181C]">
                          {sample.sampleType}
                        </strong>
                      </div>
                      <div className="flex min-w-0 items-center gap-1">
                        <span className="material-symbols-outlined text-[13.5px] text-[#5C5852]">
                          calendar_month
                        </span>
                        <strong className="truncate font-bold text-[#17181C]">
                          {sample.dueDate}
                        </strong>
                      </div>
                    </div>
                  </div>

                  {/* Golden Right Arrow Indicator */}
                  <div className="flex shrink-0 items-center justify-center text-[#D68B0E]">
                    <svg viewBox="0 0 24 24" className="h-[21px] w-[21px]" fill="none" aria-hidden="true">
                      <path
                        d="M10 6L8.59 7.41L13.17 12L8.59 16.59L10 18L16 12L10 6Z"
                        fill="currentColor"
                      />
                    </svg>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Filter Popup / Modal matching Mobile App Filter Sheet */}
      {filterOpen && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-[#17181C]/45 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setFilterOpen(false)}
        >
          <div
            className="w-full max-w-[340px] max-h-[82vh] flex flex-col rounded-[16px] border border-[#F8E0C8] bg-white p-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-2 border-b border-[#F3EADB]">
              <h3 className="text-[17px] font-extrabold text-[#17181C]">Filter Samples</h3>
              <button
                type="button"
                onClick={() => setFilterOpen(false)}
                aria-label="Close filter popup"
                className="text-[#5C5852]"
              >
                <span className="material-symbols-outlined text-[21px]">close</span>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto py-2 space-y-3">
              <div>
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#6E685F] mb-1.5">
                  Filter by Status
                </p>
                <button
                  type="button"
                  onClick={() => setDraftStatusFilter([])}
                  className="flex w-full items-center gap-2.5 py-1.5 text-left"
                >
                  <span
                    className={`material-symbols-outlined text-[20px] ${
                      draftStatusFilter.length === 0 ? "text-[#D68B0E]" : "text-[#6E685F]"
                    }`}
                  >
                    {draftStatusFilter.length === 0 ? "check_box" : "check_box_outline_blank"}
                  </span>
                  <span
                    className={`text-[13px] ${
                      draftStatusFilter.length === 0
                        ? "font-bold text-[#D68B0E]"
                        : "text-[#3F3D39]"
                    }`}
                  >
                    All
                  </span>
                </button>
                {SUPPLIER_STATUS_FILTERS.map((st) => {
                  const checked = draftStatusFilter.includes(st);
                  return (
                    <button
                      key={st}
                      type="button"
                      onClick={() =>
                        setDraftStatusFilter((curr) =>
                          curr.includes(st) ? curr.filter((x) => x !== st) : [...curr, st]
                        )
                      }
                      className="flex w-full items-center gap-2.5 py-1.5 text-left"
                    >
                      <span
                        className={`material-symbols-outlined text-[20px] ${
                          checked ? "text-[#D68B0E]" : "text-[#6E685F]"
                        }`}
                      >
                        {checked ? "check_box" : "check_box_outline_blank"}
                      </span>
                      <span
                        className={`text-[13px] ${
                          checked ? "font-bold text-[#D68B0E]" : "text-[#3F3D39]"
                        }`}
                      >
                        {st}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div>
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#6E685F] mb-1.5">
                  Sample Type
                </p>
                <button
                  type="button"
                  onClick={() => setDraftTypeFilter([])}
                  className="flex w-full items-center gap-2.5 py-1.5 text-left"
                >
                  <span
                    className={`material-symbols-outlined text-[20px] ${
                      draftTypeFilter.length === 0 ? "text-[#D68B0E]" : "text-[#6E685F]"
                    }`}
                  >
                    {draftTypeFilter.length === 0 ? "check_box" : "check_box_outline_blank"}
                  </span>
                  <span
                    className={`text-[13px] ${
                      draftTypeFilter.length === 0
                        ? "font-bold text-[#D68B0E]"
                        : "text-[#3F3D39]"
                    }`}
                  >
                    All
                  </span>
                </button>
                {SAMPLE_TYPE_FILTERS.map((type) => {
                  const checked = draftTypeFilter.includes(type);
                  return (
                    <button
                      key={type}
                      type="button"
                      onClick={() =>
                        setDraftTypeFilter((curr) =>
                          curr.includes(type) ? curr.filter((x) => x !== type) : [...curr, type]
                        )
                      }
                      className="flex w-full items-center gap-2.5 py-1.5 text-left"
                    >
                      <span
                        className={`material-symbols-outlined text-[20px] ${
                          checked ? "text-[#D68B0E]" : "text-[#6E685F]"
                        }`}
                      >
                        {checked ? "check_box" : "check_box_outline_blank"}
                      </span>
                      <span
                        className={`text-[13px] ${
                          checked ? "font-bold text-[#D68B0E]" : "text-[#3F3D39]"
                        }`}
                      >
                        {type}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div>
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#6E685F] mb-1.5">
                  Sort By
                </p>
                {(
                  [
                    { label: "Newest First", value: "newest" },
                    { label: "Oldest First", value: "oldest" },
                  ] as const
                ).map((item) => {
                  const active = draftSortBy === item.value;
                  return (
                    <button
                      key={item.value}
                      type="button"
                      onClick={() => setDraftSortBy(item.value)}
                      className="flex w-full items-center gap-2.5 py-1.5 text-left"
                    >
                      <span
                        className={`material-symbols-outlined text-[20px] ${
                          active ? "text-[#D68B0E]" : "text-[#6E685F]"
                        }`}
                      >
                        {active ? "radio_button_checked" : "radio_button_unchecked"}
                      </span>
                      <span
                        className={`text-[13px] ${
                          active ? "font-bold text-[#D68B0E]" : "text-[#3F3D39]"
                        }`}
                      >
                        {item.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#F3EADB]">
              <button
                type="button"
                onClick={() => {
                  setDraftStatusFilter([]);
                  setDraftTypeFilter([]);
                  setDraftSortBy("newest");
                }}
                className="h-10 rounded-lg border border-[#E9DCCB] bg-white px-4 text-[13px] font-bold text-[#3F3D39]"
              >
                Reset
              </button>
              <button
                type="button"
                onClick={() => {
                  setStatusFilter(draftStatusFilter);
                  setSampleTypeFilter(draftTypeFilter);
                  setSortBy(draftSortBy);
                  setFilterOpen(false);
                }}
                className="h-10 rounded-lg bg-[#D68B0E] px-5 text-[13px] font-bold text-white"
              >
                Apply
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
