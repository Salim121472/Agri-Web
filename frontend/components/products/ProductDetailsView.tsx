"use client";

import Link from "next/link";
import { ArrowLeft, Boxes, Package, Pencil, AlertTriangle } from "lucide-react";

import {
  formatPrice,
  getProductListStatus,
  getProductStatusTone,
  getWebsiteStatus,
} from "@/data/products/products";
import StatusBadge from "@/components/ui/StatusBadge";
import { useAuthSession } from "@/hooks/useAuthSession";
import { useProducts, useProductsLoading } from "@/hooks/useProducts";

import {
  getBatchRows,
  getFefoBatches,
  getMovementRows,
  getProductStock,
} from "@/data/inventory/ledger";
import { formatDate } from "@/lib/format";
import { useInventory } from "@/hooks/useInventory";
import { useGetBatchStockQuery, useGetFefoBatchesQuery } from "@/redux/services/batchesApi";

type Props = {
  productId: string;
};

export default function ProductDetailsView({ productId }: Props) {
  const { can } = useAuthSession();
  const inventory = useInventory();
  const product = useProducts().find((item) => item.id === productId);
  const productsLoading = useProductsLoading();

  // Cashier and Accountant cannot load the stock ledger ("inventory.view"). They get this product's
  // totals and sellable batches from GET /api/batches/stock and GET /api/batches/fefo/:productId.
  const canSeeLedger = can("inventory.view");
  const skipTotals = canSeeLedger || !product;
  const { data: stockRows } = useGetBatchStockQuery(productId, { skip: skipTotals });
  const { data: sellableBatches } = useGetFefoBatchesQuery(productId, { skip: skipTotals });

  // Wait for the product list before deciding the product does not exist.
  if (!product && productsLoading) return null;

  if (!product) {
    return (
      <div className="space-y-4">
        <h1 className="text-xl font-semibold">Product not found</h1>

        <p className="text-sm text-[#718075]">
          The requested product does not exist.
        </p>

        <Link
          href="/dashboard/products"
          className="text-sm font-semibold text-[#1E5A3B]"
        >
          ← Back to products
        </Link>
      </div>
    );
  }

  const displayName = `${product.name} ${product.pack}`;

  // With ledger access, batches, balances and history all come from the stock ledger.
  const batches = canSeeLedger ? getBatchRows(inventory, product.id) : (sellableBatches ?? []);
  const movements = getMovementRows(inventory, product.id);
  const stock = canSeeLedger ? getProductStock(inventory, product.id) : stockRows?.[0];
  const nextBatch = canSeeLedger ? getFefoBatches(inventory, product.id)[0] : sellableBatches?.[0];

  const stats = [
    {
      label: "On hand (all batches)",
      value: stock ? `${stock.onHand} units` : "—",
      icon: Package,
    },
    {
      label: "Sellable (not expired)",
      value: stock ? `${stock.sellable} units` : "—",
      icon: Boxes,
    },
    {
      label: "Expired, not sellable",
      value: stock ? `${stock.expired} units` : "—",
      icon: AlertTriangle,
    },
    {
      label: "Low-stock threshold",
      value: `${product.lowStockLevel} units`,
      icon: AlertTriangle,
    },
  ];

  const productInfo = [
    { label: "Barcode", value: product.barcode },
    { label: "Unit", value: product.unit },
    { label: "Manufacturer", value: product.manufacturer },
    { label: "Active ingredient", value: product.activeIngredient },
    { label: "Target crop", value: product.crop },
    { label: "Target pest / disease", value: product.problem },
    // Cost and margin only for roles with cost access.
    ...(can("products.cost")
      ? [
          { label: "Purchase price", value: formatPrice(product.costPrice) },
          { label: "Margin", value: formatPrice(product.price - product.costPrice) },
        ]
      : []),
  ];

  return (
    <div className="w-full space-y-7">
      {/* Navigation */}
      <Link
        href="/dashboard/products"
        className="inline-flex items-center gap-2 text-xs font-semibold text-[#1E5A3B] hover:underline"
      >
        <ArrowLeft size={16} />
        Back to products
      </Link>

      {/* Heading */}
      <div>
        <h1 className="text-[26px] font-semibold tracking-tight text-[#192B20]">
          {displayName}
        </h1>

        <p className="mt-1 text-xs text-[#718075]">
          {canSeeLedger
            ? "Product information, stock batches and inventory transaction history."
            : "Product information and sellable stock batches."}
        </p>
      </div>

      {/* Product overview */}
      <section className="rounded-xl border border-[#DCE4DC] bg-white p-5">
        <div className="flex flex-wrap items-start justify-between gap-5">
          <div>
            <h2 className="text-lg font-semibold text-[#192B20]">
              {displayName}
            </h2>

            <p className="mt-3 text-xs text-[#718075]">
              SKU {product.sku}
              {" · "}
              {product.brand}
              {" · "}
              {product.category}
            </p>

            <div className="mt-4 flex flex-wrap gap-2">
              <StatusBadge tone={getProductStatusTone(getProductListStatus(product))}>
                {getProductListStatus(product)}
              </StatusBadge>
              <StatusBadge
                tone={
                  getWebsiteStatus(product) === "Published"
                    ? "success"
                    : getWebsiteStatus(product) === "Hidden"
                      ? "neutral"
                      : "warning"
                }
              >
                Website: {getWebsiteStatus(product)}
              </StatusBadge>
              <StatusBadge tone={product.labelVerified ? "success" : "warning"}>
                {product.labelVerified ? "Label verified" : "Label not verified"}
              </StatusBadge>
            </div>
          </div>

          <div className="flex flex-col items-end gap-3">
            <p className="text-2xl font-bold text-[#1E5A3B]">
              {formatPrice(product.price)}
            </p>

            {can("products.manage") && (
              <Link
                href={`/dashboard/products?view=edit&id=${encodeURIComponent(product.id)}`}
                className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#DCE4DC] px-4 text-xs font-semibold text-[#26352B] hover:bg-[#F5F8F5]"
              >
                <Pencil size={15} />
                Edit product
              </Link>
            )}

            <dl className="mt-4 grid grid-cols-1 gap-4 border-t border-[#EDF0EC] pt-4 sm:grid-cols-2 xl:grid-cols-4">
              {productInfo.map((item) => (
                <div key={item.label}>
                  <dt className="text-xs text-[#718075]">{item.label}</dt>
                  <dd className="mt-1 text-sm font-semibold text-[#192B20]">
                    {item.value || "—"}
                  </dd>
                </div>
              ))}
            </dl>

            <p className="mt-4 text-xs text-[#87948A]">
              Products with sales or purchase history cannot be deleted — mark
              them inactive instead.
            </p>
          </div>
        </div>
      </section>

      {/* Product statistics */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((stat) => {
          const Icon = stat.icon;

          return (
            <section
              key={stat.label}
              className="rounded-xl border border-[#DCE4DC] bg-[#F7F9F7] p-4"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-[#718075]">
                  {stat.label}
                </p>
                <Icon size={17} className="text-[#1E5A3B]" />
              </div>

              <p className="mt-3 text-lg font-bold text-[#192B20]">
                {stat.value}
              </p>
            </section>
          );
        })}
      </div>

      {/* Batch information */}
      <section className="overflow-hidden rounded-xl border border-[#DCE4DC] bg-white">
        <div className="border-b border-[#EDF0EC] px-5 py-4">
          <h2 className="text-base font-semibold text-[#192B20]">
            Product batches & expiry
          </h2>

          <p className="mt-1 text-xs text-[#718075]">
            Earliest expiry first.{" "}
            {nextBatch
              ? `Next to sell (FEFO): ${nextBatch.batchNumber}.`
              : "No sellable batch."}
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[600px] border-collapse text-left">
            <thead className="bg-[#F5F7F5]">
              <tr>
                {["Batch", "In stock", "Received", "Expiry", "Status"].map(
                  (heading) => (
                    <th
                      key={heading}
                      scope="col"
                      className="px-4 py-4 text-xs font-semibold text-[#68776C]"
                    >
                      {heading}
                    </th>
                  ),
                )}
              </tr>
            </thead>

            <tbody>
              {batches.map((batch) => {
                const status = batch.status;

                const color =
                  status === "Safe"
                    ? "bg-[#E7F3EA] text-[#205D38]"
                    : status === "Expiring"
                      ? "bg-[#FFF2D9] text-[#A66A14]"
                      : "bg-[#FBE8E6] text-[#B42318]";

                return (
                  <tr key={batch.id} className="border-t border-[#EEF1ED]">
                    <td className="px-4 py-5 text-xs">
                      {batch.batchNumber}
                      {batch.id === nextBatch?.id && (
                        <span className="ml-2 rounded-full bg-[#E7F3EA] px-2 py-0.5 text-[10px] font-semibold text-[#205D38]">
                          Sell next
                        </span>
                      )}
                    </td>

                    <td className="px-4 py-5 text-xs">{batch.balance}</td>

                    <td className="px-4 py-5 text-xs">{formatDate(batch.receivedDate)}</td>

                    <td className="px-4 py-5 text-xs">
                      {formatDate(batch.expiryDate)}
                    </td>

                    <td className="px-4 py-5">
                      <span
                        className={`inline-flex min-w-[85px] justify-center rounded-full px-3 py-1.5 text-[11px] font-semibold ${color}`}
                      >
                        {status}
                      </span>
                    </td>
                  </tr>
                );
              })}

              {batches.length === 0 && (
                <tr>
                  <td
                    colSpan={5}
                    className="py-12 text-center text-sm text-[#718075]"
                  >
                    {canSeeLedger ? "No batches recorded for this product." : "No sellable batches for this product."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Inventory history */}
      {canSeeLedger && (
        <section className="overflow-hidden rounded-xl border border-[#DCE4DC] bg-white">
          <div className="border-b border-[#EDF0EC] px-5 py-4">
            <h2 className="text-base font-semibold text-[#192B20]">
              Inventory movement history
            </h2>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[580px] text-left">
              <thead className="bg-[#F5F7F5]">
                <tr>
                  {[
                    "Date",
                    "Reference",
                    "Batch",
                    "Movement",
                    "Quantity",
                    "Balance after",
                  ].map((heading) => (
                    <th
                      key={heading}
                      className="px-4 py-4 text-xs font-semibold text-[#68776C]"
                    >
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>

              <tbody>
                {movements.map((item) => (
                  <tr key={item.id} className="border-t border-[#EEF1ED]">
                    <td className="px-4 py-5 text-xs">{formatDate(item.date)}</td>
                    <td className="px-4 py-5 text-xs">{item.reference}</td>
                    <td className="px-4 py-5 text-xs">{item.batchNumber}</td>
                    <td className="px-4 py-5 text-xs">{item.type}</td>
                    <td className="px-4 py-5 text-xs">
                      {item.quantity > 0 ? "+" : ""}
                      {item.quantity}
                    </td>
                    <td className="px-4 py-5 text-xs">{item.balance}</td>
                  </tr>
                ))}

                {movements.length === 0 && (
                  <tr>
                    <td
                      colSpan={6}
                      className="py-10 text-center text-sm text-[#718075]"
                    >
                      No inventory movements recorded.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <p className="text-xs leading-relaxed text-[#87948A]">
        Stock is calculated from the batch movements saved in the database.
      </p>
    </div>
  );
}