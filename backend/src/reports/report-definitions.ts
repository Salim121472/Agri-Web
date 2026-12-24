import type { Permission } from '../users/permissions';

/*
 * Module 17 — what each report is: title, columns, filters and who may open it.
 * Titles, descriptions and columns are the same as in the frontend (data/reports/reportDetails.ts).
 * How the rows are calculated is in reports.service.ts.
 */

export const REPORT_TYPES = [
  'sales',
  'profit',
  'inventory',
  'expiry',
  'purchases',
  'receivables',
  'product-sales',
  'low-stock',
  'suppliers',
  'customers',
  'expenses',
] as const;
export type ReportType = (typeof REPORT_TYPES)[number];

export type ReportRow = {
  id: string;
  /** YYYY-MM-DD, or "" when the row has no date. */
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

/** `type` tells the screen and the exports how to show the value. */
export type ReportColumn = { key: keyof ReportRow; label: string; type: 'date' | 'text' | 'number' | 'money' };

/**
 * How the date filter works:
 * - "row": keeps rows whose date is inside the range
 * - "period": totals are calculated only from records inside the range
 * - "none": a snapshot of today (dates are not used)
 */
export type ReportDateMode = 'row' | 'period' | 'none';

export type ReportDefinition = {
  title: string;
  description: string;
  dateFieldLabel: string;
  dateMode: ReportDateMode;
  categoryLabel: string;
  columns: ReportColumn[];
  /** Extra filters this report understands, besides dates, category and search. */
  filters: ('productId' | 'customerId' | 'supplierId')[];
  /** Needed besides "reports.view": money figures, or stock at cost price. */
  permission?: Permission;
};

const date = (label = 'Date'): ReportColumn => ({ key: 'date', label, type: 'date' });
const text = (key: 'reference' | 'subject' | 'category' | 'status', label: string): ReportColumn => ({ key, label, type: 'text' });
const quantity = (label = 'Qty'): ReportColumn => ({ key: 'quantity', label, type: 'number' });
const money = (key: 'amount' | 'cost' | 'expenses', label: string): ReportColumn => ({ key, label, type: 'money' });

export const REPORTS: Record<ReportType, ReportDefinition> = {
  sales: {
    title: 'Sales Report',
    description: 'Completed sales invoices, with approved customer returns shown as negative rows.',
    dateFieldLabel: 'Sale date',
    dateMode: 'row',
    categoryLabel: 'Payment method',
    columns: [date(), text('reference', 'Reference'), text('subject', 'Customer'), text('category', 'Payment Method'), quantity(), money('amount', 'Amount (Rs.)'), text('status', 'Status')],
    filters: ['customerId'],
    permission: 'reports.financial',
  },
  profit: {
    title: 'Profit Report',
    description:
      'Daily revenue, product cost and expenses. Gross profit = revenue − product cost. Net profit = gross profit − expenses.',
    dateFieldLabel: 'Day',
    dateMode: 'row',
    categoryLabel: 'Month',
    columns: [date(), text('category', 'Month'), money('amount', 'Revenue (Rs.)'), money('cost', 'Product Cost (Rs.)'), money('expenses', 'Expenses (Rs.)')],
    filters: [],
    permission: 'reports.financial',
  },
  inventory: {
    title: 'Inventory Report',
    description: 'Current stock by batch, valued at batch cost.',
    dateFieldLabel: 'Received date',
    dateMode: 'row',
    categoryLabel: 'Category',
    columns: [date('Received'), text('reference', 'Batch'), text('subject', 'Product'), text('category', 'Category'), quantity(), money('amount', 'Stock Value (Rs.)'), text('status', 'Expiry')],
    filters: ['productId', 'supplierId'],
    permission: 'products.cost',
  },
  expiry: {
    title: 'Expiry Report',
    description: 'Batches with stock, by expiry date. Expired stock cannot be sold.',
    dateFieldLabel: 'Expiry date',
    dateMode: 'row',
    categoryLabel: 'Supplier',
    columns: [date('Expiry Date'), text('reference', 'Batch'), text('subject', 'Product'), text('category', 'Supplier'), quantity(), money('amount', 'Value at Cost (Rs.)'), text('status', 'Status')],
    filters: ['productId', 'supplierId'],
    permission: 'products.cost',
  },
  purchases: {
    title: 'Purchase Report',
    description: 'Supplier purchases and their status. Approved supplier returns are shown as negative rows.',
    dateFieldLabel: 'Invoice date',
    dateMode: 'row',
    categoryLabel: 'Payment status',
    columns: [date(), text('reference', 'Reference'), text('subject', 'Supplier'), text('category', 'Payment'), money('amount', 'Amount (Rs.)'), text('status', 'Status')],
    filters: ['supplierId'],
    permission: 'reports.financial',
  },
  receivables: {
    title: 'Receivables Report',
    description: 'Customer credit (udhaar) balances from the credit ledger.',
    dateFieldLabel: 'Last credit activity',
    dateMode: 'row',
    categoryLabel: 'Area',
    columns: [date('Last Activity'), text('subject', 'Customer'), text('category', 'Area'), money('amount', 'Outstanding (Rs.)'), text('status', 'Status')],
    filters: ['customerId'],
    permission: 'reports.financial',
  },
  'product-sales': {
    title: 'Product Sales Report',
    description: 'Units sold and revenue per product (after invoice discounts and approved returns) for the selected period.',
    dateFieldLabel: 'Sale date',
    dateMode: 'period',
    categoryLabel: 'Category',
    columns: [date('Last Sale'), text('reference', 'SKU'), text('subject', 'Product'), text('category', 'Category'), quantity('Units Sold'), money('amount', 'Revenue (Rs.)')],
    filters: ['productId', 'customerId'],
    permission: 'reports.financial',
  },
  'low-stock': {
    title: 'Low-Stock Report',
    description: 'Active products at or below their low-stock level, based on sellable stock right now.',
    dateFieldLabel: 'Today',
    dateMode: 'none',
    categoryLabel: 'Category',
    // The level is a number of units, kept in "cost" as in the frontend.
    columns: [text('reference', 'SKU'), text('subject', 'Product'), text('category', 'Category'), quantity('Sellable Qty'), { key: 'cost', label: 'Low-Stock Level', type: 'number' }, text('status', 'Status')],
    filters: ['productId'],
  },
  suppliers: {
    title: 'Supplier Report',
    description: 'Received purchases in the selected period and what the shop owes each supplier today.',
    dateFieldLabel: 'Purchase date',
    dateMode: 'period',
    categoryLabel: 'Supplier status',
    columns: [date('Last Purchase'), text('subject', 'Supplier'), text('category', 'Supplier Status'), money('amount', 'Purchases (Rs.)'), money('cost', 'Payable Today (Rs.)'), text('status', 'Status')],
    filters: ['supplierId'],
    permission: 'reports.financial',
  },
  customers: {
    title: 'Customer Report',
    description: "Completed purchases in the selected period and each customer's outstanding balance today.",
    dateFieldLabel: 'Sale date',
    dateMode: 'period',
    categoryLabel: 'Area',
    columns: [date('Last Purchase'), text('subject', 'Customer'), text('category', 'Area'), quantity(), money('amount', 'Purchases (Rs.)'), money('cost', 'Outstanding Today (Rs.)'), text('status', 'Status')],
    filters: ['customerId'],
    permission: 'reports.financial',
  },
  expenses: {
    title: 'Expense Report',
    description: 'Operating expenses by category. Product purchase costs are not included.',
    dateFieldLabel: 'Expense date',
    dateMode: 'row',
    categoryLabel: 'Expense category',
    columns: [date(), text('reference', 'Reference'), text('subject', 'Description'), text('category', 'Expense Category'), text('status', 'Paid Via'), money('amount', 'Amount (Rs.)')],
    filters: [],
    permission: 'reports.financial',
  },
};

// ─── Summary cards ───────────────────────────────────────────────────────────

export type ReportSummaryCard = { label: string; value: string };

export const formatReportAmount = (value: number) => `Rs. ${value.toLocaleString('en-PK', { maximumFractionDigits: 2 })}`;

const sum = (rows: ReportRow[], key: 'amount' | 'cost' | 'expenses' | 'quantity') =>
  rows.reduce((total, row) => total + (row[key] ?? 0), 0);
const amount = (rows: ReportRow[], key: 'amount' | 'cost' | 'expenses' = 'amount') => formatReportAmount(sum(rows, key));
const withStatus = (rows: ReportRow[], ...statuses: string[]) => rows.filter((row) => statuses.includes(row.status ?? ''));
/** Advances (negative balances) do not lower the total that is owed. */
const owed = (rows: ReportRow[], key: 'amount' | 'cost') =>
  formatReportAmount(rows.reduce((total, row) => total + Math.max(0, row[key] ?? 0), 0));

/** The cards above the table, calculated from the rows left after filtering. */
export const SUMMARIES: Record<ReportType, (rows: ReportRow[]) => ReportSummaryCard[]> = {
  sales: (rows) => [
    { label: 'Invoices', value: String(withStatus(rows, 'Completed').length) },
    { label: 'Returns', value: formatReportAmount(Math.abs(sum(withStatus(rows, 'Returned'), 'amount'))) },
    { label: 'Net Sales', value: amount(rows) },
  ],
  profit: (rows) => {
    const gross = sum(rows, 'amount') - sum(rows, 'cost');
    return [
      { label: 'Revenue', value: amount(rows) },
      { label: 'Gross Profit (revenue − product cost)', value: formatReportAmount(gross) },
      { label: 'Net Profit (after expenses)', value: formatReportAmount(gross - sum(rows, 'expenses')) },
    ];
  },
  inventory: (rows) => [
    { label: 'Batches in Stock', value: String(rows.length) },
    { label: 'Stock Units', value: String(sum(rows, 'quantity')) },
    { label: 'Stock Value (at cost)', value: amount(rows) },
  ],
  expiry: (rows) => [
    { label: 'Batches', value: String(rows.length) },
    { label: 'Expired Batches', value: String(withStatus(rows, 'Expired').length) },
    { label: 'Expiring Batches', value: String(withStatus(rows, 'Expiring').length) },
  ],
  purchases: (rows) => [
    { label: 'Purchases', value: String(rows.length - withStatus(rows, 'Returned').length) },
    { label: 'Received Value (after returns)', value: amount(withStatus(rows, 'Received', 'Returned')) },
    { label: 'Drafts Not Yet Received', value: String(withStatus(rows, 'Draft').length) },
  ],
  receivables: (rows) => [
    { label: 'Customers', value: String(rows.length) },
    { label: 'Total Outstanding', value: owed(rows, 'amount') },
    { label: 'Overdue Customers', value: String(withStatus(rows, 'Overdue').length) },
  ],
  'product-sales': (rows) => [
    { label: 'Products', value: String(rows.length) },
    { label: 'Units Sold', value: String(sum(rows, 'quantity')) },
    { label: 'Revenue', value: amount(rows) },
  ],
  'low-stock': (rows) => [
    { label: 'Products', value: String(rows.length) },
    { label: 'Low Stock', value: String(withStatus(rows, 'Low stock').length) },
    { label: 'Out of Stock', value: String(withStatus(rows, 'Out of stock').length) },
  ],
  suppliers: (rows) => [
    { label: 'Suppliers', value: String(rows.length) },
    { label: 'Purchases in Period', value: amount(rows) },
    { label: 'Total Payable Today', value: amount(rows, 'cost') },
  ],
  customers: (rows) => [
    { label: 'Customers', value: String(rows.length) },
    { label: 'Purchases in Period', value: amount(rows) },
    { label: 'Total Outstanding Today', value: owed(rows, 'cost') },
  ],
  expenses: (rows) => {
    const byCategory = new Map<string, number>();
    for (const row of rows) byCategory.set(row.category, (byCategory.get(row.category) ?? 0) + row.amount);
    const largest = [...byCategory.entries()].sort((a, b) => b[1] - a[1])[0];
    return [
      { label: 'Expenses', value: String(rows.length) },
      { label: 'Total Expenses', value: amount(rows) },
      { label: 'Largest Category', value: largest ? `${largest[0]} (${formatReportAmount(largest[1])})` : '—' },
    ];
  },
};