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

/**
 * What is still owed on this invoice: total − paid on the invoice − later supplier payments
 * made for this invoice (Module 13, `paidLater`; 0 when not given).
 */
export function purchaseBalanceDue(purchase: PurchaseAmounts, paidLater = 0) {
  return roundMoney(Math.max(0, purchaseTotal(purchase) - Number(purchase.paidAmount) - paidLater));
}

/** Paid on the invoice + later supplier payments for it (Module 13, `paidLater`). */
export function purchasePaymentStatus(purchase: PurchaseAmounts, paidLater = 0): 'Unpaid' | 'Partial' | 'Paid' {
  const paid = roundMoney(Number(purchase.paidAmount) + paidLater);
  if (paid <= 0) return 'Unpaid';
  return paid >= purchaseTotal(purchase) ? 'Paid' : 'Partial';
}

/**
 * Value of the supplier returns settled as credit (Module 14). Pass only completed CREDIT returns
 * (see returnCreditFilter). Like a later payment, it lowers what is owed.
 */
export function returnCreditTotal(returns: { items: { value: Amount }[] }[] = []) {
  return roundMoney(
    returns.reduce((total, item) => total + item.items.reduce((sum, line) => sum + Number(line.value), 0), 0),
  );
}

/** Prisma filter for the returns that returnCreditTotal() counts. */
export const returnCreditFilter = { status: 'COMPLETED', resolution: 'CREDIT' } as const;

/** Total of the later supplier payments (Module 13) that were not reversed. */
export function paidLaterTotal(payments: { amount: Amount; reversedAt: Date | null }[] = []) {
  return roundMoney(payments.filter((payment) => !payment.reversedAt).reduce((total, payment) => total + Number(payment.amount), 0));
}