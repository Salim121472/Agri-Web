import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';

import type { AuthUser } from '../common/auth-user';
import type { PaymentMethod } from '../generated/prisma/enums';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { roundMoney, saleCreditAmount } from '../sales/sale-totals';
import {
  buildRows,
  summarize,
  withRunningBalance,
  type LedgerEntry,
  type LedgerReturn,
  type LedgerRow,
  type LedgerSale,
  type LedgerSummary,
} from './credit-ledger.calc';
import type {
  AddOpeningBalanceDto,
  LedgerOverviewQuery,
  ListEntriesQuery,
  ListPaymentsQuery,
  MoneyMethodLabel,
  RecordPaymentDto,
  ReverseEntryDto,
} from './dto/credit-ledger.dto';

const METHOD_TO_DB: Record<MoneyMethodLabel, PaymentMethod> = { Cash: 'CASH', Bank: 'BANK', Card: 'CARD' };

/**
 * The same lock SalesService uses for sales and cancellations (Module 11), so a sale,
 * a cancellation and a payment never change one customer's balance at the same time,
 * and two payments can never pass the balance check together. References never clash.
 */
const CREDIT_LOCK = 'pos-sales-module-11';

const DEFAULT_LIST_LIMIT = 500;
const OPENING_NOTE = 'Balance carried from old register';

/** What a credit sale needs for the ledger, loaded in one query. */
const saleSelect = {
  id: true,
  invoiceNumber: true,
  customerId: true,
  saleDate: true,
  createdAt: true,
  dueDate: true,
  status: true,
  discount: true,
  deliveryFee: true,
  paidAmount: true,
  paymentMethod: true,
  cancelledAt: true,
  cancelReason: true,
  items: { select: { quantity: true, unitPrice: true } },
  cashier: { select: { name: true } },
  cancelledBy: { select: { name: true } },
} satisfies Prisma.SaleSelect;

const entryInclude = {
  sale: { select: { invoiceNumber: true } },
  recordedBy: { select: { name: true } },
  reversedBy: { select: { name: true } },
} satisfies Prisma.CustomerCreditEntryInclude;

/** Approved customer returns settled as credit (Module 14). */
const returnSelect = {
  id: true,
  returnNumber: true,
  saleId: true,
  reason: true,
  completedAt: true,
  createdAt: true,
  completedBy: { select: { name: true } },
  sale: { select: { invoiceNumber: true, customerId: true } },
  items: { select: { value: true } },
} satisfies Prisma.ReturnSelect;

type Db = Prisma.TransactionClient | PrismaService;

/**
 * Module 12 — Customer Credit / Udhaar.
 *
 * - Credit is a list of money records, never a balance typed in or edited:
 *   credit sales (Module 11) + opening balances − payments − return credits (Module 14).
 * - Every payment belongs to a customer and may name the credit sale (invoice) it pays.
 *   Partial payments are allowed; a payment can never be more than what is owed
 *   (in total, and for the invoice it names).
 * - Nothing is deleted or edited. A wrong payment or opening balance is reversed with a
 *   reason (needs "payments.view": Owner, Manager, Accountant); the reversal shows on the ledger.
 * - The next due date is the earliest due date of a credit sale that is not fully paid
 *   (cancelled and paid-off sales do not count). Payments are matched to their invoice
 *   first, then to the oldest debt.
 */
@Injectable()
export class CreditLedgerService {
  constructor(private readonly prisma: PrismaService) {}

  // ─── Used by Customers (Module 10) and POS (Module 11) ───────────────────

  /** Balance and next due date of each customer (customers with no history get 0 / null). */
  async balances(customerIds: string[], db: Db = this.prisma) {
    const data = await this.load(db, customerIds);
    const today = this.todayIso();
    const result = new Map<string, LedgerSummary>();
    for (const id of customerIds) result.set(id, summarize(data.salesOf(id), data.entriesOf(id), today, data.returnsOf(id)));
    return result;
  }

