import { Transform } from 'class-transformer';
import { IsBoolean, IsIn, IsInt, IsOptional, Max, Min, ValidateIf } from 'class-validator';

/*
 * Request bodies and query strings for /api/notifications (Module 18).
 * Unknown fields are rejected (see main.ts). Names match the frontend
 * (NotificationRecord and NotificationPreferences in data/notifications/notifications.ts).
 */

export const NOTIFICATION_TYPES = ['Stock', 'Expiry', 'Credit', 'Supplier', 'Order', 'Security'] as const;
export type NotificationTypeLabel = (typeof NOTIFICATION_TYPES)[number];
export type NotificationAreaLabel = 'Inventory' | 'Finance' | 'Storefront' | 'Security';

export const NOTIFICATION_STATUSES = ['Unread', 'Read'] as const;
export type NotificationStatusLabel = (typeof NOTIFICATION_STATUSES)[number];

const emptyToUndefined = ({ value }: { value: unknown }) => (value === '' ? undefined : value);
const ON_OFF = { message: '$property must be true or false.' };

/** GET /api/notifications?status=&type= — all optional. */
export class ListNotificationsQuery {
  @IsOptional()
  @Transform(emptyToUndefined)
  @IsIn(NOTIFICATION_STATUSES, { message: 'status must be Unread or Read.' })
  status?: NotificationStatusLabel;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsIn(NOTIFICATION_TYPES, { message: `type must be one of: ${NOTIFICATION_TYPES.join(', ')}.` })
  type?: NotificationTypeLabel;
}

/** Not sent = keep the saved value. Unlike @IsOptional(), null is refused. */
const IfSent = () => ValidateIf((_object, value) => value !== undefined);

/** PATCH /api/notifications/preferences — only the settings that change. */
export class UpdatePreferencesDto {
  /** Saved now; emails are sent once an email provider is connected. */
  @IfSent()
  @IsBoolean(ON_OFF)
  emailEnabled?: boolean;

  @IfSent()
  @IsBoolean(ON_OFF)
  inAppEnabled?: boolean;

  /** Saved now; sent once an email provider is connected. */
  @IfSent()
  @IsBoolean(ON_OFF)
  dailySummary?: boolean;

  @IfSent()
  @IsBoolean(ON_OFF)
  lowStockAlerts?: boolean;

  @IfSent()
  @IsBoolean(ON_OFF)
  expiryAlerts?: boolean;

  @IfSent()
  @IsBoolean(ON_OFF)
  creditReminders?: boolean;

  @IfSent()
  @IsBoolean(ON_OFF)
  supplierReminders?: boolean;

  @IfSent()
  @IsBoolean(ON_OFF)
  orderAlerts?: boolean;

  /** Warn about a batch this many days before it expires. */
  @IfSent()
  @IsInt({ message: 'Expiry alert window must be between 1 and 365 days.' })
  @Min(1, { message: 'Expiry alert window must be between 1 and 365 days.' })
  @Max(365, { message: 'Expiry alert window must be between 1 and 365 days.' })
  expiryDays?: number;
}