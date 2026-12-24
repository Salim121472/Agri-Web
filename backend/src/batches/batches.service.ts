import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';

import type { AuthUser } from '../common/auth-user';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { hasPermission } from '../users/permissions';
import type {
  CreateOpeningBatchDto,
  ExpiryAlertsQuery,
  ExpiryStatus,
  ListBatchesQuery,
  StockQuery,
} from './dto/batches.dto';

/** Used when no expiry alert window is saved in Settings (same as EXPIRY_WARNING_DAYS in the frontend). */
export const EXPIRY_WARNING_DAYS = 60;

const DAY_MS = 86_400_000;

/** The product fields a batch response shows. */
const batchInclude = {
  product: { select: { id: true, name: true, sku: true, packSize: true, status: true } },
} satisfies Prisma.ProductBatchInclude;

type BatchRecord = Prisma.ProductBatchGetPayload<{ include: typeof batchInclude }>;

/** A database client: the shared one, or the one inside a $transaction (used by later modules). */
type Db = PrismaService | Prisma.TransactionClient;

/** One part of a sale taken from one batch (FEFO). */
export type FefoAllocation = { batchId: string; batchNumber: string; quantity: number; unitCost: number };

/**
 * Module 6 — Batch & Expiry Management.
 *
 * - A product can have many batches, each with its own expiry date and unit cost.
 * - A batch's quantity is never stored or typed in: it is the sum of its rows in the
 *   stock ledger (InventoryTransaction). Adding opening stock writes one OPENING_STOCK row.
 * - Expiry status is worked out from today's date: Expired, Expiring or Safe. "Expiring" means within
 *   the longest expiry alert window in Settings (Module 24).
 * - FEFO: sales take stock from the earliest-expiring non-expired batch first.
 *   Expired batches are never sellable. allocateFefo() and getProductStock() are
 *   exported for POS (Module 11) and the other modules that move stock.
 * - Batches are never deleted, so their stock history always stays complete.
 */
@Injectable()
export class BatchesService {
  constructor(private readonly prisma: PrismaService) {}

  // ─── Read ────────────────────────────────────────────────────────────────

  /** Batches with live balance and expiry status, earliest expiry first. */
  async list(query: ListBatchesQuery, user: AuthUser) {
    const batches = await this.prisma.productBatch.findMany({
      where: query.productId ? { productId: query.productId } : {},
      include: batchInclude,
      orderBy: [{ expiryDate: 'asc' }, { batchNumber: 'asc' }],
    });

    const rows = await this.withBalances(batches);
    const nextToSell = this.nextToSellIds(rows);
    const canSeeCost = hasPermission(user.role, 'products.cost');

    return rows
      .filter((row) => (!query.status || row.status === query.status) && (!query.hideEmpty || row.balance > 0))
      .map((row) => this.toClient(row, canSeeCost, nextToSell.has(row.batch.id)));
  }

  /** One batch with its balance. */
  async details(id: string, user: AuthUser) {
    const batch = await this.prisma.productBatch.findUnique({ where: { id }, include: batchInclude });
    if (!batch) throw new NotFoundException('Batch not found.');

    const productRows = await this.withBalances(
      await this.prisma.productBatch.findMany({ where: { productId: batch.productId }, include: batchInclude }),
    );
    const row = productRows.find((item) => item.batch.id === id)!;

    return this.toClient(row, hasPermission(user.role, 'products.cost'), this.nextToSellIds(productRows).has(id));
  }

  /**
   * FEFO selling order for one product: non-expired batches with stock, earliest expiry first.
   * The first one is sold next. Used by the POS screen.
   */
  async fefo(productId: string, user: AuthUser) {
    await this.productOrFail(productId);
    const rows = await this.sellableRows(this.prisma, productId);
    const canSeeCost = hasPermission(user.role, 'products.cost');
    return rows.map((row, index) => this.toClient(row, canSeeCost, index === 0));
  }

