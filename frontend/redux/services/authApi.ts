import { createApi, fetchBaseQuery } from "@reduxjs/toolkit/query/react";
import type { AuthSession } from "@/data/auth/auth";

type LoginRequest = {
  email: string;
  password: string;
  rememberDevice: boolean;
};

type LoginResponse =
  | {
      mfaRequired: false;
      accessToken: string;
      accessTokenExpiresAt: string;
      session: AuthSession;
    }
  | {
      mfaRequired: true;
      mfaToken: string;
    };

type RefreshResponse = {
  accessToken: string;
  accessTokenExpiresAt: string;
  session: AuthSession;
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

type MessageResponse = {
  message: string;
};

export const authApi = createApi({
  reducerPath: "authApi",

  baseQuery: fetchBaseQuery({
    baseUrl:
      process.env.NEXT_PUBLIC_API_URL ||
      "http://localhost:4000/api",
    credentials: "include",
  }),

  endpoints: (builder) => ({
    login: builder.mutation<LoginResponse, LoginRequest>({
      query: (credentials) => ({
        url: "/auth/login",
        method: "POST",
        body: credentials,
      }),
    }),

    refresh: builder.mutation<RefreshResponse, void>({
      query: () => ({
        url: "/auth/refresh",
        method: "POST",
      }),
    }),

    logout: builder.mutation<{ message: string }, void>({
      query: () => ({
        url: "/auth/logout",
        method: "POST",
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
  useRefreshMutation,
  useLogoutMutation,
  useSetupStatusQuery,
  useRegisterOwnerMutation,
  useVerifyEmailMutation,
  useResendVerificationMutation,
} = authApi;