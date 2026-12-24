/**
 * Stock warning only. It is NOT the product's record status.
 * Calculated from sellable stock and the low-stock level.
 */
export type StockState = "In stock" | "Low stock" | "Out of stock";

/** Label shown in the admin product list: record status first, then stock warning. */
export type ProductListStatus = StockState | "Inactive";

export type Product = {
  id: string;
  sku: string;
  barcode: string;
  name: string;
  category: string;
  brand: string;
  manufacturer: string;
  activeIngredient: string;
  /** Target crop entered and approved by the shop (Module 5 / 21). */
  crop: string;
  /** Target pest, weed or disease entered and approved by the shop. */
  problem: string;
  pack: string;
  unit: string;
  costPrice: number;
  price: number;
  lowStockLevel: number;
  /**
   * Sellable stock: total of non-expired batches only.
   * Expiry belongs to batches, not to the product. Calculated from the stock ledger (Modules 6–7).
   */
  stock: number;
  /** Record status. Inactive products stay in history but are hidden from POS and the website. */
  isActive: boolean;
  /** Website visibility requested by staff. */
  isPublished: boolean;
  /**
   * Active ingredient, target crop/pest and usage text were checked against the
   * approved manufacturer label. Unverified products are never shown publicly.
   */
  labelVerified: boolean;
  /** Shown in the homepage "Featured products" section (only when published). */
  isFeatured?: boolean;
  description?: string;
  /** First image, shown on the website. */
  imageUrl?: string;
  /** Every image in display order, as saved by the API (see getImageUrl in data/files/files.ts). */
  images?: string[];
};

export const productUnits = ["Bottle", "Bag", "Pack", "Box", "Can", "Piece"];

export const stockStates: StockState[] = ["In stock", "Low stock", "Out of stock"];

export function getStockState(product: Product): StockState {
  if (product.stock <= 0) return "Out of stock";
  if (product.stock <= product.lowStockLevel) return "Low stock";
  return "In stock";
}

/** Can be sold in POS or ordered online: active record with sellable (non-expired) stock. */
export function isSellable(product: Product): boolean {
  return product.isActive && product.stock > 0;
}

/** Can be shown on the public website: active, published and label-verified. */
export function isPubliclyVisible(product: Product): boolean {
  return product.isActive && product.isPublished && product.labelVerified;
}

export type WebsiteStatus = "Published" | "Hidden" | "Needs label check";

/** What staff see in the Website column. */
export function getWebsiteStatus(product: Product): WebsiteStatus {
  if (!product.isActive || !product.isPublished) return "Hidden";
  return product.labelVerified ? "Published" : "Needs label check";
}

export function getProductListStatus(product: Product): ProductListStatus {
  return product.isActive ? getStockState(product) : "Inactive";
}

/** Badge tone for the list status (matches StatusBadge tones). */
export function getProductStatusTone(status: ProductListStatus) {
  if (status === "In stock") return "success" as const;
  if (status === "Low stock") return "warning" as const;
  if (status === "Out of stock") return "danger" as const;
  return "neutral" as const;
}

export const formatPrice = (price: number) =>
  `Rs. ${price.toLocaleString("en-PK")}`;