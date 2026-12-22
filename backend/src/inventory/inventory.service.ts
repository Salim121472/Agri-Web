import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';

import type { AuthUser } from '../common/auth-user';
import type { InventoryTransactionType } from '../generated/prisma/enums';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { SALES_LOCK } from '../sales/sales.service';
import {
  ADJUSTMENT_DB_TYPES,
  ADJUSTMENT_TYPES,
  MOVEMENT_LABELS,
  type CreateAdjustmentDto,
  type ListAdjustmentsQuery,
  type ListMovementsQuery,
  type StockListQuery,
  type StockState,
} from './dto/inventory.dto';

const DEFAULT_MOVEMENT_LIMIT = 500;

/** Everything a movement row shows, loaded in one query. */
const movementInclude = {
  batch: { select: { batchNumber: true } },
  product: { select: { name: true, packSize: true, sku: true } },
  recordedBy: { select: { name: true } },
} satisfies Prisma.InventoryTransactionInclude;

type MovementRecord = Prisma.InventoryTransactionGetPayload<{ include: typeof movementInclude }>;

/** Adjustment types that can only remove stock. */
const REMOVE_ONLY: InventoryTransactionType[] = ['DAMAGED', 'EXPIRED'];

/**
 * Module 7 — Inventory Management.
 *
 * - The stock ledger is the InventoryTransaction table (created in Module 6).
 *   Every stock change is one row, never edited or deleted, so stock is never overwritten.
 * - Current stock per product = sum of its batch balances. Sellable = non-expired batches.
 * - Manual adjustments (Damaged, Expired, Stock count correction, Other) need a reason,
 *   save the signed-in user, and can never take a batch below zero.
 * - Movement history shows each movement with the product's running balance after it.
 */
@Injectable()
export class InventoryService {
  constructor(private readonly prisma: PrismaService) {}

  // ─── Current stock ───────────────────────────────────────────────────────

  /**
   * Current stock by product: on hand, sellable, expired, number of batches with stock,
   * and the stock state used by the screens (In stock / Low stock / Out of stock).
   * Products without batches are included with 0.
   */
  async stock(query: StockListQuery) {
    const products = await this.prisma.product.findMany({
      where: query.productId ? { id: query.productId } : {},
      select: { id: true, name: true, sku: true, packSize: true, lowStockLevel: true, status: true },
      orderBy: { name: 'asc' },
    });
    if (query.productId && products.length === 0) throw new NotFoundException('Product not found.');

    const totals = await this.productTotals(products.map((product) => product.id));

    return products
      .map((product) => {
        const total = totals.get(product.id) ?? { onHand: 0, sellable: 0, expired: 0, batchesInStock: 0 };
        return {
          productId: product.id,
          productName: product.name,
          productPack: product.packSize,
          productSku: product.sku,
          isActive: product.status === 'ACTIVE',
          lowStockLevel: product.lowStockLevel,
          ...total,
          state: this.stockState(total.sellable, product.lowStockLevel),
        };
      })
      .filter((row) => !query.state || row.state === query.state);
  }

  /** Low-stock alerts: active products at or below their low-stock level (out of stock included). */
  async lowStock() {
    const rows = await this.stock({});
    const alerts = rows.filter((row) => row.isActive && row.state !== 'In stock');
    return {
      lowCount: alerts.filter((row) => row.state === 'Low stock').length,
      outCount: alerts.filter((row) => row.state === 'Out of stock').length,
      products: alerts,
    };
  }

  // ─── Movement history ────────────────────────────────────────────────────

  /** Movement history, newest first, with the product's running balance after each movement. */
  async movements(query: ListMovementsQuery) {
    if (query.productId) await this.productOrFail(query.productId);

    const rows = await this.movementRows(query.productId ? { productId: query.productId } : {});
    const type = query.type
      ? (Object.keys(MOVEMENT_LABELS) as InventoryTransactionType[]).find((key) => MOVEMENT_LABELS[key] === query.type)
      : undefined;

    return rows
      .filter(
        (row) =>
          (!query.batchId || row.batchId === query.batchId) &&
          (!type || row.dbType === type) &&
          (!query.from || row.date >= query.from) &&
          (!query.to || row.date <= query.to),
      )
      .slice(0, query.limit ?? DEFAULT_MOVEMENT_LIMIT)
      .map(({ dbType: _dbType, ...row }) => row);
  }

  /** Stock adjustments only (Damaged, Expired, Stock count correction, Other), newest first. */
  async adjustments(query: ListAdjustmentsQuery) {
    if (query.productId) await this.productOrFail(query.productId);

    const types = query.type ? [ADJUSTMENT_DB_TYPES[query.type]] : ADJUSTMENT_TYPES.map((label) => ADJUSTMENT_DB_TYPES[label]);
    const rows = await this.movementRows(query.productId ? { productId: query.productId } : {});

    return rows.filter((row) => types.includes(row.dbType)).map(({ dbType: _dbType, ...row }) => row);
  }

  // ─── New stock adjustment ────────────────────────────────────────────────

