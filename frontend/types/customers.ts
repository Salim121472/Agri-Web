import type { Customer, CustomerStatus } from "@/data/customers/customers";

/*
 * Module 10 API shapes (NestJS /api/customers).
 * They match backend/src/customers/customers.service.ts and dto/customers.dto.ts.
 */

/**
 * One customer from GET /api/customers — the frontend Customer plus its summary.
 * The summary is 0 / empty until POS & Sales (Module 11) and the Credit Ledger (Module 12)
 * are on the API; the screens still calculate it from the browser records until then.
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

/** GET /api/customers/:id — also the purchase history and credit ledger (filled by Modules 11 and 12). */
export type ApiCustomerDetails = ApiCustomer & {
  sales: unknown[];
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