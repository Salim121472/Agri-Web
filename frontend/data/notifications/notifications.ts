import { createLocalStore } from "@/lib/localStore";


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
    expiryDays: 30,
  };

/** When each alert was marked read, by alert id. Alerts themselves are built live from the data. */
export const notificationReadStore = createLocalStore<Record<string, string>>(
  "agribusiness-demo-notification-reads-v2",
  {},
  (value) => typeof value === "object" && value !== null && !Array.isArray(value)
);

export const notificationPreferenceStore = createLocalStore<NotificationPreferences>(
  "agribusiness-demo-notification-preferences-v2",
  defaultNotificationPreferences,
  (value) => typeof value === "object" && value !== null && "expiryDays" in value
);