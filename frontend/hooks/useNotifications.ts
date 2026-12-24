import type { NotificationRecord } from "@/data/notifications/notifications";
import { useAuthSession } from "@/hooks/useAuthSession";
import {
  useGetNotificationPreferencesQuery,
  useGetNotificationsQuery,
  useGetUnreadCountQuery,
} from "@/redux/services/notificationsApi";

/** Same empty list every render while loading, so screens do not re-render for nothing. */
const NO_NOTIFICATIONS: NotificationRecord[] = [];

/** Orders and alerts come in at any time, so the bell checks every minute. */
const CHECK_EVERY = 60_000;

/**
 * Alerts and alert settings of the signed-in user (Module 18), from GET /api/notifications and
 * GET /api/notifications/preferences. The alerts load again each time the inbox opens.
 */
export function useNotifications() {
  const { status, session, can } = useAuthSession();
  const canLoad = status === "signed-in" && session?.mfaEnabled === true && can("notifications.view");

  const inbox = useGetNotificationsQuery(undefined, { skip: !canLoad, refetchOnMountOrArgChange: true });
  const preferences = useGetNotificationPreferencesQuery(undefined, { skip: !canLoad });

  return {
    notifications: inbox.data?.items ?? NO_NOTIFICATIONS,
    unreadCount: inbox.data?.unreadCount ?? 0,
    inAppEnabled: inbox.data?.inAppEnabled ?? true,
    /** Undefined until the settings have arrived. */
    preferences: preferences.data,
    isLoading: !inbox.data && !inbox.error,
    error: inbox.error ?? preferences.error,
  };
}

/** Number of unread alerts for the bell in the header (Module 18), from GET /api/notifications/unread-count. */
export function useUnreadCount() {
  const { status, session, can } = useAuthSession();
  const canLoad = status === "signed-in" && session?.mfaEnabled === true && can("notifications.view");
  const { data } = useGetUnreadCountQuery(undefined, { skip: !canLoad, pollingInterval: CHECK_EVERY });

  return canLoad ? (data?.unreadCount ?? 0) : 0;
}