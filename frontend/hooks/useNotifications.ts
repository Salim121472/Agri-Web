import type { NotificationRecord } from "@/data/notifications/notifications";
import { useAuthSession } from "@/hooks/useAuthSession";
import {
  useGetNotificationPreferencesQuery,
  useGetNotificationsQuery,
} from "@/redux/services/notificationsApi";

/** Same empty list every render while loading, so screens do not re-render for nothing. */
const NO_NOTIFICATIONS: NotificationRecord[] = [];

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