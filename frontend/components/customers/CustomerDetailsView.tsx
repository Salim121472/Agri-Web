"use client";

import Link from "next/link";
import { ArrowLeft, Pencil, Users } from "lucide-react";

import PageHeader from "@/components/ui/PageHeader";
import StatusBadge from "@/components/ui/StatusBadge";
import { formatCustomerCurrency } from "@/data/customers/customers";
import { formatDate } from "@/lib/format";
import { useCustomers } from "@/hooks/useBusinessData";
import { useCustomerList } from "@/hooks/useCustomerList";
import { useAuthSession } from "@/hooks/useAuthSession";
import { useGetCustomerQuery } from "@/redux/services/customersApi";

export default function CustomerDetailsView({ customerId }: { customerId: string }) {
  const customer = useCustomers().find((item) => item.id === customerId);
  const { can } = useAuthSession();
  // GET /api/customers/:id sends every sale of this customer, newest first.
  const { currentData: details, isFetching } = useGetCustomerQuery(customerId, { skip: !customer });
  const sales = details?.sales ?? [];
  const { isLoading } = useCustomerList();

  // Wait for the customer list from the API before saying "not found".
  if (!customer && isLoading) return null;

  if (!customer) {
    return (
      <div className="space-y-4">
        <h1 className="text-xl font-semibold">Customer not found</h1>
        <Link href="/dashboard/customers" className="text-sm font-semibold text-[#1E5A3B]">← Back to customers</Link>
      </div>
    );
  }

  const available = Math.max(0, customer.creditLimit - customer.outstanding);

  return (
    <div className="space-y-7">
      <PageHeader
        breadcrumbs={[
          { label: "Customers", href: "/dashboard/customers" },
          { label: customer.name },
        ]}
        eyebrow="Customer Profile"
        icon={Users}
        title={customer.name}
        description="Contact, credit balance and purchase history."
        actions={
          <div className="flex flex-wrap gap-2">
            <Link href="/dashboard/customers" className="inline-flex h-11 items-center gap-2 rounded-lg border border-[#DCE2D9] bg-white px-4 text-sm font-semibold text-[#1E5A3B]">
              <ArrowLeft size={16} /> Back
            </Link>
            <Link href={`/dashboard/customers?view=edit&id=${encodeURIComponent(customer.id)}`} className="inline-flex h-11 items-center gap-2 rounded-lg border border-[#DCE2D9] bg-white px-4 text-sm font-semibold text-[#1E5A3B]">
              <Pencil size={16} /> Edit
            </Link>
            <Link href={`/dashboard/credit-ledger?customer=${encodeURIComponent(customer.id)}`} className="inline-flex h-11 items-center rounded-lg bg-[#1E5A3B] px-4 text-sm font-semibold text-white">
              Credit ledger
            </Link>
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className="rounded-xl border border-[#DCE4DC] bg-white p-5">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">Contact</h2>
            <StatusBadge tone={customer.status === "Active" ? "success" : "neutral"}>{customer.status}</StatusBadge>
          </div>
          <dl className="mt-4 grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
            {[
              ["Phone", customer.phone],
              ["Email", customer.email],
              ["Village / area", customer.area],
              ["Address", customer.address],
              ["Notes", customer.notes],
            ].map(([label, value]) => (
              <div key={label}>
                <dt className="text-xs text-[#718075]">{label}</dt>
                <dd className="mt-1 break-words font-semibold">{value || "—"}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="rounded-xl border border-[#DCE4DC] bg-white p-5">
          <h2 className="font-semibold">Credit &amp; purchases</h2>
          <dl className="mt-4 grid grid-cols-2 gap-4 text-sm">
            {[
              ["Outstanding", formatCustomerCurrency(customer.outstanding)],
              ["Credit limit", formatCustomerCurrency(customer.creditLimit)],
              ["Credit available", formatCustomerCurrency(available)],
              ["Next due date", customer.nextDueDate ? formatDate(customer.nextDueDate) : "—"],
              ["Total purchases", formatCustomerCurrency(customer.totalPurchases)],
              ["Last purchase", customer.lastPurchase ? formatDate(customer.lastPurchase) : "—"],
            ].map(([label, value]) => (
              <div key={label}>
                <dt className="text-xs text-[#718075]">{label}</dt>
                <dd className="mt-1 font-bold">{value}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>

      <section className="overflow-hidden rounded-xl border border-[#DCE4DC] bg-white">
        <div className="border-b border-[#EDF0EC] p-5">
          <h2 className="font-semibold">Purchase history</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="bg-[#F5F7F5]">
              <tr>
                {["Invoice", "Date", "Items", "Total", "Payment", "Status"].map((heading) => (
                  <th key={heading} className="px-4 py-3 text-xs font-semibold text-[#68776C]">{heading}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {sales.map((sale) => (
                <tr key={sale.id} className="border-t border-[#EEF1ED]">
                  <td className="px-4 py-4">
                    {/* Roles without POS access (Accountant) cannot open the receipt. */}
                    {can("pos.use") ? (
                      <Link href={`/dashboard/pos?view=sales&id=${encodeURIComponent(sale.id)}`} className="font-semibold text-[#1E5A3B] hover:underline">
                        {sale.invoiceNumber}
                      </Link>
                    ) : (
                      <span className="font-semibold">{sale.invoiceNumber}</span>
                    )}
                  </td>
                  <td className="px-4 py-4">{formatDate(sale.date)}</td>
                  <td className="px-4 py-4">{sale.itemCount}</td>
                  <td className="px-4 py-4 font-semibold">{formatCustomerCurrency(sale.total)}</td>
                  <td className="px-4 py-4">{sale.paymentMethod}</td>
                  <td className="px-4 py-4">
                    <StatusBadge tone={sale.status === "Completed" ? "success" : "neutral"}>{sale.status}</StatusBadge>
                  </td>
                </tr>
              ))}
              {sales.length === 0 && (
                <tr><td colSpan={6} className="py-10 text-center text-sm text-[#718075]">{isFetching ? "Loading purchase history..." : "No sales recorded for this customer yet."}</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}