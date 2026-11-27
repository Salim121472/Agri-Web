"use client";

import Link from "next/link";
import {
  ArrowLeft,
  ShieldCheck,
  Check,
  Minus,
} from "lucide-react";

import PageHeader from "@/components/ui/PageHeader";
import { roles } from "@/data/users/users";
import { permissionList, rolePermissions } from "@/data/auth/permissions";
import { useGetRolesQuery } from "@/redux/services/usersApi";

export default function RolePermissionsView() {
  // GET /api/users/roles — the permissions the API enforces. The local list is shown while it loads.
  const { data: roleInfo } = useGetRolesQuery();
  const permissionsOf = (role: (typeof roles)[number]) =>
    roleInfo?.find((item) => item.role === role)?.permissions ?? rolePermissions[role];

  return (
    <div className="space-y-7">
      <PageHeader
        breadcrumbs={[
          { label: "Users", href: "/dashboard/users" },
          { label: "Permissions" },
        ]}
        eyebrow="Access Management"
        icon={ShieldCheck}
        title="Roles & Permissions"
        description="Module-level access and restricted actions for every role."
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

      <div className="overflow-x-auto rounded-xl border border-[#E0E4DD] bg-white">
        <table className="w-full min-w-200 text-left text-sm">
          <thead className="bg-[#F2F5F0]">
            <tr>
              {["Permission", ...roles].map((h) => (
                <th key={h} className="px-5 py-4 text-xs font-semibold">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {permissionList.map((row) => (
              <tr key={row.key} className="border-t border-[#E8ECE6]">
                <td className="px-5 py-4">{row.label}</td>
                {roles.map((role) => (
                  <td key={role} className="px-5 py-4">
                    {permissionsOf(role).includes(row.key) ? (
                      <Check size={18} className="text-[#287B4B]" aria-label="Allowed" />
                    ) : (
                      <Minus size={18} className="text-[#B34B3D]" aria-label="Restricted" />
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="rounded-xl border border-[#DDE6DA] bg-[#F7FAF6] p-5 text-sm text-[#526858]">
        <p className="font-semibold text-[#1E5A3B]">
          Specification Rules
        </p>
        <p className="mt-2">
          The Owner has full control. Cashiers cannot change cost
          prices or access financial reports. Inventory staff do not
          receive financial access. Only the Owner manages staff,
          roles, sessions and business settings.
        </p>
        <p className="mt-3 text-xs">
          These rules are enforced by the API on every request. The
          dashboard only hides what a role is not allowed to use.
        </p>
      </div>
    </div>
  );
}