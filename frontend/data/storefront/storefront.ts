import {
  initialProducts,
  isSellable,
  isPubliclyVisible,
  type Product,
} from "@/data/products/products";

export type StorefrontProduct = Product & {
  targetUse?: string;
  safetyInstructions?: string;
};

export type CartItem = {
  productId: string;
  name: string;
  price: number;
  quantity: number;
};

export const CART_STORAGE_KEY =
  "agribusiness-storefront-cart-v1";

/** Products that may appear on the public website (active, published, label-verified). */
export function getStorefrontProducts<T extends Product>(products: T[]): T[] {
  return products.filter(isPubliclyVisible);
}

/*
 * Store name, address, phone, WhatsApp and hours come from Business Settings
 * (useBusinessSettings), so the Owner can change them without code changes.
 */

/*
 * Featured products are ticked by staff on the product form ("Featured on homepage").
 * Popular and new arrivals are calculated (see StorefrontHome).
 */

/** Used only before anything is flagged / sold / received (e.g. older saved data). */
export const fallbackFeaturedIds = ["1", "4", "6"];
export const fallbackPopularIds = ["1", "2", "3", "4"];
export const fallbackNewArrivalIds = ["6", "3", "2"];

/** Catalog availability. `stock` on storefront products already excludes stock reserved by open orders. */
export function isProductAvailable(product: Product): boolean {
  return isSellable(product);
}

/** A product with no stock stays visible (shown as "Out of stock"); hidden/inactive products do not. */
export function isCatalogVisible(product: Product): boolean {
  return isPubliclyVisible(product);
}

/** Server-side lookup of the demo catalog (used for page titles only). */
export function getStorefrontProduct(id: string) {
  return getStorefrontProducts(initialProducts).find(
    (product) => product.id === id
  );
}

export function getProductName(product: Product) {
  return `${product.name} ${product.pack}`;
}

export function formatStorefrontPrice(amount: number) {
  return `Rs. ${amount.toLocaleString("en-PK")}`;
}

export function loadCart(): CartItem[] {
  if (typeof window === "undefined") return [];

  try {
    const stored = localStorage.getItem(CART_STORAGE_KEY);
    if (!stored) return [];

    const parsed: unknown = JSON.parse(stored);

    if (!Array.isArray(parsed)) return [];

    return parsed.filter(
      (item): item is CartItem =>
        typeof item.productId === "string" &&
        typeof item.name === "string" &&
        typeof item.price === "number" &&
        Number.isFinite(item.price) &&
        item.price >= 0 &&
        Number.isSafeInteger(item.quantity) &&
        item.quantity > 0
    );
  } catch {
    return [];
  }
}

export function saveCart(items: CartItem[]) {
  localStorage.setItem(
    CART_STORAGE_KEY,
    JSON.stringify(items)
  );

  window.dispatchEvent(
    new Event("agribusiness-cart-updated")
  );
}