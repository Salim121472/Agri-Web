/*
 * Brand and manufacturer types and helpers (Module 4).
 * The records come from the NestJS API (redux/services/brandsApi.ts).
 */

export type RecordStatus = "Active" | "Inactive";

/** A company that makes products. One manufacturer can own several brands. */
export type Manufacturer = {
  id: string;
  name: string;
  country: string;
  phone?: string;
  email?: string;
  status: RecordStatus;
  /** Number of brands this manufacturer owns (staff list only). */
  brandCount?: number;
};

/** A product brand, owned by one manufacturer (kept as a separate record). */
export type Brand = {
  id: string;
  name: string;
  manufacturerId: string | null;
  /** The owner's name, sent by the API with every brand. */
  manufacturerName?: string;
  status: RecordStatus;
};

export type BrandStore = {
  brands: Brand[];
  manufacturers: Manufacturer[];
};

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