  /** Stock per product: onHand (all batches), sellable (non-expired) and expired. */
  async stock(query: StockQuery) {
    if (query.productId) await this.productOrFail(query.productId);

    const batches = await this.prisma.productBatch.findMany({
      where: query.productId ? { productId: query.productId } : {},
      include: batchInclude,
    });
    const rows = await this.withBalances(batches);

    const products = new Map<string, { productId: string; onHand: number; sellable: number; expired: number }>();
    for (const row of rows) {
      const item = products.get(row.batch.productId) ?? { productId: row.batch.productId, onHand: 0, sellable: 0, expired: 0 };
      item.onHand += row.balance;
      if (row.status === 'Expired') item.expired += row.balance;
      else item.sellable += row.balance;
      products.set(row.batch.productId, item);
    }

    // A product with no batches yet has no stock.
    if (query.productId && !products.has(query.productId)) {
      return [{ productId: query.productId, onHand: 0, sellable: 0, expired: 0 }];
    }
    return [...products.values()];
  }

  /** Expiry alerts: batches with stock that are expired or expire within `days` (default: the window in Settings). */
  async expiryAlerts(query: ExpiryAlertsQuery, user: AuthUser) {
    const days = query.days ?? (await this.expiryWindowDays());
    const lastDay = this.dateFromIso(this.addDays(this.todayIso(), days));

    const batches = await this.prisma.productBatch.findMany({
      where: { expiryDate: { lte: lastDay } },
      include: batchInclude,
      orderBy: [{ expiryDate: 'asc' }, { batchNumber: 'asc' }],
    });
    const rows = (await this.withBalances(batches)).filter((row) => row.balance > 0);
    const canSeeCost = hasPermission(user.role, 'products.cost');

    return {
      days,
      expiredCount: rows.filter((row) => row.status === 'Expired').length,
      expiringCount: rows.filter((row) => row.status !== 'Expired').length,
      batches: rows.map((row) => this.toClient(row, canSeeCost, false)),
    };
  }

  // ─── Add opening stock ───────────────────────────────────────────────────

