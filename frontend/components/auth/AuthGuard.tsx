"use client";

import { useEffect, type ReactNode } from "react";
import { useRouter } from "next/navigation";

import { useAuthSession } from "@/hooks/useAuthSession";

/**
 * Protects every dashboard page. Signed-out users are sent to /signin and returned after login.
 * MFA is required for every role: signed-in users without MFA are sent to /setup-mfa first.
 */
export default function AuthGuard({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { status, session } = useAuthSession();
  const needsMfaSetup = status === "signed-in" && session?.mfaEnabled === false;

  useEffect(() => {
    if (needsMfaSetup) {
      router.replace("/setup-mfa");
      return;
    }
    if (status !== "signed-out") return;

    const next = `${window.location.pathname}${window.location.search}`;
    router.replace(`/signin?next=${encodeURIComponent(next)}`);
  }, [status, needsMfaSetup, router]);

  if (status !== "signed-in" || needsMfaSetup) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F4F2EE] text-sm text-[#718075]">
        Checking your session...
      </div>
    );
  }

  return <>{children}</>;
}