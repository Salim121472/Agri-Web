import { authApi } from "@/redux/services/authApi";
import type {
  ApiProduct,
  ProductInput,
  ProductStatusRequest,
  PublicProduct,
  UpdateProductRequest,
} from "@/types/products";

/*
 * Module 5 — Products API.
 * injectEndpoints adds these to the same API as auth, so they share the base URL,
 * the "Authorization: Bearer" header and the automatic token refresh in authApi.ts.
 *
 * Products show their category, brand and manufacturer names, so the product lists
 * also reload when a category, brand or manufacturer is changed (those tags).
 */
export const productsApi = authApi
  .enhanceEndpoints({ addTagTypes: ["Product", "Category", "Brand"] })
  .injectEndpoints({
    endpoints: (builder) => ({
      // ─── Read (staff) ──────────────────────────────────────────────────
      /** Every product; cost price only for roles with "products.cost". */
      getProducts: builder.query<ApiProduct[], void>({
        query: () => "/products",
        providesTags: ["Product", "Category", "Brand"],
      }),

      // ─── Read (public website, no sign-in) ─────────────────────────────
      /** Active, published and label-verified products only. */
      getPublicProducts: builder.query<PublicProduct[], void>({
        query: () => "/public/products",
        providesTags: ["Product", "Category", "Brand"],
      }),

      // ─── Write (needs "products.manage") ───────────────────────────────
      createProduct: builder.mutation<ApiProduct, ProductInput>({
        query: (body) => ({ url: "/products", method: "POST", body }),
        invalidatesTags: ["Product"],
      }),

      updateProduct: builder.mutation<ApiProduct, UpdateProductRequest>({
        query: ({ id, ...body }) => ({ url: `/products/${id}`, method: "PATCH", body }),
        invalidatesTags: ["Product"],
      }),

      setProductStatus: builder.mutation<ApiProduct, ProductStatusRequest>({
        query: ({ id, isActive }) => ({ url: `/products/${id}/status`, method: "PATCH", body: { isActive } }),
        invalidatesTags: ["Product"],
      }),
    }),
  });

export const {
  useGetProductsQuery,
  useGetPublicProductsQuery,
  useCreateProductMutation,
  useUpdateProductMutation,
  useSetProductStatusMutation,
} = productsApi;