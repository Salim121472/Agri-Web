import { authApi } from "@/redux/services/authApi";
import type {
  ReportExportRequest,
  ReportQuery,
  ReportResponse,
  ReportTrendPoint,
} from "@/types/reports";

/*
 * Module 17 — Reports API (every route needs "reports.view").
 * injectEndpoints adds these to the same API as auth, so they share the base URL,
 * the "Authorization: Bearer" header and the automatic token refresh in authApi.ts.
 *
 * Tags: a report is calculated from other records, so it carries their tags. A sale, purchase,
 * payment, return, expense or stock change saved on another page makes an open report load again.
 */
export const reportsApi = authApi
  .enhanceEndpoints({
    addTagTypes: ["Sale", "Return", "Batch", "Inventory", "Product", "Category", "Customer", "CreditEntry", "Supplier", "SupplierPayment", "Purchase", "Expense"],
  })
  .injectEndpoints({
    endpoints: (builder) => ({
      /** One report: columns, filtered rows and summary cards. */
      getReport: builder.query<ReportResponse, ReportQuery>({
        query: ({ type, ...params }) => ({ url: `/reports/${type}`, params }),
        providesTags: ["Sale", "Return", "Batch", "Inventory", "Product", "Category", "Customer", "CreditEntry", "Supplier", "SupplierPayment", "Purchase", "Expense"],
      }),

      /** Net sales per day (completed sales − approved customer returns), oldest first. */
      getSalesTrend: builder.query<ReportTrendPoint[], number>({
        query: (days) => ({ url: "/reports/sales-trend", params: { days } }),
        providesTags: ["Sale", "Return"],
      }),

      /**
       * The same report as an Excel or PDF file. The answer is a temporary browser link (blob: URL)
       * to the file; the screen opens or downloads it. An error answer stays JSON, so its message can be shown.
       */
      exportReport: builder.mutation<string, ReportExportRequest>({
        query: ({ type, ...params }) => ({
          url: `/reports/${type}/export`,
          params,
          responseHandler: async (response) =>
            response.ok ? URL.createObjectURL(await response.blob()) : response.json(),
        }),
      }),
    }),
  });

export const {
  useGetReportQuery,
  useGetSalesTrendQuery,
  useExportReportMutation,
} = reportsApi;