"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/services/api";
import { readBuyerAuthScope } from "@/services/buyerCheckout.service";
import { resolveMediaUrl } from "@/components/marketplace/homeConfig";
import { BuyerMobileHeader } from "@/components/marketplace/BuyerMobileHeader";
import { BuyerMobileBottomNav } from "@/components/marketplace/BuyerMobileBottomNav";
import { useRealtimeSync } from "@/hooks/useRealtimeSync";

type ToShipTab = "ALL" | "CONFIRMED" | "IN_PRODUCTION" | "READY";
type OrderRecord = {
  id: string; poNumber: string; status: string; totalAmount: number | string; currency?: string;
  buyerOrgId: string; supplier?: { name?: string };
  items?: { name?: string; quantity?: number }[];
  quotation?: { rfq?: { title?: string; sampleImageUrl?: string | null; items?: Array<{ catalogItem?: { imageUrl?: string | null; images?: Array<{ imageUrl: string }> } | null }> | null } | null; items?: Array<{ rfqItem?: { catalogItem?: { imageUrl?: string | null; images?: Array<{ imageUrl: string }> } | null } | null }> | null } | null;
  samples?: { id: string; status: string; notes?: string | null; parsedMeta?: { samplePrice?: number | string; samplePaymentStatus?: string } }[];
  paymentPlan?: { milestones?: { id: string; title: string; sequence: number; amount: number | string; status: string }[] } | null;
  deliveryAddressStatus?: string; deliveryRecipientName?: string | null; deliveryPhone?: string | null;
  deliveryAddressLine?: string | null; deliveryCity?: string | null; deliveryState?: string | null;
  deliveryPostalCode?: string | null; deliveryCountry?: string | null;
  deliveryLatitude?: number | null; deliveryLongitude?: number | null;
};

type AddressForm = { recipientName: string; phone: string; addressLine: string; city: string; state: string; postalCode: string; country: string };
const TO_SHIP_TOPICS = ["order:created", "order:updated", "payment:updated", "payment:refund_updated", "sample:created", "sample:updated", "qc:submitted", "qc:reviewed", "milestone:updated"];
const PRE_SHIP_STATUSES = new Set(["PO_CREATED", "PENDING_ACCEPTANCE", "ACCEPTED", "SAMPLE_PENDING", "SAMPLE_APPROVED", "PRODUCTION_STARTED", "IN_PRODUCTION", "QC_PENDING", "QC", "READY_TO_DISPATCH"]);

function formatMoney(value: number | string | null | undefined, currency = "INR") {
  try { return new Intl.NumberFormat("en-IN", { style: "currency", currency, maximumFractionDigits: 0 }).format(Number(value || 0)); }
  catch { return `₹${Number(value || 0).toLocaleString("en-IN")}`; }
}
function resolveImage(order: OrderRecord) {
  const rfqImages = order.quotation?.rfq?.items?.map((item) => item.catalogItem?.imageUrl || item.catalogItem?.images?.[0]?.imageUrl) || [];
  const quoteImages = order.quotation?.items?.map((item) => item.rfqItem?.catalogItem?.imageUrl || item.rfqItem?.catalogItem?.images?.[0]?.imageUrl) || [];
  const image = [...rfqImages, ...quoteImages].find(Boolean) || order.quotation?.rfq?.sampleImageUrl;
  return image ? resolveMediaUrl(image) : "";
}
function orderSummary(order: OrderRecord) {
  const items = order.items || [];
  const title = items.length === 1 ? items[0].name || "Production Order" : items.length > 1 ? `${items[0].name || "Product"} +${items.length - 1} more` : order.quotation?.rfq?.title || "Production Order";
  return { title, quantity: items.reduce((sum, item) => sum + Number(item.quantity || 0), 0), image: resolveImage(order) };
}
function bucket(status: string): Exclude<ToShipTab, "ALL"> {
  if (status === "READY_TO_DISPATCH") return "READY";
  if (["PRODUCTION_STARTED", "IN_PRODUCTION", "QC_PENDING", "QC"].includes(status)) return "IN_PRODUCTION";
  return "CONFIRMED";
}
function stepsFor(status: string) {
  if (status === "READY_TO_DISPATCH") return [{ label: "Confirmed", state: "done" }, { label: "Production", state: "done" }, { label: "QC", state: "done" }, { label: "Dispatch", state: "active" }];
  if (status === "QC_PENDING" || status === "QC") return [{ label: "Confirmed", state: "done" }, { label: "Production", state: "done" }, { label: "QC", state: "active" }, { label: "Dispatch", state: "pending" }];
  if (status === "PRODUCTION_STARTED" || status === "IN_PRODUCTION") return [{ label: "Confirmed", state: "done" }, { label: "Production", state: "active" }, { label: "QC", state: "pending" }, { label: "Dispatch", state: "pending" }];
  return [{ label: "Confirmed", state: "active" }, { label: "Production", state: "pending" }, { label: "QC", state: "pending" }, { label: "Dispatch", state: "pending" }];
}
function pillFor(status: string) {
  if (status === "READY_TO_DISPATCH") return { label: "Ready to Ship", bg: "#E0F2FE", color: "#1D4ED8" };
  if (status === "QC_PENDING" || status === "QC") return { label: "QC Review", bg: "#FEF3C7", color: "#92400E" };
  if (status === "PRODUCTION_STARTED" || status === "IN_PRODUCTION") return { label: "Production", bg: "#FDFCF8", color: "#D68B0E" };
  return { label: "Confirmed", bg: "#E8F6EF", color: "#008F55" };
}

