import type { AuthSession, AuthStatus, SignInResult } from "@/data/auth/auth";
import type { Permission } from "@/data/auth/permissions";

/*
 * Authentication contract (Module 1).
 * Every screen talks to auth only through this shape (via useAuthSession()).
 * Today it is backed by the demo session in data/auth/auth.ts; when the
 * NestJS API is ready, only `authProvider` there changes — screens stay the same.
 */

export type SignInInput = {
  email: string;
  password: string;
  /** Keep the session after the browser closes (30 days) instead of ending it (8 hours). */
  rememberDevice: boolean;
};

/** The actions a backend must provide. */
export type AuthProvider = {
  /** Checks the credentials and starts a session. Never reveals whether the email exists. */
  signIn: (input: SignInInput) => Promise<SignInResult>;
  /** Ends the current session on this device. */
  signOut: () => Promise<void>;
};

/** What useAuthSession() returns to every screen. */
export type AuthContextValue = AuthProvider & {
  /** "loading" until the browser has read the session, then "signed-in" or "signed-out". */
  status: AuthStatus;
  /** The signed-in staff member, or null. */
  session: AuthSession | null;
  /** Whether the signed-in role has a permission (Module 2). */
  can: (permission: Permission) => boolean;
};