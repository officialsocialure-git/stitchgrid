"use client";

import React, { useEffect, useRef, useState } from "react";
import { api } from "@/services/api";
import { resolveSupplierOrderImage } from "./supplierOrderService";

const CHECKS = [
  ["fabricQuality", "Fabric quality checked"],
  ["stitching", "Stitching and seams checked"],
  ["measurements", "Measurements verified"],
  ["colorAndFinishing", "Color and finishing checked"],
  ["buttonsZippersAccessories", "Buttons, zippers and accessories checked"],
  ["defectsInspected", "Defects inspected"],
] as const;

type Props = {
  visible: boolean;
  orderId: string;
  poNumber: string;
  onClose: () => void;
  onSubmitted: () => void;
};

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Unable to read selected photo."));
    reader.readAsDataURL(file);
  });
}

export function SupplierQcSubmitModal({
  visible,
  orderId,
  poNumber,
  onClose,
  onSubmitted,
}: Props) {
  const [total, setTotal] = useState("");
  const [inspected, setInspected] = useState("");
  const [passed, setPassed] = useState("");
  const [defective, setDefective] = useState("0");
  const [remarks, setRemarks] = useState("");
  const [checklist, setChecklist] = useState<Record<string, boolean>>({});
  const [photos, setPhotos] = useState<string[]>([]);
  const [defectPhotos, setDefectPhotos] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [formError, setFormError] = useState("");

  const photoInputRef = useRef<HTMLInputElement>(null);
  const defectInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!visible) return;
    setFormError("");
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [visible, onClose]);

  if (!visible) return null;

  const uploadPhotos = async (fileList: FileList | null, optional = false) => {
    if (!fileList?.length) return;
    const current = optional ? defectPhotos : photos;
    const maxCount = optional ? 8 : 12;
    const files = Array.from(fileList).slice(0, Math.max(0, maxCount - current.length));
    if (!files.length) return;

    setUploading(true);
    setFormError("");
    try {
      const urls: string[] = [];
      for (let i = 0; i < files.length; i += 1) {
        const file = files[i];
        const data = await readFileAsDataUrl(file);
        const uploaded = await api.post<{ url: string }>("/upload", {
          filename: file.name || `qc-${Date.now()}-${i}.jpg`,
          data,
          label: optional ? "QC Defect Photo" : "QC Inspection Photo",
        });
        urls.push(resolveSupplierOrderImage(uploaded.url));
      }
      if (optional) {
        setDefectPhotos((prev) => [...prev, ...urls].slice(0, 8));
      } else {
        setPhotos((prev) => [...prev, ...urls].slice(0, 12));
      }
    } catch (e) {
      setFormError(e instanceof Error ? e.message : "Unable to upload photos.");
    } finally {
      setUploading(false);
    }
  };

  const resetForm = () => {
    setTotal("");
    setInspected("");
    setPassed("");
    setDefective("0");
    setRemarks("");
    setChecklist({});
    setPhotos([]);
    setDefectPhotos([]);
    setFormError("");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError("");
    const values = [total, inspected, passed, defective].map((v) => Number(v));
    const [t, i, p, d] = values;

    if (
      values.some((v) => !Number.isInteger(v) || v < 0) ||
      t < 1 ||
      i < 1 ||
      i > t ||
      p + d !== i
    ) {
      setFormError(
        "Check quantities: Enter valid whole numbers. Passed + defective must equal inspected, and inspected cannot exceed total."
      );
      return;
    }
    if (photos.length === 0) {
      setFormError("QC photos required: Please attach at least one inspection photo.");
      return;
    }
    if (CHECKS.some(([key]) => !checklist[key])) {
      setFormError("Checklist incomplete: Please confirm every required quality checklist item.");
      return;
    }

    try {
      setBusy(true);
      await api.post(`/orders/${encodeURIComponent(orderId)}/quality-checks`, {
        totalQuantity: t,
        inspectedQuantity: i,
        passedQuantity: p,
        defectiveQuantity: d,
        checklist,
        photos,
        ...(defectPhotos.length ? { defectivePhotos: defectPhotos } : {}),
        remarks: remarks.trim() || undefined,
      });
      if (typeof window !== "undefined") {
        window.alert("QC report submitted. Buyer has been notified and can now review your report.");
      }
      resetForm();
      onSubmitted();
      onClose();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Unable to submit QC report.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[95] flex items-end justify-center bg-[#0F172A]/50 sm:items-center sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label={`Submit Quality Check for PO ${poNumber}`}
      onClick={onClose}
    >
      <div
        className="w-full max-w-[520px] max-h-[94dvh] flex flex-col rounded-t-[24px] sm:rounded-[24px] bg-white px-5 pt-5 pb-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            <h2 className="text-[20px] font-extrabold text-[#17181C] leading-tight">
              Submit Quality Check
            </h2>
            <p className="mt-1 text-[12px] text-[#5C5852]">PO #{poNumber}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="flex h-9 w-9 items-center justify-center rounded-full text-[#5C5852] active:bg-[#FDF6EA]"
          >
            <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" aria-hidden="true">
              <path
                d="M19 6.41L17.59 5L12 10.59L6.41 5L5 6.41L10.59 12L5 17.59L6.41 19L12 13.41L17.59 19L19 17.59L13.41 12L19 6.41Z"
                fill="currentColor"
              />
            </svg>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto pr-0.5 pb-4">
          {formError && (
            <div className="mb-3 rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-3 text-[12px] font-semibold text-[#B91C1C]">
              {formError}
            </div>
          )}

          <h3 className="text-[15px] font-extrabold text-[#17181C] mt-1 mb-2.5">
            Production quantities
          </h3>
          {(
            [
              ["Total quantity produced", total, setTotal],
              ["Quantity inspected", inspected, setInspected],
              ["Quantity passed", passed, setPassed],
              ["Defective quantity", defective, setDefective],
            ] as const
          ).map(([label, value, setter]) => (
            <div key={label} className="mb-2.5">
              <label className="block text-[12px] font-bold text-[#3F3D39] mb-1.5">{label}</label>
              <input
                type="number"
                inputMode="numeric"
                min={0}
                value={value}
                onChange={(e) => setter(e.target.value)}
                placeholder="0"
                className="w-full rounded-[11px] border border-[#E9DCCB] bg-white px-3 py-2.5 text-[14px] text-[#17181C] outline-none focus:border-[#D68B0E]"
              />
            </div>
          ))}
          <p className="text-[11px] leading-[16px] text-[#5C5852]">
            Passed + defective quantity must equal inspected quantity.
          </p>

          <h3 className="text-[15px] font-extrabold text-[#17181C] mt-[18px] mb-2">
            Quality checklist
          </h3>
          <div>
            {CHECKS.map(([key, label]) => {
              const checked = !!checklist[key];
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setChecklist((prev) => ({ ...prev, [key]: !prev[key] }))}
                  className="flex min-h-[42px] w-full items-center gap-2.5 text-left"
                >
                  <svg
                    viewBox="0 0 24 24"
                    className="h-[22px] w-[22px] shrink-0"
                    fill="none"
                    aria-hidden="true"
                  >
                    {checked ? (
                      <path
                        d="M19 3H5C3.89 3 3 3.9 3 5V19C3 20.1 3.89 21 5 21H19C20.11 21 21 20.1 21 19V5C21 3.9 20.11 3 19 3ZM10 17L5 12L6.41 10.59L10 14.17L17.59 6.58L19 8L10 17Z"
                        fill="#D68B0E"
                      />
                    ) : (
                      <path
                        d="M19 5V19H5V5H19ZM19 3H5C3.9 3 3 3.9 3 5V19C3 20.1 3.9 21 5 21H19C20.1 21 21 20.1 21 19V5C21 3.9 20.1 3 19 3Z"
                        fill="#8F877D"
                      />
                    )}
                  </svg>
                  <span className="text-[13px] font-semibold text-[#3F3D39]">{label}</span>
                </button>
              );
            })}
          </div>

          <h3 className="text-[15px] font-extrabold text-[#17181C] mt-[18px] mb-1.5">
            QC inspection photos <span className="text-[#D92D20]">*Required</span>
          </h3>
          <p className="mb-2 text-[11px] leading-[16px] text-[#5C5852]">
            Add clear photos showing overall garment quality and close-up inspection.
          </p>
          <input
            ref={photoInputRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => {
              void uploadPhotos(e.target.files, false);
              e.target.value = "";
            }}
          />
          <button
            type="button"
            onClick={() => photoInputRef.current?.click()}
            disabled={uploading}
            className="flex h-[46px] w-full items-center justify-center gap-2 rounded-[11px] border border-dashed border-[#E9DCCB] bg-[#FDFCF8] text-[13px] font-extrabold text-[#D68B0E] disabled:opacity-60"
          >
            <svg viewBox="0 0 24 24" className="h-[21px] w-[21px]" fill="none" aria-hidden="true">
              <path
                d="M21 6H17.83L16 4H10V6H15.12L16.95 8H21V20H5V11H3V20C3 21.1 3.9 22 5 22H21C22.1 22 23 21.1 23 20V8C23 6.9 22.1 6 21 6ZM8 14C8 16.76 10.24 19 13 19C15.76 19 18 16.76 18 14C18 11.24 15.76 9 13 9C10.24 9 8 11.24 8 14ZM13 11C14.65 11 16 12.35 16 14C16 15.65 14.65 17 13 17C11.35 17 10 15.65 10 14C10 12.35 11.35 11 13 11ZM5 6H8V4H5V1H3V4H0V6H3V9H5V6Z"
                fill="#D68B0E"
              />
            </svg>
            {uploading ? "Uploading..." : "Add QC photos"}
          </button>
          {photos.length > 0 && (
            <div className="mt-2.5 flex flex-wrap gap-2">
              {photos.map((url, idx) => (
                <div key={`${url}-${idx}`} className="relative h-[68px] w-[68px]">
                  <img
                    src={url}
                    alt={`QC photo ${idx + 1}`}
                    className="h-[68px] w-[68px] rounded-[9px] bg-[#FDFCF8] object-cover border border-[#E9DCCB]"
                  />
                  <button
                    type="button"
                    onClick={() => setPhotos((prev) => prev.filter((_, j) => j !== idx))}
                    aria-label="Remove photo"
                    className="absolute -right-1.5 -top-1.5 flex h-[21px] w-[21px] items-center justify-center rounded-full bg-[#D92D20] text-[12px] font-bold text-white"
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          )}

          <h3 className="text-[15px] font-extrabold text-[#17181C] mt-[18px] mb-2">
            Defect evidence <span className="text-[11px] font-medium text-[#5C5852]">(Optional)</span>
          </h3>
          <input
            ref={defectInputRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => {
              void uploadPhotos(e.target.files, true);
              e.target.value = "";
            }}
          />
          <button
            type="button"
            onClick={() => defectInputRef.current?.click()}
            disabled={uploading}
            className="flex h-[46px] w-full items-center justify-center gap-2 rounded-[11px] border border-dashed border-[#E9DCCB] bg-[#FDFCF8] text-[13px] font-extrabold text-[#D68B0E] disabled:opacity-60"
          >
            <svg viewBox="0 0 24 24" className="h-[21px] w-[21px]" fill="none" aria-hidden="true">
              <path
                d="M21 19V5C21 3.9 20.1 3 19 3H5C3.9 3 3 3.9 3 5V19C3 20.1 3.9 21 5 21H19C20.1 21 21 20.1 21 19ZM8.5 13.5L11 16.51L14.5 12L19 18H5L8.5 13.5Z"
                fill="#D68B0E"
              />
            </svg>
            Add defective-item photos
          </button>
          {defectPhotos.length > 0 && (
            <div className="mt-2.5 flex flex-wrap gap-2">
              {defectPhotos.map((url, idx) => (
                <div key={`${url}-${idx}`} className="relative h-[68px] w-[68px]">
                  <img
                    src={url}
                    alt={`Defect evidence ${idx + 1}`}
                    className="h-[68px] w-[68px] rounded-[9px] bg-[#FDFCF8] object-cover border border-[#E9DCCB]"
                  />
                  <button
                    type="button"
                    onClick={() => setDefectPhotos((prev) => prev.filter((_, j) => j !== idx))}
                    aria-label="Remove defect photo"
                    className="absolute -right-1.5 -top-1.5 flex h-[21px] w-[21px] items-center justify-center rounded-full bg-[#D92D20] text-[12px] font-bold text-white"
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          )}

          <h3 className="text-[15px] font-extrabold text-[#17181C] mt-[18px] mb-2">
            Supplier remarks <span className="text-[11px] font-medium text-[#5C5852]">(Optional)</span>
          </h3>
          <textarea
            value={remarks}
            onChange={(e) => setRemarks(e.target.value)}
            placeholder="Add inspection observations..."
            className="min-h-[82px] w-full rounded-[11px] border border-[#E9DCCB] bg-white px-3 py-2.5 text-[14px] text-[#17181C] outline-none focus:border-[#D68B0E]"
          />

          <button
            type="submit"
            disabled={busy || uploading}
            className="mt-[22px] flex h-[50px] w-full items-center justify-center rounded-[13px] bg-[#D68B0E] text-[14px] font-extrabold text-white disabled:opacity-60"
          >
            {busy ? "Submitting..." : "Submit QC Report"}
          </button>
        </form>
      </div>
    </div>
  );
}
