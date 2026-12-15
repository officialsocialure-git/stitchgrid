import { api } from "@/services/api";
import {
  readGuestCartEntries,
  readGuestWishlistIds,
  writeGuestCartEntries,
  writeGuestWishlistIds,
  resolveMediaUrl,
  type CartEntry,
  type CartVariantLine,
  type CartVariantSelections,
  type MarketplaceProduct,
} from "@/components/marketplace/homeConfig";

export function isMobileWebViewport(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(max-width: 767px)").matches;
}

export type CartItemDisplayRow = {
  id: string;
  quantity: number;
  catalogItem: MarketplaceProduct;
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

export type BuyerDeliveryAddress = {
  id: string;
  fullName: string;
  phone: string;
  addressLine: string;
  pincode: string;
  locality: string;
  city: string;
  district: string;
  state: string;
  isDefault: boolean;
  updatedAt: string;
};

export type AddressFormValues = Omit<BuyerDeliveryAddress, "id" | "updatedAt">;
export type AddressFieldErrors = Partial<Record<keyof AddressFormValues, string>>;

export type AuthScope = {
  isAuthenticated: boolean;
  isBuyer: boolean;
  buyerOrgId: string;
  scopeKey: string;
};

const ADDRESS_LIST_PREFIX = "sg_buyer_addresses_";
const SELECTED_ADDRESS_PREFIX = "sg_buyer_selected_address_";

export function readBuyerAuthScope(): AuthScope {
  if (typeof window === "undefined") {
    return { isAuthenticated: false, isBuyer: false, buyerOrgId: "", scopeKey: "guest" };
  }
  const token = localStorage.getItem("sg_token");
  if (!token) {
    return { isAuthenticated: false, isBuyer: false, buyerOrgId: "", scopeKey: "guest" };
  }
  try {
    const rawMem = localStorage.getItem("sg_membership");
    const membership = rawMem ? JSON.parse(rawMem) : null;
    const role = String(membership?.role || "").toUpperCase();
    const orgId = String(membership?.organizationId || membership?.organization?.id || "");
    if (role === "BUYER" && orgId) {
      return {
        isAuthenticated: true,
        isBuyer: true,
        buyerOrgId: orgId,
        scopeKey: orgId,
      };
    }
    return { isAuthenticated: true, isBuyer: false, buyerOrgId: "", scopeKey: "guest" };
  } catch {
    return { isAuthenticated: true, isBuyer: false, buyerOrgId: "", scopeKey: "guest" };
  }
}

export function resolveCartImageUrl(value?: string | null): string {
  return resolveMediaUrl(value);
}

export function formatInr(amount: number): string {
  return `₹${amount.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function pluralizeUnitLabel(unit: string, count: number): string {
  const clean = unit.trim().toLowerCase() || "piece";
  if (clean === "kg" || clean === "gsm") return clean;
  if (clean === "pc" || clean === "pcs") return count === 1 ? "piece" : "pieces";
  return count === 1
    ? clean.endsWith("s") && clean !== "pcs"
      ? clean.slice(0, -1)
      : clean
    : clean.endsWith("s")
      ? clean
      : `${clean}s`;
}

export function getProductBaseUnit(product: MarketplaceProduct, fallbackUnit?: string): string {
  if (fallbackUnit) return fallbackUnit;
  if (product.businessCategory === "Fabrics") {
    return String(product.fabricDetails?.priceUnit || "meter").toLowerCase();
  }
  if (product.businessCategory === "Trims") {
    return String(product.trimDetails?.priceUnit || "piece").toLowerCase();
  }
  return "piece";
}

export function getAppliedTierUnitPrice(
  product: MarketplaceProduct,
  totalQuantity: number,
  explicitLinePrice?: number
): number {
  const tiers = [...(product.priceTiers || [])]
    .map((tier) => ({
      minQuantity: Number(tier.minQuantity || 0),
      unitPrice: Number(tier.unitPrice || 0),
    }))
    .filter((tier) => tier.minQuantity > 0 && tier.unitPrice > 0)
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
  offer?: MarketplaceProduct["offer"] | (Record<string, any> | null),
  totalQuantity = 1
): { finalUnitPrice: number; discountPerUnit: number } {
  if (!offer || !offer.isActive || baseUnitPrice <= 0) {
    return { finalUnitPrice: baseUnitPrice, discountPerUnit: 0 };
  }
  const now = Date.now();
  const startsRaw = (offer as any).startsAt || (offer as any).startDate;
  if (startsRaw) {
    const start = new Date(startsRaw).getTime();
    if (Number.isFinite(start) && now < start) {
      return { finalUnitPrice: baseUnitPrice, discountPerUnit: 0 };
    }
  }
  const endsRaw = (offer as any).endsAt || (offer as any).endDate;
  if (endsRaw) {
    const end = new Date(endsRaw).getTime();
    if (Number.isFinite(end) && end < now) {
      return { finalUnitPrice: baseUnitPrice, discountPerUnit: 0 };
    }
  }
  if ((offer as any).minQuantity != null && totalQuantity < Number((offer as any).minQuantity)) {
    return { finalUnitPrice: baseUnitPrice, discountPerUnit: 0 };
  }
  const value = Number(offer.discountValue || 0);
  if (!Number.isFinite(value) || value <= 0) {
    return { finalUnitPrice: baseUnitPrice, discountPerUnit: 0 };
  }
  let discount = 0;
  if (String(offer.discountType || "").toUpperCase() === "PERCENTAGE") {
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
  const unit = getProductBaseUnit(row.catalogItem, row.variantSelections?.unit);
  const lines = row.variantSelections?.lines || [];
  const totalQty =
    lines.length > 0
      ? lines.reduce((sum, line) => sum + Math.max(0, Number(line.quantity) || 0), 0)
      : Math.max(0, Number(row.quantity) || 0);

  const firstExplicitPrice = lines.find((line) => Number(line.unitPrice) > 0)?.unitPrice;
  const baseUnit = getAppliedTierUnitPrice(row.catalogItem, totalQty, firstExplicitPrice);
  const { finalUnitPrice, discountPerUnit } = computeOfferDiscountedUnitPrice(
    baseUnit,
    row.catalogItem.offer,
    totalQty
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
      .map(([unit, count]) => `${count.toLocaleString("en-IN")} ${unit}`)
      .join(" · ") || "0 piece";

  return {
    itemCount: rows.length,
    totalQuantity,
    unitSummary,
    totalMrp: Number(totalMrp.toFixed(2)),
    discountAmount: Number(discountAmount.toFixed(2)),
    netAmount: Number(netAmount.toFixed(2)),
  };
}

export async function loadCartDisplayRows(): Promise<{
  items: CartItemDisplayRow[];
  isGuest: boolean;
  buyerOrgId: string;
}> {
  const scope = readBuyerAuthScope();
  if (!scope.isBuyer) {
    const guestEntries = readGuestCartEntries();
    return {
      items: guestEntries.map((entry) => ({
        id: entry.catalogItemId,
        quantity: entry.quantity,
        catalogItem: entry.product,
        variantSelections: entry.variantSelections || null,
      })),
      isGuest: true,
      buyerOrgId: "",
    };
  }

  const res = await api.get<{ items?: CartItemDisplayRow[] }>(
    `/cart?organizationId=${encodeURIComponent(scope.buyerOrgId)}`
  );
  return {
    items: Array.isArray(res?.items) ? res.items : [],
    isGuest: false,
    buyerOrgId: scope.buyerOrgId,
  };
}

export async function updateCartRowSelections(
  rowId: string,
  catalogItemId: string,
  quantity: number,
  variantSelections: CartVariantSelections
): Promise<CartItemDisplayRow> {
  const scope = readBuyerAuthScope();
  if (!scope.isBuyer) {
    const current = readGuestCartEntries();
    const matched = current.find(
      (entry) => entry.catalogItemId === catalogItemId || entry.id === rowId
    );
    const next: CartEntry[] = current.map((entry) =>
      entry.catalogItemId === catalogItemId || entry.id === rowId
        ? { ...entry, quantity, variantSelections }
        : entry
    );
    writeGuestCartEntries(next);
    if (!matched) {
      throw new Error("Cart item not found in guest cart.");
    }
    return {
      id: rowId,
      quantity,
      catalogItem: matched.product,
      variantSelections,
    };
  }

  const saved = await api.patch<CartItemDisplayRow>(`/cart/items/${encodeURIComponent(rowId)}`, {
    buyerOrgId: scope.buyerOrgId,
    quantity,
    variantSelections,
  });
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("sg-cart-updated"));
  }
  return saved;
}

export async function removeCartRow(rowId: string, catalogItemId: string): Promise<void> {
  const scope = readBuyerAuthScope();
  if (!scope.isBuyer) {
    const next = readGuestCartEntries().filter(
      (entry) => entry.catalogItemId !== catalogItemId && entry.id !== rowId
    );
    writeGuestCartEntries(next);
    return;
  }
  await api.delete(
    `/cart/items/${encodeURIComponent(rowId)}?organizationId=${encodeURIComponent(scope.buyerOrgId)}`
  );
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("sg-cart-updated"));
  }
}

export async function clearAllCartRows(): Promise<void> {
  const scope = readBuyerAuthScope();
  if (!scope.isBuyer) {
    writeGuestCartEntries([]);
    return;
  }
  await api.delete(`/cart?organizationId=${encodeURIComponent(scope.buyerOrgId)}`);
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("sg-cart-updated"));
  }
}

/* ==================== ADDRESS STORAGE & VALIDATION ==================== */

function readAddressListFromStorage(scopeKey: string): BuyerDeliveryAddress[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(`${ADDRESS_LIST_PREFIX}${scopeKey}`);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeAddressListToStorage(scopeKey: string, list: BuyerDeliveryAddress[]) {
  if (typeof window === "undefined") return list;
  if (list.length) {
    localStorage.setItem(`${ADDRESS_LIST_PREFIX}${scopeKey}`, JSON.stringify(list));
  } else {
    localStorage.removeItem(`${ADDRESS_LIST_PREFIX}${scopeKey}`);
  }
  return list;
}

export function listSavedAddresses(): {
  addresses: BuyerDeliveryAddress[];
  selectedId: string;
  isGuest: boolean;
} {
  const scope = readBuyerAuthScope();
  const addresses = readAddressListFromStorage(scope.scopeKey);
  const storedSelected =
    typeof window !== "undefined"
      ? localStorage.getItem(`${SELECTED_ADDRESS_PREFIX}${scope.scopeKey}`)
      : null;
  const hasStoredMatch = Boolean(storedSelected && addresses.some((a) => a.id === storedSelected));
  const defaultAddr = addresses.find((a) => a.isDefault) || addresses[0];
  const selectedId = hasStoredMatch ? String(storedSelected) : defaultAddr?.id || "";
  return { addresses, selectedId, isGuest: !scope.isBuyer };
}

export function getSelectedAddress(): BuyerDeliveryAddress | null {
  const { addresses, selectedId } = listSavedAddresses();
  if (!addresses.length) return null;
  return (
    addresses.find((a) => a.id === selectedId) ||
    addresses.find((a) => a.isDefault) ||
    addresses[0] ||
    null
  );
}

export function setSelectedAddressId(addressId: string): void {
  if (typeof window === "undefined") return;
  const scope = readBuyerAuthScope();
  if (addressId) {
    localStorage.setItem(`${SELECTED_ADDRESS_PREFIX}${scope.scopeKey}`, addressId);
  } else {
    localStorage.removeItem(`${SELECTED_ADDRESS_PREFIX}${scope.scopeKey}`);
  }
}

export function normalizePhoneDigits(phone: string): string {
  return phone.replace(/[^\d]/g, "");
}

export function validateAddressForm(values: AddressFormValues): AddressFieldErrors {
  const errors: AddressFieldErrors = {};
  if (!values.fullName.trim() || values.fullName.trim().length < 2) {
    errors.fullName = "Enter a valid full name (at least 2 characters)";
  }
  const phoneDigits = normalizePhoneDigits(values.phone);
  if (phoneDigits.length < 10 || phoneDigits.length > 13) {
    errors.phone = "Enter a valid 10-digit mobile number";
  }
  if (!values.addressLine.trim() || values.addressLine.trim().length < 5) {
    errors.addressLine = "Enter complete street address / factory building";
  }
  const pinDigits = values.pincode.trim();
  if (!/^\d{6}$/.test(pinDigits)) {
    errors.pincode = "Enter a valid 6-digit pincode";
  }
  if (!values.city.trim() || values.city.trim().length < 2) {
    errors.city = "Enter city name";
  }
  if (!values.district.trim() || values.district.trim().length < 2) {
    errors.district = "Enter district name";
  }
  if (!values.state.trim() || values.state.trim().length < 2) {
    errors.state = "Enter state name";
  }
  return errors;
}

function addressFingerprint(
  values: Pick<BuyerDeliveryAddress, "addressLine" | "pincode" | "phone">
) {
  const street = values.addressLine.trim().toLowerCase().replace(/\s+/g, " ");
  const pin = values.pincode.trim();
  const phoneTail = normalizePhoneDigits(values.phone).slice(-10);
  return `${street}|${pin}|${phoneTail}`;
}

export function saveBuyerAddress(
  values: AddressFormValues,
  editId?: string
): BuyerDeliveryAddress {
  const scope = readBuyerAuthScope();
  const existing = readAddressListFromStorage(scope.scopeKey);

  const normalized: AddressFormValues = {
    fullName: values.fullName.trim(),
    phone: values.phone.trim(),
    addressLine: values.addressLine.trim(),
    pincode: values.pincode.trim(),
    locality: values.locality.trim(),
    city: values.city.trim(),
    district: values.district.trim(),
    state: values.state.trim(),
    isDefault: Boolean(values.isDefault) || existing.length === 0,
  };

  const nextFp = addressFingerprint(normalized);
  const duplicate = existing.find(
    (item) => item.id !== editId && addressFingerprint(item) === nextFp
  );
  if (duplicate) {
    throw new Error("This delivery address is already saved.");
  }

  let saved: BuyerDeliveryAddress;
  let nextList: BuyerDeliveryAddress[];

  if (editId && existing.some((item) => item.id === editId)) {
    saved = {
      ...normalized,
      id: editId,
      updatedAt: new Date().toISOString(),
    };
    nextList = existing.map((item) => {
      if (item.id === editId) return saved;
      return normalized.isDefault ? { ...item, isDefault: false } : item;
    });
  } else {
    saved = {
      ...normalized,
      id: `addr_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      updatedAt: new Date().toISOString(),
    };
    const clearedDefaults = normalized.isDefault
      ? existing.map((item) => ({ ...item, isDefault: false }))
      : existing;
    nextList = [saved, ...clearedDefaults];
  }

  if (nextList.length > 0 && !nextList.some((item) => item.isDefault)) {
    nextList[0] = { ...nextList[0], isDefault: true };
  }

  writeAddressListToStorage(scope.scopeKey, nextList);
  setSelectedAddressId(saved.id);
  return saved;
}

