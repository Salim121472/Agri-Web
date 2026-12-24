import { authApi } from "@/redux/services/authApi";
import type { PublicStockRow, StorefrontSections } from "@/types/storefront";

/*
 * Module 20 — Public website API (no sign-in needed, read only).
 * The products themselves come from GET /api/public/products (productsApi.ts).
 *
 * The tags reload both when signed-in staff change products, stock or sales in the same browser.
 */
export const storefrontApi = authApi
  .enhanceEndpoints({ addTagTypes: ["Product", "Category", "Batch", "Inventory", "Sale"] })
  .injectEndpoints({
    endpoints: (builder) => ({
      /** In stock or not, for every public product. */
      getPublicStock: builder.query<PublicStockRow[], void>({
        query: () => "/public/storefront/stock",
        providesTags: ["Product", "Category", "Batch", "Inventory", "Sale"],
      }),

      /** Featured, popular and new products of the homepage. */
      getStorefrontSections: builder.query<StorefrontSections, void>({
        query: () => "/public/storefront/sections",
        providesTags: ["Product", "Category", "Batch", "Inventory", "Sale"],
      }),
    }),
  });

export const { useGetPublicStockQuery, useGetStorefrontSectionsQuery } = storefrontApi;