  /** Ledger lines of one customer, newest first (for the customer details page). */
  async rowsOf(customerId: string) {
    const data = await this.load(this.prisma, [customerId]);
    return withRunningBalance(buildRows(data.salesOf(customerId), data.entriesOf(customerId), data.returnsOf(customerId)))
      .reverse()
      .map((row) => this.toClient(row));
  }

  // ─── Read ────────────────────────────────────────────────────────────────

  /** Customers with a credit history, highest balance first, plus the receivable totals. */
  async overview(query: LedgerOverviewQuery) {
    const search = query.search;
    const customers = await this.prisma.customer.findMany({
      where: {
        OR: [
          { sales: { some: { paymentMethod: 'CREDIT' } } },
          { creditEntries: { some: {} } },
          { sales: { some: { returns: { some: { status: 'COMPLETED', resolution: 'CREDIT' } } } } },
        ],
        ...(search
          ? {
              AND: [
                {
                  OR: [
                    { name: { contains: search, mode: 'insensitive' } },
                    { phone: { contains: search } },
                    { area: { contains: search, mode: 'insensitive' } },
                  ],
                },
              ],
            }
          : {}),
      },
      orderBy: { name: 'asc' },
    });

    const summaries = await this.balances(customers.map((customer) => customer.id));
    const rows = customers.map((customer) => {
      const summary = summaries.get(customer.id) as LedgerSummary;
      const creditLimit = Number(customer.creditLimit);
      return {
        customerId: customer.id,
        name: customer.name,
        phone: customer.phone,
        area: customer.area,
        status: customer.status === 'ACTIVE' ? 'Active' : 'Inactive',
        creditLimit,
        outstanding: summary.balance,
        available: roundMoney(Math.max(0, creditLimit - summary.balance)),
        nextDueDate: summary.nextDueDate,
        overdue: summary.overdue,
        overLimit: summary.balance > creditLimit,
        openInvoices: summary.openInvoices.length,
      };
    });

    const filtered = rows.filter((row) =>
      query.filter === 'owing'
        ? row.outstanding > 0
        : query.filter === 'overdue'
          ? row.overdue
          : query.filter === 'over-limit'
            ? row.overLimit
            : true,
    );

    return {
      // Totals are for every customer with credit, not only the filtered ones.
      totalReceivable: roundMoney(rows.reduce((total, row) => total + Math.max(0, row.outstanding), 0)),
      customersOwing: rows.filter((row) => row.outstanding > 0).length,
      overdueCustomers: rows.filter((row) => row.overdue).length,
      overLimitCustomers: rows.filter((row) => row.overLimit).length,
      customers: filtered.sort((a, b) => b.outstanding - a.outstanding || a.name.localeCompare(b.name)),
    };
  }

  /** Every ledger line (credit sales, cancellations, opening balances, payments, reversals, return credits), oldest first. */
  async entries(query: ListEntriesQuery) {
    if (query.customerId) await this.findCustomerOrFail(query.customerId);
    const data = await this.load(this.prisma, query.customerId ? [query.customerId] : undefined);
    return buildRows(data.allSales, data.allEntries, data.allReturns).map((row) => this.toClient(row));
  }

  /** One customer's statement: running balance, open invoices and what the printout needs. */
  async statement(customerId: string) {
    const customer = await this.findCustomerOrFail(customerId);
    const data = await this.load(this.prisma, [customerId]);
    const summary = summarize(
      data.salesOf(customerId),
      data.entriesOf(customerId),
      this.todayIso(),
      data.returnsOf(customerId),
    );
    const shop = await this.prisma.businessSetting.findUnique({ where: { id: 1 }, select: { shopName: true } });
    const creditLimit = Number(customer.creditLimit);

    return {
      customer: {
        id: customer.id,
        name: customer.name,
        phone: customer.phone,
        area: customer.area,
        status: customer.status === 'ACTIVE' ? 'Active' : 'Inactive',
        creditLimit,
      },
      outstanding: summary.balance,
      available: roundMoney(Math.max(0, creditLimit - summary.balance)),
      nextDueDate: summary.nextDueDate,
      overdue: summary.overdue,
      overLimit: summary.balance > creditLimit,
      /** Credit sales still (partly) unpaid, oldest first — the "For invoice" choices. */
      openInvoices: summary.openInvoices,
      /** Oldest first, with the running balance after each line. */
      rows: withRunningBalance(
        buildRows(data.salesOf(customerId), data.entriesOf(customerId), data.returnsOf(customerId)),
      ).map((row) => this.toClient(row)),
      shopName: shop?.shopName ?? null,
      printedAt: new Date().toISOString(),
    };
  }

