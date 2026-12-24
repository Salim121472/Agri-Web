"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  Package,
  TriangleAlert,
  CircleDollarSign,
  CalendarClock,
} from "lucide-react";

import DashboardCard from "@/components/dashboard/DashboardCard";
import PageHeader from "@/components/ui/PageHeader";
import DataTable, { type TableColumn } from "@/components/ui/DataTable";
import StatusBadge from "@/components/ui/StatusBadge";

import {
  getBatchRows,
  getFefoBatches,
  getMovementRows,
  getProductStock,
  type MovementRow,
  type MovementType,
} from "@/data/inventory/ledger";
import { getStockState } from "@/data/products/products";
import { formatCurrency, formatDate } from "@/lib/format";
import { useInventory } from "@/hooks/useInventory";
import { useProducts } from "@/hooks/useProducts";
import { useAuthSession } from "@/hooks/useAuthSession";

const movementTones: Record<MovementType, "success" | "warning" | "danger" | "neutral"> = {
  "Opening stock": "neutral",
  Purchase: "success",
  Sale: "neutral",
  "Sale cancelled": "success",
  "Customer return": "success",
  "Supplier return": "warning",
  Damaged: "danger",
  Expired: "danger",
  "Stock count correction": "warning",
  Other: "warning",
};

const stockTones = {
  "In stock": "success",
  "Low stock": "warning",
  "Out of stock": "danger",
} as const;

const linkClass =
  "inline-flex h-11 items-center justify-center rounded-lg border border-[#DCE4DC] bg-white px-5 text-sm font-semibold text-[#1E5A3B] hover:bg-[#F5F8F5]";

