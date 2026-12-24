import { authApi } from "@/redux/services/authApi";
import type { DashboardResponse } from "@/types/dashboard";

/*
 * Module 16 — Dashboard API (every signed-in role; money figures only with "reports.financial").
 * injectEndpoints adds this to the same API as auth, so it shares the base URL,
 * the "Authorization: Bearer" header and the automatic token refresh in authApi.ts.
 *
 * Tags: the dashboard is calculated from other records, so it carries their tags. A sale,
 * stock change, purchase, payment or return saved on another page makes it load again.
 */
export const dashboardApi = authApi
  .enhanceEndpoints({
    addTagTypes: ["Sale", "Return", "Batch", "Product", "Customer", "CreditEntry", "Supplier", "SupplierPayment", "Purchase"],
  })
  .injectEndpoints({
    endpoints: (builder) => ({
      /** Today's figures, 7-day trend, stock alerts, recent sales and best sellers. */
      getDashboard: builder.query<DashboardResponse, void>({
        query: () => "/dashboard",
        providesTags: ["Sale", "Return", "Batch", "Product", "Customer", "CreditEntry", "Supplier", "SupplierPayment", "Purchase"],
      }),
    }),
  });

export const { useGetDashboardQuery } = dashboardApi;