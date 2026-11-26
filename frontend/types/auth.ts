import type { AuthSession, AuthStatus, SignInResult } from "@/data/auth/auth";
import type { Permission } from "@/data/auth/permissions";

/*
 * Authentication contract (Module 1).
 * Every screen talks to auth only through this shape (via useAuthSession()).
 * It is backed by the NestJS API (redux/services/authApi.ts) and the Redux auth slice.
 */

export type SignInInput = {
  email: string;
  password: string;
  /** Keep the session after the browser closes (30 days) instead of ending it (8 hours). */
  rememberDevice: boolean;
};

/** Simple { message } answer the API sends for actions like forgot password. */
export type MessageResponse = {
  message: string;
};

/** POST /auth/mfa/setup — secret for the authenticator app; otpauthUrl is shown as a QR code. */
export type MfaSetupResponse = {
  secret: string;
  otpauthUrl: string;
};

/** POST /auth/mfa/enable and /auth/mfa/recovery-codes — shown to the user only once. */
export type RecoveryCodesResponse = {
  recoveryCodes: string[];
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
  /** "loading" until the API has answered the first refresh, then "signed-in" or "signed-out". */
  status: AuthStatus;
  /** The signed-in staff member, or null. */
  session: AuthSession | null;
  /** Whether the signed-in role has a permission (Module 2). */
  can: (permission: Permission) => boolean;
};