  /** Payments received, newest first (reversed ones are marked). */
  async payments(query: ListPaymentsQuery) {
    const entries = await this.prisma.customerCreditEntry.findMany({
      where: {
        type: 'PAYMENT',
        ...(query.customerId ? { customerId: query.customerId } : {}),
        ...(query.method ? { method: METHOD_TO_DB[query.method] } : {}),
        ...(query.from || query.to
          ? {
              entryDate: {
                ...(query.from ? { gte: this.dateFromIso(query.from) } : {}),
                ...(query.to ? { lte: this.dateFromIso(query.to) } : {}),
              },
            }
          : {}),
      },
      include: { ...entryInclude, customer: { select: { name: true } } },
      orderBy: [{ entryDate: 'desc' }, { createdAt: 'desc' }],
      take: query.limit ?? DEFAULT_LIST_LIMIT,
    });

    return entries.map((entry) => ({ ...this.entryToClient(entry), customerName: entry.customer.name }));
  }

  // ─── Write ───────────────────────────────────────────────────────────────

  /** Records a full or partial payment from a customer. */
  async recordPayment(dto: RecordPaymentDto, user: AuthUser) {
    const date = dto.date ?? this.todayIso();
    if (date > this.todayIso()) throw new BadRequestException('Payment date cannot be in the future.');
    await this.findCustomerOrFail(dto.customerId);

    const id = await this.prisma.$transaction(
      async (tx) => {
        await tx.$executeRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtext(${CREDIT_LOCK}))`;

        const summary = (await this.balances([dto.customerId], tx)).get(dto.customerId) as LedgerSummary;
        if (summary.balance <= 0) throw new BadRequestException('This customer has no outstanding balance.');
        if (dto.amount > summary.balance) {
          throw new BadRequestException(
            `Payment is more than the outstanding balance (Rs. ${this.money(summary.balance)}).`,
          );
        }

        // Optional invoice: must be this customer's credit sale that still has an unpaid part.
        let saleId: string | null = null;
        if (dto.invoiceNumber) {
          const sale = await tx.sale.findUnique({
            where: { invoiceNumber: dto.invoiceNumber.toUpperCase() },
            select: { id: true, customerId: true, paymentMethod: true, status: true },
          });
          if (!sale || sale.customerId !== dto.customerId || sale.paymentMethod !== 'CREDIT') {
            throw new BadRequestException(`${dto.invoiceNumber} is not a credit sale of this customer.`);
          }
          if (sale.status !== 'COMPLETED') throw new BadRequestException(`${dto.invoiceNumber} was cancelled.`);
          const open = summary.openInvoices.find((invoice) => invoice.saleId === sale.id);
          if (!open) throw new BadRequestException(`${dto.invoiceNumber} is already fully paid.`);
          if (dto.amount > open.remaining) {
            throw new BadRequestException(
              `Payment is more than what is left on ${dto.invoiceNumber} (Rs. ${this.money(open.remaining)}).`,
            );
          }
          saleId = sale.id;
        }

        const entry = await tx.customerCreditEntry.create({
          data: {
            reference: await this.nextReference(tx, 'PAY-', 4),
            customerId: dto.customerId,
            type: 'PAYMENT',
            amount: dto.amount,
            method: METHOD_TO_DB[dto.method],
            saleId,
            entryDate: this.dateFromIso(date),
            notes: dto.note || null,
            recordedById: user.id,
          },
        });
        return entry.id;
      },
      { timeout: 15_000 },
    );

    return this.entryResponse(id);
  }

  /** What a customer owed before this system. One per customer (reverse it to enter it again). */
  async addOpeningBalance(dto: AddOpeningBalanceDto, user: AuthUser) {
    const date = dto.date ?? this.todayIso();
    if (date > this.todayIso()) throw new BadRequestException('Date cannot be in the future.');
    await this.findCustomerOrFail(dto.customerId);

    const id = await this.prisma.$transaction(
      async (tx) => {
        await tx.$executeRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtext(${CREDIT_LOCK}))`;

        const existing = await tx.customerCreditEntry.findFirst({
          where: { customerId: dto.customerId, type: 'OPENING_BALANCE', reversedAt: null },
          select: { reference: true },
        });
        if (existing) {
          throw new ConflictException(
            `This customer already has an opening balance (${existing.reference}). Reverse it first to enter a new one.`,
          );
        }

        const entry = await tx.customerCreditEntry.create({
          data: {
            reference: await this.nextReference(tx, 'OPEN-C-', 3),
            customerId: dto.customerId,
            type: 'OPENING_BALANCE',
            amount: dto.amount,
            entryDate: this.dateFromIso(date),
            notes: dto.note || OPENING_NOTE,
            recordedById: user.id,
          },
        });
        return entry.id;
      },
      { timeout: 15_000 },
    );

