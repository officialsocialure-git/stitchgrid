import { API_BASE_URL } from "@/constants";

export type GalleryItem = {
  id: string;
  mediaType: "COMPANY_LOGO" | "COVER_PHOTO" | "COMPANY_PHOTO" | "FACTORY_PHOTO" | "WORK_PROCESS";
  url: string;
  caption?: string | null;
  sortOrder: number;
};

export type CertificationItem = {
  id: string;
  name: string;
  issuer?: string | null;
  category?: string | null;
  certificateNumber?: string | null;
  documentUrl?: string | null;
  status: "PENDING" | "VERIFIED" | "REJECTED";
  reviewNote?: string | null;
  expiresAt?: string | null;
};

export type OrgProfileData = {
  id?: string;
  name?: string;
  legalName?: string | null;
  type?: string;
  verificationStatus?: "PENDING" | "APPROVED" | "REJECTED" | string;
  rejectionReason?: string | null;
  taxId?: string | null;
  address?: string | null;
  city?: string | null;
  country?: string | null;
  serviceableRegions?: string | null;
  description?: string | null;
  yearsInBusiness?: number | null;
  certifications?: string[];
  certificationRecords?: CertificationItem[];
  businessMedia?: GalleryItem[];
  supplierProfile?: {
    moq?: number | null;
    leadTimeDays?: number | null;
    productionCapacity?: number | null;
    categories?: string[];
    businessCategories?: { id?: string; category: string }[];
  } | null;
};

export type PublicSupplierReview = {
  id: string;
  rating: number;
  comment?: string | null;
  createdAt?: string;
  buyer?: { id?: string; name?: string | null } | null;
};

export type SupplierTestimonial = {
  id: string;
  customerName: string;
  rating: number;
  comment: string;
  createdAt: string;
};

export type PublicCatalogItem = {
  id: string;
  name: string;
  itemType?: string;
  category?: { name?: string | null } | null;
  imageUrl?: string | null;
  images?: { url: string; sortOrder: number }[];
  moq?: number | null;
  basePrice?: string | number | null;
  currency?: string;
  unit?: string;
  description?: string | null;
  fabricType?: string | null;
  gsm?: number | null;
  color?: string | null;
  isActive?: boolean;
  moderationStatus?: string;
};

export type PublicSupplierDetail = OrgProfileData & {
  publicRating?: number | null;
  publicReviews?: PublicSupplierReview[];
  supplierTestimonials?: SupplierTestimonial[];
  catalogItems?: PublicCatalogItem[];
  verificationRecords?: { verificationStatus?: string; updatedAt?: string }[];
};

export type NotificationRecord = {
  id: string;
  title?: string | null;
  body?: string | null;
  readAt?: string | null;
  createdAt: string;
};

export const GOLDEN = {
  primary: "#D68B0E",
  primaryDark: "#B87309",
  primaryLight: "#F8E0C8",
  primarySoftBg: "#FDF6EA",
  background: "#FDFCF8",
  card: "#FFFFFF",
  textPrimary: "#17181C",
  textSecondary: "#5C5852",
  textMuted: "#6E685F",
  border: "#E9DCCB",
  divider: "#F3EADB",
  success: "#008F55",
  successBg: "#E6F4EE",
} as const;

export function resolveMediaUrl(url?: string | null): string {
  if (!url) return "";
  if (/^(https?:|data:|blob:)/i.test(url)) return url;
  const origin = API_BASE_URL.replace(/\/api\/?$/, "");
  return `${origin}${url.startsWith("/") ? "" : "/"}${url}`;
}

