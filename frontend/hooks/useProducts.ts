import { useMemo } from "react";

import type { Product } from "@/data/products/products";
import { getStorefrontProducts, type StorefrontProduct } from "@/data/storefront/storefront";
import { getProductStock } from "@/data/inventory/ledger";
import { useAuthSession } from "@/hooks/useAuthSession";
import { useInventory } from "@/hooks/useInventory";
import { useLocalStore } from "@/hooks/useLocalStore";
import { orderStore, getReservedQuantity } from "@/data/orders/orders";
import { useGetBatchStockQuery } from "@/redux/services/batchesApi";
import {
  useGetProductsQuery,
  useGetPublicProductsQuery,
} from "@/redux/services/productsApi";
import type { BatchStockRow } from "@/types/batches";
import type { ApiProduct, PublicProduct } from "@/types/products";

/** Same empty list every render while loading, so screens do not re-render for nothing. */
const NO_PRODUCTS: ApiProduct[] = [];
const NO_PUBLIC_PRODUCTS: PublicProduct[] = [];
const NO_STOCK: BatchStockRow[] = [];

/**
 * Loads the products from the API.
 * Signed-in staff get every product (GET /api/products); visitors get only the
 * public ones (GET /api/public/products). Nothing is loaded until the session is known.
 * Both hooks below call this, and RTK Query sends each request only once.
 */
function useProductsQuery() {
  const { status, session } = useAuthSession();
  const isStaff = status === "signed-in" && session?.mfaEnabled === true;

  const staff = useGetProductsQuery(undefined, { skip: !isStaff });
  const visitor = useGetPublicProductsQuery(undefined, {
    skip: status === "loading" || isStaff,
  });

  return {
    isStaff,
    staffProducts: staff.data ?? NO_PRODUCTS,
    publicProducts: visitor.data ?? NO_PUBLIC_PRODUCTS,
    isLoading: status === "loading" || (isStaff ? staff.isLoading : visitor.isLoading),
  };
}

/**
 * Shared product list. Product details come from the API. Each product's `stock` is the
 * quantity in its non-expired batches:
 * - Roles with "inventory.view" get it from the stock ledger (useInventory).
 * - Other staff (Cashier, Accountant) cannot load the ledger, so they get the sellable
 *   total per product from GET /api/batches/stock, which only needs "products.view".
 * `reserved` is held by open online orders; `available` = stock − reserved.
 */
export function useProducts() {
  const { isStaff, staffProducts, publicProducts } = useProductsQuery();
  const inventory = useInventory();
  const { can } = useAuthSession();
  const needsStockTotals = isStaff && can("products.view") && !can("inventory.view");
  const stockQuery = useGetBatchStockQuery(undefined, { skip: !needsStockTotals });
  const stockTotals = needsStockTotals ? (stockQuery.data ?? NO_STOCK) : NO_STOCK;
  const orders = useLocalStore(orderStore);

  return useMemo(() => {
    const products: Product[] = isStaff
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
          lowStockLevel: 0,
          stock: 0,
          isActive: true,
          isPublished: true,
          labelVerified: true,
        }));

    const sellable = new Map(stockTotals.map((row) => [row.productId, row.sellable]));

    return products.map((product) => {
      const stock = getProductStock(inventory, product.id).sellable + (sellable.get(product.id) ?? 0);
      const reserved = getReservedQuantity(orders, product.id);
      return { ...product, stock, reserved, available: Math.max(0, stock - reserved) };
    });
  }, [isStaff, staffProducts, publicProducts, inventory, stockTotals, orders]);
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