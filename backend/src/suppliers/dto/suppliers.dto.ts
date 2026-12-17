import { PartialType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEmail, IsIn, IsNumber, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength, ValidateIf } from 'class-validator';

/*
 * Request bodies and query strings for /api/suppliers (Module 8).
 * Unknown fields are rejected (see main.ts). Field names match the frontend
 * Supplier (data/suppliers/suppliers.ts), so the form can send its values as they are.
 */

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

/** Emails are always saved in lowercase. */
const lowerTrim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim().toLowerCase() : value);

/** Same status words as the frontend. */
export const SUPPLIER_STATUSES = ['Active', 'Inactive'] as const;
export type SupplierStatusLabel = (typeof SUPPLIER_STATUSES)[number];

/** Same pattern as the frontend form: digits, spaces, + ( ) - (7–20 characters). */
const PHONE = /^\+?[0-9\s()-]{7,20}$/;
const MAX_AMOUNT = 99_999_999.99;

// ─── Add / edit supplier ─────────────────────────────────────────────────────

/**
 * Add Supplier. Required: name and phone.
 * Purchases, payable balance and products supplied are not sent: they are calculated
 * from purchases (Module 9), supplier payments (Module 13) and supplier returns (Module 14).
 */
export class CreateSupplierDto {
  @Transform(trim)
  @IsString()
  @MinLength(2, { message: 'Please enter a valid supplier name.' })
  @MaxLength(120)
  name: string;

  /** Company / firm name, when different from the supplier name. Empty = none. */
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(120)
  company?: string;

  @Transform(trim)
  @IsString()
  @Matches(PHONE, { message: 'Please enter a valid phone number.' })
  phone: string;

  /** Empty = none. */
  @IsOptional()
  @Transform(trim)
  @IsString()
  @ValidateIf((_object, value) => value !== '')
  @Matches(PHONE, { message: 'Please enter a valid WhatsApp number.' })
  whatsapp?: string;

  /** Empty = none. */
  @IsOptional()
  @Transform(lowerTrim)
  @IsString()
  @ValidateIf((_object, value) => value !== '')
  @IsEmail({}, { message: 'Please enter a valid email address.' })
  @MaxLength(254)
  email?: string;

  /** Empty = none. */
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(300)
  address?: string;

  /** Amount already owed when the supplier was added to the system. Default 0. */
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'Opening payable must be zero or greater.' })
  @Min(0, { message: 'Opening payable must be zero or greater.' })
  @Max(MAX_AMOUNT)
  openingPayable?: number;

  /** Default: Active. */
  @IsOptional()
  @IsIn(SUPPLIER_STATUSES, { message: 'Status must be Active or Inactive.' })
  status?: SupplierStatusLabel;
}

/** Edit Supplier: send only the fields that change ("" clears an optional field). */
export class UpdateSupplierDto extends PartialType(CreateSupplierDto) {}

/** PATCH /api/suppliers/:id/status — Activate / Deactivate. */
export class UpdateSupplierStatusDto {
  @IsIn(SUPPLIER_STATUSES, { message: 'Status must be Active or Inactive.' })
  status: SupplierStatusLabel;
}

// ─── List ────────────────────────────────────────────────────────────────────

/** GET /api/suppliers?search=&status= — both optional. */
export class ListSuppliersQuery {
  /** Name, company, phone, WhatsApp or email. */
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(120)
  search?: string;

  @IsOptional()
  @IsIn(SUPPLIER_STATUSES, { message: 'Status must be Active or Inactive.' })
  status?: SupplierStatusLabel;
}