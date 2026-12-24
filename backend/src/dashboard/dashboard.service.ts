import { Injectable } from '@nestjs/common';

import { BatchesService } from '../batches/batches.service';
import type { AuthUser } from '../common/auth-user';
import { CreditLedgerService } from '../credit-ledger/credit-ledger.service';
import type { SalePaymentMethod, SaleStatus } from '../generated/prisma/enums';
import { InventoryService } from '../inventory/inventory.service';
import { dateFromIso, isoFromDate, localTime, roundMoney, todayIso } from '../payments/payments.dates';
import { SupplierPaymentsService } from '../payments/supplier-payments.service';
import { PrismaService } from '../prisma/prisma.service';
import { saleCost, saleTotal } from '../sales/sale-totals';
import { hasPermission } from '../users/permissions';

const METHOD_LABELS: Record<SalePaymentMethod, string> = { CASH: 'Cash', BANK: 'Bank', CARD: 'Card', CREDIT: 'Credit' };
const STATUS_LABELS: Record<SaleStatus, string> = { COMPLETED: 'Completed', CANCELLED: 'Cancelled' };

const TREND_DAYS = 7;
const RECENT_SALES = 5;
const TOP_PRODUCTS = 5;

/**
 * Module 16 — Dashboard.
 *
 * - Every figure is calculated from the real records when it is asked for. Nothing is stored.
 * - Same formulas as the other modules: sale totals (11), customer balances (12), supplier
 *   payables (13), low stock (7) and expiry (6), so the dashboard always agrees with those pages.
 * - Sales figures count completed sales only. Cancelled sales show only in "recent sales".
 * - Gross profit is an estimate: today's sales − the batch cost of the units sold, before
 *   expenses (Module 15) and customer returns (Module 14).
 * - Stock figures are for every role. Sales, profit, receivables and payables are sent only to
 *   roles with "reports.financial" (Owner, Manager, Accountant); the others get null.
 */
