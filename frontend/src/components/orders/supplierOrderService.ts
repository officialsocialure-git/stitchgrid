import { API_BASE_URL } from "@/constants";
import { api } from "@/services/api";

export type SupplierOrderItem = {
  id: string;
  name: string;
  quantity: number;
  unitPrice?: number | string | null;
};

export type SupplierOrderMilestone = {
  id: string;
  title: string;
  status: string;
  dueDate?: string | null;
  completedAt?: string | null;
};

export type SupplierOrderSample = {
  id: string;
  status: string;
  notes?: string | null;
  sampleName?: string;
  sampleType?: string;
  purchaseOrderId?: string;
  parsedMeta?: {
    samplePrice?: number | string;
    samplePaymentStatus?: string;
    description?: string;
  };
};

export type SupplierOrderEvent = {
  id: string;
  eventType: string;
  note?: string | null;
  createdAt: string;
};

export type SupplierRefundItem = {
  id: string;
  amount: number | string;
  status: string;
  reason?: string | null;
  createdAt: string;
};

export type SupplierTransactionItem = {
  id: string;
  amount: number | string;
  currency: string;
  status: string;
  provider: string;
  paymentMilestoneId?: string | null;
  paymentMethod?: string | null;
  razorpayPaymentId?: string | null;
  createdAt: string;
  capturedAt?: string | null;
  refunds?: SupplierRefundItem[];
};

export type SupplierPaymentMilestone = {
  id: string;
  title: string;
  sequence: number;
  percentage: number | string;
  amount: number | string;
  status: string;
  dueDate?: string | null;
  rejectionReason?: string | null;
};

export type SupplierOrderRecord = {
  id: string;
  poNumber: string;
  status: string;
  totalAmount: number | string;
  currency?: string;
  qcNotes?: string | null;
  expectedDate?: string | null;
  dispatchDate?: string | null;
  deliveryDate?: string | null;
  trackingNumber?: string | null;
  createdAt: string;
  updatedAt?: string;
  buyerOrgId: string;
  supplierOrgId: string;
  buyer?: {
    id: string;
    name: string;
    city?: string | null;
    country?: string | null;
    address?: string | null;
  };
  supplier?: {
    id: string;
    name: string;
    city?: string | null;
    country?: string | null;
  };
  items?: SupplierOrderItem[];
  quotation?: {
    rfq?: {
      id: string;
      title?: string;
      sampleImageUrl?: string | null;
      items?: Array<{
        catalogItem?: {
          imageUrl?: string | null;
          images?: Array<{ imageUrl?: string; url?: string }>;
        } | null;
      }>;
    } | null;
    items?: Array<{
      rfqItem?: {
        catalogItem?: {
          imageUrl?: string | null;
          images?: Array<{ imageUrl?: string; url?: string }>;
        } | null;
      } | null;
    }>;
  } | null;
  milestones?: SupplierOrderMilestone[];
  samples?: SupplierOrderSample[];
  qcReports?: {
    id: string;
    totalQuantity: number;
    inspectedQuantity: number;
    passedQuantity: number;
    defectiveQuantity: number;
    remarks?: string | null;
    submittedAt: string;
  }[];
  events?: SupplierOrderEvent[];
  paymentPlan?: {
    id?: string;
    totalAmount?: number | string;
    currency?: string;
    status?: string;
    milestones: SupplierPaymentMilestone[];
  } | null;
  paymentTransactions?: SupplierTransactionItem[];
};

export const SUPPLIER_IN_PRODUCTION_STATUSES = new Set([
  "ACCEPTED",
  "SAMPLE_PENDING",
  "SAMPLE_APPROVED",
  "PRODUCTION_STARTED",
  "IN_PRODUCTION",
  "QC_PENDING",
  "QC",
]);

export const SUPPLIER_SAMPLING_STATUSES = new Set([
  "ACCEPTED",
  "SAMPLE_PENDING",
  "SAMPLE_APPROVED",
]);

export const SUPPLIER_ACTIVE_PROD_STATUSES = new Set([
  "PRODUCTION_STARTED",
  "IN_PRODUCTION",
]);

export const SUPPLIER_QC_STATUSES = new Set(["QC_PENDING", "QC"]);

export function resolveSupplierOrderImage(url?: string | null): string {
  if (!url) return "";
  if (/^(https?:|data:|blob:)/i.test(url)) return url;
  const host = API_BASE_URL.replace(/\/api\/?$/, "");
  return `${host}${url.startsWith("/") ? "" : "/"}${url}`;
}

