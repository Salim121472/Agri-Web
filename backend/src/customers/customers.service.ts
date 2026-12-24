import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';

import type { RecordStatus } from '../generated/prisma/enums';
import { Prisma, type Customer } from '../generated/prisma/client';
import { CreditLedgerService } from '../credit-ledger/credit-ledger.service';
import { PrismaService } from '../prisma/prisma.service';
import { saleCreditAmount, saleTotal } from '../sales/sale-totals';
import type {
  CreateCustomerDto,
  CustomerStatusLabel,
  ListCustomersQuery,
  UpdateCustomerDto,
  UpdateCustomerStatusDto,
} from './dto/customers.dto';

const toStatus = (label: CustomerStatusLabel): RecordStatus => (label === 'Active' ? 'ACTIVE' : 'INACTIVE');
const toLabel = (status: RecordStatus): CustomerStatusLabel => (status === 'ACTIVE' ? 'Active' : 'Inactive');

/** "" (cleared in the form) and undefined (not sent) both become null for a new customer. */
const optional = (value: string | undefined) => value || null;

/** "0300 123-4567" and "03001234567" are the same number (same rule as normalizeCustomerPhone in the frontend). */
export const normalizePhone = (phone: string) => phone.replace(/[\s()+-]/g, '');

const DUPLICATE_PHONE = 'Another customer already uses this phone number.';

/** A customer's completed sales (Module 11) and credit balance (Module 12). */
type CustomerSummary = {
  totalPurchases: number;
  saleCount: number;
  lastPurchase: string | null;
  /** Unpaid credit (udhaar): credit sales + opening balance − payments (Module 12). */
  outstanding: number;
  /** Earliest due date among credit sales that still have an unpaid part. */
  nextDueDate: string | null;
};

const EMPTY_SUMMARY: CustomerSummary = {
  totalPurchases: 0,
  saleCount: 0,
  lastPurchase: null,
  outstanding: 0,
  nextDueDate: null,
};

const round = (value: number) => Math.round(value * 100) / 100;

/**
 * Module 10 — Customer Management.
 *
 * - Customers are never deleted: deactivate instead, so sales and credit history
 *   always keep their customer.
 * - Two customers cannot share a phone number (spaces, +, ( ) and - are ignored).
 * - Walk-in sales have no customer record (POS, Module 11). Credit sales must use a
 *   real, active customer (Module 12).
 * - The summary (total purchases, number of sales, last purchase, outstanding balance,
 *   next due date) is calculated, never typed in: totals from completed sales (Module 11),
 *   balance and due date from the Credit Ledger (Module 12), payments included.
 */
