"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

import {
  getExpiryStatus,
  isBatchNumberTaken,
  todayISO,
} from "@/data/inventory/ledger";
import { supplierStore } from "@/data/suppliers/suppliers";
import { useInventory } from "@/hooks/useInventory";
import { useLocalStore } from "@/hooks/useLocalStore";
import { useProducts } from "@/hooks/useProducts";
import { useAuthSession } from "@/hooks/useAuthSession";
import { getApiErrorMessage } from "@/lib/api/getApiErrorMessage";
import { useCreateOpeningBatchMutation } from "@/redux/services/batchesApi";

const inputClass =
  "h-10 w-full rounded-lg border border-[#DCE4DC] bg-white px-3 text-sm text-[#1D2B22] outline-none focus:border-[#1E5A3B] focus:ring-2 focus:ring-[#1E5A3B]/10";

/**
 * Opening stock: batches that were already in the shop before the system was used.
 * New stock from suppliers must be entered as a purchase and received instead.
 * Saved with POST /api/batches (Module 6): the API creates the batch and its opening stock entry.
 */
export default function AddBatchView() {
  const router = useRouter();
  const inventory = useInventory();
  const products = useProducts();
  const suppliers = useLocalStore(supplierStore);
  const { can } = useAuthSession();
  const [createOpeningBatch, { isLoading }] = useCreateOpeningBatchMutation();

  const [productId, setProductId] = useState("");
  const [supplierId, setSupplierId] = useState("");
  const [batchNumber, setBatchNumber] = useState("");
  const [manufacturingDate, setManufacturingDate] = useState("");
  const [expiryDate, setExpiryDate] = useState("");
  const [quantity, setQuantity] = useState("");
  const [unitCost, setUnitCost] = useState("");
  const [error, setError] = useState("");

  const selectedProduct = products.find((product) => product.id === productId);
  const canSeeCost = can("products.cost");

  const expiryNote = !expiryDate
    ? "Enter the expiry date to check the batch."
    : manufacturingDate && expiryDate <= manufacturingDate
      ? "Expiry must be after the manufacturing date."
      : getExpiryStatus(expiryDate) === "Expired"
        ? "This batch is already expired. It will be recorded but cannot be sold."
        : getExpiryStatus(expiryDate) === "Expiring"
          ? "Expiring soon — FEFO will sell this batch before later ones."
          : "Valid batch. It becomes sellable as soon as it is saved.";

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    if (!selectedProduct) {
      setError("Select a product.");
      return;
    }

    try {
      // The supplier is not sent yet: the API links batches to suppliers once Module 8 is connected.
      // The signed-in user is saved as "recorded by" by the API.
      await createOpeningBatch({
        productId,
        batchNumber: batchNumber.trim(),
        manufacturingDate: manufacturingDate || undefined,
        expiryDate,
        quantity: Number(quantity),
        // Roles without cost access do not send it: the API records the product's current cost.
        unitCost: canSeeCost ? Number(unitCost) : undefined,
      }).unwrap();
    } catch (saveError) {
      setError(getApiErrorMessage(saveError));
      return;
    }

    router.push("/dashboard/inventory?view=batches");
  }

  return (
    <div className="w-full space-y-6">
      <div>
        <Link href="/dashboard/inventory?view=batches" className="text-xs font-semibold text-[#1E5A3B] hover:underline">
          ← Back to batches
        </Link>
        <h1 className="mt-3 text-[26px] font-semibold tracking-tight text-[#192B20]">
          Add opening stock batch
        </h1>
        <p className="mt-1 text-xs text-[#718075]">
          Only for stock that was already in the shop. New supplier stock is added by{" "}
          <Link href="/dashboard/purchases?view=new" className="font-semibold text-[#1E5A3B] hover:underline">
            receiving a purchase
          </Link>
          .
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5 rounded-xl border border-[#DCE4DC] bg-white p-5">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          <label className="space-y-2 text-xs font-semibold text-[#667368]">
            <span className="block">Product *</span>
            <select required value={productId} onChange={(e) => setProductId(e.target.value)} className={inputClass}>
              <option value="">Select product</option>
              {products
                .filter((product) => product.isActive)
                .map((product) => (
                  <option key={product.id} value={product.id}>
                    {product.name} {product.pack}
                  </option>
                ))}
            </select>
          </label>

          <label className="space-y-2 text-xs font-semibold text-[#667368]">
            <span className="block">Supplier (if known)</span>
            <select value={supplierId} onChange={(e) => setSupplierId(e.target.value)} className={inputClass}>
              <option value="">Not known</option>
              {suppliers.map((supplier) => (
                <option key={supplier.id} value={supplier.id}>
                  {supplier.name}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-2 text-xs font-semibold text-[#667368]">
            <span className="block">Batch number *</span>
            <input required value={batchNumber} onChange={(e) => setBatchNumber(e.target.value)} placeholder="B-2026-150" className={inputClass} />
            {productId && batchNumber && isBatchNumberTaken(inventory, productId, batchNumber) && (
              <span className="block text-[11px] font-normal text-red-600">This product already has this batch number.</span>
            )}
          </label>

          <label className="space-y-2 text-xs font-semibold text-[#667368]">
            <span className="block">Manufacturing date</span>
            <input type="date" max={todayISO()} value={manufacturingDate} onChange={(e) => setManufacturingDate(e.target.value)} className={inputClass} />
          </label>

          <label className="space-y-2 text-xs font-semibold text-[#667368]">
            <span className="block">Expiry date *</span>
            <input required type="date" value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} className={inputClass} />
          </label>

          <label className="space-y-2 text-xs font-semibold text-[#667368]">
            <span className="block">Quantity in shop *</span>
            <input required type="number" min={1} step={1} value={quantity} onChange={(e) => setQuantity(e.target.value)} className={inputClass} />
          </label>

          {canSeeCost && (
            <label className="space-y-2 text-xs font-semibold text-[#667368]">
              <span className="block">Unit cost *</span>
              <input required type="number" min={0} step="0.01" value={unitCost} onChange={(e) => setUnitCost(e.target.value)} className={inputClass} />
            </label>
          )}
        </div>

        <p className="rounded-lg bg-[#F7F9F7] p-3 text-xs text-[#526858]">{expiryNote}</p>

        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}

        <div className="flex flex-wrap gap-3">
          <button type="submit" disabled={isLoading} className="h-10 rounded-lg bg-[#1E5A3B] px-5 text-xs font-semibold text-white hover:bg-[#174A31]">
            Save batch to stock
          </button>
          <Link href="/dashboard/inventory?view=batches" className="inline-flex h-10 items-center rounded-lg border border-[#DCE4DC] px-5 text-xs font-semibold">
            Cancel
          </Link>
        </div>
      </form>
    </div>
  );
}