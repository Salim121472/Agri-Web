import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';

import type { RecordStatus } from '../generated/prisma/enums';
import { Prisma, type Supplier } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  paidLaterTotal,
  purchaseBalanceDue,
  purchasePaymentStatus,
  purchaseTotal,
  returnCreditFilter,
  returnCreditTotal,
} from '../purchases/purchase-totals';
import type {
  CreateSupplierDto,
  ListSuppliersQuery,
  SupplierStatusLabel,
  UpdateSupplierDto,
  UpdateSupplierStatusDto,
} from './dto/suppliers.dto';

const toStatus = (label: SupplierStatusLabel): RecordStatus => (label === 'Active' ? 'ACTIVE' : 'INACTIVE');
const toLabel = (status: RecordStatus): SupplierStatusLabel => (status === 'ACTIVE' ? 'Active' : 'Inactive');

/** "" (cleared in the form) and undefined (not sent) both become null for a new supplier. */
const optional = (value: string | undefined) => value || null;

/** Module 9: a supplier's received purchases, totalled. */
type SupplierSummary = {
  purchaseCount: number;
  totalPurchases: number;
  /** Still owed on received invoices (total − amount paid on the invoice). */
  unpaidOnInvoices: number;
  /** Module 13: supplier payments made after the invoices (reversed ones not counted). */
  paymentsMade: number;
  /** Module 14: approved supplier returns taken off what the shop owes. */
  returnCredits: number;
  lastPurchase: string | null;
  productIds: string[];
};

const EMPTY_SUMMARY: SupplierSummary = {
  purchaseCount: 0,
  totalPurchases: 0,
  unpaidOnInvoices: 0,
  paymentsMade: 0,
  returnCredits: 0,
  lastPurchase: null,
  productIds: [],
};

/**
 * Module 8 — Supplier Management.
 *
 * - Suppliers are never deleted: deactivate instead, so purchase history and payments
 *   always keep their supplier (historical records stay available).
 * - Supplier names are unique, ignoring upper / lower case.
 * - The summary (purchase count, total purchases, payable, last purchase, products
 *   supplied) is calculated, never typed in, from received purchases (Module 9),
 *   supplier payments (Module 13) and supplier returns settled as credit (Module 14).
 */
@Injectable()
export class SuppliersService {
  constructor(private readonly prisma: PrismaService) {}

  // ─── Read ────────────────────────────────────────────────────────────────

