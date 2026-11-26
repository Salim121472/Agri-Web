
import type { Metadata } from "next";

import InventoryView from "@/components/inventory/InventoryView";
import BatchesExpiryView from "@/components/inventory/BatchesExpiryView";
import AddBatchView from "@/components/inventory/AddBatchView";
import StockAdjustmentView from "@/components/inventory/StockAdjustmentView";
import StockAdjustmentsListView from "@/components/inventory/StockAdjustmentsListView";

export const metadata: Metadata = {
  title: "Inventory | Agribusiness",
  description:
    "Manage inventory movements, product batches, stock levels and expiry tracking.",
};

type InventoryPageProps = {
  searchParams: Promise<{
    view?: string;
  }>;
};

export default async function InventoryPage({
  searchParams,
}: InventoryPageProps) {
  const { view } = await searchParams;

  if (view === "adjustment") {
  return <StockAdjustmentView />;
}

if (view === "adjustments") {
  return <StockAdjustmentsListView />;
}

  if (view === "batches") {
    return <BatchesExpiryView />;
  }

  if (view === "add-batch") {
    return <AddBatchView />;
  }

  return <InventoryView />;
}