export function getSupplierProfileCompletion(
  profile: OrgProfileData | null,
  catalogCount = 0
): { percentage: number; completed: number; total: number; hint: string } {
  const sp = profile?.supplierProfile;
  const media = profile?.businessMedia || [];
  const hasMedia = (type: string) => media.some((item) => item.mediaType === type);
  const categories = sp?.businessCategories?.length || sp?.categories?.length || 0;
  const certs = profile?.certificationRecords?.length || profile?.certifications?.length || 0;

  const checks: { ok: boolean; weight: number; label: string }[] = [
    { ok: !!(profile?.name && profile.name.trim().length > 1), weight: 8, label: "Company name" },
    { ok: !!profile?.legalName?.trim(), weight: 6, label: "Legal name" },
    { ok: !!profile?.taxId?.trim(), weight: 8, label: "GSTIN / Tax ID" },
    { ok: !!(profile?.yearsInBusiness !== null && profile?.yearsInBusiness !== undefined), weight: 5, label: "Years in business" },
    { ok: !!(profile?.description && profile.description.trim().length > 10), weight: 8, label: "Company description" },
    { ok: !!(profile?.address?.trim() && profile?.city?.trim() && profile?.country?.trim()), weight: 8, label: "Factory address & location" },
    { ok: categories > 0, weight: 8, label: "Business categories" },
    { ok: !!(sp?.productionCapacity && Number(sp.productionCapacity) > 0), weight: 7, label: "Production capacity" },
    { ok: !!(sp?.moq && Number(sp.moq) > 0), weight: 6, label: "Minimum order quantity" },
    { ok: !!(sp?.leadTimeDays && Number(sp.leadTimeDays) > 0), weight: 6, label: "Lead time" },
    { ok: hasMedia("COMPANY_LOGO"), weight: 8, label: "Company logo" },
    { ok: hasMedia("COVER_PHOTO"), weight: 6, label: "Cover photo" },
    { ok: hasMedia("COMPANY_PHOTO") || hasMedia("FACTORY_PHOTO") || hasMedia("WORK_PROCESS"), weight: 8, label: "Photos & factory gallery" },
    { ok: certs > 0 || catalogCount > 0, weight: 8, label: "Certifications or catalog products" },
  ];

  const percentage = Math.min(
    100,
    checks.reduce((sum, item) => sum + (item.ok ? item.weight : 0), 0)
  );
  const completed = checks.filter((item) => item.ok).length;
  const missing = checks.filter((item) => !item.ok).map((item) => item.label);
  const hint =
    percentage >= 100
      ? "Complete! Buyers see your full verified factory showcase."
      : missing.length
        ? `Add ${missing.slice(0, 2).join(" and ").toLowerCase()} to boost buyer trust.`
        : "Keep adding factory photos, certifications and products.";

  return { percentage, completed, total: checks.length, hint };
}

export type OrderStageKey = "new" | "in-production" | "to-ship" | "shipped" | "returns";

export const SUPPLIER_ORDER_STAGES: {
  key: OrderStageKey;
  label: string;
  icon: string;
  description: string;
  statuses: string[];
}[] = [
  {
    key: "new",
    label: "New",
    icon: "assignment",
    description: "New orders awaiting factory acceptance",
    statuses: ["PO_CREATED", "PENDING_ACCEPTANCE"],
  },
  {
    key: "in-production",
    label: "In Production",
    icon: "precision_manufacturing",
    description: "Accepted orders, sampling, production & QC",
    statuses: ["ACCEPTED", "SAMPLE_PENDING", "SAMPLE_APPROVED", "PRODUCTION_STARTED", "IN_PRODUCTION", "QC_PENDING", "QC"],
  },
  {
    key: "to-ship",
    label: "To Ship",
    icon: "inventory_2",
    description: "Orders packed and ready for dispatch",
    statuses: ["READY_TO_DISPATCH"],
  },
  {
    key: "shipped",
    label: "Shipped",
    icon: "local_shipping",
    description: "Dispatched, delivered & completed orders",
    statuses: ["DISPATCHED", "DELIVERED", "COMPLETED"],
  },
  {
    key: "returns",
    label: "Returns",
    icon: "assignment_return",
    description: "Cancelled or returned orders",
    statuses: ["CANCELLED", "RETURNED", "REFUNDED"],
  },
];

export function matchesOrderStage(status: string, stage: string | null | undefined, isRefunded?: boolean): boolean {
  if (!stage) return true;
  const normalized = stage.trim().toLowerCase();
  const def = SUPPLIER_ORDER_STAGES.find((item) => item.key === normalized);
  if (!def) return true;
  if (def.key === "returns" && isRefunded) return true;
  return def.statuses.includes(status);
}

