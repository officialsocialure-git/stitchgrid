"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Package, Clock3, Truck, CheckCircle2, Search, RefreshCw, Download,
  ChevronLeft, ChevronRight, Eye, MoreHorizontal, X, LoaderCircle, SlidersHorizontal,
  ArrowUp, CheckSquare, Square, Layers3, Factory, ShieldCheck, XCircle, MapPin
} from "lucide-react";
import { adminService } from "@/features/admin/admin.service";
import { useRealtimeSync } from "@/hooks/useRealtimeSync";

type Order = {
  id: string;
  poNumber: string;
  status: string;
  totalAmount: number | string;
  currency?: string;
  createdAt: string;
  expectedDate?: string | null;
  dispatchDate?: string | null;
  deliveryDate?: string | null;
  trackingNumber?: string | null;
  deliveryAddressStatus?: string;
  deliveryRecipientName?: string | null; deliveryPhone?: string | null; deliveryAddressLine?: string | null;
  deliveryCity?: string | null; deliveryState?: string | null; deliveryPostalCode?: string | null; deliveryCountry?: string | null;
  deliveryLatitude?: number | null; deliveryLongitude?: number | null;
  buyer?: { id: string; name: string };
  supplier?: { id: string; name: string };
  items?: { id: string; name: string; quantity: number; unitPrice: number | string }[];
  quotation?: {
    rfq?: {
      sampleImageUrl?: string | null;
      items?: { catalogItem?: { imageUrl?: string | null; images?: { imageUrl: string }[] } | null }[];
    };
  };
  milestones?: { id: string; title: string; status: string; dueDate?: string | null; completedAt?: string | null }[];
  samples?: { id: string; status: string; createdAt: string; notes?: string | null }[];
  qcReports?: { id: string; status: string; totalQuantity: number; inspectedQuantity: number; passedQuantity: number; defectiveQuantity: number; checklist: Record<string, boolean>; photos: string[]; defectivePhotos?: string[] | null; remarks?: string | null; buyerFeedback?: string | null; submittedAt: string }[];
  paymentTransactions?: { id: string; amount: number | string; currency: string; status: string; createdAt: string }[];
};

type Stats = {
  total: number;
  pending: number;
  sample: number;
  production: number;
  qc: number;
  dispatched: number;
  delivered: number;
  cancelled: number;
};

type Result = {
  items: Order[];
  total: number;
  pages: number;
  stats: Stats;
};

const emptyStats: Stats = {
  total: 0,
  pending: 0,
  sample: 0,
  production: 0,
  qc: 0,
  dispatched: 0,
  delivered: 0,
  cancelled: 0,
};

const PAGE_SIZE = 10;

const formatMoney = (value: number | string | null | undefined, currency = "INR") => {
  if (value === null || value === undefined || value === "") return "—";
  try {
    return new Intl.NumberFormat("en-IN", { style: "currency", currency, maximumFractionDigits: 0 }).format(
      Number(value)
    );
  } catch {
    return `₹${value}`;
  }
};

const getMilestoneProgress = (status: string) => {
  switch (status) {
    case "SAMPLE_PENDING":
      return { label: "Sample (2/5)", percent: 40 };
    case "SAMPLE_APPROVED":
      return { label: "Sample Approved (2/5)", percent: 45 };
    case "PRODUCTION_STARTED":
    case "IN_PRODUCTION":
      return { label: "Production (3/5)", percent: 60 };
    case "QC_PENDING":
    case "QC":
      return { label: "QC Inspection (3.5/5)", percent: 75 };
    case "READY_TO_DISPATCH":
    case "DISPATCHED":
      return { label: "Dispatched (4/5)", percent: 80 };
    case "DELIVERED":
    case "COMPLETED":
      return { label: "Completed (5/5)", percent: 100 };
    case "CANCELLED":
      return { label: "Cancelled", percent: 0 };
    default:
      return { label: "Deposit / Setup (1/5)", percent: 20 };
  }
};

const getPaymentBadge = (order: Order) => {
  const txs = order.paymentTransactions || [];
  if (txs.some((t) => ["PAID", "CAPTURED", "SETTLED", "SUCCESS"].includes(t.status))) {
    return { label: "Paid", color: "bg-emerald-50 text-emerald-700 border-emerald-200/60" };
  }
  if (txs.some((t) => ["PENDING", "PROCESSING"].includes(t.status))) {
    return { label: "Partially Paid", color: "bg-amber-50 text-amber-800 border-amber-200/60" };
  }
  return { label: "Pending", color: "bg-amber-50 text-amber-800 border-amber-200/60" };
};

