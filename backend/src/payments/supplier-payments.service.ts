import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';

import type { AuthUser } from '../common/auth-user';
import type { PaymentMethod } from '../generated/prisma/enums';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { paidLaterTotal, purchaseBalanceDue, returnCreditFilter, returnCreditTotal } from '../purchases/purchase-totals';
import type {
  CreateSupplierPaymentDto,
  ListSupplierPaymentsQuery,
  ReverseSupplierPaymentDto,
  SupplierPaymentMethodLabel,
} from './dto/payments.dto';
import {
  PAYMENTS_LOCK,
  dateFromIso,
  formatMoney,
  isoFromDate,
  localIsoDate,
  roundMoney,
  todayIso,
} from './payments.dates';

const METHOD_TO_DB: Record<SupplierPaymentMethodLabel, PaymentMethod> = {
  Cash: 'CASH',
  'Bank Transfer': 'BANK',
  Bank: 'BANK',
  Card: 'CARD',
};
/** Same words as SupplierPaymentMethod in the frontend. */
const METHOD_LABELS: Record<PaymentMethod, 'Cash' | 'Bank Transfer' | 'Card'> = {
  CASH: 'Cash',
  BANK: 'Bank Transfer',
  CARD: 'Card',
};

const DEFAULT_LIST_LIMIT = 500;
const REFERENCE_PREFIX = 'PAY-S-';

const paymentInclude = {
  supplier: { select: { name: true } },
  purchase: { select: { purchaseNumber: true } },
  recordedBy: { select: { name: true } },
  reversedBy: { select: { name: true } },
} satisfies Prisma.SupplierPaymentInclude;

type PaymentRecord = Prisma.SupplierPaymentGetPayload<{ include: typeof paymentInclude }>;
type Db = Prisma.TransactionClient | PrismaService;

/**
 * Module 13 — Supplier payments.
 *
 * - Payments are kept separate from purchase invoices, so an invoice can be paid in parts
 *   and a payment can be general (not for one invoice).
 * - A payment can never be more than the supplier payable, or more than what is left on
 *   the invoice it names. Only received purchases can be paid here.
 * - The payable is never stored: opening payable + unpaid received invoices − payments − return credits (Module 14).
 * - Every payment has a unique reference (typed, or the next PAY-S- number).
 * - Nothing is deleted or edited. A wrong payment is reversed with a reason.
 * - A cash payment cannot be added to, or reversed from, a cash day that is already closed.
 */
@Injectable()
export class SupplierPaymentsService {
  constructor(private readonly prisma: PrismaService) {}

  // ─── Read ────────────────────────────────────────────────────────────────

  /** Payment history, newest first, with the supplier balance after each payment. */
  async list(query: ListSupplierPaymentsQuery) {
    const payments = await this.prisma.supplierPayment.findMany({
      where: {
        ...(query.supplierId ? { supplierId: query.supplierId } : {}),
        ...(query.method ? { method: METHOD_TO_DB[query.method] } : {}),
        ...(query.from || query.to
          ? {
              paymentDate: {
                ...(query.from ? { gte: dateFromIso(query.from) } : {}),
                ...(query.to ? { lte: dateFromIso(query.to) } : {}),
              },
            }
          : {}),
      },
      include: paymentInclude,
      orderBy: [{ paymentDate: 'desc' }, { createdAt: 'desc' }],
      take: query.limit ?? DEFAULT_LIST_LIMIT,
    });

    const balances = await this.balancesAfter([...new Set(payments.map((payment) => payment.supplierId))]);
    return payments.map((payment) => this.toClient(payment, balances.get(payment.id) ?? 0));
  }

  /** Every supplier with what the shop owes them, highest first, and the total payable. */
  async payables() {
    const suppliers = await this.prisma.supplier.findMany({ orderBy: { name: 'asc' } });
    const payables = await this.currentPayables(this.prisma, suppliers.map((supplier) => supplier.id));
    const rows = suppliers.map((supplier) => ({
      supplierId: supplier.id,
      name: supplier.name,
      status: supplier.status === 'ACTIVE' ? 'Active' : 'Inactive',
      payable: payables.get(supplier.id) ?? 0,
    }));

    return {
      totalPayables: roundMoney(rows.reduce((total, row) => total + Math.max(0, row.payable), 0)),
      suppliers: rows.sort((a, b) => b.payable - a.payable || a.name.localeCompare(b.name)),
    };
  }

