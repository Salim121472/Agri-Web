import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

/*
 * Request bodies and query strings for /api/returns (Module 14).
 * Unknown fields are rejected (see main.ts). Words and messages match the frontend
 * (ReturnRecord in data/returns/returns.ts, createReturn in data/returns/returnActions.ts).
 *
 * Prices are NOT sent: the value comes from the original invoice, after its discount.
 * The return number (RET-0001) is chosen by the API.
 */

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const emptyToUndefined = ({ value }: { value: unknown }) => (value === '' ? undefined : value);

export const RETURN_TYPES = ['Customer return', 'Supplier return'] as const;
export type ReturnTypeLabel = (typeof RETURN_TYPES)[number];

export const RETURN_STATUSES = ['Pending', 'Completed', 'Rejected'] as const;
export type ReturnStatusLabel = (typeof RETURN_STATUSES)[number];

export const RETURN_RESOLUTIONS = ['Refund', 'Credit', 'No financial adjustment'] as const;
export type ReturnResolutionLabel = (typeof RETURN_RESOLUTIONS)[number];

export const REFUND_METHODS = ['Cash', 'Bank', 'Card'] as const;
export type RefundMethodLabel = (typeof REFUND_METHODS)[number];

export const RETURN_CONDITIONS = ['Restock', 'Damaged'] as const;
export type ReturnConditionLabel = (typeof RETURN_CONDITIONS)[number];

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const MAX_LINES = 100;

// ─── Request a return ────────────────────────────────────────────────────────

/** One returned line: a product and the batch it was sold from (or received in). */
export class ReturnItemDto {
  @IsUUID('all', { message: 'Select the product line.' })
  productId: string;

  @IsUUID('all', { message: 'Select the batch of the product line.' })
  batchId: string;

  @IsInt({ message: 'Quantity must be a whole number above zero.' })
  @Min(1, { message: 'Quantity must be a whole number above zero.' })
  @Max(1_000_000)
  quantity: number;

  /** Customer returns only (required): Restock = good condition, Damaged = written off. */
  @IsOptional()
  @Transform(emptyToUndefined)
  @IsIn(RETURN_CONDITIONS, { message: 'Condition must be Restock or Damaged.' })
  condition?: ReturnConditionLabel;
}

/** POST /api/returns — saved as Pending. Stock and money do not change until it is approved. */
export class CreateReturnDto {
  @IsIn(RETURN_TYPES, { message: `Return type must be one of: ${RETURN_TYPES.join(', ')}.` })
  type: ReturnTypeLabel;

  /** The sale id (customer return) or the purchase id (supplier return). */
  @IsUUID('all', { message: 'Select the original document.' })
  sourceId: string;

  @IsArray()
  @ArrayMinSize(1, { message: 'Add at least one product line.' })
  @ArrayMaxSize(MAX_LINES, { message: `A return can have up to ${MAX_LINES} lines.` })
  @ValidateNested({ each: true })
  @Type(() => ReturnItemDto)
  items: ReturnItemDto[];

  @Transform(trim)
  @IsString()
  @MinLength(5, { message: 'Please enter a clear reason (at least 5 characters).' })
  @MaxLength(500)
  reason: string;

  @IsIn(RETURN_RESOLUTIONS, { message: `Settlement must be one of: ${RETURN_RESOLUTIONS.join(', ')}.` })
  resolution: ReturnResolutionLabel;

  /** Required for refunds, ignored otherwise. */
  @IsOptional()
  @Transform(emptyToUndefined)
  @IsIn(REFUND_METHODS, { message: `Refund method must be one of: ${REFUND_METHODS.join(', ')}.` })
  refundMethod?: RefundMethodLabel;
}

/** POST /api/returns/:id/reject — needs "returns.approve". */
export class RejectReturnDto {
  @Transform(trim)
  @IsString()
  @MinLength(5, { message: 'Please enter a clear rejection reason (at least 5 characters).' })
  @MaxLength(500)
  reason: string;
}

// ─── Read ────────────────────────────────────────────────────────────────────

/** GET /api/returns/source?type=&sourceId= — what can still be returned from one invoice. */
export class ReturnSourceQuery {
  @IsIn(RETURN_TYPES, { message: `type must be one of: ${RETURN_TYPES.join(', ')}.` })
  type: ReturnTypeLabel;

  @IsUUID('all', { message: 'Select the original document.' })
  sourceId: string;
}

/** GET /api/returns?search=&type=&status=&from=&to=&limit= — all optional. */
export class ListReturnsQuery {
  /** Return number, invoice / purchase number, customer, supplier or product name. */
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  search?: string;

  @IsOptional()
  @IsIn(RETURN_TYPES, { message: `type must be one of: ${RETURN_TYPES.join(', ')}.` })
  type?: ReturnTypeLabel;

  @IsOptional()
  @IsIn(RETURN_STATUSES, { message: `Status must be one of: ${RETURN_STATUSES.join(', ')}.` })
  status?: ReturnStatusLabel;

  /** Requested from (YYYY-MM-DD), included. */
  @IsOptional()
  @Matches(DATE_ONLY, { message: 'from must look like 2026-12-01.' })
  @IsISO8601({ strict: true }, { message: 'Enter a valid from date.' })
  from?: string;

  /** Requested to (YYYY-MM-DD), included. */
  @IsOptional()
  @Matches(DATE_ONLY, { message: 'to must look like 2026-12-31.' })
  @IsISO8601({ strict: true }, { message: 'Enter a valid to date.' })
  to?: string;

  /** Newest first, at most this many (default 500). */
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' && value !== '' ? Number(value) : value))
  @IsInt({ message: 'limit must be a whole number.' })
  @Min(1)
  @Max(5000)
  limit?: number;
}