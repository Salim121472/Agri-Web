"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowLeft, Pencil, PackageCheck, XCircle } from "lucide-react";

import StatusBadge from "@/components/ui/StatusBadge";
import {
  receivePurchase,
  cancelPurchase,
  getPurchaseSubtotal,
  getPurchaseTotal,
  getPaymentStatus,
  formatPurchaseCurrency,
} from "@/data/purchases/purchases";
import { getBatchBalance } from "@/data/inventory/ledger";
import { logAudit } from "@/data/audit-logs/auditLogs";
import { formatDate } from "@/lib/format";
import { getApiErrorMessage } from "@/lib/api/getApiErrorMessage";
import { useInventory } from "@/hooks/useInventory";
import { useProducts } from "@/hooks/useProducts";
import { useAuthSession } from "@/hooks/useAuthSession";
import { usePurchaseList } from "@/hooks/usePurchaseList";
import { useSupplierList } from "@/hooks/useSupplierList";
import { useCancelPurchaseMutation, useReceivePurchaseMutation } from "@/redux/services/purchasesApi";

const statusTones = { Draft: "warning", Received: "success", Cancelled: "neutral" } as const;

export default function PurchasesView({ purchaseId }: { purchaseId: string }) {
  // Purchases and suppliers from the API (Modules 9 and 8), then the browser-saved demo records.
  const { purchases, apiIds, isLoading } = usePurchaseList();
  const { suppliers } = useSupplierList();
  const [receiveOnApi, { isLoading: isReceiving }] = useReceivePurchaseMutation();
  const [cancelOnApi, { isLoading: isCancelling }] = useCancelPurchaseMutation();
  const inventory = useInventory();
  const products = useProducts();
  const { session } = useAuthSession();
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const purchase = purchases.find((item) => item.id === purchaseId);
  const isBusy = isReceiving || isCancelling;

  // Wait for the purchase list from the API before saying "not found".
  if (!purchase && isLoading) return null;

  if (!purchase) {
    return (
      <div className="space-y-4">
        <h1 className="text-xl font-semibold">Purchase not found</h1>
        <Link href="/dashboard/purchases" className="text-sm font-semibold text-[#1E5A3B]">
          ← Back to purchases
        </Link>
      </div>
    );
  }

  const supplier = suppliers.find((item) => item.id === purchase.supplierId);
  const total = getPurchaseTotal(purchase);
  // Batches created when this purchase was received.
  const receivedBatches = inventory.batches.filter((batch) => batch.purchaseId === purchase.id);

  async function handleReceive() {
    setError("");
    setMessage("");

    // Demo purchase that exists only in the browser: received in the browser as before.
    if (!apiIds.has(purchaseId)) {
      const result = receivePurchase(purchaseId, session?.name ?? "Unknown");
      if (result) return setError(result);
      setMessage("Stock received. Batches were created and stock was added to inventory.");
      return;
    }

    // Saved in the database: the API creates the batches and the stock movements.
    try {
      const received = await receiveOnApi(purchaseId).unwrap();
      logAudit(session?.name ?? "Unknown", "Purchase received", `${received.purchaseNumber}: ${received.items.length} batches added to stock`);
      setMessage("Stock received. Batches were created and stock was added to inventory.");
    } catch (receiveError) {
      setError(getApiErrorMessage(receiveError));
    }
  }

  async function handleCancel() {
    setError("");
    setMessage("");

    // Demo purchase that exists only in the browser: cancelled in the browser as before.
    if (!apiIds.has(purchaseId)) {
      const result = cancelPurchase(purchaseId, session?.name ?? "Unknown");
      if (result) return setError(result);
      setMessage("Draft cancelled. No stock or payable was recorded.");
      return;
    }

    try {
      const cancelled = await cancelOnApi({ id: purchaseId }).unwrap();
      logAudit(session?.name ?? "Unknown", "Purchase cancelled", cancelled.purchaseNumber);
      setMessage("Draft cancelled. No stock or payable was recorded.");
    } catch (cancelError) {
      setError(getApiErrorMessage(cancelError));
    }
  }

  return (
    <div className="w-full space-y-6">
      <Link href="/dashboard/purchases" className="inline-flex items-center gap-2 text-xs font-semibold text-[#1E5A3B]">
        <ArrowLeft size={16} /> Back to purchases
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-[26px] font-semibold text-[#192B20]">Purchase {purchase.purchaseNumber}</h1>
          <p className="mt-1 text-xs text-[#718075]">
            {supplier ? (
              <Link href={`/dashboard/suppliers?view=details&id=${encodeURIComponent(supplier.id)}`} className="font-semibold text-[#1E5A3B] hover:underline">
                {supplier.name}
              </Link>
            ) : (
              "Unknown supplier"
            )}{" "}
            · Invoice {purchase.supplierInvoice} · {formatDate(purchase.invoiceDate)}
            {purchase.receivedDate && ` · Received ${formatDate(purchase.receivedDate)}`}
          </p>
        </div>
        <StatusBadge tone={statusTones[purchase.status]}>{purchase.status}</StatusBadge>
      </div>

      {/* Actions for drafts */}
      {purchase.status === "Draft" && (
        <section className="rounded-xl border border-[#F0D9A7] bg-[#FFF8E8] p-5">
          <p className="text-sm font-semibold text-[#8B5E13]">Draft — no stock has been added yet.</p>
          <p className="mt-1 text-xs text-[#8B5E13]">
            Receive it when the goods arrive. Each line becomes a batch, stock goes up, and the unpaid amount is added to the supplier payable.
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <button type="button" onClick={handleReceive} disabled={isBusy} className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#1E5A3B] px-5 text-xs font-semibold text-white">
              <PackageCheck size={16} /> Receive stock
            </button>
            <Link href={`/dashboard/purchases?view=edit&id=${encodeURIComponent(purchase.id)}`} className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#DCE4DC] bg-white px-5 text-xs font-semibold text-[#1E5A3B]">
              <Pencil size={15} /> Edit draft
            </Link>
            <button type="button" onClick={handleCancel} disabled={isBusy} className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#E7C2BD] bg-white px-5 text-xs font-semibold text-[#A34E45]">
              <XCircle size={15} /> Cancel draft
            </button>
          </div>
        </section>
      )}

      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      {message && <p role="status" className="text-sm text-[#1E5A3B]">{message}</p>}

      {/* Items */}
      <section className="overflow-hidden rounded-xl border border-[#DCE4DC] bg-white">
        <div className="border-b border-[#EDF0EC] p-5">
          <h2 className="font-semibold">Items</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="bg-[#F5F7F5]">
              <tr>
                {["Product", "Batch", "Expiry", "Qty", "Unit cost", "Line total", purchase.status === "Received" ? "Batch in stock now" : ""].map((heading) => (
                  <th key={heading} className="px-4 py-3 text-xs text-[#68776C]">{heading}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {purchase.items.map((item) => {
                const product = products.find((entry) => entry.id === item.productId);
                const batch = receivedBatches.find(
                  (entry) => entry.productId === item.productId && entry.batchNumber === item.batchNumber
                );

                return (
                  <tr key={item.id} className="border-t border-[#EDF0EC]">
                    <td className="px-4 py-4">
                      {product ? (
                        <Link href={`/dashboard/products?view=details&id=${encodeURIComponent(product.id)}`} className="font-semibold text-[#1E5A3B] hover:underline">
                          {product.name} {product.pack}
                        </Link>
                      ) : (
                        "Unknown product"
                      )}
                    </td>
                    <td className="px-4 py-4">{item.batchNumber}</td>
                    <td className="px-4 py-4">{formatDate(item.expiryDate)}</td>
                    <td className="px-4 py-4">{item.quantity}</td>
                    <td className="px-4 py-4">{formatPurchaseCurrency(item.unitCost)}</td>
                    <td className="px-4 py-4 font-semibold">{formatPurchaseCurrency(item.quantity * item.unitCost)}</td>
                    <td className="px-4 py-4">{batch ? getBatchBalance(batch.id, inventory.movements) : ""}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <dl className="space-y-1 border-t border-[#EDF0EC] p-5 text-right text-sm">
          <div>Items: {formatPurchaseCurrency(getPurchaseSubtotal(purchase))}</div>
          <div>Discount: − {formatPurchaseCurrency(purchase.discount)}</div>
          <div>Freight / other: + {formatPurchaseCurrency(purchase.additionalCosts)}</div>
          <div className="text-lg font-bold">Total: {formatPurchaseCurrency(total)}</div>
          <div>
            Paid with invoice: {formatPurchaseCurrency(purchase.paidAmount)} ({getPaymentStatus(purchase)})
          </div>
          {purchase.status === "Received" && (
            <div className="font-semibold text-[#A56811]">
              Added to supplier payable: {formatPurchaseCurrency(total - purchase.paidAmount)}
            </div>
          )}
        </dl>
      </section>

      {purchase.notes && (
        <p className="rounded-xl border border-[#DCE4DC] bg-white p-5 text-sm">
          <strong>Notes:</strong> {purchase.notes}
        </p>
      )}

      {purchase.status === "Received" && (
        <Link href="/dashboard/inventory?view=batches" className="inline-block text-sm font-semibold text-[#1E5A3B] hover:underline">
          View batches in Batches &amp; Expiry →
        </Link>
      )}
    </div>
  );
}