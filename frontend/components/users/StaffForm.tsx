"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  UserRoundPlus,
} from "lucide-react";

import PageHeader from "@/components/ui/PageHeader";

import {
  roles,
  roleSummaries,
  type StaffRole,
  type StaffUser,
} from "@/data/users/users";
import { permissionList, rolePermissions } from "@/data/auth/permissions";

type Props = {
  initialUser?: StaffUser;
  onSave: (user: StaffUser) => Promise<string | null>;
};

const inputClass =
  "h-11 w-full rounded-lg border border-[#DCE2D9] bg-white px-3 text-sm text-[#25382A] outline-none focus:border-[#287B4B] focus:ring-2 focus:ring-[#287B4B]/10";

export default function StaffForm({ initialUser, onSave }: Props) {
  const editing = Boolean(initialUser);

  // Protected Owner action: the Owner role is never offered, and the Owner's role is locked.
  const isOwnerRecord = initialUser?.role === "Owner";
  const roleOptions = isOwnerRecord
    ? roles.filter((item) => item === "Owner")
    : roles.filter((item) => item !== "Owner");

  const [name, setName] = useState(initialUser?.name ?? "");
  const [email, setEmail] = useState(initialUser?.email ?? "");
  const [phone, setPhone] = useState(initialUser?.phone ?? "");
  const [role, setRole] = useState<StaffRole>(
    initialUser?.role ?? "Cashier"
  );
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setError("");

    if (!name.trim() || !email.trim() || !role) {
      setError("Please complete all required fields.");
      return;
    }

    const user: StaffUser = {
      // A new staff member gets their id from the API.
      id: initialUser?.id ?? "",
      name: name.trim(),
      email: email.trim(),
      phone: phone.trim(),
      role,
      accessSummary: roleSummaries[role],
      status: initialUser?.status ?? "Active",
    };

    setSaving(true);
    const result = await onSave(user);
    if (result) {
      setError(result);
      setSaving(false);
    }
  }

  return (
    <div className="space-y-7">
      <PageHeader
        breadcrumbs={[
          { label: "Users", href: "/dashboard/users" },
          { label: editing ? "Edit Staff" : "Add Staff" },
        ]}
        eyebrow="Staff Management"
        icon={UserRoundPlus}
        title={editing ? "Edit Staff" : "Add Staff"}
        description="Manage employee profiles and assigned roles."
        actions={
          <Link
            href="/dashboard/users"
            className="inline-flex h-11 items-center gap-2 rounded-lg border border-[#DCE2D9] bg-white px-5 text-sm font-semibold text-[#1E5A3B]"
          >
            <ArrowLeft size={17} />
            Back to Users
          </Link>
        }
      />

      <form
        onSubmit={handleSubmit}
        className="rounded-2xl border border-[#E0E4DD] bg-white p-5 sm:p-7"
      >
        <h2 className="mb-6 text-base font-bold text-[#233528]">
          Staff Information
        </h2>

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <label className="space-y-2">
            <span className="block text-xs font-semibold">
              Full Name *
            </span>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className={inputClass}
              placeholder="Enter full name"
            />
          </label>

          <label className="space-y-2">
            <span className="block text-xs font-semibold">
              Email Address *
            </span>
            <input
              required
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={inputClass}
              placeholder="employee@example.com"
            />
          </label>

          <label className="space-y-2">
            <span className="block text-xs font-semibold">
              Phone Number
            </span>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className={inputClass}
              placeholder="03XX XXXXXXX"
            />
          </label>

          <label className="space-y-2">
            <span className="block text-xs font-semibold">
              Role *
            </span>
            <select
              value={role}
              disabled={isOwnerRecord}
              onChange={(e) => setRole(e.target.value as StaffRole)}
              className={`${inputClass} disabled:bg-[#F2F5F0]`}
            >
              {roleOptions.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="mt-6 rounded-xl bg-[#F1F6F0] p-4">
          <p className="text-xs font-semibold text-[#1E5A3B]">
            Selected Role
          </p>
          <p className="mt-1 text-sm text-[#526858]">
            {role}: {roleSummaries[role]}
          </p>
          <ul className="mt-3 grid grid-cols-1 gap-1 text-xs text-[#526858] sm:grid-cols-2">
            {permissionList
              .filter((item) => rolePermissions[role].includes(item.key))
              .map((item) => (
                <li key={item.key}>✓ {item.label}</li>
              ))}
          </ul>
          <p className="mt-3 text-xs text-[#718075]">
            {editing
              ? "Changing the role ends this person's current sessions; new permissions apply when they sign in again."
              : "These permissions apply when the staff member signs in."}
          </p>
        </div>

        {error && (
          <p role="alert" className="mt-5 text-sm text-red-600">
            {error}
          </p>
        )}

        <div className="mt-8 flex flex-wrap justify-end gap-3 border-t border-[#E7EAE5] pt-5">
          <Link
            href="/dashboard/users"
            className="inline-flex h-11 items-center rounded-lg border border-[#DCE2D9] px-6 text-sm font-semibold"
          >
            Cancel
          </Link>

          <button
            type="submit"
            disabled={saving}
            className="h-11 rounded-lg bg-[#1E5A3B] px-6 text-sm font-semibold text-white hover:bg-[#16482F]"
          >
            {saving ? "Saving..." : editing ? "Save Changes" : "Add Staff"}
          </button>
        </div>
      </form>
    </div>
  );
}