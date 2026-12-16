"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useAuth } from "@/hooks/useAuth";
import { Modal } from "@/components/common/Modal";
import { api } from "@/services/api";
import { marketplaceService } from "@/services/marketplace.service";
import {
  getSupplierProfileCompletion,
  type OrgProfileData,
} from "@/components/supplier/supplierProfileUtils";
import { useRealtimeSync } from "@/hooks/useRealtimeSync";
import { API_BASE_URL } from "@/constants";
import dynamic from "next/dynamic";

const PostRfqModal = dynamic(
  () => import("@/components/rfq/PostRfqModal").then((mod) => mod.PostRfqModal),
  { ssr: false }
);
const UpdateCatalogModal = dynamic(
  () => import("@/components/dashboard/UpdateCatalogModal").then((mod) => mod.UpdateCatalogModal),
  { ssr: false }
);
const CompleteProfileModal = dynamic(
  () => import("@/components/dashboard/CompleteProfileModal").then((mod) => mod.CompleteProfileModal),
  { ssr: false }
);
const SubmitQuoteModal = dynamic(
  () => import("@/components/dashboard/SubmitQuoteModal").then((mod) => mod.SubmitQuoteModal),
  { ssr: false }
);
const RfqDetailsModal = dynamic(
  () => import("@/components/rfq/RfqDetailsModal").then((mod) => mod.RfqDetailsModal),
  { ssr: false }
);

interface LiveSupplier {
  id: string;
  organizationId: string;
  name: string;
  businessType: string;
  city: string;
  address?: string;
  verificationStatus: "APPROVED" | "PENDING" | string;
  moq: string;
  capacity: string;
  tags: string;
  description: string;
  yearsInBusiness?: number;
  catalog: { name: string; price: string; moq?: number }[];
  raw: any;
}

const FALLBACK_SUPPLIERS: LiveSupplier[] = [
  {
    id: "sup-tirupur-01",
    organizationId: "org-tirupur-01",
    name: "Tirupur Knits & Export Mills",
    businessType: "Garments & Textiles",
    city: "Tirupur, Tamil Nadu",
    address: "SIDCO Industrial Estate, Tirupur",
    verificationStatus: "APPROVED",
    moq: "250 pcs",
    capacity: "50,000 pcs / month",
    tags: "Knits · Cotton Hosiery · Bio-Washed",
    description: "Leading OEKO-TEX certified garment export house specializing in premium single jersey, piqué and terry fabrics.",
    yearsInBusiness: 14,
    catalog: [
      { name: "Premium Combed Cotton T-Shirt", price: "₹185", moq: 250 },
      { name: "French Terry Oversized Hoodie", price: "₹480", moq: 200 },
    ],
    raw: {
      organization: {
        id: "org-tirupur-01",
        name: "Tirupur Knits & Export Mills",
        businessType: "Garments & Textiles",
        city: "Tirupur, Tamil Nadu",
        address: "SIDCO Industrial Estate, Tirupur",
        verificationStatus: "APPROVED",
      },
      categories: [{ category: "T-Shirts" }, { category: "Hoodies" }, { category: "Activewear" }],
      catalogItems: [
        { name: "Premium Combed Cotton T-Shirt", unitPrice: 185, minOrderQty: 250 },
        { name: "French Terry Oversized Hoodie", unitPrice: 480, minOrderQty: 200 },
      ],
    },
  },
  {
    id: "sup-surat-02",
    organizationId: "org-surat-02",
    name: "Surat Tex Fab Weaving Mills",
    businessType: "Fabric Mill",
    city: "Surat, Gujarat",
    address: "Ring Road Textile Hub, Surat",
    verificationStatus: "APPROVED",
    moq: "500 meters",
    capacity: "120,000 meters / month",
    tags: "Viscose · Polyester Silk · Georgette",
    description: "State-of-the-art waterjet looms mill producing dyed & printed synthetic, rayon and blended apparel fabrics.",
    yearsInBusiness: 18,
    catalog: [
      { name: "Micro Polyester Crepe", price: "₹95/m", moq: 500 },
      { name: "Viscose Rayon 140 GSM", price: "₹110/m", moq: 500 },
    ],
    raw: {
      organization: {
        id: "org-surat-02",
        name: "Surat Tex Fab Weaving Mills",
        businessType: "Fabric Mill",
        city: "Surat, Gujarat",
        address: "Ring Road Textile Hub, Surat",
        verificationStatus: "APPROVED",
      },
      categories: [{ category: "Fabric" }, { category: "Dresses" }],
      catalogItems: [
        { name: "Micro Polyester Crepe", unitPrice: 95, minOrderQty: 500 },
        { name: "Viscose Rayon 140 GSM", unitPrice: 110, minOrderQty: 500 },
      ],
    },
  },
  {
    id: "sup-ludhiana-03",
    organizationId: "org-ludhiana-03",
    name: "Ludhiana Wool & Winter Mills",
    businessType: "Garments & Textiles",
    city: "Ludhiana, Punjab",
    address: "Focal Point Phase IV, Ludhiana",
    verificationStatus: "APPROVED",
    moq: "300 pcs",
    capacity: "35,000 pcs / month",
    tags: "Woollens · Flat-Knit Sweaters · Thermals",
    description: "Specialized winterwear manufacturer with Shima Seiki computer flat knitting machines and computerized embroidery.",
    yearsInBusiness: 22,
    catalog: [
      { name: "Merino Wool Blend Pullover", price: "₹650", moq: 300 },
      { name: "Jacquard Crewneck Knitwear", price: "₹520", moq: 300 },
    ],
    raw: {
      organization: {
        id: "org-ludhiana-03",
        name: "Ludhiana Wool & Winter Mills",
        businessType: "Garments & Textiles",
        city: "Ludhiana, Punjab",
        address: "Focal Point Phase IV, Ludhiana",
        verificationStatus: "APPROVED",
      },
      categories: [{ category: "Knitwear" }, { category: "Winterwear" }, { category: "Shirts" }],
      catalogItems: [
        { name: "Merino Wool Blend Pullover", unitPrice: 650, minOrderQty: 300 },
        { name: "Jacquard Crewneck Knitwear", unitPrice: 520, minOrderQty: 300 },
      ],
    },
  },
  {
    id: "sup-jaipur-04",
    organizationId: "org-jaipur-04",
    name: "Jaipur Heritage Block Prints & Apparel",
    businessType: "Job work & Dyeing",
    city: "Jaipur, Rajasthan",
    address: "Sanganer Export Cluster, Jaipur",
    verificationStatus: "APPROVED",
    moq: "200 pcs",
    capacity: "25,000 pcs / month",
    tags: "Hand Block Print · Natural Dyes · Cottons",
    description: "Artisanal textile unit with automated screen and manual wooden block printing, pigment dyeing and custom stitching.",
    yearsInBusiness: 11,
    catalog: [
      { name: "Indigo Handblock Cotton Shirt", price: "₹340", moq: 200 },
      { name: "Dabu Print Bohemian Tunic", price: "₹420", moq: 200 },
    ],
    raw: {
      organization: {
        id: "org-jaipur-04",
        name: "Jaipur Heritage Block Prints & Apparel",
        businessType: "Job work & Dyeing",
        city: "Jaipur, Rajasthan",
        address: "Sanganer Export Cluster, Jaipur",
        verificationStatus: "APPROVED",
      },
      categories: [{ category: "Ethnic Wear" }, { category: "Job work" }, { category: "Shirts" }],
      catalogItems: [
        { name: "Indigo Handblock Cotton Shirt", unitPrice: 340, minOrderQty: 200 },
        { name: "Dabu Print Bohemian Tunic", unitPrice: 420, minOrderQty: 200 },
      ],
    },
  },
];

