import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { STORAGE_KEYS } from '@/constants';
import { apiDelete, apiGet, apiPut } from '@/services/api';

const GUEST_WISHLIST_KEY = 'sg_guest_product_wishlist';

async function readGuestIds(): Promise<string[]> {
  try {
    const raw = await AsyncStorage.getItem(GUEST_WISHLIST_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? [...new Set(parsed.filter((id): id is string => typeof id === 'string' && id.length > 0))] : [];
  } catch {
    return [];
  }
}

async function writeGuestIds(ids: string[]) {
  const unique = [...new Set(ids)];
  if (unique.length) await AsyncStorage.setItem(GUEST_WISHLIST_KEY, JSON.stringify(unique));
  else await AsyncStorage.removeItem(GUEST_WISHLIST_KEY);
  return unique;
}

export async function isWishlistAuthenticated() {
  const token = await SecureStore.getItemAsync(STORAGE_KEYS.TOKEN).catch(() => null);
  return Boolean(token);
}

export async function getWishlistIds(forceGuest = false): Promise<string[]> {
  if (!forceGuest && await isWishlistAuthenticated()) {
    const result = await apiGet<{ items?: string[] }>('/product-favorites');
    return Array.isArray(result?.items) ? [...new Set(result.items)] : [];
  }
  return readGuestIds();
}

export async function toggleWishlistProduct(productId: string, currentlySaved: boolean, forceGuest = false): Promise<string[]> {
  if (!forceGuest && await isWishlistAuthenticated()) {
    if (currentlySaved) await apiDelete(`/product-favorites/${encodeURIComponent(productId)}`);
    else await apiPut(`/product-favorites/${encodeURIComponent(productId)}`, {});
    return getWishlistIds();
  }

  const current = await readGuestIds();
  const next = currentlySaved
    ? current.filter(id => id !== productId)
    : [...current, productId];
  return writeGuestIds(next);
}

export async function removeWishlistProduct(productId: string, forceGuest = false): Promise<string[]> {
  if (!forceGuest && await isWishlistAuthenticated()) {
    await apiDelete(`/product-favorites/${encodeURIComponent(productId)}`);
    return getWishlistIds();
  }
  return writeGuestIds((await readGuestIds()).filter(id => id !== productId));
}

/** Merge anonymous device saves into the signed-in account after authentication. */
export async function mergeGuestWishlistIntoAccount(): Promise<void> {
  const guestIds = await readGuestIds();
  if (!guestIds.length || !(await isWishlistAuthenticated())) return;

  const existing = new Set(await getWishlistIds());
  const remaining: string[] = [];
  for (const id of guestIds) {
    if (existing.has(id)) continue;
    try {
      await apiPut(`/product-favorites/${encodeURIComponent(id)}`, {});
    } catch {
      remaining.push(id);
    }
  }
  await writeGuestIds(remaining);
}
