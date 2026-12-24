import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsISO8601,
  IsNumber,
  IsOptional,
  IsString,
  IsUrl,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';

/*
 * Request bodies and query strings for /api/expenses (Module 15).
 * Unknown fields are rejected (see main.ts). Field names and messages match the frontend
 * (Expense in data/expenses/expenses.ts and the Add Expense form).
 */

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const emptyToUndefined = ({ value }: { value: unknown }) =>
  typeof value === 'string' && value.trim() === '' ? undefined : typeof value === 'string' ? value.trim() : value;
/** Query strings are text: "true" / "false" become real booleans, anything else is refused by @IsBoolean. */
const toBoolean = ({ obj, key }: { obj: Record<string, unknown>; key: string }) =>
  obj[key] === 'true' ? true : obj[key] === 'false' ? false : obj[key];

/** Same words, in the same order, as expenseCategories in the frontend. */
export const EXPENSE_CATEGORIES = [
  'Transport',
  'Utilities',
  'Salaries',
  'Rent',
  'Maintenance',
  'Delivery',
  'Other',
] as const;
export type ExpenseCategoryLabel = (typeof EXPENSE_CATEGORIES)[number];

/** Same words as ExpensePaymentMethod in the frontend. */
export const EXPENSE_METHODS = ['Cash', 'Bank', 'Card'] as const;
export type ExpenseMethodLabel = (typeof EXPENSE_METHODS)[number];

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_ONLY = /^\d{4}-(0[1-9]|1[0-2])$/;
const MAX_AMOUNT = 99_999_999.99;
const CATEGORY_MESSAGE = `Category must be one of: ${EXPENSE_CATEGORIES.join(', ')}.`;
const METHOD_MESSAGE = 'Paid via must be Cash, Bank or Card.';

/** POST /api/expenses — the Add Expense form. */
export class CreateExpenseDto {
  /** YYYY-MM-DD, not in the future. Default today. */
  @IsOptional()
  @Transform(emptyToUndefined)
  @Matches(DATE_ONLY, { message: 'Expense date must look like 2026-12-23.' })
  @IsISO8601({ strict: true }, { message: 'Enter a valid expense date.' })
  date?: string;

  @IsIn(EXPENSE_CATEGORIES, { message: CATEGORY_MESSAGE })
  category: ExpenseCategoryLabel;

  @Transform(trim)
  @IsString()
  @MinLength(3, { message: 'Please describe the expense.' })
  @MaxLength(200)
  description: string;

  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'Enter an amount greater than zero.' })
  @Min(0.01, { message: 'Enter an amount greater than zero.' })
  @Max(MAX_AMOUNT)
  amount: number;

  @IsIn(EXPENSE_METHODS, { message: METHOD_MESSAGE })
  paidVia: ExpenseMethodLabel;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(1000)
  notes?: string;

  /** Receipt file name, shown in the expenses table. */
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(255)
  receiptName?: string;

  /** Link to the receipt image or PDF (file storage is added later). Empty = none. */
  @IsOptional()
  @Transform(trim)
  @IsString()
  @ValidateIf((_object, value) => value !== '')
  @IsUrl({ require_tld: false, require_protocol: true }, { message: 'Enter a valid receipt file link.' })
  @MaxLength(1000)
  receiptUrl?: string;
}

/** POST /api/expenses/:id/reverse — undo a wrong expense. Nothing is deleted. */
export class ReverseExpenseDto {
  @Transform(trim)
  @IsString()
  @MinLength(5, { message: 'Please enter a clear reason.' })
  @MaxLength(500)
  reason: string;
}

/** GET /api/expenses?search=&month=&category=&paidVia=&from=&to=&includeReversed=&limit= — all optional. */
export class ListExpensesQuery {
  /** Part of the description, notes or reference. */
  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(100)
  search?: string;

  /** YYYY-MM: the whole month. Use month, or from / to, not both. */
  @IsOptional()
  @Matches(MONTH_ONLY, { message: 'month must look like 2026-12.' })
  month?: string;

  @IsOptional()
  @IsIn(EXPENSE_CATEGORIES, { message: CATEGORY_MESSAGE })
  category?: ExpenseCategoryLabel;

  @IsOptional()
  @IsIn(EXPENSE_METHODS, { message: METHOD_MESSAGE })
  paidVia?: ExpenseMethodLabel;

  @IsOptional()
  @Matches(DATE_ONLY, { message: 'from must look like 2026-12-01.' })
  @IsISO8601({ strict: true }, { message: 'Enter a valid from date.' })
  from?: string;

  @IsOptional()
  @Matches(DATE_ONLY, { message: 'to must look like 2026-12-31.' })
  @IsISO8601({ strict: true }, { message: 'Enter a valid to date.' })
  to?: string;

  /** true = also show reversed expenses (marked "reversed"). Default: only expenses that count. */
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean({ message: 'includeReversed must be true or false.' })
  includeReversed?: boolean;

  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' && value !== '' ? Number(value) : value))
  @IsInt({ message: 'limit must be a whole number.' })
  @Min(1)
  @Max(5000)
  limit?: number;
}

/** GET /api/expenses/summary?month= — default: this month. */
export class ExpenseSummaryQuery {
  @IsOptional()
  @Matches(MONTH_ONLY, { message: 'month must look like 2026-12.' })
  month?: string;
}