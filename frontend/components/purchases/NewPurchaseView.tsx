"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2 } from "lucide-react";

import {
  purchaseStore,
  saveDraftPurchase,
  receivePurchase,
  nextPurchaseNumber,
  getPurchaseSubtotal,
  getPurchaseTotal,
  formatPurchaseCurrency,
  type Purchase,
} from "@/data/purchases/purchases";
import { supplierStore } from "@/data/suppliers/suppliers";
import { todayISO } from "@/data/inventory/ledger";
import { useLocalStore } from "@/hooks/useLocalStore";
import { useProducts } from "@/hooks/useProducts";
import { useAuthSession } from "@/hooks/useAuthSession";

const inputClass =
  "h-10 w-full rounded-lg border border-[#DCE4DC] bg-white px-3 text-sm outline-none focus:border-[#1E5A3B] focus:ring-2 focus:ring-[#1E5A3B]/10";

type ItemDraft = {
  id: string;
  productId: string;
  quantity: string;
  unitCost: string;
  batchNumber: string;
  manufacturingDate: string;
  expiryDate: string;
};

type Props = {
  /** Edit this draft. Empty = new purchase. */
  purchaseId?: string;
  /** Pre-selected supplier (from the supplier page). */
  supplierId?: string;
};

const emptyItem = (): ItemDraft => ({
  id: crypto.randomUUID(),
  productId: "",
  quantity: "",
  unitCost: "",
  batchNumber: "",
  manufacturingDate: "",
  expiryDate: "",
});

