import { Transform } from 'class-transformer';
import { IsBoolean, IsIn, IsInt, IsNotEmpty, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

import { STOCK_STATES, type StockState } from '../../inventory/dto/inventory.dto';

/*
 * Query strings for /api/public/search and /api/search (Module 21). Unknown fields are rejected
 * (see main.ts). Filter names match the shop page (ProductCatalogView in the frontend).
 * Filters use names, not ids, because the shop page and its links do: /shop?category=Herbicides
 */

/** Spaces around the text are removed. An empty filter ("All") counts as not sent. */
const cleanText = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() || undefined : value);

/** Query strings arrive as text: "2" → 2. */
const toInt = ({ value }: { value: unknown }) => (typeof value === 'string' && value !== '' ? Number(value) : value);

const toBoolean = ({ value }: { value: unknown }) => (value === 'true' ? true : value === 'false' ? false : value);

/** Customers: "In stock" = can be ordered now, so it includes products that are running low. */
export const PUBLIC_AVAILABILITY = ['In stock', 'Out of stock'] as const;

const MAX_LIMIT = 100;

/** Filters that customers and staff share. All optional. */
class SearchFilters {
  /** Every word must be found in the product, in any order: "shield 500" finds "Crop Shield 500 ml". */
  @IsOptional()
  @Transform(cleanText)
  @IsString()
  @MaxLength(120)
  q?: string;

  /** Category name. A top-level category also includes its subcategories. */
  @IsOptional()
  @Transform(cleanText)
  @IsString()
  @MaxLength(120)
  category?: string;

  @IsOptional()
  @Transform(cleanText)
  @IsString()
  @MaxLength(120)
  brand?: string;

  @IsOptional()
  @Transform(cleanText)
  @IsString()
  @MaxLength(120)
  manufacturer?: string;

  /** One crop: "Cotton" also finds a product saved with "Cotton, Wheat". */
  @IsOptional()
  @Transform(cleanText)
  @IsString()
  @MaxLength(160)
  crop?: string;

  /** Target pest, weed or disease. Works like crop. */
  @IsOptional()
  @Transform(cleanText)
  @IsString()
  @MaxLength(160)
  problem?: string;

  /** Part of the name is enough: "imida" finds "Imidacloprid". */
  @IsOptional()
  @Transform(cleanText)
  @IsString()
  @MaxLength(160)
  activeIngredient?: string;

  @IsOptional()
  @Transform(cleanText)
  @IsString()
  @MaxLength(40)
  pack?: string;

  /** Default 1. */
  @IsOptional()
  @Transform(toInt)
  @IsInt({ message: 'page must be a whole number.' })
  @Min(1, { message: 'page must be 1 or more.' })
  @Max(100_000)
  page?: number;

  /** Products per page. Default 24. */
  @IsOptional()
  @Transform(toInt)
  @IsInt({ message: 'limit must be a whole number.' })
  @Min(1, { message: 'limit must be 1 or more.' })
  @Max(MAX_LIMIT, { message: `limit can be up to ${MAX_LIMIT}.` })
  limit?: number;
}

/** GET /api/public/search */
export class PublicSearchQuery extends SearchFilters {
  @IsOptional()
  @Transform(cleanText)
  @IsIn(PUBLIC_AVAILABILITY, { message: `availability must be one of: ${PUBLIC_AVAILABILITY.join(', ')}.` })
  availability?: (typeof PUBLIC_AVAILABILITY)[number];
}

/** GET /api/search */
export class StaffSearchQuery extends SearchFilters {
  /** The same three states as the badge on the Products page, so "In stock" leaves out low stock. */
  @IsOptional()
  @Transform(cleanText)
  @IsIn(STOCK_STATES, { message: `availability must be one of: ${STOCK_STATES.join(', ')}.` })
  availability?: StockState;

  /** true = active products only, false = inactive only. Not sent = both. */
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean({ message: 'isActive must be true or false.' })
  isActive?: boolean;
}

/** GET /api/search/scan?code= */
export class ScanQuery {
  /** The whole barcode or SKU, as the scanner types it. */
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'Scan a barcode or type a SKU.' })
  @IsNotEmpty({ message: 'Scan a barcode or type a SKU.' })
  @MaxLength(64)
  code: string;
}