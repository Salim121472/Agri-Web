"use client";

import Link from "next/link";
import { ArrowLeft, Pencil, Truck } from "lucide-react";

import PageHeader from "@/components/ui/PageHeader";
import StatusBadge from "@/components/ui/StatusBadge";
import { formatSupplierCurrency } from "@/data/suppliers/suppliers";
import {
  getPurchaseTotal,
  getPaymentStatus,
} from "@/data/purchases/purchases";
import { formatDate } from "@/lib/format";
import { useSuppliers } from "@/hooks/useSuppliers";
import { useSupplierList } from "@/hooks/useSupplierList";
import { usePurchaseList } from "@/hooks/usePurchaseList";
import { useSupplierPaymentList } from "@/hooks/useSupplierPaymentList";
import { useProducts } from "@/hooks/useProducts";
import { useAuthSession } from "@/hooks/useAuthSession";
import { useGetSupplierQuery } from "@/redux/services/suppliersApi";

const statusTones = { Draft: "warning", Received: "success", Cancelled: "neutral" } as const;

export default function SupplierDetailsView({ supplierId }: { supplierId: string }) {
  const supplier = useSuppliers().find((item) => item.id === supplierId);
  const { purchases } = usePurchaseList();
  // Supplier payments from the API (Module 13), reversed ones left out.
  const { activePayments: payments } = useSupplierPaymentList();
  const products = useProducts();
  const { can } = useAuthSession();
  const { isLoading, apiIds } = useSupplierList();
  // Payables and purchase totals are financial data: hidden from Inventory Staff.
  const canSeeMoney = can("payments.view");
  // GET /api/suppliers/:id also sends the approved return credit of each invoice (Module 14).
  const { currentData: details } = useGetSupplierQuery(supplierId, {
    skip: !canSeeMoney || !apiIds.has(supplierId),
  });

  // Wait for the supplier list from the API before saying "not found".
  if (!supplier && isLoading) return null;

  if (!supplier) {
    return (
      <div className="space-y-4">
        <h1 className="text-xl font-semibold">Supplier not found</h1>
        <Link href="/dashboard/suppliers" className="text-sm font-semibold text-[#1E5A3B]">
          ← Back to suppliers
        </Link>
      </div>
    );
  }

  const supplierPurchases = purchases.filter((purchase) => purchase.supplierId === supplier.id);
  const supplierPayments = payments.filter((payment) => payment.supplierId === supplier.id);
  const unpaidInvoices = supplierPurchases
    .filter((purchase) => purchase.status === "Received")
    .reduce((total, purchase) => total + getPurchaseTotal(purchase) - purchase.paidAmount, 0);
  const paidLater = supplierPayments.reduce((total, payment) => total + payment.amount, 0);
  const returnCredit = (details?.purchases ?? []).reduce(
    (total, purchase) => total + purchase.returnCredit,
    0
  );

  return (
    <div className="space-y-7">
      <PageHeader
        breadcrumbs={[
          { label: "Suppliers", href: "/dashboard/suppliers" },
          { label: supplier.name },
        ]}
        eyebrow="Supplier Profile"
        icon={Truck}
        title={supplier.name}
        description={
          canSeeMoney
            ? "Contact details, payable breakdown, products supplied and purchase history."
            : "Contact details and products supplied."
        }
        actions={
          <div className="flex flex-wrap gap-2">
            <Link href="/dashboard/suppliers" className="inline-flex h-11 items-center gap-2 rounded-lg border border-[#DCE2D9] bg-white px-4 text-sm font-semibold text-[#1E5A3B]">
              <ArrowLeft size={16} /> Back
            </Link>
            {can("purchases.view") && (
              <>
                <Link
                  href={`/dashboard/suppliers?view=edit&id=${encodeURIComponent(supplier.id)}`}
                  className="inline-flex h-11 items-center gap-2 rounded-lg border border-[#DCE2D9] bg-white px-4 text-sm font-semibold text-[#1E5A3B]"
                >
                  <Pencil size={16} /> Edit
                </Link>
                {supplier.status === "Active" && (
                  <Link
                    href={`/dashboard/purchases?view=new&supplier=${encodeURIComponent(supplier.id)}`}
                    className="inline-flex h-11 items-center rounded-lg bg-[#1E5A3B] px-4 text-sm font-semibold text-white"
                  >
                    + New purchase
                  </Link>
                )}
              </>
            )}
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className="rounded-xl border border-[#DCE4DC] bg-white p-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-semibold">Contact</h2>
            <StatusBadge tone={supplier.status === "Active" ? "success" : "neutral"}>{supplier.status}</StatusBadge>
          </div>
          <dl className="mt-4 grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
            {[
              ...(supplier.company ? [["Company", supplier.company]] : []),
              ["Phone", supplier.phone],
              ["WhatsApp", supplier.whatsapp],
              ["Email", supplier.email],
              ["Address", supplier.address],
            ].map(([label, value]) => (
              <div key={label}>
                <dt className="text-xs text-[#718075]">{label}</dt>
                <dd className="mt-1 break-words font-semibold">{value || "—"}</dd>
              </div>
            ))}
          </dl>
        </section>

        {canSeeMoney && (
          <section className="rounded-xl border border-[#DCE4DC] bg-white p-5">
            <h2 className="font-semibold">Payable</h2>
            <dl className="mt-4 space-y-2 text-sm">
              {[
                ["Opening payable", supplier.openingPayable],
                ["Unpaid on received invoices", unpaidInvoices],
                ["Paid later (Payments)", -paidLater],
                ...(returnCredit > 0 ? [["Supplier return credit", -returnCredit]] : []),
              ].map(([label, value]) => (
                <div key={label} className="flex justify-between gap-3">
                  <dt className="text-[#58695D]">{label}</dt>
                  <dd className="font-semibold">
                    {Number(value) < 0 ? "− " : ""}
                    {formatSupplierCurrency(Math.abs(Number(value)))}
                  </dd>
                </div>
              ))}
              <div className="flex justify-between gap-3 border-t border-[#E7EAE5] pt-2 text-base">
                <dt className="font-semibold">Current payable</dt>
                <dd className={`font-bold ${supplier.payable > 0 ? "text-[#A56811]" : "text-[#287B4B]"}`}>
                  {formatSupplierCurrency(supplier.payable)}
                </dd>
              </div>
            </dl>
            {supplier.payable > 0 && (
              <Link href="/dashboard/payments?view=suppliers" className="mt-4 inline-block text-xs font-semibold text-[#1E5A3B] hover:underline">
                Record a supplier payment →
              </Link>
            )}
          </section>
        )}
      </div>

      <section className="rounded-xl border border-[#DCE4DC] bg-white p-5">
        <h2 className="font-semibold">Products supplied</h2>
        <p className="mt-1 text-xs text-[#718075]">From received purchases.</p>
        <div className="mt-4 flex flex-wrap gap-2">
          {supplier.productIds.length === 0 && <p className="text-sm text-[#718075]">No products received yet.</p>}
          {supplier.productIds.map((id) => {
            const product = products.find((item) => item.id === id);
            return (
              <Link
                key={id}
                href={`/dashboard/products?view=details&id=${encodeURIComponent(id)}`}
                className="rounded-full border border-[#DCE4DC] bg-[#F7F9F7] px-3 py-1.5 text-xs font-semibold text-[#1E5A3B] hover:border-[#A6C8AE]"
              >
                {product ? `${product.name} ${product.pack}` : "Unknown product"}
              </Link>
            );
          })}
        </div>
      </section>

      {canSeeMoney && (
        <section className="overflow-hidden rounded-xl border border-[#DCE4DC] bg-white">
          <div className="border-b border-[#EDF0EC] p-5">
            <h2 className="font-semibold">Purchase history</h2>
            <p className="mt-1 text-xs text-[#718075]">
              {supplier.purchaseCount} received · total {formatSupplierCurrency(supplier.totalPurchases)}
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="bg-[#F5F7F5]">
                <tr>
                  {["Purchase", "Invoice", "Date", "Total", "Payment", "Status"].map((heading) => (
                    <th key={heading} className="px-4 py-3 text-xs font-semibold text-[#68776C]">{heading}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {supplierPurchases.map((purchase) => (
                  <tr key={purchase.id} className="border-t border-[#EEF1ED]">
                    <td className="px-4 py-4">
                      <Link href={`/dashboard/purchases?view=details&id=${encodeURIComponent(purchase.id)}`} className="font-semibold text-[#1E5A3B] hover:underline">
                        {purchase.purchaseNumber}
                      </Link>
                    </td>
                    <td className="px-4 py-4">{purchase.supplierInvoice}</td>
                    <td className="px-4 py-4">{formatDate(purchase.invoiceDate)}</td>
                    <td className="px-4 py-4 font-semibold">{formatSupplierCurrency(getPurchaseTotal(purchase))}</td>
                    <td className="px-4 py-4">{getPaymentStatus(purchase)}</td>
                    <td className="px-4 py-4"><StatusBadge tone={statusTones[purchase.status]}>{purchase.status}</StatusBadge></td>
                  </tr>
                ))}
                {supplierPurchases.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-sm text-[#718075]">No purchases yet.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}