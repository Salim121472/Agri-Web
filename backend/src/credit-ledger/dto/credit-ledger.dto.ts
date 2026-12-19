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
 * Request bodies and query strings for /api/credit-ledger (Module 12).
 * Unknown fields are rejected (see main.ts). Field names and messages match the frontend
 * (recordCustomerPayment and CreditEntry in data/credit-ledger/creditLedger.ts).
 *
 * The balance can never be typed in: it is always calculated from credit sales,
 * opening balances and payments. References (PAY-0001, OPEN-C-001) are given by the API.
 */

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const emptyToUndefined = ({ value }: { value: unknown }) =>
  typeof value === 'string' && value.trim() === '' ? undefined : typeof value === 'string' ? value.trim() : value;

/** Same words as MoneyMethod in the frontend. "Bank" = bank transfer. */
export const MONEY_METHODS = ['Cash', 'Bank', 'Card'] as const;
export type MoneyMethodLabel = (typeof MONEY_METHODS)[number];

export const LEDGER_FILTERS = ['owing', 'overdue', 'over-limit'] as const;
export type LedgerFilter = (typeof LEDGER_FILTERS)[number];

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const MAX_AMOUNT = 99_999_999.99;

// ─── Payments ────────────────────────────────────────────────────────────────

/** POST /api/credit-ledger/payments — money received from a customer (full or partial). */
export class RecordPaymentDto {
  @IsUUID('all', { message: 'Select a customer.' })
  customerId: string;

  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'Enter an amount above zero.' })
  @Min(0.01, { message: 'Enter an amount above zero.' })
  @Max(MAX_AMOUNT)
  amount: number;

  @IsIn(MONEY_METHODS, { message: `Method must be one of: ${MONEY_METHODS.join(', ')}.` })
  method: MoneyMethodLabel;

  /** Optional: the credit sale this payment is for, e.g. "INV-000012". Empty = general payment. */
  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(40)
  invoiceNumber?: string;

  /** YYYY-MM-DD, not in the future. Default today. */
  @IsOptional()
  @Transform(emptyToUndefined)
  @Matches(DATE_ONLY, { message: 'Date must look like 2026-12-20.' })
  @IsISO8601({ strict: true }, { message: 'Enter a valid date.' })
  date?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(500)
  note?: string;
}

// ─── Opening balance ─────────────────────────────────────────────────────────

/** POST /api/credit-ledger/opening-balances — what a customer already owed before this system (old register). */
export class AddOpeningBalanceDto {
  @IsUUID('all', { message: 'Select a customer.' })
  customerId: string;

  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'Enter an amount above zero.' })
  @Min(0.01, { message: 'Enter an amount above zero.' })
  @Max(MAX_AMOUNT)
  amount: number;

  /** YYYY-MM-DD, not in the future. Default today. */
  @IsOptional()
  @Transform(emptyToUndefined)
  @Matches(DATE_ONLY, { message: 'Date must look like 2026-12-20.' })
  @IsISO8601({ strict: true }, { message: 'Enter a valid date.' })
  date?: string;

  /** Default "Balance carried from old register". */
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(500)
  note?: string;
}

// ─── Reverse a mistake ───────────────────────────────────────────────────────

/** POST /api/credit-ledger/entries/:id/reverse — undo a wrong payment or opening balance. Nothing is deleted. */
export class ReverseEntryDto {
  @Transform(trim)
  @IsString()
  @MinLength(5, { message: 'Please enter a clear reason.' })
  @MaxLength(500)
  reason: string;
}

// ─── Lists ───────────────────────────────────────────────────────────────────

/** GET /api/credit-ledger?search=&filter= — customers with a credit history. */
export class LedgerOverviewQuery {
  /** Customer name, phone or area. */
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  search?: string;

  /** owing = balance above zero, overdue = due date passed, over-limit = balance above the credit limit. */
  @IsOptional()
  @IsIn(LEDGER_FILTERS, { message: `filter must be one of: ${LEDGER_FILTERS.join(', ')}.` })
  filter?: LedgerFilter;
}

/** GET /api/credit-ledger/entries?customerId= — every ledger line. */
export class ListEntriesQuery {
  @IsOptional()
  @IsUUID('all', { message: 'Choose a valid customer.' })
  customerId?: string;
}

/** GET /api/credit-ledger/payments?customerId=&method=&from=&to=&limit= — payment history. */
export class ListPaymentsQuery {
  @IsOptional()
  @IsUUID('all', { message: 'Choose a valid customer.' })
  customerId?: string;

  @IsOptional()
  @IsIn(MONEY_METHODS, { message: `Method must be one of: ${MONEY_METHODS.join(', ')}.` })
  method?: MoneyMethodLabel;

  /** Payment date from (YYYY-MM-DD), included. */
  @IsOptional()
  @Matches(DATE_ONLY, { message: 'from must look like 2026-12-01.' })
  @IsISO8601({ strict: true }, { message: 'Enter a valid from date.' })
  from?: string;

  /** Payment date to (YYYY-MM-DD), included. */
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