import { API_BASE_URL } from "@/constants";

export type SupplierQuoteItem = {
  id?: string;
  rfqItemId?: string;
  description?: string;
  quantity?: number;
  unitPrice?: number | string;
};

export type SupplierQuote = {
  id: string;
  rfqId?: string;
  supplierOrgId: string;
  totalAmount: number | string;
  currency?: string;
  leadTimeDays?: number;
  sampleCost?: number | string | null;
  sampleLeadDays?: number | null;
  moq?: number | null;
  terms?: string | null;
  status: string;
  revision?: number;
  validityUntil?: string | null;
  createdAt?: string;
  updatedAt?: string;
  items?: SupplierQuoteItem[];
};

export type SupplierRfqItem = {
  id?: string;
  catalogItemId?: string;
  name?: string;
  description?: string | null;
  specifications?: string | null;
  quantity?: number;
  unit?: string;
};

export type SupplierRfq = {
  id: string;
  buyerOrgId?: string;
  title: string;
  description?: string | null;
  sampleImageUrl?: string | null;
  garmentType?: string | null;
  fabricSpec?: string | null;
  targetPrice?: number | string | null;
  targetQuantity?: number;
  targetDate?: string | null;
  status: string;
  buyer?: {
    id?: string;
    name?: string;
    city?: string | null;
    country?: string | null;
    verificationStatus?: string | null;
  };
  items?: SupplierRfqItem[];
  quotations?: SupplierQuote[];
};

export type OfferStatus = "Pending" | "Accepted" | "Rejected" | "Expired";

export type SupplierOfferRow = {
  rfq: SupplierRfq;
  quote: SupplierQuote;
  status: OfferStatus;
};

export type QuoteRevisionEntry = {
  revision: number;
  label: string;
  unitPrice: number;
  totalAmount: number;
  leadTimeDays?: number;
  sampleCost?: number;
  terms?: string;
  date: string;
  isCurrent?: boolean;
};

export function resolveOfferImageUrl(value?: string | null): string {
  if (!value) return "";
  if (/^(https?:|data:|blob:)/i.test(value)) return value;
  const host = API_BASE_URL.replace(/\/api\/?$/, "");
  return `${host}${value.startsWith("/") ? "" : "/"}${value}`;
}

export function formatOfferMoney(value: number | string | null | undefined, currency = "INR"): string {
  const amount = Number(value || 0);
  try {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency,
      maximumFractionDigits: 0,
    }).format(amount);
  } catch {
    return `₹${amount.toLocaleString("en-IN")}`;
  }
}

export function formatOfferDate(value?: string | null): string {
  if (!value) return "Not specified";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Not specified"
    : date.toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      });
}

export function formatRfqCode(id: string): string {
  return `RFQ #RFQ-${String(id || "").slice(-4).toUpperCase()}`;
}

export function getOfferStatusTone(status: OfferStatus) {
  if (status === "Accepted") return { bg: "#E8F6EF", fg: "#008F55", border: "#B6E0CB" };
  if (status === "Rejected") return { bg: "#FDE6E6", fg: "#C52222", border: "#FECACA" };
  if (status === "Expired") return { bg: "#E9DCCB", fg: "#5C5852", border: "#D7C6AE" };
  return { bg: "#F8E0C8", fg: "#A85A00", border: "#E9DCCB" };
}