@Injectable()
export class DashboardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly batches: BatchesService,
    private readonly inventory: InventoryService,
    private readonly creditLedger: CreditLedgerService,
    private readonly supplierPayments: SupplierPaymentsService,
  ) {}

  async overview(user: AuthUser) {
    const [stock, financial] = await Promise.all([
      this.stock(user),
      hasPermission(user.role, 'reports.financial') ? this.financial() : null,
    ]);
    return { date: todayIso(), stock, financial };
  }

  // ─── Stock risk (every role) ─────────────────────────────────────────────

  private async stock(user: AuthUser) {
    const [low, expiry] = await Promise.all([
      this.inventory.lowStock(),
      // No days sent: the longest expiry alert window in Settings (Module 24) is used.
      this.batches.expiryAlerts({}, user),
    ]);
    // Expired batches are counted apart: they cannot be sold any more.
    const expiring = expiry.batches.filter((batch) => batch.status === 'Expiring');

    return {
      /** Active products at or below their low-stock level, out of stock included. */
      lowStockCount: low.products.length,
      outOfStockCount: low.outCount,
      expiryWindowDays: expiry.days,
      expiringCount: expiring.length,
      expiredCount: expiry.expiredCount,
      /** Batches in stock that expire soon, earliest first. No cost is sent. */
      expiring: expiring.map((batch) => ({
        id: batch.id,
        productId: batch.productId,
        product: `${batch.productName} ${batch.productPack} · ${batch.batchNumber}`,
        expiryDate: batch.expiryDate,
        days: batch.daysToExpiry,
        quantity: batch.balance,
      })),
    };
  }

  // ─── Sales, profit and balances ("reports.financial") ────────────────────

  private async financial() {
    const today = todayIso();
    const days = this.lastDays(today, TREND_DAYS);

    const [weekSales, recentSales, receivables, payables] = await Promise.all([
      this.prisma.sale.findMany({
        where: { status: 'COMPLETED', saleDate: { gte: dateFromIso(days[0]), lte: dateFromIso(today) } },
        select: {
          saleDate: true,
          discount: true,
          deliveryFee: true,
          items: {
            select: {
              productId: true,
              productName: true,
              quantity: true,
              unitPrice: true,
              allocations: { select: { quantity: true, unitCost: true } },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.sale.findMany({
        select: {
          id: true,
          invoiceNumber: true,
          saleDate: true,
          createdAt: true,
          customerName: true,
          discount: true,
          deliveryFee: true,
          paymentMethod: true,
          status: true,
          items: { select: { quantity: true, unitPrice: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: RECENT_SALES,
      }),
      this.receivables(),
      this.supplierPayments.payables(),
    ]);

    // Sales total of each day.
    const byDay = new Map(days.map((day) => [day, 0]));
    for (const sale of weekSales) {
      const day = isoFromDate(sale.saleDate);
      byDay.set(day, roundMoney((byDay.get(day) ?? 0) + saleTotal(sale)));
    }

    // Units and revenue of each product (before the discount on the whole sale).
    const byProduct = new Map<string, { productId: string; product: string; unitsSold: number; revenue: number }>();
    for (const item of weekSales.flatMap((sale) => sale.items)) {
      const row = byProduct.get(item.productId) ?? {
        productId: item.productId,
        product: item.productName,
        unitsSold: 0,
        revenue: 0,
      };
      row.unitsSold += item.quantity;
      row.revenue = roundMoney(row.revenue + item.quantity * Number(item.unitPrice));
      byProduct.set(item.productId, row);
    }

    const todaySales = weekSales.filter((sale) => isoFromDate(sale.saleDate) === today);
    const todayItems = todaySales.flatMap((sale) => sale.items);
    const salesToday = byDay.get(today) ?? 0;

    return {
      salesToday,
      saleCountToday: todaySales.length,
      /** Estimate: sales − batch cost, before expenses and returns. */
      grossProfitToday: roundMoney(salesToday - saleCost(todayItems)),
      unitsToday: todayItems.reduce((total, item) => total + item.quantity, 0),

      receivables: receivables.total,
      overdueCustomers: receivables.overdueCustomers,
      payables: payables.totalPayables,

      /** Completed sales of the last 7 days, oldest first. */
      trend: days.map((day) => ({ date: day, day: this.weekday(day), amount: byDay.get(day) ?? 0 })),
      weekTotal: roundMoney([...byDay.values()].reduce((total, amount) => total + amount, 0)),
      /** Best sellers of the last 7 days, highest revenue first. */
      topProducts: [...byProduct.values()]
        .sort((a, b) => b.revenue - a.revenue || a.product.localeCompare(b.product))
        .slice(0, TOP_PRODUCTS),

      recentSales: recentSales.map((sale) => ({
        id: sale.id,
        invoiceNumber: sale.invoiceNumber,
        date: isoFromDate(sale.saleDate),
        time: localTime(sale.createdAt),
        customerName: sale.customerName,
        total: saleTotal(sale),
        paymentMethod: METHOD_LABELS[sale.paymentMethod],
        status: STATUS_LABELS[sale.status],
      })),
    };
  }

  /** What customers owe (Module 12). A customer who paid in advance does not lower the total. */
  private async receivables() {
    const customers = await this.prisma.customer.findMany({ select: { id: true } });
    const summaries = [...(await this.creditLedger.balances(customers.map((customer) => customer.id))).values()];
    return {
      total: roundMoney(summaries.reduce((total, summary) => total + Math.max(0, summary.balance), 0)),
      overdueCustomers: summaries.filter((summary) => summary.overdue).length,
    };
  }

  // ─── Helpers ─────────────────────────────────────────────────────────────

  /** The last `count` days ending today, oldest first. */
  private lastDays(today: string, count: number) {
    return Array.from({ length: count }, (_, index) => {
      const date = dateFromIso(today);
      date.setUTCDate(date.getUTCDate() - (count - 1 - index));
      return isoFromDate(date);
    });
  }

  /** "2026-12-23" → "Wed". */
  private weekday(day: string) {
    return dateFromIso(day).toLocaleDateString('en-GB', { weekday: 'short', timeZone: 'UTC' });
  }
}