    return this.entryResponse(id);
  }

  /** Reverses a wrong payment or opening balance. The entry stays; a reversal line is added. */
  async reverse(id: string, dto: ReverseEntryDto, user: AuthUser) {
    await this.prisma.$transaction(
      async (tx) => {
        await tx.$executeRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtext(${CREDIT_LOCK}))`;

        const entry = await tx.customerCreditEntry.findUnique({ where: { id }, select: { reversedAt: true } });
        if (!entry) throw new NotFoundException('Ledger entry not found.');
        if (entry.reversedAt) throw new BadRequestException('This entry was already reversed.');

        await tx.customerCreditEntry.update({
          where: { id },
          data: { reversedAt: new Date(), reversedById: user.id, reverseReason: dto.reason },
        });
      },
      { timeout: 15_000 },
    );

    return this.entryResponse(id);
  }

  // ─── Helpers ─────────────────────────────────────────────────────────────

  /** Credit sales, typed entries and return credits of the given customers (or of everyone). */
  private async load(db: Db, customerIds?: string[]) {
    const customerFilter = customerIds ? { customerId: { in: customerIds } } : { customerId: { not: null } };
    const [sales, entries, returns] = await Promise.all([
      db.sale.findMany({
        where: { paymentMethod: 'CREDIT', ...customerFilter },
        select: saleSelect,
        orderBy: { createdAt: 'asc' },
      }),
      db.customerCreditEntry.findMany({
        where: customerIds ? { customerId: { in: customerIds } } : {},
        include: entryInclude,
        orderBy: { createdAt: 'asc' },
      }),
      db.return.findMany({
        where: { type: 'CUSTOMER_RETURN', status: 'COMPLETED', resolution: 'CREDIT', sale: customerFilter },
        select: returnSelect,
        orderBy: { completedAt: 'asc' },
      }),
    ]);

    const allSales: LedgerSale[] = sales.map((sale) => ({
      id: sale.id,
      invoiceNumber: sale.invoiceNumber,
      customerId: sale.customerId as string,
      saleDate: sale.saleDate,
      createdAt: sale.createdAt,
      dueDate: sale.dueDate,
      cancelled: sale.status === 'CANCELLED',
      credit: saleCreditAmount(sale),
      cashier: sale.cashier?.name ?? null,
      cancelledAt: sale.cancelledAt,
      cancelledBy: sale.cancelledBy?.name ?? null,
      cancelReason: sale.cancelReason,
    }));
    const allEntries: LedgerEntry[] = entries.map((entry) => this.toLedgerEntry(entry));
    const allReturns: LedgerReturn[] = returns.map((item) => ({
      id: item.id,
      returnNumber: item.returnNumber,
      customerId: item.sale?.customerId as string,
      saleId: item.saleId as string,
      invoiceNumber: item.sale?.invoiceNumber ?? '',
      amount: roundMoney(item.items.reduce((total, line) => total + Number(line.value), 0)),
      completedAt: item.completedAt ?? item.createdAt,
      reason: item.reason,
      approvedBy: item.completedBy?.name ?? null,
    }));

    return {
      allSales,
      allEntries,
      allReturns,
      salesOf: (id: string) => allSales.filter((sale) => sale.customerId === id),
      entriesOf: (id: string) => allEntries.filter((entry) => entry.customerId === id),
      returnsOf: (id: string) => allReturns.filter((item) => item.customerId === id),
    };
  }

  private toLedgerEntry(entry: Prisma.CustomerCreditEntryGetPayload<{ include: typeof entryInclude }>): LedgerEntry {
    return {
      id: entry.id,
      reference: entry.reference,
      customerId: entry.customerId,
      type: entry.type,
      amount: Number(entry.amount),
      method: entry.method,
      saleId: entry.saleId,
      invoiceNumber: entry.sale?.invoiceNumber ?? null,
      entryDate: entry.entryDate,
      createdAt: entry.createdAt,
      notes: entry.notes,
      recordedBy: entry.recordedBy?.name ?? null,
      reversedAt: entry.reversedAt,
      reversedBy: entry.reversedBy?.name ?? null,
      reverseReason: entry.reverseReason,
    };
  }

  /** A typed entry in the frontend CreditEntry shape, with reversal details. */
  private entryToClient(entry: Prisma.CustomerCreditEntryGetPayload<{ include: typeof entryInclude }>) {
    const [row] = buildRows([], [{ ...this.toLedgerEntry(entry), reversedAt: null }]);
    return {
      ...this.toClient(row),
      ...(entry.reversedAt
        ? {
            reversed: true,
            reversedAt: entry.reversedAt.toISOString(),
            ...(entry.reversedBy ? { reversedBy: entry.reversedBy.name } : {}),
            ...(entry.reverseReason ? { reverseReason: entry.reverseReason } : {}),
          }
        : {}),
      createdAt: entry.createdAt.toISOString(),
    };
  }

  /** The saved entry and the customer's new balance. */
  private async entryResponse(id: string) {
    const entry = await this.prisma.customerCreditEntry.findUniqueOrThrow({ where: { id }, include: entryInclude });
    const summary = (await this.balances([entry.customerId])).get(entry.customerId) as LedgerSummary;
    return { ...this.entryToClient(entry), outstanding: summary.balance, nextDueDate: summary.nextDueDate };
  }

  /** Removes the sort key; the rest is the frontend CreditEntry shape. */
  private toClient<T extends LedgerRow>(row: T) {
    const { at: _at, ...rest } = row;
    void _at;
    return rest;
  }

  /** Next "PAY-0001" / "OPEN-C-001". Called inside the lock, so two entries never get the same number. */
  private async nextReference(tx: Prisma.TransactionClient, prefix: string, digits: number) {
    const rows = await tx.customerCreditEntry.findMany({
      where: { reference: { startsWith: prefix } },
      select: { reference: true },
    });
    const last = rows.reduce((max, row) => Math.max(max, Number(row.reference.slice(prefix.length)) || 0), 0);
    return `${prefix}${String(last + 1).padStart(digits, '0')}`;
  }

  private async findCustomerOrFail(id: string) {
    const customer = await this.prisma.customer.findUnique({ where: { id } });
    if (!customer) throw new NotFoundException('Customer not found.');
    return customer;
  }

  private money(value: number) {
    return value.toLocaleString('en-PK', { maximumFractionDigits: 2 });
  }

  /** Today as YYYY-MM-DD in the server's local time zone (the shop's time zone), as in Module 6. */
  private todayIso() {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  }

  /** "2027-01-10" → the DATE value Prisma saves (midnight UTC). */
  private dateFromIso(iso: string) {
    return new Date(`${iso}T00:00:00.000Z`);
  }
}