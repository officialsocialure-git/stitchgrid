import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { STORAGE_KEYS } from '@/constants';
import { API_BASE_URL, apiPost } from '@/services/api';

export type CartVariantLine = {
  variantKey: string;
  attributes: Record<string, string>;
  quantity: number;
  unitPrice?: number;
};

export type CartVariantSelections = {
  category: 'Garments' | 'Fabrics' | 'Trims';
  unit: string;
  purchaseType?: string;
  lines: CartVariantLine[];
};

export type CartProductSummary = {
  id: string;
  name: string;
  businessCategory?: string | null;
  itemType?: string;
  imageUrl?: string | null;
  images?: { imageUrl: string; sortOrder?: number }[];
  unitPrice?: number | string | null;
  maxUnitPrice?: number | string | null;
  currency?: string;
  moq?: number | null;
  material?: string | null;
  gsm?: number | null;
  gender?: string | null;
  colors?: string | null;
  sizes?: string | null;
  fabricDetails?: Record<string, any> | null;
  trimDetails?: Record<string, any> | null;
  priceTiers?: { minQuantity: number; unitPrice: number | string }[];
  offer?: {
    id?: string;
    isActive?: boolean;
    discountType?: 'PERCENTAGE' | 'FLAT' | string;
    discountValue?: number | string;
    endDate?: string | null;
  } | null;
  supplierProfile?: {
    organization: {
      id: string;
      name: string;
      city?: string | null;
      country?: string | null;
      verificationStatus?: string;
    };
  };
};

export type GuestCartLine = {
  catalogItemId: string;
  quantity: number;
  variantSelections: CartVariantSelections;
  product: CartProductSummary;
};

export type CartItemDisplayRow = {
  id: string;
  quantity: number;
  catalogItem: CartProductSummary;
  variantSelections?: CartVariantSelections | null;
};

export type CartPriceSummary = {
  itemCount: number;
  totalQuantity: number;
  unitSummary: string;
  totalMrp: number;
  discountAmount: number;
  netAmount: number;
};

const GUEST_CART_KEY = 'sg_guest_product_cart';

export function resolveCartImageUrl(value?: string | null): string {
  if (!value) return '';
  if (value.startsWith('http://') || value.startsWith('https://')) return value;
  const host = API_BASE_URL.replace(/\/api\/?$/, '');
  return `${host}${value.startsWith('/') ? '' : '/'}${value}`;
}

