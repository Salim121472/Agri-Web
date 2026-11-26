"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import QRCode from "react-qr-code";
import { AuthCard } from "@/components/auth/AuthCard";
import { authInputClassName, authPrimaryButtonClassName } from "@/components/auth/authStyles";
import { getApiErrorMessage } from "@/lib/api/getApiErrorMessage";
import { useAppSelector } from "@/redux/hooks";
import {
  useEnableMfaMutation,
  useStartMfaSetupMutation,
} from "@/redux/services/authApi";

export default function SetupMFAPage() {
  const router = useRouter();
  const status = useAppSelector((state) => state.auth.status);

  const [startMfaSetup, setupResult] = useStartMfaSetupMutation();
  const [enableMfa, { isLoading }] = useEnableMfaMutation();
  // Setup must run only once: every call makes a new secret (and a new QR code).
  const setupStarted = useRef(false);

  const [verificationCode, setVerificationCode] = useState("");
  const [message, setMessage] = useState("");
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([]);

  // Step 1: once the session is known, ask the API for the secret (POST /api/auth/mfa/setup).
  useEffect(() => {
    if (status === "signed-out") {
      router.replace("/signin");
      return;
    }
    if (status !== "signed-in" || setupStarted.current) return;

    setupStarted.current = true;
    startMfaSetup();
  }, [status, router, startMfaSetup]);

  const otpauthUrl = setupResult.data?.otpauthUrl;
  const setupError = setupResult.isError ? getApiErrorMessage(setupResult.error) : "";

  // Step 2: the first code from the app turns MFA on (POST /api/auth/mfa/enable).
  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isLoading) return;

    if (verificationCode.length !== 6) {
      setMessage("Please enter a valid 6-digit verification code.");
      return;
    }

    if (!otpauthUrl) {
      setMessage("The QR code is not ready yet. Please wait a moment or reload the page.");
      return;
    }

    setMessage("");

    try {
      const result = await enableMfa({ code: verificationCode }).unwrap();
      setRecoveryCodes(result.recoveryCodes);
      setMessage(
        "MFA is on. Save these recovery codes somewhere safe. Each code works once, and they are shown only now."
      );
    } catch (error) {
      setMessage(getApiErrorMessage(error));
    }
  };

  return (
    <AuthCard>
     
        <h1 className="text-[24px] font-[600] tracking-tight text-[#17251d]">
          Set up MFA
        </h1>

        <p className="mt-5 text-[12px] leading-5 text-[#68766c]">
          Scan this QR code in your authenticator app.
        </p>

        {/* QR Code Placeholder */}
        <div className="mx-auto mt-5 flex h-[161px] w-[177px] items-center justify-center rounded-[9px] border border-[#d7dfd9] bg-[#f6f8f6]">
          {otpauthUrl ? (
            <QRCode value={otpauthUrl} size={140} aria-label="MFA QR code" />
          ) : (
            <span className="text-[18px] font-bold text-[#68766c]">
              QR CODE
            </span>
          )}
        </div>

        <form onSubmit={handleSubmit} className="mt-7">
          <label
            htmlFor="verificationCode"
            className="mb-2 block text-[12px] font-semibold text-[#637167]"
          >
            Verification code
          </label>

          <input
            id="verificationCode"
            name="verificationCode"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            value={verificationCode}
            onChange={(e) => {
              setVerificationCode(
                e.target.value.replace(/\D/g, "").slice(0, 6)
              );
              setMessage("");
            }}
            placeholder="123 456"
            required
            className={authInputClassName}
          />

          <button
            type="submit"
            disabled={isLoading || recoveryCodes.length > 0}
            className={`${authPrimaryButtonClassName} mt-5 sm:w-[161px]`}
          >
            {isLoading ? "Confirming..." : "Confirm MFA"}
          </button>

          {(message || setupError) && (
            <p role="status" className="mt-3 text-[12px] text-[#637167]">
              {message || setupError}
            </p>
          )}

          {recoveryCodes.length > 0 && (
            <>
              <ul className="mt-3 grid grid-cols-2 gap-2 text-[12px] font-semibold text-[#17251d]">
                {recoveryCodes.map((recoveryCode) => (
                  <li key={recoveryCode}>{recoveryCode}</li>
                ))}
              </ul>

              <Link
                href="/dashboard"
                className="mt-4 inline-block text-[12px] font-semibold text-[#176b3a] transition hover:underline"
              >
                Continue to dashboard
              </Link>
            </>
          )}
        </form>
      </AuthCard>
  );
}