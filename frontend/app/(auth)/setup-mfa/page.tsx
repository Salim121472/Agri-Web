
"use client";

import { useState, type FormEvent } from "react";
import { AuthCard } from "@/components/auth/AuthCard";
import { authInputClassName, authPrimaryButtonClassName } from "@/components/auth/authStyles";

export default function SetupMFAPage() {
  const [verificationCode, setVerificationCode] = useState("");
  const [message, setMessage] = useState("");

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    if (verificationCode.length !== 6) {
      setMessage("Please enter a valid 6-digit verification code.");
      return;
    }

    setMessage(
      "MFA confirmation will be available after backend integration."
    );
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
          <span className="text-[18px] font-bold text-[#68766c]">
            QR CODE
          </span>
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
            className={`${authPrimaryButtonClassName} mt-5 sm:w-[161px]`}
          >
            Confirm MFA
          </button>

          {message && (
            <p role="status" className="mt-3 text-[12px] text-[#637167]">
              {message}
            </p>
          )}
        </form>
      </AuthCard>
  );
}

