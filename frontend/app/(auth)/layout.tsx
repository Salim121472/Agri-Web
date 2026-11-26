import { Suspense, type ReactNode } from "react";

/** Auth pages read ?token=, ?email= and ?next= from the URL, which needs a Suspense boundary. */
export default function AuthLayout({ children }: { children: ReactNode }) {
  return <Suspense fallback={null}>{children}</Suspense>;
}