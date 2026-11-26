
import type { Metadata } from "next";
import { Suspense } from "react";
import OrdersView from "@/components/orders/OrdersView";

export const metadata: Metadata = {
  title: "Online Orders | Agribusiness",
  description:
    "Manage online orders, pickup, delivery and fulfillment.",
};

export default function OrdersPage() {
  return (
    <Suspense
      fallback={
        <div className="p-5 text-sm text-[#718075]">
          Loading orders...
        </div>
      }
    >
      <OrdersView />
    </Suspense>
  );
}
