import type { Metadata } from "next";

import ClientOnly from "@/components/ui/ClientOnly";
import SuppliersView from "@/components/suppliers/SuppliersView";
import AddSupplierView from "@/components/suppliers/AddSupplierView";
import SupplierDetailsView from "@/components/suppliers/SupplierDetailsView";

export const metadata: Metadata = {
  title: "Suppliers | Agribusiness",
  description:
    "Manage agricultural suppliers, purchase history, contact information and outstanding balances.",
};

type SuppliersPageProps = {
  searchParams: Promise<{
    view?: string;
    id?: string;
  }>;
};

export default async function SuppliersPage({
  searchParams,
}: SuppliersPageProps) {
  const { view, id } = await searchParams;

  // Forms read saved suppliers when they open, so they render in the browser only.
  if (view === "new") {
    return (
      <ClientOnly>
        <AddSupplierView />
      </ClientOnly>
    );
  }

  if (view === "edit") {
    return (
      <ClientOnly>
        <AddSupplierView key={id} supplierId={id ?? ""} />
      </ClientOnly>
    );
  }

  if (view === "details") {
    return <SupplierDetailsView supplierId={id ?? ""} />;
  }

  return <SuppliersView />;
}