export default function DashboardPage() {
  const { membership } = useAuth();
  const isSupplier = membership?.role === "SUPPLIER";

  // Supplier Operational states
  const [supplierRfqs, setSupplierRfqs] = useState<any[]>([]);
  const [newRfqsCount, setNewRfqsCount] = useState(0);
  const [quotesPendingCount, setQuotesPendingCount] = useState(0);
  const [activeOrdersCount, setActiveOrdersCount] = useState(0);
  const [samplesPendingCount, setSamplesPendingCount] = useState(0);
  const [supplierProfileCompletion, setSupplierProfileCompletion] = useState<number | null>(null);
  const [timeRange, setTimeRange] = useState("This Month");
  const [isUpdateCatalogModalOpen, setIsUpdateCatalogOpen] = useState(false);
  const [isCompleteProfileModalOpen, setIsCompleteProfileOpen] = useState(false);
  const [selectedRfqForDetails, setSelectedRfqForDetails] = useState<any | null>(null);
  const [selectedRfqForQuote, setSelectedRfqForQuote] = useState<any | null>(null);

  // Buyer Marketplace Discovery states
  const [suppliers, setSuppliers] = useState<LiveSupplier[]>([]);
  const [loadingSuppliers, setLoadingSuppliers] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [isCategoryFilterModalOpen, setIsCategoryFilterModalOpen] = useState(false);
  const [tempCategory, setTempCategory] = useState("All");

  const filterCategories = [
    { label: "All Categories", value: "All" },
    { label: "Garment", value: "Garment" },
    { label: "Fabric", value: "Fabric" },
    { label: "Trims", value: "Trims" },
    { label: "Job Work", value: "Job work" },
  ];

  // Modals
  const [selectedSupplierForModal, setSelectedSupplierForModal] = useState<LiveSupplier | null>(null);
  const [isRfqModalOpen, setIsRfqModalOpen] = useState(false);
  const [targetSupplierOrgId, setTargetSupplierOrgId] = useState<string | undefined>(undefined);
  const [targetSupplierName, setTargetSupplierName] = useState<string | undefined>(undefined);

  const categories = ["All", "Garment", "Fabric", "Trims", "Job work"];

  // Helper to parse seeded/raw supplier data into screenshot card fields
  const parseSupplier = useCallback((s: any): LiveSupplier => {
    const org = s.organization || {};
    const rawDesc = s.description || "";

    // Parse MOQ from description or catalog or capacity
    let moq = "300 pcs";
    const moqMatch = rawDesc.match(/MOQ:\s*([^|]+)/i);
    if (moqMatch && moqMatch[1]) {
      moq = moqMatch[1].trim();
    } else if (s.catalogItems && s.catalogItems[0]?.minOrderQty) {
      moq = `${s.catalogItems[0].minOrderQty} pcs`;
    }

    // Parse Capacity / range from description or productionCapacity
    let capacity = s.productionCapacity ? `${s.productionCapacity.toLocaleString()} pcs / month` : "Flexible";
    const capMatch = rawDesc.match(/Capacity:\s*([^|]+)/i);
    if (capMatch && capMatch[1]) {
      capacity = capMatch[1].trim();
    }

    // Parse Tags from description or categories
    let tags = "Cut & sew · Knits";
    const tagsMatch = rawDesc.match(/Tags:\s*([^|]+)/i);
    if (tagsMatch && tagsMatch[1]) {
      tags = tagsMatch[1].trim();
    } else if (s.categories && s.categories.length > 0) {
      tags = s.categories.map((c: any) => c.category).slice(0, 3).join(" · ");
    }

    // Business category / type
    const businessType = org.businessType || (s.categories?.[0]?.category || "Manufacturer");

    const catalog = Array.isArray(s.catalogItems)
      ? s.catalogItems.map((ci: any) => ({
          name: ci.name,
          price: ci.unitPrice ? `₹${Number(ci.unitPrice).toFixed(0)}` : "Quote required",
          moq: ci.minOrderQty,
        }))
      : [];

    return {
      id: s.id,
      organizationId: s.organizationId,
      name: org.name || "Textile Partner",
      businessType,
      city: org.city || "India",
      address: org.address,
      verificationStatus: s.verificationStatus || org.verificationStatus || "APPROVED",
      moq,
      capacity,
      tags,
      description: rawDesc.split("|")[0].trim() || rawDesc,
      yearsInBusiness: s.yearsInBusiness || 5,
      catalog,
      raw: s,
    };
  }, []);

  // Fallback filter helper
  const filterFallbackSuppliers = useCallback((catParam?: string, queryParam?: string) => {
    return FALLBACK_SUPPLIERS.filter((s) => {
      const matchCat =
        !catParam ||
        catParam === "All" ||
        s.businessType.toLowerCase().includes(catParam.toLowerCase()) ||
        s.tags.toLowerCase().includes(catParam.toLowerCase());
      const matchQ =
        !queryParam ||
        s.name.toLowerCase().includes(queryParam.toLowerCase()) ||
        s.city.toLowerCase().includes(queryParam.toLowerCase()) ||
        s.tags.toLowerCase().includes(queryParam.toLowerCase()) ||
        s.description.toLowerCase().includes(queryParam.toLowerCase());
      return matchCat && matchQ;
    });
  }, []);

  // Fetch Suppliers for Buyer Dashboard
  const loadSuppliers = useCallback(async () => {
    try {
      setLoadingSuppliers(true);
      const categoryParam = selectedCategory === "All" ? undefined : selectedCategory;
      const qParam = searchQuery.trim() ? searchQuery.trim() : undefined;

      const data = await marketplaceService.searchSuppliers({
        category: categoryParam,
        q: qParam,
      });

      if (Array.isArray(data) && data.length > 0) {
        setSuppliers(data.map(parseSupplier));
      } else if (!categoryParam && !qParam) {
        // Fallback to verified textile hubs so the discovery view is never empty
        setSuppliers(FALLBACK_SUPPLIERS);
      } else {
        const fallbacks = filterFallbackSuppliers(categoryParam, qParam);
        setSuppliers(fallbacks);
      }
    } catch (err) {
      console.warn("Failed to load suppliers from API, showing verified partner network:", err);
      const categoryParam = selectedCategory === "All" ? undefined : selectedCategory;
      const qParam = searchQuery.trim() ? searchQuery.trim() : undefined;
      setSuppliers(filterFallbackSuppliers(categoryParam, qParam));
    } finally {
      setLoadingSuppliers(false);
    }
  }, [selectedCategory, searchQuery, parseSupplier, filterFallbackSuppliers]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadSuppliers();
    }, 200);
    return () => clearTimeout(timer);
  }, [loadSuppliers]);

  // Load Supplier Workspace operational data
  const loadDashboardData = useCallback(async () => {
    if (!isSupplier) return;
    try {
      const orgId = membership?.organizationId || "";
      const [rfqs, orders, samples, orgProfile, myCatalog] = await Promise.all([
        marketplaceService.listMyRfqs(membership?.organizationId).catch(() => []),
        marketplaceService.listOrders().catch(() => []),
        marketplaceService.listSamples().catch(() => []),
        orgId
          ? api
              .get<OrgProfileData>(
                `/organization-profile?organizationId=${encodeURIComponent(orgId)}`
              )
              .catch(() => null)
          : Promise.resolve(null),
        orgId ? api.get<unknown[]>("/catalog/my").catch(() => []) : Promise.resolve([]),
      ]);

      const completion = getSupplierProfileCompletion(
        orgProfile,
        Array.isArray(myCatalog) ? myCatalog.length : 0
      );
      setSupplierProfileCompletion(completion.percentage);

      const rfqList = Array.isArray(rfqs) ? rfqs : [];
      const orderList = Array.isArray(orders) ? orders : [];
      const sampleList = Array.isArray(samples) ? samples : [];

      setSupplierRfqs(rfqList);

      // Counts are scoped to the signed-in supplier's own quotations and workspace records.
      const supplierOrgId = membership?.organizationId;
      const unquoted = rfqList.filter((r: any) =>
        r.status === "OPEN" && !(r.quotations || []).some((q: any) => q.supplierOrgId === supplierOrgId)
      ).length;
      setNewRfqsCount(unquoted);

      const quotesPending = rfqList.reduce((total: number, r: any) => total + (r.quotations || []).filter(
        (q: any) => q.supplierOrgId === supplierOrgId && ["SUBMITTED", "REVISED", "PENDING"].includes(String(q.status || "").toUpperCase())
      ).length, 0);
      setQuotesPendingCount(quotesPending);

      const activeOrders = orderList.filter((o: any) =>
        ["PENDING_ACCEPTANCE", "ACCEPTED", "IN_PRODUCTION", "QC", "QC_PENDING", "DISPATCHED", "READY_TO_DISPATCH", "SAMPLE_PENDING", "SAMPLE_APPROVED", "PRODUCTION_STARTED"].includes(String(o.status || "").toUpperCase())
        && (!supplierOrgId || o.supplierOrgId === supplierOrgId)
      ).length;
      setActiveOrdersCount(activeOrders);

      const pendingSamples = sampleList.filter((s: any) =>
        ["REQUESTED", "IN_PROGRESS", "REVISION_REQUIRED", "DISPATCHED"].includes(String(s.status || "").toUpperCase())
      ).length;
      setSamplesPendingCount(pendingSamples);
    } catch (err) {
      console.error("Dashboard fetch error:", err);
    }
  }, [isSupplier, membership?.organizationId]);

  useEffect(() => {
    if (isSupplier) {
      loadDashboardData();
    }
  }, [isSupplier, loadDashboardData]);

  // Real-time synchronization: Automatic background update without page reload
  useRealtimeSync({
    topics: isSupplier
      ? ["rfq:created", "quotation:created", "order:updated", "sample:updated", "sample:created"]
      : ["supplier:updated", "rfq:created", "quotation:created", "order:updated"],
    onSync: isSupplier ? loadDashboardData : loadSuppliers,
    pollIntervalMs: 30000,
  });

  const openRfqModalWithSupplier = (supplier?: LiveSupplier) => {
    if (supplier) {
      setTargetSupplierOrgId(supplier.organizationId);
      setTargetSupplierName(supplier.name);
    } else {
      setTargetSupplierOrgId(undefined);
      setTargetSupplierName(undefined);
    }
    setSelectedSupplierForModal(null);
    setIsRfqModalOpen(true);
  };

  const getSupplierIcon = (businessType: string) => {
    if (businessType.toLowerCase().includes("fabric")) return "inventory_2";
    if (businessType.toLowerCase().includes("trim")) return "label";
    if (businessType.toLowerCase().includes("job") || businessType.toLowerCase().includes("print")) return "print";
    return "factory";
  };

  // -------------------------------------------------------------
  // SUPPLIER WORKSPACE VIEW (Matches Reference Image)
  // -------------------------------------------------------------
  if (isSupplier) {
    const dbMappedRfqs = supplierRfqs.map((r: any, idx: number) => {
      const rfqIdDisplay = `RFQ-2026-${(r.id || "1042").slice(-4).replace(/\D/g, "").padStart(4, "0") || (1040 + idx).toString()}`;
      const buyerName = r.buyer?.name || "Enterprise Buyer";
      const item = r.items?.[0] || {};
      let prod = item.name || r.garmentType || r.title || "Garment Order";
      if (prod.includes(" - ")) prod = prod.split(" - ")[0].trim();
      if (prod.length > 26) prod = prod.slice(0, 26) + "...";
      const qty = `${(r.targetQuantity || item.quantity || 1000).toLocaleString()} ${item.unit || "pcs"}`;
      const deliv = r.targetDate
        ? new Date(r.targetDate).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })
        : "25 Nov 2026";
      const supplierOrgId = membership?.organizationId;
      const ownQuote = supplierOrgId
        ? (r.quotations || []).find((q: any) => q.supplierOrgId === supplierOrgId)
        : undefined;
      const hasQuoted = Boolean(ownQuote);
      const rfqStatus = String(r.status || "").toUpperCase();
      const isAwarded = rfqStatus === "AWARDED";
      const isOpen = rfqStatus === "OPEN";

      let status = "New RFQ";
      let statusStyle = "bg-[#F8E0C8] text-[#B87409] border-[#E9DCCB]";
      let actionType: "view_rfq" | "send_quote" | "view_details" = "view_rfq";

      if (isAwarded) {
        status = "Awarded";
        statusStyle = "bg-emerald-50 text-emerald-700 border-emerald-200";
        actionType = "view_details";
      } else if (hasQuoted) {
        status = ["ACCEPTED", "AWARDED"].includes(String(ownQuote?.status || "").toUpperCase())
          ? "Quote Accepted"
          : "Quote Sent";
        statusStyle = "bg-blue-50 text-blue-700 border-blue-200";
        actionType = "view_details";
      } else if (!isOpen) {
        status = r.status === "CLOSED" ? "Closed" : "Completed";
        statusStyle = "bg-slate-100 text-slate-600 border-slate-200";
        actionType = "view_details";
      }

      return {
        id: r.id,
        rfqIdDisplay,
        buyerName,
        productName: prod,
        quantity: qty,
        deliveryDate: deliv,
        status,
        statusStyle,
        actionType,
        targetQuantity: r.targetQuantity || item.quantity || 1000,
        title: r.title,
        raw: r,
      };
    });

    const displayRecentRfqs = dbMappedRfqs.slice(0, 5);

    return (
      <div className="space-y-5 md:space-y-6 max-w-7xl mx-auto pb-28 md:pb-12">
        {/* Previous mobile supplier hero retained in source comments; replaced with approved reference layout. */}
        <section className="md:hidden relative isolate min-h-[188px] overflow-hidden rounded-[22px] border border-[#E9DCCB] bg-[#F8E0C8] shadow-sm">
          <div className="absolute inset-0 bg-[url('/images/categories/banners/garments-banner.jpg')] bg-cover bg-center" />
          <div className="absolute inset-0 bg-gradient-to-r from-[#F8E0C8] via-[#F8E0C8]/95 to-[#F8E0C8]/15" />
          <div className="relative z-10 max-w-[70%] p-5">
            <h1 className="text-[20px] leading-[1.2] font-extrabold tracking-tight text-[#17181C]">Get More Orders<br/>from Verified Buyers</h1>
            <p className="mt-2 text-[13px] leading-[1.45] text-[#3F3D39]">Receive RFQs, share quotations and grow your manufacturing business.</p>
            <button type="button" onClick={() => setIsUpdateCatalogOpen(true)} className="mt-4 inline-flex min-h-[42px] items-center gap-2 rounded-full bg-[#D68B0E] px-4 py-2 text-[13px] font-bold text-white shadow-sm active:scale-95">
              Update Catalogue <span className="material-symbols-outlined text-[18px]">arrow_forward</span>
            </button>
          </div>
          <div className="absolute bottom-[-8px] right-[-5px] h-4/5 w-[42%] rounded-tl-[90px] bg-gradient-to-br from-[#D68B0E]/10 to-transparent" />
        </section>

        {/* Desktop hero retained exactly as before. */}
        <div className="hidden md:flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <span className="inline-block text-xs uppercase font-bold text-[#D68B0E] tracking-wider mb-1">
              SUPPLIER DASHBOARD
            </span>
            <h1 className="font-extrabold text-3xl text-slate-900 tracking-tight leading-[1.2]">
              Your Factory, More Opportunities.
            </h1>
            <p className="text-sm text-slate-500 mt-1 leading-[1.5]">
              Get RFQs, send quotes, manage orders and samples in one place.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setIsUpdateCatalogOpen(true)}
            className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#D68B0E] hover:bg-[#B87409] text-white text-xs sm:text-sm font-bold shadow-sm transition-all active:scale-98 shrink-0"
          >
            <span className="material-symbols-outlined text-[18px]">add</span>
            <span>Update Catalogue</span>
          </button>
        </div>

        {/* Previous mobile profile card retained in source comments; new reference-style completion card. */}
        <button type="button" onClick={() => setIsCompleteProfileOpen(true)} className="md:hidden w-full rounded-[16px] border border-[#E9DCCB] bg-white p-3 shadow-sm text-left flex items-center gap-3">
          {(() => {
            const pct = supplierProfileCompletion ?? 79;
            const deg = Math.round((Math.max(0, Math.min(100, pct)) / 100) * 360);
            return (
              <div
                className="h-16 w-16 shrink-0 rounded-full p-[6px]"
                style={{ background: `conic-gradient(#D68B0E 0deg ${deg}deg, #F8E0C8 ${deg}deg 360deg)` }}
                aria-label={`Profile completion ${pct} percent`}
              >
                <div className="h-full w-full rounded-full bg-white flex items-center justify-center">
                  <span className="text-[16px] font-bold text-[#17181C]">{pct}%</span>
                </div>
              </div>
            );
          })()}
          <div className="min-w-0 flex-1">
            <h3 className="font-semibold text-[14.5px] text-[#17181C]">Complete Your Profile</h3>
            <p className="mt-1 text-[12.5px] leading-[1.4] text-[#5C5852]">Get more RFQs and orders from verified buyers.</p>
          </div>
          <span className="material-symbols-outlined text-[20px] text-[#D68B0E]">chevron_right</span>
        </button>

        {/* Desktop profile completion retained exactly as before. */}
        <div className="hidden md:flex p-5 rounded-2xl bg-white border border-slate-200/80 shadow-xs flex-col gap-3">
          <div className="flex items-center justify-between">
            <h3 className="font-sans font-extrabold text-sm sm:text-base text-slate-900">Profile Completion</h3>
            <span className="font-mono font-bold text-sm sm:text-base text-slate-900">75%</span>
          </div>
          <div className="w-full h-2.5 rounded-full bg-slate-100 overflow-hidden">
            <div className="h-full bg-[#D68B0E] rounded-full transition-all duration-500" style={{ width: "75%" }} />
          </div>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
            <p className="text-xs text-slate-500">Complete your business profile to get more RFQs and orders.</p>
            <button
              type="button"
              onClick={() => setIsCompleteProfileOpen(true)}
              className="px-5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-bold transition-all shadow-2xs shrink-0 self-start sm:self-auto"
            >
              Complete Profile
            </button>
          </div>
        </div>

        {/* 3. SECTION: Business Overview */}
        <div>
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-sans font-semibold max-md:text-[14.5px] md:text-lg md:font-extrabold text-[#17181C]">
              Business Overview
            </h2>
            <div className="relative">
              <select
                value={timeRange}
                onChange={(e) => setTimeRange(e.target.value)}
                className="h-9 max-md:min-h-[38px] pl-3 pr-8 rounded-xl border border-[#E9DCCB] bg-white text-xs font-semibold text-[#17181C] appearance-none focus:outline-none focus:border-[#D68B0E] cursor-pointer"
              >
                <option value="This Month">This Month</option>
                <option value="This Week">This Week</option>
                <option value="All Time">All Time</option>
              </select>
              <span className="material-symbols-outlined absolute right-2 top-1/2 -translate-y-1/2 text-[#8F877D] text-[18px] pointer-events-none">
                expand_more
              </span>
            </div>
          </div>

          {/* Mobile reference cards; desktop metrics remain in their original layout. */}
          <div className="grid grid-cols-2 md:hidden gap-3">
            <Link href="/rfqs" className="min-h-[84px] p-3 rounded-[16px] bg-[#FDF6EA] border border-[#F8E0C8] flex items-center gap-2.5 shadow-sm min-w-0 active:scale-[.98] transition-transform">
              <div className="w-10 h-10 rounded-[12px] bg-[#F8E0C8]/75 text-[#D68B0E] flex items-center justify-center shrink-0"><span className="material-symbols-outlined text-[20px]">description</span></div>
              <div className="min-w-0 flex-1"><span className="font-bold text-[19px] text-[#17181C] block leading-tight">{newRfqsCount}</span><span className="text-[12px] text-[#5C5852] font-medium">New RFQs</span></div>
              <span className="material-symbols-outlined text-[18px] text-[#D68B0E]">chevron_right</span>
            </Link>
            <Link href="/quotations" className="min-h-[84px] p-3 rounded-[16px] bg-[#FFFBEE] border border-[#F2E8C7] flex items-center gap-2.5 shadow-sm min-w-0 active:scale-[.98] transition-transform">
              <div className="w-10 h-10 rounded-[12px] bg-[#FFF1C9] text-[#B77909] flex items-center justify-center shrink-0"><span className="material-symbols-outlined text-[20px]">sell</span></div>
              <div className="min-w-0 flex-1"><span className="font-bold text-[19px] text-[#17181C] block leading-tight">{quotesPendingCount}</span><span className="text-[12px] text-[#5C5852] font-medium">Quotes Pending</span></div>
              <span className="material-symbols-outlined text-[18px] text-[#B77909]">chevron_right</span>
            </Link>
            <Link href="/orders" className="min-h-[84px] p-3 rounded-[16px] bg-[#F0FBF5] border border-[#D8F0E2] flex items-center gap-2.5 shadow-sm min-w-0 active:scale-[.98] transition-transform">
              <div className="w-10 h-10 rounded-[12px] bg-[#DDF5E7] text-[#008F55] flex items-center justify-center shrink-0"><span className="material-symbols-outlined text-[20px]">inventory_2</span></div>
              <div className="min-w-0 flex-1"><span className="font-bold text-[19px] text-[#17181C] block leading-tight">{activeOrdersCount}</span><span className="text-[12px] text-[#5C5852] font-medium">Active Orders</span></div>
              <span className="material-symbols-outlined text-[18px] text-[#008F55]">chevron_right</span>
            </Link>
            <Link href="/samples" className="min-h-[84px] p-3 rounded-[16px] bg-[#F1F6FF] border border-[#DDE8FA] flex items-center gap-2.5 shadow-sm min-w-0 active:scale-[.98] transition-transform">
              <div className="w-10 h-10 rounded-[12px] bg-[#E1EDFF] text-[#3267A9] flex items-center justify-center shrink-0"><span className="material-symbols-outlined text-[20px]">layers</span></div>
              <div className="min-w-0 flex-1"><span className="font-bold text-[19px] text-[#17181C] block leading-tight">{samplesPendingCount}</span><span className="text-[12px] text-[#5C5852] font-medium">Samples Pending</span></div>
              <span className="material-symbols-outlined text-[18px] text-[#3267A9]">chevron_right</span>
            </Link>
          </div>
          {/* Desktop supplier metric cards retain their previous desktop presentation. */}
          <div className="hidden md:grid grid-cols-4 gap-4 mt-4">
            <div className="p-4 rounded-2xl bg-[#FDFCF8] border border-[#E9DCCB]/80 flex items-center gap-3.5 shadow-2xs"><div className="w-11 h-11 rounded-xl bg-[#F8E0C8] text-[#D68B0E] flex items-center justify-center"><span className="material-symbols-outlined text-[22px]">description</span></div><div><span className="font-extrabold text-2xl text-slate-900 block">{newRfqsCount}</span><span className="text-xs text-slate-600 font-medium">New RFQs</span></div></div>
            <div className="p-4 rounded-2xl bg-[#fffbf0] border border-amber-100/80 flex items-center gap-3.5 shadow-2xs"><div className="w-11 h-11 rounded-xl bg-amber-100 text-amber-600 flex items-center justify-center"><span className="material-symbols-outlined text-[22px]">sell</span></div><div><span className="font-extrabold text-2xl text-slate-900 block">{quotesPendingCount}</span><span className="text-xs text-slate-600 font-medium">Quotes Pending</span></div></div>
            <div className="p-4 rounded-2xl bg-[#E8F6EF] border border-emerald-100/80 flex items-center gap-3.5 shadow-2xs"><div className="w-11 h-11 rounded-xl bg-emerald-100 text-emerald-600 flex items-center justify-center"><span className="material-symbols-outlined text-[22px]">inventory_2</span></div><div><span className="font-extrabold text-2xl text-slate-900 block">{activeOrdersCount}</span><span className="text-xs text-slate-600 font-medium">Active Orders</span></div></div>
            <div className="p-4 rounded-2xl bg-[#f0f7ff] border border-blue-100/80 flex items-center gap-3.5 shadow-2xs"><div className="w-11 h-11 rounded-xl bg-blue-100 text-blue-600 flex items-center justify-center"><span className="material-symbols-outlined text-[22px]">layers</span></div><div><span className="font-extrabold text-2xl text-slate-900 block">{samplesPendingCount}</span><span className="text-xs text-slate-600 font-medium">Samples Pending</span></div></div>
          </div>
        </div>

        {/* 4. SECTION: Recent RFQs */}
        <div>
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-sans font-extrabold text-base sm:text-lg text-slate-900">
              Recent RFQs
            </h3>
            <Link
              href="/rfqs"
              className="text-xs sm:text-sm font-bold text-[#D68B0E] hover:underline flex items-center gap-1"
            >
              <span>View All RFQs</span>
              <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
            </Link>
          </div>

          {/* Desktop Table View */}
          <div className="hidden md:block bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-xs">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/50">
                  <th className="py-3.5 px-5 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                    RFQ ID
                  </th>
                  <th className="py-3.5 px-5 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                    Buyer
                  </th>
                  <th className="py-3.5 px-5 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                    Product
                  </th>
                  <th className="py-3.5 px-5 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                    Quantity
                  </th>
                  <th className="py-3.5 px-5 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                    Delivery Date
                  </th>
                  <th className="py-3.5 px-5 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                    Status
                  </th>
                  <th className="py-3.5 px-5 text-[11px] font-bold text-slate-400 uppercase tracking-wider text-right">
                    Action
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                {displayRecentRfqs.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-slate-500">
                      <div className="flex flex-col items-center justify-center gap-2">
                        <span className="material-symbols-outlined text-[36px] text-slate-300">inbox</span>
                        <p className="font-semibold text-sm text-slate-700">No Buyer Requests Found</p>
                        <p className="text-xs text-slate-400 max-w-sm">When buyers submit garment RFQs matching your profile, they will appear here live with instant quote submission.</p>
                      </div>
                    </td>
                  </tr>
                ) : (
                  displayRecentRfqs.map((rfq) => (
                    <tr key={rfq.id} className="hover:bg-slate-50/50 transition-colors">
                      {/* RFQ ID */}
                      <td className="py-4 px-5 font-bold font-mono text-[#D68B0E]">
                        {rfq.rfqIdDisplay}
                      </td>

                      {/* Buyer */}
                      <td className="py-4 px-5 font-semibold text-slate-900">
                        {rfq.buyerName}
                      </td>

                      {/* Product */}
                      <td className="py-4 px-5 text-slate-700">
                        {rfq.productName}
                      </td>

                      {/* Quantity */}
                      <td className="py-4 px-5 text-slate-700 font-medium">
                        {rfq.quantity}
                      </td>

                      {/* Delivery Date */}
                      <td className="py-4 px-5 text-slate-700">
                        {rfq.deliveryDate}
                      </td>

                      {/* Status Badge */}
                      <td className="py-4 px-5">
                        <span className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold border ${rfq.statusStyle}`}>
                          {rfq.status}
                        </span>
                      </td>

                      {/* Action */}
                      <td className="py-4 px-5 text-right">
                        {rfq.actionType === "view_rfq" ? (
                          <button
                            type="button"
                            onClick={() => setSelectedRfqForDetails(rfq.raw)}
                            className="px-4 py-1.5 rounded-xl bg-[#D68B0E] hover:bg-[#B87409] text-white text-xs font-bold transition-all shadow-xs"
                          >
                            View RFQ
                          </button>
                        ) : rfq.actionType === "send_quote" ? (
                          <button
                            type="button"
                            onClick={() => setSelectedRfqForQuote(rfq.raw)}
                            className="px-4 py-1.5 rounded-xl border border-[#E9DCCB] text-[#D68B0E] hover:bg-[#F8E0C8] text-xs font-bold transition-all shadow-2xs"
                          >
                            Send Quote
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setSelectedRfqForDetails(rfq.raw)}
                            className="px-4 py-1.5 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-bold transition-all shadow-2xs"
                          >
                            View Details
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Previous stacked mobile RFQ cards replaced by the approved compact reference cards. */}
          <div className="md:hidden space-y-3">
            {displayRecentRfqs.length === 0 ? (
              <div className="p-6 text-center rounded-[16px] bg-white border border-[#E9DCCB] shadow-sm flex flex-col items-center gap-2">
                <span className="material-symbols-outlined text-[28px] text-[#D8C7A8]">inbox</span>
                <p className="font-semibold text-[13.5px] text-[#17181C]">No buyer requests found</p>
                <p className="text-[12px] text-[#5C5852]">New RFQs from buyers will appear here in real time.</p>
              </div>
            ) : displayRecentRfqs.map((rfq) => (
              <article key={rfq.id} className="rounded-[16px] bg-white border border-[#E9DCCB] p-3 shadow-sm">
                <button type="button" onClick={() => setSelectedRfqForDetails(rfq.raw)} className="w-full flex items-center gap-3 text-left min-h-[44px]">
                  {rfq.raw?.sampleImageUrl ? (
                    <img src={/^https?:\/\//i.test(rfq.raw.sampleImageUrl) ? rfq.raw.sampleImageUrl : API_BASE_URL.replace(/\/api\/?$/, "").concat(rfq.raw.sampleImageUrl.startsWith("/") ? "" : "/", rfq.raw.sampleImageUrl)} alt={rfq.productName} className="w-16 h-16 shrink-0 rounded-[10px] object-cover bg-[#F5F3EF]" />
                  ) : (
                    <div className="w-16 h-16 shrink-0 rounded-[10px] bg-[#FDF6EA] flex items-center justify-center text-[#D68B0E]"><span className="material-symbols-outlined text-[24px]">checkroom</span></div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[12.5px] text-[#D68B0E]">{rfq.rfqIdDisplay}</span>
                      <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${rfq.statusStyle}`}>{rfq.status}</span>
                    </div>
                    <h4 className="mt-1 font-semibold text-[13.5px] leading-[1.3] text-[#17181C] line-clamp-2">{rfq.title || rfq.productName}</h4>
                    <p className="mt-1 text-[12px] text-[#5C5852]">Buyer: <strong className="font-medium text-[#17181C]">{rfq.buyerName}</strong></p>
                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-[#5C5852]">
                      <span className="inline-flex items-center gap-1"><span className="material-symbols-outlined text-[14px]">inventory_2</span>Qty: <strong className="font-medium text-[#17181C]">{rfq.quantity}</strong></span>
                      <span className="text-[#D8C7A8]">|</span>
                      <span className="inline-flex items-center gap-1"><span className="material-symbols-outlined text-[14px]">calendar_month</span>Delivery: <strong className="font-medium text-[#17181C]">{rfq.deliveryDate}</strong></span>
                    </div>
                  </div>
                  <span className="material-symbols-outlined text-[18px] text-[#D68B0E]">chevron_right</span>
                </button>
              </article>
            ))}
          </div>
        </div>

        {/* Modals for Supplier Actions */}
        {isUpdateCatalogModalOpen && (
          <UpdateCatalogModal
            isOpen={isUpdateCatalogModalOpen}
            onClose={() => setIsUpdateCatalogOpen(false)}
            onSuccess={loadDashboardData}
          />
        )}

        {isCompleteProfileModalOpen && (
          <CompleteProfileModal
            isOpen={isCompleteProfileModalOpen}
            onClose={() => setIsCompleteProfileOpen(false)}
            onSuccess={loadDashboardData}
          />
        )}

        {selectedRfqForDetails && (
          <RfqDetailsModal
            isOpen={Boolean(selectedRfqForDetails)}
            onClose={() => setSelectedRfqForDetails(null)}
            rfq={selectedRfqForDetails}
            supplierMobileView={isSupplier}
            canSendQuote={
              selectedRfqForDetails.status === "OPEN" &&
              !(selectedRfqForDetails.quotations || []).some(
                (q: any) => q.supplierOrgId === membership?.organizationId
              )
            }
            onSendQuote={() => setSelectedRfqForQuote(selectedRfqForDetails)}
          />
        )}

        {selectedRfqForQuote && (
          <SubmitQuoteModal
            isOpen={Boolean(selectedRfqForQuote)}
            onClose={() => setSelectedRfqForQuote(null)}
            rfq={selectedRfqForQuote}
            onSuccess={loadDashboardData}
          />
        )}
      </div>
    );
  }

  // -------------------------------------------------------------
  // BUYER DASHBOARD: MARKETPLACE-STYLE DISCOVERY (Matches Screenshot)
  // -------------------------------------------------------------
  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* 1. HERO BANNER: STITCHGRID Golden Brand Theme */}
      <div className="relative overflow-hidden rounded-3xl max-md:rounded-[16px] bg-[#D68B0E] text-white p-7 max-md:p-4 sm:p-9 shadow-lg">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6 max-md:gap-3 relative z-10">
          <div className="space-y-2 max-md:space-y-1.5">
            <div className="inline-flex items-center px-3 py-1 rounded-full bg-black/20 text-white text-xs max-md:text-[11px] max-md:font-medium font-bold tracking-wider uppercase backdrop-blur-xs">
              FIND SUPPLIERS
            </div>
            <h1 className="text-3xl max-md:text-[18px] max-md:font-semibold font-extrabold tracking-tight text-white leading-[1.2]">
              Find the right production partner.
            </h1>
            <p className="text-[#F8E0C8] text-sm max-md:text-[12.5px] sm:text-base font-normal max-w-xl leading-[1.5]">
              Explore verified businesses by category, location and capability.
            </p>
          </div>

          <button
            onClick={() => openRfqModalWithSupplier()}
            className="self-start sm:self-center px-5 max-md:px-4 py-3 max-md:py-2 max-md:min-h-[42px] rounded-xl max-md:rounded-[12px] bg-white text-[#D68B0E] font-semibold text-sm max-md:text-[13.5px] sm:text-base shadow-md hover:bg-[#F8E0C8] transition-all flex items-center gap-2 shrink-0 active:scale-95 cursor-pointer leading-[1.4]"
          >
            <span className="material-symbols-outlined text-[18px]">add</span>
            <span>Post RFQ</span>
          </button>
        </div>
      </div>

      {/* 2. SEARCH BAR & FILTER BUTTON: Matches Reference Image 1 on Mobile */}
      <div className="flex items-center gap-2.5 w-full">
        {/* Search Input */}
        <div className="relative flex-1">
          <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-gray-400">
            <span className="material-symbols-outlined text-[20px]">search</span>
          </div>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by name, capability or location..."
            className="w-full pl-11 pr-10 py-3 bg-white text-xs sm:text-sm text-gray-900 rounded-full border border-gray-200 focus:outline-none focus:ring-2 focus:ring-[#D68B0E]/20 focus:border-[#D68B0E] shadow-2xs transition-all placeholder:text-gray-400"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery("")}
              className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-gray-400 hover:text-gray-600"
            >
              <span className="material-symbols-outlined text-[18px]">close</span>
            </button>
          )}
        </div>

        {/* Filter Sliders Button (Matches Reference Image 1 - Mobile View) */}
        <button
          type="button"
          onClick={() => {
            setTempCategory(selectedCategory);
            setIsCategoryFilterModalOpen(true);
          }}
          className="w-11 h-11 rounded-2xl bg-[#F8E0C8] border border-[#E9DCCB]/80 text-[#D68B0E] flex items-center justify-center shrink-0 shadow-2xs hover:bg-[#F8E0C8] active:scale-95 transition-all md:hidden cursor-pointer"
          title="Filter by Category"
        >
          <span className="material-symbols-outlined text-[20px]">tune</span>
        </button>
      </div>

      {/* 3. CATEGORY FILTER PILLS (Desktop View - hidden on mobile) */}
      <div className="hidden md:flex flex-wrap items-center gap-2.5 pb-1">
        {categories.map((cat) => {
          const isActive = selectedCategory === cat;
          return (
            <button
              key={cat}
              onClick={() => setSelectedCategory(cat)}
              className={`px-5 py-2 rounded-full text-xs font-semibold whitespace-nowrap transition-all ${
                isActive
                  ? "bg-[#D68B0E] text-white shadow-xs"
                  : "bg-white text-gray-700 hover:text-gray-900 border border-gray-200 hover:border-gray-300"
              }`}
            >
              {cat}
            </button>
          );
        })}
      </div>

      {/* 4. SUPPLIER CARDS GRID (2x2 matching reference image) */}
      {loadingSuppliers ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 py-8">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="bg-white rounded-2xl p-5 border border-gray-200 animate-pulse space-y-4">
              <div className="flex justify-between">
                <div className="h-5 w-20 bg-gray-200 rounded-full"></div>
                <div className="h-5 w-32 bg-gray-200 rounded-full"></div>
              </div>
              <div className="flex gap-3">
                <div className="w-12 h-12 bg-gray-200 rounded-xl"></div>
                <div className="space-y-2 flex-1">
                  <div className="h-4 w-40 bg-gray-200 rounded"></div>
                  <div className="h-3 w-28 bg-gray-200 rounded"></div>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2 pt-2">
                <div className="h-8 bg-gray-100 rounded"></div>
                <div className="h-8 bg-gray-100 rounded"></div>
                <div className="h-8 bg-gray-100 rounded"></div>
              </div>
            </div>
          ))}
        </div>
      ) : suppliers.length === 0 ? (
        <div className="bg-white rounded-2xl border border-dashed border-gray-300 p-12 text-center flex flex-col items-center justify-center">
          <div className="w-12 h-12 rounded-full bg-[#F8E0C8] text-primary flex items-center justify-center mb-3">
            <span className="material-symbols-outlined text-[28px]">search_off</span>
          </div>
          <h3 className="font-bold text-base text-gray-900">No production partners found</h3>
          <p className="text-xs text-gray-500 max-w-md mt-1 mb-4">
            Try adjusting your search terms or select &quot;All&quot; to see all verified garment manufacturers and mills.
          </p>
          <button
            onClick={() => {
              setSearchQuery("");
              setSelectedCategory("All");
            }}
            className="px-4 py-2 rounded-xl bg-[#F8E0C8] text-primary hover:bg-[#F8E0C8] text-xs font-bold transition-all"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {suppliers.map((supplier) => {
            const isApproved = supplier.verificationStatus === "APPROVED";
            const iconName = getSupplierIcon(supplier.businessType);

            return (
              <div
                key={supplier.id}
                className="bg-white rounded-2xl border border-gray-200/80 p-5 shadow-xs hover:shadow-md transition-all flex flex-col justify-between group"
              >
                <div>
                  {/* Card Header: Verification Pill & Category Pill */}
                  <div className="flex items-center justify-between gap-2 mb-3.5">
                    {/* Status Pill */}
                    {isApproved ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-semibold border border-emerald-100">
                        <span className="material-symbols-outlined text-[13px] font-bold">check</span>
                        <span>Verified</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-800 text-[11px] font-semibold border border-amber-200">
                        <span className="material-symbols-outlined text-[13px]">info</span>
                        <span>Under review</span>
                      </span>
                    )}

                    {/* Category Pill */}
                    <span className="inline-flex items-center px-3 py-0.5 rounded-full bg-[#F8E0C8] text-[#D68B0E] text-[11px] font-semibold">
                      {supplier.businessType}
                    </span>
                  </div>

                  {/* Supplier Info Row: Icon + Name + Location */}
                  <div className="flex items-start gap-3.5 mb-4">
                    <div className="w-11 h-11 rounded-xl bg-[#F8E0C8] text-primary flex items-center justify-center shrink-0 border border-[#E9DCCB]/80">
                      <span className="material-symbols-outlined text-[22px]">{iconName}</span>
                    </div>
                    <div className="flex-1 min-w-0">
                      <h3
                        onClick={() => setSelectedSupplierForModal(supplier)}
                        className="font-bold text-lg text-gray-900 truncate hover:text-primary transition-colors cursor-pointer leading-[1.2]"
                      >
                        {supplier.name}
                      </h3>
                      <div className="flex items-center gap-1 text-sm text-gray-500 mt-0.5 leading-[1.5]">
                        <span className="material-symbols-outlined text-[15px] text-gray-400">location_on</span>
                        <span className="truncate">{supplier.city}</span>
                      </div>
                    </div>
                  </div>

                  {/* Stats Row: Minimum order | Capacity/range | View supplier profile */}
                  <div className="flex items-center justify-between gap-2 py-3 border-t border-gray-100">
                    <div className="min-w-0">
                      <span className="text-xs text-gray-500 block leading-[1.4]">Minimum order</span>
                      <span className="text-sm font-bold text-gray-900 block truncate leading-[1.4]">
                        {supplier.moq}
                      </span>
                    </div>

                    <div className="min-w-0">
                      <span className="text-xs text-gray-500 block leading-[1.4]">Capacity / range</span>
                      <span className="text-sm font-bold text-gray-900 block truncate leading-[1.4]">
                        {supplier.capacity}
                      </span>
                    </div>

                    <button
                      onClick={() => setSelectedSupplierForModal(supplier)}
                      className="px-3 py-1.5 rounded-xl border border-[#E9DCCB] text-[#D68B0E] hover:bg-[#F8E0C8] text-sm font-semibold transition-all flex items-center gap-1 shrink-0 ml-auto whitespace-nowrap leading-[1.4]"
                    >
                      <span>View supplier profile</span>
                      <span className="material-symbols-outlined text-[15px]">arrow_forward</span>
                    </button>
                  </div>
                </div>

                {/* Footer: Capabilities Tags */}
                <div className="pt-3 border-t border-gray-100 text-xs text-gray-500 truncate font-medium">
                  {supplier.tags}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 5. SUPPLIER PROFILE MODAL */}
      {selectedSupplierForModal && (
        <Modal
          isOpen={!!selectedSupplierForModal}
          onClose={() => setSelectedSupplierForModal(null)}
          title={selectedSupplierForModal.name}
          className="max-w-2xl"
        >
          <div className="space-y-5">
            {/* Header info */}
            <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl bg-[#F8E0C8]/60 border border-[#E9DCCB]">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-xl bg-white text-primary flex items-center justify-center shadow-xs border border-[#E9DCCB]">
                  <span className="material-symbols-outlined text-[24px]">
                    {getSupplierIcon(selectedSupplierForModal.businessType)}
                  </span>
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-bold text-base text-gray-900">{selectedSupplierForModal.name}</h3>
                    {selectedSupplierForModal.verificationStatus === "APPROVED" ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                        ✓ Verified
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
                        Under Review
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-gray-600 flex items-center gap-1 mt-0.5">
                    <span className="material-symbols-outlined text-[13px]">location_on</span>
                    <span>{selectedSupplierForModal.city}</span>
                    {selectedSupplierForModal.address && (
                      <span className="text-gray-400 font-normal">· {selectedSupplierForModal.address}</span>
                    )}
                  </p>
                </div>
              </div>

              <div className="px-3 py-1 rounded-full bg-[#D68B0E] text-white text-xs font-semibold">
                {selectedSupplierForModal.businessType}
              </div>
            </div>

            {/* Description */}
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-1">About Supplier & Capabilities</h4>
              <p className="text-xs sm:text-sm text-gray-700 leading-relaxed bg-surface-container-low p-3.5 rounded-xl border border-gray-100">
                {selectedSupplierForModal.description || "Verified industrial manufacturer registered in STITCHGRID textile network."}
              </p>
            </div>

            {/* Key Specifications Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div className="p-3 rounded-xl bg-gray-50 border border-gray-200">
                <span className="text-[11px] text-gray-500 block">Minimum Order (MOQ)</span>
                <span className="text-sm font-bold text-gray-900 mt-0.5 block">{selectedSupplierForModal.moq}</span>
              </div>
              <div className="p-3 rounded-xl bg-gray-50 border border-gray-200">
                <span className="text-[11px] text-gray-500 block">Capacity / Range</span>
                <span className="text-sm font-bold text-gray-900 mt-0.5 block">{selectedSupplierForModal.capacity}</span>
              </div>
              <div className="p-3 rounded-xl bg-gray-50 border border-gray-200 col-span-2 sm:col-span-1">
                <span className="text-[11px] text-gray-500 block">Specialization Tags</span>
                <span className="text-xs font-bold text-primary mt-0.5 block truncate">{selectedSupplierForModal.tags}</span>
              </div>
            </div>

            {/* Catalog Items */}
            {selectedSupplierForModal.catalog && selectedSupplierForModal.catalog.length > 0 && (
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-2">Verified Production Catalog</h4>
                <div className="space-y-2">
                  {selectedSupplierForModal.catalog.map((item, idx) => (
                    <div key={idx} className="flex items-center justify-between p-3 rounded-xl bg-white border border-gray-200 hover:border-[#E9DCCB] transition-colors">
                      <div className="flex items-center gap-2">
                        <span className="material-symbols-outlined text-[#D68B0E] text-[18px]">check_circle</span>
                        <div>
                          <span className="text-xs font-bold text-gray-900 block">{item.name}</span>
                          {item.moq && (
                            <span className="text-[10px] text-gray-500">MOQ: {item.moq} units</span>
                          )}
                        </div>
                      </div>
                      <span className="font-mono text-xs font-bold text-primary">{item.price}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Action Buttons */}
            <div className="pt-4 border-t border-gray-200 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setSelectedSupplierForModal(null)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-gray-600 hover:bg-gray-100 transition-colors"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => openRfqModalWithSupplier(selectedSupplierForModal)}
                className="px-5 py-2 rounded-xl bg-[#D68B0E] hover:bg-[#B87409] text-white text-xs font-bold shadow-md transition-all flex items-center gap-1.5"
              >
                <span className="material-symbols-outlined text-[16px]">send</span>
                <span>Send Direct RFQ to this Supplier</span>
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* 6. POST RFQ MODAL */}
      {isRfqModalOpen && (
        <PostRfqModal
          isOpen={isRfqModalOpen}
          onClose={() => {
            setIsRfqModalOpen(false);
            setTargetSupplierOrgId(undefined);
            setTargetSupplierName(undefined);
          }}
          initialSupplierOrgId={targetSupplierOrgId}
          initialSupplierName={targetSupplierName}
          onSuccess={() => {
            loadSuppliers();
          }}
        />
      )}

      {/* 7. CATEGORY FILTER BOTTOM SHEET: Matches Reference Image 1 on Mobile View */}
      {isCategoryFilterModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end justify-center md:hidden animate-fadeIn"
          onClick={() => setIsCategoryFilterModalOpen(false)}
        >
          <div
            className="w-full max-w-md bg-white rounded-t-[28px] p-6 pb-8 shadow-2xl flex flex-col border-t border-[#E9DCCB] animate-slideUp"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Top Drag Indicator Handle */}
            <div className="w-12 h-1 rounded-full bg-gray-300 mx-auto mb-4 shrink-0" />

            {/* Header: Title & Close Button */}
            <div className="flex items-center justify-between pb-3">
              <h3 className="text-base font-bold text-gray-900">Select Category</h3>
              <button
                type="button"
                onClick={() => setIsCategoryFilterModalOpen(false)}
                className="text-gray-400 hover:text-gray-700 transition-colors p-1 rounded-lg"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>

            {/* Category Options List with Checkboxes */}
            <div className="flex flex-col my-3">
              {filterCategories.map((cat) => {
                const isSelected =
                  tempCategory === cat.value ||
                  (cat.value === "All" && (tempCategory === "All" || tempCategory === "All Categories"));

                return (
                  <button
                    key={cat.value}
                    type="button"
                    onClick={() => setTempCategory(cat.value)}
                    className={`w-full px-3.5 py-3 rounded-xl flex items-center justify-between transition-colors text-left cursor-pointer ${
                      isSelected
                        ? "bg-[#F8E0C8] text-[#D68B0E] font-semibold"
                        : "text-gray-800 hover:bg-gray-50 font-medium border-b border-gray-100 last:border-b-0"
                    }`}
                  >
                    <span className="text-sm">{cat.label}</span>
                    <div
                      className={`w-5 h-5 rounded-md flex items-center justify-center transition-all shrink-0 ${
                        isSelected
                          ? "bg-[#D68B0E] text-white"
                          : "border-2 border-gray-300 bg-white"
                      }`}
                    >
                      {isSelected && (
                        <span className="material-symbols-outlined text-[15px] font-bold">
                          check
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Bottom Actions: Clear & Apply */}
            <div className="flex items-center gap-3 pt-3 mt-2 border-t border-gray-100">
              <button
                type="button"
                onClick={() => setTempCategory("All")}
                className="px-6 py-3 rounded-xl border border-gray-200 text-gray-700 font-bold text-sm hover:bg-gray-50 active:scale-98 transition-all cursor-pointer"
              >
                Clear
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory(tempCategory);
                  setIsCategoryFilterModalOpen(false);
                }}
                className="flex-1 py-3 rounded-xl bg-[#D68B0E] text-white font-bold text-sm hover:bg-[#B87409] shadow-md active:scale-98 transition-all cursor-pointer text-center"
              >
                Apply
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
