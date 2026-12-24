import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';

import type { AuthUser } from '../common/auth-user';
import type { PaymentMethod, SalePaymentMethod } from '../generated/prisma/enums';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { saleTotal } from '../sales/sale-totals';
import type {
  CashDayQuery,
  CashMethodLabel,
  CashTransactionsQuery,
  CashTypeLabel,
  CloseCashDayDto,
} from './dto/payments.dto';
import {
  PAYMENTS_LOCK,
  dateFromIso,
  isoFromDate,
  localDayRange,
  localIsoDate,
  localTime,
  roundMoney,
  todayIso,
} from './payments.dates';

type Db = Prisma.TransactionClient | PrismaService;

/** One money movement, in the shape the frontend uses (CashTransaction in data/payments/cashManagement.ts). */
export type CashTransaction = {
  id: string;
  date: string;
  time: string;
  reference: string;
  party: string;
  method: CashMethodLabel;
  amount: number;
  type: CashTypeLabel;
  direction: 'In' | 'Out';
};

const METHOD_LABELS: Record<PaymentMethod, CashMethodLabel> = { CASH: 'Cash', BANK: 'Bank', CARD: 'Card' };
/** Credit sales: only the part paid at the counter is money, and it is paid in cash. */
const SALE_METHOD_LABELS: Record<SalePaymentMethod, CashMethodLabel> = {
  CASH: 'Cash',
  BANK: 'Bank',
  CARD: 'Card',
  CREDIT: 'Cash',
};

/**
 * Module 13 — Payments & Cash Management: money in and out, daily cash summary, cash-day closing.
 *
 * - Money records are not typed twice: they are built from the records that caused them —
 *   sales and refunds (Module 11), customer payments (Module 12), supplier payments
 *   (Module 13), amounts paid on received purchase invoices (Module 9), refunds of approved
 *   returns (Module 14): to customers (out) and from suppliers (in), and expenses (Module 15).
 * - Reversed payments and expenses never moved money, so they are left out.
 * - Opening cash of a day = cash counted at the last closed day before it (0 before the first).
 *   Expected in till = opening cash + cash in − cash out.
 * - Closing a day saves the count. A difference needs a note. Closed days cannot be changed,
 *   and days must be closed in order (a day before the last closed day cannot be closed).
 */
@Injectable()
export class CashService {
  constructor(private readonly prisma: PrismaService) {}

  // ─── Read ────────────────────────────────────────────────────────────────

  /** Money in and out between two days (both included), newest first. */
  async transactions(query: CashTransactionsQuery) {
    const from = query.from ?? query.to ?? todayIso();
    const to = query.to ?? query.from ?? todayIso();
    if (from > to) throw new BadRequestException('from must be on or before to.');

    const rows = await this.build(from, to);
    return rows.filter(
      (row) => (!query.method || row.method === query.method) && (!query.type || row.type === query.type),
    );
  }

  /** One day: opening cash, cash in / out, expected till, receipts by method, closing and movements. */
  async day(query: CashDayQuery) {
    const date = query.date ?? todayIso();
    const [transactions, openingCash, closure] = await Promise.all([
      this.build(date, date),
      this.openingCash(date),
      this.prisma.cashClosure.findUnique({ where: { closeDate: dateFromIso(date) }, include: { closedBy: { select: { name: true } } } }),
    ]);

    return {
      date,
      ...this.summarize(transactions, openingCash),
      status: closure ? 'Closed' : 'Open',
      closure: closure ? this.closureToClient(closure) : null,
      transactions,
    };
  }

  /** Closed days, newest first. */
  async closures() {
    const rows = await this.prisma.cashClosure.findMany({
      include: { closedBy: { select: { name: true } } },
      orderBy: { closeDate: 'desc' },
    });
    return rows.map((row) => this.closureToClient(row));
  }

  // ─── Close a day ─────────────────────────────────────────────────────────

