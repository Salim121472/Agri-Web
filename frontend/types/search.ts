import type { StockState } from "@/data/products/products";
import type { PublicStockRow } from "@/types/storefront";
import type { ApiProduct, PublicProduct } from "@/types/products";

/*
 * Module 21 API shapes (NestJS /api/public/search and /api/search).
 * They match backend/src/search/search.service.ts and dto/search.dto.ts.
 */

/** Filters of the shop page. A filter that is undefined is not sent. */
export type PublicSearchFilters = {
  q?: string;
  category?: string;
  brand?: string;
  manufacturer?: string;
  crop?: string;
  problem?: string;
  activeIngredient?: string;
  pack?: string;
  availability?: "In stock" | "Out of stock";
};

/** Filters of the staff Products page. */
export type StaffSearchFilters = Omit<PublicSearchFilters, "availability"> & {
  availability?: StockState;
  isActive?: boolean;
};

/** One page of results. */
export type SearchPage<T> = {
  /** Products that match, on all pages. */
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  items: T[];
};

/** GET /api/public/search — a public product with its stock text. */
export type PublicSearchProduct = PublicProduct & { stock: Omit<PublicStockRow, "productId"> };

/** GET /api/search — a staff product; `stock` is the quantity that can be sold now. */
export type StaffSearchProduct = ApiProduct & { stockState: StockState };

/** GET /api/public/search/filters and GET /api/search/filters — the choices of each filter list. */
export type SearchFilterChoices = {
  /** `label` shows the parent too: "Fertilizers › Foliar Fertilizers". */
  categories: { name: string; label: string }[];
  brands: string[];
  manufacturers: string[];
  crops: string[];
  problems: string[];
  activeIngredients: string[];
  packs: string[];
};