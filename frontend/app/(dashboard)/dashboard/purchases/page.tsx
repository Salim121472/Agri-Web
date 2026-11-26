import type { Metadata } from "next";

import ClientOnly from "@/components/ui/ClientOnly";
import PurchasesView from "@/components/purchases/PurchasesView";
import PurchaseListView from "@/components/purchases/PurchaseListView";
import NewPurchaseView from "@/components/purchases/NewPurchaseView";

export const metadata: Metadata = {
  title: "Purchases | Agribusiness",
  description:
    "Manage suppliers, purchase orders, invoices and stock receiving.",
};

type PurchasesPageProps = {
  searchParams: Promise<{
    view?: string;
    id?: string;
    supplier?: string;
  }>;
};

export default async function PurchasesPage({
  searchParams,
}: PurchasesPageProps) {
  const { view, id, supplier } = await searchParams;

  // The form reads saved purchases when it opens, so it renders in the browser only.
  if (view === "new") {
    return (
      <ClientOnly>
        <NewPurchaseView key={supplier ?? "new"} supplierId={supplier} />
      </ClientOnly>
    );
  }

  if (view === "edit") {
    return (
      <ClientOnly>
        <NewPurchaseView key={id} purchaseId={id ?? ""} />
      </ClientOnly>
    );
  }

  if (view === "details") {
    return <PurchasesView purchaseId={id ?? ""} />;
  }

  return <PurchaseListView />;
}