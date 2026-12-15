"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Boxes,
  FileText,
  Package,
  ShieldCheck,
  Users,
  ChevronRight,
  RefreshCw,
  Wallet,
  CreditCard,
  Headset,
  Zap,
  RotateCcw,
  Image as ImageIcon,
  CalendarDays,
  BarChart3,
} from "lucide-react";
import { adminService, type AdminAnalyticsPoint, type AdminAnalyticsRange, type AdminAnalyticsResult } from "@/features/admin/admin.service";
import { useRealtimeSync } from "@/hooks/useRealtimeSync";

const metrics = [
  { key: "suppliers", label: "Suppliers", icon: Boxes, href: "/admin/users" },
  { key: "buyers", label: "Buyers", icon: Users, href: "/admin/users" },
  { key: "openRfqs", label: "Open RFQs", icon: FileText, href: "/admin/rfqs" },
  { key: "activeOrders", label: "Active Orders", icon: Package, href: "/admin/orders" },
  { key: "paidTransactions", label: "Verified Payments", icon: Wallet, href: "/admin/payments" },
  { key: "pendingTransactions", label: "Pending Payments", icon: CreditCard, href: "/admin/payments" },
] as const;

const rangeOptions: { value: AdminAnalyticsRange; label: string }[] = [
  { value: "7D", label: "Last 7 Days" },
  { value: "30D", label: "Last 30 Days" },
  { value: "90D", label: "Last 3 Months" },
  { value: "365D", label: "Last 12 Months" },
];

const currencyFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