  /**
   * Opening stock: a batch that was already in the shop. Creates the batch and one
   * OPENING_STOCK row in the stock ledger, together (both or neither are saved).
   * An already-expired batch can be recorded, but it never becomes sellable.
   */
  async createOpening(dto: CreateOpeningBatchDto, user: AuthUser) {
    const canSeeCost = hasPermission(user.role, 'products.cost');
    if (!canSeeCost && dto.unitCost !== undefined) {
      throw new ForbiddenException('You do not have permission to enter purchase costs.');
    }

    const product = await this.productOrFail(dto.productId);
    if (product.status !== 'ACTIVE') {
      throw new BadRequestException('This product is inactive. Activate it before adding stock.');
    }

    const today = this.todayIso();
    if (dto.manufacturingDate && dto.manufacturingDate > today) {
      throw new BadRequestException('Manufacturing date cannot be in the future.');
    }
    if (dto.manufacturingDate && dto.expiryDate <= dto.manufacturingDate) {
      throw new BadRequestException('Expiry date must be after the manufacturing date.');
    }

    if (dto.supplierId) {
      const supplier = await this.prisma.supplier.findUnique({ where: { id: dto.supplierId }, select: { id: true } });
      if (!supplier) throw new BadRequestException('Select a valid supplier.');
    }

    await this.assertBatchNumberFree(dto.productId, dto.batchNumber);

    // Roles without cost access record the product's current cost price.
    const unitCost = canSeeCost && dto.unitCost !== undefined ? dto.unitCost : Number(product.costPrice);

    const { batch, reference } = await this.save(() =>
      this.prisma.$transaction(async (tx) => {
        // One opening entry at a time, so two saves never get the same reference number.
        await tx.$executeRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtext('inventory-opening-stock'))`;
        const count = await tx.inventoryTransaction.count({ where: { type: 'OPENING_STOCK' } });
        const reference = `OPEN-${String(count + 1).padStart(4, '0')}`;

        const batch = await tx.productBatch.create({
          data: {
            productId: dto.productId,
            batchNumber: dto.batchNumber,
            manufacturingDate: dto.manufacturingDate ? this.dateFromIso(dto.manufacturingDate) : null,
            expiryDate: this.dateFromIso(dto.expiryDate),
            receivedDate: this.dateFromIso(today),
            unitCost,
            supplierId: dto.supplierId ?? null,
          },
          include: batchInclude,
        });

        await tx.inventoryTransaction.create({
          data: {
            type: 'OPENING_STOCK',
            productId: dto.productId,
            batchId: batch.id,
            quantity: dto.quantity,
            reference,
            recordedById: user.id,
          },
        });

        return { batch, reference };
      }),
    );

    const productRows = await this.withBalances(
      await this.prisma.productBatch.findMany({ where: { productId: batch.productId }, include: batchInclude }),
    );
    const row = productRows.find((item) => item.batch.id === batch.id)!;

    return {
      reference,
      batch: this.toClient(row, canSeeCost, this.nextToSellIds(productRows).has(batch.id)),
    };
  }

  // ─── For later modules (POS, purchases, returns, adjustments) ────────────

  /** Sellable, on-hand and expired stock of one product. Pass `tx` inside a transaction. */
  async getProductStock(productId: string, db: Db = this.prisma) {
    const rows = await this.withBalances(
      await db.productBatch.findMany({ where: { productId }, include: batchInclude }),
      db,
    );
    const expired = rows.filter((row) => row.status === 'Expired').reduce((total, row) => total + row.balance, 0);
    const onHand = rows.reduce((total, row) => total + row.balance, 0);
    return { onHand, sellable: onHand - expired, expired };
  }

  /**
   * Splits a sale quantity across batches in FEFO order (earliest expiry first).
   * Expired batches are never used. Returns null when there is not enough sellable stock.
   * The caller writes the SALE rows in the stock ledger (Module 11).
   */
  async allocateFefo(productId: string, quantity: number, db: Db = this.prisma): Promise<FefoAllocation[] | null> {
    let remaining = quantity;
    const allocations: FefoAllocation[] = [];

    for (const row of await this.sellableRows(db, productId)) {
      if (remaining <= 0) break;
      const take = Math.min(row.balance, remaining);
      allocations.push({
        batchId: row.batch.id,
        batchNumber: row.batch.batchNumber,
        quantity: take,
        unitCost: Number(row.batch.unitCost),
      });
      remaining -= take;
    }

    return remaining > 0 ? null : allocations;
  }

  // ─── Helpers ─────────────────────────────────────────────────────────────

  /** The longest expiry alert window saved in Settings (Module 24). */
  private async expiryWindowDays(db: Db = this.prisma) {
    const settings = await db.businessSetting.findUnique({ where: { id: 1 }, select: { expiryAlertDays: true } });
    return settings?.expiryAlertDays.length ? Math.max(...settings.expiryAlertDays) : EXPIRY_WARNING_DAYS;
  }

  /** Adds each batch's balance (sum of its ledger rows) and expiry status. */
  private async withBalances(batches: BatchRecord[], db: Db = this.prisma) {
    const sums = batches.length
      ? await db.inventoryTransaction.groupBy({
          by: ['batchId'],
          where: { batchId: { in: batches.map((batch) => batch.id) } },
          _sum: { quantity: true },
        })
      : [];
    const windowDays = await this.expiryWindowDays(db);
    const balances = new Map(sums.map((sum) => [sum.batchId, sum._sum.quantity ?? 0]));

    return batches.map((batch) => {
      const expiryDate = this.isoFromDate(batch.expiryDate);
      const daysToExpiry = this.daysBetween(this.todayIso(), expiryDate);
      const status: ExpiryStatus =
        daysToExpiry < 0 ? 'Expired' : daysToExpiry <= windowDays ? 'Expiring' : 'Safe';

      return { batch, balance: balances.get(batch.id) ?? 0, status, daysToExpiry };
    });
  }

  private async sellableRows(db: Db, productId: string) {
    const batches = await db.productBatch.findMany({
      where: { productId },
      include: batchInclude,
      orderBy: [{ expiryDate: 'asc' }, { createdAt: 'asc' }],
    });
    return (await this.withBalances(batches, db)).filter((row) => row.status !== 'Expired' && row.balance > 0);
  }

  /** The first FEFO batch of each product is the one sold next. */
  private nextToSellIds(rows: Awaited<ReturnType<BatchesService['withBalances']>>) {
    const next = new Map<string, { id: string; expiry: string }>();
    for (const row of rows) {
      if (row.status === 'Expired' || row.balance <= 0) continue;
      const expiry = this.isoFromDate(row.batch.expiryDate);
      const current = next.get(row.batch.productId);
      if (!current || expiry < current.expiry) next.set(row.batch.productId, { id: row.batch.id, expiry });
    }
    return new Set([...next.values()].map((item) => item.id));
  }

  /** The shape the frontend uses (BatchRow in data/inventory/ledger.ts), plus product name and SKU. */
  private toClient(row: Awaited<ReturnType<BatchesService['withBalances']>>[number], canSeeCost: boolean, isNextToSell: boolean) {
    const { batch } = row;
    return {
      id: batch.id,
      productId: batch.productId,
      productName: batch.product.name,
      productPack: batch.product.packSize,
      productSku: batch.product.sku,
      batchNumber: batch.batchNumber,
      // From the received purchase (Module 9), or chosen when opening stock was added.
      supplierId: batch.supplierId,
      purchaseId: batch.purchaseId,
      ...(batch.manufacturingDate ? { manufacturingDate: this.isoFromDate(batch.manufacturingDate) } : {}),
      expiryDate: this.isoFromDate(batch.expiryDate),
      receivedDate: this.isoFromDate(batch.receivedDate),
      // Not sent at all to roles without cost access (e.g. Cashier, Inventory Staff).
      ...(canSeeCost ? { unitCost: Number(batch.unitCost) } : {}),
      balance: row.balance,
      status: row.status,
      daysToExpiry: row.daysToExpiry,
      isNextToSell,
      createdAt: batch.createdAt.toISOString(),
    };
  }

  private async productOrFail(productId: string) {
    const product = await this.prisma.product.findUnique({
      where: { id: productId },
      select: { id: true, status: true, costPrice: true },
    });
    if (!product) throw new NotFoundException('Product not found.');
    return product;
  }

  /** Batch numbers are unique per product, ignoring upper / lower case. */
  private async assertBatchNumberFree(productId: string, batchNumber: string) {
    const existing = await this.prisma.productBatch.findFirst({
      where: { productId, batchNumber: { equals: batchNumber, mode: 'insensitive' } },
    });
    if (existing) throw new ConflictException('This product already has a batch with that number.');
  }

  /** Two saves at the same moment with the same batch number: the database refuses the second one. */
  private async save<T>(write: () => Promise<T>) {
    try {
      return await write();
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('This product already has a batch with that number.');
      }
      throw error;
    }
  }

  /** Today as YYYY-MM-DD in the server's local time zone (the shop's time zone). */
  private todayIso() {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  }

  /** "2027-01-10" → the DATE value Prisma saves (midnight UTC). */
  private dateFromIso(iso: string) {
    return new Date(`${iso}T00:00:00.000Z`);
  }

  /** DATE value from the database → "2027-01-10". */
  private isoFromDate(date: Date) {
    return date.toISOString().slice(0, 10);
  }

  private daysBetween(fromIso: string, toIso: string) {
    return Math.round((this.dateFromIso(toIso).getTime() - this.dateFromIso(fromIso).getTime()) / DAY_MS);
  }

  private addDays(iso: string, days: number) {
    return this.isoFromDate(new Date(this.dateFromIso(iso).getTime() + days * DAY_MS));
  }
}