export function parseSpecificationText(value?: string | null): { label: string; value: string }[] {
  if (!value) return [];
  let text = String(value).replace(/\\n/g, "\n").trim();
  const result: { label: string; value: string }[] = [];

  const jsonStart = text.indexOf("{");
  if (jsonStart >= 0) {
    let depth = 0;
    let inString = false;
    let escaped = false;
    let jsonEnd = -1;
    for (let i = jsonStart; i < text.length; i += 1) {
      const char = text[i];
      if (inString) {
        if (escaped) escaped = false;
        else if (char === "\\") escaped = true;
        else if (char === '"') inString = false;
      } else if (char === '"') {
        inString = true;
      } else if (char === "{") {
        depth += 1;
      } else if (char === "}") {
        depth -= 1;
        if (depth === 0) {
          jsonEnd = i;
          break;
        }
      }
    }
    if (jsonEnd > jsonStart) {
      try {
        const parsed = JSON.parse(text.slice(jsonStart, jsonEnd + 1));
        const lines = Array.isArray(parsed?.lines) ? parsed.lines : [];
        const variants = lines
          .map((line: any) => {
            const attrs =
              line?.attributes && typeof line.attributes === "object"
                ? Object.entries(line.attributes)
                    .map(([key, val]) => `${key}: ${String(val)}`)
                    .join(" · ")
                : "";
            const qty = line?.quantity != null ? `Qty: ${line.quantity}` : "";
            return [attrs, qty].filter(Boolean).join("  |  ");
          })
          .filter(Boolean);
        if (variants.length) {
          result.push({ label: "Selected Variants", value: variants.join("\n") });
        }
        text = `${text.slice(0, jsonStart)} ${text.slice(jsonEnd + 1)}`.trim();
      } catch {
        // Keep malformed text visible
      }
    }
  }

  text
    .split(/[\n·]+/)
    .map((part) => part.trim())
    .filter(Boolean)
    .forEach((part, index) => {
      const separator = part.indexOf(":");
      if (separator > 0) {
        result.push({
          label: part.slice(0, separator).trim(),
          value: part.slice(separator + 1).trim(),
        });
      } else if (part) {
        result.push({
          label: index === 0 ? "Additional Details" : "Description",
          value: part,
        });
      }
    });

  return result.filter((item) => item.value.length > 0);
}

export function parseRfqDescription(value?: string | null): { label: string; value: string }[] {
  if (!value) return [];
  return String(value)
    .replace(/\\n/g, "\n")
    .split(/[\n·]+/)
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part, index) => {
      const separator = part.indexOf(":");
      return separator > 0
        ? { label: part.slice(0, separator).trim(), value: part.slice(separator + 1).trim() }
        : { label: index === 0 ? "Additional Details" : "Details", value: part };
    })
    .filter((item) => item.value.length > 0);
}

export function parseProductDetails(item: SupplierRfqItem, rfq: SupplierRfq) {
  const raw = [item.specifications, item.description].filter(Boolean).join("\n");
  let parsed: any = {};
  const jsonStart = raw.indexOf("{");
  const jsonEnd = raw.lastIndexOf("}");
  if (jsonStart >= 0 && jsonEnd > jsonStart) {
    try {
      parsed = JSON.parse(raw.slice(jsonStart, jsonEnd + 1));
    } catch {
      parsed = {};
    }
  }
  const line = parsed?.lines?.[0] || parsed?.items?.[0] || {};
  const attributes = { ...(line?.variantKey || {}), ...(line?.attributes || {}) };
  const textValue = (label: string) =>
    raw.match(new RegExp(`(?:^|\\n)\\s*${label}\\s*:\\s*([^\\r\\n]+)`, "i"))?.[1]?.trim() || "";
  const jsonTextValue = (key: string) =>
    raw.match(new RegExp(`["']${key}["']\\s*:\\s*["']([^"']+)["']`, "i"))?.[1]?.trim() || "";

  const purchaseType = String(
    attributes.purchaseType ||
      line.purchaseType ||
      parsed.purchaseType ||
      parsed.purchase_type ||
      textValue("Purchase Type") ||
      jsonTextValue("purchaseType") ||
      ""
  ).trim();
  const colour = String(
    attributes.color ||
      attributes.colour ||
      line.color ||
      line.colour ||
      parsed.selectedColour ||
      parsed.selectedColor ||
      parsed.color ||
      textValue("Selected Colour") ||
      jsonTextValue("color") ||
      jsonTextValue("colour") ||
      ""
  ).trim();
  const quantity = Number(line.quantity ?? item.quantity ?? rfq.targetQuantity ?? 0);
  const unit = /meter/i.test(purchaseType)
    ? "meter"
    : /yard/i.test(purchaseType)
      ? "yard"
      : /kg/i.test(purchaseType)
        ? "kg"
        : item.unit || line.unit || parsed.unit || "pcs";
  const categoryText =
    textValue("Category") ||
    String(parsed.category || parsed.fabricCategory || parsed.productCategory || "");
  const category = categoryText.split(/\\n|\r?\n/i)[0].trim();

  return {
    category,
    colour,
    purchaseType,
    quantity: quantity > 0 ? `${quantity.toLocaleString("en-IN")} ${unit}` : "",
    unit,
  };
}

