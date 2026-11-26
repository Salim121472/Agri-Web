"use client";

import type { ReactNode } from "react";

import { useIsClient } from "@/hooks/useIsClient";

/**
 * Renders children only in the browser. Use it for forms that read saved
 * browser data when they first open (so a page refresh shows the saved record).
 */
export default function ClientOnly({
  children,
  fallback = null,
}: {
  children: ReactNode;
  fallback?: ReactNode;
}) {
  return <>{useIsClient() ? children : fallback}</>;
}