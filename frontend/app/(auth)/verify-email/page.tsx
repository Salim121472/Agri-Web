import { Suspense } from "react";
import VerifyEmailView from "@/components/verify-email/VerifyEmailView";

export default function VerifyEmailPage() {
  return (
    // VerifyEmailView reads ?token= and ?email= from the URL, so it needs a Suspense boundary.
    <Suspense fallback={null}>
      <VerifyEmailView />
    </Suspense>
  );
}