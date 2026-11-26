"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AuthCard } from "@/components/auth/AuthCard";
import { getApiErrorMessage } from "@/lib/api/getApiErrorMessage";
import { useResendVerificationMutation, useVerifyEmailMutation } from "@/redux/services/authApi";

/**
 * One page, two situations:
 * - /verify-email?email=...  → right after signup: "check your inbox" + Resend button.
 * - /verify-email?token=...  → the user clicked the link in the email: the token is sent to the backend.
 */
export default function VerifyEmailView() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token");
  const email = searchParams.get("email") ?? "";

  const [verifyEmail, verifyResult] = useVerifyEmailMutation();
  const [resendVerification, resendResult] = useResendVerificationMutation();

  // React runs effects twice in development; this makes sure the one-time token is sent only once.
  const tokenSent = useRef(false);

  useEffect(() => {
    if (!token || tokenSent.current) return;
    tokenSent.current = true;
    verifyEmail({ token });
  }, [token, verifyEmail]);

  // Link from the email: show the result of POST /api/auth/verify-email.
  if (token) {
    const boxText = verifyResult.isSuccess
      ? "Email verified"
      : verifyResult.isError
        ? "Link not valid"
        : "Verifying your email...";

    return (
      <AuthCard>
        <h1 className="text-[24px] font-[600] tracking-tight text-[#17251d]">
          Verify email
        </h1>

        <div className="mt-5 flex min-h-[72px] items-center justify-center rounded-[13px] bg-[#e8f3ea] px-4">
          <p className="text-center text-[15px] font-bold text-[#176b3a]">{boxText}</p>
        </div>

        {(verifyResult.isSuccess || verifyResult.isError) && (
          <p role="status" className={`mt-4 text-[12px] ${verifyResult.isError ? "text-[#b42318]" : "text-[#176b3a]"}`}>
            {verifyResult.isSuccess ? verifyResult.data.message : getApiErrorMessage(verifyResult.error)}
          </p>
        )}

        <Link
          href="/signin"
          className="mt-8 flex h-[40px] w-full items-center justify-center rounded-[9px] bg-[#176b3a] px-5 text-[12px] font-semibold text-white sm:w-[161px]"
        >
          Go to sign in
        </Link>
      </AuthCard>
    );
  }

  // After signup: "check your inbox" with POST /api/auth/resend-verification.
  return (
    <AuthCard>
      <h1 className="text-[24px] font-[600] tracking-tight text-[#17251d]">
        Verify email
      </h1>

      <p className="mt-5 text-[12px] leading-5 text-[#68766c]">
        We sent a verification link to:
      </p>

      <p className="mt-2 break-all text-[13px] font-bold text-[#17251d]">
        {email}
      </p>

      <div className="mt-5 flex min-h-[72px] items-center justify-center rounded-[13px] bg-[#e8f3ea] px-4">
        <p className="text-center text-[15px] font-bold text-[#176b3a]">
          Check your inbox
        </p>
      </div>

      <button
        type="button"
        onClick={() => resendVerification({ email })}
        disabled={!email || resendResult.isLoading}
        className="mt-8 flex h-[40px] w-full items-center justify-center rounded-[9px] border border-[#d7dfd9] bg-white px-5 text-[12px] font-semibold text-[#17251d] transition hover:border-[#176b3a] hover:bg-[#f4f8f4] disabled:cursor-not-allowed disabled:opacity-60 sm:w-[161px]"
      >
        {resendResult.isLoading ? "Sending..." : "Resend email"}
      </button>

      {(resendResult.isSuccess || resendResult.isError) && (
        <p role="status" className={`mt-4 text-[12px] ${resendResult.isError ? "text-[#b42318]" : "text-[#176b3a]"}`}>
          {resendResult.isSuccess ? resendResult.data.message : getApiErrorMessage(resendResult.error)}
        </p>
      )}
    </AuthCard>
  );
}