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

import {
  initialStaffActivities,
  getInitials,
  loadStaffUsers,
  saveStaffUsers,
  type StaffUser,
  type StaffActivity,
} from "@/data/users/users";
import { getStaffSecurity, revokeUserSessions } from "@/data/auth/auth";
import { logAudit } from "@/data/audit-logs/auditLogs";
import { useAuthSession } from "@/hooks/useAuthSession";

type Props = {
  view?: string;
  id?: string;
};

const ACTIVITY_KEY = "agribusiness-demo-user-activity-v1";

export default function UsersView({ view, id }: Props) {
  const router = useRouter();
  const { session } = useAuthSession();
  // Rendered in the browser only (see the users page), so saved records are read directly.
  // Staff list is shared with sign-in, so a disabled account cannot log in.
  const [users, setUsers] = useState<StaffUser[]>(loadStaffUsers);
  const [activities, setActivities] = useState<StaffActivity[]>(() => {
    try {
      const stored = sessionStorage.getItem(ACTIVITY_KEY);
      return stored ? (JSON.parse(stored) as StaffActivity[]) : initialStaffActivities;
    } catch {
      return initialStaffActivities;
    }
  });
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");

  function persistUsers(next: StaffUser[]) {
    setUsers(next);
    saveStaffUsers(next);
  }

  function persistActivity(next: StaffActivity[]) {
    setActivities(next);
    sessionStorage.setItem(ACTIVITY_KEY, JSON.stringify(next));
  }

  function addActivity(userId: string, action: string) {
    const next = [
      {
        id: crypto.randomUUID(),
        userId,
        action,
        date: new Date().toLocaleDateString("en-GB", {
          day: "2-digit",
          month: "short",
          year: "numeric",
        }),
      },
      ...activities,
    ];
    persistActivity(next);
  }

  function saveStaff(user: StaffUser): string | null {
    const duplicateEmail = users.some(
      (existing) =>
        existing.email.toLowerCase() === user.email.toLowerCase() &&
        existing.id !== user.id
    );

    if (duplicateEmail) {
      return "A staff member with this email already exists.";
    }

    const previous = users.find((existing) => existing.id === user.id);
    const exists = Boolean(previous);

    // Owner-only rules: the Owner role cannot be given away or taken from the Owner.
    if (
      (user.role === "Owner" && previous?.role !== "Owner") ||
      (previous?.role === "Owner" && user.role !== "Owner")
    ) {
      return "The Owner role cannot be assigned or removed here.";
    }

    persistUsers(
      exists
        ? users.map((existing) =>
          existing.id === user.id ? user : existing
        )
        : [...users, user]
    );

    // A new role means new permissions: end old sessions so they sign in again.
    if (previous && previous.role !== user.role) {
      revokeUserSessions(user.id);
      addActivity(user.id, `Role changed from ${previous.role} to ${user.role}; sessions ended`);
      logAudit(session?.name ?? "Unknown", "User role changed", `${user.name}: ${previous.role} → ${user.role}`);
    } else {
      addActivity(user.id, exists ? "Staff profile updated" : "Staff profile created");
    }
    router.push("/dashboard/users");
    return null;
  }

  function toggleStatus(user: StaffUser) {
    // Protected: the Owner and your own account cannot be disabled.
    if (user.role === "Owner" || user.id === session?.userId) return;

    const nextStatus =
      user.status === "Active" ? "Disabled" : "Active";

    // A disabled account is signed out everywhere at once.
    if (nextStatus === "Disabled") revokeUserSessions(user.id);

    persistUsers(
      users.map((existing) =>
        existing.id === user.id
          ? { ...existing, status: nextStatus }
          : existing
      )
    );
    addActivity(user.id, `Account status changed to ${nextStatus}`);
    logAudit(session?.name ?? "Unknown", "User status changed", `${user.name}: ${user.status} → ${nextStatus}`);
  }

  function forceSignOut(user: StaffUser) {
    if (user.id === session?.userId) return;

    revokeUserSessions(user.id);
    addActivity(user.id, `All sessions ended by ${session?.name ?? "the Owner"}`);
    logAudit(session?.name ?? "Unknown", "Staff sessions ended", user.name);
  }

  const selectedUser = users.find((user) => user.id === id);

  if (view === "permissions") {
    return <RolePermissionsView />;
  }
  if (view === "invite") {
    return <InviteStaffView />;
  }

  if (view === "new") {
    return <StaffForm onSave={saveStaff} />;
  }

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
        activities={activities}
        security={getStaffSecurity(selectedUser.id)}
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

      <p className="text-center text-xs text-[#919D92]">
        Demo Staff Management — data saved in this browser only
      </p>
    </div>
  );
}