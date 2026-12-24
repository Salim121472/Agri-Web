import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common';

import { BatchesService } from '../batches/batches.service';
import type { AuthUser } from '../common/auth-user';
import { CreditLedgerService } from '../credit-ledger/credit-ledger.service';
import type { ExpenseCategory, PaymentMethod, PurchaseStatus, SalePaymentMethod } from '../generated/prisma/enums';
import { InventoryService } from '../inventory/inventory.service';
import { dateFromIso, isoFromDate, localDayRange, localIsoDate, roundMoney, todayIso } from '../payments/payments.dates';
import { SupplierPaymentsService } from '../payments/supplier-payments.service';
import { PrismaService } from '../prisma/prisma.service';
import { paidLaterTotal, purchasePaymentStatus, purchaseTotal, returnCreditFilter, returnCreditTotal } from '../purchases/purchase-totals';
import { saleCost, saleSubtotal, saleTotal } from '../sales/sale-totals';
import { hasPermission } from '../users/permissions';
import type { ReportQuery, SalesTrendQuery } from './dto/reports.dto';
import { REPORT_TYPES, REPORTS, SUMMARIES, type ReportRow, type ReportType } from './report-definitions';

const SALE_METHODS: Record<SalePaymentMethod, string> = { CASH: 'Cash', BANK: 'Bank', CARD: 'Card', CREDIT: 'Credit' };
const METHODS: Record<PaymentMethod, string> = { CASH: 'Cash', BANK: 'Bank', CARD: 'Card' };
const PURCHASE_STATUSES: Record<PurchaseStatus, string> = { DRAFT: 'Draft', RECEIVED: 'Received', CANCELLED: 'Cancelled' };
const EXPENSE_CATEGORIES: Record<ExpenseCategory, string> = {
  TRANSPORT: 'Transport',
  UTILITIES: 'Utilities',
  SALARIES: 'Salaries',
  RENT: 'Rent',
  MAINTENANCE: 'Maintenance',
  DELIVERY: 'Delivery',
  OTHER: 'Other',
};

const DEFAULT_TREND_DAYS = 14;

/** The dates and record filters the rows are built with. */
type Filter = Pick<ReportQuery, 'from' | 'to' | 'productId' | 'customerId' | 'supplierId'>;

export type Report = Awaited<ReturnType<ReportsService['report']>>;

/**
 * Module 17 — Reports.
 *
 * - Every report is built from the real records when it is opened: sales (11), returns (14),
 *   stock ledger (6, 7), purchases (9), credit ledger (12), supplier payments (13), expenses (15).
 *   Nothing is typed in or stored as a total, and there is no limit on the number of records.
 * - Gross profit = revenue − product cost. Net profit = gross profit − expenses.
 *   Revenue is completed sales after discounts, minus approved customer returns. Restocked units
 *   give their cost back; damaged units stay a loss.
 * - "reports.view" opens the reports. Money reports also need "reports.financial", and stock
 *   at cost needs "products.cost" (see REPORTS in report-definitions.ts).
 */
