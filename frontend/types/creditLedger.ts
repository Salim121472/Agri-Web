import type { CreditEntry, MoneyMethod } from "@/data/credit-ledger/creditLedger";

/*
 * Module 12 API shapes (NestJS /api/credit-ledger).
 * They match backend/src/credit-ledger/credit-ledger.service.ts and dto/credit-ledger.dto.ts.
 */

/** One ledger line from GET /api/credit-ledger/entries — the same CreditEntry shape the screens use. */
export type ApiCreditEntry = CreditEntry & {
  saleId?: string;
  /** Payments and opening balances: the id to send to POST /credit-ledger/entries/:id/reverse. */
  entryId?: string;
  /** Payments and opening balances that were reversed later (a reversal line is also in the list). */
  reversed?: boolean;
};

/** A credit sale that still has an unpaid part. */
export type ApiOpenInvoice = {
  saleId: string;
  invoiceNumber: string;
  date: string;
  dueDate: string | null;
  credit: number;
  paid: number;
  remaining: number;
  overdue: boolean;
};

/** GET /api/credit-ledger/customers/:id — one customer's statement. */
export type ApiCreditStatement = {
  customer: { id: string; name: string; phone: string; area: string; status: "Active" | "Inactive"; creditLimit: number };
  outstanding: number;
  available: number;
  nextDueDate: string | null;
  overdue: boolean;
  overLimit: boolean;
  openInvoices: ApiOpenInvoice[];
  rows: (ApiCreditEntry & { balance: number })[];
  shopName: string | null;
  printedAt: string;
};

/** POST /api/credit-ledger/payments */
export type CustomerPaymentRequest = {
  customerId: string;
  amount: number;
  method: MoneyMethod;
  /** Empty = general payment. */
  invoiceNumber?: string;
  /** YYYY-MM-DD, default today. */
  date?: string;
  note?: string;
};

/** POST /api/credit-ledger/opening-balances */
export type OpeningBalanceRequest = { customerId: string; amount: number; date?: string; note?: string };

/** POST /api/credit-ledger/entries/:id/reverse */
export type ReverseCreditEntryRequest = { id: string; reason: string };

/** Answer of the three POST routes: the saved entry and the customer's new balance. */
export type ApiCreditEntryResult = ApiCreditEntry & {
  createdAt: string;
  outstanding: number;
  nextDueDate: string | null;
};