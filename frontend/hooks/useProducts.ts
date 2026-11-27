import { useMemo } from "react";

import type { Product } from "@/data/products/products";
import { getStorefrontProducts, type StorefrontProduct } from "@/data/storefront/storefront";
import { getProductStock } from "@/data/inventory/ledger";
import { useAuthSession } from "@/hooks/useAuthSession";
import { useInventory } from "@/hooks/useInventory";
import { useLocalStore } from "@/hooks/useLocalStore";
import { orderStore, getReservedQuantity } from "@/data/orders/orders";
import {
  useGetProductsQuery,
  useGetPublicProductsQuery,
} from "@/redux/services/productsApi";
import type { ApiProduct, PublicProduct } from "@/types/products";

/** Same empty list every render while loading, so screens do not re-render for nothing. */
const NO_PRODUCTS: ApiProduct[] = [];
const NO_PUBLIC_PRODUCTS: PublicProduct[] = [];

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
 * Shared product list. Product details come from the API; each product's `stock`
 * is still calculated from the stock ledger in the browser (the quantity in
 * non-expired batches) until Modules 6–7 are connected.
 * `reserved` is held by open online orders; `available` = stock − reserved.
 */
export function useProducts() {
  const { isStaff, staffProducts, publicProducts } = useProductsQuery();
  const inventory = useInventory();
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

    return products.map((product) => {
      const stock = getProductStock(inventory, product.id).sellable;
      const reserved = getReservedQuantity(orders, product.id);
      return { ...product, stock, reserved, available: Math.max(0, stock - reserved) };
    });
  }, [isStaff, staffProducts, publicProducts, inventory, orders]);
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