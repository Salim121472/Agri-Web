import type { Metadata } from "next";

import ClientOnly from "@/components/ui/ClientOnly";
import PaymentsCashView from "@/components/payments/PaymentsCashView";
import SupplierPaymentsView from "@/components/payments/SupplierPaymentsView";
import CloseCashDayView from "@/components/payments/CloseCashDayView";

export const metadata: Metadata = {
  title: "Payments & Cash | Agribusiness",
  description:
    "Manage cash transactions, supplier payments and daily cash reconciliation.",
};

type PaymentsPageProps = {
  searchParams: Promise<{
    view?: string;
    date?: string;
  }>;
};

export default async function PaymentsPage({
  searchParams,
}: PaymentsPageProps) {
  const { view, date } = await searchParams;

  if (view === "suppliers") {
    return <SupplierPaymentsView />;
  }

  if (view === "close") {
    return (
      <ClientOnly>
        <CloseCashDayView key={date ?? "today"} initialDate={date} />
      </ClientOnly>
    );
  }

  return (
    <ClientOnly>
      <PaymentsCashView />
    </ClientOnly>
  );
}