export function getSupplierBadgeSeenKey(orgId?: string) {
  return orgId ? `sg_supplier_badges_seen_${orgId}` : "";
}

export function readSeenBadgeMap(orgId?: string): Record<string, string[]> {
  if (typeof window === "undefined" || !orgId) return {};
  try {
    const raw = localStorage.getItem(getSupplierBadgeSeenKey(orgId));
    return raw ? (JSON.parse(raw) as Record<string, string[]>) : {};
  } catch {
    return {};
  }
}

export function markBadgeIdsSeen(orgId: string | undefined, categoryKey: string, ids: string[]): Record<string, string[]> {
  const current = readSeenBadgeMap(orgId);
  if (typeof window === "undefined" || !orgId || !ids.length) return current;
  const merged = Array.from(new Set([...(current[categoryKey] || []), ...ids]));
  const next = { ...current, [categoryKey]: merged };
  try {
    localStorage.setItem(getSupplierBadgeSeenKey(orgId), JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  return next;
}

export function filterUnseenIds(ids: string[], seenIds: string[] = []): number {
  if (!ids.length) return 0;
  const seen = new Set(seenIds);
  return ids.filter((id) => !seen.has(id)).length;
}

export function classifyNotificationBucket(title?: string | null, body?: string | null): string {
  const text = `${title || ""} ${body || ""}`.toLowerCase();
  if (/rfq|buyer request|quote request/.test(text)) return "rfqs";
  if (/offer|quotation/.test(text)) return "offers";
  if (/payment|payout|escrow|milestone|bank/.test(text)) return "payments";
  if (/sample/.test(text)) return "samples";
  if (/message|chat/.test(text)) return "chats";
  if (/reel/.test(text)) return "reels";
  if (/trendy|collection/.test(text)) return "collections";
  if (/certif/.test(text)) return "certifications";
  if (/order|dispatch|shipment|po/.test(text)) return "orders";
  return "general";
}

export function formatVerificationBadge(status?: string | null) {
  const s = (status || "").toUpperCase();
  if (s === "APPROVED") {
    return { label: "Verified", color: GOLDEN.success, bg: GOLDEN.successBg, icon: "verified" };
  }
  if (s === "REJECTED") {
    return { label: "Action Required", color: "#B91C1C", bg: "#FEE2E2", icon: "error" };
  }
  return { label: "Under Review", color: "#92400E", bg: "#FEF3C7", icon: "schedule" };
}

export const SUPPORT_LEGAL_SECTIONS = {
  helpEmail: "officialsocialure@gmail.com",
  terms: [
    {
      title: "1. B2B Marketplace Role",
      body: "STITCHGRID connects verified garment buyers, manufacturers, fabric mills and trim suppliers. Suppliers are responsible for accurate company details, pricing, lead times and product compliance.",
    },
    {
      title: "2. Orders & Production Milestones",
      body: "Accepted purchase orders must follow agreed sample approval, quality check (QC) and dispatch schedules. Milestone updates and dispatch proof help protect both buyer and supplier.",
    },
    {
      title: "3. Payments & Settlements",
      body: "Payouts are released to your verified supplier bank or UPI account according to platform settlement and milestone completion rules.",
    },
    {
      title: "4. Content & Verification Standards",
      body: "Uploaded factory photos, reels, certifications and catalogs must belong to your organization and remain truthful and compliant with marketplace review standards.",
    },
  ],
  privacy: [
    {
      title: "1. Business & Account Information",
      body: "We collect organization profile details, GSTIN/tax identifiers, contact details and factory media required to verify suppliers and display approved profiles to buyers.",
    },
    {
      title: "2. Trade & Transaction Records",
      body: "RFQs, quotations, samples, purchase orders, messages and payout records are stored securely to support fulfillment, dispute resolution and compliance.",
    },
    {
      title: "3. Visibility & Sharing",
      body: "Approved public business details, catalog items, photos and certifications are visible to marketplace buyers. Sensitive bank and tax details remain restricted.",
    },
    {
      title: "4. Data Security & Control",
      body: "You can update your company profile, media, certifications and bank details anytime or contact STITCHGRID support for account assistance.",
    },
  ],
};
