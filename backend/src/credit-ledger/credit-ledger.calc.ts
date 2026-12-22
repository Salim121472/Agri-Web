import { roundMoney } from '../sales/sale-totals';

/*
 * Module 12 — customer credit (udhaar) ledger calculations, in one place so the Credit
 * Ledger, the customer summary (Module 10) and the credit-limit check at the POS
 * (Module 11) always get the same balance. Nothing here touches the database.
 *
 * The balance is never stored: it is the sum of the ledger rows.
 *   + credit sale (unpaid part)        − sale cancelled (that part again)
 *   + opening balance                  − opening balance reversed
 *   − payment                          + payment reversed
 *   − return credit (Module 14: approved customer return taken off the balance)
 * Positive = the customer owes the shop. Negative = the customer has paid in advance.
 */

/** A credit sale of the customer, with its unpaid part already calculated. */
export type LedgerSale = {
  id: string;
  invoiceNumber: string;
  customerId: string;
  saleDate: Date;
  createdAt: Date;
  dueDate: Date | null;
  cancelled: boolean;
  /** Unpaid part put on the ledger (total − paid now). */
  credit: number;
  cashier: string | null;
  cancelledAt: Date | null;
  cancelledBy: string | null;
  cancelReason: string | null;
};

/** A payment or opening balance typed by staff (CustomerCreditEntry). */
export type LedgerEntry = {
  id: string;
  reference: string;
  customerId: string;
  type: 'OPENING_BALANCE' | 'PAYMENT';
  amount: number;
  method: 'CASH' | 'BANK' | 'CARD' | null;
  saleId: string | null;
  invoiceNumber: string | null;
  entryDate: Date;
  createdAt: Date;
  notes: string | null;
  recordedBy: string | null;
  reversedAt: Date | null;
  reversedBy: string | null;
  reverseReason: string | null;
};

/** An approved customer return settled as credit (Module 14). */
export type LedgerReturn = {
  id: string;
  returnNumber: string;
  customerId: string;
  saleId: string;
  invoiceNumber: string;
  amount: number;
  completedAt: Date;
  reason: string;
  approvedBy: string | null;
};

/** Same words as CreditEntryType in the frontend (data/credit-ledger/creditLedger.ts), plus the two reversals. */
export type LedgerRowType =
  | 'Opening balance'
  | 'Credit sale'
  | 'Payment'
  | 'Sale cancelled'
  | 'Return credit'
  | 'Payment reversed'
  | 'Opening balance reversed';

/** One ledger line, in the shape the frontend uses (CreditEntry). */
export type LedgerRow = {
  id: string;
  customerId: string;
  /** YYYY-MM-DD */
  date: string;
  reference: string;
  type: LedgerRowType;
  /** Positive = owes more, negative = paid / credited. */
  amount: number;
  method?: 'Cash' | 'Bank' | 'Card';
  invoiceNumber?: string;
  saleId?: string;
  dueDate?: string;
  note?: string;
  recordedBy?: string;
  /** Payments and opening balances: the entry id to send to POST /credit-ledger/entries/:id/reverse. */
  entryId?: string;
  /** Payments and opening balances that were reversed later. */
  reversed?: boolean;
  /** Exact time, for sorting rows on the same day. */
  at: string;
};

/** A credit sale that is not fully paid yet (payments are matched oldest first). */
export type OpenInvoice = {
  saleId: string;
  invoiceNumber: string;
  date: string;
  dueDate: string | null;
  credit: number;
  paid: number;
  remaining: number;
  overdue: boolean;
};

export type LedgerSummary = {
  balance: number;
  /** Earliest due date among credit sales that still have an unpaid part. */
  nextDueDate: string | null;
  overdue: boolean;
  openInvoices: OpenInvoice[];
};

const METHOD_LABELS = { CASH: 'Cash', BANK: 'Bank', CARD: 'Card' } as const;

