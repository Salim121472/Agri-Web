import { useMemo } from "react";

import {
  getStorefrontProducts,
  LOW_STOCK_LABELS,
  MAX_ORDER_QUANTITY,
  type StorefrontProduct,
} from "@/data/storefront/storefront";
import { getImageUrl } from "@/data/files/files";
import { getProductStock } from "@/data/inventory/ledger";
import { useAuthSession } from "@/hooks/useAuthSession";
import { useInventory } from "@/hooks/useInventory";
import { useGetBatchStockQuery } from "@/redux/services/batchesApi";
import { useGetReservedStockQuery } from "@/redux/services/ordersApi";
import {
  useGetProductsQuery,
  useGetPublicProductsQuery,
} from "@/redux/services/productsApi";
import { useGetPublicStockQuery } from "@/redux/services/storefrontApi";
import type { BatchStockRow } from "@/types/batches";
import type { ReservedStockRow } from "@/types/orders";
import type { ApiProduct, PublicProduct } from "@/types/products";
import type { PublicStockRow } from "@/types/storefront";

/** Same empty list every render while loading, so screens do not re-render for nothing. */
const NO_PRODUCTS: ApiProduct[] = [];
const NO_PUBLIC_PRODUCTS: PublicProduct[] = [];
const NO_STOCK: BatchStockRow[] = [];
const NO_PUBLIC_STOCK: PublicStockRow[] = [];
const NO_RESERVED: ReservedStockRow[] = [];

/** A visitor's stock, and the reserved units for staff, are loaded again when older than this (seconds). */
const PUBLIC_STOCK_MAX_AGE = 60;

/**
 * Loads the products from the API.
 * Signed-in staff get every product (GET /api/products); visitors get only the
 * public ones (GET /api/public/products) with their stock text (GET /api/public/storefront/stock).
 * Nothing is loaded until the session is known.
 * Both hooks below call this, and RTK Query sends each request only once.
 */
function useProductsQuery() {
  const { status, session } = useAuthSession();
  const isStaff = status === "signed-in" && session?.mfaEnabled === true;

  const staff = useGetProductsQuery(undefined, { skip: !isStaff });
  const visitor = useGetPublicProductsQuery(undefined, {
    skip: status === "loading" || isStaff,
  });
  const visitorStock = useGetPublicStockQuery(undefined, {
    skip: status === "loading" || isStaff,
    refetchOnMountOrArgChange: PUBLIC_STOCK_MAX_AGE,
  });

  return {
    isStaff,
    staffProducts: staff.data ?? NO_PRODUCTS,
    // Shown together with their stock, so a product never appears as "Out of stock" for a moment.
    publicProducts: visitorStock.isLoading ? NO_PUBLIC_PRODUCTS : (visitor.data ?? NO_PUBLIC_PRODUCTS),
    publicStock: visitorStock.data ?? NO_PUBLIC_STOCK,
    isLoading: status === "loading" || (isStaff ? staff.isLoading : visitor.isLoading || visitorStock.isLoading),
  };
}

/**
 * Stock fields of a product for a visitor. The API sends the text to show and, only when the
 * shop allows it, the real quantity. Without a quantity, MAX_ORDER_QUANTITY limits the cart.
 */
export function toVisitorStock(row: PublicStockRow | undefined) {
  if (!row) return { stock: 0, lowStockLevel: 0, stockLabel: "Ask for availability" };

  const stock = row.available ? (row.quantity ?? MAX_ORDER_QUANTITY) : 0;
  return { stock, lowStockLevel: LOW_STOCK_LABELS.includes(row.label) ? stock : 0, stockLabel: row.label };
}

/**
 * Shared product list. Product details come from the API. Each product's `stock` is the
 * quantity in its non-expired batches:
 * - Roles with "inventory.view" get it from the stock ledger (useInventory).
 * - Other staff (Cashier, Accountant) cannot load the ledger, so they get the sellable
 *   total per product from GET /api/batches/stock, which only needs "products.view".
 * - Website visitors get "in stock or not" from GET /api/public/storefront/stock.
 * `reserved` is held by open online orders (GET /api/orders/reserved-stock); `available` = stock − reserved.
 * For visitors the API has already taken the reserved units off the stock.
 */
export function useProducts() {
  const { isStaff, staffProducts, publicProducts, publicStock } = useProductsQuery();
  const inventory = useInventory();
  const { can } = useAuthSession();
  const needsStockTotals = isStaff && can("products.view") && !can("inventory.view");
  const stockQuery = useGetBatchStockQuery(undefined, { skip: !needsStockTotals });
  const stockTotals = needsStockTotals ? (stockQuery.data ?? NO_STOCK) : NO_STOCK;
  const needsReserved = isStaff && can("products.view");
  const reservedQuery = useGetReservedStockQuery(undefined, {
    skip: !needsReserved,
    refetchOnMountOrArgChange: PUBLIC_STOCK_MAX_AGE,
  });
  const reservedRows = needsReserved ? (reservedQuery.data ?? NO_RESERVED) : NO_RESERVED;

  return useMemo(() => {
    const visitorStock = new Map(publicStock.map((row) => [row.productId, row]));
    const products: StorefrontProduct[] = isStaff
      ? staffProducts.map((product) => ({
          ...product,
          // Roles without "products.cost" do not receive the cost price.
          costPrice: product.costPrice ?? 0,
        }))
      : // Public products are always active, published and label-verified.
        publicProducts.map((product) => ({
          ...product,
          barcode: "",
          costPrice: 0,
          ...toVisitorStock(visitorStock.get(product.id)),
          isActive: true,
          isPublished: true,
          labelVerified: true,
        }));

    const reservedUnits = new Map(reservedRows.map((row) => [row.productId, row.reserved]));
    const sellable = new Map(stockTotals.map((row) => [row.productId, row.sellable]));

    return products.map((product) => {
      const stock = isStaff
        ? getProductStock(inventory, product.id).sellable + (sellable.get(product.id) ?? 0)
        : product.stock;
      const reserved = reservedUnits.get(product.id) ?? 0;
      return {
        ...product,
        imageUrl: getImageUrl(product.imageUrl),
        stock,
        reserved,
        available: Math.max(0, stock - reserved),
      };
    });
  }, [isStaff, staffProducts, publicProducts, publicStock, inventory, stockTotals, reservedRows]);
}

/** True until the product list has arrived (so screens do not show "Product not found" too early). */
export function useProductsLoading() {
  return useProductsQuery().isLoading;
}

/**
 * Only products allowed on the public website. Here `stock` is what
 * customers can still order (sellable minus stock reserved by other orders).
 */
export function useStorefrontProducts() {
  const products = useProducts();
  return useMemo(
    () => getStorefrontProducts(products).map((product): StorefrontProduct => ({ ...product, stock: product.available })),
    [products]
  );
}