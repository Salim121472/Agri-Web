import type { PaymentStatus, PurchaseStatus } from "@/data/purchases/purchases";

/*
 * Module 9 API shapes (NestJS /api/purchases).
 * They match backend/src/purchases/purchases.service.ts and dto/purchases.dto.ts.
 */

export type PurchasePaymentMethod = "Cash" | "Bank" | "Card";

/** One line of a purchase from the API. */
export type ApiPurchaseItem = {
  id: string;
  productId: string;
  productName: string;
  productSku: string;
  productPack: string;
  productUnit: string;
  quantity: number;
  unitCost: number;
  lineTotal: number;
  batchNumber: string;
  manufacturingDate?: string;
  expiryDate: string;
  /** The batch created when the purchase was received. Null for a draft. */
  batchId: string | null;
};

/** One purchase from GET /api/purchases or GET /api/purchases/:id. */
export type ApiPurchase = {
  id: string;
  purchaseNumber: string;
  supplierId: string;
  supplierName: string;
  invoiceDate: string;
  supplierInvoice: string;
  status: PurchaseStatus;
  items: ApiPurchaseItem[];
  discount: number;
  additionalCosts: number;
  paidAmount: number;
  paymentMethod?: PurchasePaymentMethod;
  notes?: string;
  invoiceAttachmentUrl?: string;
  receivedDate?: string;
  subtotal: number;
  total: number;
  /** Module 13: paid later for this invoice with supplier payments. */
  paidLater: number;
  /** Module 14: taken off this invoice by approved supplier returns. */
  returnCredit?: number;
  balanceDue: number;
  paymentStatus: PaymentStatus;
  totalQuantity: number;
  createdBy: string | null;
  receivedBy: string | null;
  receivedAt: string | null;
  cancelledBy: string | null;
  cancelledAt: string | null;
  cancelReason?: string;
  createdAt: string;
  updatedAt: string;
};

/** One line sent to POST / PATCH /api/purchases. */
export type PurchaseItemInput = {
  productId: string;
  quantity: number;
  unitCost: number;
  batchNumber: string;
  manufacturingDate?: string;
  expiryDate: string;
};

/** POST /api/purchases — save a new Draft. The purchase number is given by the API. */
export type PurchaseInput = {
  supplierId: string;
  invoiceDate: string;
  supplierInvoice: string;
  items: PurchaseItemInput[];
  discount?: number;
  additionalCosts?: number;
  paidAmount?: number;
  paymentMethod?: PurchasePaymentMethod;
  /** "" clears it. */
  notes?: string;
  invoiceAttachmentUrl?: string;
};

/** PATCH /api/purchases/:id — edit a Draft (only the fields that change; `items` replaces all lines). */
export type UpdatePurchaseRequest = Partial<PurchaseInput> & { id: string };

/** POST /api/purchases/:id/cancel */
export type CancelPurchaseRequest = { id: string; reason?: string };