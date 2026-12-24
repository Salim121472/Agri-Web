import { Injectable, NotFoundException } from '@nestjs/common';

import { CategoriesService } from '../categories/categories.service';
import type { AuthUser } from '../common/auth-user';
import type { StockState } from '../inventory/dto/inventory.dto';
import { InventoryService } from '../inventory/inventory.service';
import { reservedUnits, withoutReserved } from '../orders/stock-reservation';
import { PrismaService } from '../prisma/prisma.service';
import { ProductsService } from '../products/products.service';
import { SettingsService } from '../settings/settings.service';
import { toPublicStock } from '../storefront/public-stock';
import type { PublicSearchQuery, StaffSearchQuery } from './dto/search.dto';
import { matchesFilters, searchRank, splitList, type SearchableProduct } from './search-match';

const DEFAULT_LIMIT = 24;

type CategoryOption = { id: string; name: string; parentId: string | null };
type StockRow = Awaited<ReturnType<InventoryService['stock']>>[number];

/**
 * Module 21 — Search & Filtering.
 *
 * - Reads only, through the services of the other modules. So which products are public, who may
 *   see cost prices, and how stock is counted are still decided in one place each.
 * - Customers search public products only. They never receive barcodes, cost prices or (unless the
 *   Owner allows it in Settings) stock quantities.
 * - Staff search every product, also by barcode, and can look up one scanned code.
 * - Crop, problem and ingredient filters use only what the shop entered on the product form.
 */
@Injectable()
export class SearchService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly products: ProductsService,
    private readonly categories: CategoriesService,
    private readonly inventory: InventoryService,
    private readonly settings: SettingsService,
  ) {}

  // ─── Customers ───────────────────────────────────────────────────────────

  async searchPublic(query: PublicSearchQuery) {
    const [products, categories, stock, display] = await Promise.all([
      this.products.listPublic({}),
      this.categories.listPublic(),
      this.availableByProduct(),
      this.settings.publicStockDisplay(),
    ]);

    // For customers a product that is running low is simply in stock.
    const stateOf = (id: string) => ((stock.get(id)?.sellable ?? 0) > 0 ? 'In stock' : 'Out of stock');
    const { items, ...page } = this.search(products, categories, stateOf, query);
    return {
      ...page,
      items: items.map((product) => {
        const row = stock.get(product.id);
        return { ...product, stock: toPublicStock(row?.sellable ?? 0, row?.state ?? 'Out of stock', display) };
      }),
    };
  }

  /** Choices for the filter lists of the shop page. */
  async publicFilters() {
    const [products, categories] = await Promise.all([this.products.listPublic({}), this.categories.listPublic()]);
    return this.filterChoices(products, categories);
  }

  // ─── Staff ───────────────────────────────────────────────────────────────

  async searchStaff(query: StaffSearchQuery, user: AuthUser) {
    const [products, categories, stock] = await Promise.all([
      this.products.list({ isActive: query.isActive }, user),
      this.categories.list(),
      this.stockByProduct(),
    ]);

    const stateOf = (id: string) => stock.get(id)?.state ?? 'Out of stock';
    const { items, ...page } = this.search(products, categories, stateOf, query);
    return { ...page, items: items.map((product) => this.withStock(product, stock.get(product.id))) };
  }

  async staffFilters(user: AuthUser) {
    const [products, categories] = await Promise.all([this.products.list({}, user), this.categories.list()]);
    return this.filterChoices(products, categories);
  }

  /** The one active product with exactly this barcode or SKU, for the scanner at the POS. */
  async scan(code: string, user: AuthUser) {
    const wanted = code.toLowerCase();
    const products = await this.products.list({ isActive: true }, user);
    const product =
      products.find((item) => item.barcode.toLowerCase() === wanted) ??
      products.find((item) => item.sku.toLowerCase() === wanted);
    if (!product) throw new NotFoundException(`No active product with barcode or SKU "${code}".`);

    const [row] = await this.inventory.stock({ productId: product.id });
    return this.withStock(product, row);
  }

  // ─── Helpers ─────────────────────────────────────────────────────────────

  /** Filters, puts the best matches first and cuts out one page. The lists arrive sorted by name. */
  private search<T extends SearchableProduct & { id: string; categoryId: string }>(
    products: T[],
    categories: CategoryOption[],
    stateOf: (productId: string) => StockState,
    query: StaffSearchQuery,
  ) {
    const categoryIds = query.category ? this.categoryFamily(query.category, categories) : null;
    const matches = products
      .filter(
        (product) =>
          (!categoryIds || categoryIds.has(product.categoryId)) && matchesFilters(product, stateOf(product.id), query),
      )
      .sort((a, b) => searchRank(a, query.q) - searchRank(b, query.q));

    const page = query.page ?? 1;
    const limit = query.limit ?? DEFAULT_LIMIT;
    return {
      /** Products that match, on all pages. */
      total: matches.length,
      page,
      limit,
      totalPages: Math.ceil(matches.length / limit),
      items: matches.slice((page - 1) * limit, page * limit),
    };
  }

  /** A category and its subcategories. An unknown name finds nothing. */
  private categoryFamily(name: string, categories: CategoryOption[]) {
    const category = categories.find((item) => item.name.toLowerCase() === name.toLowerCase());
    return new Set(categories.filter((item) => category && (item.id === category.id || item.parentId === category.id)).map((item) => item.id));
  }

  /** Every value that at least one product has. An empty list means the shop has not entered that information. */
  private filterChoices(products: SearchableProduct[], categories: CategoryOption[]) {
    const choices = (values: string[]) => {
      // "Cotton" and "cotton" are one choice, spelled as on the first product (reversed: the first one is set last).
      const unique = new Map(values.filter(Boolean).reverse().map((value) => [value.toLowerCase(), value]));
      return [...unique.values()].sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
    };
    const names = new Map(categories.map((category) => [category.id, category.name]));

    return {
      /** In menu order: each category followed by its subcategories ("Fertilizers › Foliar Fertilizers"). */
      categories: categories.map(({ name, parentId }) => ({
        name,
        label: parentId ? `${names.get(parentId)} › ${name}` : name,
      })),
      brands: choices(products.map((product) => product.brand)),
      manufacturers: choices(products.map((product) => product.manufacturer)),
      crops: choices(products.flatMap((product) => splitList(product.crop))),
      problems: choices(products.flatMap((product) => splitList(product.problem))),
      activeIngredients: choices(products.map((product) => product.activeIngredient)),
      packs: choices(products.map((product) => product.pack)),
    };
  }

  private async stockByProduct() {
    const rows = await this.inventory.stock({});
    return new Map(rows.map((row) => [row.productId, row]));
  }

  /** What customers can still order: stock without the units reserved for open online orders (Module 22). */
  private async availableByProduct() {
    const [rows, reserved] = await Promise.all([this.inventory.stock({}), reservedUnits(this.prisma)]);
    return new Map(withoutReserved(rows, reserved).map((row) => [row.productId, row]));
  }

  /** Units that can be sold now (batches that are not expired), and "In stock", "Low stock" or "Out of stock". */
  private withStock<T extends object>(product: T, row: StockRow | undefined) {
    return { ...product, stock: row?.sellable ?? 0, stockState: row?.state ?? 'Out of stock' };
  }
}