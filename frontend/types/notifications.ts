import type { NotificationPreferences, NotificationRecord } from "@/data/notifications/notifications";

/*
 * Module 18 API shapes (NestJS /api/notifications).
 * They match backend/src/notifications/notifications.service.ts and dto/notifications.dto.ts.
 */

/** GET /api/notifications (also the answer after marking alerts as read). */
export type NotificationInbox = {
  /** Unread alerts of the whole inbox. */
  unreadCount: number;
  /** false = the user switched in-app notifications off; only security alerts are sent. */
  inAppEnabled: boolean;
  items: NotificationRecord[];
};

/** PATCH /api/notifications/preferences — only the settings that change. */
export type UpdatePreferencesRequest = Partial<NotificationPreferences>;