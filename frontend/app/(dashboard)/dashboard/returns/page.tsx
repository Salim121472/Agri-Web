import type { Metadata } from "next";

import ClientOnly from "@/components/ui/ClientOnly";
import ReturnsView from "@/components/returns/ReturnsView";
import NewReturnView from "@/components/returns/NewReturnView";
import ReturnDetailsView from "@/components/returns/ReturnDetailsView";

export const metadata: Metadata = {
  title: "Returns | Agribusiness",
  description:
    "Manage customer and supplier returns, stock disposition, refunds and return history.",
};

type ReturnsPageProps = {
  searchParams: Promise<{
    view?: string;
    id?: string;
  }>;
};

export default async function ReturnsPage({
  searchParams,
}: ReturnsPageProps) {
  const { view, id } = await searchParams;

  // Returns are saved in the browser, so these screens render there.
  if (view === "new") {
    return (
      <ClientOnly>
        <NewReturnView />
      </ClientOnly>
    );
  }

  if (view === "details") {
    return (
      <ClientOnly>
        <ReturnDetailsView key={id} returnId={id ?? ""} />
      </ClientOnly>
    );
  }

  return (
    <ClientOnly>
      <ReturnsView />
    </ClientOnly>
  );
}