  /** Suppliers with their live summary, A–Z. */
  async list(query: ListSuppliersQuery) {
    const search = query.search;
    const suppliers = await this.prisma.supplier.findMany({
      where: {
        ...(query.status ? { status: toStatus(query.status) } : {}),
        ...(search
          ? {
              OR: [
                { name: { contains: search, mode: 'insensitive' } },
                { company: { contains: search, mode: 'insensitive' } },
                { phone: { contains: search } },
                { whatsapp: { contains: search } },
                { email: { contains: search, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      orderBy: { name: 'asc' },
    });

    const summaries = await this.summaries(suppliers.map((supplier) => supplier.id));
    return suppliers.map((supplier) => this.toClient(supplier, summaries.get(supplier.id)));
  }

  /** One supplier with its summary and purchase history. */
  async details(id: string) {
    const supplier = await this.findOrFail(id);
    const summaries = await this.summaries([id]);

    // Received purchases from this supplier, newest first (Module 9).
    const purchases = await this.prisma.purchase.findMany({
      where: { supplierId: id, status: 'RECEIVED' },
      include: {
        items: { select: { quantity: true, unitCost: true } },
        // Module 13: later supplier payments made for each invoice.
        supplierPayments: { select: { amount: true, reversedAt: true } },
        // Module 14: supplier returns taken off each invoice.
        returns: { where: returnCreditFilter, select: { items: { select: { value: true } } } },
      },
      orderBy: [{ invoiceDate: 'desc' }, { purchaseNumber: 'desc' }],
    });

    return {
      ...this.toClient(supplier, summaries.get(id)),
      purchases: purchases.map((purchase) => ({
        id: purchase.id,
        purchaseNumber: purchase.purchaseNumber,
        invoiceDate: purchase.invoiceDate.toISOString().slice(0, 10),
        supplierInvoice: purchase.supplierInvoice,
        ...(purchase.receivedDate ? { receivedDate: purchase.receivedDate.toISOString().slice(0, 10) } : {}),
        itemCount: purchase.items.length,
        total: purchaseTotal(purchase),
        paidAmount: Number(purchase.paidAmount),
        paidLater: paidLaterTotal(purchase.supplierPayments),
        returnCredit: returnCreditTotal(purchase.returns),
        balanceDue: purchaseBalanceDue(
          purchase,
          paidLaterTotal(purchase.supplierPayments) + returnCreditTotal(purchase.returns),
        ),
        paymentStatus: purchasePaymentStatus(
          purchase,
          paidLaterTotal(purchase.supplierPayments) + returnCreditTotal(purchase.returns),
        ),
      })),
    };
  }

  // ─── Add / edit ──────────────────────────────────────────────────────────

  async create(dto: CreateSupplierDto) {
    await this.assertNameFree(dto.name);

    const supplier = await this.save(() =>
      this.prisma.supplier.create({
        data: {
          name: dto.name,
          company: optional(dto.company),
          phone: dto.phone,
          whatsapp: optional(dto.whatsapp),
          email: optional(dto.email),
          address: optional(dto.address),
          openingPayable: dto.openingPayable ?? 0,
          status: dto.status ? toStatus(dto.status) : 'ACTIVE',
        },
      }),
    );

    return this.toClient(supplier);
  }

  /** Only the fields sent change. "" clears company, WhatsApp, email or address. */
  async update(id: string, dto: UpdateSupplierDto) {
    const current = await this.findOrFail(id);
    if (dto.name && dto.name.toLowerCase() !== current.name.toLowerCase()) await this.assertNameFree(dto.name, id);

    const supplier = await this.save(() =>
      this.prisma.supplier.update({
        where: { id },
        data: {
          name: dto.name ?? current.name,
          company: dto.company !== undefined ? optional(dto.company) : current.company,
          phone: dto.phone ?? current.phone,
          whatsapp: dto.whatsapp !== undefined ? optional(dto.whatsapp) : current.whatsapp,
          email: dto.email !== undefined ? optional(dto.email) : current.email,
          address: dto.address !== undefined ? optional(dto.address) : current.address,
          openingPayable: dto.openingPayable ?? current.openingPayable,
          status: dto.status ? toStatus(dto.status) : current.status,
        },
      }),
    );

    return this.toClient(supplier, (await this.summaries([id])).get(id));
  }

  /** Deactivating keeps all history; the supplier is only hidden from new purchases. */
  async setStatus(id: string, dto: UpdateSupplierStatusDto) {
    await this.findOrFail(id);
    const supplier = await this.prisma.supplier.update({ where: { id }, data: { status: toStatus(dto.status) } });
    return this.toClient(supplier, (await this.summaries([id])).get(id));
  }

  // ─── Helpers ─────────────────────────────────────────────────────────────

  /** The shape the frontend uses (Supplier + SupplierSummary in data/suppliers/suppliers.ts). */
  private toClient(supplier: Supplier, summary: SupplierSummary = EMPTY_SUMMARY) {
    const openingPayable = Number(supplier.openingPayable);

    return {
      id: supplier.id,
      name: supplier.name,
      ...(supplier.company ? { company: supplier.company } : {}),
      phone: supplier.phone,
      ...(supplier.whatsapp ? { whatsapp: supplier.whatsapp } : {}),
      ...(supplier.email ? { email: supplier.email } : {}),
      ...(supplier.address ? { address: supplier.address } : {}),
      openingPayable,
      status: toLabel(supplier.status),

      // Summary from received purchases (Module 9), supplier payments (Module 13) and supplier returns (Module 14).
      purchaseCount: summary.purchaseCount,
      totalPurchases: summary.totalPurchases,
      /** What the shop owes: opening payable + unpaid purchases − payments − return credits. */
      payable: Math.round((openingPayable + summary.unpaidOnInvoices - summary.paymentsMade - summary.returnCredits) * 100) / 100,
      lastPurchase: summary.lastPurchase,
      /** Product ids received from this supplier. */
      productIds: summary.productIds,

      createdAt: supplier.createdAt.toISOString(),
      updatedAt: supplier.updatedAt.toISOString(),
    };
  }

  /** Received purchases per supplier (count, total, unpaid, last invoice date, products), payments made (Module 13) and return credits (Module 14). */
  private async summaries(supplierIds: string[]) {
    const result = new Map<string, SupplierSummary>();
    if (supplierIds.length === 0) return result;

    const purchases = await this.prisma.purchase.findMany({
      where: { supplierId: { in: supplierIds }, status: 'RECEIVED' },
      select: {
        supplierId: true,
        invoiceDate: true,
        discount: true,
        additionalCosts: true,
        paidAmount: true,
        items: { select: { productId: true, quantity: true, unitCost: true } },
      },
    });

    const productSets = new Map<string, Set<string>>();
    for (const purchase of purchases) {
      const summary = result.get(purchase.supplierId) ?? { ...EMPTY_SUMMARY, productIds: [] };
      const products = productSets.get(purchase.supplierId) ?? new Set<string>();
      const invoiceDate = purchase.invoiceDate.toISOString().slice(0, 10);

      summary.purchaseCount += 1;
      summary.totalPurchases = Math.round((summary.totalPurchases + purchaseTotal(purchase)) * 100) / 100;
      summary.unpaidOnInvoices = Math.round((summary.unpaidOnInvoices + purchaseBalanceDue(purchase)) * 100) / 100;
      if (!summary.lastPurchase || invoiceDate > summary.lastPurchase) summary.lastPurchase = invoiceDate;
      for (const item of purchase.items) products.add(item.productId);

      result.set(purchase.supplierId, summary);
      productSets.set(purchase.supplierId, products);
    }

    for (const [supplierId, products] of productSets) result.get(supplierId)!.productIds = [...products];

    // Module 13: supplier payments (not reversed) lower the payable.
    const payments = await this.prisma.supplierPayment.groupBy({
      by: ['supplierId'],
      where: { supplierId: { in: supplierIds }, reversedAt: null },
      _sum: { amount: true },
    });
    for (const row of payments) {
      const summary = result.get(row.supplierId) ?? { ...EMPTY_SUMMARY, productIds: [] };
      summary.paymentsMade = Math.round(Number(row._sum.amount ?? 0) * 100) / 100;
      result.set(row.supplierId, summary);
    }

    // Module 14: approved supplier returns settled as credit lower the payable too.
    const returns = await this.prisma.return.findMany({
      where: { ...returnCreditFilter, purchase: { supplierId: { in: supplierIds } } },
      select: { purchase: { select: { supplierId: true } }, items: { select: { value: true } } },
    });
    for (const item of returns) {
      const summary = item.purchase ? result.get(item.purchase.supplierId) : undefined;
      if (summary) summary.returnCredits = Math.round((summary.returnCredits + returnCreditTotal([item])) * 100) / 100;
    }

    return result;
  }

  private async findOrFail(id: string) {
    const supplier = await this.prisma.supplier.findUnique({ where: { id } });
    if (!supplier) throw new NotFoundException('Supplier not found.');
    return supplier;
  }

  private async assertNameFree(name: string, exceptId?: string) {
    const existing = await this.prisma.supplier.findFirst({
      where: { name: { equals: name, mode: 'insensitive' }, ...(exceptId ? { NOT: { id: exceptId } } : {}) },
    });
    if (existing) throw new ConflictException('A supplier with this name already exists.');
  }

  /** Two saves at the same moment with the same name: the database refuses the second one. */
  private async save<T>(write: () => Promise<T>) {
    try {
      return await write();
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('A supplier with this name already exists.');
      }
      throw error;
    }
  }
}