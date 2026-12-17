import { Transform } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsISO8601,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  NotEquals,
} from 'class-validator';

import type { InventoryTransactionType } from '../../generated/prisma/enums';

/*
 * Request bodies and query strings for /api/inventory (Module 7).
 * Unknown fields are rejected (see main.ts). Movement types use the same labels as
 * the frontend (MovementType and AdjustmentType in data/inventory/ledger.ts).
 */

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

/** Query strings arrive as text: "50" → 50. */
const toInt = ({ value }: { value: unknown }) => (typeof value === 'string' && value !== '' ? Number(value) : value);

/** Database type → label shown on the screens. */
export const MOVEMENT_LABELS: Record<InventoryTransactionType, string> = {
  OPENING_STOCK: 'Opening stock',
  PURCHASE: 'Purchase',
  SALE: 'Sale',
  SALE_CANCELLED: 'Sale cancelled',
  CUSTOMER_RETURN: 'Customer return',
  PURCHASE_RETURN: 'Supplier return',
  DAMAGED: 'Damaged',
  EXPIRED: 'Expired',
  STOCK_COUNT_CORRECTION: 'Stock count correction',
  OTHER: 'Other',
};

export const MOVEMENT_TYPES = Object.values(MOVEMENT_LABELS);

/** Manual stock adjustments (same list as adjustmentTypes in the frontend). */
export const ADJUSTMENT_TYPES = ['Damaged', 'Expired', 'Stock count correction', 'Other'] as const;
export type AdjustmentType = (typeof ADJUSTMENT_TYPES)[number];

/** Label → database type, for the adjustment types. */
export const ADJUSTMENT_DB_TYPES: Record<AdjustmentType, InventoryTransactionType> = {
  Damaged: 'DAMAGED',
  Expired: 'EXPIRED',
  'Stock count correction': 'STOCK_COUNT_CORRECTION',
  Other: 'OTHER',
};

/** Same states as StockState in the frontend (data/products/products.ts). */
export const STOCK_STATES = ['In stock', 'Low stock', 'Out of stock'] as const;
export type StockState = (typeof STOCK_STATES)[number];

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

// ─── New stock adjustment ────────────────────────────────────────────────────

/**
 * POST /api/inventory/adjustments — "New stock adjustment".
 * The stock is never edited: the change is saved as one movement on the batch.
 */
export class CreateAdjustmentDto {
  @IsUUID('all', { message: 'Select a valid batch.' })
  batchId: string;

  @IsIn(ADJUSTMENT_TYPES, { message: `Type must be one of: ${ADJUSTMENT_TYPES.join(', ')}.` })
  type: AdjustmentType;

  /** Signed change: negative removes stock, positive adds it (corrections only). */
  @IsInt({ message: 'Enter a whole quantity that is not zero.' })
  @NotEquals(0, { message: 'Enter a whole quantity that is not zero.' })
  @Min(-1_000_000)
  @Max(1_000_000)
  quantity: number;

  /** Why the stock changed. Required for every adjustment. */
  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'Please enter a clear reason (at least 5 characters).' })
  @MinLength(5, { message: 'Please enter a clear reason (at least 5 characters).' })
  @MaxLength(500)
  reason: string;
}

// ─── Lists ───────────────────────────────────────────────────────────────────

/** GET /api/inventory/movements?productId=&batchId=&type=&from=&to=&limit= — all optional. */
export class ListMovementsQuery {
  @IsOptional()
  @IsUUID('all', { message: 'Choose a valid product.' })
  productId?: string;

  @IsOptional()
  @IsUUID('all', { message: 'Choose a valid batch.' })
  batchId?: string;

  /** A movement label, e.g. "Damaged". */
  @IsOptional()
  @IsIn(MOVEMENT_TYPES, { message: `Type must be one of: ${MOVEMENT_TYPES.join(', ')}.` })
  type?: string;

  /** First day, YYYY-MM-DD. */
  @IsOptional()
  @Matches(DATE_ONLY, { message: 'from must look like 2026-12-01.' })
  @IsISO8601({ strict: true }, { message: 'Enter a valid from date.' })
  from?: string;

  /** Last day, YYYY-MM-DD. */
  @IsOptional()
  @Matches(DATE_ONLY, { message: 'to must look like 2026-12-31.' })
  @IsISO8601({ strict: true }, { message: 'Enter a valid to date.' })
  to?: string;

  /** Most recent rows to return (default 500). */
  @IsOptional()
  @Transform(toInt)
  @IsInt({ message: 'limit must be a whole number.' })
  @Min(1)
  @Max(5000)
  limit?: number;
}

/** GET /api/inventory/adjustments?productId=&type= — all optional. */
export class ListAdjustmentsQuery {
  @IsOptional()
  @IsUUID('all', { message: 'Choose a valid product.' })
  productId?: string;

  @IsOptional()
  @IsIn(ADJUSTMENT_TYPES, { message: `Type must be one of: ${ADJUSTMENT_TYPES.join(', ')}.` })
  type?: AdjustmentType;
}

/** GET /api/inventory/stock?productId=&state= — all optional. */
export class StockListQuery {
  @IsOptional()
  @IsUUID('all', { message: 'Choose a valid product.' })
  productId?: string;

  @IsOptional()
  @IsIn(STOCK_STATES, { message: `State must be one of: ${STOCK_STATES.join(', ')}.` })
  state?: StockState;
}