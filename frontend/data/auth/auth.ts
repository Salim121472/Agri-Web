import { loadStaffUsers, type StaffRole } from "@/data/users/users";
import type { AuthProvider } from "@/types/auth";

/*
 * Demo authentication (Modules 1 & 2).
 * Frontend only: the session is kept in browser storage so sign-in, sign-out,
 * protected pages and staff session controls can be tested now. When the
 * NestJS API is ready, replace demoSignIn/signOut/revokeUserSessions with API
 * calls (JWT access token + refresh session in an httpOnly cookie).
 * Passwords are never stored here.
 */

export { getInitials } from "@/data/users/users";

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

export type SignInResult =
  | { ok: true; session: AuthSession }
  | { ok: false; error: string };

/** Per-staff security record: last sign-in and the time all their sessions were ended. */
export type StaffSecurity = {
  lastSignInAt?: string;
  revokedAt?: string;
};

/** Demo password for every active staff account. Removed when the API is connected. */
export const DEMO_PASSWORD = "demo1234";

const SESSION_KEY = "agribusiness-demo-session-v1";
const SECURITY_KEY = "agribusiness-demo-staff-security-v1";
const SESSION_EVENT = "agribusiness-session-updated";

const SESSION_HOURS = 8;
const REMEMBER_DAYS = 30;

function notify() {
  window.dispatchEvent(new Event(SESSION_EVENT));
}

function loadSecurity(): Record<string, StaffSecurity> {
  try {
    const stored = localStorage.getItem(SECURITY_KEY);
    return stored ? (JSON.parse(stored) as Record<string, StaffSecurity>) : {};
  } catch {
    return {};
  }
}

function updateSecurity(userId: string, change: StaffSecurity) {
  const all = loadSecurity();
  all[userId] = { ...all[userId], ...change };
  localStorage.setItem(SECURITY_KEY, JSON.stringify(all));
}

export function getStaffSecurity(userId: string): StaffSecurity {
  return loadSecurity()[userId] ?? {};
}

/** Raw stored session. */
export function getStoredSession(): string | null {
  return localStorage.getItem(SESSION_KEY) ?? sessionStorage.getItem(SESSION_KEY);
}

/**
 * Snapshot for React: changes when the session OR the security records change,
 * so a forced sign-out is picked up immediately, even in another tab.
 */
export function getAuthSnapshot(): string {
  return `${getStoredSession() ?? ""}|${localStorage.getItem(SECURITY_KEY) ?? ""}`;
}

export function parseSession(raw: string | null): AuthSession | null {
  if (!raw) return null;

  try {
    const session = JSON.parse(raw) as AuthSession;
    const signedIn = new Date(session.signedInAt).getTime();

    if (new Date(session.expiresAt).getTime() <= Date.now()) return null;

    // Ended by the Owner (force sign-out, role change or deactivation).
    const { revokedAt } = getStaffSecurity(session.userId);
    if (revokedAt && new Date(revokedAt).getTime() >= signedIn) return null;

    return session;
  } catch {
    return null;
  }
}

export function subscribeSession(callback: () => void) {
  window.addEventListener(SESSION_EVENT, callback);
  window.addEventListener("storage", callback);

  return () => {
    window.removeEventListener(SESSION_EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}

export function demoSignIn(
  email: string,
  password: string,
  rememberDevice: boolean
): SignInResult {
  const user = loadStaffUsers().find(
    (item) => item.email.toLowerCase() === email.trim().toLowerCase()
  );

  // Same message for wrong email or wrong password, so accounts cannot be guessed.
  if (!user || password !== DEMO_PASSWORD) {
    return { ok: false, error: "Incorrect email or password." };
  }

  if (user.status !== "Active") {
    return {
      ok: false,
      error: "This account is disabled. Please contact the shop owner.",
    };
  }

  const now = new Date();
  const expires = new Date(now);

  if (rememberDevice) {
    expires.setDate(expires.getDate() + REMEMBER_DAYS);
  } else {
    expires.setHours(expires.getHours() + SESSION_HOURS);
  }

  const session: AuthSession = {
    userId: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    signedInAt: now.toISOString(),
    expiresAt: expires.toISOString(),
    rememberDevice,
  };

  // Remembered device: survives closing the browser. Otherwise: this browser session only.
  const target = rememberDevice ? localStorage : sessionStorage;
  localStorage.removeItem(SESSION_KEY);
  sessionStorage.removeItem(SESSION_KEY);
  target.setItem(SESSION_KEY, JSON.stringify(session));
  updateSecurity(user.id, { lastSignInAt: now.toISOString() });
  notify();

  return { ok: true, session };
}

export async function signOut() {
  localStorage.removeItem(SESSION_KEY);
  sessionStorage.removeItem(SESSION_KEY);
  notify();
}

/**
 * The one place screens get sign-in / sign-out from (through useAuthSession()).
 * Replace these two functions with the NestJS API calls when the backend is ready.
 */
export const authProvider: AuthProvider = {
  signIn: async ({ email, password, rememberDevice }) => demoSignIn(email, password, rememberDevice),
  signOut,
};

/** Ends every session of a staff member. They must sign in again. */
export function revokeUserSessions(userId: string) {
  updateSecurity(userId, { revokedAt: new Date().toISOString() });
  notify();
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