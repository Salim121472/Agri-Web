import { PartialType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

/*
 * Request bodies and query strings for /api/products and /api/public/products (Module 5).
 * Unknown fields are rejected (see main.ts). Field names match the frontend Product
 * (data/products/products.ts), so the form can send its values as they are.
 */

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

/** SKU is always saved in uppercase. */
const upperTrim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim().toUpperCase() : value);

/** "" (the frontend's "None") becomes null. */
const emptyToNull = ({ value }: { value: unknown }) => (value === '' ? null : value);

/** Query strings arrive as text: "true" / "false" → boolean. */
const toBoolean = ({ value }: { value: unknown }) => (value === 'true' ? true : value === 'false' ? false : value);

/** Same list as productUnits in the frontend (data/products/products.ts). */
export const PRODUCT_UNITS = ['Bottle', 'Bag', 'Pack', 'Box', 'Can', 'Piece'] as const;

export const MAX_PRODUCT_IMAGES = 4;

const MAX_PRICE = 99_999_999.99;

// ─── Add / edit product ──────────────────────────────────────────────────────

/**
 * Add Product. Required: name, SKU, category, pack size, unit, selling price and low-stock level.
 * Stock is not sent: it comes from purchases and batches (Modules 6, 7 and 9).
 */
export class CreateProductDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'Product name is required.' })
  @MaxLength(120)
  name: string;

  @Transform(upperTrim)
  @IsString()
  @IsNotEmpty({ message: 'SKU is required.' })
  @MaxLength(40)
  @Matches(/^[A-Z0-9][A-Z0-9\-_./]*$/, { message: 'SKU may only use letters, numbers and - _ . /' })
  sku: string;

  /** Empty = no barcode. */
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(64)
  @Matches(/^[A-Za-z0-9-]*$/, { message: 'Barcode may only use letters, numbers and -' })
  barcode?: string;

  @IsUUID('all', { message: 'Choose a valid category.' })
  categoryId: string;

  /** Empty / null = no brand. */
  @IsOptional()
  @Transform(emptyToNull)
  @IsUUID('all', { message: 'Choose a valid brand.' })
  brandId?: string | null;

  /** Empty / null = no manufacturer. When the brand has a manufacturer, it must be that one. */
  @IsOptional()
  @Transform(emptyToNull)
  @IsUUID('all', { message: 'Choose a valid manufacturer.' })
  manufacturerId?: string | null;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(160)
  activeIngredient?: string;

  /** Target crop, e.g. "Cotton, Wheat". */
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(160)
  crop?: string;

  /** Target pest / weed / disease, e.g. "Whitefly". */
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(160)
  problem?: string;

  /** Pack size, e.g. "500 ml". */
  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'Pack size is required.' })
  @MaxLength(40)
  pack: string;

  @IsIn(PRODUCT_UNITS, { message: `Unit must be one of: ${PRODUCT_UNITS.join(', ')}.` })
  unit: (typeof PRODUCT_UNITS)[number];

  /** Purchase cost. Only roles with "products.cost" may send it. */
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'Enter a valid purchase price.' })
  @Min(0, { message: 'Purchase price cannot be negative.' })
  @Max(MAX_PRICE)
  costPrice?: number;

  /** Selling price. */
  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'Enter a valid selling price.' })
  @Min(0.01, { message: 'Selling price must be more than 0.' })
  @Max(MAX_PRICE)
  price: number;

  @IsInt({ message: 'Enter a valid low-stock level.' })
  @Min(0, { message: 'Low-stock level cannot be negative.' })
  @Max(1_000_000)
  lowStockLevel: number;

  /** Description and approved usage / label information. */
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(5000)
  description?: string;

  /** Active = sellable in POS and website. Inactive = hidden, history kept. Default: active. */
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  /** Show on the website. Only works when the product is active and label-verified. */
  @IsOptional()
  @IsBoolean()
  isPublished?: boolean;

  /** Label information was checked against the approved manufacturer label. */
  @IsOptional()
  @IsBoolean()
  labelVerified?: boolean;

  /** Homepage "Featured products". */
  @IsOptional()
  @IsBoolean()
  isFeatured?: boolean;

  /** Image URLs in display order (up to 4). Sending the list replaces all images. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_PRODUCT_IMAGES, { message: `A product can have up to ${MAX_PRODUCT_IMAGES} images.` })
  @IsString({ each: true })
  @IsNotEmpty({ each: true })
  @MaxLength(500, { each: true })
  images?: string[];
}

/** Edit Product: send only the fields that change. */
export class UpdateProductDto extends PartialType(CreateProductDto) {}

/** PATCH /api/products/:id/status — Activate / Deactivate. */
export class UpdateProductStatusDto {
  @IsBoolean({ message: 'isActive must be true or false.' })
  isActive: boolean;
}

// ─── Lists ───────────────────────────────────────────────────────────────────

/** GET /api/products?search=&categoryId=&brandId=&manufacturerId=&isActive= — all optional. */
export class ListProductsQuery {
  /** Name, SKU, barcode or active ingredient. */
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(120)
  search?: string;

  /** A top-level category also includes its subcategories. */
  @IsOptional()
  @IsUUID('all', { message: 'Choose a valid category.' })
  categoryId?: string;

  @IsOptional()
  @IsUUID('all', { message: 'Choose a valid brand.' })
  brandId?: string;

  @IsOptional()
  @IsUUID('all', { message: 'Choose a valid manufacturer.' })
  manufacturerId?: string;

  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean({ message: 'isActive must be true or false.' })
  isActive?: boolean;
}

/** GET /api/public/products?categoryId=&brandId=&manufacturerId=&featured= — all optional. */
export class ListPublicProductsQuery {
  /** A top-level category also includes its subcategories. */
  @IsOptional()
  @IsUUID('all', { message: 'Choose a valid category.' })
  categoryId?: string;

  @IsOptional()
  @IsUUID('all', { message: 'Choose a valid brand.' })
  brandId?: string;

  @IsOptional()
  @IsUUID('all', { message: 'Choose a valid manufacturer.' })
  manufacturerId?: string;

  /** true = homepage "Featured products" only. */
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean({ message: 'featured must be true or false.' })
  featured?: boolean;
}