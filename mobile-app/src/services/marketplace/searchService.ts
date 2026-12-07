import AsyncStorage from '@react-native-async-storage/async-storage';
import { STORAGE_KEYS } from '@/constants';
import { apiGet, apiPost } from '@/services/api';
import type { ImageSearchResponse, SearchSuggestionsResponse } from '@/types';

const DEFAULT_RECENT_SEARCHES = ['Hoodies', 'Cotton Fabric', 'Zipper', 'T-Shirts', 'Denim'];
const MAX_RECENT_ITEMS = 10;

export async function fetchBuyerSearchSuggestions(
  q: string,
  limit = 8,
): Promise<SearchSuggestionsResponse> {
  return apiGet<SearchSuggestionsResponse>(
    `/products/search-suggestions?q=${encodeURIComponent(q)}&limit=${limit}`,
  );
}

export async function submitProductImageSearch(payload: {
  imageBase64: string;
  mimeType?: string;
  fileName?: string;
  source: 'GALLERY' | 'CAMERA';
  hint?: string;
}): Promise<ImageSearchResponse> {
  return apiPost<ImageSearchResponse>('/products/image-search', payload, 45000);
}

export async function loadRecentBuyerSearches(): Promise<string[]> {
  try {
    const initialized = await AsyncStorage.getItem(STORAGE_KEYS.RECENT_SEARCHES_INIT);
    const raw = await AsyncStorage.getItem(STORAGE_KEYS.RECENT_SEARCHES);
    if (!initialized) {
      await AsyncStorage.setItem(STORAGE_KEYS.RECENT_SEARCHES_INIT, '1');
      await AsyncStorage.setItem(
        STORAGE_KEYS.RECENT_SEARCHES,
        JSON.stringify(DEFAULT_RECENT_SEARCHES),
      );
      return DEFAULT_RECENT_SEARCHES;
    }
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
      : [];
  } catch {
    return [];
  }
}

export async function persistRecentBuyerSearch(term: string): Promise<string[]> {
  const clean = term.trim();
  const current = await loadRecentBuyerSearches();
  if (!clean) return current;
  const next = [
    clean,
    ...current.filter((item) => item.toLowerCase() !== clean.toLowerCase()),
  ].slice(0, MAX_RECENT_ITEMS);
  try {
    await AsyncStorage.setItem(STORAGE_KEYS.RECENT_SEARCHES_INIT, '1');
    await AsyncStorage.setItem(STORAGE_KEYS.RECENT_SEARCHES, JSON.stringify(next));
  } catch {}
  return next;
}

export async function clearRecentBuyerSearches(): Promise<string[]> {
  try {
    await AsyncStorage.setItem(STORAGE_KEYS.RECENT_SEARCHES_INIT, '1');
    await AsyncStorage.setItem(STORAGE_KEYS.RECENT_SEARCHES, '[]');
  } catch {}
  return [];
}
