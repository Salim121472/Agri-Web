import { authApi } from "@/redux/services/authApi";
import type {
  PublicSearchFilters,
  PublicSearchProduct,
  SearchFilterChoices,
  SearchPage,
  StaffSearchFilters,
  StaffSearchProduct,
} from "@/types/search";

/*
 * Module 21 — Search API.
 * injectEndpoints adds these to the same API as auth, so they share the base URL,
 * the "Authorization: Bearer" header and the automatic token refresh in authApi.ts.
 *
 * The API sends one page of results at a time. An infinite query keeps the pages that are
 * already loaded and adds the next one (see hooks/useProductSearch.ts).
 *
 * Tags: a changed product, category, brand, stock, sale or setting loads the results again.
 */

/** Starts at page 1. No next page after the last one. */
const paging = {
  initialPageParam: 1,
  getNextPageParam: (last: { page: number; totalPages: number }) =>
    last.page < last.totalPages ? last.page + 1 : undefined,
};

export const searchApi = authApi
  .enhanceEndpoints({
    addTagTypes: ["Product", "Category", "Brand", "Batch", "Inventory", "Sale", "BusinessSetting"],
  })
  .injectEndpoints({
    endpoints: (builder) => ({
      // ─── Public website, no sign-in ────────────────────────────────────
      searchPublicProducts: builder.infiniteQuery<SearchPage<PublicSearchProduct>, PublicSearchFilters, number>({
        infiniteQueryOptions: paging,
        query: ({ queryArg, pageParam }) => ({ url: "/public/search", params: { ...queryArg, page: pageParam } }),
        providesTags: ["Product", "Category", "Brand", "Batch", "Inventory", "Sale", "BusinessSetting"],
      }),

      getPublicSearchFilters: builder.query<SearchFilterChoices, void>({
        query: () => "/public/search/filters",
        providesTags: ["Product", "Category", "Brand"],
      }),

      // ─── Staff (needs "products.view") ─────────────────────────────────
      searchStaffProducts: builder.infiniteQuery<SearchPage<StaffSearchProduct>, StaffSearchFilters, number>({
        infiniteQueryOptions: paging,
        query: ({ queryArg, pageParam }) => ({ url: "/search", params: { ...queryArg, page: pageParam } }),
        providesTags: ["Product", "Category", "Brand", "Batch", "Inventory", "Sale"],
      }),

      getStaffSearchFilters: builder.query<SearchFilterChoices, void>({
        query: () => "/search/filters",
        providesTags: ["Product", "Category", "Brand"],
      }),
    }),
  });

export const {
  useSearchPublicProductsInfiniteQuery,
  useGetPublicSearchFiltersQuery,
  useSearchStaffProductsInfiniteQuery,
  useGetStaffSearchFiltersQuery,
} = searchApi;