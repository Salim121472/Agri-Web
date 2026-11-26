import Link from "next/link";
import { ArrowLeft, UserRound, History, Pencil, LogOut } from "lucide-react";
import PageHeader from "@/components/ui/PageHeader";
import StatusBadge from "@/components/ui/StatusBadge";
import DashboardCard from "@/components/dashboard/DashboardCard";
import {
  getInitials,
  type StaffUser,
  type StaffActivity,
} from "@/data/users/users";
import type { StaffSecurity } from "@/data/auth/auth";

function formatDateTime(value?: string) {
  if (!value) return "Never";
  return new Date(value).toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function StaffDetails({
  user,
  activities,
  security,
  isCurrentUser,
  onForceSignOut,
}: {
  user: StaffUser;
  activities: StaffActivity[];
  security: StaffSecurity;
  isCurrentUser: boolean;
  onForceSignOut: () => void;
}) {
  const userActivities = activities.filter(
    (activity) => activity.userId === user.id
  );

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumbs={[
          { label: "Users", href: "/dashboard/users" },
          { label: user.name },
        ]}
        eyebrow="Staff Profile"
        icon={UserRound}
        title={user.name}
        description="Staff profile, assigned role and activity history."
        actions={
          <div className="flex flex-wrap gap-2">
            <Link
              href="/dashboard/users"
              className="inline-flex h-11 items-center gap-2 rounded-lg border border-[#DCE2D9] bg-white px-4 text-sm font-semibold text-[#1E5A3B]"
            >
              <ArrowLeft size={16} /> Back
            </Link>
            <Link
              href={`/dashboard/users?view=edit&id=${encodeURIComponent(user.id)}`}
              className="inline-flex h-11 items-center gap-2 rounded-lg bg-[#1E5A3B] px-4 text-sm font-semibold text-white"
            >
              <Pencil size={16} /> Edit Staff
            </Link>
          </div>
        }
      />

      <DashboardCard title="Staff Information">
        <div className="flex flex-wrap items-center gap-4">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-[#E7F2E9] text-lg font-bold text-[#1E5A3B]">
            {getInitials(user.name)}
          </span>
          <div>
            <p className="font-bold">{user.name}</p>
            <p className="text-sm text-[#718075]">{user.role}</p>
          </div>
          <StatusBadge tone={user.status === "Active" ? "success" : "neutral"}>
            {user.status}
          </StatusBadge>
        </div>

        <dl className="mt-6 grid grid-cols-1 gap-5 border-t border-[#E7EAE5] pt-5 sm:grid-cols-2">
          {[
            ["Email", user.email],
            ["Phone", user.phone || "Not provided"],
            ["Role", user.role],
            ["Access Summary", user.accessSummary],
          ].map(([label, value]) => (
            <div key={label}>
              <dt className="text-xs text-[#718075]">{label}</dt>
              <dd className="mt-1 break-words text-sm font-semibold">
                {value}
              </dd>
            </div>
          ))}
        </dl>
      </DashboardCard>

      <DashboardCard title="Sign-in & Sessions">
        <dl className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <div>
            <dt className="text-xs text-[#718075]">Last sign-in</dt>
            <dd className="mt-1 text-sm font-semibold">
              {formatDateTime(security.lastSignInAt)}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-[#718075]">Sessions last ended by Owner</dt>
            <dd className="mt-1 text-sm font-semibold">
              {formatDateTime(security.revokedAt)}
            </dd>
          </div>
        </dl>

        <div className="mt-5 border-t border-[#E7EAE5] pt-5">
          {isCurrentUser ? (
            <p className="text-sm text-[#718075]">
              This is your account. Use Sign out in the top menu to end your own session.
            </p>
          ) : (
            <>
              <button
                type="button"
                onClick={onForceSignOut}
                className="inline-flex h-11 items-center gap-2 rounded-lg border border-[#A34E45] bg-white px-4 text-sm font-semibold text-[#A34E45] hover:bg-[#FBE8E6]"
              >
                <LogOut size={16} /> Sign out of all devices
              </button>
              <p className="mt-2 text-xs text-[#718075]">
                Ends every active session for {user.name}. They must sign in again.
              </p>
            </>
          )}
        </div>
      </DashboardCard>

      <DashboardCard title="Activity History">
        <div className="space-y-3">
          {userActivities.length === 0 ? (
            <p className="py-6 text-sm text-[#718075]">
              No activity recorded.
            </p>
          ) : (
            userActivities.map((activity) => (
              <div
                key={activity.id}
                className="flex items-start gap-3 border-b border-[#EDF0EB] py-3 last:border-0"
              >
                <History size={18} className="text-[#287B4B]" />
                <div>
                  <p className="text-sm font-semibold">{activity.action}</p>
                  <p className="mt-1 text-xs text-[#718075]">
                    {activity.date}
                  </p>
                </div>
              </div>
            ))
          )}
        </div>
      </DashboardCard>

      <p className="text-xs text-[#879288]">
        Demo activity only. Real login and security events belong to
        the authentication/security and audit-log workflows.
      </p>
    </div>
  );
}