export default function NewPurchaseView({ purchaseId, supplierId: presetSupplier }: Props) {
  const router = useRouter();
  const purchases = useLocalStore(purchaseStore);
  const suppliers = useLocalStore(supplierStore);
  const products = useProducts();
  const { session } = useAuthSession();

  const existing = purchases.find((purchase) => purchase.id === purchaseId);

  const [supplierId, setSupplierId] = useState(existing?.supplierId ?? presetSupplier ?? "");
  const [supplierInvoice, setSupplierInvoice] = useState(existing?.supplierInvoice ?? "");
  const [invoiceDate, setInvoiceDate] = useState(existing?.invoiceDate ?? todayISO());
  const [discount, setDiscount] = useState(String(existing?.discount ?? 0));
  const [additionalCosts, setAdditionalCosts] = useState(String(existing?.additionalCosts ?? 0));
  const [paidAmount, setPaidAmount] = useState(String(existing?.paidAmount ?? 0));
  const [notes, setNotes] = useState(existing?.notes ?? "");
  const [items, setItems] = useState<ItemDraft[]>(
    existing
      ? existing.items.map((item) => ({
          id: item.id,
          productId: item.productId,
          quantity: String(item.quantity),
          unitCost: String(item.unitCost),
          batchNumber: item.batchNumber,
          manufacturingDate: item.manufacturingDate ?? "",
          expiryDate: item.expiryDate,
        }))
      : [emptyItem()]
  );
  const [error, setError] = useState("");

  if (purchaseId && (!existing || existing.status !== "Draft")) {
    return (
      <div className="space-y-4">
        <h1 className="text-xl font-semibold">Only draft purchases can be edited</h1>
        <Link href="/dashboard/purchases" className="text-sm font-semibold text-[#1E5A3B]">
          ← Back to purchases
        </Link>
      </div>
    );
  }

  function updateItem(id: string, key: keyof ItemDraft, value: string) {
    setItems((current) =>
      current.map((item) => {
        if (item.id !== id) return item;
        const next = { ...item, [key]: value };

        // Suggest the product's current cost when a product is chosen.
        if (key === "productId" && !item.unitCost) {
          const product = products.find((entry) => entry.id === value);
          if (product) next.unitCost = String(product.costPrice);
        }

        return next;
      })
    );
  }

  const purchase: Purchase = {
    id: existing?.id ?? crypto.randomUUID(),
    purchaseNumber: existing?.purchaseNumber ?? nextPurchaseNumber(purchases),
    supplierId,
    invoiceDate,
    supplierInvoice: supplierInvoice.trim(),
    status: "Draft",
    discount: Number(discount) || 0,
    additionalCosts: Number(additionalCosts) || 0,
    paidAmount: Number(paidAmount) || 0,
    notes: notes.trim() || undefined,
    items: items.map((item) => ({
      id: item.id,
      productId: item.productId,
      quantity: Number(item.quantity),
      unitCost: Number(item.unitCost),
      batchNumber: item.batchNumber.trim(),
      manufacturingDate: item.manufacturingDate || undefined,
      expiryDate: item.expiryDate,
    })),
  };

  function handleSubmit(event: FormEvent<HTMLFormElement>, receiveNow: boolean) {
    event.preventDefault();
    setError("");

    const saveError = saveDraftPurchase(purchase, session?.name);
    if (saveError) return setError(saveError);

    if (receiveNow) {
      const receiveError = receivePurchase(purchase.id, session?.name ?? "Unknown");
      if (receiveError) return setError(receiveError);
    }

    router.push(`/dashboard/purchases?view=details&id=${encodeURIComponent(purchase.id)}`);
  }

  const subtotal = getPurchaseSubtotal({ items: purchase.items.filter((item) => item.quantity > 0) });
  const total = getPurchaseTotal({ ...purchase, items: purchase.items.filter((item) => item.quantity > 0) });

  return (
    <div className="w-full space-y-6">
      <div>
        <Link href="/dashboard/purchases" className="text-xs font-semibold text-[#1E5A3B] hover:underline">
          ← Back to purchases
        </Link>
        <h1 className="mt-3 text-[26px] font-semibold tracking-tight text-[#192B20]">
          {existing ? `Edit draft ${existing.purchaseNumber}` : `New purchase ${purchase.purchaseNumber}`}
        </h1>
        <p className="mt-1 text-xs text-[#718075]">
          Save as a draft while the goods are on the way. Receive it when the stock arrives — that creates the batches.
        </p>
      </div>

      <form onSubmit={(event) => handleSubmit(event, false)} className="space-y-5">
        {/* Invoice */}
        <section className="rounded-xl border border-[#DCE4DC] bg-white p-5">
          <h2 className="mb-4 text-sm font-semibold">Supplier invoice</h2>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <label className="space-y-2 text-xs font-semibold text-[#667368]">
              <span className="block">Supplier *</span>
              <select required value={supplierId} onChange={(e) => setSupplierId(e.target.value)} className={inputClass}>
                <option value="">Select supplier</option>
                {suppliers
                  .filter((supplier) => supplier.status === "Active" || supplier.id === supplierId)
                  .map((supplier) => (
                    <option key={supplier.id} value={supplier.id}>{supplier.name}</option>
                  ))}
              </select>
              <Link href="/dashboard/suppliers?view=new" className="block text-[11px] font-semibold text-[#1E5A3B] hover:underline">
                + Add a new supplier
              </Link>
            </label>
            <label className="space-y-2 text-xs font-semibold text-[#667368]">
              <span className="block">Supplier invoice no. *</span>
              <input required value={supplierInvoice} onChange={(e) => setSupplierInvoice(e.target.value)} placeholder="AG-8821" className={inputClass} />
            </label>
            <label className="space-y-2 text-xs font-semibold text-[#667368]">
              <span className="block">Invoice date *</span>
              <input required type="date" max={todayISO()} value={invoiceDate} onChange={(e) => setInvoiceDate(e.target.value)} className={inputClass} />
            </label>
          </div>
        </section>

        {/* Items */}
        <section className="rounded-xl border border-[#DCE4DC] bg-white p-5">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 className="text-sm font-semibold">Products and batches</h2>
            <button
              type="button"
              onClick={() => setItems((current) => [...current, emptyItem()])}
              className="inline-flex items-center gap-1 rounded-lg border border-[#DCE4DC] px-3 py-2 text-xs font-semibold text-[#1E5A3B]"
            >
              <Plus size={14} /> Add line
            </button>
          </div>

          <div className="space-y-4">
            {items.map((item, index) => (
              <div key={item.id} className="rounded-lg border border-[#E7EAE5] bg-[#FAFBFA] p-4">
                <div className="mb-3 flex items-center justify-between">
                  <p className="text-xs font-semibold text-[#526858]">Line {index + 1}</p>
                  {items.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setItems((current) => current.filter((entry) => entry.id !== item.id))}
                      aria-label={`Remove line ${index + 1}`}
                      className="rounded p-1 text-red-600 hover:bg-red-50"
                    >
                      <Trash2 size={15} />
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-6">
                  <label className="space-y-1 text-xs xl:col-span-2">
                    <span className="block font-medium">Product *</span>
                    <select required value={item.productId} onChange={(e) => updateItem(item.id, "productId", e.target.value)} className={inputClass}>
                      <option value="">Select product</option>
                      {products
                        .filter((product) => product.isActive || product.id === item.productId)
                        .map((product) => (
                          <option key={product.id} value={product.id}>{product.name} {product.pack}</option>
                        ))}
                    </select>
                  </label>
                  <label className="space-y-1 text-xs">
                    <span className="block font-medium">Quantity *</span>
                    <input required type="number" min={1} step={1} value={item.quantity} onChange={(e) => updateItem(item.id, "quantity", e.target.value)} className={inputClass} />
                  </label>
                  <label className="space-y-1 text-xs">
                    <span className="block font-medium">Unit cost *</span>
                    <input required type="number" min={0} step="0.01" value={item.unitCost} onChange={(e) => updateItem(item.id, "unitCost", e.target.value)} className={inputClass} />
                  </label>
                  <label className="space-y-1 text-xs xl:col-span-2">
                    <span className="block font-medium">Batch number *</span>
                    <input required value={item.batchNumber} onChange={(e) => updateItem(item.id, "batchNumber", e.target.value)} placeholder="B-2027-010" className={inputClass} />
                  </label>
                  <label className="space-y-1 text-xs xl:col-span-2">
                    <span className="block font-medium">Manufacturing date</span>
                    <input type="date" max={todayISO()} value={item.manufacturingDate} onChange={(e) => updateItem(item.id, "manufacturingDate", e.target.value)} className={inputClass} />
                  </label>
                  <label className="space-y-1 text-xs xl:col-span-2">
                    <span className="block font-medium">Expiry date *</span>
                    <input required type="date" min={todayISO()} value={item.expiryDate} onChange={(e) => updateItem(item.id, "expiryDate", e.target.value)} className={inputClass} />
                  </label>
                  <div className="flex items-end text-xs text-[#526858] xl:col-span-2">
                    Line total:{" "}
                    <strong className="ml-1">
                      {formatPurchaseCurrency((Number(item.quantity) || 0) * (Number(item.unitCost) || 0))}
                    </strong>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Totals and payment */}
        <section className="grid grid-cols-1 gap-4 rounded-xl border border-[#DCE4DC] bg-white p-5 md:grid-cols-2">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <label className="space-y-1 text-xs">
              <span className="block font-medium">Discount</span>
              <input type="number" min={0} step="0.01" value={discount} onChange={(e) => setDiscount(e.target.value)} className={inputClass} />
            </label>
            <label className="space-y-1 text-xs">
              <span className="block font-medium">Freight / other costs</span>
              <input type="number" min={0} step="0.01" value={additionalCosts} onChange={(e) => setAdditionalCosts(e.target.value)} className={inputClass} />
            </label>
            <label className="space-y-1 text-xs">
              <span className="block font-medium">Paid now</span>
              <input type="number" min={0} step="0.01" value={paidAmount} onChange={(e) => setPaidAmount(e.target.value)} className={inputClass} />
            </label>
            <label className="space-y-1 text-xs sm:col-span-3">
              <span className="block font-medium">Notes</span>
              <input value={notes} onChange={(e) => setNotes(e.target.value)} className={inputClass} />
            </label>
          </div>

          <dl className="space-y-2 rounded-lg bg-[#F7F9F7] p-4 text-sm">
            <div className="flex justify-between"><dt>Items</dt><dd>{formatPurchaseCurrency(subtotal)}</dd></div>
            <div className="flex justify-between"><dt>Discount</dt><dd>− {formatPurchaseCurrency(Number(discount) || 0)}</dd></div>
            <div className="flex justify-between"><dt>Freight / other</dt><dd>+ {formatPurchaseCurrency(Number(additionalCosts) || 0)}</dd></div>
            <div className="flex justify-between border-t border-[#DCE4DC] pt-2 font-bold"><dt>Invoice total</dt><dd>{formatPurchaseCurrency(total)}</dd></div>
            <div className="flex justify-between text-[#A56811]"><dt>Adds to supplier payable</dt><dd>{formatPurchaseCurrency(Math.max(0, total - (Number(paidAmount) || 0)))}</dd></div>
          </dl>
        </section>

        {error && <p role="alert" className="rounded-lg bg-[#FFF1E5] px-4 py-3 text-sm text-[#97571B]">{error}</p>}

        <div className="flex flex-wrap justify-end gap-3">
          <Link href="/dashboard/purchases" className="inline-flex h-11 items-center rounded-lg border border-[#DCE4DC] px-5 text-sm font-semibold">
            Cancel
          </Link>
          <button type="submit" className="h-11 rounded-lg border border-[#1E5A3B] bg-white px-5 text-sm font-semibold text-[#1E5A3B]">
            Save as draft
          </button>
          <button
            type="button"
            onClick={(event) => handleSubmit(event as unknown as FormEvent<HTMLFormElement>, true)}
            className="h-11 rounded-lg bg-[#1E5A3B] px-5 text-sm font-semibold text-white hover:bg-[#174A31]"
          >
            Save &amp; receive stock
          </button>
        </div>
      </form>
    </div>
  );
}