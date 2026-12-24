import type { Customer, CustomerStatus } from "@/data/customers/customers";

/*
 * Module 10 API shapes (NestJS /api/customers).
 * They match backend/src/customers/customers.service.ts and dto/customers.dto.ts.
 */

/**
 * One customer from GET /api/customers — the frontend Customer plus its summary.
 * The API calculates the summary from the sales (Module 11) and the credit ledger (Module 12).
 */
export type ApiCustomer = Customer & {
  totalPurchases: number;
  saleCount: number;
  lastPurchase: string | null;
  outstanding: number;
  nextDueDate: string | null;
  createdAt: string;
  updatedAt: string;
};

/** One sale to a customer, newest first. */
export type ApiCustomerSale = {
  id: string;
  invoiceNumber: string;
  date: string;
  /** Units sold. */
  itemCount: number;
  total: number;
  paymentMethod: "Cash" | "Bank" | "Card" | "Credit";
  paidAmount: number;
  creditAmount: number;
  dueDate?: string;
  status: "Completed" | "Cancelled";
};

/** GET /api/customers/:id — also the purchase history and credit ledger. */
export type ApiCustomerDetails = ApiCustomer & {
  sales: ApiCustomerSale[];
  ledger: unknown[];
};

/** POST /api/customers — Add Customer. "" clears an optional field. */
export type CustomerInput = {
  name: string;
  phone: string;
  area: string;
  email?: string;
  address?: string;
  creditLimit?: number;
  status?: CustomerStatus;
  notes?: string;
};

/** PATCH /api/customers/:id — only the fields that change. */
export type UpdateCustomerRequest = Partial<CustomerInput> & { id: string };

/** PATCH /api/customers/:id/status */
export type CustomerStatusRequest = { id: string; status: CustomerStatus };