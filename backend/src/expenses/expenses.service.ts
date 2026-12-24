import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';

import type { AuthUser } from '../common/auth-user';
import type { ExpenseCategory, PaymentMethod } from '../generated/prisma/enums';
import { Prisma } from '../generated/prisma/client';
import { PAYMENTS_LOCK, dateFromIso, isoFromDate, roundMoney, todayIso } from '../payments/payments.dates';
import { PrismaService } from '../prisma/prisma.service';
import type {
  CreateExpenseDto,
  ExpenseCategoryLabel,
  ExpenseMethodLabel,
  ExpenseSummaryQuery,
  ListExpensesQuery,
  ReverseExpenseDto,
} from './dto/expenses.dto';

const CATEGORY_TO_DB: Record<ExpenseCategoryLabel, ExpenseCategory> = {
  Transport: 'TRANSPORT',
  Utilities: 'UTILITIES',
  Salaries: 'SALARIES',
  Rent: 'RENT',
  Maintenance: 'MAINTENANCE',
  Delivery: 'DELIVERY',
  Other: 'OTHER',
};
const CATEGORY_LABELS: Record<ExpenseCategory, ExpenseCategoryLabel> = {
  TRANSPORT: 'Transport',
  UTILITIES: 'Utilities',
  SALARIES: 'Salaries',
  RENT: 'Rent',
  MAINTENANCE: 'Maintenance',
  DELIVERY: 'Delivery',
  OTHER: 'Other',
};
const METHOD_TO_DB: Record<ExpenseMethodLabel, PaymentMethod> = { Cash: 'CASH', Bank: 'BANK', Card: 'CARD' };
const METHOD_LABELS: Record<PaymentMethod, ExpenseMethodLabel> = { CASH: 'Cash', BANK: 'Bank', CARD: 'Card' };

const DEFAULT_LIST_LIMIT = 500;

const expenseInclude = {
  recordedBy: { select: { name: true } },
  reversedBy: { select: { name: true } },
} satisfies Prisma.ExpenseInclude;

type ExpenseRecord = Prisma.ExpenseGetPayload<{ include: typeof expenseInclude }>;

/**
 * Module 15 — Expenses.
 *
 * - Non-product costs of the shop: rent, salaries, electricity, transport, delivery, maintenance.
 *   Stock bought from suppliers is never an expense: it is a purchase (Module 9).
 * - Every expense gets a reference from the API (EXP-0001).
 * - Expenses show in Payments & Cash (Module 13) as money out. A cash expense lowers the
 *   expected cash in the till, so it cannot be added to, or reversed from, a closed cash day.
 * - Nothing is deleted or edited. A wrong expense is reversed with a reason: it stays in the
 *   history, marked reversed, and stops counting in every total.
 * - Monthly totals are calculated from the expenses, never stored.
 */
@Injectable()
export class ExpensesService {
  constructor(private readonly prisma: PrismaService) {}

  // ─── Read ────────────────────────────────────────────────────────────────

  /** Expenses, newest first. Reversed ones only when asked for. */
  async list(query: ListExpensesQuery) {
    if (query.month && (query.from || query.to)) {
      throw new BadRequestException('Use month, or from and to, not both.');
    }
    if (query.from && query.to && query.from > query.to) {
      throw new BadRequestException('from must be on or before to.');
    }

    const contains = { contains: query.search, mode: 'insensitive' as const };
    const expenses = await this.prisma.expense.findMany({
      where: {
        ...(query.includeReversed ? {} : { reversedAt: null }),
        ...(query.category ? { category: CATEGORY_TO_DB[query.category] } : {}),
        ...(query.paidVia ? { method: METHOD_TO_DB[query.paidVia] } : {}),
        ...(query.month ? { expenseDate: this.monthRange(query.month) } : {}),
        ...(query.from || query.to
          ? {
              expenseDate: {
                ...(query.from ? { gte: dateFromIso(query.from) } : {}),
                ...(query.to ? { lte: dateFromIso(query.to) } : {}),
              },
            }
          : {}),
        ...(query.search
          ? { OR: [{ description: contains }, { notes: contains }, { reference: contains }] }
          : {}),
      },
      include: expenseInclude,
      orderBy: [{ expenseDate: 'desc' }, { createdAt: 'desc' }],
      take: query.limit ?? DEFAULT_LIST_LIMIT,
    });

    return expenses.map((expense) => this.toClient(expense));
  }

  /** One month: total, number of expenses, largest category and the total of each category. */
  async summary(query: ExpenseSummaryQuery) {
    const month = query.month ?? todayIso().slice(0, 7);
    const groups = await this.prisma.expense.groupBy({
      by: ['category'],
      where: { reversedAt: null, expenseDate: this.monthRange(month) },
      _sum: { amount: true },
      _count: { _all: true },
    });

    const byCategory = groups
      .map((group) => ({
        category: CATEGORY_LABELS[group.category],
        amount: roundMoney(Number(group._sum.amount ?? 0)),
        count: group._count._all,
      }))
      .sort((a, b) => b.amount - a.amount || a.category.localeCompare(b.category));

    return {
      month,
      total: roundMoney(byCategory.reduce((total, row) => total + row.amount, 0)),
      count: byCategory.reduce((total, row) => total + row.count, 0),
      largestCategory: byCategory[0]?.category ?? null,
      largestAmount: byCategory[0]?.amount ?? 0,
      byCategory,
    };
  }

