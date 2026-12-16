"use client";

import { useEffect, useState, useCallback } from "react";
import { User, Membership, Role } from "@/types";
import { authService } from "@/services/auth.service";

const AUTH_CACHE_TTL_MS = 30000;

type SharedAuthSnapshot = {
  user: User | null;
  membership: Membership | null;
  memberships: Membership[];
  fetchedAt: number;
  token: string;
};

let sharedSnapshot: SharedAuthSnapshot | null = null;
let inflightMePromise: Promise<SharedAuthSnapshot | null> | null = null;
const authListeners = new Set<(snap: SharedAuthSnapshot | null) => void>();

function notifyAuthListeners(snap: SharedAuthSnapshot | null) {
  authListeners.forEach((fn) => {
    try {
      fn(snap);
    } catch {
      // ignore subscriber failure
    }
  });
}

function readCachedStorage(): { user: User | null; membership: Membership | null; token: string } {
  if (typeof window === "undefined") return { user: null, membership: null, token: "" };
  const token = localStorage.getItem("sg_token") || "";
  if (!token) return { user: null, membership: null, token: "" };
  let user: User | null = null;
  let membership: Membership | null = null;
  try {
    const rawUser = localStorage.getItem("sg_user");
    if (rawUser) user = JSON.parse(rawUser);
  } catch {
    // ignore
  }
  try {
    const rawMembership = localStorage.getItem("sg_membership");
    if (rawMembership) membership = JSON.parse(rawMembership);
  } catch {
    // ignore
  }
  return { user, membership, token };
}

if (typeof window !== "undefined") {
  window.addEventListener("sg_session_expired", () => {
    sharedSnapshot = null;
    inflightMePromise = null;
    notifyAuthListeners(null);
  });
  window.addEventListener("sg_workspace_changed", () => {
    if (sharedSnapshot) {
      sharedSnapshot = { ...sharedSnapshot, fetchedAt: 0 };
    }
  });
}

export function useAuth() {
  const [user, setUser] = useState<User | null>(null);
  const [membership, setMembership] = useState<Membership | null>(null);
  const [memberships, setMemberships] = useState<Membership[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    const onSnap = (snap: SharedAuthSnapshot | null) => {
      if (!snap) {
        setUser(null);
        setMembership(null);
        setMemberships([]);
        return;
      }
      setUser(snap.user);
      setMembership(snap.membership);
      setMemberships(snap.memberships);
    };
    authListeners.add(onSnap);

    const cached = readCachedStorage();
    if (cached.user) setUser(cached.user);
    if (cached.membership) setMembership(cached.membership);
    if (sharedSnapshot && sharedSnapshot.token === cached.token) {
      setMemberships(sharedSnapshot.memberships);
    }

    return () => {
      authListeners.delete(onSnap);
    };
  }, []);

  const refreshUser = useCallback(async (force = false) => {
    const token = typeof window !== "undefined" ? localStorage.getItem("sg_token") : null;
    if (!token) {
      sharedSnapshot = null;
      setLoading(false);
      setUser(null);
      setMembership(null);
      setMemberships([]);
      return;
    }

    if (
      !force &&
      sharedSnapshot &&
      sharedSnapshot.token === token &&
      Date.now() - sharedSnapshot.fetchedAt < AUTH_CACHE_TTL_MS
    ) {
      setUser(sharedSnapshot.user);
      setMembership(sharedSnapshot.membership);
      setMemberships(sharedSnapshot.memberships);
      setLoading(false);
      return;
    }

    try {
      if (!inflightMePromise || force) {
        inflightMePromise = (async () => {
          const data = await authService.me();
          const userData: User = {
            id: data.id,
            fullName: data.fullName,
            email: data.email,
            phone: data.phone,
            isActive: true,
            emailVerified: !!data.email,
            phoneVerified: !!data.phone,
          };
          const resolvedMembership =
            data.activeMembership ||
            (data.memberships && data.memberships.length > 0 ? data.memberships[0] : null);
          if (resolvedMembership) {
            localStorage.setItem("sg_membership", JSON.stringify(resolvedMembership));
          }
          localStorage.setItem("sg_user", JSON.stringify(userData));
          const snap: SharedAuthSnapshot = {
            user: userData,
            membership: resolvedMembership,
            memberships: data.memberships || [],
            fetchedAt: Date.now(),
            token,
          };
          sharedSnapshot = snap;
          notifyAuthListeners(snap);
          return snap;
        })().finally(() => {
          inflightMePromise = null;
        });
      }

      const snap = await inflightMePromise;
      if (snap) {
        setUser(snap.user);
        setMembership(snap.membership);
        setMemberships(snap.memberships);
      }
    } catch (err) {
      const isMobile =
        typeof window !== "undefined" && window.matchMedia("(max-width: 767px)").matches;
      const msg = err instanceof Error ? err.message : "";
      const isAuthRejection =
        !isMobile ||
        /401|403|unauthori[sz]ed|invalid.*token|token.*expired|jwt.*expired|user not found|account is inactive|authentication required/i.test(
          msg
        );
      if (isAuthRejection) {
        sharedSnapshot = null;
        authService.logout();
        setUser(null);
        setMembership(null);
        setMemberships([]);
        notifyAuthListeners(null);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshUser(false);
  }, [refreshUser]);

  const switchWorkspace = async (role: Role, orgId?: string) => {
    const targetOrgId =
      orgId ||
      membership?.organizationId ||
      (memberships.length > 0 ? memberships[0].organizationId : "");
    if (!targetOrgId) return;

    try {
      setLoading(true);
      const res = await authService.switchContext(targetOrgId, role);
      setMembership(res.activeMembership);
      sharedSnapshot = null;
      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent("sg_workspace_changed", { detail: res.activeMembership })
        );
      }
      await refreshUser(true);
    } catch (err) {
      console.error("Failed to switch workspace:", err);
      throw err;
    } finally {
      setLoading(false);
    }
  };

  return {
    user,
    membership,
    memberships,
    loading,
    isAuthenticated: !!user,
    refreshUser,
    switchWorkspace,
  };
}

