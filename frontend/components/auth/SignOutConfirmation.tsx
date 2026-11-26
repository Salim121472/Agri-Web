"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";

import { formatDate } from "@/lib/format";
import { useAuthSession } from "@/hooks/useAuthSession";

export default function SignOutConfirmation() {
  const router = useRouter();
  // signOut comes from the auth contract (types/auth.ts).
  const { session, signOut } = useAuthSession();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function handleSignOut() {
    if (pending) return;
    setPending(true);
    setError("");
    try {
      await signOut();
      router.replace("/signin");
      router.refresh();
    } catch {
      setError("Your session could not be ended. Please try again.");
      setPending(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#F4F2E9]/95 px-4 py-8">
      <section role="dialog" aria-modal="true" aria-labelledby="sign-out-title"
        className="w-full max-w-[640px] rounded-2xl border border-[#DCE4DC] bg-white p-6 shadow-sm sm:p-10">
        <h2 id="sign-out-title" className="text-[24px] font-semibold text-[#192B20]">
          Sign out of Agribusiness?
        </h2>
        <p className="mt-3 text-sm text-[#718075]">
          Your current session will end on this device.
        </p>
        <div className="mt-5 rounded-xl border border-[#DCE4DC] bg-[#F7F9F7] p-4 text-sm text-[#26352B]">
          Current session
          {session ? (
            <>
              <p className="mt-1 font-semibold">
                {session.name} · {session.role}
              </p>
              <p className="mt-1 text-xs text-[#718075]">
                {session.email} · Signed in {formatDate(session.signedInAt)} ·{" "}
                {session.rememberDevice ? "Remembered on this device" : "Ends when the browser is closed"}
              </p>
            </>
          ) : (
            <p className="mt-1 text-xs text-[#718075]">No active session.</p>
          )}
        </div>
        {error && <p className="mt-4 text-sm text-red-600" role="alert">{error}</p>}
        <div className="mt-7 flex flex-wrap gap-3">
          <button type="button" onClick={handleSignOut} disabled={pending}
            className="h-10 min-w-[120px] rounded-lg bg-[#1E5A3B] px-5 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50">
            {pending ? "Signing out..." : "Sign out"}
          </button>
          <Link href="/dashboard"
            className="inline-flex h-10 min-w-[100px] items-center justify-center rounded-lg border border-[#DCE4DC] bg-white px-5 text-xs font-semibold text-[#192B20]">
            Cancel
          </Link>
        </div>
        <p className="mt-6 text-xs text-[#718075]">
          Authorized owners and admins may manage staff sessions separately in User Security.
        </p>
      </section>
    </div>
  );
}