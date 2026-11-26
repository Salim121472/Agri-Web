import { authApi } from "@/redux/services/authApi";
import type { StaffUser } from "@/data/users/users";
import type { MessageResponse } from "@/types/auth";
import type {
  AcceptInvitationRequest,
  RoleInfo,
  StaffDetailsResponse,
  StaffFormInput,
  StaffStatusRequest,
  UpdateStaffRequest,
} from "@/types/users";

/*
 * Module 2 — Users, Roles & Permissions API.
 * injectEndpoints adds these to the same API as auth, so they share the base URL,
 * the "Authorization: Bearer" header and the automatic token refresh in authApi.ts.
 *
 * Tags keep the screens fresh: a query "provides" a tag, a mutation "invalidates" it,
 * and RTK Query refetches every query with that tag (e.g. the staff list after an edit).
 */
export const usersApi = authApi
  .enhanceEndpoints({ addTagTypes: ["Staff"] })
  .injectEndpoints({
    endpoints: (builder) => ({
      // ─── Read ──────────────────────────────────────────────────────────
      getStaff: builder.query<StaffUser[], void>({
        query: () => "/users",
        providesTags: [{ type: "Staff", id: "LIST" }],
      }),

      getStaffDetails: builder.query<StaffDetailsResponse, string>({
        query: (id) => `/users/${id}`,
        providesTags: (_result, _error, id) => [{ type: "Staff", id }],
      }),

      getRoles: builder.query<RoleInfo[], void>({
        query: () => "/users/roles",
      }),

      // ─── Write ─────────────────────────────────────────────────────────
      /** Add Staff / Invite Staff: creates the account and emails the invitation. */
      inviteStaff: builder.mutation<StaffUser, StaffFormInput>({
        query: (body) => ({ url: "/users", method: "POST", body }),
        invalidatesTags: [{ type: "Staff", id: "LIST" }],
      }),

      updateStaff: builder.mutation<StaffUser, UpdateStaffRequest>({
        query: ({ id, ...body }) => ({ url: `/users/${id}`, method: "PATCH", body }),
        invalidatesTags: (_result, _error, { id }) => [
          { type: "Staff", id: "LIST" },
          { type: "Staff", id },
        ],
      }),

      setStaffStatus: builder.mutation<StaffUser, StaffStatusRequest>({
        query: ({ id, status }) => ({ url: `/users/${id}/status`, method: "PATCH", body: { status } }),
        invalidatesTags: (_result, _error, { id }) => [
          { type: "Staff", id: "LIST" },
          { type: "Staff", id },
        ],
      }),

      resendInvitation: builder.mutation<MessageResponse, string>({
        query: (id) => ({ url: `/users/${id}/resend-invitation`, method: "POST" }),
      }),

      /** Module 1 route, used from the staff details page. */
      forceLogout: builder.mutation<MessageResponse, string>({
        query: (id) => ({ url: `/auth/users/${id}/force-logout`, method: "POST" }),
        invalidatesTags: (_result, _error, id) => [{ type: "Staff", id }],
      }),

      // ─── Invited person (public) ───────────────────────────────────────
      acceptInvitation: builder.mutation<MessageResponse, AcceptInvitationRequest>({
        query: (body) => ({ url: "/invitations/accept", method: "POST", body }),
      }),
    }),
  });

export const {
  useGetStaffQuery,
  useGetStaffDetailsQuery,
  useGetRolesQuery,
  useInviteStaffMutation,
  useUpdateStaffMutation,
  useSetStaffStatusMutation,
  useResendInvitationMutation,
  useForceLogoutMutation,
  useAcceptInvitationMutation,
} = usersApi;