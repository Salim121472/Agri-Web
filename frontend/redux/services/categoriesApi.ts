import { authApi } from "@/redux/services/authApi";
import type { Category } from "@/data/categories/categories";
import type {
  CategoryInput,
  CategoryStatusRequest,
  PublicCategory,
  UpdateCategoryRequest,
} from "@/types/categories";

/*
 * Module 3 — Product Categories API.
 * injectEndpoints adds these to the same API as auth, so they share the base URL,
 * the "Authorization: Bearer" header and the automatic token refresh in authApi.ts.
 *
 * Every query "provides" the Category tag and every change "invalidates" it, so the
 * Categories page, the product form and the website reload the list after a save.
 */
export const categoriesApi = authApi
  .enhanceEndpoints({ addTagTypes: ["Category"] })
  .injectEndpoints({
    endpoints: (builder) => ({
      // ─── Read ──────────────────────────────────────────────────────────
      /** Staff: every category, each parent followed by its subcategories. */
      getCategories: builder.query<Category[], void>({
        query: () => "/categories",
        providesTags: ["Category"],
      }),

      /** Public website (no sign-in): only active categories, in storefront order. */
      getPublicCategories: builder.query<Category[], void>({
        query: () => "/public/categories",
        // Every public category is active; the website helpers expect a status.
        transformResponse: (items: PublicCategory[]) =>
          items.map((item) => ({ ...item, status: "Active" as const })),
        providesTags: ["Category"],
      }),

      // ─── Write (needs "products.manage") ───────────────────────────────
      createCategory: builder.mutation<Category, CategoryInput>({
        query: (body) => ({ url: "/categories", method: "POST", body }),
        invalidatesTags: ["Category"],
      }),

      updateCategory: builder.mutation<Category, UpdateCategoryRequest>({
        query: ({ id, ...body }) => ({ url: `/categories/${id}`, method: "PATCH", body }),
        invalidatesTags: ["Category"],
      }),

      setCategoryStatus: builder.mutation<Category, CategoryStatusRequest>({
        query: ({ id, status }) => ({ url: `/categories/${id}/status`, method: "PATCH", body: { status } }),
        invalidatesTags: ["Category"],
      }),
    }),
  });

export const {
  useGetCategoriesQuery,
  useGetPublicCategoriesQuery,
  useCreateCategoryMutation,
  useUpdateCategoryMutation,
  useSetCategoryStatusMutation,
} = categoriesApi;