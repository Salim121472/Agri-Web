import { authApi } from "@/redux/services/authApi";
import type { Brand, Manufacturer } from "@/data/brands/brands";
import type {
  BrandInput,
  ManufacturerInput,
  PublicBrand,
  PublicManufacturer,
  RecordStatusRequest,
  UpdateBrandRequest,
  UpdateManufacturerRequest,
} from "@/types/brands";

/*
 * Module 4 — Brands & Manufacturers API.
 * injectEndpoints adds these to the same API as auth, so they share the base URL,
 * the "Authorization: Bearer" header and the automatic token refresh in authApi.ts.
 *
 * Brands show their manufacturer's name, so one "Brand" tag covers both lists:
 * any change reloads brands and manufacturers everywhere (admin, product form, website).
 */
export const brandsApi = authApi
  .enhanceEndpoints({ addTagTypes: ["Brand"] })
  .injectEndpoints({
    endpoints: (builder) => ({
      // ─── Read (staff) ──────────────────────────────────────────────────
      getBrands: builder.query<Brand[], void>({
        query: () => "/brands",
        providesTags: ["Brand"],
      }),

      getManufacturers: builder.query<Manufacturer[], void>({
        query: () => "/manufacturers",
        providesTags: ["Brand"],
      }),

      // ─── Read (public website, no sign-in) ─────────────────────────────
      getPublicBrands: builder.query<Brand[], void>({
        query: () => "/public/brands",
        // Every public record is active; the screens expect a status.
        transformResponse: (items: PublicBrand[]) =>
          items.map((item) => ({ ...item, status: "Active" as const })),
        providesTags: ["Brand"],
      }),

      getPublicManufacturers: builder.query<Manufacturer[], void>({
        query: () => "/public/manufacturers",
        transformResponse: (items: PublicManufacturer[]) =>
          items.map((item) => ({ ...item, status: "Active" as const })),
        providesTags: ["Brand"],
      }),

      // ─── Write (needs "products.manage") ───────────────────────────────
      createBrand: builder.mutation<Brand, BrandInput>({
        query: (body) => ({ url: "/brands", method: "POST", body }),
        invalidatesTags: ["Brand"],
      }),

      updateBrand: builder.mutation<Brand, UpdateBrandRequest>({
        query: ({ id, ...body }) => ({ url: `/brands/${id}`, method: "PATCH", body }),
        invalidatesTags: ["Brand"],
      }),

      setBrandStatus: builder.mutation<Brand, RecordStatusRequest>({
        query: ({ id, status }) => ({ url: `/brands/${id}/status`, method: "PATCH", body: { status } }),
        invalidatesTags: ["Brand"],
      }),

      createManufacturer: builder.mutation<Manufacturer, ManufacturerInput>({
        query: (body) => ({ url: "/manufacturers", method: "POST", body }),
        invalidatesTags: ["Brand"],
      }),

      updateManufacturer: builder.mutation<Manufacturer, UpdateManufacturerRequest>({
        query: ({ id, ...body }) => ({ url: `/manufacturers/${id}`, method: "PATCH", body }),
        invalidatesTags: ["Brand"],
      }),

      setManufacturerStatus: builder.mutation<Manufacturer, RecordStatusRequest>({
        query: ({ id, status }) => ({ url: `/manufacturers/${id}/status`, method: "PATCH", body: { status } }),
        invalidatesTags: ["Brand"],
      }),
    }),
  });

export const {
  useGetBrandsQuery,
  useGetManufacturersQuery,
  useGetPublicBrandsQuery,
  useGetPublicManufacturersQuery,
  useCreateBrandMutation,
  useUpdateBrandMutation,
  useSetBrandStatusMutation,
  useCreateManufacturerMutation,
  useUpdateManufacturerMutation,
  useSetManufacturerStatusMutation,
} = brandsApi;