export default function OrdersPage() {
  const [data, setData] = useState<Result>({
    items: [],
    total: 0,
    pages: 1,
    stats: emptyStats,
  });
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState("ALL");
  const [orderStatus, setOrderStatus] = useState("ALL");
  const [paymentStatus, setPaymentStatus] = useState("ALL");
  const [dateRange, setDateRange] = useState("ALL");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [activeOrder, setActiveOrder] = useState<Order | null>(null);
  const [menuId, setMenuId] = useState<string | null>(null);
  const [showMobileFilters, setShowMobileFilters] = useState(false);

  const refresh = useCallback(() => setRefreshKey((v) => v + 1), []);
  useRealtimeSync({
    topics: ["orders", "order:created", "order:updated", "milestone:updated", "payments", "production", "sample:created", "sample:updated", "qc:submitted", "qc:reviewed", "admin:stats_updated"],
    onSync: refresh,
    pollIntervalMs: 30000,
    enabled: true,
  });

  useEffect(() => {
    let alive = true;
    const timer = setTimeout(async () => {
      setLoading(true);
      setError("");
      const params = new URLSearchParams({
        page: String(page),
        limit: String(PAGE_SIZE),
        q: query.trim(),
        status: tab === "ALL" ? orderStatus : tab,
        paymentStatus,
        dateRange,
      });
      try {
        const result = (await adminService.orders(params)) as Result;
        if (!alive) return;
        setData({
          items: result?.items || [],
          total: result?.total || 0,
          pages: Math.max(1, result?.pages || 1),
          stats: result?.stats || emptyStats,
        });
        setSelectedIds([]);
      } catch (e) {
        if (alive) setError(e instanceof Error ? e.message : "Unable to load purchase orders.");
      } finally {
        if (alive) setLoading(false);
      }
    }, 200);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [page, query, tab, orderStatus, paymentStatus, dateRange, refreshKey]);

  const tabs = useMemo(
    () => [
      { value: "ALL", label: "All Orders", count: data.stats.total, icon: Layers3 },
      { value: "PENDING", label: "Pending", count: data.stats.pending, icon: Clock3 },
      { value: "SAMPLE", label: "Sample", count: data.stats.sample, icon: Package },
      { value: "PRODUCTION", label: "Production", count: data.stats.production, icon: Factory },
      { value: "QC", label: "QC", count: data.stats.qc, icon: ShieldCheck },
      { value: "DISPATCHED", label: "Dispatched", count: data.stats.dispatched, icon: Truck },
      { value: "DELIVERED", label: "Delivered", count: data.stats.delivered, icon: CheckCircle2 },
      { value: "CANCELLED", label: "Cancelled", count: data.stats.cancelled, icon: XCircle },
    ],
    [data.stats]
  );

  const toggleSelectAll = () => {
    if (selectedIds.length === data.items.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(data.items.map((i) => i.id));
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]));
  };

  const exportCsv = () => {
    const rows = [
      ["Order ID", "PO Number", "Buyer", "Supplier", "Total Amount", "Currency", "Status", "Date"],
      ...data.items.map((o) => [
        o.id,
        o.poNumber,
        o.buyer?.name || "Buyer",
        o.supplier?.name || "Supplier",
        o.totalAmount,
        o.currency || "INR",
        o.status,
        new Date(o.createdAt).toLocaleDateString(),
      ]),
    ];
    const csv = rows.map((r) => r.map((v) => `"${String(v ?? "").replaceAll('"', '""')}"`).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "stitchgrid-admin-orders.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const reset = () => {
    setQuery("");
    setTab("ALL");
    setOrderStatus("ALL");
    setPaymentStatus("ALL");
    setDateRange("ALL");
    setPage(1);
  };

  return (
    <section className="space-y-4 md:space-y-6">
      {/* Page Header with Export & Refresh Actions */}
      <div className="flex flex-wrap items-start justify-between gap-3 sm:items-center sm:gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">Orders</h1>
          <p className="mt-1 text-sm text-slate-500">
            Track purchase orders, sampling requests and production progress.
          </p>
        </div>

        <div className="hidden items-center gap-2.5 sm:flex">
          <button
            onClick={exportCsv}
            disabled={!data.items.length}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#5B13EC] px-4 text-xs font-bold text-white shadow-xs transition hover:bg-[#4C0EC9] disabled:opacity-50"
          >
            <Download size={15} /> Export
          </button>
          <button
            onClick={refresh}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200/90 bg-white px-3.5 text-xs font-bold text-slate-700 hover:bg-slate-50 transition"
          >
            <RefreshCw size={14} /> Refresh
          </button>
        </div>
      </div>

      {/* 4 KPI Summary Cards */}
      <div className="grid grid-cols-2 gap-2.5 sm:gap-4 xl:grid-cols-4">
        {/* Card 1: Total Orders */}
        <button type="button" onClick={() => { setTab("ALL"); setOrderStatus("ALL"); setPage(1); }} aria-pressed={tab === "ALL" && orderStatus === "ALL"} className={`flex min-w-0 flex-row items-center gap-2 rounded-xl border bg-white p-2.5 text-left shadow-xs transition hover:shadow-sm focus:outline-none focus:ring-2 focus:ring-[#5B13EC]/30 sm:gap-4 sm:rounded-2xl sm:p-5 ${tab === "ALL" && orderStatus === "ALL" ? "border-[#5B13EC] ring-1 ring-[#5B13EC]" : "border-slate-200/80"}`}>
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg sm:h-12 sm:w-12 sm:rounded-2xl bg-[#F3EFFC] text-[#5B13EC]">
            <Package size={22} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Total Orders</p>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-xl font-black text-slate-900 sm:text-2xl">
                {loading ? "—" : data.stats.total}
              </span>
              <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700">
                <ArrowUp size={11} /> +12%
              </span>
            </div>
            
          </div>
        </button>

        {/* Card 2: In Progress */}
        <button type="button" onClick={() => { setTab("IN_PROGRESS"); setOrderStatus("ALL"); setPage(1); }} aria-pressed={tab === "IN_PROGRESS"} className={`flex min-w-0 flex-row items-center gap-2 rounded-xl border bg-white p-2.5 text-left shadow-xs transition hover:shadow-sm focus:outline-none focus:ring-2 focus:ring-[#5B13EC]/30 sm:gap-4 sm:rounded-2xl sm:p-5 ${tab === "IN_PROGRESS" ? "border-[#5B13EC] ring-1 ring-[#5B13EC]" : "border-slate-200/80"}`}>
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg sm:h-12 sm:w-12 sm:rounded-2xl bg-[#FFFBEB] text-[#D97706]">
            <Clock3 size={22} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">In Progress</p>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-xl font-black text-slate-900 sm:text-2xl">
                {loading ? "—" : data.stats.production + data.stats.sample + data.stats.qc}
              </span>
            </div>
            
          </div>
        </button>

        {/* Card 3: Dispatched */}
        <button type="button" onClick={() => { setTab("DISPATCHED"); setOrderStatus("ALL"); setPage(1); }} aria-pressed={tab === "DISPATCHED"} className={`flex min-w-0 flex-row items-center gap-2 rounded-xl border bg-white p-2.5 text-left shadow-xs transition hover:shadow-sm focus:outline-none focus:ring-2 focus:ring-[#5B13EC]/30 sm:gap-4 sm:rounded-2xl sm:p-5 ${tab === "DISPATCHED" ? "border-[#5B13EC] ring-1 ring-[#5B13EC]" : "border-slate-200/80"}`}>
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg sm:h-12 sm:w-12 sm:rounded-2xl bg-[#EFF6FF] text-[#2563EB]">
            <Truck size={22} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Dispatched</p>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-xl font-black text-slate-900 sm:text-2xl">
                {loading ? "—" : data.stats.dispatched}
              </span>
            </div>
            <p className="mt-1 hidden text-xs text-slate-400 sm:block">Orders shipped to buyer</p>
          </div>
        </button>

        {/* Card 4: Completed */}
        <button type="button" onClick={() => { setTab("DELIVERED"); setOrderStatus("ALL"); setPage(1); }} aria-pressed={tab === "DELIVERED"} className={`flex min-w-0 flex-row items-center gap-2 rounded-xl border bg-white p-2.5 text-left shadow-xs transition hover:shadow-sm focus:outline-none focus:ring-2 focus:ring-[#5B13EC]/30 sm:gap-4 sm:rounded-2xl sm:p-5 ${tab === "DELIVERED" ? "border-[#5B13EC] ring-1 ring-[#5B13EC]" : "border-slate-200/80"}`}>
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg sm:h-12 sm:w-12 sm:rounded-2xl bg-[#ECFDF5] text-[#059669]">
            <CheckCircle2 size={22} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Completed</p>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-xl font-black text-slate-900 sm:text-2xl">
                {loading ? "—" : data.stats.delivered}
              </span>
            </div>
            <p className="mt-1 hidden text-xs text-slate-400 sm:block">Successfully delivered</p>
          </div>
        </button>
      </div>

      {/* Main Container Card */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs">
        {/* Desktop status tabs */}
        <div className="hidden md:flex flex-wrap gap-2.5 border-b border-slate-100 px-6 py-4">
          {tabs.map((t) => {
            const active = tab === t.value;
            return (
              <button
                key={t.value}
                onClick={() => {
                  setTab(t.value);
                  setPage(1);
                }}
                className={`inline-flex h-9 items-center gap-2 rounded-xl px-3.5 text-xs font-bold transition ${
                  active
                    ? "bg-[#5B13EC] text-white shadow-xs"
                    : "border border-slate-200/80 bg-white text-slate-600 hover:bg-slate-50"
                }`}
              >
                <t.icon size={15} />
                <span>{t.label}</span>
                <span className={active ? "text-white/80" : "text-slate-400"}>
                  ({t.count})
                </span>
              </button>
            );
          })}
        </div>

        {/* Mobile search and expandable filters */}
        <div className="border-b border-slate-100 bg-[#FAF9FD] p-3 md:hidden">
          <div className="flex items-center gap-2">
            <div className="relative min-w-0 flex-1">
              <Search size={17} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                value={query}
                onChange={(e) => { setQuery(e.target.value); setPage(1); }}
                placeholder="Search PO, buyer or supplier..."
                className="h-12 w-full rounded-2xl border border-slate-200 bg-white pl-10 pr-3 text-sm outline-none shadow-sm focus:border-[#5B13EC]"
              />
            </div>
            <button
              type="button"
              aria-label="Filters"
              title="Filters"
              aria-expanded={showMobileFilters}
              aria-controls="mobile-orders-filters"
              onClick={() => setShowMobileFilters((value) => !value)}
              className={`relative inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border transition ${showMobileFilters ? "border-[#5B13EC] bg-[#F3EDFF] text-[#5B13EC]" : "border-slate-200 bg-white text-slate-700"}`}
            >
              <SlidersHorizontal size={20} />
              {(tab !== "ALL" || paymentStatus !== "ALL" || dateRange !== "ALL") && <span className="absolute -right-1.5 -top-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-[#5B13EC] px-1 text-[10px] text-white">{Number(tab !== "ALL") + Number(paymentStatus !== "ALL") + Number(dateRange !== "ALL")}</span>}
            </button>
            <button
              type="button"
              onClick={exportCsv}
              disabled={!data.items.length}
              aria-label="Export orders"
              title="Export orders"
              className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#5B13EC] text-white shadow-sm transition hover:bg-[#4C0EC9] disabled:opacity-50"
            >
              <Download size={18} />
            </button>
          </div>

          {showMobileFilters && (
            <div id="mobile-orders-filters" className="mt-3 max-h-[min(62dvh,560px)] overflow-y-auto overscroll-contain rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-sm">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-extrabold text-slate-900">Filters</h3>
                <button type="button" onClick={reset} className="text-xs font-bold text-[#5B13EC]">Clear All</button>
              </div>
              <p className="mb-2.5 text-xs font-bold text-slate-800">Order Status</p>
              <div className="grid grid-cols-2 gap-2">
                {tabs.map((t) => {
                  const active = tab === t.value;
                  return (
                    <button key={t.value} type="button" onClick={() => { setTab(t.value); setOrderStatus("ALL"); setPage(1); }} className={`inline-flex min-h-10 items-center justify-start gap-2 rounded-xl border px-2.5 py-2 text-left text-[11px] font-bold transition ${active ? "border-[#5B13EC] bg-[#5B13EC] text-white shadow-sm" : "border-slate-200 bg-white text-slate-700"}`}>
                      <t.icon size={15} className="shrink-0" /> <span className="min-w-0 flex-1">{t.label.replace(" Orders", "")}</span><span className={active ? "text-white/80" : "text-slate-400"}>({t.count})</span>
                    </button>
                  );
                })}
              </div>
              <div className="mt-4 grid grid-cols-1 gap-3">
                <label className="block text-xs font-bold text-slate-700">Payment Status
                  <select value={paymentStatus} onChange={(e) => { setPaymentStatus(e.target.value); setPage(1); }} className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 outline-none focus:border-[#5B13EC]">
                    <option value="ALL">All Payments</option><option value="PAID">Paid</option><option value="PENDING">Pending</option><option value="FAILED">Failed</option>
                  </select>
                </label>
                <label className="block text-xs font-bold text-slate-700">Date Range
                  <select value={dateRange} onChange={(e) => { setDateRange(e.target.value); setPage(1); }} className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 outline-none focus:border-[#5B13EC]">
                    <option value="ALL">All Time</option><option value="7D">Last 7 days</option><option value="30D">Last 30 days</option><option value="90D">Last 90 days</option>
                  </select>
                </label>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <button type="button" onClick={reset} className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700"><RefreshCw size={14} /> Reset</button>
                <button type="button" onClick={() => setShowMobileFilters(false)} className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#5B13EC] text-xs font-bold text-white"><CheckCircle2 size={14} /> Apply Filters</button>
              </div>
            </div>
          )}
        </div>

        {/* Desktop filter inputs */}
        <div className="hidden md:grid grid-cols-1 gap-2.5 border-b border-slate-100 bg-[#FAF9FD] p-4 sm:grid-cols-2 xl:grid-cols-[minmax(220px,1fr)_180px_180px_180px_auto]">
          <div className="relative">
            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Search by PO number, buyer or supplier..."
              className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-3 text-xs outline-none transition focus:border-[#5B13EC]"
            />
          </div>

          <select
            value={orderStatus}
            onChange={(e) => {
              setOrderStatus(e.target.value);
              setPage(1);
            }}
            className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 outline-none"
          >
            <option value="ALL">Order Status: All</option>
            <option value="PO_CREATED">PO Created</option>
            <option value="ACCEPTED">Accepted</option>
            <option value="SAMPLE_PENDING">Sample Pending</option>
            <option value="IN_PRODUCTION">In Production</option>
            <option value="QC">QC</option>
            <option value="DISPATCHED">Dispatched</option>
            <option value="DELIVERED">Delivered</option>
            <option value="CANCELLED">Cancelled</option>
          </select>

          <select
            value={paymentStatus}
            onChange={(e) => {
              setPaymentStatus(e.target.value);
              setPage(1);
            }}
            className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 outline-none"
          >
            <option value="ALL">Payment Status: All</option>
            <option value="PAID">Paid</option>
            <option value="PENDING">Pending</option>
            <option value="FAILED">Failed</option>
          </select>

          <select
            value={dateRange}
            onChange={(e) => {
              setDateRange(e.target.value);
              setPage(1);
            }}
            className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 outline-none"
          >
            <option value="ALL">Date: All Time</option>
            <option value="7D">Last 7 days</option>
            <option value="30D">Last 30 days</option>
            <option value="90D">Last 90 days</option>
          </select>

          <button
            onClick={() => {
              reset();
              refresh();
            }}
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 transition"
          >
            <RefreshCw size={14} /> Reset
          </button>
        </div>

        {/* Data Table */}
        {error ? (
          <div className="p-10 text-center text-sm text-rose-700">
            {error}
            <button onClick={refresh} className="ml-2 underline">
              Try again
            </button>
          </div>
        ) : loading ? (
          <div className="flex min-h-48 items-center justify-center gap-2 text-sm text-slate-500">
            <LoaderCircle size={20} className="animate-spin text-[#5B13EC]" /> Loading purchase orders...
          </div>
        ) : data.items.length === 0 ? (
          <div className="p-12 text-center text-sm text-slate-500">No purchase orders found.</div>
        ) : (
          <>
          {/* Mobile order cards */}
          <div className="space-y-3 p-3 md:hidden">
            {data.items.map((order) => {
              const progress = getMilestoneProgress(order.status);
              const pBadge = getPaymentBadge(order);
              const productImage =
                order.quotation?.rfq?.items?.map((item) => item.catalogItem?.imageUrl || item.catalogItem?.images?.[0]?.imageUrl).find(Boolean) ||
                order.quotation?.rfq?.sampleImageUrl ||
                null;
              return (
                <article key={order.id} className="rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-sm">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-xl border border-slate-200 bg-[#F8F6FC] text-[#5B13EC]">
                        {productImage ? (
                          <img src={productImage} alt={order.items?.[0]?.name || "Order product"} className="h-full w-full object-cover" />
                        ) : (
                          <Package size={23} />
                        )}
                      </span>
                      <div className="min-w-0"><p className="truncate text-sm font-extrabold text-slate-900">{order.poNumber}</p><p className="mt-0.5 text-[10px] text-slate-400">{new Date(order.createdAt).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}</p></div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button type="button" onClick={() => toggleSelect(order.id)} aria-label={selectedIds.includes(order.id) ? "Deselect order" : "Select order"} className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-[#F3EDFF]">{selectedIds.includes(order.id) ? <CheckSquare size={17} className="text-[#5B13EC]" /> : <Square size={17} />}</button>
                      <span className="rounded-full bg-[#EBE4FF] px-2.5 py-1 text-[10px] font-bold text-[#5B13EC]">{order.status.replaceAll("_", " ")}</span>
                    </div>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-3 border-y border-slate-100 py-3">
                    <div className="min-w-0"><p className="text-[10px] font-semibold text-slate-400">Buyer</p><p className="truncate text-xs font-bold text-slate-800">{order.buyer?.name || "Corporate Buyer"}</p></div>
                    <div className="min-w-0"><p className="text-[10px] font-semibold text-slate-400">Supplier</p><p className="truncate text-xs font-bold text-slate-800">{order.supplier?.name || "Manufacturing Mill"}</p></div>
                    <div><p className="text-[10px] font-semibold text-slate-400">Order Value</p><p className="mt-0.5 text-sm font-extrabold text-slate-900">{formatMoney(order.totalAmount, order.currency)}</p></div>
                    <div><p className="text-[10px] font-semibold text-slate-400">Payment</p><span className={`mt-1 inline-flex rounded-full border px-2 py-0.5 text-[10px] font-bold ${pBadge.color}`}>{pBadge.label}</span></div>
                  </div>
                  <div className="mt-3"><div className="mb-1.5 flex items-center justify-between gap-2 text-[10px] font-bold text-slate-600"><span>Progress · {progress.label}</span><span>{progress.percent}%</span></div><div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-[#5B13EC] transition-all" style={{ width: `${progress.percent}%` }} /></div></div>
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <button type="button" onClick={() => setActiveOrder(order)} className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700"><Eye size={14} /> View Details</button>
                    <button type="button" onClick={() => setActiveOrder(order)} className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-[#5B13EC] text-xs font-bold text-white"><MapPin size={14} /> Track Order</button>
                  </div>
                </article>
              );
            })}
          </div>
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full min-w-[1100px] text-left text-xs">
              <thead className="bg-[#FAF9FD] text-[11px] font-bold text-slate-600 border-b border-slate-100">
                <tr>
                  <th className="w-10 px-4 py-3.5 text-center">
                    <button onClick={toggleSelectAll} className="text-slate-400 hover:text-slate-600">
                      {selectedIds.length === data.items.length && data.items.length > 0 ? (
                        <CheckSquare size={16} className="text-[#5B13EC]" />
                      ) : (
                        <Square size={16} />
                      )}
                    </button>
                  </th>
                  <th className="px-4 py-3.5">Order ID ↕</th>
                  <th className="px-4 py-3.5">Buyer</th>
                  <th className="px-4 py-3.5">Supplier</th>
                  <th className="px-4 py-3.5">Order Value</th>
                  <th className="px-4 py-3.5">Payment</th>
                  <th className="px-4 py-3.5">Progress</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-4 py-3.5">Created On</th>
                  <th className="px-4 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {data.items.map((order) => {
                  const isChecked = selectedIds.includes(order.id);
                  const progress = getMilestoneProgress(order.status);
                  const pBadge = getPaymentBadge(order);

                  return (
                    <tr
                      key={order.id}
                      className={`transition hover:bg-[#FAF9FE] ${isChecked ? "bg-[#FAF8FF]" : ""}`}
                    >
                      {/* Checkbox */}
                      <td className="px-4 py-3.5 text-center">
                        <button
                          onClick={() => toggleSelect(order.id)}
                          className="text-slate-400 hover:text-slate-600"
                        >
                          {isChecked ? (
                            <CheckSquare size={16} className="text-[#5B13EC]" />
                          ) : (
                            <Square size={16} />
                          )}
                        </button>
                      </td>

                      {/* Order ID */}
                      <td className="px-4 py-3.5">
                        <p className="font-bold text-slate-900 font-mono">{order.poNumber}</p>
                        <p className="text-[11px] font-mono text-slate-400 truncate max-w-[120px]">
                          {order.id}
                        </p>
                      </td>

                      {/* Buyer */}
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-2">
                          <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[#EBE4FF] text-[10px] font-bold text-[#5B13EC]">
                            {(order.buyer?.name || "B").slice(0, 1).toUpperCase()}
                          </span>
                          <span className="truncate max-w-[130px] font-semibold text-slate-800">
                            {order.buyer?.name || "Corporate Buyer"}
                          </span>
                        </div>
                      </td>

                      {/* Supplier */}
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-2">
                          <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[#EBE4FF] text-[10px] font-bold text-[#5B13EC]">
                            {(order.supplier?.name || "S").slice(0, 1).toUpperCase()}
                          </span>
                          <span className="truncate max-w-[130px] font-semibold text-slate-800">
                            {order.supplier?.name || "Manufacturing Mill"}
                          </span>
                        </div>
                      </td>

                      {/* Order Value */}
                      <td className="px-4 py-3.5 font-bold font-mono text-slate-900">
                        {formatMoney(order.totalAmount, order.currency)}
                      </td>

                      {/* Payment Badge */}
                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold border ${pBadge.color}`}
                        >
                          <span className="h-1.5 w-1.5 rounded-full bg-current" />
                          {pBadge.label}
                        </span>
                      </td>

                      {/* Progress Bar */}
                      <td className="px-4 py-3.5 min-w-[140px]">
                        <div className="flex items-center justify-between text-[11px] font-semibold text-slate-700 mb-1">
                          <span>{progress.label}</span>
                          <span className="text-slate-400 font-mono">{progress.percent}%</span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className="h-full bg-[#5B13EC] rounded-full transition-all"
                            style={{ width: `${progress.percent}%` }}
                          />
                        </div>
                      </td>

                      {/* Status */}
                      <td className="px-4 py-3.5">
                        <span className="inline-flex rounded-full bg-[#EBE4FF] px-2.5 py-1 text-[10px] font-bold text-[#5B13EC] uppercase tracking-wider">
                          {order.status.replaceAll("_", " ")}
                        </span>
                      </td>

                      {/* Created On */}
                      <td className="whitespace-nowrap px-4 py-3.5 font-mono text-[11px] text-slate-500">
                        {new Date(order.createdAt).toLocaleDateString("en-US")}
                      </td>

                      {/* Actions */}
                      <td className="relative px-4 py-3.5 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => setActiveOrder(order)}
                            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
                          >
                            <Eye size={13} /> View
                          </button>

                          <button
                            onClick={() => setMenuId(menuId === order.id ? null : order.id)}
                            className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-[#EBE4FF] hover:text-[#5B13EC] transition"
                          >
                            <MoreHorizontal size={17} />
                          </button>
                        </div>

                        {menuId === order.id && (
                          <div className="absolute right-4 top-10 z-20 w-44 rounded-xl border border-slate-200 bg-white p-1.5 text-left shadow-xl">
                            <button
                              onClick={() => {
                                setActiveOrder(order);
                                setMenuId(null);
                              }}
                              className="block w-full rounded-lg px-3 py-1.5 text-left text-xs font-medium text-slate-700 hover:bg-slate-50"
                            >
                              Milestones & Timeline
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          </>
        )}

        {/* Footer Pagination */}
        <div className="flex flex-col gap-3 border-t border-slate-100 px-6 py-4 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
          <span>
            Showing {data.total ? (page - 1) * PAGE_SIZE + 1 : 0}–
            {Math.min(page * PAGE_SIZE, data.total)} of {data.total} orders
          </span>

          <div className="flex items-center justify-end gap-1.5">
            <button
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="grid h-8 w-8 place-items-center rounded-lg border border-slate-200 text-slate-600 disabled:opacity-40 hover:bg-slate-50"
            >
              <ChevronLeft size={15} />
            </button>

            {Array.from({ length: Math.min(5, data.pages) }, (_, i) => {
              const pNum = i + 1;
              return (
                <button
                  key={pNum}
                  onClick={() => setPage(pNum)}
                  className={`grid h-8 w-8 place-items-center rounded-lg text-xs font-bold transition ${
                    page === pNum
                      ? "bg-[#5B13EC] text-white shadow-xs"
                      : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  {pNum}
                </button>
              );
            })}

            {data.pages > 5 && (
              <>
                <span className="px-1 text-slate-400">…</span>
                <button
                  onClick={() => setPage(data.pages)}
                  className={`grid h-8 w-8 place-items-center rounded-lg text-xs font-bold border border-slate-200 bg-white text-slate-700 hover:bg-slate-50`}
                >
                  {data.pages}
                </button>
              </>
            )}

            <button
              disabled={page >= data.pages}
              onClick={() => setPage((p) => Math.min(data.pages, p + 1))}
              className="grid h-8 w-8 place-items-center rounded-lg border border-slate-200 text-slate-600 disabled:opacity-40 hover:bg-slate-50"
            >
              <ChevronRight size={15} />
            </button>
          </div>
        </div>
      </div>

      {/* Order Details Modal */}
      {activeOrder && (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/40 backdrop-blur-xs p-4"
          onClick={() => setActiveOrder(null)}
        >
          <div
            className="w-full max-w-xl rounded-2xl bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-lg font-bold text-slate-950">Purchase Order Details</h2>
                <p className="mt-0.5 text-xs text-slate-500 font-mono">{activeOrder.poNumber}</p>
              </div>
              <button
                onClick={() => setActiveOrder(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X size={18} />
              </button>
            </div>

            <div className="mt-5 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-4">
                <div>
                  <span className="text-slate-400 font-semibold uppercase">Buyer</span>
                  <p className="font-bold text-slate-900 mt-0.5">{activeOrder.buyer?.name || "Corporate Buyer"}</p>
                </div>
                <div>
                  <span className="text-slate-400 font-semibold uppercase">Supplier</span>
                  <p className="font-bold text-slate-900 mt-0.5">{activeOrder.supplier?.name || "Manufacturing Mill"}</p>
                </div>
                <div>
                  <span className="text-slate-400 font-semibold uppercase">Total Contract Value</span>
                  <p className="font-bold text-slate-900 font-mono mt-0.5">
                    {formatMoney(activeOrder.totalAmount, activeOrder.currency)}
                  </p>
                </div>
                <div>
                  <span className="text-slate-400 font-semibold uppercase">Status</span>
                  <p className="font-bold text-[#5B13EC] mt-0.5">{activeOrder.status}</p>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-[#FAF9FD] p-4">
                <h4 className="font-bold text-slate-900 mb-2">Delivery Address</h4>
                <p className="text-[11px] font-semibold text-slate-500 mb-2">Status: <span className={activeOrder.deliveryAddressStatus === "CONFIRMED" ? "text-emerald-700" : activeOrder.deliveryAddressStatus === "REQUESTED" ? "text-amber-700" : "text-slate-500"}>{(activeOrder.deliveryAddressStatus || "NOT_REQUESTED").replaceAll("_", " ")}</span></p>
                {activeOrder.deliveryAddressStatus === "CONFIRMED" ? <div className="space-y-1 text-slate-700"><p><strong>{activeOrder.deliveryRecipientName}</strong> · {activeOrder.deliveryPhone}</p><p>{activeOrder.deliveryAddressLine}</p><p>{[activeOrder.deliveryCity, activeOrder.deliveryState, activeOrder.deliveryPostalCode, activeOrder.deliveryCountry].filter(Boolean).join(", ")}</p>{activeOrder.deliveryLatitude != null && activeOrder.deliveryLongitude != null && <p className="text-[11px] text-slate-500">Map coordinates: {activeOrder.deliveryLatitude}, {activeOrder.deliveryLongitude}</p>}</div> : <p className="text-slate-400 italic">Buyer delivery address has not been submitted.</p>}
              </div>

              <div>
                <h4 className="font-bold text-slate-900 mb-2">Quality Check Reports</h4>
                {activeOrder.qcReports?.length ? activeOrder.qcReports.map((report) => (
                  <div key={report.id} className="mb-3 rounded-xl border border-slate-200 bg-[#FAF9FD] p-3 space-y-3">
                    <div className="flex items-center justify-between gap-2"><span className="font-bold text-slate-900">{new Date(report.submittedAt).toLocaleString("en-IN")}</span><span className="rounded-full bg-[#EBE4FF] px-2 py-1 text-[10px] font-bold text-[#5B13EC]">{report.status.replaceAll("_", " ")}</span></div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">{[["Produced", report.totalQuantity], ["Inspected", report.inspectedQuantity], ["Passed", report.passedQuantity], ["Defective", report.defectiveQuantity]].map(([label, value]) => <div key={String(label)} className="rounded-lg bg-white p-2"><p className="text-[10px] text-slate-500">{label}</p><p className="text-base font-extrabold text-slate-900">{value}</p></div>)}</div>
                    <div><p className="text-[11px] font-bold text-slate-700 mb-1">Checklist</p><div className="grid grid-cols-2 gap-1 text-[11px]">{Object.entries(report.checklist || {}).map(([key, passed]) => <span key={key} className={passed ? "text-emerald-700" : "text-rose-700"}>{passed ? "✓" : "✕"} {key.replace(/[A-Z]/g, (letter) => " " + letter.toLowerCase())}</span>)}</div></div>
                    <div className="flex flex-wrap gap-2">{[...(report.photos || []), ...(report.defectivePhotos || [])].map((url, index) => <a key={url + index} href={url} target="_blank" rel="noreferrer" className="text-xs font-semibold text-[#5B13EC] underline">{index < (report.photos || []).length ? "QC Photo " + (index + 1) : "Defect Photo " + (index - (report.photos || []).length + 1)}</a>)}</div>
                    {report.remarks && <p className="text-[11px] text-slate-600">Supplier remarks: {report.remarks}</p>}
                    {report.buyerFeedback && <p className="rounded-lg bg-amber-50 p-2 text-[11px] text-amber-800">Buyer feedback: {report.buyerFeedback}</p>}
                  </div>
                )) : <p className="text-slate-400 text-xs italic">No QC reports submitted for this order.</p>}
              </div>

              <div>
                <h4 className="font-bold text-slate-900 mb-2">Production Milestones</h4>
                {activeOrder.milestones && activeOrder.milestones.length > 0 ? (
                  <div className="space-y-1.5">
                    {activeOrder.milestones.map((m, idx) => (
                      <div
                        key={m.id || idx}
                        className="flex items-center justify-between p-2.5 rounded-lg border border-slate-100 bg-[#FAF9FD]"
                      >
                        <span className="font-medium text-slate-800">{m.title}</span>
                        <span className="inline-flex rounded-full bg-[#EBE4FF] px-2 py-0.5 text-[10px] font-bold text-[#5B13EC]">
                          {m.status}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-slate-400 text-xs italic">No specific milestone stages registered.</p>
                )}
              </div>

              <div>
                <h4 className="font-bold text-slate-900 mb-2">Samples & Approvals</h4>
                {activeOrder.samples && activeOrder.samples.length > 0 ? (
                  <div className="space-y-2">
                    {activeOrder.samples.map((sample, idx) => {
                      let meta: any = {};
                      try { meta = sample.notes ? JSON.parse(sample.notes) : {}; }
                      catch { meta = { description: sample.notes || "" }; }
                      return (
                        <div key={sample.id || idx} className="rounded-xl border border-slate-200 bg-[#FAF9FD] p-3 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-slate-900">{meta.sampleName || activeOrder.items?.[0]?.name || "Apparel Sample"}</span>
                            <span className="rounded-full bg-[#EBE4FF] px-2 py-1 text-[10px] font-bold text-[#5B13EC]">{sample.status}</span>
                          </div>
                          <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-600">
                            <span>Type: <strong className="text-slate-800">{meta.sampleType || "Final Sample"}</strong></span>
                            <span>Quantity: <strong className="text-slate-800">{meta.quantity || "5 pcs"}</strong></span>
                            <span>Requested: <strong className="text-slate-800">{new Date(sample.createdAt).toLocaleDateString("en-IN")}</strong></span>
                            <span>Photos: <strong className="text-slate-800">{Array.isArray(meta.photos) ? meta.photos.length : 0}</strong></span>
                          </div>
                          {meta.description && <p className="text-[11px] leading-4 text-slate-600">Buyer request: {meta.description}</p>}
                          {meta.supplierNote && <p className="rounded-lg bg-blue-50 p-2 text-[11px] text-blue-800">Supplier note: {meta.supplierNote}</p>}
                          {meta.buyerFeedback && <p className="rounded-lg bg-rose-50 p-2 text-[11px] text-rose-700">Buyer feedback: {meta.buyerFeedback}</p>}
                          {Array.isArray(meta.files) && meta.files.length > 0 && <p className="text-[10px] text-slate-500">{meta.files.length} file attachment(s) linked</p>}
                          {Array.isArray(meta.history) && <p className="text-[10px] text-slate-500">{meta.history.length} sample activity event(s) recorded</p>}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-slate-400 text-xs italic">No sample requests registered for this order.</p>
                )}
              </div>
            </div>

            <div className="mt-6 flex justify-end border-t border-slate-100 pt-4">
              <button
                onClick={() => setActiveOrder(null)}
                className="rounded-xl bg-[#5B13EC] px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-[#4C0EC9]"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
