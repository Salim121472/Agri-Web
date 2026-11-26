export type ReportType =
  | "sales"
  | "profit"
  | "inventory"
  | "expiry"
  | "purchases"
  | "receivables"
  | "product-sales"
  | "low-stock"
  | "suppliers"
  | "customers"
  | "expenses";

export type ReportDefinition = {
  id: ReportType;
  title: string;
  description: string;
};

export const reportDefinitions: ReportDefinition[] = [
  { id: "sales", title: "Sales Report", description: "Daily, weekly and monthly sales" },
  { id: "profit", title: "Profit Report", description: "Gross profit and expenses" },
  { id: "inventory", title: "Inventory Report", description: "Stock value and movements" },
  { id: "expiry", title: "Expiry Report", description: "Batch risk and expiry window" },
  { id: "purchases", title: "Purchase Report", description: "Supplier purchasing trends" },
  { id: "receivables", title: "Receivables", description: "Customer outstanding balances" },
  { id: "product-sales", title: "Product Sales", description: "Units and revenue by product" },
  { id: "low-stock", title: "Low-Stock Report", description: "Products below their reorder level" },
  { id: "suppliers", title: "Supplier Report", description: "Purchases and payables by supplier" },
  { id: "customers", title: "Customer Report", description: "Purchases and balances by customer" },
  { id: "expenses", title: "Expense Report", description: "Operating expenses by category" },
];

export function formatReportCurrency(amount: number) {
  return `Rs. ${amount.toLocaleString("en-PK")}`;
}