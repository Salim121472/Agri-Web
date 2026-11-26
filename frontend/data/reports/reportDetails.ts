import type { ReportType } from "./reports";
import { getSaleCost, getSaleTotal, type Sale } from "@/data/sales/sales";
import type { ReturnRecord } from "@/data/returns/returns";
import { getStockState, type Product } from "@/data/products/products";
import {
  getBatchRows,
  getExpiryStatus,
  todayISO,
  type InventoryStore,
} from "@/data/inventory/ledger";
import { getPaymentStatus, getPurchaseTotal, type Purchase } from "@/data/purchases/purchases";
import type { Supplier, SupplierSummary } from "@/data/suppliers/suppliers";
import type { Customer } from "@/data/customers/customers";
import type { CreditEntry } from "@/data/credit-ledger/creditLedger";
import type { Expense } from "@/data/expenses/expenses";

/*
 * Reports (Module 17).
 * Every report is built from the real records (sales, returns, stock ledger,
 * purchases, credit ledger, expenses) — nothing is typed in or stored as a total.
 * Profit: gross = revenue − product cost; net = gross − expenses.
 */

export type ReportRow = {
  id: string;
  /** ISO date, or "" when the row has no date. */
  date: string;
  reference: string;
  subject: string;
  category: string;
  amount: number;
  quantity?: number;
  cost?: number;
  expenses?: number;
  status?: string;
};

export type ReportColumn = {
  key: keyof ReportRow;
  label: string;
};

/**
 * How the date filter works for a report:
 * - "row": keeps rows whose date is inside the range
 * - "period": totals are calculated only from records inside the range
 * - "none": a snapshot of today (date filter not used)
 */
export type ReportDateMode = "row" | "period" | "none";

export type ReportSummaryCard = { label: string; value: string };

export type DetailedReport = {
  title: string;
  description: string;
  dateFieldLabel: string;
  dateMode: ReportDateMode;
  categoryLabel: string;
  columns: ReportColumn[];
  rows: ReportRow[];
  /** Summary cards, calculated from the rows left after filtering. */
  summarize: (rows: ReportRow[]) => ReportSummaryCard[];
};

export type ReportSources = {
  sales: Sale[];
  returns: ReturnRecord[];
  products: Product[];
  inventory: InventoryStore;
  purchases: Purchase[];
  suppliers: (Supplier & SupplierSummary)[];
  customers: (Customer & { outstanding: number; nextDueDate: string | null })[];
  creditEntries: CreditEntry[];
  expenses: Expense[];
};

export type ReportPeriod = { from: string; to: string };

export function formatReportAmount(value: number) {
  return `Rs. ${value.toLocaleString("en-PK", {
    maximumFractionDigits: 2,
  })}`;
}

const date = { key: "date", label: "Date" } as const;
const ref = { key: "reference", label: "Reference" } as const;
const category = { key: "category", label: "Category" } as const;
const qty = { key: "quantity", label: "Qty" } as const;
const status = { key: "status", label: "Status" } as const;

const sum = (rows: ReportRow[], key: "amount" | "cost" | "expenses" | "quantity") =>
  rows.reduce((total, row) => total + (row[key] ?? 0), 0);

const count = (rows: ReportRow[], value?: string) =>
  String(value ? rows.filter((row) => row.status === value).length : rows.length);

const inPeriod = (day: string, period: ReportPeriod) =>
  (!period.from || day >= period.from) && (!period.to || day <= period.to);

const latest = (dates: string[]) => dates.sort().at(-1) ?? "";

const monthLabel = (day: string) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString("en-GB", { month: "short", year: "numeric", timeZone: "UTC" });

const completedSales = (source: ReportSources) => source.sales.filter((sale) => sale.status === "Completed");

const completedReturns = (source: ReportSources, type: ReturnRecord["type"]) =>
  source.returns.filter((record) => record.type === type && record.status === "Completed");

const returnDate = (record: ReturnRecord) => record.completedAt ?? record.createdAt;

function productInfo(source: ReportSources, productId: string) {
  const product = source.products.find((item) => item.id === productId);
  return {
    name: product ? `${product.name} ${product.pack}` : "Unknown product",
    sku: product?.sku ?? "—",
    category: product?.category ?? "Uncategorised",
  };
}

