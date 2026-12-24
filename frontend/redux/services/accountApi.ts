import { authApi } from "@/redux/services/authApi";
import type {
  AccountProfile,
  ChangePasswordRequest,
  DeviceSession,
  MessageResponse,
  RecoveryCodesResponse,
} from "@/types/auth";

/*
 * Module 1 — the signed-in person's own account (Account security page).
 * injectEndpoints adds these to the same API as sign-in, so they share the base URL,
 * the "Authorization: Bearer" header and the automatic token refresh in authApi.ts.
 *
 * keepUnusedDataFor: 0 forgets these answers when the page closes, so the next person
 * who signs in on this computer never sees them.
 */
export const accountApi = authApi
  .enhanceEndpoints({ addTagTypes: ["Account", "DeviceSession"] })
  .injectEndpoints({
    endpoints: (builder) => ({
      getAccount: builder.query<AccountProfile, void>({
        query: () => "/auth/me",
        providesTags: ["Account"],
        keepUnusedDataFor: 0,
      }),

      getDeviceSessions: builder.query<DeviceSession[], void>({
        query: () => "/auth/sessions",
        providesTags: ["DeviceSession"],
        keepUnusedDataFor: 0,
      }),

      /** Also signs the account out on every other device. */
      changePassword: builder.mutation<MessageResponse, ChangePasswordRequest>({
        query: (body) => ({ url: "/auth/change-password", method: "POST", body }),
        invalidatesTags: ["DeviceSession"],
      }),

      signOutDevice: builder.mutation<MessageResponse, string>({
        query: (id) => ({ url: `/auth/sessions/${id}`, method: "DELETE" }),
        invalidatesTags: ["DeviceSession"],
      }),

      signOutOtherDevices: builder.mutation<MessageResponse, void>({
        query: () => ({ url: "/auth/sessions/revoke-others", method: "POST" }),
        invalidatesTags: ["DeviceSession"],
      }),

      /** Needs a current 6-digit code. The old recovery codes stop working. */
      createRecoveryCodes: builder.mutation<RecoveryCodesResponse, { code: string }>({
        query: (body) => ({ url: "/auth/mfa/recovery-codes", method: "POST", body }),
        invalidatesTags: ["Account"],
      }),
    }),
  });

export const {
  useGetAccountQuery,
  useGetDeviceSessionsQuery,
  useChangePasswordMutation,
  useSignOutDeviceMutation,
  useSignOutOtherDevicesMutation,
  useCreateRecoveryCodesMutation,
} = accountApi;