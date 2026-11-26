"use client";

import Link from "next/link";

import StatusBadge from "@/components/ui/StatusBadge";
import { adjustmentTypes, getMovementRows } from "@/data/inventory/ledger";
import { formatDate } from "@/lib/format";
import { useInventory } from "@/hooks/useInventory";
import { useProducts } from "@/hooks/useProducts";

/** Stock adjustments are ledger movements of an adjustment type. */
export default function StockAdjustmentsListView() {
  const inventory = useInventory();
  const products = useProducts();

  const rows = getMovementRows(inventory).filter((row) =>
    (adjustmentTypes as readonly string[]).includes(row.type)
  );

  return (
    <div className="w-full space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Link href="/dashboard/inventory" className="text-xs font-semibold text-[#1E5A3B] hover:underline">
            ← Back to inventory
          </Link>
          <h1 className="mt-3 text-[26px] font-semibold tracking-tight text-[#192B20]">Stock adjustments</h1>
          <p className="mt-1 text-xs text-[#718075]">
            Damaged, expired and corrected stock. Each one is part of the movement history.
          </p>
        </div>
        <Link
          href="/dashboard/inventory?view=adjustment"
          className="inline-flex h-10 items-center rounded-lg bg-[#1E5A3B] px-5 text-xs font-semibold text-white hover:bg-[#174A31]"
        >
          + New adjustment
        </Link>
      </div>

      <div className="overflow-x-auto rounded-xl border border-[#DCE4DC] bg-white">
        <table className="w-full min-w-[860px] text-left text-sm">
          <thead className="bg-[#F5F7F5]">
            <tr>
              {["Reference", "Date", "Product", "Batch", "Type", "Change", "Balance after", "Reason", "By"].map((heading) => (
                <th key={heading} className="px-4 py-3 text-xs font-semibold text-[#68776C]">
                  {heading}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const product = products.find((item) => item.id === row.productId);

              return (
                <tr key={row.id} className="border-t border-[#EEF1ED] text-xs">
                  <td className="px-4 py-4 font-semibold">{row.reference}</td>
                  <td className="px-4 py-4 whitespace-nowrap">{formatDate(row.date)}</td>
                  <td className="px-4 py-4">{product ? `${product.name} ${product.pack}` : "Unknown product"}</td>
                  <td className="px-4 py-4">{row.batchNumber}</td>
                  <td className="px-4 py-4">
                    <StatusBadge tone={row.type === "Damaged" || row.type === "Expired" ? "danger" : "warning"}>
                      {row.type}
                    </StatusBadge>
                  </td>
                  <td className={`px-4 py-4 font-semibold ${row.quantity < 0 ? "text-[#C15143]" : "text-[#287B4B]"}`}>
                    {row.quantity > 0 ? `+${row.quantity}` : row.quantity}
                  </td>
                  <td className="px-4 py-4 font-semibold">{row.balance}</td>
                  <td className="max-w-[220px] px-4 py-4 text-[#58695D]">{row.reason ?? "—"}</td>
                  <td className="px-4 py-4 text-[#58695D]">{row.recordedBy ?? "—"}</td>
                </tr>
              );
            })}

            {rows.length === 0 && (
              <tr>
                <td colSpan={9} className="py-12 text-center text-sm text-[#718075]">
                  No stock adjustments recorded yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}