function historyStorageKey(orgId: string, quoteId: string) {
  return `sg_supplier_quote_history_${orgId}_${quoteId}`;
}

export function readStoredQuoteHistory(orgId: string, quoteId: string): QuoteRevisionEntry[] {
  if (typeof window === "undefined" || !orgId || !quoteId) return [];
  try {
    const raw = localStorage.getItem(historyStorageKey(orgId, quoteId));
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function savePreRevisionSnapshot(
  orgId: string,
  quote: SupplierQuote,
  qty: number
): QuoteRevisionEntry[] {
  if (typeof window === "undefined" || !orgId || !quote?.id) return [];
  const existing = readStoredQuoteHistory(orgId, quote.id);
  const currentUnit = Number(
    quote.items?.[0]?.unitPrice || (qty > 0 ? Number(quote.totalAmount) / qty : 0)
  );
  const revNum = quote.revision || existing.length + 1;
  const snapshot: QuoteRevisionEntry = {
    revision: revNum,
    label: revNum === 1 ? "Original Quote" : `Revision #${revNum}`,
    unitPrice: currentUnit,
    totalAmount: Number(quote.totalAmount || 0),
    leadTimeDays: quote.leadTimeDays,
    sampleCost: Number(quote.sampleCost || 0),
    terms: quote.terms || undefined,
    date: quote.updatedAt || quote.createdAt || new Date().toISOString(),
  };

  const merged = existing.some((e) => e.revision === snapshot.revision)
    ? existing
    : [...existing, snapshot];

  try {
    localStorage.setItem(historyStorageKey(orgId, quote.id), JSON.stringify(merged));
  } catch {
    // Ignore storage quota issues
  }
  return merged;
}

export function buildQuoteTimeline(
  orgId: string,
  quote: SupplierQuote,
  qty: number
): QuoteRevisionEntry[] {
  const stored = readStoredQuoteHistory(orgId, quote.id).map((e) => ({ ...e, isCurrent: false }));
  const currentUnit = Number(
    quote.items?.[0]?.unitPrice || (qty > 0 ? Number(quote.totalAmount) / qty : 0)
  );
  const currentRevision = quote.revision || Math.max(stored.length + 1, quote.status === "REVISED" ? 2 : 1);

  const currentEntry: QuoteRevisionEntry = {
    revision: currentRevision,
    label:
      currentRevision > 1 || quote.status === "REVISED"
        ? "Revised Quote (Current)"
        : "Original Quote",
    unitPrice: currentUnit,
    totalAmount: Number(quote.totalAmount || 0),
    leadTimeDays: quote.leadTimeDays,
    sampleCost: Number(quote.sampleCost || 0),
    terms: quote.terms || undefined,
    date: quote.updatedAt || quote.createdAt || new Date().toISOString(),
    isCurrent: true,
  };

  if (stored.length > 0) {
    const prior = stored.filter((e) => e.revision < currentRevision);
    return [...prior, currentEntry];
  }

  // If DB shows revision > 1 or status === REVISED without prior client snapshot, show Original placeholder + Current
  if (currentRevision > 1 || quote.status === "REVISED") {
    return [
      {
        revision: 1,
        label: "Original Quote",
        unitPrice: currentUnit,
        totalAmount: Number(quote.totalAmount || 0),
        date: quote.createdAt || quote.updatedAt || new Date().toISOString(),
        isCurrent: false,
      },
      currentEntry,
    ];
  }

  return [currentEntry];
}
