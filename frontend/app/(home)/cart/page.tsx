import type { Metadata } from "next";

import ClientOnly from "@/components/ui/ClientOnly";
import CartOrderView from "@/components/storefront/CartOrderView";

export const metadata: Metadata = {
  title: "Your Cart & Order | Agribusiness",
  description:
    "Review agricultural products, update quantities, choose store pickup or delivery and a payment method.",
};

export default function CartPage() {
  // The cart is saved in the browser, so the page renders there.
  return (
    <ClientOnly>
      <CartOrderView />
    </ClientOnly>
  );
}