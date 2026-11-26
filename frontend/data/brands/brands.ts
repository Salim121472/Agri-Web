export type RecordStatus = "Active" | "Inactive";

/** A company that makes products. One manufacturer can own several brands. */
export type Manufacturer = {
  id: string;
  name: string;
  country: string;
  phone?: string;
  email?: string;
  status: RecordStatus;
};

/** A product brand, owned by one manufacturer (kept as a separate record). */
export type Brand = {
  id: string;
  name: string;
  manufacturerId: string | null;
  status: RecordStatus;
};

export const initialManufacturers: Manufacturer[] = [
  { id: "manufacturer-001", name: "ABC Agro Chemicals", country: "Pakistan", phone: "042 3571 0000", email: "sales@abcagro.pk", status: "Active" },
  { id: "manufacturer-002", name: "FarmChem Industries", country: "Pakistan", phone: "021 3456 7890", status: "Active" },
  { id: "manufacturer-003", name: "Nutrimax Labs", country: "Pakistan", status: "Active" },
];

export const initialBrands: Brand[] = [
  { id: "brand-001", name: "AgroCare", manufacturerId: "manufacturer-001", status: "Active" },
  { id: "brand-002", name: "GreenField", manufacturerId: "manufacturer-001", status: "Active" },
  { id: "brand-003", name: "Nutrimax", manufacturerId: "manufacturer-003", status: "Active" },
  { id: "brand-004", name: "FarmPro", manufacturerId: "manufacturer-002", status: "Active" },
];

export type BrandStore = {
  brands: Brand[];
  manufacturers: Manufacturer[];
};

/*
 * Demo storage shared by the Brands & Manufacturers page, the product form
 * and the website. Replace with the NestJS API later.
 */
const BRAND_STORAGE_KEY = "agribusiness-demo-brands-v2";
const BRAND_EVENT = "agribusiness-brands-updated";

const initialStore: BrandStore = {
  brands: initialBrands,
  manufacturers: initialManufacturers,
};

export function getStoredBrands(): string | null {
  return localStorage.getItem(BRAND_STORAGE_KEY);
}

export function parseBrands(raw: string | null): BrandStore {
  if (!raw) return initialStore;

  try {
    const parsed = JSON.parse(raw) as BrandStore;
    return Array.isArray(parsed.brands) && Array.isArray(parsed.manufacturers)
      ? parsed
      : initialStore;
  } catch {
    return initialStore;
  }
}

export function saveBrands(store: BrandStore) {
  localStorage.setItem(BRAND_STORAGE_KEY, JSON.stringify(store));
  window.dispatchEvent(new Event(BRAND_EVENT));
}

export function subscribeBrands(callback: () => void) {
  window.addEventListener(BRAND_EVENT, callback);
  window.addEventListener("storage", callback);

  return () => {
    window.removeEventListener(BRAND_EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}

export function getBrandManufacturer(brand: Brand, manufacturers: Manufacturer[]) {
  return manufacturers.find((item) => item.id === brand.manufacturerId);
}

export function getManufacturerBrands(manufacturerId: string, brands: Brand[]) {
  return brands.filter((brand) => brand.manufacturerId === manufacturerId);
}

/** Product counts are calculated from real product records. */
export function countProductsBy(
  field: "brand" | "manufacturer",
  name: string,
  products: { brand: string; manufacturer: string }[]
) {
  return products.filter((product) => product[field] === name).length;
}