export default function InventoryView() {
  const inventory = useInventory();
  const products = useProducts();
  const { can } = useAuthSession();
  const [productFilter, setProductFilter] = useState("All");

  const productName = (id: string) => {
    const product = products.find((item) => item.id === id);
    return product ? `${product.name} ${product.pack}` : "Unknown product";
  };

  // Every number below is calculated from the same ledger.
  const batchRows = getBatchRows(inventory);
  const stockValue = batchRows
    .filter((row) => row.status !== "Expired")
    .reduce((total, row) => total + row.balance * row.unitCost, 0);
  const lowStock = products.filter(
    (product) => product.isActive && getStockState(product) !== "In stock"
  ).length;
  const expiredBatches = batchRows.filter(
    (row) => row.status === "Expired" && row.balance > 0
  ).length;

  const summary = [
    // Batch costs are not sent to roles without cost access, so the value would wrongly show Rs. 0.
    ...(can("products.cost")
      ? [{ title: "Sellable Stock Value", value: formatCurrency(stockValue), note: "Non-expired batches at cost", icon: CircleDollarSign, tone: "bg-[#E7F2E9] text-[#287B4B]" }]
      : []),
    { title: "Low / Out of Stock", value: `${lowStock} products`, note: "At or below the low-stock level", icon: TriangleAlert, tone: "bg-[#FFF1DA] text-[#B5761C]" },
    { title: "Expired Batches", value: `${expiredBatches} batches`, note: "Still on hand — cannot be sold", icon: CalendarClock, tone: "bg-[#FCEBE9] text-[#B34B3D]" },
  ];

  const movements = useMemo(
    () => getMovementRows(inventory, productFilter === "All" ? undefined : productFilter),
    [inventory, productFilter]
  );

  const movementColumns: TableColumn<MovementRow>[] = [
    { key: "date", header: "Date", render: (row) => <span className="whitespace-nowrap text-[#58695D]">{formatDate(row.date)}</span> },
    { key: "reference", header: "Reference", render: (row) => <span className="font-semibold text-[#25382A]">{row.reference}</span> },
    { key: "product", header: "Product", render: (row) => <span className="font-semibold text-[#233528]">{productName(row.productId)}</span> },
    { key: "batch", header: "Batch", render: (row) => <span className="text-[#58695D]">{row.batchNumber}</span> },
    { key: "movement", header: "Movement", render: (row) => <StatusBadge tone={movementTones[row.type]}>{row.type}</StatusBadge> },
    {
      key: "quantity",
      header: "Qty",
      render: (row) => (
        <span className={`font-semibold ${row.quantity > 0 ? "text-[#287B4B]" : "text-[#C15143]"}`}>
          {row.quantity > 0 ? `+${row.quantity}` : row.quantity}
        </span>
      ),
    },
    { key: "balance", header: "Product balance", render: (row) => <span className="font-bold text-[#233528]">{row.balance}</span> },
  ];

  return (
    <div className="space-y-8">
      <PageHeader
        breadcrumbs={[
          { label: "Stock Management", href: "/dashboard" },
          { label: "Inventory" },
        ]}
        eyebrow="Inventory Management"
        icon={Package}
        title="Inventory & stock ledger"
        description="Every stock change is a movement on a batch. Quantities below are calculated from those movements."
        actions={
          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/dashboard/inventory?view=batches"
              className="inline-flex h-11 items-center justify-center rounded-lg bg-[#1E5A3B] px-5 text-sm font-semibold text-white hover:bg-[#16462D]"
            >
              Batches & Expiry
            </Link>
            <Link href="/dashboard/inventory?view=adjustments" className={linkClass}>
              Stock Adjustments
            </Link>
            <Link href="/dashboard/inventory?view=adjustment" className={linkClass}>
              + New Adjustment
            </Link>
          </div>
        }
      />

      {/* Summary */}
      <section aria-label="Inventory summary" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {summary.map((item) => (
          <DashboardCard key={item.title}>
            <div className="flex items-start justify-between gap-3">
              <p className="text-xs font-semibold text-[#718075]">{item.title}</p>
              <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${item.tone}`}>
                <item.icon size={20} strokeWidth={1.8} />
              </div>
            </div>
            <p className="mt-4 break-words text-2xl font-bold tracking-tight text-[#192B20] sm:text-3xl">
              {item.value}
            </p>
            <p className="mt-2 text-xs text-[#88948A]">{item.note}</p>
          </DashboardCard>
        ))}
      </section>

      {/* Stock levels */}
      <section>
        <div className="mb-4">
          <h2 className="text-lg font-bold text-[#1C2D22]">Stock levels</h2>
          <p className="mt-1 text-sm text-[#78857B]">
            Sellable = on hand minus expired batches. The FEFO batch is sold first.
          </p>
        </div>

        <div className="overflow-x-auto rounded-xl border border-[#E1E4DD] bg-white">
          <table className="w-full min-w-[820px] text-left text-sm">
            <thead className="bg-[#F2F0EC]">
              <tr>
                {["Product", "On hand", "Expired", "Sellable", "Low level", "Next batch to sell (FEFO)", "Status"].map((heading) => (
                  <th key={heading} className="px-5 py-4 text-xs font-bold uppercase tracking-wide text-[#44554A]">
                    {heading}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {products.map((product) => {
                const stock = getProductStock(inventory, product.id);
                const next = getFefoBatches(inventory, product.id)[0];

                return (
                  <tr key={product.id} className="border-t border-[#EDF0EB]">
                    <td className="px-5 py-4">
                      <Link
                        href={`/dashboard/products?view=details&id=${encodeURIComponent(product.id)}`}
                        className="font-semibold text-[#1E5A3B] hover:underline"
                      >
                        {product.name} {product.pack}
                      </Link>
                    </td>
                    <td className="px-5 py-4 font-semibold">{stock.onHand}</td>
                    <td className={`px-5 py-4 ${stock.expired > 0 ? "font-semibold text-[#BB3934]" : "text-[#9AA69C]"}`}>
                      {stock.expired}
                    </td>
                    <td className="px-5 py-4 font-bold text-[#192B20]">{stock.sellable}</td>
                    <td className="px-5 py-4 text-[#58695D]">{product.lowStockLevel}</td>
                    <td className="px-5 py-4 text-xs text-[#58695D]">
                      {next ? `${next.batchNumber} · exp ${formatDate(next.expiryDate)} · ${next.balance} units` : "—"}
                    </td>
                    <td className="px-5 py-4">
                      <StatusBadge tone={stockTones[getStockState(product)]}>
                        {getStockState(product)}
                      </StatusBadge>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Movement history */}
      <section>
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-[#1C2D22]">Inventory movement history</h2>
            <p className="mt-1 text-sm text-[#78857B]">
              Purchases, sales, returns, damage, expiry and corrections. Nothing is overwritten.
            </p>
          </div>
          <select
            value={productFilter}
            onChange={(event) => setProductFilter(event.target.value)}
            aria-label="Filter movements by product"
            className="h-10 rounded-lg border border-[#DCE4DC] bg-white px-3 text-sm"
          >
            <option value="All">All products</option>
            {products.map((product) => (
              <option key={product.id} value={product.id}>
                {product.name} {product.pack}
              </option>
            ))}
          </select>
        </div>

        <DataTable<MovementRow>
          rows={movements}
          columns={movementColumns}
          getRowKey={(row) => row.id}
          emptyMessage="No inventory movements found."
        />
      </section>

      <p className="pb-3 text-center text-xs text-[#919D92]">
        Stock is calculated from the movements saved in the database.
      </p>
    </div>
  );
}