function AnalyticsChart({
  points,
  loading,
}: {
  points: AdminAnalyticsPoint[];
  loading: boolean;
}) {
  const chart = useMemo(() => {
    const left = 48;
    const right = 704;
    const top = 18;
    const bottom = 204;
    const maxOrders = Math.max(1, ...points.map((point) => point.orders));
    const maxRevenue = Math.max(1, ...points.map((point) => point.revenue));
    const coordinates = points.map((point, index) => {
      const x = points.length <= 1 ? (left + right) / 2 : left + (index / (points.length - 1)) * (right - left);
      return {
        ...point,
        x,
        ordersY: bottom - (point.orders / maxOrders) * (bottom - top),
        revenueY: bottom - (point.revenue / maxRevenue) * (bottom - top),
      };
    });
    const pathFor = (key: "ordersY" | "revenueY") =>
      coordinates.map((point, index) => `${index === 0 ? "M" : "L"} ${point.x.toFixed(1)} ${point[key].toFixed(1)}`).join(" ");
    const areaFor = (key: "ordersY" | "revenueY") => {
      if (!coordinates.length) return "";
      return `${pathFor(key)} L ${right} ${bottom} L ${left} ${bottom} Z`;
    };
    const tickIndexes = Array.from(new Set([0, 0.25, 0.5, 0.75, 1].map((fraction) =>
      Math.round((points.length - 1) * fraction)
    ))).filter((index) => index >= 0 && index < points.length);
    return {
      coordinates,
      ordersPath: pathFor("ordersY"),
      revenuePath: pathFor("revenueY"),
      ordersArea: areaFor("ordersY"),
      revenueArea: areaFor("revenueY"),
      tickIndexes,
      left,
      right,
      top,
      bottom,
    };
  }, [points]);

  return (
    <section aria-labelledby="admin-analytics-title" className="overflow-hidden rounded-2xl border border-[#E9DCCB] bg-white p-4 shadow-[0_8px_28px_rgba(23, 24, 28,0.035)] sm:p-5 lg:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#F8E0C8] text-[#D68B0E]">
            <BarChart3 size={21} strokeWidth={2} />
          </span>
          <div>
            <h2 id="admin-analytics-title" className="text-lg font-bold tracking-tight text-[#17181C] sm:text-xl">Platform Analytics</h2>
            <p className="mt-0.5 text-xs text-[#64748B] sm:text-sm">Daily trend index; actual totals are shown below</p>
          </div>
        </div>
        <div className="flex items-center gap-2 rounded-full bg-[#F8E0C8] px-3 py-1.5 text-xs font-semibold text-[#D68B0E]">
          <CalendarDays size={14} />
          Live range
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-4 text-xs font-semibold text-[#5C5852] sm:text-sm">
          <span className="inline-flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-[#D68B0E]" /> Orders</span>
          <span className="inline-flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-[#008F55]" /> Revenue (INR)</span>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs text-[#64748B]">
          <span>{loading ? "Updating chart…" : `${points.length} daily data points`}</span>
        </div>
      </div>

      <div className="mt-3 min-h-[190px] w-full">
        {loading && !points.length ? (
          <div className="h-[220px] animate-pulse rounded-xl bg-slate-50" />
        ) : !points.length ? (
          <div className="grid h-[220px] place-items-center rounded-xl bg-[#FDFCF8] text-sm text-[#64748B]">No analytics data for this period yet.</div>
        ) : (
          <svg viewBox="0 0 720 252" role="img" aria-label="Daily orders and successful payment revenue chart" className="h-auto min-h-[190px] w-full overflow-visible">
            <defs>
              <linearGradient id="adminOrdersFill" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor="#D68B0E" stopOpacity="0.20" />
                <stop offset="100%" stopColor="#D68B0E" stopOpacity="0.015" />
              </linearGradient>
              <linearGradient id="adminRevenueFill" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor="#008F55" stopOpacity="0.14" />
                <stop offset="100%" stopColor="#008F55" stopOpacity="0.01" />
              </linearGradient>
            </defs>
            {[0, 25, 50, 75, 100].map((tick) => {
              const y = chart.bottom - (tick / 100) * (chart.bottom - chart.top);
              return (
                <g key={tick}>
                  <line x1={chart.left} x2={chart.right} y1={y} y2={y} stroke="#E9DCCB" strokeDasharray="3 4" />
                  <text x="35" y={y + 4} textAnchor="end" fontSize="11" fill="#64748B">{tick}</text>
                </g>
              );
            })}
            <path d={chart.revenueArea} fill="url(#adminRevenueFill)" />
            <path d={chart.ordersArea} fill="url(#adminOrdersFill)" />
            <path d={chart.revenuePath} fill="none" stroke="#008F55" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
            <path d={chart.ordersPath} fill="none" stroke="#D68B0E" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
            {chart.coordinates.map((point) => (
              <g key={point.date}>
                <circle cx={point.x} cy={point.ordersY} r="2.7" fill="#D68B0E">
                  <title>{point.label}: {point.orders} orders</title>
                </circle>
                <circle cx={point.x} cy={point.revenueY} r="2.7" fill="#008F55">
                  <title>{point.label}: {currencyFormatter.format(point.revenue)} revenue</title>
                </circle>
              </g>
            ))}
            {chart.tickIndexes.map((index) => {
              const point = points[index];
              const x = chart.coordinates[index]?.x ?? chart.left;
              return <text key={point.date} x={x} y="235" textAnchor={index === 0 ? "start" : index === chart.tickIndexes[chart.tickIndexes.length - 1] ? "end" : "middle"} fontSize="11" fill="#64748B">{point.label}</text>;
            })}
          </svg>
        )}
      </div>

      <div className="mt-1 grid grid-cols-2 gap-3 border-t border-[#E9DCCB] pt-3">
        <div>
          <p className="text-[11px] font-medium text-[#64748B]">Orders in selected period</p>
          <p className="mt-0.5 text-lg font-bold tabular-nums text-[#17181C]">{loading ? "—" : points.reduce((sum, point) => sum + point.orders, 0).toLocaleString("en-IN")}</p>
        </div>
        <div>
          <p className="text-[11px] font-medium text-[#64748B]">Collected revenue (INR)</p>
          <p className="mt-0.5 text-lg font-bold tabular-nums text-[#17181C]">{loading ? "—" : currencyFormatter.format(points.reduce((sum, point) => sum + point.revenue, 0))}</p>
        </div>
      </div>
    </section>
  );
}

export default function AdminOverviewPage() {
  const [data, setData] = useState<any>(null);
  const [analytics, setAnalytics] = useState<AdminAnalyticsResult | null>(null);
  const [range, setRange] = useState<AdminAnalyticsRange>("30D");
  const [loading, setLoading] = useState(true);
  const [analyticsLoading, setAnalyticsLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      setData(await adminService.overview());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load platform overview.");
    } finally {
      setLoading(false);
    }
  }, []);

  const loadAnalytics = useCallback(async () => {
    setAnalyticsLoading(true);
    try {
      setAnalytics(await adminService.analytics(range));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load platform analytics.");
      setAnalytics(null);
    } finally {
      setAnalyticsLoading(false);
    }
  }, [range]);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    setError("");
    await Promise.all([loadOverview(), loadAnalytics()]);
    setRefreshing(false);
  }, [loadOverview, loadAnalytics]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useRealtimeSync({
    topics: ["admin:verification_updated", "admin:stats_updated", "order:created", "rfq:created", "supplier:updated", "payment:updated", "payment:setup_updated", "payment:refund_updated"],
    onSync: refresh,
    pollIntervalMs: 30000,
  });

  const pending = [
    { label: "Supplier verification", description: "Organization verification requests", count: data?.pendingVerifications ?? 0, href: "/admin/verification", icon: ShieldCheck },
    { label: "Trendy Collections", description: "Review supplier collection images", href: "/admin/trendy-collections", icon: ImageIcon },
    { label: "RFQs to review", description: "Requests awaiting review", count: data?.openRfqs ?? 0, href: "/admin/rfqs", icon: FileText },
    { label: "Support cases", description: "Open support issues", count: data?.openDisputes ?? 0, href: "/admin/support", icon: Headset },
    { label: "Supplier payment setups", description: "Pending payment configurations", count: data?.pendingPaymentSetups ?? 0, href: "/admin/payments", icon: Wallet },
    { label: "Refund requests", description: "Refunds awaiting action", count: data?.openRefundRequests ?? 0, href: "/admin/payments", icon: RotateCcw },
  ];
  const totalPending = pending.reduce((total, item) => total + (Number(item.count) || 0), 0);

  return (
    <div className="admin-page mx-auto max-w-[1500px] space-y-5 sm:space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-[24px] font-bold leading-[1.2] tracking-tight text-[#17181C] sm:text-[28px]">Platform Overview</h1>
          <p className="mt-1 text-sm leading-[1.5] text-[#64748B] sm:text-base">Manage suppliers, buyers, RFQs and orders.</p>
        </div>
        <div className="flex items-center gap-2.5">
          <label className="relative min-w-0 flex-1 sm:flex-none">
            <span className="sr-only">Analytics date range</span>
            <CalendarDays size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#64748B]" />
            <select
              value={range}
              onChange={(event) => setRange(event.target.value as AdminAnalyticsRange)}
              className="h-11 w-full appearance-none rounded-xl border border-[#E9DCCB] bg-white pl-10 pr-9 text-sm font-semibold text-[#17181C] outline-none transition focus:border-[#D68B0E] focus:ring-2 focus:ring-[#D68B0E]/10 sm:w-[170px]"
            >
              {rangeOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
            <ChevronRight size={16} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 rotate-90 text-[#64748B]" />
          </label>
          <button
            type="button"
            onClick={() => void refresh()}
            disabled={refreshing}
            className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl border border-[#E9DCCB] bg-white px-4 text-sm font-semibold text-[#D68B0E] transition hover:bg-[#FDFCF8] disabled:cursor-wait disabled:opacity-70 sm:px-5"
          >
            <RefreshCw size={16} className={refreshing ? "animate-spin" : ""} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error}</div>}

      <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3">
        {metrics.map(({ key, label, icon: Icon, href }) => (
          <Link
            href={href}
            key={key}
            className="group flex min-h-[104px] min-w-0 items-center gap-3 rounded-2xl border border-[#E9DCCB] bg-white p-3.5 shadow-[0_4px_16px_rgba(23, 24, 28,0.025)] transition hover:-translate-y-0.5 hover:border-[#E9DCCB] hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D68B0E] sm:min-h-[116px] sm:gap-4 sm:p-5"
          >
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#FDFCF8] text-[#D68B0E] sm:h-12 sm:w-12">
              <Icon size={24} strokeWidth={1.9} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-xs leading-4 text-[#5C5852] sm:text-sm">{label}</span>
              <span className="mt-1 block text-[26px] font-bold leading-none tracking-tight text-[#17181C] sm:text-3xl">{loading ? "—" : Number(data?.[key] ?? 0).toLocaleString("en-IN")}</span>
            </span>
            <ChevronRight size={18} className="shrink-0 text-[#64748B] transition group-hover:translate-x-0.5 group-hover:text-[#D68B0E]" />
          </Link>
        ))}
      </div>

      <AnalyticsChart points={analytics?.points ?? []} loading={analyticsLoading} />

      <section aria-labelledby="admin-action-center-title" className="overflow-hidden rounded-2xl border border-[#E9DCCB] bg-white shadow-[0_8px_28px_rgba(23, 24, 28,0.04)]">
        <div className="flex items-center justify-between gap-3 border-b border-[#E9DCCB] px-4 py-4 sm:px-6 sm:py-5">
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#F8E0C8] text-[#D68B0E] sm:h-12 sm:w-12">
              <Zap size={25} strokeWidth={2.1}/>
            </span>
            <div className="min-w-0">
              <h2 id="admin-action-center-title" className="text-lg font-bold tracking-tight text-[#17181C] sm:text-xl">Action Center</h2>
              <p className="mt-0.5 text-xs leading-5 text-[#5C5852] sm:text-sm">Tasks that may need administrator attention</p>
            </div>
          </div>
          <span className="shrink-0 rounded-xl bg-[#F8E0C8] px-3 py-2 text-xs font-bold text-[#D68B0E] sm:px-4 sm:text-sm">
            {loading ? "— pending" : `${totalPending} pending`}
          </span>
        </div>
        <div className="divide-y divide-[#E9DCCB] px-3 sm:px-5">
          {pending.map(({label,description,count,href,icon:Icon}) => {
            const hasPending = Number(count) > 0;
            return (
              <Link href={href} key={label} className={`group -mx-1 my-1 flex min-h-[76px] items-center gap-3 rounded-xl px-2 py-3 transition-colors sm:min-h-[88px] sm:gap-4 sm:px-3 ${hasPending ? "bg-[#FDFCF8] hover:bg-[#F8E0C8]" : "hover:bg-[#FDFCF8]"}`}>
                <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl sm:h-[52px] sm:w-[52px] ${hasPending ? "bg-[#F8E0C8] text-[#D68B0E]" : "bg-[#FDFCF8] text-[#5C5852]"}`}>
                  <Icon size={23} strokeWidth={1.9}/>
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[13px] font-bold leading-5 text-[#17181C] sm:text-[15px]">{label}</span>
                  <span className="mt-0.5 block text-[11px] leading-4 text-[#64748B] sm:text-[13px]">{description}</span>
                </span>
                <span className={`grid h-9 min-w-12 shrink-0 place-items-center rounded-full px-3 text-sm font-bold tabular-nums ${hasPending ? "bg-[#F8E0C8] text-[#D68B0E]" : "bg-[#FDFCF8] text-[#5C5852]"}`}>
                  {loading ? "—" : count}
                </span>
                <ChevronRight size={20} strokeWidth={2} className="shrink-0 text-[#64748B] transition-transform group-hover:translate-x-0.5"/>
              </Link>
            );
          })}
        </div>
      </section>
    </div>
  );
}
