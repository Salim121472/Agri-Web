/*
 * Module 9 — invoice totals, in one place so Purchases and the supplier summary
 * (Module 8) always calculate them the same way. Same formulas as the frontend
 * (getPurchaseSubtotal, getPurchaseTotal, getPaymentStatus in data/purchases/purchases.ts).
 */

type Amount = number | { toString(): string };

type LineAmounts = { quantity: number; unitCost: Amount };

type PurchaseAmounts = {
  items: LineAmounts[];
  discount: Amount;
  additionalCosts: Amount;
  paidAmount: Amount;
};

/** Rounds to paisa (2 decimals), so 0.1 + 0.2 style errors never show. */
export const roundMoney = (value: number) => Math.round(value * 100) / 100;

/** Sum of quantity × unit cost. */
export function purchaseSubtotal(items: LineAmounts[]) {
  return roundMoney(items.reduce((total, item) => total + item.quantity * Number(item.unitCost), 0));
}

/** Invoice total: items − discount + additional costs (freight, loading). */
export function purchaseTotal(purchase: Omit<PurchaseAmounts, 'paidAmount'>) {
  return roundMoney(purchaseSubtotal(purchase.items) - Number(purchase.discount) + Number(purchase.additionalCosts));
}

/** What is still owed on this invoice (before later supplier payments, Module 13). */
export function purchaseBalanceDue(purchase: PurchaseAmounts) {
  return roundMoney(Math.max(0, purchaseTotal(purchase) - Number(purchase.paidAmount)));
}

export function purchasePaymentStatus(purchase: PurchaseAmounts): 'Unpaid' | 'Partial' | 'Paid' {
  const paid = Number(purchase.paidAmount);
  if (paid <= 0) return 'Unpaid';
  return paid >= purchaseTotal(purchase) ? 'Paid' : 'Partial';
}