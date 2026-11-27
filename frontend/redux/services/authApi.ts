import {
  createApi,
  fetchBaseQuery,
  type BaseQueryApi,
  type BaseQueryFn,
  type FetchArgs,
  type FetchBaseQueryError,
} from "@reduxjs/toolkit/query/react";

import type { AuthSession } from "@/data/auth/auth";
import type {
  MessageResponse,
  MfaSetupResponse,
  RecoveryCodesResponse,
} from "@/types/auth";
import {
  clearCredentials,
  setCredentials,
  setMfaEnabled,
  setMfaToken,
} from "@/redux/features/auth/authSlice";

type LoginRequest = {
  email: string;
  password: string;
  rememberDevice: boolean;
};

type SessionResponse = {
  accessToken: string;
  accessTokenExpiresAt: string;
  session: AuthSession;
};

type LoginResponse =
  | ({ mfaRequired: false } & SessionResponse)
  | { mfaRequired: true; mfaToken: string };

/** Second sign-in step: send `code` (6 digits) or `recoveryCode`. */
type LoginMfaRequest = {
  mfaToken: string;
  code?: string;
  recoveryCode?: string;
};

type SetupStatusResponse = {
  ownerExists: boolean;
};

type RegisterOwnerRequest = {
  firstName: string;
  lastName: string;
  businessName: string;
  phone: string;
  email: string;
  password: string;
};

/** Only the part of the Redux state this file reads (avoids importing the store here). */
type StateWithToken = { auth: { accessToken: string | null } };

/*
 * 1. rawBaseQuery: every request goes to NEXT_PUBLIC_API_URL, sends cookies
 *    (the refresh cookie) and adds "Authorization: Bearer <accessToken>".
 */
const rawBaseQuery = fetchBaseQuery({
  baseUrl: process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000/api",
  credentials: "include",
  prepareHeaders: (headers, { getState }) => {
    const token = (getState() as StateWithToken).auth.accessToken;
    if (token) headers.set("Authorization", `Bearer ${token}`);
    return headers;
  },
});

type RawResult = Awaited<ReturnType<typeof rawBaseQuery>>;

/*
 * 2. refreshSession: asks POST /auth/refresh for a new access token.
 *    Only one refresh runs at a time: if two requests need it together,
 *    both wait for the same answer (the backend rotates the cookie each time).
 *    Success → save the new token in Redux. Failure → signed out.
 */
let refreshRequest: Promise<RawResult> | null = null;

function refreshSession(api: BaseQueryApi, extraOptions: object) {
  if (!refreshRequest) {
    refreshRequest = Promise.resolve(
      rawBaseQuery({ url: "/auth/refresh", method: "POST" }, api, extraOptions)
    )
      .then((result) => {
        if (result.data) {
          api.dispatch(setCredentials(result.data as SessionResponse));
        } else {
          api.dispatch(clearCredentials());
        }
        return result;
      })
      .finally(() => {
        refreshRequest = null;
      });
  }

  return refreshRequest;
}

/*
 * 3. baseQueryWithReauth: if a signed-in request gets 401 (access token expired),
 *    refresh once and repeat the request with the new token.
 */
const baseQueryWithReauth: BaseQueryFn<
  string | FetchArgs,
  unknown,
  FetchBaseQueryError
> = async (args, api, extraOptions) => {
  let result = await rawBaseQuery(args, api, extraOptions);
  const hadToken = Boolean((api.getState() as StateWithToken).auth.accessToken);

  if (result.error?.status === 401 && hadToken) {
    const refreshed = await refreshSession(api, extraOptions);
    if (refreshed.data) result = await rawBaseQuery(args, api, extraOptions);
  }

  return result;
};

