import { createLocalStore } from "@/lib/localStore";
import {
  getSaleTotal,
  type Sale,
} from "@/data/sales/sales";
import type { CreditEntry } from "@/data/credit-ledger/creditLedger";
import type { SupplierPayment } from "@/data/payments/supplierPayments";
import type { Expense } from "@/data/expenses/expenses";
import type { Purchase } from "@/data/purchases/purchases";
import type { ReturnRecord } from "@/data/returns/returns";

/*
 * Payments & cash (Module 13).
 * Money records are not stored separately: they are built from the invoices
 * and payments that caused them (sales, customer payments, supplier payments,
 * purchases paid on invoice, expenses, refunds, return refunds). Payments stay separate from
 * invoices so partial payments work.
 */

export type CashPaymentMethod = "Cash" | "Bank" | "Card";

export type CashTransactionType =
  | "Sale"
  | "Credit payment"
  | "Supplier payment"
  | "Expense"
  | "Refund"
  | "Supplier refund";

export type CashTransaction = {
  id: string;
  date: string;
  time: string;
  reference: string;
  party: string;
  method: CashPaymentMethod;
  amount: number;
  type: CashTransactionType;
  direction: "In" | "Out";
};

export type MoneySources = {
  sales: Sale[];
  creditEntries: CreditEntry[];
  customerNames: Map<string, string>;
  supplierPayments: SupplierPayment[];
  supplierNames: Map<string, string>;
  purchases: Purchase[];
  expenses: Expense[];
  returns: ReturnRecord[];
};

/** All money in and out, newest first. */
export function getCashTransactions(source: MoneySources): CashTransaction[] {
  const records: CashTransaction[] = [];

  for (const sale of source.sales) {
    // Credit sales: only the part paid at the counter is money (cash).
    const method: CashPaymentMethod = sale.paymentMethod === "Credit" ? "Cash" : sale.paymentMethod;
    const paid = sale.paymentMethod === "Credit" ? sale.paidAmount : getSaleTotal(sale);

    if (paid > 0) {
      records.push({ id: `sale-${sale.id}`, date: sale.date, time: sale.time, reference: sale.invoiceNumber, party: sale.customerName, method, amount: paid, type: "Sale", direction: "In" });

      if (sale.status === "Cancelled" && sale.cancelledAt) {
        records.push({ id: `refund-${sale.id}`, date: sale.cancelledAt, time: "", reference: sale.invoiceNumber, party: sale.customerName, method, amount: paid, type: "Refund", direction: "Out" });
      }
    }
  }

  for (const entry of source.creditEntries) {
    // A reversed payment never brought money in (it was a mistake), so it is left out.
    if (entry.type === "Payment" && entry.method && !entry.reversed) {
      records.push({ id: `credit-${entry.id}`, date: entry.date, time: "", reference: entry.reference, party: source.customerNames.get(entry.customerId) ?? "Customer", method: entry.method, amount: Math.abs(entry.amount), type: "Credit payment", direction: "In" });
    }
  }

  for (const payment of source.supplierPayments) {
    records.push({ id: `sp-${payment.id}`, date: payment.date, time: "", reference: payment.reference, party: source.supplierNames.get(payment.supplierId) ?? "Supplier", method: payment.method === "Bank Transfer" ? "Bank" : payment.method, amount: payment.amount, type: "Supplier payment", direction: "Out" });
  }

  for (const purchase of source.purchases) {
    if (purchase.status === "Received" && purchase.paidAmount > 0) {
      records.push({ id: `pur-${purchase.id}`, date: purchase.receivedDate ?? purchase.invoiceDate, time: "", reference: purchase.purchaseNumber, party: source.supplierNames.get(purchase.supplierId) ?? "Supplier", method: purchase.paymentMethod ?? "Bank", amount: purchase.paidAmount, type: "Supplier payment", direction: "Out" });
    }
  }

  for (const expense of source.expenses) {
    records.push({ id: `exp-${expense.id}`, date: expense.date, time: "", reference: `EXP-${expense.id.slice(0, 6).toUpperCase()}`, party: expense.description, method: expense.paidVia, amount: expense.amount, type: "Expense", direction: "Out" });
  }

  // Approved returns settled with money: customer refunds go out, supplier refunds come in.
  for (const record of source.returns) {
    if (record.status !== "Completed" || record.resolution !== "Refund" || !record.refundMethod) continue;

    const isCustomer = record.type === "Customer return";
    records.push({ id: `ret-${record.id}`, date: record.completedAt ?? record.createdAt, time: "", reference: record.returnNumber, party: record.partyName, method: record.refundMethod, amount: record.value, type: isCustomer ? "Refund" : "Supplier refund", direction: isCustomer ? "Out" : "In" });
  }

  return records.sort((a, b) => b.date.localeCompare(a.date) || b.time.localeCompare(a.time));
}

export type CashClosure = {
  date: string;
  openingCash: number;
  expectedCash: number;
  countedCash: number;
  variance: number;
  closedAt: string;
  closedBy: string;
  notes?: string;
};

export const cashClosureStore = createLocalStore<CashClosure[]>(
  "agribusiness-demo-cash-closures-v2",
  [],
  Array.isArray
);

/** Opening cash for a day = counted cash at the last close before it. */
export function getOpeningCash(closures: CashClosure[], date: string) {
  return (
    closures
      .filter((closure) => closure.date < date)
      .sort((a, b) => b.date.localeCompare(a.date))[0]?.countedCash ?? 0
  );
}

export function formatCashCurrency(amount: number) {
  return `Rs. ${amount.toLocaleString("en-PK", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;
}

export function calculateCashSummary(
  transactions: CashTransaction[],
  date: string,
  openingCash: number
) {
  const daily = transactions.filter((item) => item.date === date);

  const sum = (filter: (item: CashTransaction) => boolean) =>
    daily.filter(filter).reduce((total, item) => total + item.amount, 0);

  const cashIn = sum((item) => item.method === "Cash" && item.direction === "In");
  const cashOut = sum((item) => item.method === "Cash" && item.direction === "Out");

  return {
    cashSales: sum((item) => item.method === "Cash" && item.type === "Sale"),
    bankReceipts: sum((item) => item.method === "Bank" && item.direction === "In"),
    cardReceipts: sum((item) => item.method === "Card" && item.direction === "In"),
    creditCollections: sum((item) => item.type === "Credit payment"),
    cashIn,
    cashOut,
    expectedTill: openingCash + cashIn - cashOut,
  };
}