/** DATE column (midnight UTC) → "2027-01-10". */
export const isoFromDate = (date: Date) => date.toISOString().slice(0, 10);

/** A moment (timestamp) → the shop's local date "2027-01-10" (server time zone, as everywhere else). */
export const localIsoDate = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

/** Every ledger row of the given sales and entries, oldest first. */
export function buildRows(sales: LedgerSale[], entries: LedgerEntry[], returns: LedgerReturn[] = []): LedgerRow[] {
  const rows: LedgerRow[] = [];

  for (const sale of sales) {
    if (sale.credit <= 0) continue;
    rows.push({
      id: `sale-${sale.id}`,
      customerId: sale.customerId,
      date: isoFromDate(sale.saleDate),
      reference: sale.invoiceNumber,
      type: 'Credit sale',
      amount: sale.credit,
      invoiceNumber: sale.invoiceNumber,
      saleId: sale.id,
      ...(sale.dueDate ? { dueDate: isoFromDate(sale.dueDate) } : {}),
      ...(sale.cashier ? { recordedBy: sale.cashier } : {}),
      at: sale.createdAt.toISOString(),
    });

    if (sale.cancelled) {
      const cancelledAt = sale.cancelledAt ?? sale.createdAt;
      rows.push({
        id: `sale-cancelled-${sale.id}`,
        customerId: sale.customerId,
        date: localIsoDate(cancelledAt),
        reference: sale.invoiceNumber,
        type: 'Sale cancelled',
        amount: -sale.credit,
        invoiceNumber: sale.invoiceNumber,
        saleId: sale.id,
        ...(sale.cancelReason ? { note: sale.cancelReason } : {}),
        ...(sale.cancelledBy ? { recordedBy: sale.cancelledBy } : {}),
        at: cancelledAt.toISOString(),
      });
    }
  }

  for (const entry of entries) {
    const isPayment = entry.type === 'PAYMENT';
    rows.push({
      id: entry.id,
      customerId: entry.customerId,
      date: isoFromDate(entry.entryDate),
      reference: entry.reference,
      type: isPayment ? 'Payment' : 'Opening balance',
      amount: isPayment ? -entry.amount : entry.amount,
      ...(entry.method ? { method: METHOD_LABELS[entry.method] } : {}),
      ...(entry.invoiceNumber ? { invoiceNumber: entry.invoiceNumber } : {}),
      ...(entry.saleId ? { saleId: entry.saleId } : {}),
      ...(entry.notes ? { note: entry.notes } : {}),
      ...(entry.recordedBy ? { recordedBy: entry.recordedBy } : {}),
      entryId: entry.id,
      ...(entry.reversedAt ? { reversed: true } : {}),
      at: entry.createdAt.toISOString(),
    });

    if (entry.reversedAt) {
      rows.push({
        id: `${entry.id}-reversed`,
        customerId: entry.customerId,
        date: localIsoDate(entry.reversedAt),
        reference: entry.reference,
        type: isPayment ? 'Payment reversed' : 'Opening balance reversed',
        amount: isPayment ? entry.amount : -entry.amount,
        ...(entry.invoiceNumber ? { invoiceNumber: entry.invoiceNumber } : {}),
        ...(entry.saleId ? { saleId: entry.saleId } : {}),
        ...(entry.reverseReason ? { note: entry.reverseReason } : {}),
        ...(entry.reversedBy ? { recordedBy: entry.reversedBy } : {}),
        at: entry.reversedAt.toISOString(),
      });
    }
  }

  for (const item of returns) {
    if (item.amount <= 0) continue;
    rows.push({
      id: `return-${item.id}`,
      customerId: item.customerId,
      date: localIsoDate(item.completedAt),
      reference: item.returnNumber,
      type: 'Return credit',
      amount: -item.amount,
      invoiceNumber: item.invoiceNumber,
      saleId: item.saleId,
      note: item.reason,
      ...(item.approvedBy ? { recordedBy: item.approvedBy } : {}),
      at: item.completedAt.toISOString(),
    });
  }

  return rows.sort((a, b) => a.date.localeCompare(b.date) || a.at.localeCompare(b.at));
}

