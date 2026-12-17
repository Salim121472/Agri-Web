import { authApi } from "@/redux/services/authApi";
import type {
  ApiSupplier,
  ApiSupplierDetails,
  SupplierInput,
  SupplierStatusRequest,
  UpdateSupplierRequest,
} from "@/types/suppliers";

/*
 * Module 8 — Suppliers API (every route needs "suppliers.view").
 * injectEndpoints adds these to the same API as auth, so they share the base URL,
 * the "Authorization: Bearer" header and the automatic token refresh in authApi.ts.
 *
 * Every query "provides" the Supplier tag and every change "invalidates" it, so the
 * supplier list, supplier profile and supplier payments reload after a save.
 */
export const suppliersApi = authApi
  .enhanceEndpoints({ addTagTypes: ["Supplier"] })
  .injectEndpoints({
    endpoints: (builder) => ({
      // ─── Read ──────────────────────────────────────────────────────────
      getSuppliers: builder.query<ApiSupplier[], void>({
        query: () => "/suppliers",
        providesTags: ["Supplier"],
      }),

      getSupplier: builder.query<ApiSupplierDetails, string>({
        query: (id) => `/suppliers/${id}`,
        providesTags: ["Supplier"],
      }),

      // ─── Write ─────────────────────────────────────────────────────────
      createSupplier: builder.mutation<ApiSupplier, SupplierInput>({
        query: (body) => ({ url: "/suppliers", method: "POST", body }),
        invalidatesTags: ["Supplier"],
      }),

      updateSupplier: builder.mutation<ApiSupplier, UpdateSupplierRequest>({
        query: ({ id, ...body }) => ({ url: `/suppliers/${id}`, method: "PATCH", body }),
        invalidatesTags: ["Supplier"],
      }),

      setSupplierStatus: builder.mutation<ApiSupplier, SupplierStatusRequest>({
        query: ({ id, status }) => ({ url: `/suppliers/${id}/status`, method: "PATCH", body: { status } }),
        invalidatesTags: ["Supplier"],
      }),
    }),
  });

export const {
  useGetSuppliersQuery,
  useGetSupplierQuery,
  useCreateSupplierMutation,
  useUpdateSupplierMutation,
  useSetSupplierStatusMutation,
} = suppliersApi;