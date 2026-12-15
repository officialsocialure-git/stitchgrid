"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import { api } from "@/services/api";
import { API_BASE_URL } from "@/constants";

type Props = { onClose: () => void; onSuccess: () => void };
type SectionKey = "product" | "quantity" | "delivery";
type UploadFile = { file: File; preview: string };

const CATEGORIES = ["Garment (Apparel)", "Fabric (Textiles & Knits)", "Trims & Accessories", "Job Work & Processing"];
const PRODUCT_TYPES: Record<string, string[]> = {
  "Garment (Apparel)": ["T-Shirt", "Hoodie / Sweatshirt", "Polo Shirt", "Shirts / Tops", "Trousers / Joggers", "Activewear", "Custom Garment"],
  "Fabric (Textiles & Knits)": ["Cotton Fabric", "Single Jersey", "Fleece", "Denim", "Polyester Fabric", "Custom Fabric"],
  "Trims & Accessories": ["Labels", "Buttons", "Zippers", "Elastic", "Threads", "Packaging"],
  "Job Work & Processing": ["Cutting", "Stitching", "Printing", "Embroidery", "Washing", "Finishing", "Packing"],
};
const UNITS = ["Pieces", "Meters", "Kg", "Sets"];
const EMPTY_SIZES = { S: "", M: "", L: "", XL: "", XXL: "" };

function fileAsDataUrl(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => typeof reader.result === "string" ? resolve(reader.result) : reject(new Error("Unable to read selected image."));
    reader.onerror = () => reject(new Error("Unable to read selected image."));
    reader.readAsDataURL(file);
  });
}

function Field({ label, required, children }: { label: string; required?: boolean; children: React.ReactNode }) {
  return <label className="block min-w-0 space-y-[7px]"><span className="block text-[13px] font-bold leading-[19px] text-[#17181C]">{label}{required && <span className="text-[#D92D20]"> *</span>}</span>{children}</label>;
}
const inputClass = "h-[48px] w-full rounded-[12px] border border-[#E9DCCB] bg-white px-[13px] text-[14px] text-[#17181C] outline-none placeholder:text-[#8F877D] focus:border-[#D68B0E] focus:ring-2 focus:ring-[#D68B0E]/15";
const selectClass = "h-[49px] w-full appearance-none rounded-[12px] border border-[#E9DCCB] bg-white px-[13px] text-[14px] text-[#17181C] outline-none focus:border-[#D68B0E] focus:ring-2 focus:ring-[#D68B0E]/15";

function Section({ title, icon, expanded, onToggle, children }: { title: string; icon: string; expanded: boolean; onToggle: () => void; children: React.ReactNode }) {
  return <section className="rounded-[21px] border border-[#E9DCCB] bg-white p-[14px]">
    <button type="button" onClick={onToggle} aria-expanded={expanded} className="flex min-h-[34px] w-full items-center justify-between text-left">
      <span className="flex items-center gap-[11px]"><span className="material-symbols-outlined text-[25px] text-[#D68B0E]">{icon}</span><span className="text-[16px] font-bold text-[#17181C]">{title}</span></span>
      <span className="material-symbols-outlined text-[23px] text-[#8F877D]">{expanded ? "expand_less" : "expand_more"}</span>
    </button>
    {expanded && <div className="space-y-[13px] pt-3">{children}</div>}
  </section>;
}