/** Rows oldest first with the running balance after each one (the printable statement). */
export function withRunningBalance(rows: LedgerRow[]) {
  let balance = 0;
  return rows.map((row) => {
    balance = roundMoney(balance + row.amount);
    return { ...row, balance };
  });
}

/**
 * Balance, open invoices and next due date of ONE customer.
 * Payments (and return credits) made for an invoice go to that invoice first; general payments (and anything
 * left over) pay the oldest debt first: opening balance, then credit sales by date.
 */
export function summarize(
  sales: LedgerSale[],
  entries: LedgerEntry[],
  today: string,
  returns: LedgerReturn[] = [],
): LedgerSummary {
  const balance = roundMoney(buildRows(sales, entries, returns).reduce((total, row) => total + row.amount, 0));

  type Debt = { saleId: string | null; date: string; at: string; amount: number; remaining: number; sale?: LedgerSale };
  const debts: Debt[] = [
    ...entries
      .filter((entry) => entry.type === 'OPENING_BALANCE' && !entry.reversedAt)
      .map((entry) => ({
        saleId: null,
        date: isoFromDate(entry.entryDate),
        at: entry.createdAt.toISOString(),
        amount: entry.amount,
        remaining: entry.amount,
      })),
    ...sales
      .filter((sale) => !sale.cancelled && sale.credit > 0)
      .map((sale) => ({
        saleId: sale.id,
        date: isoFromDate(sale.saleDate),
        at: sale.createdAt.toISOString(),
        amount: sale.credit,
        remaining: sale.credit,
        sale,
      })),
  ].sort((a, b) => a.date.localeCompare(b.date) || a.at.localeCompare(b.at));

  // Money paid, and goods returned for credit, both lower the debt.
  const payments: { saleId: string | null; amount: number }[] = [
    ...entries.filter((entry) => entry.type === 'PAYMENT' && !entry.reversedAt),
    ...returns,
  ];
  let unassigned = 0;

  // 1. Payments for a specific invoice.
  for (const payment of payments) {
    const debt = payment.saleId ? debts.find((item) => item.saleId === payment.saleId) : undefined;
    if (!debt) {
      unassigned = roundMoney(unassigned + payment.amount);
      continue;
    }
    const used = Math.min(debt.remaining, payment.amount);
    debt.remaining = roundMoney(debt.remaining - used);
    unassigned = roundMoney(unassigned + payment.amount - used);
  }

  // 2. Everything else: oldest debt first.
  for (const debt of debts) {
    if (unassigned <= 0) break;
    const used = Math.min(debt.remaining, unassigned);
    debt.remaining = roundMoney(debt.remaining - used);
    unassigned = roundMoney(unassigned - used);
  }

  const openInvoices: OpenInvoice[] = debts
    .filter((debt): debt is Debt & { sale: LedgerSale; saleId: string } => Boolean(debt.sale) && debt.remaining > 0)
    .map((debt) => {
      const dueDate = debt.sale.dueDate ? isoFromDate(debt.sale.dueDate) : null;
      return {
        saleId: debt.saleId,
        invoiceNumber: debt.sale.invoiceNumber,
        date: debt.date,
        dueDate,
        credit: debt.amount,
        paid: roundMoney(debt.amount - debt.remaining),
        remaining: debt.remaining,
        overdue: Boolean(dueDate && dueDate < today),
      };
    });

  const nextDueDate =
    balance > 0
      ? (openInvoices
          .map((invoice) => invoice.dueDate)
          .filter((due): due is string => Boolean(due))
          .sort()[0] ?? null)
      : null;

  return { balance, nextDueDate, overdue: Boolean(nextDueDate && nextDueDate < today), openInvoices };
}