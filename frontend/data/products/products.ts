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
   * Expiry belongs to batches, not to the product. Calculated by the backend in production.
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
  imageUrl?: string;
};

export const initialProducts: Product[] = [
  {
    id: "1", sku: "AGR-1001", barcode: "89640001234", name: "Crop Shield",
    category: "Sucking Pest Control", brand: "AgroCare", manufacturer: "ABC Agro Chemicals",
    activeIngredient: "Imidacloprid", crop: "Cotton", problem: "Whitefly",
    pack: "500 ml", unit: "Bottle", costPrice: 1100, price: 1350,
    lowStockLevel: 20, stock: 129, isActive: true, isPublished: true, labelVerified: true, isFeatured: true,
  },
  {
    id: "2", sku: "AGR-1002", barcode: "89640001235", name: "Green Max",
    category: "Herbicides", brand: "GreenField", manufacturer: "ABC Agro Chemicals",
    activeIngredient: "Glyphosate", crop: "Wheat", problem: "Broadleaf weeds",
    pack: "1 L", unit: "Bottle", costPrice: 1650, price: 2100,
    lowStockLevel: 50, stock: 44, isActive: true, isPublished: true, labelVerified: true,
  },
  {
    id: "3", sku: "AGR-1003", barcode: "89640001237", name: "Fungi Stop",
    category: "Fungicides", brand: "FarmPro", manufacturer: "FarmChem Industries",
    activeIngredient: "Mancozeb", crop: "Potato", problem: "Late blight",
    pack: "250 ml", unit: "Bottle", costPrice: 800, price: 980,
    lowStockLevel: 15, stock: 12, isActive: true, isPublished: true, labelVerified: true,
  },
  {
    id: "4", sku: "AGR-1004", barcode: "89640001236", name: "NPK Gold",
    category: "Foliar Fertilizers", brand: "FarmPro", manufacturer: "FarmChem Industries",
    activeIngredient: "NPK 20-20-20", crop: "Rice", problem: "Nutrient deficiency",
    pack: "10 kg", unit: "Bag", costPrice: 3800, price: 4600,
    lowStockLevel: 10, stock: 85, isActive: true, isPublished: true, labelVerified: true, isFeatured: true,
  },
  {
    id: "5", sku: "AGR-1005", barcode: "89640001238", name: "Micro Zinc",
    category: "Micronutrients", brand: "Nutrimax", manufacturer: "Nutrimax Labs",
    activeIngredient: "Zinc sulphate", crop: "Maize", problem: "Zinc deficiency",
    pack: "1 kg", unit: "Pack", costPrice: 900, price: 1150,
    lowStockLevel: 10, stock: 0, isActive: true, isPublished: true, labelVerified: true,
  },
  {
    id: "6", sku: "AGR-1006", barcode: "89640001239", name: "Plant Booster",
    category: "Plant Growth Regulators", brand: "AgroCare", manufacturer: "ABC Agro Chemicals",
    activeIngredient: "Gibberellic acid", crop: "Vegetables", problem: "Poor growth",
    pack: "100 ml", unit: "Bottle", costPrice: 1400, price: 1750,
    lowStockLevel: 10, stock: 36, isActive: true, isPublished: true, labelVerified: true, isFeatured: true,
  },
];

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

/*
 * Demo product storage. localStorage is used so the admin Products pages,
 * categories, brands and the public website all read the same products.
 * Replace with the NestJS products API later.
 */
const PRODUCT_STORAGE_KEY = "agribusiness-demo-products-v1";
const PRODUCT_EVENT = "agribusiness-products-updated";

export function getStoredProducts(): string | null {
  return localStorage.getItem(PRODUCT_STORAGE_KEY);
}

export function parseProducts(raw: string | null): Product[] {
  if (!raw) return initialProducts;

  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as Product[]) : initialProducts;
  } catch {
    return initialProducts;
  }
}

export function loadProducts(): Product[] {
  if (typeof window === "undefined") return initialProducts;
  return parseProducts(getStoredProducts());
}

export function saveProducts(products: Product[]) {
  localStorage.setItem(PRODUCT_STORAGE_KEY, JSON.stringify(products));
  window.dispatchEvent(new Event(PRODUCT_EVENT));
}

export function subscribeProducts(callback: () => void) {
  window.addEventListener(PRODUCT_EVENT, callback);
  window.addEventListener("storage", callback);

  return () => {
    window.removeEventListener(PRODUCT_EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}

export function getProduct(id: string) {
  return loadProducts().find((product) => product.id === id);
}

export const formatPrice = (price: number) =>
  `Rs. ${price.toLocaleString("en-PK")}`;