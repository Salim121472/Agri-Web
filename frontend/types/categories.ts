import type { Category, CategoryStatus } from "@/data/categories/categories";

/*
 * Module 3 API shapes (NestJS /api/categories and /api/public/categories).
 * They match backend/src/categories/categories.service.ts and dto/categories.dto.ts.
 */

/** POST /api/categories — Add Category. A subcategory takes its parent's group. */
export type CategoryInput = {
  name: string;
  group?: string;
  /** Empty / null for a top-level category. */
  parentId?: string | null;
  /** Made from the name when left empty. */
  slug?: string;
  /** New categories go to the end of their level when left empty. */
  sortOrder?: number;
  image?: string;
  status?: CategoryStatus;
};

/** PATCH /api/categories/:id — only the fields that change. */
export type UpdateCategoryRequest = Partial<CategoryInput> & { id: string };

/** PATCH /api/categories/:id/status */
export type CategoryStatusRequest = {
  id: string;
  status: CategoryStatus;
};

/** GET /api/public/categories — only active categories, so there is no status field. */
export type PublicCategory = Omit<Category, "status">;