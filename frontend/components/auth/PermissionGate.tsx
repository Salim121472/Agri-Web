"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { ShieldAlert } from "lucide-react";

import EmptyState from "@/components/ui/EmptyState";
import { getRequiredPermission } from "@/data/auth/permissions";
import { useAuthSession } from "@/hooks/useAuthSession";

/** Blocks dashboard pages the signed-in role is not allowed to open. */
export default function PermissionGate({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { session, can } = useAuthSession();

  const permission = getRequiredPermission(pathname, searchParams.get("view"));

  if (!permission || can(permission)) return <>{children}</>;

  return (
    <EmptyState
      icon={ShieldAlert}
      title="You don't have access to this page"
      description={`Your role (${session?.role ?? "Unknown"}) is not allowed to open this page. Ask the shop owner if you need access.`}
      primaryAction={
        <Link
          href="/dashboard"
          className="inline-flex h-11 items-center justify-center rounded-lg bg-[#1E5A3B] px-5 text-sm font-semibold text-white hover:bg-[#16462D]"
        >
          Back to Dashboard
        </Link>
      }
    />
  );
}