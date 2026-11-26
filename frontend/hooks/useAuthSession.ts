import { useCallback, useMemo, useSyncExternalStore } from "react";

import {
  authProvider,
  getAuthSnapshot,
  getStoredSession,
  parseSession,
  subscribeSession,
  type AuthStatus,
} from "@/data/auth/auth";
import { hasPermission, type Permission } from "@/data/auth/permissions";
import type { AuthContextValue } from "@/types/auth";

/**
 * The authentication contract (see types/auth.ts): current user, status,
 * permission check, and sign-in / sign-out. Every screen uses this hook.
 * "loading" during server render / hydration, then "signed-in" or "signed-out".
 */
export function useAuthSession(): AuthContextValue {
  const snapshot = useSyncExternalStore(
    subscribeSession,
    getAuthSnapshot,
    () => undefined
  );

  const session = useMemo(
    () => (snapshot === undefined ? null : parseSession(getStoredSession())),
    [snapshot]
  );

  const status: AuthStatus =
    snapshot === undefined ? "loading" : session ? "signed-in" : "signed-out";

  const can = useCallback(
    (permission: Permission) =>
      session ? hasPermission(session.role, permission) : false,
    [session]
  );

  return { status, session, can, signIn: authProvider.signIn, signOut: authProvider.signOut };
}