export const authApi = createApi({
  reducerPath: "authApi",
  baseQuery: baseQueryWithReauth,

  endpoints: (builder) => ({
    // POST /auth/login — correct password: session + refresh cookie, or "MFA code needed".
    login: builder.mutation<LoginResponse, LoginRequest>({
      query: (credentials) => ({
        url: "/auth/login",
        method: "POST",
        body: credentials,
      }),
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          if (data.mfaRequired) dispatch(setMfaToken(data.mfaToken));
          else dispatch(setCredentials(data));
        } catch {
          // The sign-in page shows the error message.
        }
      },
    }),

    // POST /auth/login/mfa — second step with the 6-digit code or a recovery code.
    loginMfa: builder.mutation<SessionResponse, LoginMfaRequest>({
      query: (body) => ({
        url: "/auth/login/mfa",
        method: "POST",
        body,
      }),
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          dispatch(setCredentials(data));
        } catch {
          // The MFA page shows the error message.
        }
      },
    }),

    // POST /auth/refresh — new access token from the refresh cookie (see refreshSession above).
    refresh: builder.mutation<SessionResponse, void>({
      queryFn: async (_arg, api, extraOptions) => {
        const result = await refreshSession(api, extraOptions);
        return result.error
          ? { error: result.error }
          : { data: result.data as SessionResponse };
      },
    }),

    // POST /auth/logout — ends this device's session and removes the refresh cookie.
    logout: builder.mutation<MessageResponse, void>({
      query: () => ({
        url: "/auth/logout",
        method: "POST",
      }),
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        try {
          await queryFulfilled;
          dispatch(clearCredentials());
        } catch {
          // Stay signed in so the user can try again.
        }
      },
    }),

    // POST /auth/forgot-password — always the same answer, whether or not the email exists.
    forgotPassword: builder.mutation<MessageResponse, { email: string }>({
      query: (body) => ({
        url: "/auth/forgot-password",
        method: "POST",
        body,
      }),
    }),

    // POST /auth/reset-password — token from the emailed link + the new password.
    resetPassword: builder.mutation<MessageResponse, { token: string; password: string }>({
      query: (body) => ({
        url: "/auth/reset-password",
        method: "POST",
        body,
      }),
    }),

    // ─── MFA (signed-in user, needs the access token) ──────────────────────

    // POST /auth/mfa/setup — step 1: new secret + otpauthUrl for the QR code.
    startMfaSetup: builder.mutation<MfaSetupResponse, void>({
      query: () => ({
        url: "/auth/mfa/setup",
        method: "POST",
      }),
    }),

    // POST /auth/mfa/enable — step 2: first 6-digit code turns MFA on, returns recovery codes.
    enableMfa: builder.mutation<RecoveryCodesResponse, { code: string }>({
      query: (body) => ({
        url: "/auth/mfa/enable",
        method: "POST",
        body,
      }),
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        try {
          await queryFulfilled;
          // MFA is on: the dashboard opens normally from now on.
          dispatch(setMfaEnabled(true));
        } catch {
          // The Set up MFA page shows the error message.
        }
      },
    }),

    // POST /auth/mfa/disable — needs the password and a current 6-digit code.
    disableMfa: builder.mutation<MessageResponse, { password: string; code: string }>({
      query: (body) => ({
        url: "/auth/mfa/disable",
        method: "POST",
        body,
      }),
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        try {
          await queryFulfilled;
          // MFA is required for every role: the user must set it up again (e.g. on a new phone).
          dispatch(setMfaEnabled(false));
        } catch {
          // The screen shows the error message.
        }
      },
    }),

    // POST /auth/mfa/recovery-codes — new set of recovery codes; the old ones stop working.
    regenerateRecoveryCodes: builder.mutation<RecoveryCodesResponse, { code: string }>({
      query: (body) => ({
        url: "/auth/mfa/recovery-codes",
        method: "POST",
        body,
      }),
    }),

    // GET /auth/setup-status — does the shop already have its owner account?
    setupStatus: builder.query<SetupStatusResponse, void>({
      query: () => "/auth/setup-status",
    }),

    // POST /auth/register-owner — first-time signup (creates the owner + shop name).
    registerOwner: builder.mutation<MessageResponse, RegisterOwnerRequest>({
      query: (body) => ({
        url: "/auth/register-owner",
        method: "POST",
        body,
      }),
    }),

    // POST /auth/verify-email — the token comes from the link in the email.
    verifyEmail: builder.mutation<MessageResponse, { token: string }>({
      query: (body) => ({
        url: "/auth/verify-email",
        method: "POST",
        body,
      }),
    }),

    // POST /auth/resend-verification — sends a new verification link.
    resendVerification: builder.mutation<MessageResponse, { email: string }>({
      query: (body) => ({
        url: "/auth/resend-verification",
        method: "POST",
        body,
      }),
    }),
  }),
});

export const {
  useLoginMutation,
  useLoginMfaMutation,
  useRefreshMutation,
  useLogoutMutation,
  useForgotPasswordMutation,
  useResetPasswordMutation,
  useStartMfaSetupMutation,
  useEnableMfaMutation,
  useDisableMfaMutation,
  useRegenerateRecoveryCodesMutation,
  useSetupStatusQuery,
  useRegisterOwnerMutation,
  useVerifyEmailMutation,
  useResendVerificationMutation,
} = authApi;