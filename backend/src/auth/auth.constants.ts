/** All Module 1 security settings in one place. */
export const AUTH = {
  /** Access token lifetime. The frontend refreshes it silently with the refresh cookie. */
  accessTokenSeconds: 15 * 60,
  /** Session length when "Remember this device" is off / on (same as the frontend demo). */
  sessionHours: 8,
  rememberDays: 30,
  /** After rotation, the old refresh token still works this long (two tabs refreshing at once). */
  refreshGraceSeconds: 30,

  refreshCookie: 'agri_refresh',
  /** The refresh cookie is only sent to the auth routes, never to the rest of the API. */
  refreshCookiePath: '/api/auth',

  /** Account protection: this many wrong passwords/codes in a row locks the account. */
  maxFailedLogins: 5,
  lockMinutes: 15,

  verifyEmailHours: 24,
  resetPasswordMinutes: 30,
  /** How long a staff invitation link stays valid (Module 2). */
  inviteHours: 48,

  /** Time to type the MFA code after a correct password. */
  mfaTokenSeconds: 5 * 60,
  recoveryCodeCount: 10,
  /**
   * MFA is required for every account (every role). A user without MFA can sign in,
   * but until MFA is set up the API only allows the routes marked @AllowWithoutMfa()
   * (see AccessTokenGuard), so the frontend sends them to the Set up MFA page.
   */
} as const;

/** Stricter rate limits for routes attackers try to brute-force (per IP address). */
export const STRICT_THROTTLE = { default: { limit: 5, ttl: 60_000 } };
export const EMAIL_THROTTLE = { default: { limit: 3, ttl: 60_000 } };