type ReportBuilder = (source: ReportSources, period: ReportPeriod) => DetailedReport;

const builders: Record<ReportType, ReportBuilder> = {
  sales: (source) => ({
    title: "Sales Report",
    description: "Completed sales invoices, with approved customer returns shown as negative rows.",
    dateFieldLabel: "Sale date",
    dateMode: "row",
    categoryLabel: "Payment method",
    columns: [date, ref, { key: "subject", label: "Customer" }, { key: "category", label: "Payment Method" }, qty, { key: "amount", label: "Amount (Rs.)" }, status],
    rows: [
      ...completedSales(source).map((sale) => ({
        id: sale.id,
        date: sale.date,
        reference: sale.invoiceNumber,
        subject: sale.customerName,
        category: sale.paymentMethod,
        quantity: sale.items.reduce((total, item) => total + item.quantity, 0),
        amount: getSaleTotal(sale),
        status: "Completed",
      })),
      ...completedReturns(source, "Customer return").map((record) => ({
        id: record.id,
        date: returnDate(record),
        reference: `${record.returnNumber} (${record.reference})`,
        subject: record.partyName,
        category: "Customer return",
        quantity: -record.quantity,
        amount: -record.value,
        status: "Returned",
      })),
    ],
    summarize: (rows) => [
      { label: "Invoices", value: count(rows, "Completed") },
      { label: "Returns", value: formatReportAmount(-sum(rows.filter((row) => row.status === "Returned"), "amount")) },
      { label: "Net Sales", value: formatReportAmount(sum(rows, "amount")) },
    ],
  }),

  profit: (source) => {
    const days = new Map<string, { amount: number; cost: number; expenses: number }>();
    const day = (key: string) => {
      const row = days.get(key) ?? { amount: 0, cost: 0, expenses: 0 };
      days.set(key, row);
      return row;
    };

    for (const sale of completedSales(source)) {
      day(sale.date).amount += getSaleTotal(sale);
      day(sale.date).cost += getSaleCost(sale);
    }
    for (const record of completedReturns(source, "Customer return")) {
      const row = day(returnDate(record));
      row.amount -= record.value;
      // Restocked units go back to stock, so their cost is no longer a sold cost. Damaged units stay a loss.
      if (record.condition === "Restock") row.cost -= record.quantity * record.unitCost;
    }
    for (const expense of source.expenses) {
      day(expense.date).expenses += expense.amount;
    }

    return {
      title: "Profit Report",
      description: "Daily revenue, product cost and expenses. Gross profit = revenue − product cost. Net profit = gross profit − expenses.",
      dateFieldLabel: "Day",
      dateMode: "row",
      categoryLabel: "Month",
      columns: [date, { key: "category", label: "Month" }, { key: "amount", label: "Revenue (Rs.)" }, { key: "cost", label: "Product Cost (Rs.)" }, { key: "expenses", label: "Expenses (Rs.)" }],
      rows: [...days.entries()]
        .sort((a, b) => b[0].localeCompare(a[0]))
        .map(([key, value]) => ({
          id: key,
          date: key,
          reference: `DAY-${key.replace(/-/g, "")}`,
          subject: "Daily summary",
          category: monthLabel(key),
          ...value,
        })),
      summarize: (rows) => {
        const gross = sum(rows, "amount") - sum(rows, "cost");
        return [
          { label: "Revenue", value: formatReportAmount(sum(rows, "amount")) },
          { label: "Gross Profit (revenue − product cost)", value: formatReportAmount(gross) },
          { label: "Net Profit (after expenses)", value: formatReportAmount(gross - sum(rows, "expenses")) },
        ];
      },
    };
  },

  inventory: (source) => ({
    title: "Inventory Report",
    description: "Current stock by batch, valued at batch cost.",
    dateFieldLabel: "Received date",
    dateMode: "row",
    categoryLabel: "Category",
    columns: [{ key: "date", label: "Received" }, { key: "reference", label: "Batch" }, { key: "subject", label: "Product" }, category, qty, { key: "amount", label: "Stock Value (Rs.)" }, { key: "status", label: "Expiry" }],
    rows: getBatchRows(source.inventory)
      .filter((batch) => batch.balance > 0)
      .map((batch) => {
        const product = productInfo(source, batch.productId);
        return {
          id: batch.id,
          date: batch.receivedDate,
          reference: batch.batchNumber,
          subject: product.name,
          category: product.category,
          quantity: batch.balance,
          amount: batch.balance * batch.unitCost,
          status: batch.status,
        };
      }),
    summarize: (rows) => [
      { label: "Batches in Stock", value: count(rows) },
      { label: "Stock Units", value: String(sum(rows, "quantity")) },
      { label: "Stock Value (at cost)", value: formatReportAmount(sum(rows, "amount")) },
    ],
  }),

  expiry: (source) => ({
    title: "Expiry Report",
    description: "Batches with stock, by expiry date. Expired stock cannot be sold.",
    dateFieldLabel: "Expiry date",
    dateMode: "row",
    categoryLabel: "Supplier",
    columns: [{ key: "date", label: "Expiry Date" }, { key: "reference", label: "Batch" }, { key: "subject", label: "Product" }, { key: "category", label: "Supplier" }, qty, { key: "amount", label: "Value at Cost (Rs.)" }, status],
    rows: getBatchRows(source.inventory)
      .filter((batch) => batch.balance > 0)
      .map((batch) => ({
        id: batch.id,
        date: batch.expiryDate,
        reference: batch.batchNumber,
        subject: productInfo(source, batch.productId).name,
        category: source.suppliers.find((item) => item.id === batch.supplierId)?.name ?? "Opening stock",
        quantity: batch.balance,
        amount: batch.balance * batch.unitCost,
        status: getExpiryStatus(batch.expiryDate),
      })),
    summarize: (rows) => [
      { label: "Batches", value: count(rows) },
      { label: "Expired Batches", value: count(rows, "Expired") },
      { label: "Expiring Batches", value: count(rows, "Expiring") },
    ],
  }),

  purchases: (source) => ({
    title: "Purchase Report",
    description: "Supplier purchases and their status. Approved supplier returns are shown as negative rows.",
    dateFieldLabel: "Invoice date",
    dateMode: "row",
    categoryLabel: "Payment status",
    columns: [date, ref, { key: "subject", label: "Supplier" }, { key: "category", label: "Payment" }, { key: "amount", label: "Amount (Rs.)" }, status],
    rows: [
      ...source.purchases.map((purchase) => ({
        id: purchase.id,
        date: purchase.invoiceDate,
        reference: purchase.purchaseNumber,
        subject: source.suppliers.find((item) => item.id === purchase.supplierId)?.name ?? "Supplier",
        category: purchase.status === "Received" ? getPaymentStatus(purchase) : "—",
        amount: getPurchaseTotal(purchase),
        status: purchase.status,
      })),
      ...completedReturns(source, "Supplier return").map((record) => ({
        id: record.id,
        date: returnDate(record),
        reference: `${record.returnNumber} (${record.reference})`,
        subject: record.partyName,
        category: "Supplier return",
        amount: -record.value,
        status: "Returned",
      })),
    ],
    summarize: (rows) => [
      { label: "Purchases", value: String(rows.filter((row) => row.status !== "Returned").length) },
      { label: "Received Value (after returns)", value: formatReportAmount(sum(rows.filter((row) => row.status === "Received" || row.status === "Returned"), "amount")) },
      { label: "Drafts Not Yet Received", value: count(rows, "Draft") },
    ],
  }),

  receivables: (source) => {
    const today = todayISO();
    return {
      title: "Receivables Report",
      description: "Customer credit (udhaar) balances from the credit ledger.",
      dateFieldLabel: "Last credit activity",
      dateMode: "row",
      categoryLabel: "Area",
      columns: [{ key: "date", label: "Last Activity" }, { key: "subject", label: "Customer" }, { key: "category", label: "Area" }, { key: "amount", label: "Outstanding (Rs.)" }, status],
      // Only customers who have used credit (have ledger entries).
      rows: source.customers
        .filter((customer) => source.creditEntries.some((entry) => entry.customerId === customer.id))
        .map((customer) => {
          const balance = customer.outstanding;
          return {
            id: customer.id,
            date: latest(source.creditEntries.filter((entry) => entry.customerId === customer.id).map((entry) => entry.date)),
            reference: customer.phone,
            subject: customer.name,
            category: customer.area,
            amount: balance,
            status:
              balance > 0
                ? customer.nextDueDate && customer.nextDueDate < today ? "Overdue" : "Outstanding"
                : balance < 0 ? "Advance" : "Clear",
          };
        }),
      summarize: (rows) => [
        { label: "Customers", value: count(rows) },
        { label: "Total Outstanding", value: formatReportAmount(rows.reduce((total, row) => total + Math.max(0, row.amount), 0)) },
        { label: "Overdue Customers", value: count(rows, "Overdue") },
      ],
    };
  },

  "product-sales": (source, period) => {
    const byProduct = new Map<string, ReportRow>();
    const row = (productId: string) => {
      const product = productInfo(source, productId);
      const existing = byProduct.get(productId) ?? { id: productId, date: "", reference: product.sku, subject: product.name, category: product.category, quantity: 0, amount: 0 };
      byProduct.set(productId, existing);
      return existing;
    };

    for (const sale of completedSales(source).filter((item) => inPeriod(item.date, period))) {
      const subtotal = sale.items.reduce((total, item) => total + item.quantity * item.unitPrice, 0);
      const share = subtotal > 0 ? (subtotal - sale.discount) / subtotal : 1;
      for (const item of sale.items) {
        const entry = row(item.productId);
        entry.quantity = (entry.quantity ?? 0) + item.quantity;
        entry.amount += item.quantity * item.unitPrice * share;
        entry.date = latest([entry.date, sale.date]);
      }
    }
    for (const record of completedReturns(source, "Customer return").filter((item) => inPeriod(returnDate(item), period))) {
      const entry = row(record.productId);
      entry.quantity = (entry.quantity ?? 0) - record.quantity;
      entry.amount -= record.value;
    }

    return {
      title: "Product Sales Report",
      description: "Units sold and revenue per product (after invoice discounts and approved returns) for the selected period.",
      dateFieldLabel: "Sale date",
      dateMode: "period",
      categoryLabel: "Category",
      columns: [{ key: "date", label: "Last Sale" }, { key: "reference", label: "SKU" }, { key: "subject", label: "Product" }, category, { key: "quantity", label: "Units Sold" }, { key: "amount", label: "Revenue (Rs.)" }],
      rows: [...byProduct.values()]
        .map((entry) => ({ ...entry, amount: Math.round(entry.amount * 100) / 100 }))
        .sort((a, b) => b.amount - a.amount),
      summarize: (rows) => [
        { label: "Products", value: count(rows) },
        { label: "Units Sold", value: String(sum(rows, "quantity")) },
        { label: "Revenue", value: formatReportAmount(sum(rows, "amount")) },
      ],
    };
  },

  "low-stock": (source) => ({
    title: "Low-Stock Report",
    description: "Active products at or below their low-stock level, based on sellable stock right now.",
    dateFieldLabel: "Today",
    dateMode: "none",
    categoryLabel: "Category",
    columns: [{ key: "reference", label: "SKU" }, { key: "subject", label: "Product" }, category, { key: "quantity", label: "Sellable Qty" }, { key: "cost", label: "Low-Stock Level" }, status],
    rows: source.products
      .filter((product) => product.isActive && getStockState(product) !== "In stock")
      .map((product) => ({
        id: product.id,
        date: todayISO(),
        reference: product.sku,
        subject: `${product.name} ${product.pack}`,
        category: product.category,
        quantity: product.stock,
        cost: product.lowStockLevel,
        amount: 0,
        status: getStockState(product),
      })),
    summarize: (rows) => [
      { label: "Products", value: count(rows) },
      { label: "Low Stock", value: count(rows, "Low stock") },
      { label: "Out of Stock", value: count(rows, "Out of stock") },
    ],
  }),

  suppliers: (source, period) => ({
    title: "Supplier Report",
    description: "Received purchases in the selected period and what the shop owes each supplier today.",
    dateFieldLabel: "Purchase date",
    dateMode: "period",
    categoryLabel: "Supplier status",
    columns: [{ key: "date", label: "Last Purchase" }, { key: "subject", label: "Supplier" }, { key: "category", label: "Supplier Status" }, { key: "amount", label: "Purchases (Rs.)" }, { key: "cost", label: "Payable Today (Rs.)" }, status],
    rows: source.suppliers.map((supplier) => {
      const received = source.purchases.filter(
        (purchase) => purchase.supplierId === supplier.id && purchase.status === "Received" && inPeriod(purchase.invoiceDate, period)
      );
      return {
        id: supplier.id,
        date: latest(received.map((purchase) => purchase.invoiceDate)),
        reference: supplier.phone,
        subject: supplier.name,
        category: supplier.status,
        amount: received.reduce((total, purchase) => total + getPurchaseTotal(purchase), 0),
        cost: supplier.payable,
        status: supplier.payable > 0 ? "Payable" : "Clear",
      };
    }),
    summarize: (rows) => [
      { label: "Suppliers", value: count(rows) },
      { label: "Purchases in Period", value: formatReportAmount(sum(rows, "amount")) },
      { label: "Total Payable Today", value: formatReportAmount(sum(rows, "cost")) },
    ],
  }),

  customers: (source, period) => ({
    title: "Customer Report",
    description: "Completed purchases in the selected period and each customer's outstanding balance today.",
    dateFieldLabel: "Sale date",
    dateMode: "period",
    categoryLabel: "Area",
    columns: [{ key: "date", label: "Last Purchase" }, { key: "subject", label: "Customer" }, { key: "category", label: "Area" }, qty, { key: "amount", label: "Purchases (Rs.)" }, { key: "cost", label: "Outstanding Today (Rs.)" }, status],
    rows: source.customers.map((customer) => {
      const own = completedSales(source).filter((sale) => sale.customerId === customer.id && inPeriod(sale.date, period));
      return {
        id: customer.id,
        date: latest(own.map((sale) => sale.date)),
        reference: customer.phone,
        subject: customer.name,
        category: customer.area,
        quantity: own.length,
        amount: own.reduce((total, sale) => total + getSaleTotal(sale), 0),
        cost: customer.outstanding,
        status: customer.status,
      };
    }),
    summarize: (rows) => [
      { label: "Customers", value: count(rows) },
      { label: "Purchases in Period", value: formatReportAmount(sum(rows, "amount")) },
      { label: "Total Outstanding Today", value: formatReportAmount(rows.reduce((total, row) => total + Math.max(0, row.cost ?? 0), 0)) },
    ],
  }),

  expenses: (source) => ({
    title: "Expense Report",
    description: "Operating expenses by category. Product purchase costs are not included.",
    dateFieldLabel: "Expense date",
    dateMode: "row",
    categoryLabel: "Expense category",
    columns: [date, ref, { key: "subject", label: "Description" }, { key: "category", label: "Expense Category" }, { key: "status", label: "Paid Via" }, { key: "amount", label: "Amount (Rs.)" }],
    rows: source.expenses.map((expense) => ({
      id: expense.id,
      date: expense.date,
      reference: `EXP-${expense.id.slice(0, 6).toUpperCase()}`,
      subject: expense.description,
      category: expense.category,
      status: expense.paidVia,
      amount: expense.amount,
    })),
    summarize: (rows) => {
      const byCategory = new Map<string, number>();
      for (const row of rows) byCategory.set(row.category, (byCategory.get(row.category) ?? 0) + row.amount);
      const largest = [...byCategory.entries()].sort((a, b) => b[1] - a[1])[0];
      return [
        { label: "Expenses", value: count(rows) },
        { label: "Total Expenses", value: formatReportAmount(sum(rows, "amount")) },
        { label: "Largest Category", value: largest ? `${largest[0]} (${formatReportAmount(largest[1])})` : "—" },
      ];
    },
  }),
};

/** Builds one report from live records. Row-dated reports are filtered to the period here too. */
export function buildDetailedReport(type: ReportType, source: ReportSources, period: ReportPeriod): DetailedReport {
  const report = builders[type](source, period);

  if (report.dateMode !== "row") return report;

  return {
    ...report,
    rows: report.rows
      .filter((row) => (!period.from && !period.to) || (row.date !== "" && inPeriod(row.date, period)))
      .sort((a, b) => b.date.localeCompare(a.date)),
  };
}