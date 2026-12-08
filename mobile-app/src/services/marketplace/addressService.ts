import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { STORAGE_KEYS } from '@/constants';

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

export type AddressFormValues = Omit<BuyerDeliveryAddress, 'id' | 'updatedAt'>;

export type AddressFieldErrors = Partial<Record<keyof AddressFormValues, string>>;

const ADDRESS_LIST_PREFIX = 'sg_buyer_addresses_';
const SELECTED_ADDRESS_PREFIX = 'sg_buyer_selected_address_';

export async function resolveAddressScope(): Promise<{
  scopeKey: string;
  isGuest: boolean;
  orgId: string;
}> {
  const [token, membershipRaw] = await Promise.all([
    SecureStore.getItemAsync(STORAGE_KEYS.TOKEN).catch(() => null),
    SecureStore.getItemAsync(STORAGE_KEYS.MEMBERSHIP).catch(() => null),
  ]);
  if (!token || !membershipRaw) {
    return { scopeKey: 'guest', isGuest: true, orgId: '' };
  }
  try {
    const member = JSON.parse(membershipRaw);
    const orgId = String(member?.organizationId || member?.organization?.id || '');
    if (!orgId) return { scopeKey: 'guest', isGuest: true, orgId: '' };
    return { scopeKey: orgId, isGuest: false, orgId };
  } catch {
    return { scopeKey: 'guest', isGuest: true, orgId: '' };
  }
}

