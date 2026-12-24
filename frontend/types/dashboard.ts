import type { Sale, SalePaymentMethod } from "@/data/sales/sales";
import type { TrendPoint } from "@/types/charts";

/*
 * Module 16 API shapes (NestJS /api/dashboard).
 * They match backend/src/dashboard/dashboard.service.ts.
 */

/** A batch in stock that expires within the alert window. */
export type DashboardExpiringBatch = {
  id: string;
  productId: string;
  /** "Crop Shield 500 ml · B-2026-114" */
  product: string;
  /** YYYY-MM-DD */
  expiryDate: string;
  days: number;
  quantity: number;
};

/** One row of the Recent Sales table. */
export type DashboardSale = {
  id: string;
  invoiceNumber: string;
  date: string;
  time: string;
  customerName: string;
  total: number;
  paymentMethod: SalePaymentMethod;
  status: Sale["status"];
};

/** One row of Top-Selling Products (last 7 days). */
export type DashboardTopProduct = {
  productId: string;
  product: string;
  unitsSold: number;
  revenue: number;
};

/** Stock risk: sent to every role. */
export type DashboardStock = {
  lowStockCount: number;
  outOfStockCount: number;
  expiryWindowDays: number;
  expiringCount: number;
  expiredCount: number;
  expiring: DashboardExpiringBatch[];
};

/** Sales, profit and balances: only for roles with "reports.financial". */
export type DashboardFinancial = {
  salesToday: number;
  saleCountToday: number;
  grossProfitToday: number;
  unitsToday: number;
  receivables: number;
  overdueCustomers: number;
  payables: number;
  trend: (TrendPoint & { date: string })[];
  weekTotal: number;
  topProducts: DashboardTopProduct[];
  recentSales: DashboardSale[];
};

/** GET /api/dashboard */
export type DashboardResponse = {
  /** Today in the shop's time zone, YYYY-MM-DD. */
  date: string;
  stock: DashboardStock;
  /** null for Cashier and Inventory Staff. */
  financial: DashboardFinancial | null;
};