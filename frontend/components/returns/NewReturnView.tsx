"use client";

import { useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";

import { saleStore } from "@/data/sales/sales";
import { purchaseStore } from "@/data/purchases/purchases";
import { supplierStore } from "@/data/suppliers/suppliers";
import { getBatchBalance } from "@/data/inventory/ledger";
import {
  returnStore,
  returnKinds,
  refundMethods,
  resolutionLabels,
  conditionLabels,
  getReturnedQuantity,
  formatReturnCurrency,
  type ReturnCondition,
  type ReturnKind,
  type ReturnResolution,
  type RefundMethod,
} from "@/data/returns/returns";
import {
  createReturn,
  getSaleReturnLines,
  getPurchaseReturnLines,
} from "@/data/returns/returnActions";
import { formatDate } from "@/lib/format";
import { useInventory } from "@/hooks/useInventory";
import { useProducts } from "@/hooks/useProducts";
import { useLocalStore } from "@/hooks/useLocalStore";
import { useAuthSession } from "@/hooks/useAuthSession";

const inputClass =
  "h-10 w-full rounded-lg border border-[#DCE4DC] bg-white px-3 text-sm outline-none focus:border-[#1E5A3B] focus:ring-2 focus:ring-[#1E5A3B]/10 disabled:bg-[#F5F7F5]";

const inputLabel = "mb-2 block text-xs font-semibold text-[#657469]";

export default function NewReturnView() {
  const router = useRouter();
  const { session } = useAuthSession();
  const inventory = useInventory();
  const products = useProducts();
  const sales = useLocalStore(saleStore);
  const purchases = useLocalStore(purchaseStore);
  const suppliers = useLocalStore(supplierStore);
  const returns = useLocalStore(returnStore);

  const [type, setType] = useState<ReturnKind>("Customer return");
  const [sourceId, setSourceId] = useState("");
  const [lineKey, setLineKey] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [reason, setReason] = useState("");
  const [condition, setCondition] = useState<ReturnCondition>("Restock");
  const [resolution, setResolution] = useState<ReturnResolution>("Refund");
  const [refundMethod, setRefundMethod] = useState<RefundMethod>("Cash");
  const [error, setError] = useState("");

  const isCustomerReturn = type === "Customer return";

  // Only completed sales and received purchases can be returned.
  const documents = isCustomerReturn
    ? sales
        .filter((sale) => sale.status === "Completed")
        .map((sale) => ({ id: sale.id, label: `${sale.invoiceNumber} · ${sale.customerName} · ${formatDate(sale.date)}` }))
    : purchases
        .filter((purchase) => purchase.status === "Received")
        .map((purchase) => ({
          id: purchase.id,
          label: `${purchase.purchaseNumber} · ${suppliers.find((item) => item.id === purchase.supplierId)?.name ?? "Supplier"} · ${formatDate(purchase.receivedDate ?? purchase.invoiceDate)}`,
        }));

  const sale = isCustomerReturn ? sales.find((item) => item.id === sourceId) : undefined;
  const purchase = isCustomerReturn ? undefined : purchases.find((item) => item.id === sourceId);

  // Lines of the selected document with how many units can still be returned.
  const lines = useMemo(() => {
    const productNames = new Map(products.map((product) => [product.id, `${product.name} ${product.pack}`]));
    const raw = sale
      ? getSaleReturnLines(sale)
      : purchase
        ? getPurchaseReturnLines(purchase, inventory, productNames)
        : [];

    return raw.map((line) => {
      const returnable = line.quantity - getReturnedQuantity(returns, sourceId, line.productId, line.batchId);
      const inStock = getBatchBalance(line.batchId, inventory.movements);

      return {
        ...line,
        key: `${line.productId}|${line.batchId}`,
        productName: productNames.get(line.productId) ?? line.productName,
        // A supplier return can only send back units that are still in the batch.
        maxQuantity: isCustomerReturn ? returnable : Math.min(returnable, inStock),
        inStock,
      };
    });
  }, [sale, purchase, products, inventory, returns, sourceId, isCustomerReturn]);

  const line = lines.find((item) => item.key === lineKey);
  const parsedQty = Number(quantity);
  const validQty = Number.isInteger(parsedQty) && parsedQty > 0;
  const value = line && validQty ? Math.round(parsedQty * line.unitValue * 100) / 100 : null;

  const resolutionOptions: ReturnResolution[] = isCustomerReturn
    ? ["Refund", ...(sale?.customerId ? (["Credit"] as const) : []), "No financial adjustment"]
    : ["Credit", "Refund", "No financial adjustment"];

  const stockEffect = !line || !validQty
    ? "Select a product line and quantity"
    : isCustomerReturn
      ? condition === "Restock"
        ? `+${parsedQty} unit(s) back into batch ${line.batchNumber} (sellable unless the batch is expired)`
        : `${parsedQty} unit(s) booked in and written off as damaged — sellable stock does not change`
      : `−${parsedQty} unit(s) taken out of batch ${line.batchNumber}`;

  function changeType(next: ReturnKind) {
    setType(next);
    setSourceId("");
    setLineKey("");
    setResolution(next === "Supplier return" ? "Credit" : "Refund");
    setError("");
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    if (!line) return setError("Select the original document and the product line.");

    const result = createReturn({
      type,
      sourceId,
      productId: line.productId,
      productName: line.productName,
      batchId: line.batchId,
      quantity: parsedQty,
      reason,
      resolution,
      refundMethod: resolution === "Refund" ? refundMethod : undefined,
      condition: isCustomerReturn ? condition : undefined,
      createdBy: session?.name ?? "Unknown",
    });

    if ("error" in result) return setError(result.error);
    router.push(`/dashboard/returns?view=details&id=${encodeURIComponent(result.record.id)}`);
  }

  return (
    <div className="w-full space-y-6">
      <Link href="/dashboard/returns" className="inline-flex items-center gap-2 text-xs font-semibold text-[#1E5A3B]">
        <ArrowLeft size={16} /> Back to returns
      </Link>

      <div>
        <h1 className="text-[26px] font-semibold text-[#192B20]">New return</h1>
        <p className="mt-1 text-xs text-[#718075]">
          Start from the original invoice or purchase. The return is saved as pending and changes stock and money only after approval.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        <section className="rounded-xl border border-[#DCE4DC] bg-white p-5">
          <h2 className="mb-5 text-sm font-semibold">Original transaction</h2>

          <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            <label>
              <span className={inputLabel}>Return type *</span>
              <select value={type} onChange={(event) => changeType(event.target.value as ReturnKind)} className={inputClass}>
                {returnKinds.map((kind) => (
                  <option key={kind}>{kind}</option>
                ))}
              </select>
            </label>

            <label className="xl:col-span-2">
              <span className={inputLabel}>{isCustomerReturn ? "Sales invoice *" : "Purchase *"}</span>
              <select
                required
                value={sourceId}
                onChange={(event) => {
                  setSourceId(event.target.value);
                  setLineKey("");
                  setResolution(isCustomerReturn ? "Refund" : "Credit");
                }}
                className={inputClass}
              >
                <option value="">{documents.length === 0 ? `No ${isCustomerReturn ? "completed sales" : "received purchases"} yet` : "Select…"}</option>
                {documents.map((document) => (
                  <option key={document.id} value={document.id}>{document.label}</option>
                ))}
              </select>
            </label>

            <label className="md:col-span-2">
              <span className={inputLabel}>Product &amp; batch *</span>
              <select required disabled={!sourceId} value={lineKey} onChange={(event) => setLineKey(event.target.value)} className={inputClass}>
                <option value="">Select product line</option>
                {lines.map((item) => (
                  <option key={item.key} value={item.key} disabled={item.maxQuantity <= 0}>
                    {item.productName} · Batch {item.batchNumber} · {isCustomerReturn ? "sold" : "received"} {item.quantity} · can return {Math.max(0, item.maxQuantity)}
                  </option>
                ))}
              </select>
            </label>

            <label>
              <span className={inputLabel}>Quantity *{line ? ` (max ${Math.max(0, line.maxQuantity)})` : ""}</span>
              <input required type="number" min="1" step="1" max={line ? Math.max(1, line.maxQuantity) : undefined} value={quantity} onChange={(event) => setQuantity(event.target.value)} className={inputClass} />
            </label>

            <label className="md:col-span-2 xl:col-span-3">
              <span className={inputLabel}>Reason *</span>
              <input required minLength={5} value={reason} onChange={(event) => setReason(event.target.value)} placeholder={isCustomerReturn ? "e.g. Wrong product given, sealed bottle returned" : "e.g. Leaking bottles received from supplier"} className={inputClass} />
            </label>
          </div>
        </section>

        <section className="rounded-xl border border-[#DCE4DC] bg-white p-5">
          <h2 className="mb-5 text-sm font-semibold">Stock and money</h2>

          <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            {isCustomerReturn && (
              <label>
                <span className={inputLabel}>Condition of returned units *</span>
                <select value={condition} onChange={(event) => setCondition(event.target.value as ReturnCondition)} className={inputClass}>
                  {(Object.keys(conditionLabels) as ReturnCondition[]).map((key) => (
                    <option key={key} value={key}>{conditionLabels[key]}</option>
                  ))}
                </select>
              </label>
            )}

            <label>
              <span className={inputLabel}>Settlement *</span>
              <select value={resolution} onChange={(event) => setResolution(event.target.value as ReturnResolution)} className={inputClass}>
                {resolutionOptions.map((option) => (
                  <option key={option} value={option}>{resolutionLabels[type][option]}</option>
                ))}
              </select>
            </label>

            {resolution === "Refund" && (
              <label>
                <span className={inputLabel}>Refund method *</span>
                <select value={refundMethod} onChange={(event) => setRefundMethod(event.target.value as RefundMethod)} className={inputClass}>
                  {refundMethods.map((method) => (
                    <option key={method}>{method}</option>
                  ))}
                </select>
              </label>
            )}
          </div>
        </section>

        <section className="rounded-xl border border-[#DCE4DC] bg-[#F7F9F7] p-5">
          <h2 className="text-sm font-semibold">What happens when this return is approved</h2>

          <dl className="mt-4 grid gap-5 md:grid-cols-3">
            {[
              { label: "Return value", value: value === null ? "—" : formatReturnCurrency(value), note: line ? `${formatReturnCurrency(line.unitValue)} per unit from the original ${isCustomerReturn ? "invoice (after discount)" : "purchase"}` : "" },
              { label: "Stock", value: stockEffect, note: "" },
              { label: "Money", value: resolutionLabels[type][resolution], note: resolution === "Refund" ? `Paid ${isCustomerReturn ? "out" : "in"} by ${refundMethod}` : "" },
            ].map((item) => (
              <div key={item.label}>
                <dt className="text-xs text-[#718075]">{item.label}</dt>
                <dd className="mt-2 text-sm font-semibold text-[#25382A]">{item.value}</dd>
                {item.note && <dd className="mt-1 text-xs text-[#718075]">{item.note}</dd>}
              </div>
            ))}
          </dl>
        </section>

        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}

        <div className="flex flex-wrap gap-3">
          <button type="submit" className="h-10 rounded-lg bg-[#1E5A3B] px-6 text-xs font-semibold text-white hover:bg-[#174A31]">
            Save return for approval
          </button>
          <Link href="/dashboard/returns" className="inline-flex h-10 items-center rounded-lg border border-[#DCE4DC] px-6 text-xs font-semibold">
            Cancel
          </Link>
        </div>
      </form>
    </div>
  );
}