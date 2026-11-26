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
};

export type AuthStatus = "loading" | "signed-in" | "signed-out";

/** What signIn() returns to the sign-in page. */
export type SignInResult =
  | { ok: true; mfaRequired: false; session: AuthSession }
  | { ok: true; mfaRequired: true; mfaToken: string }
  | { ok: false; error: string };

/** Per-staff security record: last sign-in and the time all their sessions were ended. */
export type StaffSecurity = {
  lastSignInAt?: string;
  revokedAt?: string;
};

/*
 * Demo staff-security records, still used by the Users page until Module 2 is
 * connected to the API. They no longer affect real sign-in sessions.
 */
const SECURITY_KEY = "agribusiness-demo-staff-security-v1";

function loadSecurity(): Record<string, StaffSecurity> {
  try {
    const stored = localStorage.getItem(SECURITY_KEY);
    return stored ? (JSON.parse(stored) as Record<string, StaffSecurity>) : {};
  } catch {
    return {};
  }
}

export function getStaffSecurity(userId: string): StaffSecurity {
  return loadSecurity()[userId] ?? {};
}

export function revokeUserSessions(userId: string) {
  const all = loadSecurity();
  all[userId] = { ...all[userId], revokedAt: new Date().toISOString() };
  localStorage.setItem(SECURITY_KEY, JSON.stringify(all));
}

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