import * as SecureStore from 'expo-secure-store';
import { apiGet, apiPost, API_BASE_URL } from '@/services/api';

export type OrderMilestone = {
  id: string;
  title: string;
  status: string;
  dueDate?: string | null;
  completedAt?: string | null;
};

export type OrderItemLine = {
  id: string;
  name: string;
  quantity: number;
  unitPrice?: number | string | null;
};

export type OrderRefundItem = {
  id: string;
  amount: number | string;
  status: string;
  reason?: string | null;
  createdAt: string;
};

export type OrderTransactionItem = {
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
  refunds?: OrderRefundItem[];
};

export type OrderPaymentMilestone = {
  id: string;
  title: string;
  sequence: number;
  percentage: number | string;
  amount: number | string;
  status: string;
  dueDate?: string | null;
};

export type OrderPaymentPlan = {
  id: string;
  totalAmount: number | string;
  currency: string;
  status: string;
  milestones: OrderPaymentMilestone[];
};

export type OrderSampleItem = {
  id: string;
  status: string;
  sampleName?: string;
  sampleType?: string;
  purchaseOrderId?: string;
  notes?: string | null;
  parsedMeta?: {
    samplePrice?: number | string;
    samplePaymentStatus?: string;
  };
};

export type OrderEventItem = {
  id: string;
  eventType: string;
  note?: string | null;
  createdAt: string;
};

