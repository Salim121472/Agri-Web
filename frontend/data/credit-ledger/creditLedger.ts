/*
 * Customer credit / udhaar (Module 12).
 * The entries come from the API: see hooks/useCreditEntries.ts and redux/services/creditLedgerApi.ts.
 * The balance is never edited: it is the sum of ledger entries.
 * Positive = customer owes more, negative = customer paid / was credited.
 */

export type CreditEntryType =
  | "Opening balance"
  | "Credit sale"
  | "Payment"
  | "Sale cancelled"
  | "Return credit"
  // Module 12 API: a wrong payment or opening balance is undone with a reversal line.
  | "Payment reversed"
  | "Opening balance reversed";

export type MoneyMethod = "Cash" | "Bank" | "Card";

export type CreditEntry = {
  id: string;
  customerId: string;
  /** ISO date */
  date: string;
  reference: string;
  type: CreditEntryType;
  amount: number;
  /** For payments: how the money was received. */
  method?: MoneyMethod;
  /** Invoice the entry relates to (optional for payments). */
  invoiceNumber?: string;
  /** For credit sales: when the customer promised to pay. */
  dueDate?: string;
  note?: string;
  recordedBy?: string;
  /** Payments and opening balances that were reversed later (Module 12 API). */
  reversed?: boolean;
  /** Module 12 API: payments and opening balances that can be reversed (id for the reverse route). */
  entryId?: string;
};

export type CreditRow = CreditEntry & { balance: number };

/** Customer statement: oldest first, with running balance. */
export function getCustomerStatement(customerId: string, entries: CreditEntry[]): CreditRow[] {
  let balance = 0;

  return entries
    .map((entry, index) => ({ entry, index }))
    .filter(({ entry }) => entry.customerId === customerId)
    .sort((a, b) => a.entry.date.localeCompare(b.entry.date) || a.index - b.index)
    .map(({ entry }) => {
      balance += entry.amount;
      return { ...entry, balance };
    });
}

export function formatLedgerCurrency(amount: number) {
  return `Rs. ${Math.abs(amount).toLocaleString("en-PK", { maximumFractionDigits: 2 })}`;
}

export function formatLedgerAmount(amount: number) {
  return `${amount < 0 ? "- " : ""}${formatLedgerCurrency(amount)}`;
}