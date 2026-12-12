import { DeviceEventEmitter } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { STORAGE_KEYS } from '@/constants';
import { apiGet, clearApiCache } from '@/services/api';
import { connectRealtime, disconnectRealtime } from '@/services/realtime';
import type { AuthUser, Membership } from '@/types';

type SessionProfile = AuthUser & {
  activeMembership?: Membership | null;
  memberships?: Membership[];
};

export type RestoredSession = {
  user: AuthUser;
  activeMembership: Membership | null;
  memberships: Membership[];
};

export async function restoreSession(): Promise<RestoredSession | null> {
  const token = await SecureStore.getItemAsync(STORAGE_KEYS.TOKEN);
  if (!token) return null;

  try {
    const profile = await apiGet<SessionProfile>('/auth/me');
    const activeMembership = profile.activeMembership || profile.memberships?.[0] || null;
    const user: AuthUser = {
      id: profile.id,
      fullName: profile.fullName,
      email: profile.email,
      phone: profile.phone,
    };
    await Promise.all([
      SecureStore.setItemAsync(STORAGE_KEYS.USER, JSON.stringify(user)),
      activeMembership
        ? SecureStore.setItemAsync(STORAGE_KEYS.MEMBERSHIP, JSON.stringify(activeMembership))
        : SecureStore.deleteItemAsync(STORAGE_KEYS.MEMBERSHIP),
    ]);
    connectRealtime(token);
    DeviceEventEmitter.emit('stitchgrid:session-updated');
    return { user, activeMembership, memberships: profile.memberships || [] };
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    const invalidSession = /401|unauthori[sz]ed|invalid token|invalid or expired access token|token expired|jwt expired|user not found|account is inactive|403/i.test(message);
    if (invalidSession) {
      await clearSession();
      return null;
    }

    // Preserve the saved session during temporary network/server outages.
    const [userRaw, membershipRaw] = await Promise.all([
      SecureStore.getItemAsync(STORAGE_KEYS.USER),
      SecureStore.getItemAsync(STORAGE_KEYS.MEMBERSHIP),
    ]);
    if (!userRaw || !membershipRaw) throw error;
    const user = JSON.parse(userRaw) as AuthUser;
    const activeMembership = JSON.parse(membershipRaw) as Membership;
    connectRealtime(token);
    return { user, activeMembership, memberships: [activeMembership] };
  }
}

export async function clearSession() {
  disconnectRealtime();
  clearApiCache();
  await Promise.all([
    SecureStore.deleteItemAsync(STORAGE_KEYS.TOKEN),
    SecureStore.deleteItemAsync(STORAGE_KEYS.USER),
    SecureStore.deleteItemAsync(STORAGE_KEYS.MEMBERSHIP),
  ]);
  DeviceEventEmitter.emit('stitchgrid:session-updated');
}
