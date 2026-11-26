
import { paymentMethods, type CartItem, type PaymentMethod } from "./pos";

export const POS_CHECKOUT_KEY =
  "agribusiness-pos-checkout-v1";

export type CheckoutDraft = {
  customerId: string;
  paymentMethod: PaymentMethod;
  items: CartItem[];
  discount: number;
  createdAt: string;
};

export function getCheckoutDraft(): CheckoutDraft | null {
  if (typeof window === "undefined") return null;

  try {
    const saved = sessionStorage.getItem(POS_CHECKOUT_KEY);
    if (!saved) return null;

    const parsed: unknown = JSON.parse(saved);

    if (!parsed || typeof parsed !== "object") return null;

    const data = parsed as Partial<CheckoutDraft>;

    if (
      typeof data.customerId !== "string" ||
      !paymentMethods.includes(data.paymentMethod as PaymentMethod) ||
      !Array.isArray(data.items) ||
      !Number.isFinite(data.discount)
    ) {
      return null;
    }

    return data as CheckoutDraft;
  } catch {
    return null;
  }
}

export function getCheckoutSubtotal(draft: CheckoutDraft) {
  return draft.items.reduce(
    (total, item) =>
      total + item.product.price * item.quantity,
    0
  );
}

export function getCheckoutTotal(draft: CheckoutDraft) {
  return Math.max(
    0,
    getCheckoutSubtotal(draft) - draft.discount
  );
}
