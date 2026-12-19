import { PartialType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEmail, IsIn, IsNumber, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength, ValidateIf } from 'class-validator';

/*
 * Request bodies and query strings for /api/customers (Module 10).
 * Unknown fields are rejected (see main.ts). Field names match the frontend
 * Customer (data/customers/customers.ts), so the form can send its values as they are.
 */

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

/** Emails are always saved in lowercase. */
const lowerTrim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim().toLowerCase() : value);

/** Same status words as the frontend. */
export const CUSTOMER_STATUSES = ['Active', 'Inactive'] as const;
export type CustomerStatusLabel = (typeof CUSTOMER_STATUSES)[number];

/** Same pattern as the frontend form: digits, spaces, + ( ) - (7–20 characters). */
const PHONE = /^\+?[0-9\s()-]{7,20}$/;
const MAX_AMOUNT = 99_999_999.99;

// ─── Add / edit customer ─────────────────────────────────────────────────────

/**
 * Add Customer. Required: name, phone and village / area.
 * Total purchases, last purchase and outstanding balance are not sent: they are
 * calculated from sales (Module 11) and the credit ledger (Module 12).
 */
export class CreateCustomerDto {
  @Transform(trim)
  @IsString()
  @MinLength(2, { message: "Please enter the customer's name." })
  @MaxLength(120)
  name: string;

  /** Unique: two customers cannot share a phone number (spaces, +, ( ) and - are ignored). */
  @Transform(trim)
  @IsString()
  @Matches(PHONE, { message: 'Please enter a valid phone number.' })
  phone: string;

  /** Village / area. */
  @Transform(trim)
  @IsString()
  @MinLength(1, { message: 'Please enter the village / area.' })
  @MaxLength(120)
  area: string;

  /** Empty = none. */
  @IsOptional()
  @Transform(lowerTrim)
  @IsString()
  @ValidateIf((_object, value) => value !== '')
  @IsEmail({}, { message: 'Please enter a valid email.' })
  @MaxLength(254)
  email?: string;

  /** Empty = none. */
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(300)
  address?: string;

  /** Maximum unpaid credit (udhaar) allowed. 0 = no credit. Default 0. */
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'Credit limit must be zero or more.' })
  @Min(0, { message: 'Credit limit must be zero or more.' })
  @Max(MAX_AMOUNT)
  creditLimit?: number;

  /** Default: Active. */
  @IsOptional()
  @IsIn(CUSTOMER_STATUSES, { message: 'Status must be Active or Inactive.' })
  status?: CustomerStatusLabel;

  /** Empty = none. */
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(1000)
  notes?: string;
}

/** Edit Customer: send only the fields that change ("" clears an optional field). */
export class UpdateCustomerDto extends PartialType(CreateCustomerDto) {}

/** PATCH /api/customers/:id/status — Activate / Deactivate. */
export class UpdateCustomerStatusDto {
  @IsIn(CUSTOMER_STATUSES, { message: 'Status must be Active or Inactive.' })
  status: CustomerStatusLabel;
}

// ─── List ────────────────────────────────────────────────────────────────────

/** GET /api/customers?search=&status=&area= — all optional. */
export class ListCustomersQuery {
  /** Name, phone, village / area or email. */
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(120)
  search?: string;

  @IsOptional()
  @IsIn(CUSTOMER_STATUSES, { message: 'Status must be Active or Inactive.' })
  status?: CustomerStatusLabel;

  /** Customers from one village / area (exact match, upper / lower case ignored). */
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(120)
  area?: string;
}