import { createLocalStore } from "@/lib/localStore";
import { logAudit } from "@/data/audit-logs/auditLogs";
import { todayISO } from "@/data/inventory/ledger";

/*
 * Customer credit / udhaar (Module 12).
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

/**
 * Browser-saved ledger entries. Empty: the real ledger comes from the database
 * (GET /api/credit-ledger/entries, Module 12). The demo entries were removed.
 */
const seedEntries: CreditEntry[] = [];

export const creditStore = createLocalStore<CreditEntry[]>(
  "agribusiness-demo-credit-v3",
  seedEntries,
  Array.isArray
);

export function getCustomerBalance(customerId: string, entries: CreditEntry[]) {
  return entries
    .filter((entry) => entry.customerId === customerId)
    .reduce((total, entry) => total + entry.amount, 0);
}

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

/** Earliest due date among unpaid credit sales (simple reminder field). */
export function getNextDueDate(customerId: string, entries: CreditEntry[]) {
  if (getCustomerBalance(customerId, entries) <= 0) return null;

  return (
    entries
      .filter((entry) => entry.customerId === customerId && entry.type === "Credit sale" && entry.dueDate)
      .map((entry) => entry.dueDate as string)
      .sort()[0] ?? null
  );
}

function nextPaymentReference(entries: CreditEntry[]) {
  const last = entries
    .filter((entry) => entry.reference.startsWith("PAY-"))
    .reduce((max, entry) => Math.max(max, Number(entry.reference.replace(/\D/g, "")) || 0), 0);

  return `PAY-${String(last + 1).padStart(4, "0")}`;
}

export type CustomerPaymentInput = {
  customerId: string;
  amount: number;
  method: MoneyMethod;
  invoiceNumber?: string;
  note?: string;
  recordedBy: string;
};

/**
 * Records a (partial) payment from a customer. Returns an error or the payment reference.
 * `allEntries` (optional): every ledger entry the screen shows, including credit sales saved in
 * the database (see useCreditEntries), so the balance check sees them. The payment itself is
 * still saved in the browser ledger until Module 12 is on the API.
 */
export function recordCustomerPayment(
  input: CustomerPaymentInput,
  allEntries?: CreditEntry[]
): { error: string } | { reference: string } {
  const entries = creditStore.load();
  const balance = getCustomerBalance(input.customerId, allEntries ?? entries);

  if (!input.customerId) return { error: "Select a customer." };
  if (!Number.isFinite(input.amount) || input.amount <= 0) return { error: "Enter an amount above zero." };
  if (balance <= 0) return { error: "This customer has no outstanding balance." };
  if (input.amount > balance) {
    return { error: `Payment is more than the outstanding balance (Rs. ${balance.toLocaleString("en-PK")}).` };
  }

  const reference = nextPaymentReference(allEntries ?? entries);

  creditStore.save([
    ...entries,
    {
      id: crypto.randomUUID(),
      customerId: input.customerId,
      date: todayISO(),
      reference,
      type: "Payment",
      amount: -Math.round(input.amount * 100) / 100,
      method: input.method,
      invoiceNumber: input.invoiceNumber?.trim() || undefined,
      note: input.note?.trim() || undefined,
      recordedBy: input.recordedBy,
    },
  ]);

  logAudit(input.recordedBy, "Customer payment received", `${reference}: Rs. ${input.amount.toLocaleString("en-PK")} (${input.method})`);

  return { reference };
}

export function formatLedgerCurrency(amount: number) {
  return `Rs. ${Math.abs(amount).toLocaleString("en-PK", { maximumFractionDigits: 2 })}`;
}

export function formatLedgerAmount(amount: number) {
  return `${amount < 0 ? "- " : ""}${formatLedgerCurrency(amount)}`;
}