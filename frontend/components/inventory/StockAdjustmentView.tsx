"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

import {
  adjustmentTypes,
  getBatchRows,
  recordAdjustment,
  type AdjustmentType,
} from "@/data/inventory/ledger";
import { formatDate } from "@/lib/format";
import { useInventory } from "@/hooks/useInventory";
import { useProducts } from "@/hooks/useProducts";
import { useAuthSession } from "@/hooks/useAuthSession";
import { getApiErrorMessage } from "@/lib/api/getApiErrorMessage";
import { useGetBatchesQuery } from "@/redux/services/batchesApi";
import { useCreateAdjustmentMutation } from "@/redux/services/inventoryApi";

const inputClass =
  "h-10 w-full rounded-lg border border-[#DCE4DC] bg-white px-3 text-sm text-[#1D2B22] outline-none focus:border-[#1E5A3B] focus:ring-2 focus:ring-[#1E5A3B]/10";

/**
 * Damaged, expired and count-correction stock changes. Each one becomes a ledger movement.
 * Batches saved in the database are adjusted with POST /api/inventory/adjustments (Module 7).
 * Batches that exist only in the browser (from purchases received before Module 9 is
 * connected) are still adjusted in the browser ledger.
 */
export default function StockAdjustmentView() {
  const router = useRouter();
  const inventory = useInventory();
  const products = useProducts();
  const { session, can } = useAuthSession();
  const [createAdjustment, { isLoading }] = useCreateAdjustmentMutation();
  // Same cached list useInventory() loads, so no extra request.
  const { data: apiBatches } = useGetBatchesQuery(undefined, { skip: !can("inventory.view") });

  const [productId, setProductId] = useState("");
  const [batchId, setBatchId] = useState("");
  const [type, setType] = useState<AdjustmentType>("Damaged");
  const [direction, setDirection] = useState<"remove" | "add">("remove");
  const [quantity, setQuantity] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");

  const batches = productId ? getBatchRows(inventory, productId) : [];
  const batch = batches.find((item) => item.id === batchId);

  // Damaged and expired stock can only be removed; corrections can go either way.
  const canAdd = type === "Stock count correction" || type === "Other";
  const change = (canAdd && direction === "add" ? 1 : -1) * (Number(quantity) || 0);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    if (apiBatches?.some((item) => item.id === batchId)) {
      try {
        // The API checks the rules, saves the signed-in user and creates the ADJ- reference.
        await createAdjustment({ batchId, type, quantity: change, reason: reason.trim() }).unwrap();
      } catch (saveError) {
        setError(getApiErrorMessage(saveError));
        return;
      }

      router.push("/dashboard/inventory?view=adjustments");
      return;
    }

    const result = recordAdjustment({
      batchId,
      type,
      quantity: change,
      reason,
      recordedBy: session?.name ?? "Unknown",
    });

    if ("error" in result) {
      setError(result.error);
      return;
    }

    router.push("/dashboard/inventory?view=adjustments");
  }

  return (
    <div className="w-full space-y-6">
      <div>
        <Link href="/dashboard/inventory?view=adjustments" className="text-xs font-semibold text-[#1E5A3B] hover:underline">
          ← Back to adjustments
        </Link>
        <h1 className="mt-3 text-[26px] font-semibold tracking-tight text-[#192B20]">
          New stock adjustment
        </h1>
        <p className="mt-1 text-xs text-[#718075]">
          Record damaged, expired or miscounted stock against a specific batch. Stock is never edited directly.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5 rounded-xl border border-[#DCE4DC] bg-white p-5">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <label className="space-y-2 text-xs font-semibold text-[#667368]">
            <span className="block">Product *</span>
            <select
              required
              value={productId}
              onChange={(e) => {
                setProductId(e.target.value);
                setBatchId("");
              }}
              className={inputClass}
            >
              <option value="">Select product</option>
              {products.map((product) => (
                <option key={product.id} value={product.id}>
                  {product.name} {product.pack}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-2 text-xs font-semibold text-[#667368]">
            <span className="block">Batch *</span>
            <select required value={batchId} disabled={!productId} onChange={(e) => setBatchId(e.target.value)} className={`${inputClass} disabled:bg-[#F5F7F5]`}>
              <option value="">{productId && batches.length === 0 ? "No batches for this product" : "Select batch"}</option>
              {batches.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.batchNumber} · {item.balance} in stock · exp {formatDate(item.expiryDate)} ({item.status})
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-2 text-xs font-semibold text-[#667368]">
            <span className="block">Adjustment type *</span>
            <select
              value={type}
              onChange={(e) => {
                setType(e.target.value as AdjustmentType);
                setDirection("remove");
              }}
              className={inputClass}
            >
              {adjustmentTypes.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-2 text-xs font-semibold text-[#667368]">
              <span className="block">Direction</span>
              <select
                value={canAdd ? direction : "remove"}
                disabled={!canAdd}
                onChange={(e) => setDirection(e.target.value as "remove" | "add")}
                className={`${inputClass} disabled:bg-[#F5F7F5]`}
              >
                <option value="remove">Remove stock</option>
                <option value="add">Add stock</option>
              </select>
            </label>

            <label className="space-y-2 text-xs font-semibold text-[#667368]">
              <span className="block">Quantity *</span>
              <input required type="number" min={1} step={1} value={quantity} onChange={(e) => setQuantity(e.target.value)} className={inputClass} />
            </label>
          </div>

          <label className="space-y-2 text-xs font-semibold text-[#667368] md:col-span-2">
            <span className="block">Reason *</span>
            <textarea
              required
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. 3 bottles leaked during unloading"
              className="w-full rounded-lg border border-[#DCE4DC] p-3 text-sm outline-none focus:border-[#1E5A3B]"
            />
          </label>
        </div>

        {batch && (
          <div className="grid grid-cols-3 gap-3 rounded-lg bg-[#F7F9F7] p-4 text-sm">
            <div>
              <p className="text-xs text-[#718075]">Batch balance now</p>
              <p className="mt-1 font-bold">{batch.balance}</p>
            </div>
            <div>
              <p className="text-xs text-[#718075]">Change</p>
              <p className={`mt-1 font-bold ${change < 0 ? "text-[#C15143]" : "text-[#287B4B]"}`}>
                {change > 0 ? `+${change}` : change}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#718075]">Balance after</p>
              <p className={`mt-1 font-bold ${batch.balance + change < 0 ? "text-red-600" : ""}`}>
                {batch.balance + change}
              </p>
            </div>
          </div>
        )}

        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}

        <div className="flex flex-wrap gap-3">
          <button type="submit" disabled={isLoading} className="h-10 rounded-lg bg-[#1E5A3B] px-5 text-xs font-semibold text-white hover:bg-[#174A31]">
            Record adjustment
          </button>
          <Link href="/dashboard/inventory?view=adjustments" className="inline-flex h-10 items-center rounded-lg border border-[#DCE4DC] px-5 text-xs font-semibold">
            Cancel
          </Link>
        </div>
      </form>
    </div>
  );
}