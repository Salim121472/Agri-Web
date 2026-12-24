import type { StockState } from '../inventory/dto/inventory.dto';
import type { StaffSearchQuery } from './dto/search.dto';

/*
 * Module 21 — the search rules, in one place for customers and staff.
 * They only compare text that the shop entered on the product form. Nothing is guessed:
 * a product without a target crop is never shown under a crop.
 */

/** The product fields that are searched. Customers' products have no barcode, so it cannot be found by them. */
export type SearchableProduct = {
  name: string;
  sku: string;
  barcode?: string;
  category: string;
  brand: string;
  manufacturer: string;
  activeIngredient: string;
  crop: string;
  problem: string;
  pack: string;
};

type Filters = Pick<
  StaffSearchQuery,
  'q' | 'brand' | 'manufacturer' | 'crop' | 'problem' | 'activeIngredient' | 'pack' | 'availability'
>;

const lower = (value: string) => value.toLowerCase();

/** "Cotton, Wheat" → ["Cotton", "Wheat"] */
export const splitList = (value: string) =>
  value
    .split(/[,;]/)
    .map((part) => part.trim())
    .filter(Boolean);

/** An empty filter matches everything; otherwise the whole value must be the same (capitals do not matter). */
const isSame = (value: string, wanted?: string) => !wanted || lower(value) === lower(wanted);

/** Same as isSame, or one of the values in a list such as "Cotton, Wheat". */
const isInList = (value: string, wanted?: string) =>
  isSame(value, wanted) || splitList(value).some((part) => isSame(part, wanted));

export function matchesFilters(product: SearchableProduct, state: StockState, filters: Filters) {
  return (
    matchesText(product, filters.q) &&
    isSame(product.brand, filters.brand) &&
    isSame(product.manufacturer, filters.manufacturer) &&
    isInList(product.crop, filters.crop) &&
    isInList(product.problem, filters.problem) &&
    lower(product.activeIngredient).includes(lower(filters.activeIngredient ?? '')) &&
    isSame(product.pack, filters.pack) &&
    (!filters.availability || state === filters.availability)
  );
}

/** Every word of the search must be somewhere in the product. */
function matchesText(product: SearchableProduct, search?: string) {
  if (!search) return true;
  const text = lower(
    [
      product.name,
      product.pack,
      product.sku,
      product.barcode,
      product.brand,
      product.manufacturer,
      product.category,
      product.crop,
      product.problem,
      product.activeIngredient,
    ]
      .filter(Boolean)
      .join(' '),
  );
  return lower(search)
    .split(/\s+/)
    .every((word) => text.includes(word));
}

/** Best matches first: exact SKU or barcode, then names that start with the search, then the rest. */
export function searchRank(product: SearchableProduct, search?: string) {
  if (!search) return 0;
  const wanted = lower(search);
  if (lower(product.sku) === wanted || lower(product.barcode ?? '') === wanted) return 0;
  return lower(product.name).startsWith(wanted) ? 1 : 2;
}