import type { SupplierPayment, SupplierPaymentMethod } from "@/data/payments/supplierPayments";
import type { CashClosure, CashTransaction } from "@/data/payments/cashManagement";

/*
 * Module 13 API shapes (NestJS /api/supplier-payments and /api/cash).
 * They match backend/src/payments/*.service.ts and dto/payments.dto.ts.
 */

/** GET /api/supplier-payments — the same SupplierPayment shape the screens use, plus names and reversal details. */
export type ApiSupplierPayment = SupplierPayment & {
  supplierName: string;
  purchaseId?: string;
  recordedBy: string | null;
  reversed?: boolean;
  reversedAt?: string;
  reversedBy?: string;
  reverseReason?: string;
  createdAt: string;
};

/** POST /api/supplier-payments */
export type SupplierPaymentRequest = {
  supplierId: string;
  amount: number;
  method: SupplierPaymentMethod;
  /** YYYY-MM-DD, default today. */
  date?: string;
  /** Empty = the API gives the next PAY-S- number. */
  reference?: string;
  /** Purchase number (PUR-000241) or the supplier's invoice number. */
  invoiceReference?: string;
  notes?: string;
};

/** POST /api/supplier-payments/:id/reverse */
export type ReverseSupplierPaymentRequest = { id: string; reason: string };

/** GET /api/cash/closures — the same CashClosure shape the screens use. */
export type ApiCashClosure = CashClosure;

/** GET /api/cash?date= — one day: totals, the closing (when closed) and every money movement. */
export type ApiCashDay = {
  date: string;
  /** Cash counted at the last closed day before this one. */
  openingCash: number;
  cashIn: number;
  cashOut: number;
  /** Opening cash + cash in − cash out. */
  expectedTill: number;
  cashSales: number;
  bankReceipts: number;
  cardReceipts: number;
  creditCollections: number;
  totalIn: number;
  totalOut: number;
  status: "Open" | "Closed";
  closure: ApiCashClosure | null;
  transactions: CashTransaction[];
};

/** POST /api/cash/closures */
export type CloseCashDayRequest = { date: string; countedCash: number; notes?: string };