@Injectable()
export class CustomersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly creditLedger: CreditLedgerService,
  ) {}

  // ─── Read ────────────────────────────────────────────────────────────────

  /** Customers with their live summary, A–Z. */
  async list(query: ListCustomersQuery) {
    const search = query.search;
    const searchDigits = search ? normalizePhone(search) : '';

    const customers = await this.prisma.customer.findMany({
      where: {
        ...(query.status ? { status: toStatus(query.status) } : {}),
        ...(query.area ? { area: { equals: query.area, mode: 'insensitive' } } : {}),
        ...(search
          ? {
              OR: [
                { name: { contains: search, mode: 'insensitive' } },
                { phone: { contains: search } },
                // "0300-123" also finds "0300 1234567".
                ...(/^\d+$/.test(searchDigits) ? [{ phoneNormalized: { contains: searchDigits } }] : []),
                { area: { contains: search, mode: 'insensitive' } },
                { email: { contains: search, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      orderBy: { name: 'asc' },
    });

    const summaries = await this.summaries(customers.map((customer) => customer.id));
    return customers.map((customer) => this.toClient(customer, summaries.get(customer.id)));
  }

  /** One customer with summary, purchase history and credit ledger. */
  async details(id: string) {
    const customer = await this.findOrFail(id);
    const summaries = await this.summaries([id]);

    // Sales to this customer, newest first (Module 11).
    const sales = await this.prisma.sale.findMany({
      where: { customerId: id },
      include: { items: { select: { quantity: true, unitPrice: true } } },
      orderBy: { createdAt: 'desc' },
    });

    return {
      ...this.toClient(customer, summaries.get(id)),
      sales: sales.map((sale) => ({
        id: sale.id,
        invoiceNumber: sale.invoiceNumber,
        date: sale.saleDate.toISOString().slice(0, 10),
        itemCount: sale.items.reduce((total, item) => total + item.quantity, 0),
        total: saleTotal(sale),
        paymentMethod: { CASH: 'Cash', BANK: 'Bank', CARD: 'Card', CREDIT: 'Credit' }[sale.paymentMethod],
        paidAmount: Number(sale.paidAmount),
        creditAmount: saleCreditAmount(sale),
        ...(sale.dueDate ? { dueDate: sale.dueDate.toISOString().slice(0, 10) } : {}),
        status: sale.status === 'COMPLETED' ? 'Completed' : 'Cancelled',
      })),
      // Credit sales, opening balance, payments and reversals (udhaar ledger), newest first (Module 12).
      ledger: await this.creditLedger.rowsOf(id),
    };
  }

  /** Villages / areas already used, A–Z (for the area filter and suggestions on the form). */
  async areas() {
    const rows = await this.prisma.customer.findMany({
      distinct: ['area'],
      select: { area: true },
      orderBy: { area: 'asc' },
    });
    return rows.map((row) => row.area);
  }

  // ─── Add / edit ──────────────────────────────────────────────────────────

  async create(dto: CreateCustomerDto) {
    const phoneNormalized = normalizePhone(dto.phone);
    await this.assertPhoneFree(phoneNormalized);

    const customer = await this.save(() =>
      this.prisma.customer.create({
        data: {
          name: dto.name,
          phone: dto.phone,
          phoneNormalized,
          area: dto.area,
          email: optional(dto.email),
          address: optional(dto.address),
          creditLimit: dto.creditLimit ?? 0,
          status: dto.status ? toStatus(dto.status) : 'ACTIVE',
          notes: optional(dto.notes),
        },
      }),
    );

    return this.toClient(customer);
  }

  /** Only the fields sent change. "" clears email, address or notes. */
  async update(id: string, dto: UpdateCustomerDto) {
    const current = await this.findOrFail(id);
    const phoneNormalized = dto.phone ? normalizePhone(dto.phone) : current.phoneNormalized;
    if (phoneNormalized !== current.phoneNormalized) await this.assertPhoneFree(phoneNormalized, id);

    const customer = await this.save(() =>
      this.prisma.customer.update({
        where: { id },
        data: {
          name: dto.name ?? current.name,
          phone: dto.phone ?? current.phone,
          phoneNormalized,
          area: dto.area ?? current.area,
          email: dto.email !== undefined ? optional(dto.email) : current.email,
          address: dto.address !== undefined ? optional(dto.address) : current.address,
          creditLimit: dto.creditLimit ?? current.creditLimit,
          status: dto.status ? toStatus(dto.status) : current.status,
          notes: dto.notes !== undefined ? optional(dto.notes) : current.notes,
        },
      }),
    );

    return this.toClient(customer, (await this.summaries([id])).get(id));
  }

  /** Deactivating keeps all history; the customer is only hidden from new sales. */
  async setStatus(id: string, dto: UpdateCustomerStatusDto) {
    await this.findOrFail(id);
    const customer = await this.prisma.customer.update({ where: { id }, data: { status: toStatus(dto.status) } });
    return this.toClient(customer, (await this.summaries([id])).get(id));
  }

  // ─── Helpers ─────────────────────────────────────────────────────────────

  /** The shape the frontend uses (Customer in data/customers/customers.ts + the totals of useCustomers). */
  private toClient(customer: Customer, summary: CustomerSummary = EMPTY_SUMMARY) {
    return {
      id: customer.id,
      name: customer.name,
      phone: customer.phone,
      area: customer.area,
      ...(customer.email ? { email: customer.email } : {}),
      ...(customer.address ? { address: customer.address } : {}),
      creditLimit: Number(customer.creditLimit),
      status: toLabel(customer.status),
      ...(customer.notes ? { notes: customer.notes } : {}),

      // Totals from completed sales (Module 11); balance and due date from the credit ledger (Module 12).
      totalPurchases: summary.totalPurchases,
      saleCount: summary.saleCount,
      lastPurchase: summary.lastPurchase,
      /** Unpaid credit (udhaar): credit sales + opening balance − payments. */
      outstanding: summary.outstanding,
      nextDueDate: summary.nextDueDate,

      createdAt: customer.createdAt.toISOString(),
      updatedAt: customer.updatedAt.toISOString(),
    };
  }

  /** Completed sales per customer (total, count, last sale date) and credit balance + next due date (Module 12). */
  private async summaries(customerIds: string[]) {
    const result = new Map<string, CustomerSummary>();
    if (customerIds.length === 0) return result;

    const sales = await this.prisma.sale.findMany({
      where: { customerId: { in: customerIds }, status: 'COMPLETED' },
      select: {
        customerId: true,
        saleDate: true,
        discount: true,
        deliveryFee: true,
        paidAmount: true,
        paymentMethod: true,
        items: { select: { quantity: true, unitPrice: true } },
      },
    });

    for (const sale of sales) {
      if (!sale.customerId) continue;
      const summary = result.get(sale.customerId) ?? { ...EMPTY_SUMMARY };
      const date = sale.saleDate.toISOString().slice(0, 10);

      summary.totalPurchases = round(summary.totalPurchases + saleTotal(sale));
      summary.saleCount += 1;
      if (!summary.lastPurchase || date > summary.lastPurchase) summary.lastPurchase = date;

      result.set(sale.customerId, summary);
    }

    // Balance and due date from the credit ledger, so payments and opening balances count too.
    const balances = await this.creditLedger.balances(customerIds);
    for (const id of customerIds) {
      const ledger = balances.get(id);
      if (!ledger || (ledger.balance === 0 && !result.has(id))) continue;
      const summary = result.get(id) ?? { ...EMPTY_SUMMARY };
      summary.outstanding = ledger.balance;
      summary.nextDueDate = ledger.nextDueDate;
      result.set(id, summary);
    }

    return result;
  }

  private async findOrFail(id: string) {
    const customer = await this.prisma.customer.findUnique({ where: { id } });
    if (!customer) throw new NotFoundException('Customer not found.');
    return customer;
  }

  private async assertPhoneFree(phoneNormalized: string, exceptId?: string) {
    const existing = await this.prisma.customer.findFirst({
      where: { phoneNormalized, ...(exceptId ? { NOT: { id: exceptId } } : {}) },
      select: { id: true },
    });
    if (existing) throw new ConflictException(DUPLICATE_PHONE);
  }

  /** Two saves at the same moment with the same phone: the database refuses the second one. */
  private async save<T>(write: () => Promise<T>) {
    try {
      return await write();
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException(DUPLICATE_PHONE);
      }
      throw error;
    }
  }
}