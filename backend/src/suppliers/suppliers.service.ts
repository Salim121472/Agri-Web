import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';

import type { RecordStatus } from '../generated/prisma/enums';
import { Prisma, type Supplier } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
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

/**
 * Module 8 — Supplier Management.
 *
 * - Suppliers are never deleted: deactivate instead, so purchase history and payments
 *   always keep their supplier (historical records stay available).
 * - Supplier names are unique, ignoring upper / lower case.
 * - The summary (purchase count, total purchases, payable, last purchase, products
 *   supplied) is calculated, never typed in. Until Purchasing (Module 9), Supplier
 *   Payments (Module 13) and Supplier Returns (Module 14) exist, it is the opening
 *   payable with no purchases; those modules add their records here.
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

    return suppliers.map((supplier) => this.toClient(supplier));
  }

  /** One supplier with its summary and purchase history. */
  async details(id: string) {
    const supplier = await this.findOrFail(id);
    return {
      ...this.toClient(supplier),
      // Received purchases from this supplier, newest first (filled by Module 9).
      purchases: [],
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

    return this.toClient(supplier);
  }

  /** Deactivating keeps all history; the supplier is only hidden from new purchases. */
  async setStatus(id: string, dto: UpdateSupplierStatusDto) {
    await this.findOrFail(id);
    const supplier = await this.prisma.supplier.update({ where: { id }, data: { status: toStatus(dto.status) } });
    return this.toClient(supplier);
  }

  // ─── Helpers ─────────────────────────────────────────────────────────────

  /** The shape the frontend uses (Supplier + SupplierSummary in data/suppliers/suppliers.ts). */
  private toClient(supplier: Supplier) {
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

      // Summary. Purchases (Module 9), payments (Module 13) and returns (Module 14) are added later.
      purchaseCount: 0,
      totalPurchases: 0,
      /** What the shop owes: opening payable + unpaid purchases − payments − return credits. */
      payable: openingPayable,
      lastPurchase: null as string | null,
      /** Product ids received from this supplier. */
      productIds: [] as string[],

      createdAt: supplier.createdAt.toISOString(),
      updatedAt: supplier.updatedAt.toISOString(),
    };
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