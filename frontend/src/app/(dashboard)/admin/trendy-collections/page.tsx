"use client";

import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Eye, EyeOff, Image as ImageIcon, LoaderCircle, Search, SlidersHorizontal, X, XCircle } from "lucide-react";
import { adminService } from "@/features/admin/admin.service";

type Collection = {
  id: string;
  name?: string;
  imageUrl: string;
  images?: string[] | null;
  imageNames?: string[] | null;
  status: "PENDING" | "APPROVED" | "REJECTED" | "HIDDEN";
  isActive: boolean;
  moderationNote?: string | null;
  createdAt: string;
  updatedAt: string;
  organization: { id: string; name: string; verificationStatus: string };
};

const tabs = ["ALL", "PENDING", "APPROVED", "REJECTED", "HIDDEN"] as const;

export default function AdminTrendyCollectionsPage() {
  const [items, setItems] = useState<Collection[]>([]);
  const [tab, setTab] = useState<(typeof tabs)[number]>("PENDING");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [filterOpen, setFilterOpen] = useState(false);
  const [imagePreview, setImagePreview] = useState<{ src: string; alt: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const result = await adminService.trendyCollections("ALL");
      setItems(Array.isArray(result) ? result : result?.items || []);
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to load Trendy Collections."); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    if (!imagePreview) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setImagePreview(null);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [imagePreview]);

  const visible = items.filter(item => {
    const matchesTab = tab === "ALL" || item.status === tab;
    const text = `${item.organization?.name || ""} ${item.name || ""}`.toLowerCase();
    return matchesTab && text.includes(query.toLowerCase());
  });

  const moderate = async (item: Collection, status: "APPROVED" | "REJECTED" | "HIDDEN") => {
    let moderationNote: string | undefined;
    if (status === "REJECTED") {
      moderationNote = window.prompt("Reason for rejecting this collection (optional):") || undefined;
    } else if (status === "HIDDEN") {
      moderationNote = window.prompt("Reason for hiding this collection (optional):") || undefined;
    }
    if (!window.confirm(`${status === "APPROVED" ? "Approve" : status === "REJECTED" ? "Reject" : "Hide"} the Trendy Collection from ${item.organization.name}?`)) return;
    setBusyId(item.id); setError(""); setNotice("");
    try {
      await adminService.moderateTrendyCollection(item.id, status, moderationNote);
      setNotice(`Collection ${status.toLowerCase()} successfully.`);
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to update collection status."); }
    finally { setBusyId(""); }
  };

  const badge = (status: Collection["status"]) => {
    const styles: Record<Collection["status"], string> = {
      PENDING: "bg-amber-50 text-amber-700",
      APPROVED: "bg-emerald-50 text-emerald-700",
      REJECTED: "bg-rose-50 text-rose-700",
      HIDDEN: "bg-slate-100 text-slate-600",
    };
    return <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${styles[status]}`}>{status}</span>;
  };

  return <div className="mx-auto w-full max-w-7xl space-y-6 p-4 sm:p-6">
    <div className="overflow-hidden rounded-2xl bg-gradient-to-r from-[#B87409] via-[#D68B0E] to-[#D68B0E] px-5 py-6 shadow-[0_10px_28px_rgba(214, 139, 14,0.18)] sm:px-7 sm:py-8">
      <div className="flex items-center gap-3">
        <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-white/15 text-white ring-1 ring-white/20 sm:h-14 sm:w-14">
          <ImageIcon size={25}/>
        </div>
        <div className="min-w-0">
          <h1 className="!text-white text-2xl font-extrabold tracking-tight sm:text-3xl">Trending Collection</h1>
          <p className="mt-1 text-sm leading-5 text-white/90">Review and manage supplier collections before they appear to buyers.</p>
        </div>
      </div>
    </div>

    <div className="relative rounded-2xl border border-slate-200 bg-white p-4">
      <div className="flex items-center gap-2">
        <div className="relative min-w-0 flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16}/>
          <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search supplier..." className="h-12 w-full rounded-xl border border-slate-200 py-2.5 pl-9 pr-3 text-sm outline-none focus:border-[#D68B0E]"/>
        </div>
        <button
          type="button"
          onClick={() => setFilterOpen(open => !open)}
          aria-label="Filter collections by status"
          aria-expanded={filterOpen}
          className={`grid h-12 w-12 shrink-0 place-items-center rounded-xl border transition ${filterOpen || tab !== "PENDING" ? "border-[#D68B0E] bg-[#F8E0C8] text-[#D68B0E]" : "border-slate-200 bg-white text-slate-600 hover:border-[#D68B0E] hover:text-[#D68B0E]"}`}
        >
          <SlidersHorizontal size={20}/>
        </button>
      </div>
      {filterOpen && (
        <div className="absolute right-4 top-[calc(100%-2px)] z-30 w-[min(300px,calc(100%-2rem))] rounded-xl border border-slate-200 bg-white p-3 shadow-xl">
          <div className="mb-2 flex items-center justify-between">
            <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Filter by status</p>
            <button type="button" onClick={() => setFilterOpen(false)} className="text-xs font-semibold text-slate-400 hover:text-slate-700">Close</button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {tabs.map(value => (
              <button
                key={value}
                type="button"
                onClick={() => { setTab(value); setFilterOpen(false); }}
                className={`rounded-lg px-3 py-2.5 text-xs font-bold transition ${tab === value ? "bg-[#D68B0E] text-white" : "bg-slate-100 text-slate-600 hover:bg-[#F8E0C8] hover:text-[#D68B0E]"}`}
              >{value}</button>
            ))}
          </div>
        </div>
      )}
    </div>

    {notice && <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700">{notice}</div>}
    {error && <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>}

    {loading ? <div className="flex min-h-48 items-center justify-center gap-2 text-sm text-slate-500"><LoaderCircle className="animate-spin"/> Loading collections...</div> : visible.length === 0 ? <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center"><ImageIcon className="mx-auto text-slate-300" size={32}/><p className="mt-3 text-sm font-semibold text-slate-600">No collections found</p><p className="mt-1 text-xs text-slate-400">Supplier submissions will appear here for review.</p></div> :
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{visible.map(item => <article key={item.id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="relative bg-[#FDFCF8] p-3">
          <div className="grid grid-cols-2 gap-2">
            {(Array.isArray(item.images) && item.images.length ? item.images : [item.imageUrl]).map((src, index) => (
              <button
                key={`${item.id}-${index}-${src}`}
                type="button"
                onClick={() => setImagePreview({ src, alt: `${item.organization.name} Trending Collection image ${index + 1}` })}
                className={`group relative flex aspect-[4/3] min-w-0 items-center justify-center overflow-hidden rounded-lg bg-white ${index === 0 ? "col-span-2" : ""}`}
                aria-label={`View collection image ${index + 1} from ${item.organization.name}`}
              >
                <img src={src} alt={`${item.organization.name} Trending Collection ${index + 1}`} className="h-full w-full object-contain transition-transform duration-200 group-hover:scale-[1.02]" />
                <span className="absolute bottom-2 left-2 max-w-[calc(100%-1rem)] truncate rounded-full bg-slate-950/70 px-2 py-1 text-[10px] font-bold text-white">{item.imageNames?.[index] || `Image ${index + 1}`}{index === 0 ? " · Cover" : ""}</span>
              </button>
            ))}
          </div>
          <div className="pointer-events-none absolute left-5 top-5">{badge(item.status)}</div>
        </div>
        <div className="space-y-3 p-4">
          <div><h2 className="font-bold text-slate-900">{item.organization.name}</h2><p className="mt-1 text-[11px] text-slate-500">Supplier verification: {item.organization.verificationStatus} · Submitted {new Date(item.createdAt).toLocaleDateString()}</p></div>
          {item.moderationNote && <p className="rounded-lg bg-slate-50 p-2 text-xs text-slate-600">Note: {item.moderationNote}</p>}
          <div className="flex flex-wrap gap-2">
            {item.status !== "APPROVED" && <button disabled={!!busyId} onClick={() => void moderate(item,"APPROVED")} className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2.5 text-xs font-bold text-white disabled:opacity-50">{busyId===item.id?<LoaderCircle className="animate-spin" size={14}/>:<CheckCircle2 size={14}/>} Approve</button>}
            {item.status !== "REJECTED" && <button disabled={!!busyId} onClick={() => void moderate(item,"REJECTED")} className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-rose-200 px-3 py-2.5 text-xs font-bold text-rose-700 disabled:opacity-50"><XCircle size={14}/> Reject</button>}
            {item.status === "APPROVED" && <button disabled={!!busyId} onClick={() => void moderate(item,"HIDDEN")} className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2.5 text-xs font-bold text-slate-600 disabled:opacity-50"><EyeOff size={14}/> Hide</button>}
            {item.status === "HIDDEN" && <button disabled={!!busyId} onClick={() => void moderate(item,"APPROVED")} className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2.5 text-xs font-bold text-white disabled:opacity-50"><Eye size={14}/> Restore</button>}
          </div>
        </div>
      </article>)}</div>}

    {imagePreview && (
      <div
        className="fixed inset-0 z-[160] flex items-center justify-center bg-slate-950/90 p-3 backdrop-blur-sm sm:p-6"
        role="dialog"
        aria-modal="true"
        aria-label="Trending collection image preview"
        onClick={() => setImagePreview(null)}
      >
        <button
          type="button"
          onClick={() => setImagePreview(null)}
          aria-label="Close image preview"
          className="absolute right-4 top-4 z-10 grid h-11 w-11 place-items-center rounded-full border border-white/20 bg-white/10 text-white hover:bg-white/20"
        >
          <X size={22}/>
        </button>
        <div className="flex max-h-full max-w-full flex-col items-center gap-3" onClick={event => event.stopPropagation()}>
          <img
            src={imagePreview.src}
            alt={imagePreview.alt}
            className="max-h-[84vh] max-w-[94vw] rounded-xl object-contain shadow-2xl"
          />
          <p className="max-w-[90vw] truncate text-sm font-semibold text-white">{imagePreview.alt}</p>
          <p className="text-xs text-white/60">Click outside or press Esc to close</p>
        </div>
      </div>
    )}
  </div>;
}