async function readAddressList(scopeKey: string): Promise<BuyerDeliveryAddress[]> {
  try {
    const raw = await AsyncStorage.getItem(`${ADDRESS_LIST_PREFIX}${scopeKey}`);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function writeAddressList(scopeKey: string, list: BuyerDeliveryAddress[]) {
  if (list.length) {
    await AsyncStorage.setItem(`${ADDRESS_LIST_PREFIX}${scopeKey}`, JSON.stringify(list));
  } else {
    await AsyncStorage.removeItem(`${ADDRESS_LIST_PREFIX}${scopeKey}`);
  }
  return list;
}

export async function listSavedAddresses(): Promise<{
  addresses: BuyerDeliveryAddress[];
  selectedId: string;
  isGuest: boolean;
}> {
  const { scopeKey, isGuest } = await resolveAddressScope();
  const addresses = await readAddressList(scopeKey);
  const storedSelected = await AsyncStorage.getItem(`${SELECTED_ADDRESS_PREFIX}${scopeKey}`);
  const hasStoredMatch = storedSelected && addresses.some(a => a.id === storedSelected);
  const defaultAddr = addresses.find(a => a.isDefault) || addresses[0];
  const selectedId = hasStoredMatch ? String(storedSelected) : defaultAddr?.id || '';
  return { addresses, selectedId, isGuest };
}

export async function getSelectedAddress(): Promise<BuyerDeliveryAddress | null> {
  const { addresses, selectedId } = await listSavedAddresses();
  if (!addresses.length) return null;
  return addresses.find(a => a.id === selectedId) || addresses.find(a => a.isDefault) || addresses[0] || null;
}

export async function setSelectedAddressId(addressId: string): Promise<void> {
  const { scopeKey } = await resolveAddressScope();
  if (addressId) {
    await AsyncStorage.setItem(`${SELECTED_ADDRESS_PREFIX}${scopeKey}`, addressId);
  } else {
    await AsyncStorage.removeItem(`${SELECTED_ADDRESS_PREFIX}${scopeKey}`);
  }
}

export function normalizePhoneDigits(phone: string): string {
  return phone.replace(/[^\d]/g, '');
}

export function validateAddressForm(values: AddressFormValues): AddressFieldErrors {
  const errors: AddressFieldErrors = {};
  if (!values.fullName.trim() || values.fullName.trim().length < 2) {
    errors.fullName = 'Enter a valid full name (at least 2 characters)';
  }
  const phoneDigits = normalizePhoneDigits(values.phone);
  if (phoneDigits.length < 10 || phoneDigits.length > 13) {
    errors.phone = 'Enter a valid 10-digit mobile number';
  }
  if (!values.addressLine.trim() || values.addressLine.trim().length < 5) {
    errors.addressLine = 'Enter complete street address / factory building';
  }
  const pinDigits = values.pincode.trim();
  if (!/^\d{6}$/.test(pinDigits)) {
    errors.pincode = 'Enter a valid 6-digit pincode';
  }
  if (!values.city.trim() || values.city.trim().length < 2) {
    errors.city = 'Enter city name';
  }
  if (!values.district.trim() || values.district.trim().length < 2) {
    errors.district = 'Enter district name';
  }
  if (!values.state.trim() || values.state.trim().length < 2) {
    errors.state = 'Enter state name';
  }
  return errors;
}

function addressFingerprint(values: Pick<BuyerDeliveryAddress, 'addressLine' | 'pincode' | 'phone'>) {
  const street = values.addressLine.trim().toLowerCase().replace(/\s+/g, ' ');
  const pin = values.pincode.trim();
  const phoneTail = normalizePhoneDigits(values.phone).slice(-10);
  return `${street}|${pin}|${phoneTail}`;
}

export async function saveBuyerAddress(
  values: AddressFormValues,
  editId?: string,
): Promise<BuyerDeliveryAddress> {
  const { scopeKey } = await resolveAddressScope();
  const existing = await readAddressList(scopeKey);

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
    item => item.id !== editId && addressFingerprint(item) === nextFp,
  );
  if (duplicate) {
    throw new Error('This delivery address is already saved.');
  }

  let saved: BuyerDeliveryAddress;
  let nextList: BuyerDeliveryAddress[];

  if (editId && existing.some(item => item.id === editId)) {
    saved = {
      ...normalized,
      id: editId,
      updatedAt: new Date().toISOString(),
    };
    nextList = existing.map(item => {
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
      ? existing.map(item => ({ ...item, isDefault: false }))
      : existing;
    nextList = [saved, ...clearedDefaults];
  }

  // Ensure at least one address remains default
  if (nextList.length > 0 && !nextList.some(item => item.isDefault)) {
    nextList[0] = { ...nextList[0], isDefault: true };
  }

  await writeAddressList(scopeKey, nextList);
  await setSelectedAddressId(saved.id);
  return saved;
}

export async function removeBuyerAddress(addressId: string): Promise<BuyerDeliveryAddress[]> {
  const { scopeKey } = await resolveAddressScope();
  const existing = await readAddressList(scopeKey);
  const next = existing.filter(item => item.id !== addressId);
  if (next.length > 0 && !next.some(item => item.isDefault)) {
    next[0] = { ...next[0], isDefault: true };
  }
  await writeAddressList(scopeKey, next);
  const selected = await AsyncStorage.getItem(`${SELECTED_ADDRESS_PREFIX}${scopeKey}`);
  if (selected === addressId) {
    const fallback = next.find(item => item.isDefault) || next[0];
    await setSelectedAddressId(fallback?.id || '');
  }
  return next;
}

export async function markDefaultBuyerAddress(addressId: string): Promise<BuyerDeliveryAddress[]> {
  const { scopeKey } = await resolveAddressScope();
  const existing = await readAddressList(scopeKey);
  const next = existing.map(item => ({
    ...item,
    isDefault: item.id === addressId,
  }));
  await writeAddressList(scopeKey, next);
  return next;
}

export async function getAddressById(addressId: string): Promise<BuyerDeliveryAddress | null> {
  const { scopeKey } = await resolveAddressScope();
  const existing = await readAddressList(scopeKey);
  return existing.find(item => item.id === addressId) || null;
}

export async function mergeGuestAddressesIntoAccount(): Promise<void> {
  const { scopeKey, isGuest } = await resolveAddressScope();
  if (isGuest || !scopeKey || scopeKey === 'guest') return;
  const guestAddresses = await readAddressList('guest');
  if (!guestAddresses.length) return;
  const orgAddresses = await readAddressList(scopeKey);
  const known = new Set(orgAddresses.map(addressFingerprint));
  const merged = [...orgAddresses];
  for (const addr of guestAddresses) {
    const fp = addressFingerprint(addr);
    if (!known.has(fp)) {
      known.add(fp);
      merged.push({
        ...addr,
        isDefault: merged.length === 0 ? true : addr.isDefault && !merged.some(m => m.isDefault),
      });
    }
  }
  await writeAddressList(scopeKey, merged);
  await writeAddressList('guest', []);
}

export function formatFullAddress(address: BuyerDeliveryAddress): string {
  const parts = [
    address.addressLine,
    address.locality,
    address.city,
    address.district && address.district.toLowerCase() !== address.city.toLowerCase()
      ? address.district
      : '',
    address.state,
  ].filter(Boolean);
  return `${parts.join(', ')}${address.pincode ? ` - ${address.pincode}` : ''}`;
}
