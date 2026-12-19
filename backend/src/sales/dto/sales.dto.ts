import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsISO8601,
  IsNumber,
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
 * Request bodies and query strings for /api/sales (Module 11).
 * Unknown fields are rejected (see main.ts). Field names match the frontend
 * Sale and CheckoutInput (data/sales/sales.ts).
 *
 * Prices are NOT sent: each line uses the product's selling price from the database,
 * so a price can never be changed at the counter. The discount covers price reductions.
 * The invoice number (INV-000001) and the batches (FEFO) are chosen by the API.
 */

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

/** Same payment words as the frontend (SalePaymentMethod). "Bank" = bank transfer. */
export const SALE_PAYMENT_METHODS = ['Cash', 'Bank', 'Card', 'Credit'] as const;
export type SalePaymentMethodLabel = (typeof SALE_PAYMENT_METHODS)[number];

export const SALE_STATUSES = ['Completed', 'Cancelled'] as const;
export type SaleStatusLabel = (typeof SALE_STATUSES)[number];

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const MAX_AMOUNT = 99_999_999.99;
const MAX_LINES = 100;

// ─── Complete a sale ─────────────────────────────────────────────────────────

/** One cart line: a product and how many units. */
export class SaleLineDto {
  @IsUUID('all', { message: 'Select a product.' })
  productId: string;

  @IsInt({ message: 'Quantities must be whole numbers.' })
  @Min(1, { message: 'Quantities must be whole numbers above zero.' })
  @Max(1_000_000)
  quantity: number;
}

/** POST /api/sales — complete a POS sale. Stock is taken at once (FEFO). */
export class CreateSaleDto {
  /** Empty = walk-in customer. Required for credit sales. */
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (value === '' ? undefined : value))
  @IsUUID('all', { message: 'Choose a valid customer.' })
  customerId?: string;

  @IsArray()
  @ArrayMinSize(1, { message: 'The cart is empty.' })
  @ArrayMaxSize(MAX_LINES, { message: `A sale can have up to ${MAX_LINES} lines.` })
  @ValidateNested({ each: true })
  @Type(() => SaleLineDto)
  lines: SaleLineDto[];

  /** Discount on the whole sale (Rs.). Default 0. */
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'Enter a valid discount.' })
  @Min(0, { message: 'Discount cannot be negative or more than the subtotal.' })
  @Max(MAX_AMOUNT)
  discount?: number;

  @IsIn(SALE_PAYMENT_METHODS, { message: `Payment method must be one of: ${SALE_PAYMENT_METHODS.join(', ')}.` })
  paymentMethod: SalePaymentMethodLabel;

  /** Credit sales only: amount paid now in cash (less than the total). Default 0. */
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'Enter a valid amount paid now.' })
  @Min(0, { message: 'Amount paid now must be zero or more and less than the total.' })
  @Max(MAX_AMOUNT)
  paidNow?: number;

  /** Credit sales only: YYYY-MM-DD, when the rest should be paid. Empty = none. */
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (value === '' ? undefined : value))
  @Matches(DATE_ONLY, { message: 'Due date must look like 2027-01-31.' })
  @IsISO8601({ strict: true }, { message: 'Enter a valid due date.' })
  dueDate?: string;

  /** Empty = none. */
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(500)
  notes?: string;
}

/** POST /api/sales/:id/cancel — needs "sales.cancel". */
export class CancelSaleDto {
  @Transform(trim)
  @IsString()
  @MinLength(5, { message: 'Please enter a clear cancellation reason.' })
  @MaxLength(500)
  reason: string;
}

// ─── List ────────────────────────────────────────────────────────────────────

/** GET /api/sales?search=&status=&paymentMethod=&customerId=&from=&to=&limit= — all optional. */
export class ListSalesQuery {
  /** Invoice number or customer name. */
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  search?: string;

  @IsOptional()
  @IsIn(SALE_STATUSES, { message: 'Status must be Completed or Cancelled.' })
  status?: SaleStatusLabel;

  @IsOptional()
  @IsIn(SALE_PAYMENT_METHODS, { message: `Payment method must be one of: ${SALE_PAYMENT_METHODS.join(', ')}.` })
  paymentMethod?: SalePaymentMethodLabel;

  @IsOptional()
  @IsUUID('all', { message: 'Choose a valid customer.' })
  customerId?: string;

  /** Sale date from (YYYY-MM-DD), included. */
  @IsOptional()
  @Matches(DATE_ONLY, { message: 'from must look like 2026-12-01.' })
  @IsISO8601({ strict: true }, { message: 'Enter a valid from date.' })
  from?: string;

  /** Sale date to (YYYY-MM-DD), included. */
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