export function removeBuyerAddress(addressId: string): BuyerDeliveryAddress[] {
  const scope = readBuyerAuthScope();
  const existing = readAddressListFromStorage(scope.scopeKey);
  const next = existing.filter((item) => item.id !== addressId);
  if (next.length > 0 && !next.some((item) => item.isDefault)) {
    next[0] = { ...next[0], isDefault: true };
  }
  writeAddressListToStorage(scope.scopeKey, next);
  if (typeof window !== "undefined") {
    const selected = localStorage.getItem(`${SELECTED_ADDRESS_PREFIX}${scope.scopeKey}`);
    if (selected === addressId) {
      const fallback = next.find((item) => item.isDefault) || next[0];
      setSelectedAddressId(fallback?.id || "");
    }
  }
  return next;
}

export function markDefaultBuyerAddress(addressId: string): BuyerDeliveryAddress[] {
  const scope = readBuyerAuthScope();
  const existing = readAddressListFromStorage(scope.scopeKey);
  const next = existing.map((item) => ({
    ...item,
    isDefault: item.id === addressId,
  }));
  writeAddressListToStorage(scope.scopeKey, next);
  return next;
}

export function getAddressById(addressId: string): BuyerDeliveryAddress | null {
  const scope = readBuyerAuthScope();
  const existing = readAddressListFromStorage(scope.scopeKey);
  return existing.find((item) => item.id === addressId) || null;
}