export function formatInr(amount: number): string {
  return `₹${amount.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function getAppliedTierUnitPrice(
  product: CartProductSummary,
  totalQuantity: number,
  explicitLinePrice?: number,
): number {
  const tiers = [...(product.priceTiers || [])]
    .map(tier => ({
      minQuantity: Number(tier.minQuantity || 0),
      unitPrice: Number(tier.unitPrice || 0),
    }))
    .filter(tier => tier.minQuantity > 0 && tier.unitPrice > 0)
    .sort((a, b) => a.minQuantity - b.minQuantity);

  let tierPrice = 0;
  for (const tier of tiers) {
    if (totalQuantity >= tier.minQuantity) {
      tierPrice = tier.unitPrice;
    }
  }
  if (tierPrice > 0) return tierPrice;
  const base = Number(product.unitPrice || 0);
  if (base > 0) return base;
  return Number(explicitLinePrice || 0);
}

export function computeOfferDiscountedUnitPrice(
  baseUnitPrice: number,
  offer?: CartProductSummary['offer'],
): { finalUnitPrice: number; discountPerUnit: number } {
  if (!offer || !offer.isActive || baseUnitPrice <= 0) {
    return { finalUnitPrice: baseUnitPrice, discountPerUnit: 0 };
  }
  if (offer.endDate) {
    const end = new Date(offer.endDate).getTime();
    if (Number.isFinite(end) && end < Date.now()) {
      return { finalUnitPrice: baseUnitPrice, discountPerUnit: 0 };
    }
  }
  const value = Number(offer.discountValue || 0);
  if (!Number.isFinite(value) || value <= 0) {
    return { finalUnitPrice: baseUnitPrice, discountPerUnit: 0 };
  }
  let discount = 0;
  if (String(offer.discountType || '').toUpperCase() === 'PERCENTAGE') {
    discount = (baseUnitPrice * Math.min(value, 95)) / 100;
  } else {
    discount = Math.min(value, baseUnitPrice);
  }
  const finalUnitPrice = Math.max(0, Number((baseUnitPrice - discount).toFixed(2)));
  return {
    finalUnitPrice,
    discountPerUnit: Math.max(0, Number((baseUnitPrice - finalUnitPrice).toFixed(2))),
  };
}

export function calculateRowPricing(row: CartItemDisplayRow): {
  baseTotal: number;
  discountTotal: number;
  netTotal: number;
  effectiveUnitPrice: number;
  unit: string;
} {
  const unit =
    row.variantSelections?.unit ||
    (row.catalogItem.businessCategory === 'Fabrics'
      ? String(row.catalogItem.fabricDetails?.priceUnit || 'meters')
      : row.catalogItem.businessCategory === 'Trims'
        ? String(row.catalogItem.trimDetails?.priceUnit || 'pieces')
        : 'pieces');

  const lines = row.variantSelections?.lines || [];
  const totalQty =
    lines.length > 0
      ? lines.reduce((sum, line) => sum + Math.max(0, Number(line.quantity) || 0), 0)
      : Math.max(0, Number(row.quantity) || 0);

  const firstExplicitPrice = lines.find(line => Number(line.unitPrice) > 0)?.unitPrice;
  const baseUnit = getAppliedTierUnitPrice(row.catalogItem, totalQty, firstExplicitPrice);
  const { finalUnitPrice, discountPerUnit } = computeOfferDiscountedUnitPrice(
    baseUnit,
    row.catalogItem.offer,
  );

  const baseTotal = Number((baseUnit * totalQty).toFixed(2));
  const discountTotal = Number((discountPerUnit * totalQty).toFixed(2));
  const netTotal = Number((finalUnitPrice * totalQty).toFixed(2));

  return {
    baseTotal,
    discountTotal,
    netTotal,
    effectiveUnitPrice: finalUnitPrice,
    unit,
  };
}

export function calculateCartSummary(rows: CartItemDisplayRow[]): CartPriceSummary {
  let totalQuantity = 0;
  let totalMrp = 0;
  let discountAmount = 0;
  let netAmount = 0;
  const byUnit = new Map<string, number>();

  for (const row of rows) {
    const qty = Math.max(0, Number(row.quantity) || 0);
    const pricing = calculateRowPricing(row);
    totalQuantity += qty;
    totalMrp += pricing.baseTotal;
    discountAmount += pricing.discountTotal;
    netAmount += pricing.netTotal;
    byUnit.set(pricing.unit, (byUnit.get(pricing.unit) || 0) + qty);
  }

  const unitSummary =
    Array.from(byUnit.entries())
      .map(([unit, count]) => `${count.toLocaleString('en-IN')} ${unit}`)
      .join(' · ') || '0 pieces';

  return {
    itemCount: rows.length,
    totalQuantity,
    unitSummary,
    totalMrp: Number(totalMrp.toFixed(2)),
    discountAmount: Number(discountAmount.toFixed(2)),
    netAmount: Number(netAmount.toFixed(2)),
  };
}

async function readGuestCart(): Promise<GuestCartLine[]> {
  try {
    const raw = await AsyncStorage.getItem(GUEST_CART_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function writeGuestCart(rows: GuestCartLine[]) {
  if (rows.length) await AsyncStorage.setItem(GUEST_CART_KEY, JSON.stringify(rows));
  else await AsyncStorage.removeItem(GUEST_CART_KEY);
  return rows;
}

export async function getGuestCart() {
  return readGuestCart();
}

export async function addGuestCartItem(line: GuestCartLine) {
  const rows = await readGuestCart();
  const index = rows.findIndex(row => row.catalogItemId === line.catalogItemId);
  if (index < 0) rows.push(line);
  else {
    const current = rows[index];
    const merged = new Map<string, CartVariantLine>();
    for (const variant of [...current.variantSelections.lines, ...line.variantSelections.lines]) {
      const old = merged.get(variant.variantKey);
      merged.set(variant.variantKey, {
        ...old,
        ...variant,
        quantity: Number(old?.quantity || 0) + Number(variant.quantity || 0),
      });
    }
    const lines = [...merged.values()];
    rows[index] = {
      ...line,
      quantity: lines.reduce((sum, variant) => sum + variant.quantity, 0),
      variantSelections: { ...line.variantSelections, lines },
    };
  }
  await writeGuestCart(rows);
  return rows;
}

export async function updateGuestCartVariantSelections(
  catalogItemId: string,
  variantSelections: CartVariantSelections,
) {
  const rows = await readGuestCart();
  const next = rows.map(row =>
    row.catalogItemId === catalogItemId
      ? {
          ...row,
          quantity: variantSelections.lines.reduce((sum, line) => sum + line.quantity, 0),
          variantSelections,
        }
      : row,
  );
  return writeGuestCart(next);
}

export async function updateGuestCartItem(catalogItemId: string, quantity: number) {
  const rows = await readGuestCart();
  const next = rows.map(row => {
    if (row.catalogItemId !== catalogItemId) return row;
    const lines = [...row.variantSelections.lines];
    if (lines.length === 1) lines[0] = { ...lines[0], quantity };
    else {
      let remaining = quantity;
      for (let index = 0; index < lines.length; index += 1) {
        const allocation =
          index === lines.length - 1 ? remaining : Math.min(lines[index].quantity, remaining);
        lines[index] = { ...lines[index], quantity: allocation };
        remaining -= allocation;
      }
    }
    return {
      ...row,
      quantity,
      variantSelections: {
        ...row.variantSelections,
        lines: lines.filter(line => line.quantity > 0),
      },
    };
  });
  return writeGuestCart(next);
}

export async function removeGuestCartItem(catalogItemId: string) {
  return writeGuestCart((await readGuestCart()).filter(row => row.catalogItemId !== catalogItemId));
}

export async function clearGuestCart() {
  return writeGuestCart([]);
}

export async function isBuyerCartAuthenticated() {
  const [token, membershipRaw] = await Promise.all([
    SecureStore.getItemAsync(STORAGE_KEYS.TOKEN).catch(() => null),
    SecureStore.getItemAsync(STORAGE_KEYS.MEMBERSHIP).catch(() => null),
  ]);
  if (!token || !membershipRaw) return false;
  try {
    const membership = JSON.parse(membershipRaw);
    return (
      membership.role === 'BUYER' &&
      Boolean(membership.organizationId || membership.organization?.id)
    );
  } catch {
    return false;
  }
}

export async function mergeGuestCartIntoAccount() {
  if (!(await isBuyerCartAuthenticated())) return;
  const membershipRaw = await SecureStore.getItemAsync(STORAGE_KEYS.MEMBERSHIP);
  if (!membershipRaw) return;
  const membership = JSON.parse(membershipRaw);
  const buyerOrgId = membership.organizationId || membership.organization?.id;
  const guestRows = await readGuestCart();
  if (!guestRows.length) return;

  const remaining: GuestCartLine[] = [];
  for (const row of guestRows) {
    try {
      await apiPost('/cart/items', {
        buyerOrgId,
        catalogItemId: row.catalogItemId,
        quantity: row.quantity,
        variantSelections: row.variantSelections,
      });
    } catch {
      remaining.push(row);
    }
  }
  await writeGuestCart(remaining);
}