  async close(dto: CloseCashDayDto, user: AuthUser) {
    if (dto.date > todayIso()) throw new BadRequestException('You cannot close a future day.');

    await this.prisma.$transaction(
      async (tx) => {
        await tx.$executeRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtext(${PAYMENTS_LOCK}))`;

        const existing = await tx.cashClosure.findUnique({ where: { closeDate: dateFromIso(dto.date) } });
        if (existing) throw new ConflictException('This day is already closed.');

        const later = await tx.cashClosure.findFirst({
          where: { closeDate: { gt: dateFromIso(dto.date) } },
          orderBy: { closeDate: 'asc' },
          select: { closeDate: true },
        });
        if (later) {
          throw new BadRequestException(
            `A later day (${isoFromDate(later.closeDate)}) is already closed. Days must be closed in order.`,
          );
        }

        // Expected cash, calculated now from the records (inside the lock, so nothing changes meanwhile).
        const openingCash = await this.openingCash(dto.date, tx);
        const summary = this.summarize(await this.build(dto.date, dto.date, tx), openingCash);
        const variance = roundMoney(dto.countedCash - summary.expectedTill);
        if (variance !== 0 && (dto.notes ?? '').length < 5) {
          throw new BadRequestException('There is a difference. Please explain it in the notes.');
        }

        await tx.cashClosure.create({
          data: {
            closeDate: dateFromIso(dto.date),
            openingCash,
            expectedCash: summary.expectedTill,
            countedCash: dto.countedCash,
            notes: dto.notes || null,
            closedById: user.id,
          },
        });
      },
      { timeout: 20_000 },
    );

    return this.day({ date: dto.date });
  }

  // ─── Helpers ─────────────────────────────────────────────────────────────

  /** Same figures as calculateCashSummary in the frontend. */
  private summarize(transactions: CashTransaction[], openingCash: number) {
    const sum = (filter: (item: CashTransaction) => boolean) =>
      roundMoney(transactions.filter(filter).reduce((total, item) => total + item.amount, 0));

    const cashIn = sum((item) => item.method === 'Cash' && item.direction === 'In');
    const cashOut = sum((item) => item.method === 'Cash' && item.direction === 'Out');

    return {
      openingCash,
      cashIn,
      cashOut,
      expectedTill: roundMoney(openingCash + cashIn - cashOut),
      cashSales: sum((item) => item.method === 'Cash' && item.type === 'Sale'),
      bankReceipts: sum((item) => item.method === 'Bank' && item.direction === 'In'),
      cardReceipts: sum((item) => item.method === 'Card' && item.direction === 'In'),
      creditCollections: sum((item) => item.type === 'Credit payment'),
      totalIn: sum((item) => item.direction === 'In'),
      totalOut: sum((item) => item.direction === 'Out'),
    };
  }

  /** Counted cash of the last closed day before `date` (0 when none). */
  private async openingCash(date: string, db: Db = this.prisma) {
    const last = await db.cashClosure.findFirst({
      where: { closeDate: { lt: dateFromIso(date) } },
      orderBy: { closeDate: 'desc' },
      select: { countedCash: true },
    });
    return last ? Number(last.countedCash) : 0;
  }

  /** Builds every money movement between two local days from the source records. */
  private async build(
    from: string,
    to: string,
    db: Db = this.prisma,
  ): Promise<CashTransaction[]> {
    const dateRange = { gte: dateFromIso(from), lte: dateFromIso(to) };
    const { start, end } = localDayRange(from, to);

    const [sales, creditPayments, supplierPayments, purchases, returns, expenses] = await Promise.all([
      // Sales of these days, and sales cancelled on these days (refunds).
      db.sale.findMany({
        where: { OR: [{ saleDate: dateRange }, { status: 'CANCELLED', cancelledAt: { gte: start, lt: end } }] },
        select: {
          id: true,
          invoiceNumber: true,
          saleDate: true,
          createdAt: true,
          customerName: true,
          paymentMethod: true,
          paidAmount: true,
          discount: true,
          deliveryFee: true,
          status: true,
          cancelledAt: true,
          items: { select: { quantity: true, unitPrice: true } },
        },
      }),
      // Customer payments (Module 12), not reversed.
      db.customerCreditEntry.findMany({
        where: { type: 'PAYMENT', reversedAt: null, entryDate: dateRange },
        select: { id: true, reference: true, entryDate: true, createdAt: true, amount: true, method: true, customer: { select: { name: true } } },
      }),
      // Supplier payments (Module 13), not reversed.
      db.supplierPayment.findMany({
        where: { reversedAt: null, paymentDate: dateRange },
        select: { id: true, reference: true, paymentDate: true, createdAt: true, amount: true, method: true, supplier: { select: { name: true } } },
      }),
      // Amounts paid on received purchase invoices (Module 9).
      db.purchase.findMany({
        where: {
          status: 'RECEIVED',
          paidAmount: { gt: 0 },
          OR: [{ receivedDate: dateRange }, { receivedDate: null, invoiceDate: dateRange }],
        },
        select: {
          id: true,
          purchaseNumber: true,
          invoiceDate: true,
          receivedDate: true,
          receivedAt: true,
          paidAmount: true,
          paymentMethod: true,
          supplier: { select: { name: true } },
        },
      }),
      // Approved returns settled with a refund (Module 14), on the day they were approved.
      db.return.findMany({
        where: { status: 'COMPLETED', resolution: 'REFUND', completedAt: { gte: start, lt: end } },
        select: {
          id: true,
          returnNumber: true,
          type: true,
          refundMethod: true,
          completedAt: true,
          sale: { select: { customerName: true } },
          purchase: { select: { supplier: { select: { name: true } } } },
          items: { select: { value: true } },
        },
      }),
      // Expenses (Module 15), not reversed.
      db.expense.findMany({
        where: { reversedAt: null, expenseDate: dateRange },
        select: { id: true, reference: true, expenseDate: true, createdAt: true, description: true, amount: true, method: true },
      }),
    ]);

    const rows: CashTransaction[] = [];
    const inRange = (date: string) => date >= from && date <= to;

    for (const sale of sales) {
      const method = SALE_METHOD_LABELS[sale.paymentMethod];
      const paid = sale.paymentMethod === 'CREDIT' ? Number(sale.paidAmount) : saleTotal(sale);
      if (paid <= 0) continue;

      const saleDate = isoFromDate(sale.saleDate);
      if (inRange(saleDate)) {
        rows.push({ id: `sale-${sale.id}`, date: saleDate, time: localTime(sale.createdAt), reference: sale.invoiceNumber, party: sale.customerName, method, amount: paid, type: 'Sale', direction: 'In' });
      }
      if (sale.status === 'CANCELLED' && sale.cancelledAt && inRange(localIsoDate(sale.cancelledAt))) {
        rows.push({ id: `refund-${sale.id}`, date: localIsoDate(sale.cancelledAt), time: localTime(sale.cancelledAt), reference: sale.invoiceNumber, party: sale.customerName, method, amount: paid, type: 'Refund', direction: 'Out' });
      }
    }

    for (const entry of creditPayments) {
      if (!entry.method) continue;
      rows.push({ id: `credit-${entry.id}`, date: isoFromDate(entry.entryDate), time: localTime(entry.createdAt), reference: entry.reference, party: entry.customer.name, method: METHOD_LABELS[entry.method], amount: Number(entry.amount), type: 'Credit payment', direction: 'In' });
    }

    for (const payment of supplierPayments) {
      rows.push({ id: `sp-${payment.id}`, date: isoFromDate(payment.paymentDate), time: localTime(payment.createdAt), reference: payment.reference, party: payment.supplier.name, method: METHOD_LABELS[payment.method], amount: Number(payment.amount), type: 'Supplier payment', direction: 'Out' });
    }

    for (const purchase of purchases) {
      rows.push({ id: `pur-${purchase.id}`, date: isoFromDate(purchase.receivedDate ?? purchase.invoiceDate), time: purchase.receivedAt ? localTime(purchase.receivedAt) : '', reference: purchase.purchaseNumber, party: purchase.supplier.name, method: METHOD_LABELS[purchase.paymentMethod ?? 'BANK'], amount: Number(purchase.paidAmount), type: 'Supplier payment', direction: 'Out' });
    }

    for (const item of returns) {
      const amount = roundMoney(item.items.reduce((total, line) => total + Number(line.value), 0));
      if (!item.completedAt || !item.refundMethod || amount <= 0) continue;
      const isCustomer = item.type === 'CUSTOMER_RETURN';
      const party = isCustomer ? item.sale?.customerName : item.purchase?.supplier.name;
      rows.push({ id: `ret-${item.id}`, date: localIsoDate(item.completedAt), time: localTime(item.completedAt), reference: item.returnNumber, party: party ?? '', method: METHOD_LABELS[item.refundMethod], amount, type: isCustomer ? 'Refund' : 'Supplier refund', direction: isCustomer ? 'Out' : 'In' });
    }

    for (const expense of expenses) {
      rows.push({ id: `exp-${expense.id}`, date: isoFromDate(expense.expenseDate), time: localTime(expense.createdAt), reference: expense.reference, party: expense.description, method: METHOD_LABELS[expense.method], amount: Number(expense.amount), type: 'Expense', direction: 'Out' });
    }

    return rows.sort((a, b) => b.date.localeCompare(a.date) || b.time.localeCompare(a.time));
  }

  /** The shape the frontend uses (CashClosure in data/payments/cashManagement.ts). */
  private closureToClient(closure: {
    closeDate: Date;
    openingCash: { toString(): string };
    expectedCash: { toString(): string };
    countedCash: { toString(): string };
    notes: string | null;
    createdAt: Date;
    closedBy: { name: string } | null;
  }) {
    const expectedCash = Number(closure.expectedCash);
    const countedCash = Number(closure.countedCash);
    return {
      date: isoFromDate(closure.closeDate),
      openingCash: Number(closure.openingCash),
      expectedCash,
      countedCash,
      /** Counted − expected. Positive = extra cash, negative = cash short. */
      variance: roundMoney(countedCash - expectedCash),
      closedAt: closure.createdAt.toISOString(),
      closedBy: closure.closedBy?.name ?? 'Unknown',
      ...(closure.notes ? { notes: closure.notes } : {}),
    };
  }
}