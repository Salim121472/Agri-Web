/*
 * Customers (Module 10).
 * Customers come from the database (GET /api/customers). Total purchases, last purchase and
 * outstanding balance are calculated by the API from sales and the credit ledger — never typed in.
 */

export type CustomerStatus = "Active" | "Inactive";

export type Customer = {
  id: string;
  name: string;
  phone: string;
  /** Village / area */
  area: string;
  email?: string;
  address?: string;
  /** Maximum unpaid credit (udhaar) allowed. 0 = no credit. */
  creditLimit: number;
  status: CustomerStatus;
  notes?: string;
};

/** Walk-in sales use this generic customer. Credit sales must use a real customer. */
export const WALK_IN = "Walk-in customer";

export function formatCustomerCurrency(amount: number) {
  return `Rs. ${amount.toLocaleString("en-PK", { maximumFractionDigits: 2 })}`;
}

export function normalizeCustomerPhone(phone: string) {
  return phone.replace(/[\s()+-]/g, "");
}