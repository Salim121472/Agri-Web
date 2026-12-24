import { Injectable } from '@nestjs/common';

import { InventoryService } from '../inventory/inventory.service';
import { reservedUnits, withoutReserved } from '../orders/stock-reservation';
import { dateFromIso, todayIso } from '../payments/payments.dates';
import { PrismaService } from '../prisma/prisma.service';
import { ProductsService } from '../products/products.service';
import { SettingsService } from '../settings/settings.service';
import type { PublicStockQuery } from './dto/storefront.dto';
import { toPublicStock } from './public-stock';

const FEATURED_LIMIT = 8;
const FEATURED_FALLBACK = 3;
const SECTION_LIMIT = 4;
/** "Popular" looks at the sales of the last 30 days. */
const POPULAR_DAYS = 30;

/**
 * Module 20 — Public Website & Product Catalog.
 *
 * Products, categories, brands and manufacturers already have public routes (Modules 3–5).
 * This adds what the website still needs: stock for visitors and the homepage sections.
 *
 * - Which products are public is decided in one place only: ProductsService.listPublic().
 * - Stock is the same figure as Inventory (Module 7): units in batches that are not expired,
 *   minus the units reserved for open online orders (Module 22).
 * - How stock is shown (status, approximate or exact) is the Owner's choice in Settings (Module 24).
 * - Sales numbers, costs, batches and (unless allowed) quantities are never sent.
 */
@Injectable()
export class StorefrontService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly products: ProductsService,
    private readonly inventory: InventoryService,
    private readonly settings: SettingsService,
  ) {}

  /** Stock of every public product, or of one. A hidden product answers "not found", like its page. */
  async stock(query: PublicStockQuery) {
    const publicIds = query.productId
      ? new Set([(await this.products.publicDetails(query.productId)).id])
      : new Set((await this.products.listPublic({})).map((product) => product.id));

    const [rows, reserved, display] = await Promise.all([
      this.inventory.stock({ productId: query.productId }),
      reservedUnits(this.prisma),
      this.settings.publicStockDisplay(),
    ]);
    return withoutReserved(rows, reserved)
      .filter((row) => publicIds.has(row.productId))
      .map((row) => ({
        productId: row.productId,
        ...toPublicStock(row.sellable, row.state, display),
      }));
  }

  /**
   * Homepage sections, as product ids in display order (the products themselves come from
   * GET /api/public/products). Until something is featured, sold or received, a section
   * shows the first catalog products, so the homepage is never empty.
   */
  async sections() {
    const products = await this.products.listPublic({});
    const ids = products.map((product) => product.id);
    const featured = products.filter((product) => product.isFeatured).map((product) => product.id);
    const [popular, newArrivals] = await Promise.all([this.bestSellers(ids), this.newestStock(ids)]);

    return {
      /** Ticked "Featured on homepage" on the product form. */
      featured: featured.length > 0 ? featured.slice(0, FEATURED_LIMIT) : ids.slice(0, FEATURED_FALLBACK),
      /** Best sellers first, filled up with other catalog products. */
      popular: [...new Set([...popular, ...ids])].slice(0, SECTION_LIMIT),
      newArrivals: newArrivals.length > 0 ? newArrivals : ids.slice(0, SECTION_LIMIT),
    };
  }

  /** Most units sold in completed sales of the last 30 days. */
  private async bestSellers(productIds: string[]) {
    const since = dateFromIso(todayIso());
    since.setUTCDate(since.getUTCDate() - POPULAR_DAYS);

    const rows = await this.prisma.saleItem.groupBy({
      by: ['productId'],
      where: { productId: { in: productIds }, sale: { status: 'COMPLETED', saleDate: { gte: since } } },
      _sum: { quantity: true },
      orderBy: [{ _sum: { quantity: 'desc' } }, { productId: 'asc' }],
      take: SECTION_LIMIT,
    });
    return rows.map((row) => row.productId);
  }

  /** Products whose stock came in last. Expired and sold-out batches do not count. */
  private async newestStock(productIds: string[]) {
    const batches = await this.prisma.productBatch.findMany({
      where: { productId: { in: productIds }, expiryDate: { gte: dateFromIso(todayIso()) } },
      select: { id: true, productId: true },
      orderBy: [{ receivedDate: 'desc' }, { createdAt: 'desc' }],
    });
    const balances = await this.prisma.inventoryTransaction.groupBy({
      by: ['batchId'],
      where: { batchId: { in: batches.map((batch) => batch.id) } },
      _sum: { quantity: true },
    });
    const inStock = new Set(balances.filter((row) => (row._sum.quantity ?? 0) > 0).map((row) => row.batchId));

    const ids = batches.filter((batch) => inStock.has(batch.id)).map((batch) => batch.productId);
    return [...new Set(ids)].slice(0, SECTION_LIMIT);
  }
}