  async details(id: string) {
    const expense = await this.prisma.expense.findUnique({ where: { id }, include: expenseInclude });
    if (!expense) throw new NotFoundException('Expense not found.');
    return this.toClient(expense);
  }

  // ─── Write ───────────────────────────────────────────────────────────────

  async create(dto: CreateExpenseDto, user: AuthUser) {
    const date = dto.date ?? todayIso();
    if (date > todayIso()) throw new BadRequestException('Enter a date that is not in the future.');
    const method = METHOD_TO_DB[dto.paidVia];

    const id = await this.prisma.$transaction(
      async (tx) => {
        // Same lock as cash-day closing (Module 13): a cash expense can never slip into a day
        // while it is being closed, and two expenses never get the same reference.
        await tx.$executeRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtext(${PAYMENTS_LOCK}))`;
        if (method === 'CASH') await this.assertCashDayOpen(tx, date);

        // Expenses are never deleted, so the count always gives the next number (inside the lock).
        const count = await tx.expense.count();
        const expense = await tx.expense.create({
          data: {
            reference: `EXP-${String(count + 1).padStart(4, '0')}`,
            expenseDate: dateFromIso(date),
            category: CATEGORY_TO_DB[dto.category],
            description: dto.description,
            amount: dto.amount,
            method,
            notes: dto.notes || null,
            receiptName: dto.receiptName || null,
            receiptUrl: dto.receiptUrl || null,
            recordedById: user.id,
          },
        });
        return expense.id;
      },
      { timeout: 15_000 },
    );

    return this.details(id);
  }

  /** Reverses a wrong expense: it stays in the history, marked reversed, and stops counting. */
  async reverse(id: string, dto: ReverseExpenseDto, user: AuthUser) {
    await this.prisma.$transaction(
      async (tx) => {
        await tx.$executeRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtext(${PAYMENTS_LOCK}))`;

        const expense = await tx.expense.findUnique({
          where: { id },
          select: { reversedAt: true, method: true, expenseDate: true },
        });
        if (!expense) throw new NotFoundException('Expense not found.');
        if (expense.reversedAt) throw new BadRequestException('This expense was already reversed.');
        if (expense.method === 'CASH') await this.assertCashDayOpen(tx, isoFromDate(expense.expenseDate));

        await tx.expense.update({
          where: { id },
          data: { reversedAt: new Date(), reversedById: user.id, reverseReason: dto.reason },
        });
      },
      { timeout: 15_000 },
    );

    return this.details(id);
  }

  // ─── Helpers ─────────────────────────────────────────────────────────────

  /** "2026-12" → every day of that month. */
  private monthRange(month: string) {
    const start = dateFromIso(`${month}-01`);
    const end = new Date(start);
    end.setUTCMonth(end.getUTCMonth() + 1);
    return { gte: start, lt: end };
  }

  /** Same rule as supplier payments (Module 13): a closed cash day cannot change. */
  private async assertCashDayOpen(tx: Prisma.TransactionClient, date: string) {
    const closed = await tx.cashClosure.findUnique({ where: { closeDate: dateFromIso(date) }, select: { id: true } });
    if (closed) {
      throw new BadRequestException(`The cash day ${date} is already closed. Cash records of a closed day cannot change.`);
    }
  }

  /** The shape the frontend uses (Expense in data/expenses/expenses.ts), plus reference and reversal details. */
  private toClient(expense: ExpenseRecord) {
    return {
      id: expense.id,
      reference: expense.reference,
      date: isoFromDate(expense.expenseDate),
      category: CATEGORY_LABELS[expense.category],
      description: expense.description,
      amount: Number(expense.amount),
      paidVia: METHOD_LABELS[expense.method],
      ...(expense.notes ? { notes: expense.notes } : {}),
      ...(expense.receiptName ? { receiptName: expense.receiptName } : {}),
      ...(expense.receiptUrl ? { receiptUrl: expense.receiptUrl } : {}),
      ...(expense.recordedBy ? { recordedBy: expense.recordedBy.name } : {}),
      ...(expense.reversedAt
        ? {
            reversed: true,
            reversedAt: expense.reversedAt.toISOString(),
            ...(expense.reversedBy ? { reversedBy: expense.reversedBy.name } : {}),
            ...(expense.reverseReason ? { reverseReason: expense.reverseReason } : {}),
          }
        : {}),
      createdAt: expense.createdAt.toISOString(),
    };
  }
}