export type BuyerOrderRecord = {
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
  buyerOrgId: string;
  supplierOrgId: string;
  buyerReviewSubmitted?: boolean;
  buyer?: { id: string; name: string; city?: string | null };
  supplier?: {
    id: string;
    name: string;
    city?: string | null;
    country?: string | null;
    verificationStatus?: string;
  };
  items?: OrderItemLine[];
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
  milestones?: OrderMilestone[];
  samples?: OrderSampleItem[];
  qcReports?: any[];
  events?: OrderEventItem[];
  paymentPlan?: OrderPaymentPlan | null;
  paymentTransactions?: OrderTransactionItem[];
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

export type RefundDisplayEntry = {
  refundId: string;
  order: BuyerOrderRecord;
  transactionId: string;
  amount: number;
  currency: string;
  status: 'REQUESTED' | 'UNDER_REVIEW' | 'PROCESSING' | 'COMPLETED' | 'REJECTED';
  rawStatus: string;
  reason?: string | null;
  createdAt: string;
};

export function resolveOrderImageUrl(uri?: string | null): string {
  if (!uri) return '';
  if (uri.startsWith('http://') || uri.startsWith('https://')) return uri;
  const host = API_BASE_URL.replace(/\/api\/?$/, '');
  return `${host}${uri.startsWith('/') ? '' : '/'}${uri}`;
}

export function getOrderProductImageUrl(order?: BuyerOrderRecord | null): string {
  const rfqProductImages = order?.quotation?.rfq?.items?.map(item =>
    item.catalogItem?.imageUrl || item.catalogItem?.images?.[0]?.imageUrl
  ) || [];
  const quotationProductImages = order?.quotation?.items?.map(item =>
    item.rfqItem?.catalogItem?.imageUrl || item.rfqItem?.catalogItem?.images?.[0]?.imageUrl
  ) || [];
  const image = [...rfqProductImages, ...quotationProductImages].find(Boolean)
    || order?.quotation?.rfq?.sampleImageUrl;
  return resolveOrderImageUrl(image);
}

export function formatOrderMoney(value: number | string | null | undefined, currency = 'INR'): string {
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

export function formatOrderDate(value?: string | null, withTime = false): string {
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

export async function getBuyerOrgId(): Promise<string> {
  const raw = await SecureStore.getItemAsync('sg_membership');
  const member = raw ? JSON.parse(raw) : null;
  const orgId = String(member?.organizationId || member?.organization?.id || '');
  if (!orgId) {
    throw new Error('Buyer organization membership was not found. Please sign in again.');
  }
  return orgId;
}

export async function fetchBuyerOrdersDataset(): Promise<{
  orgId: string;
  orders: BuyerOrderRecord[];
  refundEntries: RefundDisplayEntry[];
}> {
  const orgId = await getBuyerOrgId();
  const [ordersData, samplesData, paymentDashboard] = await Promise.all([
    apiGet<BuyerOrderRecord[]>('/purchase-orders'),
    apiGet<OrderSampleItem[]>('/samples').catch(() => [] as OrderSampleItem[]),
    apiGet<{ orders?: any[] }>('/payments/dashboard').catch(() => ({ orders: [] })),
  ]);

  const samplesByOrder = new Map<string, OrderSampleItem[]>();
  for (const s of Array.isArray(samplesData) ? samplesData : []) {
    if (s.purchaseOrderId) {
      const prev = samplesByOrder.get(s.purchaseOrderId) || [];
      prev.push(s);
      samplesByOrder.set(s.purchaseOrderId, prev);
    }
  }

  const paymentByOrder = new Map<string, any>();
  for (const pOrder of Array.isArray(paymentDashboard?.orders) ? paymentDashboard.orders : []) {
    if (pOrder?.buyerOrgId === orgId) {
      paymentByOrder.set(pOrder.id, pOrder);
    }
  }

  const buyerOrders: BuyerOrderRecord[] = (Array.isArray(ordersData) ? ordersData : [])
    .filter(order => order.buyerOrgId === orgId)
    .map(order => {
      const payInfo = paymentByOrder.get(order.id);
      return {
        ...order,
        samples: samplesByOrder.get(order.id) || order.samples || [],
        paymentPlan: payInfo?.paymentPlan || null,
        paymentTransactions: payInfo?.paymentTransactions || [],
      };
    });

  const refundEntries: RefundDisplayEntry[] = [];
  for (const order of buyerOrders) {
    for (const tx of order.paymentTransactions || []) {
      for (const rf of tx.refunds || []) {
        const raw = String(rf.status || 'REQUESTED').toUpperCase();
        const normalized: RefundDisplayEntry['status'] =
          raw === 'PROCESSED' || raw === 'COMPLETED'
            ? 'COMPLETED'
            : raw === 'UNDER_REVIEW'
              ? 'UNDER_REVIEW'
              : raw === 'PROCESSING'
                ? 'PROCESSING'
                : raw === 'REJECTED'
                  ? 'REJECTED'
                  : 'REQUESTED';
        refundEntries.push({
          refundId: rf.id,
          order,
          transactionId: tx.id,
          amount: Number(rf.amount || 0),
          currency: tx.currency || order.currency || 'INR',
          status: normalized,
          rawStatus: raw,
          reason: rf.reason,
          createdAt: rf.createdAt,
        });
      }
    }
  }
  refundEntries.sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );

  return { orgId, orders: buyerOrders, refundEntries };
}

export async function fetchSingleBuyerOrder(orderId: string): Promise<BuyerOrderRecord> {
  const orgId = await getBuyerOrgId();
  const [detail, paymentDashboard, listOrders] = await Promise.all([
    apiGet<BuyerOrderRecord>(`/purchase-orders/${encodeURIComponent(orderId)}`),
    apiGet<{ orders?: any[] }>('/payments/dashboard').catch(() => ({ orders: [] })),
    apiGet<BuyerOrderRecord[]>('/purchase-orders').catch(() => [] as BuyerOrderRecord[]),
  ]);

  const matchedSummary = (Array.isArray(listOrders) ? listOrders : []).find(o => o.id === orderId);
  const payOrder = (Array.isArray(paymentDashboard?.orders) ? paymentDashboard.orders : []).find(
    o => o.id === orderId && o.buyerOrgId === orgId,
  );

  return {
    ...detail,
    quotation: detail.quotation || matchedSummary?.quotation || null,
    buyerReviewSubmitted: matchedSummary?.buyerReviewSubmitted ?? detail.buyerReviewSubmitted,
    paymentPlan: payOrder?.paymentPlan || null,
    paymentTransactions: payOrder?.paymentTransactions || [],
  };
}

export async function submitSupplierOrderReview(
  orderId: string,
  rating: number,
  comment?: string,
) {
  const orgId = await getBuyerOrgId();
  return apiPost(`/orders/${encodeURIComponent(orderId)}/reviews`, {
    reviewerOrgId: orgId,
    rating,
    ...(comment?.trim() ? { comment: comment.trim() } : {}),
  });
}

function parseSampleMeta(sample: OrderSampleItem): {
  samplePrice: number;
  samplePaymentStatus: string;
} {
  if (sample.parsedMeta && (sample.parsedMeta.samplePrice !== undefined || sample.parsedMeta.samplePaymentStatus)) {
    return {
      samplePrice: Number(sample.parsedMeta.samplePrice || 0),
      samplePaymentStatus: String(sample.parsedMeta.samplePaymentStatus || sample.status || '').toUpperCase(),
    };
  }
  try {
    const meta = sample.notes ? JSON.parse(sample.notes) : {};
    return {
      samplePrice: Number(meta.samplePrice || 0),
      samplePaymentStatus: String(meta.samplePaymentStatus || sample.status || '').toUpperCase(),
    };
  } catch {
    return {
      samplePrice: 0,
      samplePaymentStatus: String(sample.status || '').toUpperCase(),
    };
  }
}

export function getDuePaymentStage(order: BuyerOrderRecord): {
  kind: 'SAMPLE' | 'PRODUCTION' | 'FINAL' | null;
  label: string;
  amount: number;
} {
  let unpaidSamplePrice = 0;
  for (const s of order.samples || []) {
    const meta = parseSampleMeta(s);
    if (meta.samplePrice > 0 && !['PAID', 'COMPLETED'].includes(meta.samplePaymentStatus)) {
      unpaidSamplePrice = meta.samplePrice;
      break;
    }
  }
  const dueMilestones = (order.paymentPlan?.milestones || []).filter(m => ['DUE', 'APPROVED', 'FAILED', 'PAYMENT_PENDING'].includes(String(m.status).toUpperCase()));
  const prodDue = dueMilestones.find(m => /production|advance/i.test(m.title));
  const finalDue = dueMilestones.find(m => !/production|advance/i.test(m.title));
  const samplePaymentEligible = !['PO_CREATED', 'PENDING_ACCEPTANCE', 'CANCELLED'].includes(order.status);
  const hasSamplePaymentRecord = (order.samples || []).some(sample => parseSampleMeta(sample).samplePrice > 0);
  const sampleApprovedStatuses = ['SAMPLE_APPROVED', 'PRODUCTION_STARTED', 'IN_PRODUCTION', 'QC_PENDING', 'QC', 'READY_TO_DISPATCH', 'DISPATCHED', 'DELIVERED', 'COMPLETED'];
  const productionPaymentEligible = !hasSamplePaymentRecord || sampleApprovedStatuses.includes(order.status);

  // Sample payment is the first buyer payment after supplier acceptance.
  // Production payment stays locked until the buyer approves the sample.
  if (samplePaymentEligible && unpaidSamplePrice > 0) {
    return {
      kind: 'SAMPLE',
      label: 'Sample Payment',
      amount: unpaidSamplePrice,
    };
  }
  if (prodDue && productionPaymentEligible) {
    return {
      kind: 'PRODUCTION',
      label: 'Production Payment',
      amount: Number(prodDue.amount || order.totalAmount || 0),
    };
  }
  if (finalDue && productionPaymentEligible) {
    return {
      kind: 'FINAL',
      label: 'Final Payment',
      amount: Number(finalDue.amount || order.totalAmount || 0),
    };
  }
  return { kind: null, label: '', amount: Number(order.totalAmount || 0) };
}

export const PRE_SHIP_STATUS_SET = new Set([
  'PO_CREATED',
  'PENDING_ACCEPTANCE',
  'ACCEPTED',
  'SAMPLE_PENDING',
  'SAMPLE_APPROVED',
  'PRODUCTION_STARTED',
  'IN_PRODUCTION',
  'QC_PENDING',
  'QC',
  'READY_TO_DISPATCH',
]);

export function classifyToShipBucket(
  status: string,
): 'CONFIRMED' | 'IN_PRODUCTION' | 'READY' {
  if (status === 'READY_TO_DISPATCH') return 'READY';
  if (['PRODUCTION_STARTED', 'IN_PRODUCTION', 'QC_PENDING', 'QC'].includes(status)) {
    return 'IN_PRODUCTION';
  }
  return 'CONFIRMED';
}

export function getPrimaryOrderSummary(order: BuyerOrderRecord) {
  const items = order.items || [];
  const totalQty = items.reduce((sum, item) => sum + Number(item.quantity || 0), 0);
  const title =
    items.length === 1
      ? items[0].name
      : items.length > 1
        ? `${items[0].name} +${items.length - 1} more`
        : order.quotation?.rfq?.title || 'Production Order';
  const imageUri = getOrderProductImageUrl(order);
  return { title, totalQty, imageUri };
}
