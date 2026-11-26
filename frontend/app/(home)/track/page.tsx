import type { Metadata } from "next";

import ClientOnly from "@/components/ui/ClientOnly";
import OrderTrackingView from "@/components/storefront/OrderTrackingView";

export const metadata: Metadata = {
  title: "Track Your Order | Agribusiness",
  description: "Check the status of your online order with your order number and phone number.",
};

type TrackPageProps = {
  searchParams: Promise<{ order?: string }>;
};

export default async function TrackPage({ searchParams }: TrackPageProps) {
  const { order } = await searchParams;

  return (
    <ClientOnly>
      <OrderTrackingView key={order ?? ""} initialOrder={order ?? ""} />
    </ClientOnly>
  );
}