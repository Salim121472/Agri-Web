/*
 * Suppliers (Module 8).
 * Suppliers come from the database (GET /api/suppliers). Totals, payables, last purchase and products
 * supplied are calculated by the API from purchases, supplier payments and supplier returns — never typed in.
 */

export type SupplierStatus = "Active" | "Inactive";

export type Supplier = {
  id: string;
  name: string;
  phone: string;
  whatsapp?: string;
  email?: string;
  address?: string;
  /** Amount already owed when the supplier was added to the system. */
  openingPayable: number;
  status: SupplierStatus;
};

export function formatSupplierCurrency(amount: number) {
  if (amount >= 1_000_000) {
    return `Rs. ${(amount / 1_000_000).toFixed(2)}M`;
  }

  return `Rs. ${amount.toLocaleString("en-PK", { maximumFractionDigits: 2 })}`;
}