export default function MobileBuyerCreateRfqModal({ onClose, onSuccess }: Props) {
  const { membership } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [productType, setProductType] = useState("T-Shirt");
  const [fabricSpec, setFabricSpec] = useState("");
  const [colors, setColors] = useState<string[]>([]);
  const [newColor, setNewColor] = useState("");
  const [addingColor, setAddingColor] = useState(false);
  const [upload, setUpload] = useState<UploadFile | null>(null);
  const [totalQuantity, setTotalQuantity] = useState("5000");
  const [unit, setUnit] = useState("Pieces");
  const [sizes, setSizes] = useState(EMPTY_SIZES);
  const [details, setDetails] = useState("");
  const [deliveryDate, setDeliveryDate] = useState("");
  const [deliveryLocation, setDeliveryLocation] = useState("");
  const [quoteDeadline, setQuoteDeadline] = useState("");
  const [expanded, setExpanded] = useState<Record<SectionKey, boolean>>({ product: true, quantity: true, delivery: true });
  const [submitting, setSubmitting] = useState(false);
  const [submitMode, setSubmitMode] = useState<"PUBLISH" | "DRAFT">("PUBLISH");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const sizeSum = useMemo(() => Object.values(sizes).reduce((sum, value) => sum + (Number(value) || 0), 0), [sizes]);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = previousOverflow; };
  }, []);

  useEffect(() => {
    return () => { if (upload?.preview) URL.revokeObjectURL(upload.preview); };
  }, [upload]);

  const close = () => {
    if (submitting) return;
    onClose();
  };
  const toggle = (key: SectionKey) => setExpanded((prev) => ({ ...prev, [key]: !prev[key] }));

  const addColor = () => {
    const value = newColor.trim();
    if (value && !colors.some((color) => color.toLowerCase() === value.toLowerCase())) setColors((prev) => [...prev, value]);
    setNewColor("");
    setAddingColor(false);
  };

  const handleFile = (file?: File) => {
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setError("Please choose a JPG, PNG or WEBP image.");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError("Please select an image smaller than 10 MB.");
      return;
    }
    setError("");
    setUpload({ file, preview: URL.createObjectURL(file) });
  };

  const submit = async (mode: "PUBLISH" | "DRAFT") => {
    setError("");
    setSuccess("");
    const orgId = membership?.organizationId || membership?.organization?.id;
    if (!orgId) { setError("Buyer organization membership was not found. Please sign in again."); return; }
    if (title.trim().length < 3) { setError("Please enter an RFQ title with at least 3 characters."); return; }
    if (!Number.isInteger(Number(totalQuantity)) || Number(totalQuantity) <= 0) { setError("Total quantity must be greater than 0."); return; }
    if (mode === "PUBLISH") {
      if (!fabricSpec.trim()) { setError("Please specify the Fabric / Material specification."); return; }
      if (!deliveryLocation.trim()) { setError("Please enter the delivery location."); return; }
      if (!details.trim()) { setError("Please enter the requirement details."); return; }
      if (!deliveryDate) { setError("Please select a target delivery date."); return; }
      if (!quoteDeadline) { setError("Please select a quote submission deadline."); return; }
    }

    try {
      setSubmitting(true);
      setSubmitMode(mode);
      const sizesString = `S:${sizes.S || 0}, M:${sizes.M || 0}, L:${sizes.L || 0}, XL:${sizes.XL || 0}, XXL:${sizes.XXL || 0}`;
      const colorString = colors.join(", ");
      const description = [
        details.trim(),
        `Sizes: ${sizesString}`,
        `Colorways: ${colorString}`,
        `Delivery Location: ${deliveryLocation.trim()}`,
        `Quote Deadline: ${quoteDeadline}`,
      ].filter(Boolean).join(" | ");

      let sampleImageUrl: string | undefined;
      if (upload) {
        const data = await fileAsDataUrl(upload.file);
        const uploaded = await api.post<{ url: string }>("/upload", {
          filename: upload.file.name,
          data,
          label: "RFQ_SAMPLE_IMAGE",
        });
        sampleImageUrl = uploaded.url.startsWith("http")
          ? uploaded.url
          : `${API_BASE_URL.replace(/\/api\/?$/, "")}${uploaded.url.startsWith("/") ? "" : "/"}${uploaded.url}`;
      }

      const targetDate = deliveryDate ? new Date(`${deliveryDate}T12:00:00`).toISOString() : undefined;
      await api.post("/rfqs", {
        buyerOrgId: orgId,
        title: title.trim(),
        sampleImageUrl,
        garmentType: productType || category,
        fabricSpec: fabricSpec.trim(),
        targetQuantity: Number(totalQuantity),
        targetDate,
        status: mode === "DRAFT" ? "DRAFT" : "OPEN",
        description,
        items: [{
          name: `${productType} - ${title.trim()}`,
          description: `Fabric: ${fabricSpec}. Colors: ${colorString}. Sizes: ${sizesString}. Location: ${deliveryLocation}`,
          quantity: Number(totalQuantity),
          unit: unit.toLowerCase(),
        }],
      });
      setSuccess(mode === "DRAFT" ? "RFQ saved as draft successfully!" : "RFQ published successfully! Verified suppliers can now submit quotations.");
      window.setTimeout(() => {
        onSuccess();
        onClose();
      }, 900);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to submit RFQ. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const updateDate = (value: string, setter: (value: string) => void) => setter(value);

  return <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/50 px-[15px] py-[70px] md:hidden" role="dialog" aria-modal="true" aria-labelledby="mobile-rfq-title">
    <div className="flex h-full max-h-[calc(100dvh-86px)] w-full max-w-[680px] flex-col overflow-hidden rounded-[27px] border border-[#E9DCCB] bg-white px-[15px] pb-3 pt-4 shadow-2xl">
      <header className="flex shrink-0 items-start gap-[9px] border-b border-[#FDFCF8] pb-[14px]">
        <div className="flex min-w-0 flex-1 items-center gap-[11px]">
          <div className="flex h-[47px] w-[47px] shrink-0 items-center justify-center rounded-[16px] bg-[#FFF7EA]"><span className="material-symbols-outlined text-[27px] text-[#D68B0E]">assignment</span></div>
          <div className="min-w-0 flex-1">
            <h2 id="mobile-rfq-title" className="text-[20px] font-bold leading-[25px] text-[#17181C]">Post New RFQ</h2>
            <p className="mt-[3px] text-[13px] leading-[19px] text-[#5C5852]">Publish your sourcing requirement and receive quotes from verified suppliers.</p>
          </div>
        </div>
        <button type="button" onClick={close} disabled={submitting} aria-label="Close RFQ form" className="flex h-[48px] w-[38px] shrink-0 items-center justify-center text-[#8F877D] disabled:opacity-40"><span className="material-symbols-outlined text-[27px]">close</span></button>
      </header>

      {error && <div className="mt-2 flex shrink-0 items-start gap-2 rounded-[11px] bg-[#FFF1F0] p-[10px] text-[13px] leading-[17px] text-[#B42318]"><span className="material-symbols-outlined text-[19px]">error_outline</span><span>{error}</span></div>}
      {success && <div className="mt-2 flex shrink-0 items-start gap-2 rounded-[11px] bg-[#E8F6EF] p-[10px] text-[13px] leading-[17px] font-bold text-[#008F55]"><span className="material-symbols-outlined text-[19px]">check_circle</span><span>{success}</span></div>}

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain py-[14px] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <div className="space-y-[13px]">
          <Section title="Product Details" icon="checkroom" expanded={expanded.product} onToggle={() => toggle("product")}>
            <Field label="RFQ Title" required><input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. 5,000 Oversized T-Shirts" className={inputClass} /></Field>
            <Field label="Product Category" required><div className="relative"><select value={category} onChange={(e) => { setCategory(e.target.value); setProductType(PRODUCT_TYPES[e.target.value][0]); }} className={`${selectClass} pl-10 pr-10`}>{CATEGORIES.map((value) => <option key={value}>{value}</option>)}</select><span className="material-symbols-outlined pointer-events-none absolute left-[13px] top-1/2 -translate-y-1/2 text-[23px] text-[#D68B0E]">checkroom</span><span className="material-symbols-outlined pointer-events-none absolute right-[13px] top-1/2 -translate-y-1/2 text-[22px] text-[#8F877D]">expand_more</span></div></Field>
            <Field label="Product Type" required><div className="relative"><select value={productType} onChange={(e) => setProductType(e.target.value)} className={`${selectClass} pr-10`}>{PRODUCT_TYPES[category].map((value) => <option key={value}>{value}</option>)}</select><span className="material-symbols-outlined pointer-events-none absolute right-[13px] top-1/2 -translate-y-1/2 text-[22px] text-[#8F877D]">expand_more</span></div></Field>
            <Field label="Fabric / Material Specification" required><input value={fabricSpec} onChange={(e) => setFabricSpec(e.target.value)} placeholder="e.g. 240 GSM, 100% Cotton Single Jersey" className={inputClass} /></Field>
            <Field label="Colorways"><div className="min-h-[64px] space-y-[9px] rounded-[14px] border border-[#E9DCCB] p-[10px]">
              {!!colors.length && <div className="flex flex-wrap gap-[7px]">{colors.map((color) => <span key={color} className="inline-flex items-center gap-[5px] rounded-[9px] bg-[#F8E0C8] px-[10px] py-[7px] text-[13px] text-[#17181C]">{color}<button type="button" aria-label={`Remove ${color}`} onClick={() => setColors((prev) => prev.filter((item) => item !== color))} className="text-[#6E685F]"><span className="material-symbols-outlined text-[15px]">close</span></button></span>)}</div>}
              {addingColor ? <div className="flex items-center gap-2"><input autoFocus value={newColor} onChange={(e) => setNewColor(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addColor(); } }} placeholder="Color name" className="h-9 min-w-0 flex-1 rounded-[9px] border border-[#E9DCCB] px-2 text-[13px] outline-none focus:border-[#D68B0E]" /><button type="button" onClick={addColor} className="text-[13px] font-bold text-[#B87409]">Add</button><button type="button" onClick={() => setAddingColor(false)} className="text-[#6E685F]"><span className="material-symbols-outlined text-[19px]">close</span></button></div> : <button type="button" onClick={() => setAddingColor(true)} className="flex items-center gap-[5px] py-[3px] text-[14px] font-bold text-[#B87409]"><span className="material-symbols-outlined text-[22px]">add</span>Add Color</button>}
            </div></Field>
            <Field label="Upload Sample / Product Photo (Optional)"><input ref={fileInputRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => handleFile(e.target.files?.[0])} /><button type="button" onClick={() => fileInputRef.current?.click()} className="flex min-h-[76px] w-full items-center gap-3 rounded-[14px] border border-[#E9DCCB] bg-[#FDFCF8] p-3 text-left">{upload ? <img src={upload.preview} alt="Selected sample" className="h-[58px] w-[58px] shrink-0 rounded-[10px] object-cover" /> : <span className="flex h-[43px] w-[43px] shrink-0 items-center justify-center rounded-[13px] bg-[#FFF7EA]"><span className="material-symbols-outlined text-[26px] text-[#D68B0E]">add_photo_alternate</span></span>}<span className="min-w-0"><span className="block truncate text-[14px] font-semibold text-[#17181C]">{upload?.file.name || "Choose sample photo"}</span><span className="mt-1 block text-[13px] leading-[18px] text-[#8F877D]">This exact photo will appear on your My Requests card. JPG, PNG or WEBP · Max 10 MB.</span></span></button></Field>
          </Section>

          <Section title="Quantity & Specifications" icon="layers" expanded={expanded.quantity} onToggle={() => toggle("quantity")}>
            <Field label="Total Quantity" required><input inputMode="numeric" value={totalQuantity} onChange={(e) => setTotalQuantity(e.target.value.replace(/[^0-9]/g, ""))} placeholder="5000" className={inputClass} /></Field>
            <Field label="Unit" required><div className="relative"><select value={unit} onChange={(e) => setUnit(e.target.value)} className={`${selectClass} pr-10`}>{UNITS.map((value) => <option key={value}>{value}</option>)}</select><span className="material-symbols-outlined pointer-events-none absolute right-[13px] top-1/2 -translate-y-1/2 text-[22px] text-[#8F877D]">expand_more</span></div></Field>
            <div className="space-y-[10px]">
              <div className="flex flex-wrap items-center justify-between gap-2"><span className="text-[13px] font-bold text-[#17181C]">Size-wise Quantity (Optional)</span><button type="button" onClick={() => setTotalQuantity(String(sizeSum))} className="min-h-[36px] text-[13px] font-bold text-[#B87409]">Set Total to {sizeSum.toLocaleString("en-IN")}</button></div>
              <div className="grid grid-cols-4 gap-2">{(["S", "M", "L", "XL"] as const).map((size) => <label key={size} className="flex min-w-0 flex-col items-center gap-[5px]"><span className="text-[13px] font-bold text-[#5C5852]">{size}</span><input inputMode="numeric" value={sizes[size]} onChange={(e) => setSizes((prev) => ({ ...prev, [size]: e.target.value.replace(/[^0-9]/g, "") }))} className="h-[48px] w-full rounded-[10px] border border-[#E9DCCB] px-1 text-center text-[13px] font-bold text-[#17181C] outline-none focus:border-[#D68B0E]" /></label>)}
              <label className="col-span-4 mx-auto flex w-[calc(50%-4px)] flex-col items-center gap-[5px]"><span className="text-[13px] font-bold text-[#5C5852]">XXL</span><input inputMode="numeric" value={sizes.XXL} onChange={(e) => setSizes((prev) => ({ ...prev, XXL: e.target.value.replace(/[^0-9]/g, "") }))} className="h-[48px] w-full rounded-[10px] border border-[#E9DCCB] px-1 text-center text-[13px] font-bold text-[#17181C] outline-none focus:border-[#D68B0E]" /></label></div>
            </div>
            <Field label="Requirement Details" required><div><div className="mb-1 flex justify-end text-[12px] text-[#8F877D]">{details.length} / 500</div><textarea value={details} onChange={(e) => setDetails(e.target.value.slice(0, 500))} maxLength={500} rows={4} placeholder="Sample, quality, packaging and additional requirements..." className="min-h-[100px] w-full resize-y rounded-[12px] border border-[#E9DCCB] bg-white px-[13px] py-3 text-[14px] leading-[21px] text-[#17181C] outline-none placeholder:text-[#8F877D] focus:border-[#D68B0E]" /></div></Field>
          </Section>

          <Section title="Delivery & Publish" icon="local_shipping" expanded={expanded.delivery} onToggle={() => toggle("delivery")}>
            <Field label="Target Delivery Date" required><input type="date" value={deliveryDate} onChange={(e) => updateDate(e.target.value, setDeliveryDate)} className={inputClass} /></Field>
            <Field label="Delivery Location" required><input value={deliveryLocation} onChange={(e) => setDeliveryLocation(e.target.value)} placeholder="Noida, Uttar Pradesh – 201301" className={inputClass} /></Field>
            <Field label="Quote Submission Deadline" required><input type="date" value={quoteDeadline} onChange={(e) => updateDate(e.target.value, setQuoteDeadline)} className={inputClass} /></Field>
          </Section>
        </div>
      </div>

      <footer className="shrink-0 space-y-[9px] border-t border-[#E9DCCB] pt-[11px]">
        <button type="button" onClick={() => void submit("DRAFT")} disabled={submitting} className="flex min-h-[47px] w-full items-center justify-center gap-[9px] rounded-[13px] bg-[#FFF4E5] text-[14px] font-bold text-[#B87409] disabled:opacity-50"><span className="material-symbols-outlined text-[21px]">{submitting && submitMode === "DRAFT" ? "progress_activity" : "bookmark_border"}</span>{submitting && submitMode === "DRAFT" ? "Saving Draft..." : "Save as Draft"}</button>
        <button type="button" onClick={() => void submit("PUBLISH")} disabled={submitting} className="flex min-h-[49px] w-full items-center justify-center gap-[9px] rounded-[13px] bg-[#D68B0E] text-[15px] font-bold text-white disabled:opacity-50"><span className="material-symbols-outlined text-[21px]">{submitting && submitMode === "PUBLISH" ? "progress_activity" : "send"}</span>{submitting && submitMode === "PUBLISH" ? "Publishing RFQ..." : "Publish RFQ"}</button>
      </footer>
    </div>
  </div>;
}
