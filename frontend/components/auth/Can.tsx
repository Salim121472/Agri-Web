"use client";

import type { ReactNode } from "react";

import type { Permission } from "@/data/auth/permissions";
import { useAuthSession } from "@/hooks/useAuthSession";

/** Shows its children only when the signed-in role has the permission. */
export default function Can({
  permission,
  children,
  fallback = null,
}: {
  permission: Permission;
  children: ReactNode;
  fallback?: ReactNode;
}) {
  const { can } = useAuthSession();
  return <>{can(permission) ? children : fallback}</>;
}