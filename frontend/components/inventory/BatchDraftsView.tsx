"use client";

import Link from "next/link";

import { purchaseStore } from "@/data/purchases/purchases";
import { formatDate } from "@/lib/format";
import { useLocalStore } from "@/hooks/useLocalStore";
import { useProducts } from "@/hooks/useProducts";

/**
 * Batches entered on draft purchases. They are NOT stock yet:
 * they become batches when the purchase is received.
 */
export default function BatchDraftsView() {
  const purchases = useLocalStore(purchaseStore);
  const products = useProducts();

  const lines = purchases
    .filter((purchase) => purchase.status === "Draft")
    .flatMap((purchase) => purchase.items.map((item) => ({ purchase, item })));

  if (lines.length === 0) return null;

  return (
    <section className="rounded-xl border border-[#DCE4DC] bg-white p-5">
      <div className="mb-4">
        <h2 className="text-base font-semibold text-[#192B20]">Awaiting receipt</h2>
        <p className="mt-1 text-xs text-[#718075]">
          Batches on draft purchases. They are not counted in stock until the purchase is received.
        </p>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[650px] text-left">
          <thead className="bg-[#F5F7F5]">
            <tr>
              {["Purchase", "Product", "Batch", "Quantity", "Expiry"].map((heading) => (
                <th key={heading} className="px-4 py-3 text-xs font-semibold text-[#68776C]">
                  {heading}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {lines.map(({ purchase, item }) => {
              const product = products.find((entry) => entry.id === item.productId);

              return (
                <tr key={`${purchase.id}-${item.id}`} className="border-t border-[#EEF1ED] text-xs">
                  <td className="px-4 py-4">
                    <Link
                      href={`/dashboard/purchases?view=details&id=${encodeURIComponent(purchase.id)}`}
                      className="font-semibold text-[#1E5A3B] hover:underline"
                    >
                      {purchase.purchaseNumber}
                    </Link>
                  </td>
                  <td className="px-4 py-4">{product ? `${product.name} ${product.pack}` : "Unknown product"}</td>
                  <td className="px-4 py-4">{item.batchNumber}</td>
                  <td className="px-4 py-4">{item.quantity}</td>
                  <td className="px-4 py-4">{formatDate(item.expiryDate)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}