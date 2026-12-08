import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { STORAGE_KEYS } from '@/constants';
import { apiPost } from '@/services/api';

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

export type GuestCartLine = {
  catalogItemId: string;
  quantity: number;
  variantSelections: CartVariantSelections;
  product: {
    id: string;
    name: string;
    businessCategory?: string | null;
    itemType?: string;
    imageUrl?: string | null;
    unitPrice?: number | string | null;
    currency?: string;
    moq?: number | null;
    material?: string | null;
    colors?: string | null;
    sizes?: string | null;
    fabricDetails?: Record<string, any> | null;
    trimDetails?: Record<string, any> | null;
  };
};

const GUEST_CART_KEY = 'sg_guest_product_cart';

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
      merged.set(variant.variantKey, { ...old, ...variant, quantity: Number(old?.quantity || 0) + Number(variant.quantity || 0) });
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

export async function updateGuestCartVariantSelections(catalogItemId: string, variantSelections: CartVariantSelections) {
  const rows = await readGuestCart();
  const next = rows.map(row => row.catalogItemId === catalogItemId
    ? { ...row, quantity: variantSelections.lines.reduce((sum, line) => sum + line.quantity, 0), variantSelections }
    : row);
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
        const allocation = index === lines.length - 1 ? remaining : Math.min(lines[index].quantity, remaining);
        lines[index] = { ...lines[index], quantity: allocation };
        remaining -= allocation;
      }
    }
    return { ...row, quantity, variantSelections: { ...row.variantSelections, lines: lines.filter(line => line.quantity > 0) } };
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
    return membership.role === 'BUYER' && Boolean(membership.organizationId || membership.organization?.id);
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
