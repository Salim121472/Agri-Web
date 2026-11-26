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

export const initialCustomers: Customer[] = [
  { id: "1", name: "Muhammad Ali", phone: "0301 7654321", area: "Chakri", creditLimit: 100000, status: "Active" },
  { id: "2", name: "Aslam Farm", phone: "0334 1298122", area: "Rawat", creditLimit: 80000, status: "Active" },
  { id: "3", name: "Raza Traders", phone: "0315 7733281", area: "Gujar Khan", creditLimit: 150000, status: "Active" },
];

export const customerStore = createLocalStore<Customer[]>(
  "agribusiness-demo-customers-v2",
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