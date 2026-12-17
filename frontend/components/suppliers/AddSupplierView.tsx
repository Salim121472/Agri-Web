"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Truck } from "lucide-react";

import PageHeader from "@/components/ui/PageHeader";
import {
  supplierStore,
  type Supplier,
  type SupplierStatus,
} from "@/data/suppliers/suppliers";
import { useSupplierList } from "@/hooks/useSupplierList";
import { getApiErrorMessage } from "@/lib/api/getApiErrorMessage";
import { useCreateSupplierMutation, useUpdateSupplierMutation } from "@/redux/services/suppliersApi";

const inputClass =
  "h-11 w-full rounded-lg border border-[#DCE4DC] bg-white px-3 text-sm outline-none focus:border-[#1E5A3B] focus:ring-2 focus:ring-[#1E5A3B]/10";

type Props = {
  /** When set, the form edits this supplier. */
  supplierId?: string;
};

/**
 * Add / edit supplier. New suppliers are saved with POST /api/suppliers (Module 8),
 * suppliers in the database are edited with PATCH /api/suppliers/:id. Demo suppliers
 * that exist only in the browser are still edited in the browser.
 */
export default function AddSupplierView({ supplierId }: Props) {
  const router = useRouter();
  const { suppliers, apiIds, isLoading } = useSupplierList();
  const existing = suppliers.find((supplier) => supplier.id === supplierId);
  const [createSupplier, { isLoading: creating }] = useCreateSupplierMutation();
  const [updateSupplier, { isLoading: updating }] = useUpdateSupplierMutation();

  const [name, setName] = useState(existing?.name ?? "");
  const [phone, setPhone] = useState(existing?.phone ?? "");
  const [whatsapp, setWhatsapp] = useState(existing?.whatsapp ?? "");
  const [email, setEmail] = useState(existing?.email ?? "");
  const [address, setAddress] = useState(existing?.address ?? "");
  const [openingPayable, setOpeningPayable] = useState(String(existing?.openingPayable ?? 0));
  const [status, setStatus] = useState<SupplierStatus>(existing?.status ?? "Active");
  const [error, setError] = useState("");

  // The supplier list arrives from the API after the form opens: fill the form once it is there.
  const [filledFor, setFilledFor] = useState(existing?.id ?? "");
  if (existing && filledFor !== existing.id) {
    setFilledFor(existing.id);
    setName(existing.name);
    setPhone(existing.phone);
    setWhatsapp(existing.whatsapp ?? "");
    setEmail(existing.email ?? "");
    setAddress(existing.address ?? "");
    setOpeningPayable(String(existing.openingPayable));
    setStatus(existing.status);
  }

  // Wait for the list before saying "not found".
  if (supplierId && !existing && isLoading) return null;

  if (supplierId && !existing) {
    return (
      <div className="space-y-4">
        <h1 className="text-xl font-semibold">Supplier not found</h1>
        <Link href="/dashboard/suppliers" className="text-sm font-semibold text-[#1E5A3B]">
          ← Back to suppliers
        </Link>
      </div>
    );
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    const cleanName = name.trim();
    const payable = Number(openingPayable);
    const phonePattern = /^\+?[0-9\s()-]{7,20}$/;

    if (cleanName.length < 2) return setError("Please enter a valid supplier name.");
    if (!phonePattern.test(phone.trim())) return setError("Please enter a valid phone number.");
    if (whatsapp.trim() && !phonePattern.test(whatsapp.trim())) {
      return setError("Please enter a valid WhatsApp number.");
    }
    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      return setError("Please enter a valid email address.");
    }
    if (openingPayable.trim() === "" || !Number.isFinite(payable) || payable < 0) {
      return setError("Opening payable must be zero or greater.");
    }
    if (
      suppliers.some(
        (supplier) =>
          supplier.id !== supplierId &&
          supplier.name.toLowerCase() === cleanName.toLowerCase()
      )
    ) {
      return setError("A supplier with this name already exists.");
    }

    const saved: Supplier = {
      id: existing?.id ?? crypto.randomUUID(),
      name: cleanName,
      phone: phone.trim(),
      whatsapp: whatsapp.trim() || undefined,
      email: email.trim().toLowerCase() || undefined,
      address: address.trim() || undefined,
      openingPayable: payable,
      status,
    };

    // Demo supplier that exists only in the browser: edited in the browser as before.
    if (existing && !apiIds.has(existing.id)) {
      const local = supplierStore.load();
      supplierStore.save(local.map((supplier) => (supplier.id === saved.id ? saved : supplier)));
      router.push(`/dashboard/suppliers?view=details&id=${encodeURIComponent(saved.id)}`);
      return;
    }

    // "" clears WhatsApp, email or address in the database.
    const body = {
      name: saved.name,
      phone: saved.phone,
      whatsapp: saved.whatsapp ?? "",
      email: saved.email ?? "",
      address: saved.address ?? "",
      openingPayable: saved.openingPayable,
      status: saved.status,
    };

    try {
      const result = existing
        ? await updateSupplier({ id: existing.id, ...body }).unwrap()
        : await createSupplier(body).unwrap();

      router.push(`/dashboard/suppliers?view=details&id=${encodeURIComponent(result.id)}`);
    } catch (saveError) {
      setError(getApiErrorMessage(saveError));
    }
  }

  const fields = [
    { label: "Supplier name *", value: name, set: setName, placeholder: "ABC Agro Chemicals", type: "text" },
    { label: "Phone *", value: phone, set: setPhone, placeholder: "0300 1234567", type: "tel" },
    { label: "WhatsApp", value: whatsapp, set: setWhatsapp, placeholder: "0300 1234567", type: "tel" },
    { label: "Email", value: email, set: setEmail, placeholder: "sales@abcagro.pk", type: "email" },
  ];

  return (
    <div className="w-full space-y-7">
      <PageHeader
        breadcrumbs={[
          { label: "Suppliers", href: "/dashboard/suppliers" },
          { label: existing ? "Edit Supplier" : "Add Supplier" },
        ]}
        eyebrow="Supplier Management"
        icon={Truck}
        title={existing ? `Edit ${existing.name}` : "Add supplier"}
        description="Contact details and any amount already owed before using the system."
      />

      <form onSubmit={handleSubmit} className="space-y-5 rounded-xl border border-[#DCE4DC] bg-white p-5 sm:p-7">
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {fields.map((field) => (
            <label key={field.label} className="space-y-2 text-xs font-semibold text-[#667368]">
              <span className="block">{field.label}</span>
              <input
                type={field.type}
                required={field.label.endsWith("*")}
                value={field.value}
                onChange={(event) => field.set(event.target.value)}
                placeholder={field.placeholder}
                className={inputClass}
              />
            </label>
          ))}

          <label className="space-y-2 text-xs font-semibold text-[#667368] md:col-span-2">
            <span className="block">Address</span>
            <input value={address} onChange={(event) => setAddress(event.target.value)} placeholder="Industrial Area, Rawalpindi" className={inputClass} />
          </label>

          <label className="space-y-2 text-xs font-semibold text-[#667368]">
            <span className="block">Opening payable (Rs.) *</span>
            <input type="number" min={0} step="0.01" required value={openingPayable} onChange={(event) => setOpeningPayable(event.target.value)} className={inputClass} />
            <span className="block text-[11px] font-normal text-[#849086]">
              Only the balance owed before this system. New purchases add to the payable automatically.
            </span>
          </label>

          <label className="space-y-2 text-xs font-semibold text-[#667368]">
            <span className="block">Status</span>
            <select value={status} onChange={(event) => setStatus(event.target.value as SupplierStatus)} className={inputClass}>
              <option value="Active">Active</option>
              <option value="Inactive">Inactive (cannot be used on new purchases)</option>
            </select>
          </label>
        </div>

        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}

        <div className="flex flex-wrap justify-end gap-3 border-t border-[#E7EAE5] pt-5">
          <Link
            href={existing ? `/dashboard/suppliers?view=details&id=${encodeURIComponent(existing.id)}` : "/dashboard/suppliers"}
            className="inline-flex h-11 items-center rounded-lg border border-[#DCE2D9] px-6 text-sm font-semibold"
          >
            Cancel
          </Link>
          <button type="submit" disabled={creating || updating} className="h-11 rounded-lg bg-[#1E5A3B] px-6 text-sm font-semibold text-white hover:bg-[#16482F]">
            {existing ? "Save Changes" : "Add Supplier"}
          </button>
        </div>
      </form>
    </div>
  );
}