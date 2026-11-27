import type { StaffRole } from "@/data/users/users";

/*
 * Authentication types and helpers (Modules 1 & 2).
 * Sign-in, refresh and sign-out now go to the NestJS API (redux/services/authApi.ts).
 * The session lives in Redux (redux/features/auth/authSlice.ts), the access token in
 * memory only, and the refresh token in an httpOnly cookie the browser sends itself.
 */

export { getInitials } from "@/data/users/users";

/** The signed-in staff member, exactly as the API sends it in `session`. */
export type AuthSession = {
  userId: string;
  name: string;
  email: string;
  role: StaffRole;
  signedInAt: string;
  expiresAt: string;
  rememberDevice: boolean;
  /** false → MFA is not set up yet; it is required for every role, so the dashboard sends them to /setup-mfa. */
  mfaEnabled: boolean;
};

export type AuthStatus = "loading" | "signed-in" | "signed-out";

/** What signIn() returns to the sign-in page. */
export type SignInResult =
  | { ok: true; mfaRequired: false; session: AuthSession }
  | { ok: true; mfaRequired: true; mfaToken: string }
  | { ok: false; error: string };

/** Sign-in and session info of a staff member (GET /api/users/:id → security). */
export type StaffSecurity = {
  lastSignInAt?: string;
  /** Last time someone else (the Owner) ended all their sessions. */
  revokedAt?: string;
  mfaEnabled?: boolean;
};

/** Only allow redirects back into the dashboard (prevents open redirects and sign-out loops). */
export function getSafeRedirect(next: string | null) {
  if (
    !next ||
    !next.startsWith("/dashboard") ||
    next.includes("view=sign-out")
  ) {
    return "/dashboard";
  }

  return next;
}