  /**
   * Saves one stock adjustment as a ledger movement on the batch.
   * Damaged and Expired can only remove stock; corrections and "Other" can go either way.
   * The batch is locked while saving, so two changes at once can never take it below zero.
   */
  async createAdjustment(dto: CreateAdjustmentDto, user: AuthUser) {
    const dbType = ADJUSTMENT_DB_TYPES[dto.type];
    if (REMOVE_ONLY.includes(dbType) && dto.quantity > 0) {
      throw new BadRequestException(`${dto.type} stock can only be removed, not added.`);
    }

    const batch = await this.prisma.productBatch.findUnique({
      where: { id: dto.batchId },
      select: { id: true, productId: true, batchNumber: true },
    });
    if (!batch) throw new BadRequestException('Select a valid batch.');

    const { movement, previousBalance } = await this.prisma.$transaction(async (tx) => {
      // 1. Wait for any sale being saved (Module 11), so a sale and an adjustment never take the same units.
      await tx.$executeRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtext(${SALES_LOCK}))`;
      // 2. Only one change on this batch at a time.
      await tx.$executeRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtext(${`inventory-batch:${batch.id}`}))`;
      // 3. One adjustment number at a time, so two saves never get the same ADJ- number.
      await tx.$executeRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtext('inventory-adjustment-reference'))`;

      const sum = await tx.inventoryTransaction.aggregate({ where: { batchId: batch.id }, _sum: { quantity: true } });
      const previousBalance = sum._sum.quantity ?? 0;
      if (previousBalance + dto.quantity < 0) {
        throw new BadRequestException(`This batch only has ${previousBalance} units. Stock cannot go below zero.`);
      }

      const count = await tx.inventoryTransaction.count({ where: { reference: { startsWith: 'ADJ-' } } });
      const reference = `ADJ-${String(count + 1).padStart(4, '0')}`;

      const movement = await tx.inventoryTransaction.create({
        data: {
          type: dbType,
          productId: batch.productId,
          batchId: batch.id,
          quantity: dto.quantity,
          reference,
          reason: dto.reason,
          recordedById: user.id,
        },
        include: movementInclude,
      });

      return { movement, previousBalance };
    });

    // The product's running balance after this movement.
    const productRows = await this.movementRows({ productId: batch.productId });
    const row = productRows.find((item) => item.id === movement.id)!;
    const { dbType: _dbType, ...client } = row;

    return {
      reference: movement.reference,
      previousBalance,
      newBalance: previousBalance + dto.quantity,
      movement: client,
    };
  }

  // ─── Helpers ─────────────────────────────────────────────────────────────

  /** Movements (oldest → newest) with the running product balance, returned newest first. */
  private async movementRows(where: Prisma.InventoryTransactionWhereInput) {
    const movements = await this.prisma.inventoryTransaction.findMany({
      where,
      include: movementInclude,
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });

    const running = new Map<string, number>();
    const rows = movements.map((movement) => {
      const balance = (running.get(movement.productId) ?? 0) + movement.quantity;
      running.set(movement.productId, balance);
      return this.toClient(movement, balance);
    });

    return rows.reverse();
  }

  /** The shape the frontend uses (MovementRow in data/inventory/ledger.ts), plus product name and SKU. */
  private toClient(movement: MovementRecord, balance: number) {
    return {
      id: movement.id,
      date: this.localIso(movement.createdAt),
      productId: movement.productId,
      productName: movement.product.name,
      productPack: movement.product.packSize,
      productSku: movement.product.sku,
      batchId: movement.batchId,
      batchNumber: movement.batch.batchNumber,
      type: MOVEMENT_LABELS[movement.type],
      /** Positive = stock in, negative = stock out. */
      quantity: movement.quantity,
      reference: movement.reference,
      ...(movement.reason ? { reason: movement.reason } : {}),
      ...(movement.recordedBy ? { recordedBy: movement.recordedBy.name } : {}),
      recordedById: movement.recordedById,
      /** Product balance (all batches) right after this movement. */
      balance,
      createdAt: movement.createdAt.toISOString(),
      dbType: movement.type,
    };
  }

  /** onHand / sellable / expired per product, from batch balances. Expired = expiry date before today. */
  private async productTotals(productIds: string[]) {
    const totals = new Map<string, { onHand: number; sellable: number; expired: number; batchesInStock: number }>();
    if (productIds.length === 0) return totals;

    const batches = await this.prisma.productBatch.findMany({
      where: { productId: { in: productIds } },
      select: { id: true, productId: true, expiryDate: true },
    });
    const sums = batches.length
      ? await this.prisma.inventoryTransaction.groupBy({
          by: ['batchId'],
          where: { batchId: { in: batches.map((batch) => batch.id) } },
          _sum: { quantity: true },
        })
      : [];
    const balances = new Map(sums.map((sum) => [sum.batchId, sum._sum.quantity ?? 0]));
    const today = this.localIso(new Date());

    for (const batch of batches) {
      const balance = balances.get(batch.id) ?? 0;
      const total = totals.get(batch.productId) ?? { onHand: 0, sellable: 0, expired: 0, batchesInStock: 0 };
      total.onHand += balance;
      if (batch.expiryDate.toISOString().slice(0, 10) < today) total.expired += balance;
      else total.sellable += balance;
      if (balance > 0) total.batchesInStock += 1;
      totals.set(batch.productId, total);
    }
    return totals;
  }

  /** Same rule as getStockState in the frontend, using sellable stock. */
  private stockState(sellable: number, lowStockLevel: number): StockState {
    if (sellable <= 0) return 'Out of stock';
    if (sellable <= lowStockLevel) return 'Low stock';
    return 'In stock';
  }

  private async productOrFail(productId: string) {
    const product = await this.prisma.product.findUnique({ where: { id: productId }, select: { id: true } });
    if (!product) throw new NotFoundException('Product not found.');
    return product;
  }

  /** A date as YYYY-MM-DD in the server's local time zone (the shop's time zone). */
  private localIso(date: Date) {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }
}