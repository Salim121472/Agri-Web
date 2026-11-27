"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  UsersRound,
  Plus,
  ShieldCheck,
  Search,
  Eye,
  Pencil,
} from "lucide-react";

import PageHeader from "@/components/ui/PageHeader";
import DataTable, {
  type TableColumn,
} from "@/components/ui/DataTable";
import StatusBadge from "@/components/ui/StatusBadge";
import EmptyState from "@/components/ui/EmptyState";

import StaffForm from "./StaffForm";
import StaffDetails from "./StaffDetails";
import RolePermissionsView from "./RolePermissionsView";
import InviteStaffView from "./InviteStaffView";

import { getInitials, type StaffUser } from "@/data/users/users";
import { logAudit } from "@/data/audit-logs/auditLogs";
import { useAuthSession } from "@/hooks/useAuthSession";
import { getApiErrorMessage } from "@/lib/api/getApiErrorMessage";
import {
  useForceLogoutMutation,
  useGetStaffDetailsQuery,
  useGetStaffQuery,
  useInviteStaffMutation,
  useSetStaffStatusMutation,
  useUpdateStaffMutation,
} from "@/redux/services/usersApi";

type Props = {
  view?: string;
  id?: string;
};

export default function UsersView({ view, id }: Props) {
  const router = useRouter();
  const { session } = useAuthSession();

  // GET /api/users — the staff list from the database.
  const { data: users = [], isLoading, error: loadError } = useGetStaffQuery();
  // GET /api/users/:id — profile, sign-in info and activity history (details page only).
  const { data: details } = useGetStaffDetailsQuery(id ?? "", {
    skip: view !== "details" || !id,
  });

  const [inviteStaff] = useInviteStaffMutation();
  const [updateStaff] = useUpdateStaffMutation();
  const [setStaffStatus] = useSetStaffStatusMutation();
  const [forceLogout] = useForceLogoutMutation();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [actionError, setActionError] = useState("");

  /** Add Staff → POST /api/users (emails an invitation). Edit Staff → PATCH /api/users/:id. */
  async function saveStaff(user: StaffUser): Promise<string | null> {
    const previous = users.find((existing) => existing.id === user.id);
    const input = { name: user.name, email: user.email, phone: user.phone, role: user.role };

    try {
      if (previous) {
        await updateStaff({ id: user.id, ...input }).unwrap();
        if (previous.role !== user.role) {
          logAudit(session?.name ?? "Unknown", "User role changed", `${user.name}: ${previous.role} → ${user.role}`);
        }
      } else {
        await inviteStaff(input).unwrap();
      }
    } catch (error) {
      return getApiErrorMessage(error);
    }

    router.push("/dashboard/users");
    return null;
  }

  /** Activate / Deactivate → PATCH /api/users/:id/status. */
  async function toggleStatus(user: StaffUser) {
    // Protected: the Owner and your own account cannot be disabled.
    if (user.role === "Owner" || user.id === session?.userId) return;

    const nextStatus = user.status === "Active" ? "Disabled" : "Active";
    setActionError("");

    try {
      await setStaffStatus({ id: user.id, status: nextStatus }).unwrap();
      logAudit(session?.name ?? "Unknown", "User status changed", `${user.name}: ${user.status} → ${nextStatus}`);
    } catch (error) {
      setActionError(getApiErrorMessage(error));
    }
  }

  /** Sign out of all devices → POST /api/auth/users/:id/force-logout. */
  async function forceSignOut(user: StaffUser) {
    if (user.id === session?.userId) return;

    try {
      await forceLogout(user.id).unwrap();
      logAudit(session?.name ?? "Unknown", "Staff sessions ended", user.name);
    } catch {
      // The details page reloads from the API, so it always shows the real state.
    }
  }

  const selectedUser = details?.user ?? users.find((user) => user.id === id);

  if (view === "permissions") {
    return <RolePermissionsView />;
  }
  if (view === "invite") {
    return <InviteStaffView />;
  }

  if (view === "new") {
    return <StaffForm onSave={saveStaff} />;
  }

  // Wait for the staff list before deciding "not found".
  if (isLoading) return null;

  if (view === "edit" || view === "details") {
    if (!selectedUser) {
      return (
        <EmptyState
          title="Staff member not found"
          description="This staff record is unavailable."
          primaryAction={
            <Link
              href="/dashboard/users"
              className="rounded-lg bg-[#1E5A3B] px-5 py-3 text-sm font-semibold text-white"
            >
              Back to Users
            </Link>
          }
        />
      );
    }

    if (view === "edit") {
      return (
        <StaffForm
          key={selectedUser.id}
          initialUser={selectedUser}
          onSave={saveStaff}
        />
      );
    }

    return (
      <StaffDetails
        user={selectedUser}
        activities={details?.activities ?? []}
        security={details?.security ?? {}}
        isCurrentUser={selectedUser.id === session?.userId}
        onForceSignOut={() => forceSignOut(selectedUser)}
      />
    );
  }

  const filteredUsers = users.filter((user) => {
    const matchesSearch =
      `${user.name} ${user.email} ${user.role}`
        .toLowerCase()
        .includes(search.trim().toLowerCase());

    return (
      matchesSearch &&
      (statusFilter === "All" || user.status === statusFilter)
    );
  });

  const columns: TableColumn<StaffUser>[] = [
    {
      key: "name",
      header: "User",
      render: (user) => (
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#E7F2E9] font-semibold text-[#1E5A3B]">
            {getInitials(user.name)}
          </span>
          <div>
            <p className="font-semibold">{user.name}</p>
            <p className="text-xs text-[#879288]">{user.email}</p>
          </div>
        </div>
      ),
    },
    {
      key: "role",
      header: "Role",
      render: (user) => user.role,
    },
    {
      key: "access",
      header: "Access Summary",
      render: (user) => user.accessSummary,
    },
    {
      key: "status",
      header: "Status",
      render: (user) => (
        <StatusBadge tone={user.status === "Active" ? "success" : "neutral"}>
          {user.status}
        </StatusBadge>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      render: (user) => (
        <div className="flex flex-wrap items-center gap-3">
          <Link
            href={`/dashboard/users?view=details&id=${encodeURIComponent(user.id)}`}
            className="font-semibold text-[#1E5A3B] hover:underline"
          >
            View
          </Link>
          <Link
            href={`/dashboard/users?view=edit&id=${encodeURIComponent(user.id)}`}
            className="font-semibold text-[#1E5A3B] hover:underline"
          >
            Edit
          </Link>
          {user.role !== "Owner" && user.id !== session?.userId && (
            <button
              type="button"
              onClick={() => toggleStatus(user)}
              className="font-semibold text-[#A56811] hover:underline"
            >
              {user.status === "Active" ? "Deactivate" : "Activate"}
            </button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-7">
      <PageHeader
        breadcrumbs={[
          { label: "Administration", href: "/dashboard" },
          { label: "Users & Roles" },
        ]}
        eyebrow="Access Management"
        icon={UsersRound}
        title="Users & Roles"
        description="Manage staff profiles, roles, activity and account status."
        actions={
          <>

            <Link
              href="/dashboard/users?view=new"
              className="inline-flex h-11 items-center gap-2 rounded-lg border border-[#1E5A3B] bg-white px-4 text-sm font-semibold text-[#1E5A3B] hover:bg-[#1E5A3B] hover:text-white"
            >
              <Plus size={17} />
              Add Staff
            </Link>

            <Link
              href="/dashboard/users?view=permissions"
              className="inline-flex h-11 items-center gap-2 rounded-lg border border-[#1E5A3B] bg-white px-4 text-sm font-semibold text-[#1E5A3B] hover:bg-[#1E5A3B] hover:text-white"
            >
              <ShieldCheck size={17} />
              Permissions
            </Link>


            <Link
              href="/dashboard/users?view=invite"
              className="inline-flex h-11 items-center gap-2 rounded-lg border border-[#1E5A3B] bg-white bg-white px-4 text-sm font-semibold text-[#1E5A3B] hover:bg-[#1E5A3B] hover:text-white"
            >
              <Plus size={17} />
              Invite Staff
            </Link>
          </>
        }
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_190px]">
        <div className="relative">
          <Search
            size={17}
            className="absolute left-3 top-3 text-[#879288]"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search staff by name, email or role..."
            aria-label="Search staff"
            className="h-11 w-full rounded-lg border border-[#DCE2D9] bg-white pl-10 pr-3 text-sm outline-none focus:border-[#287B4B]"
          />
        </div>
        <select
          aria-label="Filter staff status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-11 rounded-lg border border-[#DCE2D9] bg-white px-3 text-sm"
        >
          <option value="All">All statuses</option>
          <option value="Active">Active</option>
          <option value="Disabled">Disabled</option>
        </select>
      </div>

      {(actionError || loadError) && (
        <p role="alert" className="text-sm text-red-600">
          {actionError || getApiErrorMessage(loadError)}
        </p>
      )}

      {filteredUsers.length === 0 ? (
        <EmptyState
          title="No staff members found"
          description="Try clearing the search or status filter."
          primaryAction={
            <button
              type="button"
              onClick={() => {
                setSearch("");
                setStatusFilter("All");
              }}
              className="rounded-lg bg-[#1E5A3B] px-5 py-3 text-sm font-semibold text-white"
            >
              Clear Filters
            </button>
          }
        />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:hidden">
            {filteredUsers.map((user) => (
              <article
                key={user.id}
                className="rounded-xl border border-[#E0E4DD] bg-white p-5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-bold">{user.name}</h3>
                    <p className="mt-1 text-xs text-[#718075]">{user.role}</p>
                    <p className="mt-1 break-all text-xs text-[#718075]">{user.email}</p>
                  </div>
                  <StatusBadge tone={user.status === "Active" ? "success" : "neutral"}>
                    {user.status}
                  </StatusBadge>
                </div>
                <p className="mt-4 text-sm text-[#526858]">{user.accessSummary}</p>
                <div className="mt-5 flex flex-wrap gap-3 border-t border-[#EDF0EB] pt-4">
                  <Link href={`/dashboard/users?view=details&id=${encodeURIComponent(user.id)}`} className="inline-flex items-center gap-1 text-sm font-semibold text-[#1E5A3B]">
                    <Eye size={15} /> View
                  </Link>
                  <Link href={`/dashboard/users?view=edit&id=${encodeURIComponent(user.id)}`} className="inline-flex items-center gap-1 text-sm font-semibold text-[#1E5A3B]">
                    <Pencil size={15} /> Edit
                  </Link>
                  {user.role !== "Owner" && user.id !== session?.userId && (
                    <button type="button" onClick={() => toggleStatus(user)} className="text-sm font-semibold text-[#A56811]">
                      {user.status === "Active" ? "Deactivate" : "Activate"}
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>
          <div className="hidden lg:block">
            <DataTable<StaffUser>
              rows={filteredUsers}
              columns={columns}
              getRowKey={(user) => user.id}
            />
          </div>
        </>
      )}

      <div className="rounded-xl border border-[#DDE6DA] bg-[#F7FAF6] p-5">
        <p className="text-sm font-bold">Permission Rules</p>
        <p className="mt-2 text-sm text-[#718075]">
          Each role only sees the modules it is allowed to use. Changing a
          role or disabling an account ends that person&apos;s sessions, so
          new permissions apply at their next sign-in.
        </p>
      </div>
    </div>
  );
}