import { PartialType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsIn, IsInt, IsNotEmpty, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';

/*
 * Request bodies for /api/categories (Module 3). Unknown fields are rejected (see main.ts).
 * Status uses the same words the frontend shows: "Active" / "Inactive".
 */

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

/** "" (the frontend's "No parent") becomes null = top-level category. */
const emptyToNull = ({ value }: { value: unknown }) => (value === '' ? null : value);

export const CATEGORY_STATUS_LABELS = ['Active', 'Inactive'] as const;
export type CategoryStatusLabel = (typeof CATEGORY_STATUS_LABELS)[number];

/** Add Category. Only the name is always required; the group is required for a top-level category. */
export class CreateCategoryDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'Category name is required.' })
  @MaxLength(80)
  name: string;

  /** e.g. "Crop protection". Ignored for a subcategory: it always uses its parent's group. */
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(60)
  group?: string;

  /** Parent category id. Empty / null for a top-level category. */
  @IsOptional()
  @Transform(emptyToNull)
  @IsUUID('all', { message: 'Choose a valid parent category.' })
  parentId?: string | null;

  /** URL name. Made from the name when left empty. */
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  slug?: string;

  /** Storefront order within the same level. When left empty, the category goes to the end. */
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Sort order must be a non-negative whole number.' })
  @Min(0, { message: 'Sort order must be a non-negative whole number.' })
  @Max(9999)
  sortOrder?: number;

  /** Icon or image for the public website (file name or URL). */
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(500)
  image?: string;

  @IsOptional()
  @IsIn(CATEGORY_STATUS_LABELS, { message: 'Status must be Active or Inactive.' })
  status?: CategoryStatusLabel;
}

/** Edit Category: send only the fields that change. */
export class UpdateCategoryDto extends PartialType(CreateCategoryDto) {}

/** Activate / deactivate. */
export class UpdateCategoryStatusDto {
  @IsIn(CATEGORY_STATUS_LABELS, { message: 'Status must be Active or Inactive.' })
  status: CategoryStatusLabel;
}