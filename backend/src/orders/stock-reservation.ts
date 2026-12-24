import type { Prisma } from '../generated/prisma/client';
import type { OnlineOrderStatus } from '../generated/prisma/enums';
import type { StockState } from '../inventory/dto/inventory.dto';

/*
 * Module 22 — stock reserved for online orders, in one place for orders, the POS (Module 11),
 * the public website (Module 20) and search (Module 21).
 *
 * An open order reserves its units: they are still in the shop (the stock ledger does not
 * change), but nobody else can buy them. Cancelling the order frees them at once.
 * What can still be sold = units in batches that are not expired − reserved units.
 */

/** Orders in these statuses reserve stock (same list as openOrderStatuses in the frontend). */
export const OPEN_ORDER_STATUSES: OnlineOrderStatus[] = [
  'PENDING',
  'CONFIRMED',
  'PREPARING',
  'READY_FOR_PICKUP',
  'SHIPPED',
];

type Db = Pick<Prisma.TransactionClient, 'onlineOrderItem'>;

/** Reserved units per product id. Products without reserved units are not in the map. */
export async function reservedUnits(db: Db, productIds?: string[]) {
  const rows = await db.onlineOrderItem.groupBy({
    by: ['productId'],
    where: {
      order: { status: { in: OPEN_ORDER_STATUSES } },
      ...(productIds ? { productId: { in: productIds } } : {}),
    },
    _sum: { quantity: true },
  });
  return new Map(rows.map((row) => [row.productId, row._sum.quantity ?? 0]));
}

/** The same stock rows with only the units that can still be sold. */
export function withoutReserved<T extends { productId: string; sellable: number; lowStockLevel: number }>(
  rows: T[],
  reserved: Map<string, number>,
) {
  return rows.map((row) => {
    const sellable = Math.max(0, row.sellable - (reserved.get(row.productId) ?? 0));
    const state: StockState =
      sellable === 0 ? 'Out of stock' : sellable <= row.lowStockLevel ? 'Low stock' : 'In stock';
    return { ...row, sellable, state };
  });
}