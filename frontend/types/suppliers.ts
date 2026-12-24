import type { Supplier, SupplierStatus } from "@/data/suppliers/suppliers";

/*
 * Module 8 API shapes (NestJS /api/suppliers).
 * They match backend/src/suppliers/suppliers.service.ts and dto/suppliers.dto.ts.
 */

/**
 * One supplier from GET /api/suppliers — the frontend Supplier plus its summary.
 * The summary is 0 / empty until Purchasing (Module 9), Supplier Payments (Module 13)
 * and Supplier Returns (Module 14) are on the API; the screens still calculate it
 * from the browser records until then.
 */
export type ApiSupplier = Supplier & {
  company?: string;
  purchaseCount: number;
  totalPurchases: number;
  payable: number;
  lastPurchase: string | null;
  productIds: string[];
  createdAt: string;
  updatedAt: string;
};

/** One received purchase of a supplier, newest first. */
export type ApiSupplierPurchase = {
  id: string;
  purchaseNumber: string;
  invoiceDate: string;
  supplierInvoice: string;
  receivedDate?: string;
  itemCount: number;
  total: number;
  paidAmount: number;
  /** Paid later with supplier payments (Module 13). */
  paidLater: number;
  /** Taken off this invoice by approved supplier returns (Module 14). */
  returnCredit: number;
  balanceDue: number;
  paymentStatus: "Unpaid" | "Partial" | "Paid";
};

/** GET /api/suppliers/:id — also the received purchases of this supplier (Module 9). */
export type ApiSupplierDetails = ApiSupplier & {
  purchases: ApiSupplierPurchase[];
};

/** POST /api/suppliers — Add Supplier. "" clears an optional field. */
export type SupplierInput = {
  name: string;
  company?: string;
  phone: string;
  whatsapp?: string;
  email?: string;
  address?: string;
  openingPayable?: number;
  status?: SupplierStatus;
};

/** PATCH /api/suppliers/:id — only the fields that change. */
export type UpdateSupplierRequest = Partial<SupplierInput> & { id: string };

/** PATCH /api/suppliers/:id/status */
export type SupplierStatusRequest = { id: string; status: SupplierStatus };