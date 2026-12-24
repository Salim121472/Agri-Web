import type { NotificationPreferences } from "@/data/notifications/notifications";
import { authApi } from "@/redux/services/authApi";
import type { NotificationInbox, UpdatePreferencesRequest } from "@/types/notifications";

/*
 * Module 18 — Notifications API (every role; which alerts are sent depends on the role).
 * injectEndpoints adds these to the same API as auth, so they share the base URL,
 * the "Authorization: Bearer" header and the automatic token refresh in authApi.ts.
 *
 * Tags: alerts are built from other records, so the inbox carries their tags. A sale, purchase,
 * payment, return or stock change saved on another page makes it load again. Marking alerts as
 * read, or saving preferences, reloads it too ("Notification").
 */
export const notificationsApi = authApi
  .enhanceEndpoints({
    addTagTypes: ["Notification", "NotificationPreference", "Sale", "Return", "Batch", "Inventory", "Product", "Customer", "CreditEntry", "Supplier", "SupplierPayment", "Purchase"],
  })
  .injectEndpoints({
    endpoints: (builder) => ({
      /** Current alerts of the signed-in user, newest first, with their read marks. */
      getNotifications: builder.query<NotificationInbox, void>({
        query: () => "/notifications",
        providesTags: ["Notification", "Sale", "Return", "Batch", "Inventory", "Product", "Customer", "CreditEntry", "Supplier", "SupplierPayment", "Purchase"],
      }),

      markNotificationRead: builder.mutation<NotificationInbox, string>({
        query: (id) => ({ url: `/notifications/${encodeURIComponent(id)}/read`, method: "POST" }),
        invalidatesTags: ["Notification"],
      }),

      markAllNotificationsRead: builder.mutation<NotificationInbox, void>({
        query: () => ({ url: "/notifications/read-all", method: "POST" }),
        invalidatesTags: ["Notification"],
      }),

      /** Alert settings of the signed-in user. */
      getNotificationPreferences: builder.query<NotificationPreferences, void>({
        query: () => "/notifications/preferences",
        providesTags: ["NotificationPreference"],
      }),

      updateNotificationPreferences: builder.mutation<NotificationPreferences, UpdatePreferencesRequest>({
        query: (body) => ({ url: "/notifications/preferences", method: "PATCH", body }),
        invalidatesTags: ["NotificationPreference", "Notification"],
      }),
    }),
  });

export const {
  useGetNotificationsQuery,
  useMarkNotificationReadMutation,
  useMarkAllNotificationsReadMutation,
  useGetNotificationPreferencesQuery,
  useUpdateNotificationPreferencesMutation,
} = notificationsApi;