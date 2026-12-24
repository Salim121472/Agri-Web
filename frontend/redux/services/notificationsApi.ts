import type { NotificationPreferences } from "@/data/notifications/notifications";
import { authApi } from "@/redux/services/authApi";
import type {
  NotificationInbox,
  NotificationUnreadCount,
  UpdatePreferencesRequest,
} from "@/types/notifications";

/*
 * Module 18 — Notifications API (every role; which alerts are sent depends on the role).
 * injectEndpoints adds these to the same API as auth, so they share the base URL,
 * the "Authorization: Bearer" header and the automatic token refresh in authApi.ts.
 *
 * Tags: alerts are built from other records, so the inbox carries their tags. A sale, purchase,
 * payment, return or stock change saved on another page makes it load again. Marking alerts as
 * read, or saving preferences, reloads it too ("Notification"). The number on the bell carries the
 * same tags, so it always matches the inbox.
 */
const ALERT_TAGS = [
  "Notification", "Sale", "Return", "Batch", "Inventory", "Product", "Customer", "CreditEntry", "Supplier", "SupplierPayment", "Purchase",
] as const;

export const notificationsApi = authApi
  .enhanceEndpoints({
    addTagTypes: [...ALERT_TAGS, "NotificationPreference"],
  })
  .injectEndpoints({
    endpoints: (builder) => ({
      /** Current alerts of the signed-in user, newest first, with their read marks. */
      getNotifications: builder.query<NotificationInbox, void>({
        query: () => "/notifications",
        providesTags: [...ALERT_TAGS],
      }),

      /** Only the number of unread alerts, for the bell in the header. */
      getUnreadCount: builder.query<NotificationUnreadCount, void>({
        query: () => "/notifications/unread-count",
        providesTags: [...ALERT_TAGS],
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
  useGetUnreadCountQuery,
  useMarkNotificationReadMutation,
  useMarkAllNotificationsReadMutation,
  useGetNotificationPreferencesQuery,
  useUpdateNotificationPreferencesMutation,
} = notificationsApi;