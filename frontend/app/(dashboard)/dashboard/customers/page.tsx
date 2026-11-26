import type { Metadata } from "next";

import ClientOnly from "@/components/ui/ClientOnly";
import CustomersView from "@/components/customers/CustomersView";
import CustomerDetailsView from "@/components/customers/CustomerDetailsView";
import AddCustomerView from "@/components/customers/AddCustomerView";

export const metadata: Metadata = {
  title: "Customers | Agribusiness",
  description:
    "Manage customer profiles, contact details, purchase history and credit balances.",
};

type CustomersPageProps = {
  searchParams: Promise<{
    view?: string;
    id?: string;
  }>;
};

export default async function CustomersPage({
  searchParams,
}: CustomersPageProps) {
  const { view, id } = await searchParams;

  // Forms read saved customers when they open, so they render in the browser only.
  if (view === "new") {
    return (
      <ClientOnly>
        <AddCustomerView />
      </ClientOnly>
    );
  }

  if (view === "edit") {
    return (
      <ClientOnly>
        <AddCustomerView key={id} customerId={id ?? ""} />
      </ClientOnly>
    );
  }

  if (view === "details") {
    return <CustomerDetailsView customerId={id ?? ""} />;
  }

  return <CustomersView />;
}