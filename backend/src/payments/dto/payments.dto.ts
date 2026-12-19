import { Transform } from 'class-transformer';
import {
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
} from 'class-validator';

/*
 * Request bodies and query strings for /api/supplier-payments and /api/cash (Module 13).
 * Unknown fields are rejected (see main.ts). Field names and messages match the frontend
 * (SupplierPayment in data/payments/supplierPayments.ts, CashTransaction and CashClosure
 * in data/payments/cashManagement.ts).
 */

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const emptyToUndefined = ({ value }: { value: unknown }) =>
  typeof value === 'string' && value.trim() === '' ? undefined : typeof value === 'string' ? value.trim() : value;

/** Same words as SupplierPaymentMethod in the frontend. "Bank" is accepted too. */
export const SUPPLIER_PAYMENT_METHODS = ['Cash', 'Bank Transfer', 'Bank', 'Card'] as const;
export type SupplierPaymentMethodLabel = (typeof SUPPLIER_PAYMENT_METHODS)[number];

/** Same words as CashPaymentMethod and CashTransactionType in the frontend. */
export const CASH_METHODS = ['Cash', 'Bank', 'Card'] as const;
export type CashMethodLabel = (typeof CASH_METHODS)[number];
export const CASH_TYPES = ['Sale', 'Credit payment', 'Supplier payment', 'Expense', 'Refund', 'Supplier refund'] as const;
export type CashTypeLabel = (typeof CASH_TYPES)[number];

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const MAX_AMOUNT = 99_999_999.99;

// ─── Supplier payments ───────────────────────────────────────────────────────

/** POST /api/supplier-payments — money paid to a supplier (full or partial). */
export class CreateSupplierPaymentDto {
  @IsUUID('all', { message: 'Please select a valid supplier.' })
  supplierId: string;

  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'Please enter a valid payment amount.' })
  @Min(0.01, { message: 'Please enter a valid payment amount.' })
  @Max(MAX_AMOUNT)
  amount: number;

  @IsIn(SUPPLIER_PAYMENT_METHODS, { message: 'Payment method must be Cash, Bank Transfer or Card.' })
  method: SupplierPaymentMethodLabel;

  /** YYYY-MM-DD, not in the future. Default today. */
  @IsOptional()
  @Transform(emptyToUndefined)
  @Matches(DATE_ONLY, { message: 'Payment date must look like 2026-12-20.' })
  @IsISO8601({ strict: true }, { message: 'Enter a valid payment date.' })
  date?: string;

  /** e.g. "PAY-S-0092". Empty = the API gives the next PAY-S- number. Must be unique. */
  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(60)
  reference?: string;

  /** Optional: the received purchase this payment is for — purchase number (PUR-000241) or the supplier's invoice number. */
  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(60)
  invoiceReference?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(500)
  notes?: string;
}

/** POST /api/supplier-payments/:id/reverse — undo a wrong supplier payment. Nothing is deleted. */
export class ReverseSupplierPaymentDto {
  @Transform(trim)
  @IsString()
  @MinLength(5, { message: 'Please enter a clear reason.' })
  @MaxLength(500)
  reason: string;
}

/** GET /api/supplier-payments?supplierId=&method=&from=&to=&limit= — payment history. */
export class ListSupplierPaymentsQuery {
  @IsOptional()
  @IsUUID('all', { message: 'Choose a valid supplier.' })
  supplierId?: string;

  @IsOptional()
  @IsIn(SUPPLIER_PAYMENT_METHODS, { message: 'Payment method must be Cash, Bank Transfer or Card.' })
  method?: SupplierPaymentMethodLabel;

  @IsOptional()
  @Matches(DATE_ONLY, { message: 'from must look like 2026-12-01.' })
  @IsISO8601({ strict: true }, { message: 'Enter a valid from date.' })
  from?: string;

  @IsOptional()
  @Matches(DATE_ONLY, { message: 'to must look like 2026-12-31.' })
  @IsISO8601({ strict: true }, { message: 'Enter a valid to date.' })
  to?: string;

  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' && value !== '' ? Number(value) : value))
  @IsInt({ message: 'limit must be a whole number.' })
  @Min(1)
  @Max(5000)
  limit?: number;
}

// ─── Cash ────────────────────────────────────────────────────────────────────

/** GET /api/cash?date= — one day's cash summary and money movements. Default today. */
export class CashDayQuery {
  @IsOptional()
  @Matches(DATE_ONLY, { message: 'date must look like 2026-12-20.' })
  @IsISO8601({ strict: true }, { message: 'Enter a valid date.' })
  date?: string;
}

/** GET /api/cash/transactions?from=&to=&method=&type= — money in and out. Default: today. */
export class CashTransactionsQuery {
  @IsOptional()
  @Matches(DATE_ONLY, { message: 'from must look like 2026-12-01.' })
  @IsISO8601({ strict: true }, { message: 'Enter a valid from date.' })
  from?: string;

  @IsOptional()
  @Matches(DATE_ONLY, { message: 'to must look like 2026-12-31.' })
  @IsISO8601({ strict: true }, { message: 'Enter a valid to date.' })
  to?: string;

  @IsOptional()
  @IsIn(CASH_METHODS, { message: 'method must be Cash, Bank or Card.' })
  method?: CashMethodLabel;

  @IsOptional()
  @IsIn(CASH_TYPES, { message: `type must be one of: ${CASH_TYPES.join(', ')}.` })
  type?: CashTypeLabel;
}

/** POST /api/cash/closures — close a cash day after counting the till. */
export class CloseCashDayDto {
  @Matches(DATE_ONLY, { message: 'Day must look like 2026-12-20.' })
  @IsISO8601({ strict: true }, { message: 'Enter a valid day.' })
  date: string;

  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'Enter the cash counted in the till.' })
  @Min(0, { message: 'Enter the cash counted in the till.' })
  @Max(MAX_AMOUNT)
  countedCash: number;

  /** Required when the counted cash is different from the expected cash. */
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(500)
  notes?: string;
}