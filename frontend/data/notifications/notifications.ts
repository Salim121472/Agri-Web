/*
 * Notifications & alerts (Module 18). The records come from the API:
 * see hooks/useNotifications.ts and redux/services/notificationsApi.ts.
 */

export type NotificationType =
  | "Expiry"
  | "Stock"
  | "Credit"
  | "Supplier"
  | "Security"
  | "Order";

export type NotificationArea =
  | "Inventory"
  | "Finance"
  | "Security"
  | "Storefront";

export type NotificationRecord = {
  id: string;
  type: NotificationType;
  message: string;
  area: NotificationArea;
  /** Shop's local time, "2026-12-23T08:00:00". */
  createdAt: string;
  readAt: string | null;
  targetUrl?: string;
};

export type NotificationPreferences = {
  emailEnabled: boolean;
  inAppEnabled: boolean;
  dailySummary: boolean;
  lowStockAlerts: boolean;
  expiryAlerts: boolean;
  creditReminders: boolean;
  supplierReminders: boolean;
  orderAlerts: boolean;
  expiryDays: number;
};

/** Shown until the saved settings arrive. Same values as the API defaults. */
export const defaultNotificationPreferences:
  NotificationPreferences = {
    emailEnabled: true,
    inAppEnabled: true,
    dailySummary: true,
    lowStockAlerts: true,
    expiryAlerts: true,
    creditReminders: true,
    supplierReminders: true,
    orderAlerts: true,
    expiryDays: 60,
  };