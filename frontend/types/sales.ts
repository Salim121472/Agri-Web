import type { SalePaymentMethod } from "@/data/sales/sales";

/*
 * Module 11 API shapes (NestJS /api/sales).
 * They match backend/src/sales/sales.service.ts and dto/sales.dto.ts.
 */

/** One batch a sale line took its units from (FEFO). `unitCost` only for roles with "products.cost". */
export type ApiSaleAllocation = {
  batchId: string;
  batchNumber: string;
  expiryDate: string;
  quantity: number;
  unitCost?: number;
};

export type ApiSaleItem = {
  id: string;
  productId: string;
  /** Product name and pack at the time of sale, e.g. "Confidor 500 ml". */
  name: string;
  productSku: string;
  productUnit: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  allocations: ApiSaleAllocation[];
};

/** One sale from GET /api/sales or GET /api/sales/:id. */
export type ApiSale = {
  id: string;
  invoiceNumber: string;
  date: string;
  time: string;
  customerId: string | null;
  customerName: string;
  customerPhone?: string;
  customerArea?: string;
  items: ApiSaleItem[];
  discount: number;
  /** Delivery charge and order number, only for the sale of an online order (Module 23). */
  deliveryFee?: number;
  orderNumber?: string;
  paymentMethod: SalePaymentMethod;
  paidAmount: number;
  dueDate?: string;
  status: "Completed" | "Cancelled";
  notes?: string;
  subtotal: number;
  total: number;
  creditAmount: number;
  totalQuantity: number;
  /** Only for roles with "products.cost". */
  cost?: number;
  grossProfit?: number;
  cashier: string | null;
  cancelledAt?: string;
  cancelledBy?: string;
  cancelReason?: string;
  createdAt: string;
  /** GET /api/sales/:id only. */
  shopName?: string | null;
};

/** GET /api/sales?search=&status=&limit= — all optional. The API searches the whole history. */
export type SaleListQuery = {
  /** Invoice number or customer name. */
  search?: string;
  status?: ApiSale["status"];
  /** Newest first, at most this many (default 500, up to 5000). */
  limit?: number;
};

/** POST /api/sales — complete a sale. Prices come from the products in the database. */
export type SaleInput = {
  /** Empty = walk-in customer. Required for credit sales. */
  customerId?: string;
  lines: { productId: string; quantity: number }[];
  discount?: number;
  paymentMethod: SalePaymentMethod;
  /** Credit sales only. */
  paidNow?: number;
  /** Credit sales only, YYYY-MM-DD. */
  dueDate?: string;
  notes?: string;
};

/** POST /api/sales/:id/cancel */
export type CancelSaleRequest = { id: string; reason: string };