import type { ReactNode } from "react";

type AuthCardProps = {
  children: ReactNode;
};

/** Shared centered card used by the password, email-verification and MFA flows. */
export function AuthCard({ children }: AuthCardProps) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f3f1eb] px-4 py-8 sm:px-6">
      <section className="min-h-[430px] w-full max-w-[529px] rounded-[17px] border border-[#d7dfd9] bg-white px-6 py-8 sm:px-10 sm:py-9 lg:px-[39px]">
        {children}
      </section>
    </main>
  );
}
