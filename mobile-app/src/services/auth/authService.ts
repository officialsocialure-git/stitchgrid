import { DeviceEventEmitter } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { STORAGE_KEYS } from '@/constants';
import type { AuthResponse, Membership, SignupPayload } from '@/types';
import { apiPost, clearApiCache } from '@/services/api';
import { connectRealtime } from '@/services/realtime';
import { mergeGuestWishlistIntoAccount } from '@/services/wishlist/wishlistService';
import { mergeGuestCartIntoAccount } from '@/services/marketplace/cartService';
import { mergeGuestAddressesIntoAccount } from '@/services/marketplace/addressService';

export type { AuthResponse, Membership, SignupPayload };

async function persistSession(result: AuthResponse) {
  if (!result?.accessToken) throw new Error('The server did not return an access token. Please try again.');
  await Promise.all([
    SecureStore.setItemAsync(STORAGE_KEYS.TOKEN, result.accessToken),
    SecureStore.setItemAsync(STORAGE_KEYS.USER, JSON.stringify(result.user)),
    result.activeMembership
      ? SecureStore.setItemAsync(STORAGE_KEYS.MEMBERSHIP, JSON.stringify(result.activeMembership))
      : SecureStore.deleteItemAsync(STORAGE_KEYS.MEMBERSHIP),
  ]);
  clearApiCache();
  connectRealtime(result.accessToken);
  DeviceEventEmitter.emit('stitchgrid:session-updated');
  await mergeGuestWishlistIntoAccount().catch(() => {
    // Keep any unsynced guest items locally; they can be merged on the next successful sign-in.
  });
  await mergeGuestCartIntoAccount().catch(() => {
    // Keep guest cart rows locally if the cart cannot be synchronized yet.
  });
  await mergeGuestAddressesIntoAccount().catch(() => {
    // Preserve guest delivery addresses locally if merging fails.
  });
  return result;
}

export async function login(identifier: string, password: string) {
  // Render Free services can take close to a minute to wake from idle.
  // Keep the login request alive long enough for the cold start + DB query.
  const result = await apiPost<AuthResponse>('/auth/login', { identifier, password }, 120000);
  return persistSession(result);
}

export async function googleLogin(credential: string) {
  const result = await apiPost<AuthResponse>('/auth/google', { credential });
  return persistSession(result);
}

export async function completeGoogleOnboarding(payload: {
  organizationName: string;
  accountType: 'BUYER' | 'SUPPLIER';
  city?: string;
  taxId?: string;
  description?: string;
  categories?: string[];
  businessType?: string;
}) {
  const result = await apiPost<{ accessToken: string; activeMembership: Membership }>(
    '/auth/google/onboarding',
    payload,
  );
  if (!result?.accessToken || !result.activeMembership) {
    throw new Error('The server did not complete organization setup. Please try again.');
  }
  await SecureStore.setItemAsync(STORAGE_KEYS.TOKEN, result.accessToken);
  await SecureStore.setItemAsync(STORAGE_KEYS.MEMBERSHIP, JSON.stringify(result.activeMembership));
  clearApiCache();
  connectRealtime(result.accessToken);
  DeviceEventEmitter.emit('stitchgrid:session-updated');
  await mergeGuestWishlistIntoAccount().catch(() => {
    // Keep any unsynced guest items locally; they can be merged on the next successful sign-in.
  });
  await mergeGuestCartIntoAccount().catch(() => {
    // Keep guest cart rows locally if the cart cannot be synchronized yet.
  });
  await mergeGuestAddressesIntoAccount().catch(() => {
    // Preserve guest delivery addresses locally if merging fails.
  });
  return result;
}

export async function signup(payload: SignupPayload) {
  const result = await apiPost<AuthResponse>('/auth/signup', payload, 120000);
  return persistSession(result);
}

export async function requestPasswordReset(identifier: string) {
  return apiPost<{ message: string }>('/auth/forgot-password', { identifier });
}

export async function saveRememberedIdentifier(identifier: string | null) {
  if (identifier) await SecureStore.setItemAsync(STORAGE_KEYS.REMEMBERED_IDENTIFIER, identifier);
  else await SecureStore.deleteItemAsync(STORAGE_KEYS.REMEMBERED_IDENTIFIER);
}

export async function getRememberedIdentifier() {
  return SecureStore.getItemAsync(STORAGE_KEYS.REMEMBERED_IDENTIFIER);
}

export async function saveRememberMePreference(enabled: boolean) {
  await SecureStore.setItemAsync(STORAGE_KEYS.REMEMBER_ME, enabled ? 'true' : 'false');
}

export async function getRememberMePreference() {
  const value = await SecureStore.getItemAsync(STORAGE_KEYS.REMEMBER_ME);
  return value === null ? true : value === 'true';
}
