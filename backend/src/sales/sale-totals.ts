/*
 * Module 11 — sale totals, in one place so Sales, the customer summary (Module 10) and
 * later the credit ledger, dashboard and reports always calculate them the same way.
 * Same formulas as the frontend (getSaleSubtotal, getSaleTotal, getSaleCost,
 * getSaleCreditAmount in data/sales/sales.ts).
 */

type Amount = number | { toString(): string };

type LineAmounts = {
  quantity: number;
  unitPrice: Amount;
  allocations?: { quantity: number; unitCost: Amount }[];
};

type SaleAmounts = {
  items: LineAmounts[];
  discount: Amount;
  /** Delivery charge of an online order (Module 23), 0 at the counter. */
  deliveryFee: Amount;
};

/** Rounds to paisa (2 decimals), so 0.1 + 0.2 style errors never show. */
export const roundMoney = (value: number) => Math.round(value * 100) / 100;

/** Sum of quantity × unit price. */
export function saleSubtotal(items: LineAmounts[]) {
  return roundMoney(items.reduce((total, item) => total + item.quantity * Number(item.unitPrice), 0));
}

/** Value of the products: subtotal − discount (never below zero), without the delivery fee. */
export function saleGoodsValue(sale: Pick<SaleAmounts, 'items' | 'discount'>) {
  return roundMoney(Math.max(0, saleSubtotal(sale.items) - Number(sale.discount)));
}

/** What the customer pays: products + delivery fee. */
export function saleTotal(sale: SaleAmounts) {
  return roundMoney(saleGoodsValue(sale) + Number(sale.deliveryFee));
}

/** Cost of goods sold, from the batch costs used (FEFO). */
export function saleCost(items: LineAmounts[]) {
  return roundMoney(
    items.reduce(
      (total, item) =>
        total + (item.allocations ?? []).reduce((sum, part) => sum + part.quantity * Number(part.unitCost), 0),
      0,
    ),
  );
}

/** Amount put on the customer's credit ledger: credit sales only, total − paid now. */
export function saleCreditAmount(sale: SaleAmounts & { paymentMethod: string; paidAmount: Amount }) {
  return sale.paymentMethod === 'CREDIT' ? roundMoney(Math.max(0, saleTotal(sale) - Number(sale.paidAmount))) : 0;
}