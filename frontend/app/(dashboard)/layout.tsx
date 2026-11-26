import { Suspense, type ReactNode } from "react";
import AuthGuard from "@/components/auth/AuthGuard";
import PermissionGate from "@/components/auth/PermissionGate";
import DashboardShell from "@/components/dashboard/DashboardShell";

export default function DashboardLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <AuthGuard>
      <DashboardShell>
        {/* PermissionGate reads ?view=, so it needs a Suspense boundary */}
        <Suspense fallback={null}>
          <PermissionGate>{children}</PermissionGate>
        </Suspense>
      </DashboardShell>
    </AuthGuard>
  );
}