export default function BuyerToShipPage() {
  const router = useRouter();
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [activeTab, setActiveTab] = useState<ToShipTab>("ALL");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [addressOrder, setAddressOrder] = useState<OrderRecord | null>(null);
  const [addressForm, setAddressForm] = useState<AddressForm>({ recipientName: "", phone: "", addressLine: "", city: "", state: "", postalCode: "", country: "India" });
  const [coordinates, setCoordinates] = useState<{ latitude: number; longitude: number } | null>(null);
  const [addressBusy, setAddressBusy] = useState(false);
  const [pinBusy, setPinBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const pinLookupRef = useRef(0);

  const load = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    setError("");
    try {
      const scope = readBuyerAuthScope();
      if (!scope.isAuthenticated || !scope.isBuyer || !scope.buyerOrgId) {
        router.replace(`/login?redirect=${encodeURIComponent("/buyer/to-ship")}`);
        return;
      }
      const [ordersResult, samplesResult, paymentResult] = await Promise.all([
        api.get<OrderRecord[]>("/purchase-orders"),
        api.get<any[]>("/samples").catch(() => []),
        api.get<{ orders?: any[] }>("/payments/dashboard").catch(() => ({ orders: [] })),
      ]);
      const samplesByOrder = new Map<string, any[]>();
      (Array.isArray(samplesResult) ? samplesResult : []).forEach((sample) => {
        if (sample.purchaseOrderId) samplesByOrder.set(sample.purchaseOrderId, [...(samplesByOrder.get(sample.purchaseOrderId) || []), sample]);
      });
      const paymentByOrder = new Map<string, any>();
      (Array.isArray(paymentResult?.orders) ? paymentResult.orders : []).forEach((entry) => {
        if (entry?.buyerOrgId === scope.buyerOrgId) paymentByOrder.set(entry.id, entry);
      });
      const buyerOrders = (Array.isArray(ordersResult) ? ordersResult : [])
        .filter((order) => order.buyerOrgId === scope.buyerOrgId && PRE_SHIP_STATUSES.has(order.status))
        .map((order) => {
          const payment = paymentByOrder.get(order.id);
          return { ...order, samples: samplesByOrder.get(order.id) || order.samples || [], paymentPlan: payment?.paymentPlan || null };
        });
      setOrders(buyerOrders);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to load orders to ship.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [router]);

  useEffect(() => { void load(); }, [load]);
  useRealtimeSync({ topics: TO_SHIP_TOPICS, onSync: () => load(true), pollIntervalMs: 30000 });

  const counts = useMemo(() => {
    const count = { ALL: orders.length, CONFIRMED: 0, IN_PRODUCTION: 0, READY: 0 };
    orders.forEach((order) => { count[bucket(order.status)] += 1; });
    return count;
  }, [orders]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return orders.filter((order) => {
      if (activeTab !== "ALL" && bucket(order.status) !== activeTab) return false;
      if (!query) return true;
      const summary = orderSummary(order);
      return [order.poNumber, order.supplier?.name, summary.title].some((value) => String(value || "").toLowerCase().includes(query));
    });
  }, [orders, activeTab, search]);

  const openAddressEditor = (order: OrderRecord) => {
    setNotice("");
    setAddressForm({
      recipientName: order.deliveryRecipientName || "",
      phone: order.deliveryPhone || "",
      addressLine: order.deliveryAddressLine || "",
      city: order.deliveryCity || "",
      state: order.deliveryState || "",
      postalCode: order.deliveryPostalCode || "",
      country: order.deliveryCountry || "India",
    });
    setCoordinates(order.deliveryLatitude != null && order.deliveryLongitude != null ? { latitude: order.deliveryLatitude, longitude: order.deliveryLongitude } : null);
    setAddressOrder(order);
  };

  const handlePinChange = async (value: string) => {
    const postalCode = value.replace(/\D/g, "").slice(0, 6);
    setAddressForm((current) => ({ ...current, postalCode, ...(postalCode.length < 6 ? { city: "", state: "", country: "India" } : {}) }));
    if (postalCode.length !== 6) { pinLookupRef.current += 1; setPinBusy(false); return; }
    const lookupId = ++pinLookupRef.current;
    setPinBusy(true);
    try {
      const response = await fetch(`https://api.postalpincode.in/pincode/${postalCode}`);
      if (!response.ok) throw new Error("PIN lookup unavailable");
      const payload = await response.json();
      const result = Array.isArray(payload) ? payload[0] : null;
      const office = result?.Status === "Success" && Array.isArray(result.PostOffice) ? result.PostOffice[0] : null;
      if (lookupId !== pinLookupRef.current) return;
      if (!office) { setNotice("PIN code not found. Please check the 6-digit PIN code."); return; }
      setAddressForm((current) => ({ ...current, postalCode, city: String(office.District || office.Block || ""), state: String(office.State || ""), country: String(office.Country || "India") }));
    } catch {
      if (lookupId === pinLookupRef.current) setNotice("Unable to verify PIN code. Enter City, State and Country manually.");
    } finally {
      if (lookupId === pinLookupRef.current) setPinBusy(false);
    }
  };

  const addLocationPin = () => {
    if (!navigator.geolocation) { setNotice("Location access is not available in this browser."); return; }
    navigator.geolocation.getCurrentPosition(
      (position) => { setCoordinates({ latitude: position.coords.latitude, longitude: position.coords.longitude }); setNotice("Location pin added."); },
      () => setNotice("Unable to get location. You can still save the postal address."),
      { enableHighAccuracy: false, timeout: 10000 }
    );
  };

  const submitAddress = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!addressOrder) return;
    if (pinBusy) { setNotice("Please wait while the PIN code lookup finishes."); return; }
    if (!/^\d{6}$/.test(addressForm.postalCode)) { setNotice("Please enter a valid 6-digit PIN code."); return; }
    if (!Object.values(addressForm).every((value) => value.trim())) { setNotice("Please complete all required delivery address fields."); return; }
    try {
      setAddressBusy(true);
      await api.put(`/purchase-orders/${encodeURIComponent(addressOrder.id)}/delivery-address`, { ...addressForm, ...(coordinates || {}) });
      const updated = addressOrder.deliveryAddressStatus === "CONFIRMED";
      setAddressOrder(null);
      await load(true);
      setNotice(updated ? "Delivery address updated. Supplier has been notified." : "Delivery address saved. Supplier has been notified.");
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "Unable to save delivery address. Please try again.");
    } finally {
      setAddressBusy(false);
    }
  };

  const tabs: { key: ToShipTab; label: string }[] = [
    { key: "ALL", label: "All" }, { key: "CONFIRMED", label: "Confirmed" },
    { key: "IN_PRODUCTION", label: "In Production" }, { key: "READY", label: "Ready" },
  ];

  return (
    <div className="min-h-[100dvh] bg-[#FDFCF8] text-[#17181C] md:hidden">
      <BuyerMobileHeader />
      <div className="flex h-[52px] items-center gap-2 border-b border-[#E9DCCB] bg-white px-4">
        <button type="button" onClick={() => router.back()} aria-label="Go back" className="grid h-10 w-10 -ml-2 place-items-center text-[#17181C]">
          <span className="material-symbols-outlined text-[20px]">arrow_back</span>
        </button>
        <h1 className="text-[18px] font-semibold tracking-[-0.2px]">To Ship</h1>
      </div>

      <section className="flex flex-col gap-2.5 border-b border-[#E9DCCB] bg-white px-4 py-2.5">
        <div className="flex items-center gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {tabs.map((tab) => (
            <button key={tab.key} type="button" onClick={() => setActiveTab(tab.key)}
              className={`shrink-0 min-h-[36px] rounded-full border px-3 py-1.5 text-[12px] font-medium ${activeTab === tab.key ? "border-[#D68B0E] bg-[#D68B0E] text-white font-semibold" : "border-[#E9DCCB] bg-white text-[#17181C]"}`}>
              {tab.label} ({counts[tab.key]})
            </button>
          ))}
        </div>
        <label className="flex h-[42px] items-center gap-2 rounded-[12px] border border-[#E9DCCB] bg-[#FDFCF8] px-3">
          <span className="material-symbols-outlined text-[18px] text-[#5C5852]">search</span>
          <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search by Order ID, Supplier..." className="min-w-0 flex-1 bg-transparent p-0 text-[13px] text-[#17181C] outline-none placeholder:text-[#8F877D]" />
          {search && <button type="button" onClick={() => setSearch("")} className="text-[#8F877D]"><span className="material-symbols-outlined text-[16px]">close</span></button>}
        </label>
      </section>

      <main className="min-h-[calc(100dvh-210px)] space-y-3 bg-[#FDFCF8] px-4 py-3 pb-[calc(84px+env(safe-area-inset-bottom))]">
        {notice && !addressOrder && <div className="rounded-lg bg-[#E8F6EF] px-3 py-2 text-[12px] font-semibold text-[#008F55]">{notice}</div>}
        {loading ? (
          <div className="space-y-3">{[0, 1, 2].map((item) => <div key={item} className="h-[220px] animate-pulse rounded-[16px] border border-[#E9DCCB] bg-white" />)}</div>
        ) : error ? (
          <div className="flex flex-col items-center gap-2.5 rounded-[16px] border border-[#E9DCCB] bg-white p-6 text-center">
            <span className="material-symbols-outlined text-[28px] text-[#8F877D]">cloud_alert</span>
            <p className="text-[14.5px] font-semibold">Unable to load orders</p>
            <p className="text-[12.5px] leading-[18px] text-[#5C5852]">{error}</p>
            <button type="button" onClick={() => void load(false)} className="mt-1 min-h-[42px] rounded-[12px] bg-[#D68B0E] px-5 text-[13.5px] font-semibold text-white">Try Again</button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center gap-2.5 rounded-[16px] border border-[#E9DCCB] bg-white p-6 text-center">
            <span className="material-symbols-outlined text-[36px] text-[#E9DCCB]">inventory_2</span>
            <p className="text-[14.5px] font-semibold">No orders awaiting shipment</p>
            <p className="text-[12.5px] leading-[18px] text-[#5C5852]">Orders in production, QC review, or ready to dispatch appear here.</p>
          </div>
        ) : filtered.map((order) => {
          const summary = orderSummary(order);
          const pill = pillFor(order.status);
          const ready = order.status === "READY_TO_DISPATCH";
          return (
            <article key={order.id} className="flex flex-col gap-2.5 rounded-[16px] border border-[#E9DCCB] bg-white p-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="text-[13.5px] font-semibold text-[#17181C]">#{order.poNumber}</h2>
                  <p className="mt-0.5 truncate text-[12px] font-normal text-[#5C5852]">{order.supplier?.name || "Verified Supplier"}</p>
                </div>
                <span className="shrink-0 rounded-full px-2.5 py-1 text-[11px] font-medium" style={{ backgroundColor: pill.bg, color: pill.color }}>{pill.label}</span>
              </div>

              <button type="button" onClick={() => router.push(`/production?orderId=${encodeURIComponent(order.id)}`)} className="flex items-center gap-3 py-1 text-left">
                <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-[10px] border border-[#E9DCCB] bg-[#FDFCF8] p-1">
                  {summary.image ? <img src={summary.image} alt={summary.title} className="h-full w-full object-contain" /> : <span className="material-symbols-outlined text-[24px] text-[#D68B0E]">checkroom</span>}
                </div>
                <div className="min-w-0 flex-1 space-y-0.5">
                  <p className="line-clamp-2 text-[13.5px] font-semibold text-[#17181C]">{summary.title}</p>
                  <p className="text-[12px] text-[#5C5852]">Qty: {summary.quantity.toLocaleString("en-IN")} pcs</p>
                  <p className="text-[15.5px] font-semibold text-[#17181C]">{formatMoney(order.totalAmount, order.currency)}</p>
                </div>
                <span className="material-symbols-outlined text-[18px] text-[#5C5852]">chevron_right</span>
              </button>

              {!ready && (
                <div className="mb-1 mt-1 flex items-start">
                  {stepsFor(order.status).map((step, index) => (
                    <div key={step.label} className="flex min-w-0 flex-1 flex-col items-center">
                      <div className="flex w-full items-center">
                        <span className={`h-[1.5px] flex-1 ${index === 0 ? "bg-transparent" : stepsFor(order.status)[index - 1].state === "done" ? "bg-[#008F55]" : "bg-[#E9DCCB]"}`} />
                        <span className={`flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border-[1.5px] ${step.state === "done" ? "border-[#008F55] bg-[#008F55]" : step.state === "active" ? "border-[#D68B0E] bg-[#D68B0E]" : "border-[#E9DCCB] bg-white"}`}>
                          {step.state === "done" ? <span className="material-symbols-outlined text-[11px] text-white">check</span> : step.state === "active" ? <span className="h-[6px] w-[6px] rounded-full bg-white" /> : null}
                        </span>
                        <span className={`h-[1.5px] flex-1 ${index === 3 ? "bg-transparent" : step.state === "done" ? "bg-[#008F55]" : "bg-[#E9DCCB]"}`} />
                      </div>
                      <span className="mt-1 px-[2px] text-center text-[10.5px] font-medium leading-[12.5px] text-[#3F3D39]">{step.label}</span>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex min-h-[34px] items-center gap-[7px] rounded-[10px] bg-[#E8F6EF] px-2.5 py-1.5">
                <span className={`material-symbols-outlined text-[16px] ${order.deliveryAddressStatus === "CONFIRMED" ? "text-[#008F55]" : "text-[#A66A00]"}`}>location_on</span>
                <p className={`flex-1 text-[11.5px] font-medium ${order.deliveryAddressStatus === "CONFIRMED" ? "text-[#008F55]" : "text-[#8A5700]"}`}>
                  {order.deliveryAddressStatus === "CONFIRMED" ? "Delivery address saved · Supplier will be notified of changes" : order.deliveryAddressStatus === "REQUESTED" ? "Supplier requested the delivery address" : "Add a delivery address before dispatch"}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2.5 pt-0.5">
                <button type="button" onClick={() => openAddressEditor(order)} className="min-h-[42px] rounded-[12px] bg-[#D68B0E] text-[13.5px] font-semibold text-white">
                  {order.deliveryAddressStatus === "CONFIRMED" ? "Edit Address" : "Add Address"}
                </button>
                <button type="button" onClick={() => router.push(`/production?orderId=${encodeURIComponent(order.id)}`)} className="min-h-[42px] rounded-[12px] border border-[#E9DCCB] bg-white text-[13.5px] font-semibold text-[#17181C]">
                  View Details
                </button>
              </div>
            </article>
          );
        })}
        {!loading && !error && filtered.length > 0 && (
          <button type="button" onClick={() => { setRefreshing(true); void load(true); }} className="mx-auto flex items-center gap-2 py-2 text-[12px] font-semibold text-[#A66B08]">
            <span className={`material-symbols-outlined text-[17px] ${refreshing ? "animate-spin" : ""}`}>refresh</span> Refresh orders
          </button>
        )}
      </main>

      <BuyerMobileBottomNav activeTab="orders" />

      {addressOrder && (
        <div className="fixed inset-0 z-[100] flex items-end bg-black/45">
          <div className="max-h-[88dvh] w-full rounded-t-[22px] bg-white px-[18px] pt-[10px] pb-[calc(20px+env(safe-area-inset-bottom))]">
            <div className="mx-auto mb-[14px] h-1 w-[42px] rounded-full bg-[#E9DCCB]" />
            <div className="mb-4 flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <h2 className="text-[18px] font-extrabold text-[#17181C]">{addressOrder.deliveryAddressStatus === "CONFIRMED" ? "Edit Delivery Address" : "Add Delivery Address"}</h2>
                <p className="mt-[3px] text-[12px] text-[#5C5852]">{addressOrder.poNumber}</p>
              </div>
              <button type="button" onClick={() => setAddressOrder(null)} aria-label="Close" className="p-1"><span className="material-symbols-outlined text-[24px] text-[#5C5852]">close</span></button>
            </div>
            <form onSubmit={submitAddress} className="max-h-[calc(88dvh-90px)] space-y-[11px] overflow-y-auto pb-2">
              {([
                ["recipientName", "Receiver Name", "Enter receiver name"],
                ["phone", "Mobile Number", "Enter contact number"],
                ["addressLine", "Full Address", "House / building, street, area"],
                ["postalCode", "PIN Code", "Enter 6-digit PIN code"],
                ["city", "City", "Auto-filled from PIN code"],
                ["state", "State", "Auto-filled from PIN code"],
                ["country", "Country", "Auto-filled from PIN code"],
              ] as const).map(([key, label, placeholder]) => (
                <label key={key} className="block space-y-[5px]">
                  <span className="text-[12px] font-bold text-[#17181C]">{label} *</span>
                  <input value={addressForm[key]} onChange={(event) => key === "postalCode" ? void handlePinChange(event.target.value) : setAddressForm((current) => ({ ...current, [key]: event.target.value }))} placeholder={placeholder} inputMode={key === "postalCode" || key === "phone" ? "numeric" : "text"} maxLength={key === "postalCode" ? 6 : key === "phone" ? 16 : undefined} className="min-h-[46px] w-full rounded-[11px] border border-[#E9DCCB] bg-white px-3 text-[14px] text-[#17181C] outline-none focus:border-[#D68B0E]" />
                  {key === "postalCode" && pinBusy && <span className="text-[11px] text-[#5C5852]">Finding city and state...</span>}
                </label>
              ))}
              <button type="button" onClick={addLocationPin} className="flex min-h-[44px] w-full items-center gap-2 rounded-[11px] border border-[#E9DCCB] px-3 text-left text-[12px] font-bold text-[#A66B08]">
                <span className="material-symbols-outlined text-[19px]">add_location_alt</span>
                <span className="flex-1">{coordinates ? "Location pin added" : "Add Location Pin (Optional)"}</span>
                {coordinates && <span className="material-symbols-outlined text-[18px] text-[#008F55]">check_circle</span>}
              </button>
              <p className="text-[11px] leading-4 text-[#5C5852]">Your supplier will be notified whenever you save an updated address. Address editing is locked after dispatch.</p>
              {notice && <p className="rounded-lg bg-[#FFF7EA] px-3 py-2 text-[12px] text-[#8A5700]">{notice}</p>}
              <button type="submit" disabled={addressBusy || pinBusy} className="flex min-h-[48px] w-full items-center justify-center rounded-xl bg-[#D68B0E] text-[14px] font-extrabold text-white disabled:opacity-60">
                {addressBusy ? "Saving..." : "Save Delivery Address"}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
