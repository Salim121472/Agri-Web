import type { Product } from "@/data/products/products";

/*
 * Module 5 API shapes (NestJS /api/products and /api/public/products).
 * They match backend/src/products/products.service.ts and dto/products.dto.ts.
 */

/**
 * GET /api/products — the frontend Product plus ids and images.
 * `costPrice` is only sent to roles with "products.cost".
 * `stock` is 0 from the API until Modules 6–7 are connected.
 */
export type ApiProduct = Omit<Product, "costPrice"> & {
  costPrice?: number;
  categoryId: string;
  brandId: string | null;
  manufacturerId: string | null;
  images: string[];
  createdAt: string;
  updatedAt: string;
};

/** GET /api/public/products — no cost price, barcode, low-stock level or status fields. */
export type PublicProduct = Omit<
  ApiProduct,
  "costPrice" | "barcode" | "lowStockLevel" | "stock" | "isActive" | "isPublished" | "labelVerified" | "updatedAt"
> & {
  categorySlug: string;
};

/** POST /api/products — the Add Product form. Stock is never sent. */
export type ProductInput = {
  name: string;
  sku: string;
  barcode?: string;
  categoryId: string;
  /** null = no brand. */
  brandId?: string | null;
  /** null = no manufacturer. */
  manufacturerId?: string | null;
  activeIngredient?: string;
  crop?: string;
  problem?: string;
  pack: string;
  unit: string;
  /** Only roles with "products.cost" may send it. */
  costPrice?: number;
  price: number;
  lowStockLevel: number;
  description?: string;
  isActive?: boolean;
  isPublished?: boolean;
  labelVerified?: boolean;
  isFeatured?: boolean;
  /** Image URLs (up to 4). Sending the list replaces all images. */
  images?: string[];
};

/** PATCH /api/products/:id — only the fields that change. */
export type UpdateProductRequest = Partial<ProductInput> & { id: string };

/** PATCH /api/products/:id/status — Activate / Deactivate. */
export type ProductStatusRequest = {
  id: string;
  isActive: boolean;
};