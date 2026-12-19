import { authApi } from "@/redux/services/authApi";
import type {
  ApiCustomer,
  ApiCustomerDetails,
  CustomerInput,
  CustomerStatusRequest,
  UpdateCustomerRequest,
} from "@/types/customers";

/*
 * Module 10 — Customers API (every route needs "customers.view").
 * injectEndpoints adds these to the same API as auth, so they share the base URL,
 * the "Authorization: Bearer" header and the automatic token refresh in authApi.ts.
 *
 * Every query "provides" the Customer tag and every change "invalidates" it, so the
 * customer list, customer profile and the POS customer list reload after a save.
 */
export const customersApi = authApi
  .enhanceEndpoints({ addTagTypes: ["Customer"] })
  .injectEndpoints({
    endpoints: (builder) => ({
      // ─── Read ──────────────────────────────────────────────────────────
      getCustomers: builder.query<ApiCustomer[], void>({
        query: () => "/customers",
        providesTags: ["Customer"],
      }),

      getCustomer: builder.query<ApiCustomerDetails, string>({
        query: (id) => `/customers/${id}`,
        providesTags: ["Customer"],
      }),

      /** Villages / areas already used, A–Z. */
      getCustomerAreas: builder.query<string[], void>({
        query: () => "/customers/areas",
        providesTags: ["Customer"],
      }),

      // ─── Write ─────────────────────────────────────────────────────────
      createCustomer: builder.mutation<ApiCustomer, CustomerInput>({
        query: (body) => ({ url: "/customers", method: "POST", body }),
        invalidatesTags: ["Customer"],
      }),

      updateCustomer: builder.mutation<ApiCustomer, UpdateCustomerRequest>({
        query: ({ id, ...body }) => ({ url: `/customers/${id}`, method: "PATCH", body }),
        invalidatesTags: ["Customer"],
      }),

      setCustomerStatus: builder.mutation<ApiCustomer, CustomerStatusRequest>({
        query: ({ id, status }) => ({ url: `/customers/${id}/status`, method: "PATCH", body: { status } }),
        invalidatesTags: ["Customer"],
      }),
    }),
  });

export const {
  useGetCustomersQuery,
  useGetCustomerQuery,
  useGetCustomerAreasQuery,
  useCreateCustomerMutation,
  useUpdateCustomerMutation,
  useSetCustomerStatusMutation,
} = customersApi;