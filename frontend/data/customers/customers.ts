import { createLocalStore } from "@/lib/localStore";

/*
 * Customers (Module 10).
 * Total purchases, last purchase and outstanding balance are calculated from
 * sales and the credit ledger — never typed in.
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

/**
 * Browser-saved customers. Empty: real customers come from the database (GET /api/customers, Module 10).
 * The demo customers were removed.
 */
const initialCustomers: Customer[] = [];

export const customerStore = createLocalStore<Customer[]>(
  "agribusiness-demo-customers-v3",
  initialCustomers,
  Array.isArray
);

/** Walk-in sales use this generic customer. Credit sales must use a real customer. */
export const WALK_IN = "Walk-in customer";

export function formatCustomerCurrency(amount: number) {
  return `Rs. ${amount.toLocaleString("en-PK", { maximumFractionDigits: 2 })}`;
}

export function normalizeCustomerPhone(phone: string) {
  return phone.replace(/[\s()+-]/g, "");
}