  async details(id: string) {
    const payment = await this.prisma.supplierPayment.findUnique({ where: { id }, include: paymentInclude });
    if (!payment) throw new NotFoundException('Supplier payment not found.');
    const balances = await this.balancesAfter([payment.supplierId]);
    return this.toClient(payment, balances.get(payment.id) ?? 0);
  }

  // ─── Write ───────────────────────────────────────────────────────────────

  /** Records a full or partial payment to a supplier. */
  async create(dto: CreateSupplierPaymentDto, user: AuthUser) {
    const date = dto.date ?? todayIso();
    if (date > todayIso()) throw new BadRequestException('Payment date cannot be in the future.');
    const method = METHOD_TO_DB[dto.method];

    const supplier = await this.prisma.supplier.findUnique({ where: { id: dto.supplierId }, select: { id: true } });
    if (!supplier) throw new NotFoundException('Please select a valid supplier.');

    const id = await this.prisma.$transaction(
      async (tx) => {
        await tx.$executeRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtext(${PAYMENTS_LOCK}))`;

        // Reference: typed (unique, any case) or the next PAY-S- number.
        let reference = dto.reference;
        if (reference) {
          const taken = await tx.supplierPayment.findFirst({
            where: { reference: { equals: reference, mode: 'insensitive' } },
            select: { id: true },
          });
          if (taken) throw new ConflictException('This payment reference already exists.');
        } else {
          reference = await this.nextReference(tx);
        }

        // Cash paid out of the till cannot go into a day that is already closed.
        if (method === 'CASH') await this.assertCashDayOpen(tx, date);

        const payable = (await this.currentPayables(tx, [dto.supplierId])).get(dto.supplierId) ?? 0;
        if (payable <= 0) throw new BadRequestException('This supplier has no outstanding balance.');
        if (dto.amount > payable) {
          throw new BadRequestException(
            `Payment cannot exceed the supplier's outstanding balance (Rs. ${formatMoney(payable)}).`,
          );
        }

        // Optional invoice: a received purchase of this supplier that still has something unpaid.
        let purchaseId: string | null = null;
        if (dto.invoiceReference) {
          const purchase = await tx.purchase.findFirst({
            where: {
              supplierId: dto.supplierId,
              OR: [
                { purchaseNumber: { equals: dto.invoiceReference, mode: 'insensitive' } },
                { supplierInvoice: { equals: dto.invoiceReference, mode: 'insensitive' } },
              ],
            },
            orderBy: { createdAt: 'desc' },
            include: {
              items: { select: { quantity: true, unitCost: true } },
              supplierPayments: { select: { amount: true, reversedAt: true } },
              returns: { where: returnCreditFilter, select: { items: { select: { value: true } } } },
            },
          });
          if (!purchase) throw new BadRequestException(`${dto.invoiceReference} is not a purchase of this supplier.`);
          if (purchase.status !== 'RECEIVED') {
            throw new BadRequestException('Only received purchases can be paid here. Draft invoices are paid on the purchase form.');
          }
          const remaining = purchaseBalanceDue(
            purchase,
            paidLaterTotal(purchase.supplierPayments) + returnCreditTotal(purchase.returns),
          );
          if (remaining <= 0) throw new BadRequestException(`${purchase.purchaseNumber} is already fully paid.`);
          if (dto.amount > remaining) {
            throw new BadRequestException(
              `Payment is more than what is left on ${purchase.purchaseNumber} (Rs. ${formatMoney(remaining)}).`,
            );
          }
          purchaseId = purchase.id;
        }