@Injectable()
export class ReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly batches: BatchesService,
    private readonly inventory: InventoryService,
    private readonly creditLedger: CreditLedgerService,
    private readonly supplierPayments: SupplierPaymentsService,
  ) {}

  // ─── Read ────────────────────────────────────────────────────────────────

  /** The reports this role may open. */
  list(user: AuthUser) {
    return REPORT_TYPES.filter((type) => this.canOpen(type, user)).map((type) => {
      const { title, description, dateMode, filters } = REPORTS[type];
      return { type, title, description, dateMode, filters };
    });
  }

  /** One report: columns, rows left after the filters, and the summary cards of those rows. */
  async report(type: ReportType, query: ReportQuery, user: AuthUser) {
    if (!this.canOpen(type, user)) throw new ForbiddenException('You do not have permission to open this report.');

    const { filters, permission: _permission, ...definition } = REPORTS[type];
    if (query.from && query.to && query.from > query.to) {
      throw new BadRequestException('From Date cannot be later than To Date.');
    }
    for (const [key, name] of [['productId', 'product'], ['customerId', 'customer'], ['supplierId', 'supplier']] as const) {
      if (query[key] && !filters.includes(key)) {
        throw new BadRequestException(`The ${definition.title} cannot be filtered by ${name}.`);
      }
    }

    const usesDates = definition.dateMode !== 'none';
    const filter: Filter = { ...query, from: usesDates ? query.from : undefined, to: usesDates ? query.to : undefined };
    let rows = await this.rows(type, filter, user);

    // "row" reports: only rows dated inside the range, newest first.
    if (definition.dateMode === 'row') {
      rows = rows
        .filter((row) => (!filter.from || row.date >= filter.from) && (!filter.to || (row.date !== '' && row.date <= filter.to)))
        .sort((a, b) => b.date.localeCompare(a.date));
    }

    const totalRows = rows.length;
    const categories = [...new Set(rows.map((row) => row.category))].sort((a, b) => a.localeCompare(b));

    const search = query.search?.toLowerCase();
    rows = rows.filter(
      (row) =>
        (!query.category || row.category === query.category) &&
        (!search || `${row.subject} ${row.reference} ${row.category} ${row.status ?? ''}`.toLowerCase().includes(search)),
    );

    return {
      type,
      ...definition,
      from: filter.from ?? null,
      to: filter.to ?? null,
      /** Values for the category filter, before category and search are applied. */
      categories,
      totalRows,
      summary: SUMMARIES[type](rows),
      rows,
    };
  }

  /** Net sales per day (completed sales − approved customer returns), oldest first. */
  async salesTrend(query: SalesTrendQuery, user: AuthUser) {
    if (!hasPermission(user.role, 'reports.financial')) {
      throw new ForbiddenException('You do not have permission to open this report.');
    }

    const to = todayIso();
    const start = dateFromIso(to);
    start.setUTCDate(start.getUTCDate() - ((query.days ?? DEFAULT_TREND_DAYS) - 1));
    const from = isoFromDate(start);

    const totals = new Map<string, number>();
    for (const day = new Date(start); isoFromDate(day) <= to; day.setUTCDate(day.getUTCDate() + 1)) {
      totals.set(isoFromDate(day), 0);
    }
    for (const row of await this.salesRows({ from, to })) {
      totals.set(row.date, roundMoney((totals.get(row.date) ?? 0) + row.amount));
    }

    return [...totals.entries()].map(([date, amount]) => ({
      date,
      day: dateFromIso(date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', timeZone: 'UTC' }),
      amount,
    }));
  }

  /** Shop name for the top of the exported files. */
  async shopName() {
    const shop = await this.prisma.businessSetting.findUnique({ where: { id: 1 }, select: { shopName: true } });
    return shop?.shopName ?? 'Agribusiness';
  }

  // ─── Rows of each report ─────────────────────────────────────────────────

  private rows(type: ReportType, filter: Filter, user: AuthUser): Promise<ReportRow[]> {
    switch (type) {
      case 'sales':
        return this.salesRows(filter);
      case 'profit':
        return this.profitRows(filter);
      case 'inventory':
      case 'expiry':
        return this.batchRows(type, filter, user);
      case 'purchases':
        return this.purchaseRows(filter);
      case 'receivables':
        return this.receivableRows(filter);
      case 'product-sales':
        return this.productSalesRows(filter);
      case 'low-stock':
        return this.lowStockRows(filter);
      case 'suppliers':
        return this.supplierRows(filter);
      case 'customers':
        return this.customerRows(filter);
      case 'expenses':
        return this.expenseRows(filter);
    }
  }

  private async salesRows(filter: Filter): Promise<ReportRow[]> {
    const [sales, returns] = await Promise.all([this.sales(filter), this.customerReturns(filter)]);
    return [
      ...sales.map((sale) => ({
        id: sale.id,
        date: isoFromDate(sale.saleDate),
        reference: sale.invoiceNumber,
        subject: sale.customerName,
        category: SALE_METHODS[sale.paymentMethod],
        quantity: sale.items.reduce((total, item) => total + item.quantity, 0),
        amount: saleTotal(sale),
        status: 'Completed',
      })),
      ...returns.map((item) => ({
        id: item.id,
        date: item.date,
        reference: `${item.returnNumber} (${item.reference})`,
        subject: item.partyName,
        category: 'Customer return',
        quantity: -item.quantity,
        amount: -item.value,
        status: 'Returned',
      })),
    ];
  }

  /** One row per day with sales, returns or expenses. */
  private async profitRows(filter: Filter): Promise<ReportRow[]> {
    const [sales, returns, expenses] = await Promise.all([
      this.sales(filter),
      this.customerReturns(filter),
      this.expenseRows(filter),
    ]);

    const days = new Map<string, { amount: number; cost: number; expenses: number }>();
    const add = (date: string, amount: number, cost: number, expense: number) => {
      const row = days.get(date) ?? { amount: 0, cost: 0, expenses: 0 };
      days.set(date, {
        amount: roundMoney(row.amount + amount),
        cost: roundMoney(row.cost + cost),
        expenses: roundMoney(row.expenses + expense),
      });
    };

    for (const sale of sales) add(isoFromDate(sale.saleDate), saleTotal(sale), saleCost(sale.items), 0);
    // Restocked units go back to stock, so their cost is no longer a sold cost. Damaged units stay a loss.
    for (const item of returns) add(item.date, -item.value, item.restocked ? -item.quantity * item.unitCost : 0, 0);
    for (const expense of expenses) add(expense.date, 0, 0, expense.amount);

    return [...days.entries()].map(([date, value]) => ({
      id: date,
      date,
      reference: `DAY-${date.replace(/-/g, '')}`,
      subject: 'Daily summary',
      category: dateFromIso(date).toLocaleDateString('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' }),
      ...value,
    }));
  }

  /** Batches that still have stock, at batch cost: by received date (inventory) or expiry date (expiry). */
  private async batchRows(type: 'inventory' | 'expiry', filter: Filter, user: AuthUser): Promise<ReportRow[]> {
    const [batches, products, suppliers] = await Promise.all([
      this.batches.list({ productId: filter.productId, hideEmpty: true }, user),
      this.productInfo(),
      this.prisma.supplier.findMany({ select: { id: true, name: true } }),
    ]);
    const supplierNames = new Map(suppliers.map((supplier) => [supplier.id, supplier.name]));

    return batches
      .filter((batch) => !filter.supplierId || batch.supplierId === filter.supplierId)
      .map((batch) => ({
        id: batch.id,
        date: type === 'inventory' ? batch.receivedDate : batch.expiryDate,
        reference: batch.batchNumber,
        subject: `${batch.productName} ${batch.productPack}`,
        category:
          type === 'inventory'
            ? (products.get(batch.productId)?.category ?? 'Uncategorised')
            : ((batch.supplierId && supplierNames.get(batch.supplierId)) || 'Opening stock'),
        quantity: batch.balance,
        amount: roundMoney(batch.balance * (batch.unitCost ?? 0)),
        status: batch.status,
      }));
  }

  private async purchaseRows(filter: Filter): Promise<ReportRow[]> {
    const [purchases, returns] = await Promise.all([
      this.prisma.purchase.findMany({
        where: { invoiceDate: this.dateRange(filter), supplierId: filter.supplierId },
        select: {
          id: true,
          purchaseNumber: true,
          invoiceDate: true,
          status: true,
          discount: true,
          additionalCosts: true,
          paidAmount: true,
          supplier: { select: { name: true } },
          items: { select: { quantity: true, unitCost: true } },
          supplierPayments: { select: { amount: true, reversedAt: true } },
          returns: { where: returnCreditFilter, select: { items: { select: { value: true } } } },
        },
        orderBy: [{ invoiceDate: 'desc' }, { purchaseNumber: 'desc' }],
      }),
      this.returnLines('SUPPLIER_RETURN', filter),
    ]);

    return [
      ...purchases.map((purchase) => ({
        id: purchase.id,
        date: isoFromDate(purchase.invoiceDate),
        reference: purchase.purchaseNumber,
        subject: purchase.supplier.name,
        category:
          purchase.status === 'RECEIVED'
            ? purchasePaymentStatus(purchase, paidLaterTotal(purchase.supplierPayments) + returnCreditTotal(purchase.returns))
            : '—',
        amount: purchaseTotal(purchase),
        status: PURCHASE_STATUSES[purchase.status],
      })),
      ...returns.map((item) => ({
        id: item.id,
        date: item.date,
        reference: `${item.returnNumber} (${item.reference})`,
        subject: item.partyName,
        category: 'Supplier return',
        amount: -item.value,
        status: 'Returned',
      })),
    ];
  }

  /** Customers who have used credit, with their balance today and the date of their last ledger line. */
  private async receivableRows(filter: Filter): Promise<ReportRow[]> {
    const lastActivity = new Map<string, string>();
    for (const entry of await this.creditLedger.entries({ customerId: filter.customerId })) {
      if (entry.date > (lastActivity.get(entry.customerId) ?? '')) lastActivity.set(entry.customerId, entry.date);
    }

    const customers = await this.prisma.customer.findMany({
      where: { id: { in: [...lastActivity.keys()] } },
      select: { id: true, name: true, phone: true, area: true },
      orderBy: { name: 'asc' },
    });
    const summaries = await this.creditLedger.balances(customers.map((customer) => customer.id));

    return customers.map((customer) => {
      const { balance = 0, overdue = false } = summaries.get(customer.id) ?? {};
      return {
        id: customer.id,
        date: lastActivity.get(customer.id) ?? '',
        reference: customer.phone,
        subject: customer.name,
        category: customer.area,
        amount: balance,
        status: balance > 0 ? (overdue ? 'Overdue' : 'Outstanding') : balance < 0 ? 'Advance' : 'Clear',
      };
    });
  }

  /** Units and revenue per product. A discount on the whole invoice is shared between its lines. */
  private async productSalesRows(filter: Filter): Promise<ReportRow[]> {
    const [sales, returns, products] = await Promise.all([
      this.sales(filter),
      this.customerReturns(filter),
      this.productInfo(),
    ]);

    const totals = new Map<string, { date: string; quantity: number; amount: number }>();
    const add = (productId: string, date: string, quantity: number, amount: number) => {
      const row = totals.get(productId) ?? { date: '', quantity: 0, amount: 0 };
      totals.set(productId, {
        date: date > row.date ? date : row.date,
        quantity: row.quantity + quantity,
        amount: row.amount + amount,
      });
    };

    for (const sale of sales) {
      const subtotal = saleSubtotal(sale.items);
      const share = subtotal > 0 ? (subtotal - Number(sale.discount)) / subtotal : 1;
      for (const item of sale.items) {
        add(item.productId, isoFromDate(sale.saleDate), item.quantity, item.quantity * Number(item.unitPrice) * share);
      }
    }
    // The date column is the last sale, so a return does not change it.
    for (const item of returns) add(item.productId, '', -item.quantity, -item.value);

    return [...totals.entries()]
      .filter(([productId]) => !filter.productId || productId === filter.productId)
      .map(([productId, total]) => {
        const product = products.get(productId);
        return {
          id: productId,
          date: total.date,
          reference: product?.sku ?? '—',
          subject: product?.name ?? 'Unknown product',
          category: product?.category ?? 'Uncategorised',
          quantity: total.quantity,
          amount: roundMoney(total.amount),
        };
      })
      .sort((a, b) => b.amount - a.amount || a.subject.localeCompare(b.subject));
  }

  private async lowStockRows(filter: Filter): Promise<ReportRow[]> {
    const [low, products] = await Promise.all([this.inventory.lowStock(), this.productInfo()]);
    return low.products
      .filter((row) => !filter.productId || row.productId === filter.productId)
      .map((row) => ({
        id: row.productId,
        date: todayIso(),
        reference: row.productSku,
        subject: `${row.productName} ${row.productPack}`,
        category: products.get(row.productId)?.category ?? 'Uncategorised',
        quantity: row.sellable,
        cost: row.lowStockLevel,
        amount: 0,
        status: row.state,
      }));
  }

  private async supplierRows(filter: Filter): Promise<ReportRow[]> {
    const suppliers = await this.prisma.supplier.findMany({
      where: { id: filter.supplierId },
      select: {
        id: true,
        name: true,
        phone: true,
        status: true,
        purchases: {
          where: { status: 'RECEIVED', invoiceDate: this.dateRange(filter) },
          select: {
            invoiceDate: true,
            discount: true,
            additionalCosts: true,
            items: { select: { quantity: true, unitCost: true } },
          },
          orderBy: { invoiceDate: 'desc' },
        },
      },
      orderBy: { name: 'asc' },
    });
    const payables = await this.supplierPayments.currentPayables(this.prisma, suppliers.map((supplier) => supplier.id));

    return suppliers.map((supplier) => {
      const payable = Math.max(0, payables.get(supplier.id) ?? 0);
      return {
        id: supplier.id,
        date: supplier.purchases[0] ? isoFromDate(supplier.purchases[0].invoiceDate) : '',
        reference: supplier.phone,
        subject: supplier.name,
        category: supplier.status === 'ACTIVE' ? 'Active' : 'Inactive',
        amount: roundMoney(supplier.purchases.reduce((total, purchase) => total + purchaseTotal(purchase), 0)),
        cost: payable,
        status: payable > 0 ? 'Payable' : 'Clear',
      };
    });
  }

  private async customerRows(filter: Filter): Promise<ReportRow[]> {
    const [customers, sales] = await Promise.all([
      this.prisma.customer.findMany({
        where: { id: filter.customerId },
        select: { id: true, name: true, phone: true, area: true, status: true },
        orderBy: { name: 'asc' },
      }),
      this.sales(filter),
    ]);
    const balances = await this.creditLedger.balances(customers.map((customer) => customer.id));

    const totals = new Map<string, { date: string; count: number; amount: number }>();
    for (const sale of sales) {
      if (!sale.customerId) continue;
      const row = totals.get(sale.customerId) ?? { date: '', count: 0, amount: 0 };
      const date = isoFromDate(sale.saleDate);
      totals.set(sale.customerId, {
        date: date > row.date ? date : row.date,
        count: row.count + 1,
        amount: roundMoney(row.amount + saleTotal(sale)),
      });
    }

    return customers.map((customer) => {
      const total = totals.get(customer.id);
      return {
        id: customer.id,
        date: total?.date ?? '',
        reference: customer.phone,
        subject: customer.name,
        category: customer.area,
        /** Number of invoices in the period. */
        quantity: total?.count ?? 0,
        amount: total?.amount ?? 0,
        cost: balances.get(customer.id)?.balance ?? 0,
        status: customer.status === 'ACTIVE' ? 'Active' : 'Inactive',
      };
    });
  }

  private async expenseRows(filter: Filter): Promise<ReportRow[]> {
    const expenses = await this.prisma.expense.findMany({
      where: { reversedAt: null, expenseDate: this.dateRange(filter) },
      orderBy: [{ expenseDate: 'desc' }, { createdAt: 'desc' }],
    });
    return expenses.map((expense) => ({
      id: expense.id,
      date: isoFromDate(expense.expenseDate),
      reference: expense.reference,
      subject: expense.description,
      category: EXPENSE_CATEGORIES[expense.category],
      amount: Number(expense.amount),
      status: METHODS[expense.method],
    }));
  }

  // ─── Shared records ──────────────────────────────────────────────────────

  /** Completed sales, newest first. */
  private sales(filter: Filter) {
    return this.prisma.sale.findMany({
      where: { status: 'COMPLETED', saleDate: this.dateRange(filter), customerId: filter.customerId },
      select: {
        id: true,
        invoiceNumber: true,
        saleDate: true,
        customerId: true,
        customerName: true,
        paymentMethod: true,
        discount: true,
        deliveryFee: true,
        items: {
          select: {
            productId: true,
            quantity: true,
            unitPrice: true,
            allocations: { select: { quantity: true, unitCost: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  private customerReturns(filter: Filter) {
    return this.returnLines('CUSTOMER_RETURN', filter);
  }

  /**
   * Approved returns, newest first, on the day they were approved. One line per returned product,
   * with the same ids as the frontend: the first line has the return's id, the next ones "<id>#2"…
   */
  private async returnLines(type: 'CUSTOMER_RETURN' | 'SUPPLIER_RETURN', filter: Filter) {
    const range = filter.from || filter.to ? localDayRange(filter.from ?? '2000-01-01', filter.to ?? '9999-12-30') : null;
    const returns = await this.prisma.return.findMany({
      where: {
        type,
        status: 'COMPLETED',
        ...(range ? { completedAt: { gte: range.start, lt: range.end } } : {}),
        ...(filter.customerId ? { sale: { customerId: filter.customerId } } : {}),
        ...(filter.supplierId ? { purchase: { supplierId: filter.supplierId } } : {}),
      },
      select: {
        id: true,
        returnNumber: true,
        completedAt: true,
        createdAt: true,
        sale: { select: { invoiceNumber: true, customerName: true } },
        purchase: { select: { purchaseNumber: true, supplier: { select: { name: true } } } },
        items: {
          orderBy: { sortOrder: 'asc' },
          select: { productId: true, quantity: true, value: true, unitCost: true, condition: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return returns.flatMap((record) =>
      record.items.map((item, index) => ({
        id: index === 0 ? record.id : `${record.id}#${index + 1}`,
        date: localIsoDate(record.completedAt ?? record.createdAt),
        returnNumber: record.returnNumber,
        reference: record.sale?.invoiceNumber ?? record.purchase?.purchaseNumber ?? '',
        partyName: record.sale?.customerName ?? record.purchase?.supplier.name ?? '',
        productId: item.productId,
        quantity: item.quantity,
        value: Number(item.value),
        unitCost: Number(item.unitCost),
        restocked: item.condition === 'RESTOCK',
      })),
    );
  }

  /** Name with pack, SKU and category of every product. */
  private async productInfo() {
    const products = await this.prisma.product.findMany({
      select: { id: true, name: true, packSize: true, sku: true, category: { select: { name: true } } },
    });
    return new Map(
      products.map((product) => [
        product.id,
        { name: `${product.name} ${product.packSize}`, sku: product.sku, category: product.category.name },
      ]),
    );
  }

  // ─── Helpers ─────────────────────────────────────────────────────────────

  private canOpen(type: ReportType, user: AuthUser) {
    const { permission } = REPORTS[type];
    return !permission || hasPermission(user.role, permission);
  }

  /** Prisma filter for a DATE column. Undefined (no filter) when no dates were chosen. */
  private dateRange({ from, to }: Filter) {
    if (!from && !to) return undefined;
    return { ...(from ? { gte: dateFromIso(from) } : {}), ...(to ? { lte: dateFromIso(to) } : {}) };
  }
}