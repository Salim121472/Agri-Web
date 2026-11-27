import type { Brand, Manufacturer, RecordStatus } from "@/data/brands/brands";

/*
 * Module 4 API shapes (NestJS /api/brands, /api/manufacturers and /api/public/...).
 * They match backend/src/brands/brands.service.ts and dto/brands.dto.ts.
 */

/** POST /api/manufacturers — name and country are required. */
export type ManufacturerInput = {
  name: string;
  country: string;
  phone?: string;
  email?: string;
  status?: RecordStatus;
};

/** PATCH /api/manufacturers/:id — only the fields that change. */
export type UpdateManufacturerRequest = Partial<ManufacturerInput> & { id: string };

/** POST /api/brands — the owner manufacturer is optional (null = none). */
export type BrandInput = {
  name: string;
  manufacturerId?: string | null;
  status?: RecordStatus;
};

/** PATCH /api/brands/:id — only the fields that change. */
export type UpdateBrandRequest = Partial<BrandInput> & { id: string };

/** PATCH /api/brands/:id/status and /api/manufacturers/:id/status */
export type RecordStatusRequest = {
  id: string;
  status: RecordStatus;
};

/** GET /api/public/brands — active brands only, so there is no status field. */
export type PublicBrand = Omit<Brand, "status">;

/** GET /api/public/manufacturers — active manufacturers only (no contact details). */
export type PublicManufacturer = Pick<Manufacturer, "id" | "name" | "country">;