export function formatSupplierDate(value?: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function getOrderPrimarySummary(order: SupplierOrderRecord) {
  const items = order.items || [];
  const totalQty = items.reduce((sum, item) => sum + Number(item.quantity || 0), 0);
  const title =
    items.length === 1
      ? items[0].name
      : items.length > 1
        ? `${items[0].name} +${items.length - 1} more`
        : order.quotation?.rfq?.title || "Garment Production Order";

  const rfqImages =
    order.quotation?.rfq?.items?.map(
      (item) =>
        item.catalogItem?.imageUrl ||
        item.catalogItem?.images?.[0]?.imageUrl ||
        item.catalogItem?.images?.[0]?.url
    ) || [];
  const quotationImages =
    order.quotation?.items?.map(
      (item) =>
        item.rfqItem?.catalogItem?.imageUrl ||
        item.rfqItem?.catalogItem?.images?.[0]?.imageUrl ||
        item.rfqItem?.catalogItem?.images?.[0]?.url
    ) || [];

  const imageUri = resolveSupplierOrderImage(
    [...rfqImages, ...quotationImages].find(Boolean) || order.quotation?.rfq?.sampleImageUrl
  );

  return { title, totalQty, imageUri };
}

export function parseSampleMeta(sample: SupplierOrderSample): {
  samplePrice: number;
  samplePaymentStatus: string;
} {
  if (
    sample.parsedMeta &&
    (sample.parsedMeta.samplePrice !== undefined || sample.parsedMeta.samplePaymentStatus)
  ) {
    return {
      samplePrice: Number(sample.parsedMeta.samplePrice || 0),
      samplePaymentStatus: String(
        sample.parsedMeta.samplePaymentStatus || sample.status || ""
      ).toUpperCase(),
    };
  }
  try {
    const meta = sample.notes ? JSON.parse(sample.notes) : {};
    return {
      samplePrice: Number(meta.samplePrice || 0),
      samplePaymentStatus: String(
        meta.samplePaymentStatus || sample.status || ""
      ).toUpperCase(),
    };
  } catch {
    return {
      samplePrice: 0,
      samplePaymentStatus: String(sample.status || "").toUpperCase(),
    };
  }
}

export function getProductionProgress(status: string): number {
  const map: Record<string, number> = {
    PO_CREATED: 10,
    PENDING_ACCEPTANCE: 10,
    ACCEPTED: 20,
    SAMPLE_PENDING: 30,
    SAMPLE_APPROVED: 45,
    PRODUCTION_STARTED: 60,
    IN_PRODUCTION: 60,
    QC_PENDING: 80,
    QC: 80,
    READY_TO_DISPATCH: 90,
    DISPATCHED: 95,
    DELIVERED: 100,
    COMPLETED: 100,
    CANCELLED: 0,
  };
  return map[status] ?? 15;
}

export async function fetchSupplierOrdersDataset(orgIdFromAuth?: string): Promise<{
  orgId: string;
  orders: SupplierOrderRecord[];
  unreadNotifications: number;
}> {
  let orgId = orgIdFromAuth || "";
  if (!orgId && typeof window !== "undefined") {
    try {
      const raw = localStorage.getItem("sg_membership");
      const m = raw ? JSON.parse(raw) : null;
      orgId = String(m?.organizationId || m?.organization?.id || "");
    } catch {
      orgId = "";
    }
  }
  if (!orgId) {
    throw new Error("Active supplier organization not found. Please sign in again.");
  }

  const [ordersData, samplesData, paymentDashboard, notificationsData] = await Promise.all([
    api.get<SupplierOrderRecord[]>("/purchase-orders"),
    api.get<SupplierOrderSample[]>("/samples").catch(() => [] as SupplierOrderSample[]),
    api.get<{ orders?: SupplierOrderRecord[] }>("/payments/dashboard").catch(() => ({ orders: [] })),
    api.get<{ id: string; readAt?: string | null }[]>("/notifications").catch(() => []),
  ]);

  const samplesByOrder = new Map<string, SupplierOrderSample[]>();
  for (const s of Array.isArray(samplesData) ? samplesData : []) {
    if (s.purchaseOrderId) {
      const arr = samplesByOrder.get(s.purchaseOrderId) || [];
      arr.push(s);
      samplesByOrder.set(s.purchaseOrderId, arr);
    }
  }

  const paymentByOrder = new Map<string, SupplierOrderRecord>();
  for (const pOrder of Array.isArray(paymentDashboard?.orders) ? paymentDashboard.orders : []) {
    if (pOrder?.supplierOrgId === orgId) {
      paymentByOrder.set(pOrder.id, pOrder);
    }
  }

  const orders: SupplierOrderRecord[] = (Array.isArray(ordersData) ? ordersData : [])
    .filter((o) => o.supplierOrgId === orgId)
    .map((order) => {
      const pay = paymentByOrder.get(order.id);
      return {
        ...order,
        samples: samplesByOrder.get(order.id) || order.samples || [],
        paymentPlan: pay?.paymentPlan || null,
        paymentTransactions: pay?.paymentTransactions || [],
      };
    });

  const unreadNotifications = Array.isArray(notificationsData)
    ? notificationsData.filter((n) => !n.readAt).length
    : 0;

  return { orgId, orders, unreadNotifications };
}

export async function updateSupplierOrderStatus(
  orderId: string,
  payload: {
    status: string;
    trackingNumber?: string;
    qcNotes?: string;
    note?: string;
  }
) {
  return api.patch(`/purchase-orders/${encodeURIComponent(orderId)}/status`, payload);
}