        const payment = await tx.supplierPayment.create({
          data: {
            reference,
            supplierId: dto.supplierId,
            purchaseId,
            amount: dto.amount,
            method,
            paymentDate: dateFromIso(date),
            notes: dto.notes || null,
            recordedById: user.id,
          },
        });
        return payment.id;
      },
      { timeout: 15_000 },
    );

    return this.details(id);
  }

  /** Reverses a wrong payment: it stays in the history, marked reversed, and stops counting. */
  async reverse(id: string, dto: ReverseSupplierPaymentDto, user: AuthUser) {
    await this.prisma.$transaction(
      async (tx) => {
        await tx.$executeRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtext(${PAYMENTS_LOCK}))`;

        const payment = await tx.supplierPayment.findUnique({
          where: { id },
          select: { reversedAt: true, method: true, paymentDate: true },
        });
        if (!payment) throw new NotFoundException('Supplier payment not found.');
        if (payment.reversedAt) throw new BadRequestException('This payment was already reversed.');
        if (payment.method === 'CASH') await this.assertCashDayOpen(tx, isoFromDate(payment.paymentDate));

        await tx.supplierPayment.update({
          where: { id },
          data: { reversedAt: new Date(), reversedById: user.id, reverseReason: dto.reason },
        });
      },
      { timeout: 15_000 },
    );

    return this.details(id);
  }

  // ─── Helpers ─────────────────────────────────────────────────────────────

  /**
   * What the shop owes each supplier now: opening payable + unpaid received invoices − payments −
   * return credits. Also used by supplier returns (Module 14): a credit cannot be more than this.
   */
  async currentPayables(db: Db, supplierIds: string[]) {
    const result = new Map<string, number>();
    if (supplierIds.length === 0) return result;

    const [suppliers, purchases, payments, returns] = await Promise.all([
      db.supplier.findMany({ where: { id: { in: supplierIds } }, select: { id: true, openingPayable: true } }),
      db.purchase.findMany({
        where: { supplierId: { in: supplierIds }, status: 'RECEIVED' },
        select: {
          supplierId: true,
          discount: true,
          additionalCosts: true,
          paidAmount: true,
          items: { select: { quantity: true, unitCost: true } },
        },
      }),
      db.supplierPayment.groupBy({
        by: ['supplierId'],
        where: { supplierId: { in: supplierIds }, reversedAt: null },
        _sum: { amount: true },
      }),
      db.return.findMany({
        where: { ...returnCreditFilter, purchase: { supplierId: { in: supplierIds } } },
        select: { purchase: { select: { supplierId: true } }, items: { select: { value: true } } },
      }),
    ]);

    for (const supplier of suppliers) result.set(supplier.id, Number(supplier.openingPayable));
    for (const purchase of purchases) {
      result.set(purchase.supplierId, roundMoney((result.get(purchase.supplierId) ?? 0) + purchaseBalanceDue(purchase)));
    }
    for (const row of payments) {
      result.set(row.supplierId, roundMoney((result.get(row.supplierId) ?? 0) - Number(row._sum.amount ?? 0)));
    }
    for (const item of returns) {
      if (!item.purchase) continue;
      const { supplierId } = item.purchase;
      result.set(supplierId, roundMoney((result.get(supplierId) ?? 0) - returnCreditTotal([item])));
    }
    return result;
  }

  /**
   * The supplier payable right after each payment (the "Balance" column).
   * Timeline per supplier: opening payable, + each received invoice's unpaid part on the day it
   * was received, − each payment (reversed payments do not change the balance),
   * − each approved return credit (Module 14).
   */
  private async balancesAfter(supplierIds: string[]) {
    const result = new Map<string, number>();
    if (supplierIds.length === 0) return result;

    const [suppliers, purchases, payments, returns] = await Promise.all([
      this.prisma.supplier.findMany({ where: { id: { in: supplierIds } }, select: { id: true, openingPayable: true } }),
      this.prisma.purchase.findMany({
        where: { supplierId: { in: supplierIds }, status: 'RECEIVED' },
        select: {
          supplierId: true,
          invoiceDate: true,
          receivedDate: true,
          receivedAt: true,
          createdAt: true,
          discount: true,
          additionalCosts: true,
          paidAmount: true,
          items: { select: { quantity: true, unitCost: true } },
        },
      }),
      this.prisma.supplierPayment.findMany({
        where: { supplierId: { in: supplierIds } },
        select: { id: true, supplierId: true, amount: true, paymentDate: true, createdAt: true, reversedAt: true },
      }),
      this.prisma.return.findMany({
        where: { ...returnCreditFilter, purchase: { supplierId: { in: supplierIds } } },
        select: {
          completedAt: true,
          createdAt: true,
          purchase: { select: { supplierId: true } },
          items: { select: { value: true } },
        },
      }),
    ]);

    type Step = { supplierId: string; date: string; at: string; change: number; paymentId?: string };
    const steps: Step[] = [
      ...purchases.map((purchase) => ({
        supplierId: purchase.supplierId,
        date: isoFromDate(purchase.receivedDate ?? purchase.invoiceDate),
        at: (purchase.receivedAt ?? purchase.createdAt).toISOString(),
        change: purchaseBalanceDue(purchase),
      })),
      ...payments.map((payment) => ({
        supplierId: payment.supplierId,
        date: isoFromDate(payment.paymentDate),
        at: payment.createdAt.toISOString(),
        change: payment.reversedAt ? 0 : -Number(payment.amount),
        paymentId: payment.id,
      })),
      ...returns.map((item) => ({
        supplierId: item.purchase?.supplierId ?? '',
        date: localIsoDate(item.completedAt ?? item.createdAt),
        at: (item.completedAt ?? item.createdAt).toISOString(),
        change: -returnCreditTotal([item]),
      })),
    ].sort((a, b) => a.date.localeCompare(b.date) || a.at.localeCompare(b.at));

    const running = new Map(suppliers.map((supplier) => [supplier.id, Number(supplier.openingPayable)]));
    for (const step of steps) {
      const balance = roundMoney((running.get(step.supplierId) ?? 0) + step.change);
      running.set(step.supplierId, balance);
      if (step.paymentId) result.set(step.paymentId, balance);
    }
    return result;
  }

  private async assertCashDayOpen(tx: Prisma.TransactionClient, date: string) {
    const closed = await tx.cashClosure.findUnique({ where: { closeDate: dateFromIso(date) }, select: { id: true } });
    if (closed) {
      throw new BadRequestException(`The cash day ${date} is already closed. Cash records of a closed day cannot change.`);
    }
  }

  /** Next "PAY-S-0001". Called inside the lock. */
  private async nextReference(tx: Prisma.TransactionClient) {
    const rows = await tx.supplierPayment.findMany({
      where: { reference: { startsWith: REFERENCE_PREFIX } },
      select: { reference: true },
    });
    const last = rows.reduce((max, row) => Math.max(max, Number(row.reference.slice(REFERENCE_PREFIX.length)) || 0), 0);
    return `${REFERENCE_PREFIX}${String(last + 1).padStart(4, '0')}`;
  }

  /** The shape the frontend uses (SupplierPayment in data/payments/supplierPayments.ts), plus who and reversal details. */
  private toClient(payment: PaymentRecord, balanceAfter: number) {
    return {
      id: payment.id,
      supplierId: payment.supplierId,
      supplierName: payment.supplier.name,
      date: isoFromDate(payment.paymentDate),
      reference: payment.reference,
      ...(payment.purchase ? { invoiceReference: payment.purchase.purchaseNumber, purchaseId: payment.purchaseId } : {}),
      method: METHOD_LABELS[payment.method],
      amount: Number(payment.amount),
      /** Supplier payable right after this payment (calculated). */
      balanceAfter,
      ...(payment.notes ? { notes: payment.notes } : {}),
      recordedBy: payment.recordedBy?.name ?? null,
      ...(payment.reversedAt
        ? {
            reversed: true,
            reversedAt: payment.reversedAt.toISOString(),
            ...(payment.reversedBy ? { reversedBy: payment.reversedBy.name } : {}),
            ...(payment.reverseReason ? { reverseReason: payment.reverseReason } : {}),
          }
        : {}),
      createdAt: payment.createdAt.toISOString(),
    };
  }
}