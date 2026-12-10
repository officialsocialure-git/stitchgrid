import * as SecureStore from 'expo-secure-store';
import { apiGet, apiPost, apiRequest, API_BASE_URL } from '@/services/api';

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
          images?: Array<{ imageUrl: string }>;
        } | null;
      }>;
    } | null;
    items?: Array<{
      rfqItem?: {
        catalogItem?: {
          imageUrl?: string | null;
          images?: Array<{ imageUrl: string }>;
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
  deliveryAddressStatus?: string;
  deliveryRecipientName?: string | null;
  deliveryPhone?: string | null;
  deliveryAddressLine?: string | null;
  deliveryCity?: string | null;
  deliveryState?: string | null;
  deliveryPostalCode?: string | null;
  deliveryCountry?: string | null;
  deliveryLatitude?: number | null;
  deliveryLongitude?: number | null;
};

export type SupplierReturnEntry = {
  order: SupplierOrderRecord;
  category: 'RETURN_REQUESTED' | 'REFUNDED' | 'CANCELLED';
  refund?: SupplierRefundItem;
  amount: number;
  currency: string;
  reason: string;
  eventDate: string;
};

export const SUPPLIER_NEW_STATUSES = new Set(['PO_CREATED', 'PENDING_ACCEPTANCE']);
export const SUPPLIER_IN_PRODUCTION_STATUSES = new Set([
  'ACCEPTED',
  'SAMPLE_PENDING',
  'SAMPLE_APPROVED',
  'PRODUCTION_STARTED',
  'IN_PRODUCTION',
  'QC_PENDING',
  'QC',
]);
export const SUPPLIER_SAMPLING_STATUSES = new Set([
  'ACCEPTED',
  'SAMPLE_PENDING',
  'SAMPLE_APPROVED',
]);
export const SUPPLIER_ACTIVE_PROD_STATUSES = new Set([
  'PRODUCTION_STARTED',
  'IN_PRODUCTION',
]);
export const SUPPLIER_QC_STATUSES = new Set(['QC_PENDING', 'QC']);
export const SUPPLIER_TO_SHIP_STATUSES = new Set(['READY_TO_DISPATCH']);
export const SUPPLIER_SHIPPED_STATUSES = new Set(['DISPATCHED', 'DELIVERED', 'COMPLETED']);

export function resolveSupplierOrderImage(url?: string | null): string {
  if (!url) return '';
  if (/^https?:\/\//i.test(url) || url.startsWith('data:')) return url;
  const host = API_BASE_URL.replace(/\/api\/?$/, '');
  return `${host}${url.startsWith('/') ? '' : '/'}${url}`;
}

export function formatSupplierMoney(
  value: number | string | null | undefined,
  currency = 'INR',
): string {
  const amount = Number(value || 0);
  try {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency,
      maximumFractionDigits: 0,
    }).format(amount);
  } catch {
    return `₹${amount.toLocaleString('en-IN')}`;
  }
}

export function formatSupplierDate(value?: string | null, withTime = false): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return withTime
    ? date.toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : date.toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
}

export function formatDaysRemaining(expectedDate?: string | null): string | null {
  if (!expectedDate) return null;
  const target = new Date(expectedDate);
  if (Number.isNaN(target.getTime())) return null;
  const now = new Date();
  const diffDays = Math.ceil((target.getTime() - now.getTime()) / 86400000);
  if (diffDays === 0) return '(today)';
  if (diffDays < 0) return `(${Math.abs(diffDays)}d overdue)`;
  return `(in ${diffDays} ${diffDays === 1 ? 'day' : 'days'})`;
}

export function isUrgentDispatch(expectedDate?: string | null): boolean {
  if (!expectedDate) return false;
  const target = new Date(expectedDate);
  if (Number.isNaN(target.getTime())) return false;
  const diffDays = Math.ceil((target.getTime() - Date.now()) / 86400000);
  return diffDays <= 5;
}

