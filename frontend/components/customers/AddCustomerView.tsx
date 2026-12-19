"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Users } from "lucide-react";

import PageHeader from "@/components/ui/PageHeader";
import {
  customerStore,
  normalizeCustomerPhone,
  type Customer,
  type CustomerStatus,
} from "@/data/customers/customers";
import { getApiErrorMessage } from "@/lib/api/getApiErrorMessage";
import { useCustomerList } from "@/hooks/useCustomerList";
import { useCreateCustomerMutation, useUpdateCustomerMutation } from "@/redux/services/customersApi";

const inputClass =
  "h-11 w-full rounded-lg border border-[#DCE4DC] bg-white px-3 text-sm outline-none focus:border-[#1E5A3B] focus:ring-2 focus:ring-[#1E5A3B]/10";

/**
 * Waits for the customer list from the API before opening a customer for editing,
 * so the form starts with the saved values.
 */
export default function AddCustomerView({ customerId }: { customerId?: string }) {
  const { isLoading } = useCustomerList();
  if (customerId && isLoading) return null;
  return <CustomerForm customerId={customerId} />;
}

function CustomerForm({ customerId }: { customerId?: string }) {
  const router = useRouter();
  // Customers from the API (Module 10), then the browser-saved demo customers.
  const { customers, apiIds } = useCustomerList();
  const [createCustomer, { isLoading: isCreating }] = useCreateCustomerMutation();
  const [updateCustomer, { isLoading: isUpdating }] = useUpdateCustomerMutation();
  const isSaving = isCreating || isUpdating;
  const existing = customers.find((customer) => customer.id === customerId);

  const [name, setName] = useState(existing?.name ?? "");
  const [phone, setPhone] = useState(existing?.phone ?? "");
  const [email, setEmail] = useState(existing?.email ?? "");
  const [area, setArea] = useState(existing?.area ?? "");
  const [address, setAddress] = useState(existing?.address ?? "");
  const [creditLimit, setCreditLimit] = useState(String(existing?.creditLimit ?? 0));
  const [status, setStatus] = useState<CustomerStatus>(existing?.status ?? "Active");
  const [notes, setNotes] = useState(existing?.notes ?? "");
  const [error, setError] = useState("");

  if (customerId && !existing) {
    return (
      <div className="space-y-4">
        <h1 className="text-xl font-semibold">Customer not found</h1>
        <Link href="/dashboard/customers" className="text-sm font-semibold text-[#1E5A3B]">← Back to customers</Link>
      </div>
    );
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    const limit = Number(creditLimit);

    if (name.trim().length < 2) return setError("Please enter the customer's name.");
    if (!/^\+?[0-9\s()-]{7,20}$/.test(phone.trim())) return setError("Please enter a valid phone number.");
    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setError("Please enter a valid email.");
    if (!area.trim()) return setError("Please enter the village / area.");
    if (!Number.isFinite(limit) || limit < 0) return setError("Credit limit must be zero or more.");
    if (
      customers.some(
        (customer) =>
          customer.id !== customerId &&
          normalizeCustomerPhone(customer.phone) === normalizeCustomerPhone(phone)
      )
    ) {
      return setError("Another customer already uses this phone number.");
    }

    const saved: Customer = {
      id: existing?.id ?? crypto.randomUUID(),
      name: name.trim(),
      phone: phone.trim(),
      email: email.trim().toLowerCase() || undefined,
      area: area.trim(),
      address: address.trim() || undefined,
      creditLimit: limit,
      status,
      notes: notes.trim() || undefined,
    };

    // Demo customer that exists only in the browser: edited in the browser as before.
    if (existing && !apiIds.has(existing.id)) {
      const local = customerStore.load();
      customerStore.save(local.map((customer) => (customer.id === saved.id ? saved : customer)));
      router.push(`/dashboard/customers?view=details&id=${encodeURIComponent(saved.id)}`);
      return;
    }

    // Saved in the database. "" clears email, address or notes.
    const body = {
      name: saved.name,
      phone: saved.phone,
      area: saved.area,
      email: saved.email ?? "",
      address: saved.address ?? "",
      creditLimit: saved.creditLimit,
      status: saved.status,
      notes: saved.notes ?? "",
    };

    try {
      const result = existing
        ? await updateCustomer({ id: existing.id, ...body }).unwrap()
        : await createCustomer(body).unwrap();

      router.push(`/dashboard/customers?view=details&id=${encodeURIComponent(result.id)}`);
    } catch (saveError) {
      setError(getApiErrorMessage(saveError));
    }
  }

  const fields = [
    { label: "Full name *", value: name, set: setName, type: "text", placeholder: "Muhammad Ali" },
    { label: "Phone *", value: phone, set: setPhone, type: "tel", placeholder: "0300 1234567" },
    { label: "Email", value: email, set: setEmail, type: "email", placeholder: "optional" },
    { label: "Village / area *", value: area, set: setArea, type: "text", placeholder: "Chakri" },
  ];

  return (
    <div className="w-full space-y-7">
      <PageHeader
        breadcrumbs={[
          { label: "Customers", href: "/dashboard/customers" },
          { label: existing ? "Edit Customer" : "Add Customer" },
        ]}
        eyebrow="Customer Management"
        icon={Users}
        title={existing ? `Edit ${existing.name}` : "Add customer"}
        description="Contact details and how much credit (udhaar) the shop allows."
      />

      <form onSubmit={handleSubmit} className="space-y-5 rounded-xl border border-[#DCE4DC] bg-white p-5 sm:p-7">
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {fields.map((field) => (
            <label key={field.label} className="space-y-2 text-xs font-semibold text-[#667368]">
              <span className="block">{field.label}</span>
              <input type={field.type} required={field.label.endsWith("*")} value={field.value} onChange={(e) => field.set(e.target.value)} placeholder={field.placeholder} className={inputClass} />
            </label>
          ))}
          <label className="space-y-2 text-xs font-semibold text-[#667368] md:col-span-2">
            <span className="block">Address</span>
            <input value={address} onChange={(e) => setAddress(e.target.value)} className={inputClass} />
          </label>
          <label className="space-y-2 text-xs font-semibold text-[#667368]">
            <span className="block">Credit limit (Rs.) *</span>
            <input type="number" min={0} step="1" required value={creditLimit} onChange={(e) => setCreditLimit(e.target.value)} className={inputClass} />
            <span className="block text-[11px] font-normal text-[#849086]">0 = this customer cannot buy on credit.</span>
          </label>
          <label className="space-y-2 text-xs font-semibold text-[#667368]">
            <span className="block">Status</span>
            <select value={status} onChange={(e) => setStatus(e.target.value as CustomerStatus)} className={inputClass}>
              <option value="Active">Active</option>
              <option value="Inactive">Inactive (cannot be selected for new sales)</option>
            </select>
          </label>
          <label className="space-y-2 text-xs font-semibold text-[#667368] md:col-span-2">
            <span className="block">Notes</span>
            <textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full rounded-lg border border-[#DCE4DC] p-3 text-sm outline-none focus:border-[#1E5A3B]" />
          </label>
        </div>

        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}

        <div className="flex flex-wrap justify-end gap-3 border-t border-[#E7EAE5] pt-5">
          <Link href={existing ? `/dashboard/customers?view=details&id=${encodeURIComponent(existing.id)}` : "/dashboard/customers"} className="inline-flex h-11 items-center rounded-lg border border-[#DCE2D9] px-6 text-sm font-semibold">
            Cancel
          </Link>
          <button type="submit" disabled={isSaving} className="h-11 rounded-lg bg-[#1E5A3B] px-6 text-sm font-semibold text-white hover:bg-[#16482F]">
            {existing ? "Save Changes" : "Add Customer"}
          </button>
        </div>
      </form>
    </div>
  );
}