"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "@/services/api";
import { useAuth } from "@/hooks/useAuth";

type Testimonial = {
  id: string;
  customerName: string;
  rating: number;
  comment: string;
  createdAt: string;
};

export default function ReviewsPage() {
  const { membership, loading: authLoading } = useAuth();
  const organizationId = membership?.organizationId || "";
  const isSupplier = membership?.role === "SUPPLIER";

  const [items, setItems] = useState<Testimonial[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [customerName, setCustomerName] = useState("");
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!organizationId || !isSupplier) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const rows = await api.get<Testimonial[]>(
        `/supplier-testimonials?organizationId=${encodeURIComponent(organizationId)}`
      );
      setItems(Array.isArray(rows) ? rows : []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to load reviews. Please try again.");
    } finally {
      setLoading(false);
    }
  }, [organizationId, isSupplier]);

  useEffect(() => {
    if (!authLoading) void load();
  }, [authLoading, load]);

  const resetForm = () => {
    setEditingId(null);
    setCustomerName("");
    setRating(5);
    setComment("");
    setError("");
  };

  const openCreate = () => {
    resetForm();
    setModalOpen(true);
  };

  const openEdit = (item: Testimonial) => {
    setEditingId(item.id);
    setCustomerName(item.customerName);
    setRating(item.rating);
    setComment(item.comment);
    setError("");
    setModalOpen(true);
  };

  const save = async () => {
    if (customerName.trim().length < 2) {
      setError("Enter a customer name with at least 2 characters.");
      return;
    }
    if (comment.trim().length < 3) {
      setError("Enter a testimonial with at least 3 characters.");
      return;
    }
    if (!organizationId) {
      setError("Supplier organization could not be identified. Please sign in again.");
      return;
    }

    setBusy(true);
    setError("");
    try {
      const payload = {
        customerName: customerName.trim(),
        rating,
        comment: comment.trim(),
        ...(!editingId ? { organizationId } : {}),
      };
      if (editingId) {
        await api.patch(`/supplier-testimonials/${encodeURIComponent(editingId)}`, payload);
      } else {
        await api.post("/supplier-testimonials", payload);
      }
      setModalOpen(false);
      resetForm();
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to save review. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const remove = async (item: Testimonial) => {
    if (!window.confirm(`Delete the testimonial from ${item.customerName}?`)) return;
    setBusy(true);
    setError("");
    try {
      await api.delete(`/supplier-testimonials/${encodeURIComponent(item.id)}`);
      setItems((current) => current.filter((row) => row.id !== item.id));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to delete testimonial. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const average = useMemo(
    () => (items.length ? items.reduce((sum, item) => sum + item.rating, 0) / items.length : 0),
    [items]
  );
  const distribution = useMemo(
    () => [5, 4, 3, 2, 1].map((star) => {
      const count = items.filter((item) => item.rating === star).length;
      return { star, percent: items.length ? Math.round((count / items.length) * 100) : 0 };
    }),
    [items]
  );

  if (!authLoading && !isSupplier) {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-[#E9DCCB] bg-white p-6 text-center text-sm text-[#5C5852]">
        Reviews &amp; Ratings are available in the supplier workspace.
      </div>
    );
  }

  const formattedDate = (value: string) => {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString("en-IN");
  };

  return (
    <>
      {/* Supplier mobile view — header and bottom navigation are provided by DashboardLayout. */}
      <div className="mx-auto w-full max-w-[840px] space-y-3 pb-3 md:hidden">
        {error && !modalOpen && (
          <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-[12px] text-red-700">
            {error}
          </div>
        )}

        <section className="flex items-center gap-3 rounded-[16px] border border-[#E9DCCB] bg-[#F8E0C8]/55 p-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#F8E0C8] text-[#D68B0E]">
            <span className="material-symbols-outlined text-[20px]">stars</span>
          </div>
          <div className="min-w-0">
            <h1 className="text-[18px] font-semibold leading-tight text-[#17181C]">Supplier Reviews &amp; Ratings</h1>
            <p className="mt-1 text-[12.5px] leading-[18px] text-[#5C5852]">
              Add customer testimonials and ratings to build trust with buyers.
            </p>
          </div>
        </section>

        <section className="flex items-center gap-3 rounded-[16px] border border-[#E9DCCB] bg-white p-3 shadow-[0_2px_8px_rgba(23,24,28,0.035)]">
          <div className="w-[42%] shrink-0 border-r border-[#E9DCCB] pr-2 text-center">
            <p className="text-[22px] font-bold leading-7 text-[#17181C]">{items.length ? `${average.toFixed(1)} / 5` : "— / 5"}</p>
            <p className="mt-1 text-[16px] leading-5 tracking-[2px] text-[#D68B0E]">★★★★★</p>
            <p className="mt-1 text-[11px] text-[#8A8176]">Based on {items.length} testimonials</p>
          </div>
          <div className="min-w-0 flex-1 space-y-2">
            {distribution.map(({ star, percent }) => (
              <div key={star} className="flex items-center gap-1.5">
                <span className="w-7 shrink-0 text-[11px] font-medium text-[#5C5852]">{star} ★</span>
                <div className="h-[7px] flex-1 overflow-hidden rounded-full bg-[#F0ECE6]">
                  <div className="h-full rounded-full bg-[#D68B0E] transition-[width]" style={{ width: `${percent}%` }} />
                </div>
                <span className="w-7 shrink-0 text-right text-[11px] text-[#8A8176]">{percent}%</span>
              </div>
            ))}
          </div>
        </section>

        <button
          type="button"
          onClick={openCreate}
          disabled={busy || loading}
          className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[12px] bg-[#D68B0E] text-[13.5px] font-semibold text-white shadow-sm transition-colors hover:bg-[#B87508] active:scale-[0.99] disabled:opacity-60"
        >
          <span className="material-symbols-outlined text-[18px]">add</span>
          Add Review
        </button>

        <div className="flex items-center justify-between gap-3 pt-1">
          <h2 className="text-[14.5px] font-semibold text-[#17181C]">Your Reviews ({items.length})</h2>
          <span className="text-[10px] font-semibold tracking-[0.05em] text-[#D68B0E]">SUPPLIER-PROVIDED</span>
        </div>

        {loading ? (
          <div className="space-y-3">
            {[0, 1].map((key) => (
              <div key={key} className="h-[128px] animate-pulse rounded-[16px] border border-[#E9DCCB] bg-white" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-[16px] border border-[#E9DCCB] bg-white px-5 py-8 text-center shadow-[0_2px_8px_rgba(23,24,28,0.035)]">
            <span className="material-symbols-outlined text-[32px] text-[#D68B0E]">rate_review</span>
            <p className="mt-2 text-[14px] font-semibold text-[#17181C]">No testimonials added yet</p>
            <p className="mt-1 text-[12.5px] leading-5 text-[#5C5852]">Add customer feedback that you have permission to share.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {items.map((item) => {
              const initials = item.customerName.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("");
              return (
                <article key={item.id} className="space-y-2.5 rounded-[16px] border border-[#E9DCCB] bg-white p-3 shadow-[0_2px_8px_rgba(23,24,28,0.035)]">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#F8E0C8] text-[13.5px] font-semibold text-[#A66B0A]">
                      {initials || "C"}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13.5px] font-semibold text-[#17181C]">{item.customerName}</p>
                      <p className="mt-0.5 text-[11px] text-[#8A8176]">{formattedDate(item.createdAt)}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <span className="text-[12px] font-semibold text-[#17181C]">{item.rating.toFixed(1)}</span>
                      <span className="text-[12px] tracking-[-1px] text-[#D68B0E]">
                        {"★".repeat(item.rating)}<span className="text-[#E9DCCB]">{"☆".repeat(5 - item.rating)}</span>
                      </span>
                    </div>
                    <button type="button" onClick={() => openEdit(item)} disabled={busy} aria-label={`Edit review from ${item.customerName}`} className="flex h-9 w-8 shrink-0 items-center justify-center text-[#D68B0E] disabled:opacity-50">
                      <span className="material-symbols-outlined text-[18px]">edit</span>
                    </button>
                    <button type="button" onClick={() => void remove(item)} disabled={busy} aria-label={`Delete review from ${item.customerName}`} className="flex h-9 w-8 shrink-0 items-center justify-center text-[#B42318] disabled:opacity-50">
                      <span className="material-symbols-outlined text-[18px]">delete_outline</span>
                    </button>
                  </div>
                  <p className="text-[12.5px] leading-[19px] text-[#4E4A44]">{item.comment}</p>
                  <div className="inline-flex items-center gap-1.5 rounded-full bg-[#F8E0C8]/65 px-2.5 py-1.5 text-[10px] font-bold text-[#94600C]">
                    <span className="material-symbols-outlined text-[13px]">person_edit</span>
                    Supplier-provided testimonial
                  </div>
                </article>
              );
            })}
          </div>
        )}

        <p className="px-2 pb-1 pt-1 text-center text-[10.5px] leading-[17px] text-[#8A8176]">
          Supplier-provided testimonials are displayed separately and do not affect verified buyer ratings.
        </p>
      </div>

      {/* Preserve a conventional desktop workspace layout; mobile follows the supplied reference. */}
      <div className="mx-auto hidden max-w-5xl space-y-6 md:block">
        <div className="flex flex-col justify-between gap-4 border-b border-[#E9DCCB] pb-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-3xl font-extrabold leading-tight text-[#17181C]">Manufacturer Ratings &amp; Feedback</h1>
            <p className="mt-1 text-sm leading-6 text-[#5C5852]">Manage supplier-provided customer testimonials and ratings.</p>
          </div>
          <button type="button" onClick={openCreate} className="rounded-xl bg-[#D68B0E] px-5 py-3 text-sm font-bold text-white">Add Review</button>
        </div>
        {error && !modalOpen && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>}
        <div className="grid gap-4 lg:grid-cols-[280px_1fr]">
          <div className="rounded-2xl border border-[#E9DCCB] bg-white p-6 text-center">
            <p className="text-4xl font-extrabold text-[#17181C]">{items.length ? average.toFixed(1) : "—"} / 5</p>
            <p className="mt-2 text-2xl tracking-widest text-[#D68B0E]">★★★★★</p>
            <p className="mt-2 text-sm text-[#6E685F]">Based on {items.length} testimonials</p>
          </div>
          <div className="space-y-3">
            {loading ? <p className="rounded-2xl bg-white p-6 text-sm text-[#6E685F]">Loading testimonials...</p> : items.length === 0 ? (
              <div className="rounded-2xl border border-[#E9DCCB] bg-white p-10 text-center text-sm text-[#6E685F]">No testimonials added yet.</div>
            ) : items.map((item) => (
              <article key={item.id} className="flex items-start justify-between gap-5 rounded-2xl border border-[#E9DCCB] bg-white p-5">
                <div><p className="font-bold text-[#17181C]">{item.customerName}</p><p className="mt-1 text-xs text-[#8A8176]">{formattedDate(item.createdAt)}</p><p className="mt-3 text-sm text-[#4E4A44]">{item.comment}</p></div>
                <div className="flex shrink-0 items-center gap-3"><span className="font-bold text-[#D68B0E]">{item.rating}.0 ★</span><button type="button" onClick={() => openEdit(item)} className="text-[#B87508]">Edit</button><button type="button" onClick={() => void remove(item)} className="text-red-700">Delete</button></div>
              </article>
            ))}
          </div>
        </div>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-[90] flex items-end justify-center bg-black/45 md:items-center md:p-5" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) setModalOpen(false); }}>
          <section role="dialog" aria-modal="true" aria-labelledby="review-modal-title" className="max-h-[88dvh] w-full overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl md:max-w-lg md:rounded-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 id="review-modal-title" className="text-[17px] font-extrabold text-[#17181C]">{editingId ? "Edit Review" : "Add Review"}</h2>
              <button type="button" onClick={() => setModalOpen(false)} disabled={busy} aria-label="Close review form" className="flex h-9 w-9 items-center justify-center rounded-full bg-[#FDFCF8] text-[#5C5852]">
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            {error && <div role="alert" className="mb-3 rounded-xl border border-red-200 bg-red-50 p-2.5 text-xs text-red-700">{error}</div>}
            <div className="space-y-4">
              <div>
                <label htmlFor="review-customer" className="block text-[11px] font-extrabold uppercase tracking-wide text-[#5C5852]">Customer Name *</label>
                <input id="review-customer" value={customerName} onChange={(event) => setCustomerName(event.target.value)} placeholder="Enter customer name" maxLength={150} className="mt-1.5 h-12 w-full rounded-xl border border-[#E9DCCB] px-3.5 text-[14px] text-[#17181C] outline-none focus:border-[#D68B0E] focus:ring-2 focus:ring-[#F8E0C8]" />
              </div>
              <div>
                <span className="block text-[11px] font-extrabold uppercase tracking-wide text-[#5C5852]">Rating *</span>
                <div className="mt-2 flex items-center gap-2">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button key={star} type="button" onClick={() => setRating(star)} aria-label={`${star} star${star > 1 ? "s" : ""}`} aria-pressed={rating === star} className={`text-[32px] leading-none transition-colors ${star <= rating ? "text-[#D68B0E]" : "text-[#E9DCCB]"}`}>★</button>
                  ))}
                </div>
              </div>
              <div>
                <label htmlFor="review-comment" className="block text-[11px] font-extrabold uppercase tracking-wide text-[#5C5852]">Review / Testimonial *</label>
                <textarea id="review-comment" rows={4} value={comment} onChange={(event) => setComment(event.target.value)} placeholder="Write the customer's feedback..." maxLength={2000} className="mt-1.5 w-full resize-y rounded-xl border border-[#E9DCCB] p-3.5 text-[14px] text-[#17181C] outline-none focus:border-[#D68B0E] focus:ring-2 focus:ring-[#F8E0C8]" />
                <p className="mt-1 text-right text-[10px] text-[#8A8176]">{comment.length}/2000</p>
              </div>
              <div className="flex gap-2 border-t border-[#F0E8DC] pt-3">
                <button type="button" onClick={() => { setModalOpen(false); resetForm(); }} disabled={busy} className="min-h-11 flex-1 rounded-xl border border-[#E9DCCB] text-[13px] font-bold text-[#5C5852] disabled:opacity-50">Cancel</button>
                <button type="button" onClick={() => void save()} disabled={busy} className="min-h-11 flex-1 rounded-xl bg-[#D68B0E] text-[13px] font-bold text-white disabled:opacity-60">{busy ? "Saving..." : editingId ? "Save Changes" : "Save Review"}</button>
              </div>
            </div>
          </section>
        </div>
      )}
    </>
  );
}
