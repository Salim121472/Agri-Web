import type { BusinessSettings } from "@/data/settings/businessSettings";

/*
 * Module 24 API shapes (NestJS /api/settings and /api/public/settings).
 * They match backend/src/settings/settings.service.ts and dto/settings.dto.ts.
 */

/** GET /api/public/settings — only what the public website shows. */
export type PublicSettings = Pick<
  BusinessSettings,
  | "shopName"
  | "tagline"
  | "logoUrl"
  | "heroImageUrl"
  | "address"
  | "phone"
  | "whatsapp"
  | "email"
  | "website"
  | "facebookUrl"
  | "businessHours"
  | "currency"
  | "publicStockDisplay"
  | "defaultDeliveryFee"
>;

/** PATCH /api/settings — only the settings that change. */
export type UpdateSettingsRequest = Partial<BusinessSettings>;