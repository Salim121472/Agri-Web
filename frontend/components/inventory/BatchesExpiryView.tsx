"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowLeft, CalendarClock, Info } from "lucide-react";

import BatchDraftsView from "./BatchDraftsView";
import PageHeader from "@/components/ui/PageHeader";
import DataTable, { type TableColumn } from "@/components/ui/DataTable";
import StatusBadge from "@/components/ui/StatusBadge";

import {
  getBatchRows,
  getFefoBatches,
  type BatchRow,
  type ExpiryStatus,
} from "@/data/inventory/ledger";
import { formatDate } from "@/lib/format";
import { useInventory } from "@/hooks/useInventory";
import { usePurchaseList } from "@/hooks/usePurchaseList";
import { useSupplierList } from "@/hooks/useSupplierList";
import { useProducts } from "@/hooks/useProducts";
import { useAuthSession } from "@/hooks/useAuthSession";

const statusTones: Record<ExpiryStatus, "success" | "warning" | "danger"> = {
  Safe: "success",
  Expiring: "warning",
  Expired: "danger",
};

export default function BatchesExpiryView() {
  const inventory = useInventory();
  const products = useProducts();
  const { purchases } = usePurchaseList();
  const { suppliers } = useSupplierList();
  const { can } = useAuthSession();

  const [status, setStatus] = useState<"All" | ExpiryStatus>("All");
  const [productId, setProductId] = useState("All");
  const [showEmpty, setShowEmpty] = useState(false);

  // The first FEFO batch of each product is the one sold next.
  const nextToSell = new Set(
    products.map((product) => getFefoBatches(inventory, product.id)[0]?.id).filter(Boolean)
  );

  const rows = getBatchRows(inventory).filter(
    (row) =>
      (status === "All" || row.status === status) &&
      (productId === "All" || row.productId === productId) &&
      (showEmpty || row.balance > 0)
  );

  const productName = (id: string) => {
    const product = products.find((item) => item.id === id);
    return product ? `${product.name} ${product.pack}` : "Unknown product";
  };

  const columns: TableColumn<BatchRow>[] = [
    {
      key: "batch",
      header: "Batch",
      render: (row) => (
        <div>
          <p className="whitespace-nowrap font-semibold text-[#25382A]">{row.batchNumber}</p>
          {nextToSell.has(row.id) && (
            <span className="mt-1 inline-block rounded-full bg-[#E7F3EA] px-2 py-0.5 text-[10px] font-semibold text-[#205D38]">
              Sell next (FEFO)
            </span>
          )}
        </div>
      ),
    },
    { key: "product", header: "Product", render: (row) => <span className="font-semibold text-[#233528]">{productName(row.productId)}</span> },
    {
      key: "source",
      header: "Supplier / source",
      render: (row) => {
        const supplier = suppliers.find((item) => item.id === row.supplierId);
        const purchase = purchases.find((item) => item.id === row.purchaseId);

        return (
          <div className="text-[#58695D]">
            <p>{supplier?.name ?? "—"}</p>
            {purchase ? (
              <Link
                href={`/dashboard/purchases?view=details&id=${encodeURIComponent(purchase.id)}`}
                className="text-xs font-semibold text-[#1E5A3B] hover:underline"
              >
                {purchase.purchaseNumber}
              </Link>
            ) : (
              // Inventory Staff cannot open purchases, so they see only where the batch came from.
              <p className="text-xs">{row.purchaseId ? "Purchase" : "Opening stock"}</p>
            )}
          </div>
        );
      },
    },
    { key: "balance", header: "In stock", render: (row) => <span className="font-semibold text-[#25382A]">{row.balance}</span> },
    { key: "expiry", header: "Expiry", render: (row) => <span className="whitespace-nowrap text-[#58695D]">{formatDate(row.expiryDate)}</span> },
    {
      key: "remaining",
      header: "Remaining",
      render: (row) => (
        <span
          className={`whitespace-nowrap font-medium ${
            row.status === "Expired" ? "text-[#BB3934]" : row.status === "Expiring" ? "text-[#A56811]" : "text-[#287B4B]"
          }`}
        >
          {row.status === "Expired" ? `Expired ${Math.abs(row.daysToExpiry)} days ago` : `${row.daysToExpiry} days`}
        </span>
      ),
    },
    { key: "status", header: "Status", render: (row) => <StatusBadge tone={statusTones[row.status]}>{row.status}</StatusBadge> },
  ];

  return (
    <div className="space-y-7">
      <PageHeader
        breadcrumbs={[
          { label: "Inventory", href: "/dashboard/inventory" },
          { label: "Batches & Expiry" },
        ]}
        eyebrow="Batch Tracking"
        icon={CalendarClock}
        title="Batches & expiry"
        description="Live batch balances, expiry status and the FEFO selling order."
        actions={
          <div className="flex flex-wrap gap-3">
            <Link
              href="/dashboard/inventory"
              className="inline-flex h-11 items-center gap-2 rounded-lg border border-[#DCE4DC] bg-white px-5 text-sm font-semibold text-[#1E5A3B]"
            >
              <ArrowLeft size={16} /> Inventory
            </Link>
            {can("inventory.view") && (
              <Link
                href="/dashboard/inventory?view=add-batch"
                className="inline-flex h-11 items-center rounded-lg bg-[#1E5A3B] px-5 text-sm font-semibold text-white hover:bg-[#16462D]"
              >
                + Opening stock batch
              </Link>
            )}
          </div>
        }
      />

      <div className="flex flex-wrap items-center gap-3">
        <select
          value={productId}
          onChange={(event) => setProductId(event.target.value)}
          aria-label="Filter by product"
          className="h-10 rounded-lg border border-[#DCE4DC] bg-white px-3 text-sm"
        >
          <option value="All">All products</option>
          {products.map((product) => (
            <option key={product.id} value={product.id}>
              {product.name} {product.pack}
            </option>
          ))}
        </select>
        <select
          value={status}
          onChange={(event) => setStatus(event.target.value as "All" | ExpiryStatus)}
          aria-label="Filter by expiry status"
          className="h-10 rounded-lg border border-[#DCE4DC] bg-white px-3 text-sm"
        >
          <option value="All">All statuses</option>
          <option value="Safe">Safe</option>
          <option value="Expiring">Expiring (≤ {inventory.expiryWarningDays} days)</option>
          <option value="Expired">Expired</option>
        </select>
        <label className="flex items-center gap-2 text-xs text-[#58695D]">
          <input
            type="checkbox"
            checked={showEmpty}
            onChange={(event) => setShowEmpty(event.target.checked)}
            className="h-4 w-4 accent-[#1E5A3B]"
          />
          Show empty batches
        </label>
      </div>

      <DataTable<BatchRow>
        rows={rows}
        columns={columns}
        getRowKey={(row) => row.id}
        emptyMessage="No batches match these filters."
      />

      <div className="flex items-start gap-3 rounded-xl border border-[#DDE6DA] bg-[#F7FAF6] p-4 text-xs leading-5 text-[#526858]">
        <Info size={16} className="mt-0.5 shrink-0 text-[#1E5A3B]" />
        <p>
          FEFO (first expiry, first out): sales take stock from the earliest-expiring batch first.
          Expired batches stay on hand for records but are never sellable. Remove them with a
          stock adjustment of type &quot;Expired&quot;.
        </p>
      </div>

      <BatchDraftsView />
    </div>
  );
}