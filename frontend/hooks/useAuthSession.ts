import { useCallback } from "react";

import type { SignInResult } from "@/data/auth/auth";
import { hasPermission, type Permission } from "@/data/auth/permissions";
import { getApiErrorMessage } from "@/lib/api/getApiErrorMessage";
import { useAppDispatch, useAppSelector } from "@/redux/hooks";
import { authApi } from "@/redux/services/authApi";
import type { AuthContextValue, SignInInput } from "@/types/auth";

/**
 * The authentication contract (see types/auth.ts): current user, status,
 * permission check, and sign-in / sign-out. Every screen uses this hook.
 * The session comes from Redux, filled by the API (login, MFA login, refresh).
 * "loading" until the first refresh answers, then "signed-in" or "signed-out".
 */
export function useAuthSession(): AuthContextValue {
  const dispatch = useAppDispatch();
  const session = useAppSelector((state) => state.auth.session);
  const status = useAppSelector((state) => state.auth.status);

  const can = useCallback(
    (permission: Permission) =>
      session ? hasPermission(session.role, permission) : false,
    [session]
  );

  /** POST /auth/login. The Redux session is saved in authApi.ts (onQueryStarted). */
  const signIn = useCallback(
    async (input: SignInInput): Promise<SignInResult> => {
      try {
        const result = await dispatch(authApi.endpoints.login.initiate(input)).unwrap();

        if (result.mfaRequired) {
          return { ok: true, mfaRequired: true, mfaToken: result.mfaToken };
        }
        return { ok: true, mfaRequired: false, session: result.session };
      } catch (error) {
        return { ok: false, error: getApiErrorMessage(error) };
      }
    },
    [dispatch]
  );

  /** POST /auth/logout. Throws if the server cannot be reached, so the screen can show an error. */
  const signOut = useCallback(async () => {
    await dispatch(authApi.endpoints.logout.initiate()).unwrap();
    // Forget every cached API answer from this user.
    dispatch(authApi.util.resetApiState());
  }, [dispatch]);

  return { status, session, can, signIn, signOut };
}