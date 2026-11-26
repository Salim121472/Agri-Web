
"use client";

import { useState, type FormEvent } from "react";
import { AuthCard } from "@/components/auth/AuthCard";
import { authInputClassName, authPrimaryButtonClassName } from "@/components/auth/authStyles";

export default function MFAChallengePage() {
  const [useRecoveryCode, setUseRecoveryCode] = useState(false);
  const [code, setCode] = useState("");
  const [message, setMessage] = useState("");

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    if (!useRecoveryCode && code.length !== 6) {
      setMessage("Please enter a valid 6-digit authentication code.");
      return;
    }

    setMessage(
      "Code verification will be available after backend integration."
    );
  };

  const toggleRecoveryCode = () => {
    setUseRecoveryCode((previous) => !previous);
    setCode("");
    setMessage("");
  };

  return (
    <AuthCard>
     
        <h1 className="text-[24px] font-[600] tracking-tight text-[#17251d]">
          MFA challenge
        </h1>

        <p className="mt-5 text-[12px] leading-5 text-[#68766c]">
          {useRecoveryCode
            ? "Enter one of your saved recovery codes."
            : "Enter the 6-digit code from your app."}
        </p>

        <form onSubmit={handleSubmit} className="mt-12">
          <div>
            <label
              htmlFor="authenticationCode"
              className="mb-2 block text-[12px] font-semibold text-[#637167]"
            >
              {useRecoveryCode
                ? "Recovery code"
                : "Authentication code"}
            </label>

            <input
              id="authenticationCode"
              name="authenticationCode"
              type="text"
              inputMode={useRecoveryCode ? "text" : "numeric"}
              autoComplete={useRecoveryCode ? "off" : "one-time-code"}
              maxLength={useRecoveryCode ? 64 : 6}
              value={code}
              onChange={(e) => {
                const value = useRecoveryCode
                  ? e.target.value
                  : e.target.value.replace(/\D/g, "").slice(0, 6);

                setCode(value);
                setMessage("");
              }}
              placeholder={useRecoveryCode ? "Enter recovery code" : "123 456"}
              required
              className={authInputClassName}
            />
          </div>

          <button
            type="button"
            onClick={toggleRecoveryCode}
            className="mt-6 text-left text-[12px] font-semibold text-[#176b3a] transition hover:underline"
          >
            {useRecoveryCode
              ? "Use authenticator code instead"
              : "Use recovery code instead"}
          </button>

          <button
            type="submit"
            className={`${authPrimaryButtonClassName} mt-7 sm:w-[210px]`}
          >
            Verify and continue
          </button>

          {message && (
            <p role="status" className="mt-4 text-[12px] text-[#637167]">
              {message}
            </p>
          )}
        </form>
      </AuthCard>
  );
}
