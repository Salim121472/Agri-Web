import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsIn,
  IsInt,
  IsNumber,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';

import type { PublicStockDisplay } from '../../storefront/public-stock';

/*
 * Request body for /api/settings (Module 24). Unknown fields are rejected (see main.ts).
 * Field names, limits and messages match the frontend Business Settings form
 * (BusinessSettings in data/settings/businessSettings.ts).
 */

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

/** The field may be left out, but null is refused (IsOptional would let null through). */
const MayBeLeftOut = () => ValidateIf((_body, value) => value !== undefined);

export const PUBLIC_STOCK_DISPLAYS: PublicStockDisplay[] = ['status', 'approximate', 'exact'];

// "^$|" = may be empty (not set).
const PHONE = /^$|^\+?[0-9\s()-]{7,20}$/;
const EMAIL = /^$|^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const URL = /^$|^https?:\/\/\S+\.\S+$/i;
/** A path on the website ("/logo.png") or a full URL. */
const IMAGE = /^$|^\/(?!\/)\S*$|^https?:\/\/\S+$/i;

/** PATCH /api/settings — only the fields that are sent are changed. */
export class UpdateSettingsDto {
  // ─── Business profile ────────────────────────────────────────────────────

  @MayBeLeftOut()
  @Transform(trim)
  @IsString()
  @MinLength(2, { message: 'Enter a valid shop name.' })
  @MaxLength(150)
  shopName?: string;

  @MayBeLeftOut()
  @Transform(trim)
  @IsString()
  @MaxLength(200)
  tagline?: string;

  @MayBeLeftOut()
  @Transform(trim)
  @IsString()
  @MaxLength(500)
  @Matches(IMAGE, { message: 'Logo must be an internal path or a full URL.' })
  logoUrl?: string;

  @MayBeLeftOut()
  @Transform(trim)
  @IsString()
  @MaxLength(500)
  @Matches(IMAGE, { message: 'Homepage picture must be an internal path or a full URL.' })
  heroImageUrl?: string;

  // ─── Contact ─────────────────────────────────────────────────────────────

  @MayBeLeftOut()
  @Transform(trim)
  @IsString()
  @MaxLength(300)
  address?: string;

  @MayBeLeftOut()
  @Transform(trim)
  @IsString()
  @Matches(PHONE, { message: 'Enter a valid business phone number.' })
  phone?: string;

  @MayBeLeftOut()
  @Transform(trim)
  @IsString()
  @Matches(PHONE, { message: 'Enter a valid WhatsApp number.' })
  whatsapp?: string;

  @MayBeLeftOut()
  @Transform(trim)
  @IsString()
  @MaxLength(254)
  @Matches(EMAIL, { message: 'Enter a valid email address.' })
  email?: string;

  @MayBeLeftOut()
  @Transform(trim)
  @IsString()
  @MaxLength(500)
  @Matches(URL, { message: 'Enter a full website URL beginning with http:// or https://.' })
  website?: string;

  @MayBeLeftOut()
  @Transform(trim)
  @IsString()
  @MaxLength(500)
  @Matches(URL, { message: 'Enter a full Facebook URL beginning with http:// or https://.' })
  facebookUrl?: string;

  @MayBeLeftOut()
  @Transform(trim)
  @IsString()
  @MaxLength(150)
  businessHours?: string;

  // ─── Sales & invoices ────────────────────────────────────────────────────

  /** The shop works in rupees only. Accepted because the form sends it. */
  @MayBeLeftOut()
  @IsIn(['PKR'], { message: 'Currency must be PKR.' })
  currency?: 'PKR';

  @MayBeLeftOut()
  @Transform(trim)
  @IsString()
  @Matches(/^[A-Z0-9-]{1,12}$/, {
    message: 'Invoice prefix must contain 1–12 uppercase letters, numbers or hyphens.',
  })
  invoicePrefix?: string;

  /** A number that was already used is skipped, so two invoices never get the same number. */
  @MayBeLeftOut()
  @IsInt({ message: 'Next invoice number must be a positive whole number.' })
  @Min(1, { message: 'Next invoice number must be a positive whole number.' })
  @Max(99_999_999, { message: 'Next invoice number is too high.' })
  nextInvoiceNumber?: number;

  @MayBeLeftOut()
  @Transform(trim)
  @IsString()
  @MaxLength(500)
  receiptFooter?: string;

  @MayBeLeftOut()
  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'Default tax rate must be between 0% and 100%.' })
  @Min(0, { message: 'Default tax rate must be between 0% and 100%.' })
  @Max(100, { message: 'Default tax rate must be between 0% and 100%.' })
  defaultTaxRate?: number;

  // ─── Inventory ───────────────────────────────────────────────────────────

  @MayBeLeftOut()
  @IsInt({ message: 'Default low stock must be a non-negative whole number.' })
  @Min(0, { message: 'Default low stock must be a non-negative whole number.' })
  @Max(1_000_000)
  defaultLowStock?: number;

  @MayBeLeftOut()
  @IsArray()
  @ArrayMinSize(1, { message: 'Enter at least one expiry alert window.' })
  @ArrayMaxSize(10, { message: 'Enter up to 10 expiry alert windows.' })
  @ArrayUnique({ message: 'Expiry alert days must be different from each other.' })
  @IsInt({ each: true, message: 'Expiry alert days must be whole numbers between 1 and 365.' })
  @Min(1, { each: true, message: 'Expiry alert days must be whole numbers between 1 and 365.' })
  @Max(365, { each: true, message: 'Expiry alert days must be whole numbers between 1 and 365.' })
  expiryAlertDays?: number[];

  // ─── Public website ──────────────────────────────────────────────────────

  @MayBeLeftOut()
  @IsIn(PUBLIC_STOCK_DISPLAYS, { message: `Stock display must be one of: ${PUBLIC_STOCK_DISPLAYS.join(', ')}.` })
  publicStockDisplay?: PublicStockDisplay;

  @MayBeLeftOut()
  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'Enter a valid delivery fee.' })
  @Min(0, { message: 'Delivery fee cannot be negative.' })
  @Max(1_000_000)
  defaultDeliveryFee?: number;
}