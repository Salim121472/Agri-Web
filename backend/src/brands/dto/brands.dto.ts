import { PartialType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEmail, IsIn, IsNotEmpty, IsOptional, IsString, IsUUID, Matches, MaxLength, ValidateIf } from 'class-validator';

/*
 * Request bodies for /api/brands and /api/manufacturers (Module 4).
 * Unknown fields are rejected (see main.ts). Status uses the words the frontend
 * shows: "Active" / "Inactive".
 */

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

/** Always saved in lowercase. */
const normalizeEmail = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toLowerCase() : value;

/** "" (the frontend's "No manufacturer") becomes null. */
const emptyToNull = ({ value }: { value: unknown }) => (value === '' ? null : value);

export const RECORD_STATUS_LABELS = ['Active', 'Inactive'] as const;
export type RecordStatusLabel = (typeof RECORD_STATUS_LABELS)[number];

// ─── Manufacturers ───────────────────────────────────────────────────────────

/** Add Manufacturer: name and country are required; phone and email are optional. */
export class CreateManufacturerDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'Manufacturer name is required.' })
  @MaxLength(120)
  name: string;

  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'Country is required.' })
  @MaxLength(60)
  country: string;

  @IsOptional()
  @Transform(trim)
  @Matches(/^$|^[0-9+()\-\s]{7,20}$/, { message: 'Enter a valid phone number.' })
  phone?: string;

  @IsOptional()
  @Transform(normalizeEmail)
  @ValidateIf((_object, value) => value !== '')
  @IsEmail({}, { message: 'Please enter a valid email address.' })
  @MaxLength(254)
  email?: string;

  @IsOptional()
  @IsIn(RECORD_STATUS_LABELS, { message: 'Status must be Active or Inactive.' })
  status?: RecordStatusLabel;
}

/** Edit Manufacturer: send only the fields that change. */
export class UpdateManufacturerDto extends PartialType(CreateManufacturerDto) {}

// ─── Brands ──────────────────────────────────────────────────────────────────

/** Add Brand: the manufacturer that owns it is optional. */
export class CreateBrandDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'Please enter a brand name.' })
  @MaxLength(120)
  name: string;

  /** Owner manufacturer id. Empty / null when not known. */
  @IsOptional()
  @Transform(emptyToNull)
  @IsUUID('all', { message: 'Choose a valid manufacturer.' })
  manufacturerId?: string | null;

  @IsOptional()
  @IsIn(RECORD_STATUS_LABELS, { message: 'Status must be Active or Inactive.' })
  status?: RecordStatusLabel;
}

/** Edit Brand: send only the fields that change. */
export class UpdateBrandDto extends PartialType(CreateBrandDto) {}

// ─── Shared ──────────────────────────────────────────────────────────────────

/** Activate / deactivate a brand or a manufacturer. */
export class UpdateRecordStatusDto {
  @IsIn(RECORD_STATUS_LABELS, { message: 'Status must be Active or Inactive.' })
  status: RecordStatusLabel;
}

/** GET /api/brands?manufacturerId=&status= — both optional. */
export class ListBrandsQuery {
  @IsOptional()
  @IsUUID('all', { message: 'Choose a valid manufacturer.' })
  manufacturerId?: string;

  @IsOptional()
  @IsIn(RECORD_STATUS_LABELS, { message: 'Status must be Active or Inactive.' })
  status?: RecordStatusLabel;
}

/** GET /api/manufacturers?status= — optional. */
export class ListManufacturersQuery {
  @IsOptional()
  @IsIn(RECORD_STATUS_LABELS, { message: 'Status must be Active or Inactive.' })
  status?: RecordStatusLabel;
}