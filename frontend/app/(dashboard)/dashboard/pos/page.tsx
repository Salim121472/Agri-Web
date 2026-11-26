import type { Metadata } from "next";

import ClientOnly from "@/components/ui/ClientOnly";
import POSView from "@/components/pos/POSView";
import SalesHistoryView from "@/components/sales/SalesHistoryView";
import CompleteSaleView from "@/components/pos/CompleteSaleView";

export const metadata: Metadata = {
  title: "POS / Sales | Agribusiness",
  description:
    "Manage POS checkout, invoice history, and sale completion.",
};

type POSPageProps = {
  searchParams: Promise<{
    view?: string;
    id?: string;
  }>;
};

export default async function POSPage({
  searchParams,
}: POSPageProps) {
  const { view, id } = await searchParams;

  if (view === "sales") {
    return <SalesHistoryView key={id ?? "list"} saleId={id} />;
  }

  if (view === "complete") {
    return <CompleteSaleView saleId={id ?? ""} />;
  }

  return (
    <ClientOnly>
      <POSView />
    </ClientOnly>
  );
}