/*
 * Module 20 API shapes (NestJS /api/public/storefront).
 * They match backend/src/storefront/storefront.service.ts and public-stock.ts.
 */

/** GET /api/public/storefront/stock — one row per public product. */
export type PublicStockRow = {
  productId: string;
  /** Can be ordered: there is stock that is not expired. */
  available: boolean;
  /** Ready to show, e.g. "In stock" or "Low stock". */
  label: string;
  /** Only sent when the shop shows exact quantities; otherwise null. */
  quantity: number | null;
};

/** GET /api/public/storefront/sections — product ids in display order. */
export type StorefrontSections = {
  featured: string[];
  popular: string[];
  newArrivals: string[];
};