export function getOrderPrimarySummary(order: SupplierOrderRecord) {
  const items = order.items || [];
  const totalQty = items.reduce((sum, item) => sum + Number(item.quantity || 0), 0);
  const title =
    items.length === 1
      ? items[0].name
      : items.length > 1
        ? `${items[0].name} +${items.length - 1} more`
        : order.quotation?.rfq?.title || 'Garment Production Order';
  const rfqImages = order.quotation?.rfq?.items?.map(item =>
    item.catalogItem?.imageUrl || item.catalogItem?.images?.[0]?.imageUrl
  ) || [];
  const quotationImages = order.quotation?.items?.map(item =>
    item.rfqItem?.catalogItem?.imageUrl || item.rfqItem?.catalogItem?.images?.[0]?.imageUrl
  ) || [];
  const imageUri = resolveSupplierOrderImage(
    [...rfqImages, ...quotationImages].find(Boolean) || order.quotation?.rfq?.sampleImageUrl
  );
  const subtitleCode = order.quotation?.rfq?.title
    ? order.quotation.rfq.title
    : order.poNumber;
  return { title, totalQty, imageUri, subtitleCode };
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
        sample.parsedMeta.samplePaymentStatus || sample.status || '',
      ).toUpperCase(),
    };
  }
  try {
    const meta = sample.notes ? JSON.parse(sample.notes) : {};
    return {
      samplePrice: Number(meta.samplePrice || 0),
      samplePaymentStatus: String(
        meta.samplePaymentStatus || sample.status || '',
      ).toUpperCase(),
    };
  } catch {
    return {
      samplePrice: 0,
      samplePaymentStatus: String(sample.status || '').toUpperCase(),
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

export function extractShippingCarrier(order: SupplierOrderRecord): string {
  const dispatchEvt = (order.events || []).find(
    e => e.eventType === 'DISPATCHED' && e.note,
  );
  const note = dispatchEvt?.note || '';
  const match = note.match(/Courier:\s*([^|•\n]+)/i);
  if (match && match[1]?.trim()) return match[1].trim();
  return 'Standard Logistics';
}

export function buildReturnEntries(orders: SupplierOrderRecord[]): SupplierReturnEntry[] {
  const entries: SupplierReturnEntry[] = [];
  for (const order of orders) {
    const refunds = (order.paymentTransactions || []).flatMap(tx =>
      (tx.refunds || []).map(rf => ({ rf, currency: tx.currency || order.currency || 'INR' })),
    );
    if (refunds.length > 0) {
      for (const { rf, currency } of refunds) {
        const raw = String(rf.status || '').toUpperCase();
        const category: SupplierReturnEntry['category'] = ['PROCESSED', 'COMPLETED'].includes(raw)
          ? 'REFUNDED'
          : 'RETURN_REQUESTED';
        entries.push({
          order,
          category,
          refund: rf,
          amount: Number(rf.amount || order.totalAmount || 0),
          currency,
          reason: rf.reason || 'Buyer requested refund / return review',
          eventDate: rf.createdAt || order.updatedAt || order.createdAt,
        });
      }
    } else if (order.status === 'CANCELLED') {
      const cancelEvt = (order.events || []).find(e => e.eventType === 'CANCELLED');
      entries.push({
        order,
        category: 'CANCELLED',
        amount: Number(order.totalAmount || 0),
        currency: order.currency || 'INR',
        reason: cancelEvt?.note || 'Purchase order cancelled',
        eventDate: cancelEvt?.createdAt || order.updatedAt || order.createdAt,
      });
    }
  }
  entries.sort(
    (a, b) => new Date(b.eventDate).getTime() - new Date(a.eventDate).getTime(),
  );
  return entries;
}

export async function getSupplierOrgId(): Promise<string> {
  const raw = await SecureStore.getItemAsync('sg_membership');
  if (!raw) throw new Error('Supplier session not found. Please sign in again.');
  const membership = JSON.parse(raw);
  const orgId = String(membership?.organizationId || membership?.organization?.id || '');
  if (!orgId || membership?.role !== 'SUPPLIER') {
    throw new Error('Active supplier organization not found. Please sign in again.');
  }
  return orgId;
}

export async function fetchSupplierOrdersDataset(): Promise<{
  orgId: string;
  orders: SupplierOrderRecord[];
  returnEntries: SupplierReturnEntry[];
  unreadNotifications: number;
  stageCounts: {
    newCount: number;
    inProductionCount: number;
    toShipCount: number;
    shippedCount: number;
    returnsCount: number;
  };
}> {
  const orgId = await getSupplierOrgId();
  const [ordersData, samplesData, paymentDashboard, notificationsData] = await Promise.all([
    apiGet<SupplierOrderRecord[]>('/purchase-orders'),
    apiGet<SupplierOrderSample[]>('/samples').catch(() => [] as SupplierOrderSample[]),
    apiGet<{ orders?: SupplierOrderRecord[] }>('/payments/dashboard').catch(() => ({ orders: [] })),
    apiGet<{ id: string; readAt?: string | null }[]>('/notifications').catch(() => []),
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
    .filter(o => o.supplierOrgId === orgId)
    .map(order => {
      const pay = paymentByOrder.get(order.id);
      return {
        ...order,
        samples: samplesByOrder.get(order.id) || order.samples || [],
        paymentPlan: pay?.paymentPlan || null,
        paymentTransactions: pay?.paymentTransactions || [],
      };
    });

  const returnEntries = buildReturnEntries(orders);
  const unreadNotifications = Array.isArray(notificationsData)
    ? notificationsData.filter(n => !n.readAt).length
    : 0;

  return {
    orgId,
    orders,
    returnEntries,
    unreadNotifications,
    stageCounts: {
      newCount: orders.filter(o => SUPPLIER_NEW_STATUSES.has(o.status)).length,
      inProductionCount: orders.filter(o => SUPPLIER_IN_PRODUCTION_STATUSES.has(o.status)).length,
      toShipCount: orders.filter(o => SUPPLIER_TO_SHIP_STATUSES.has(o.status)).length,
      shippedCount: orders.filter(o => SUPPLIER_SHIPPED_STATUSES.has(o.status)).length,
      returnsCount: returnEntries.length,
    },
  };
}

export async function fetchSingleSupplierOrder(orderId: string): Promise<SupplierOrderRecord> {
  const orgId = await getSupplierOrgId();
  const [detail, paymentDashboard, listOrders, samplesData] = await Promise.all([
    apiGet<SupplierOrderRecord>(`/purchase-orders/${encodeURIComponent(orderId)}`),
    apiGet<{ orders?: SupplierOrderRecord[] }>('/payments/dashboard').catch(() => ({ orders: [] })),
    apiGet<SupplierOrderRecord[]>('/purchase-orders').catch(() => [] as SupplierOrderRecord[]),
    apiGet<SupplierOrderSample[]>('/samples').catch(() => [] as SupplierOrderSample[]),
  ]);

  const summary = (Array.isArray(listOrders) ? listOrders : []).find(o => o.id === orderId);
  const payOrder = (Array.isArray(paymentDashboard?.orders) ? paymentDashboard.orders : []).find(
    o => o.id === orderId && o.supplierOrgId === orgId,
  );
  const orderSamples = (Array.isArray(samplesData) ? samplesData : []).filter(
    s => s.purchaseOrderId === orderId,
  );

  return {
    ...detail,
    quotation: detail.quotation || summary?.quotation || null,
    samples: orderSamples.length ? orderSamples : detail.samples || [],
    paymentPlan: payOrder?.paymentPlan || null,
    paymentTransactions: payOrder?.paymentTransactions || [],
  };
}

export async function updateSupplierOrderStatus(
  orderId: string,
  payload: {
    status: string;
    trackingNumber?: string;
    qcNotes?: string;
    note?: string;
  },
) {
  return apiRequest(`/purchase-orders/${encodeURIComponent(orderId)}/status`, {
    method: 'PATCH',
    body: payload,
  });
}

export async function requestBuyerDeliveryAddress(orderId: string) {
  return apiPost(`/purchase-orders/${encodeURIComponent(orderId)}/delivery-address/request`, {});
}
