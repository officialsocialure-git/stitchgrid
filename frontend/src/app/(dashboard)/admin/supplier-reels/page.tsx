"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/services/api";
import { CheckCircle2, Clock3, Clapperboard, Search, XCircle } from "lucide-react";

type Reel = {
  id: string;
  title: string;
  videoUrl: string;
  durationSeconds: number;
  status: "PENDING" | "APPROVED" | "REJECTED" | "HIDDEN";
  moderationNote?: string | null;
  impressionCount: number;
  viewCount: number;
  createdAt: string;
  organization: {
    id: string;
    name: string;
    verificationStatus: string;
    businessType?: string | null;
    businessMedia?: { url: string }[];
  };
  products?: { catalogItem: { id: string; name: string; itemType: string } }[];
};

type Result = { items: Reel[]; total: number; stats: { pending: number; approved: number; rejected: number } };

export default function AdminSupplierReelsPage() {
  const [status, setStatus] = useState("ALL");
  const [data, setData] = useState<Result>({ items: [], total: 0, stats: { pending: 0, approved: 0, rejected: 0 } });
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState("");
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result = await api.get<Result>(`/admin/supplier-reels?status=${status}`);
      setData(result);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to load supplier Reels.");
    } finally {
      setLoading(false);
    }
  }, [status]);

  useEffect(() => { void load(); }, [load]);

  const moderate = async (reel: Reel, nextStatus: "APPROVED" | "REJECTED" | "HIDDEN") => {
    const note = nextStatus === "REJECTED" ? window.prompt("Reason for rejecting this Reel (optional):") : "";
    if (nextStatus === "REJECTED" && note === null) return;
    setSavingId(reel.id);
    try {
      await api.patch(`/admin/supplier-reels/${reel.id}`, { status: nextStatus, moderationNote: note || undefined });
      await load();
    } catch (e) {
      window.alert(e instanceof Error ? e.message : "Unable to update Reel status.");
    } finally {
      setSavingId("");
    }
  };

  const visibleItems = data.items.filter(reel => {
    const term = query.trim().toLowerCase();
    if (!term) return true;
    return reel.title.toLowerCase().includes(term) || reel.organization.name.toLowerCase().includes(term);
  });

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <section className="overflow-hidden rounded-2xl bg-gradient-to-r from-[#B87409] via-[#D68B0E] to-[#D68B0E] px-5 py-6 shadow-[0_12px_30px_rgba(214, 139, 14,0.18)] sm:px-7 sm:py-8">
        <div className="flex items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-[.2em] text-white/85 sm:text-xs">Marketplace moderation</p>
            <h1 className="mt-2 !text-white text-2xl font-extrabold tracking-tight sm:text-3xl">Supplier Reels</h1>
            <p className="mt-2 max-w-xl text-sm leading-6 text-white/90 sm:text-base">Review collection videos before they appear in buyer Viral Trends.</p>
          </div>
          <div className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-white/15 text-white ring-1 ring-white/20 sm:h-20 sm:w-20">
            <Clapperboard size={34}/>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-4 gap-2 sm:gap-3">
        {[
          { label: "Total", value: "ALL", count: data.total, icon: Clapperboard, tone: "violet" },
          { label: "Pending", value: "PENDING", count: data.stats.pending, icon: Clock3, tone: "amber" },
          { label: "Approved", value: "APPROVED", count: data.stats.approved, icon: CheckCircle2, tone: "emerald" },
          { label: "Rejected", value: "REJECTED", count: data.stats.rejected, icon: XCircle, tone: "rose" },
        ].map(card => (
          <button
            key={card.value}
            type="button"
            onClick={() => setStatus(card.value)}
            className={`flex h-[76px] min-w-0 items-center gap-1.5 rounded-2xl border px-2 py-2 text-left shadow-[0_2px_8px_rgba(23, 24, 28,0.035)] transition sm:h-[82px] sm:gap-2.5 sm:px-3 ${status === card.value ? "border-[#D68B0E] bg-white ring-1 ring-[#D68B0E]" : "border-[#E9DCCB] bg-white hover:border-[#E9DCCB]"}`}
          >
            <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg sm:h-10 sm:w-10 sm:rounded-xl ${card.tone === "violet" ? "bg-[#F8E0C8] text-[#B87409]" : card.tone === "amber" ? "bg-amber-50 text-amber-500" : card.tone === "emerald" ? "bg-emerald-50 text-emerald-600" : "bg-rose-50 text-rose-600"}`}>
              <card.icon size={17}/>
            </span>
            <span className="flex min-w-0 flex-col gap-1">
              <span className="whitespace-nowrap text-[9px] font-semibold leading-tight tracking-[-0.02em] text-slate-600 sm:text-xs sm:tracking-normal">{card.label}</span>
              <span className="text-[21px] font-extrabold leading-none text-[#17181C] sm:text-2xl">{card.count}</span>
            </span>
          </button>
        ))}
      </div>

      <div className="rounded-2xl border border-[#E9DCCB] bg-white p-3.5 shadow-[0_3px_12px_rgba(23, 24, 28,0.035)] sm:p-4">
        <div className="relative">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={18}/>
          <input
            value={query}
            onChange={event => setQuery(event.target.value)}
            placeholder="Search reels, supplier..."
            className="h-12 w-full rounded-xl border border-[#E9DCCB] bg-white pl-11 pr-4 text-sm text-slate-800 outline-none placeholder:text-slate-400 focus:border-[#D68B0E] focus:ring-2 focus:ring-[#F8E0C8]"
          />
        </div>
      </div>

      {error && <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error}</div>}
      {loading ? <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500">Loading supplier Reels…</div> :
        visibleItems.length ? <div className="grid gap-4 lg:grid-cols-2">
          {visibleItems.map(reel => (
            <article key={reel.id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="grid gap-4 p-4 sm:grid-cols-[160px_1fr]">
                <video src={reel.videoUrl} controls playsInline preload="metadata" className="aspect-[9/16] max-h-[290px] w-full rounded-xl bg-slate-950 object-contain" />
                <div className="min-w-0 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h2 className="font-extrabold text-slate-900">{reel.title}</h2>
                      <p className="mt-1 text-xs text-slate-500">{reel.durationSeconds}s · Submitted {new Date(reel.createdAt).toLocaleDateString()}</p>
                    </div>
                    <span className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-extrabold ${reel.status === "APPROVED" ? "bg-emerald-50 text-emerald-700" : reel.status === "PENDING" ? "bg-amber-50 text-amber-700" : "bg-rose-50 text-rose-700"}`}>{reel.status}</span>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-3">
                    <p className="text-sm font-bold text-slate-900">{reel.organization.name}</p>
                    <p className="text-xs text-slate-500">{reel.organization.businessType || "Supplier"} · {reel.organization.verificationStatus}</p>
                  </div>
                  <div className="flex gap-4 text-xs text-slate-600">
                    <span>{reel.impressionCount.toLocaleString()} impressions</span>
                    <span>{reel.viewCount.toLocaleString()} views</span>
                  </div>
                  {!!reel.products?.length && <div><p className="mb-1 text-[10px] font-bold uppercase text-slate-400">Linked products</p><div className="flex flex-wrap gap-1.5">{reel.products.map(link => <span key={link.catalogItem.id} className="rounded-full bg-[#F8E0C8] px-2.5 py-1 text-[10px] font-semibold text-[#B87409]">{link.catalogItem.name}</span>)}</div></div>}
                  {!!reel.moderationNote && <p className="text-xs text-rose-600">Note: {reel.moderationNote}</p>}
                  <div className="flex flex-wrap gap-2 pt-1">
                    {reel.status !== "APPROVED" && <button disabled={!!savingId} onClick={() => void moderate(reel, "APPROVED")} className="rounded-xl bg-[#D68B0E] px-3 py-2 text-xs font-bold text-white disabled:opacity-50">{savingId === reel.id ? "Saving…" : "Approve"}</button>}
                    {reel.status !== "REJECTED" && <button disabled={!!savingId} onClick={() => void moderate(reel, "REJECTED")} className="rounded-xl border border-rose-200 px-3 py-2 text-xs font-bold text-rose-700 disabled:opacity-50">Reject</button>}
                    {reel.status === "APPROVED" && <button disabled={!!savingId} onClick={() => void moderate(reel, "HIDDEN")} className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-600 disabled:opacity-50">Hide</button>}
                    {reel.status === "HIDDEN" && <button disabled={!!savingId} onClick={() => void moderate(reel, "APPROVED")} className="rounded-xl border border-[#E9DCCB] px-3 py-2 text-xs font-bold text-[#B87409] disabled:opacity-50">Restore</button>}
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div> : <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center"><p className="font-bold text-slate-800">{query ? "No matching Reels found" : "No Reels in this view"}</p><p className="mt-1 text-sm text-slate-500">{query ? "Try another reel title or supplier name." : "Supplier-submitted collection videos will appear here for moderation."}</p></div>}
    </div>
  );
}
