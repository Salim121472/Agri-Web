import { useMemo, useSyncExternalStore } from "react";

import {
  getStoredProducts,
  parseProducts,
  subscribeProducts,
} from "@/data/products/products";
import { getStorefrontProducts, type StorefrontProduct } from "@/data/storefront/storefront";
import { getProductStock } from "@/data/inventory/ledger";
import { useInventory } from "@/hooks/useInventory";
import { useLocalStore } from "@/hooks/useLocalStore";
import { orderStore, getReservedQuantity } from "@/data/orders/orders";

/**
 * Shared product list. Each product's `stock` is calculated live from the
 * stock ledger: the quantity in non-expired batches (what can be sold).
 * `reserved` is held by open online orders; `available` = stock − reserved.
 */
export function useProducts() {
  const raw = useSyncExternalStore(
    subscribeProducts,
    getStoredProducts,
    () => null
  );
  const inventory = useInventory();
  const orders = useLocalStore(orderStore);

  return useMemo(
    () =>
      parseProducts(raw).map((product) => {
        const stock = getProductStock(inventory, product.id).sellable;
        const reserved = getReservedQuantity(orders, product.id);
        return { ...product, stock, reserved, available: Math.max(0, stock - reserved) };
      }),
    [raw, inventory, orders]
  );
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