export function formatFullAddress(address: BuyerDeliveryAddress): string {
  const parts = [
    address.addressLine,
    address.locality,
    address.city,
    address.district && address.district.toLowerCase() !== address.city.toLowerCase()
      ? address.district
      : "",
    address.state,
  ].filter(Boolean);
  return `${parts.join(", ")}${address.pincode ? ` - ${address.pincode}` : ""}`;
}

export async function mergeGuestDataOnLogin(): Promise<void> {
  const scope = readBuyerAuthScope();
  if (!scope.isBuyer || !scope.buyerOrgId) return;

  // 1. Merge Guest Addresses into Org Addresses
  const guestAddresses = readAddressListFromStorage("guest");
  if (guestAddresses.length > 0) {
    const orgAddresses = readAddressListFromStorage(scope.scopeKey);
    const known = new Set(orgAddresses.map(addressFingerprint));
    const merged = [...orgAddresses];
    for (const addr of guestAddresses) {
      const fp = addressFingerprint(addr);
      if (!known.has(fp)) {
        known.add(fp);
        merged.push({
          ...addr,
          isDefault: merged.length === 0 ? true : addr.isDefault && !merged.some((m) => m.isDefault),
        });
      }
    }
    writeAddressListToStorage(scope.scopeKey, merged);
    const guestSelected =
      typeof window !== "undefined" ? localStorage.getItem(`${SELECTED_ADDRESS_PREFIX}guest`) : null;
    if (guestSelected && merged.some((a) => a.id === guestSelected)) {
      localStorage.setItem(`${SELECTED_ADDRESS_PREFIX}${scope.scopeKey}`, guestSelected);
    }
    writeAddressListToStorage("guest", []);
  }

  // 2. Merge Guest Wishlist into Authenticated Buyer Favorites (Mobile Web Parity)
  if (isMobileWebViewport()) {
    const guestWishlist = readGuestWishlistIds();
    if (guestWishlist.length > 0) {
      try {
        const currentFav = await api.get<{ items?: string[] }>("/product-favorites");
        const existingSet = new Set(Array.isArray(currentFav?.items) ? currentFav.items : []);
        const failedIds: string[] = [];
        for (const productId of guestWishlist) {
          if (existingSet.has(productId)) continue;
          try {
            await api.put(`/product-favorites/${encodeURIComponent(productId)}`, {});
          } catch {
            failedIds.push(productId);
          }
        }
        writeGuestWishlistIds(failedIds);
      } catch {
        // Retain guest wishlist for retry if network/auth call fails
      }
    }
  }

  // 3. Merge Guest Cart Items into Authenticated Buyer Backend Cart
  const guestRows = readGuestCartEntries();
  if (!guestRows.length) return;

  const remaining: CartEntry[] = [];
  for (const row of guestRows) {
    try {
      await api.post("/cart/items", {
        buyerOrgId: scope.buyerOrgId,
        catalogItemId: row.catalogItemId,
        quantity: row.quantity,
        ...(row.variantSelections ? { variantSelections: row.variantSelections } : {}),
      });
    } catch {
      remaining.push(row);
    }
  }
  writeGuestCartEntries(remaining);
  if (isMobileWebViewport() && typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("sg-cart-updated"));
    window.dispatchEvent(new CustomEvent("sg-wishlist-updated"));
  }
}

export function buildVariantLineTitle(
  line: CartVariantLine,
  category: string
): string {
  const a = line.attributes || {};
  if (category === "Garments") {
    return [a.color, a.size || "Selected size"].filter(Boolean).join(" · ");
  }
  if (category === "Fabrics") {
    return [a.shade || a.color, a.purchaseType].filter(Boolean).join(" · ") || "Selected shade";
  }
  return [a.size, a.finish || a.color].filter(Boolean).join(" · ") || "Selected trim option";
}
