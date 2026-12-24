import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsISO8601,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

/*
 * Request bodies and query strings for /api/batches (Module 6).
 * Unknown fields are rejected (see main.ts). Field names match the frontend
 * (OpeningBatchInput and BatchRow in data/inventory/ledger.ts).
 */

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

/** Query strings arrive as text: "true" / "false" → boolean. */
const toBoolean = ({ value }: { value: unknown }) => (value === 'true' ? true : value === 'false' ? false : value);

/** Query strings arrive as text: "30" → 30. */
const toInt = ({ value }: { value: unknown }) => (typeof value === 'string' && value !== '' ? Number(value) : value);

/** Same statuses as ExpiryStatus in the frontend (data/inventory/ledger.ts). */
export const EXPIRY_STATUSES = ['Safe', 'Expiring', 'Expired'] as const;
export type ExpiryStatus = (typeof EXPIRY_STATUSES)[number];

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const MAX_PRICE = 99_999_999.99;

// ─── Add opening stock batch ─────────────────────────────────────────────────

/**
 * POST /api/batches — "Add opening stock batch": stock that was already in the shop
 * before the system was used. New supplier stock comes in through purchases (Module 9).
 */
export class CreateOpeningBatchDto {
  @IsUUID('all', { message: 'Select a product.' })
  productId: string;

  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'Enter the batch number.' })
  @MaxLength(60)
  @Matches(/^[A-Za-z0-9][A-Za-z0-9\-_./ ]*$/, { message: 'Batch number may only use letters, numbers, spaces and - _ . /' })
  batchNumber: string;

  /** YYYY-MM-DD. Empty = not known. */
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (value === '' ? undefined : value))
  @Matches(DATE_ONLY, { message: 'Manufacturing date must look like 2026-05-31.' })
  @IsISO8601({ strict: true }, { message: 'Enter a valid manufacturing date.' })
  manufacturingDate?: string;

  /** YYYY-MM-DD. */
  @Matches(DATE_ONLY, { message: 'Expiry date must look like 2027-05-31.' })
  @IsISO8601({ strict: true }, { message: 'Enter a valid expiry date.' })
  expiryDate: string;

  /** Units in the shop now (whole units of the product's pack). */
  @IsInt({ message: 'Quantity must be a whole number above zero.' })
  @Min(1, { message: 'Quantity must be a whole number above zero.' })
  @Max(1_000_000)
  quantity: number;

  /** Who supplied this stock. Empty = not known. */
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (value === '' ? undefined : value))
  @IsUUID('all', { message: 'Select a valid supplier.' })
  supplierId?: string;

  /** Cost of one unit. Only roles with "products.cost" may send it; others use the product's cost price. */
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'Enter a valid unit cost.' })
  @Min(0, { message: 'Unit cost cannot be negative.' })
  @Max(MAX_PRICE)
  unitCost?: number;
}

// ─── Lists ───────────────────────────────────────────────────────────────────

/** GET /api/batches?productId=&status=&hideEmpty= — all optional. */
export class ListBatchesQuery {
  @IsOptional()
  @IsUUID('all', { message: 'Choose a valid product.' })
  productId?: string;

  @IsOptional()
  @IsIn(EXPIRY_STATUSES, { message: `Status must be one of: ${EXPIRY_STATUSES.join(', ')}.` })
  status?: ExpiryStatus;

  /** true = only batches that still have stock. Default: every batch. */
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean({ message: 'hideEmpty must be true or false.' })
  hideEmpty?: boolean;
}

/** GET /api/batches/expiry-alerts?days= — batches with stock that are expired or expire within `days`. */
export class ExpiryAlertsQuery {
  @IsOptional()
  @Transform(toInt)
  @IsInt({ message: 'days must be a whole number.' })
  @Min(1)
  @Max(730)
  days?: number;
}

/** GET /api/batches/stock?productId= — optional: one product only. */
export class StockQuery {
  @IsOptional()
  @IsUUID('all', { message: 'Choose a valid product.' })
  productId?: string;
}