import type { StockState } from '../inventory/dto/inventory.dto';

/**
 * Module 20 — how much customers may know about stock (business preference).
 * Same values and texts as the frontend (data/settings/businessSettings.ts):
 * - status:      In stock / Low stock / Out of stock
 * - approximate: "10+ available"
 * - exact:       "37 available"
 */
export type PublicStockDisplay = 'exact' | 'approximate' | 'status';

/** Used until the Owner's choice is saved in the database (Module 24, Settings). */
export const DEFAULT_STOCK_DISPLAY: PublicStockDisplay = 'status';

/**
 * What the website gets for one product. The real quantity leaves the server only with
 * "exact", so nobody can read the shop's stock numbers from the browser.
 */
export function toPublicStock(sellable: number, state: StockState, display: PublicStockDisplay) {
  return {
    /** Can be ordered: there is stock that is not expired. */
    available: sellable > 0,
    label: stockLabel(sellable, state, display),
    quantity: display === 'exact' ? Math.max(0, sellable) : null,
  };
}

function stockLabel(sellable: number, state: StockState, display: PublicStockDisplay) {
  if (sellable <= 0) return 'Out of stock';
  if (display === 'exact') return `${sellable} available`;
  if (display === 'approximate') {
    if (state === 'Low stock') return 'Only a few left';
    return sellable >= 50 ? '50+ available' : sellable >= 10 ? '10+ available' : 'In stock';
  }
  return state;
}