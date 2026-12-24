"use client";

import { useState, type FormEvent } from "react";

import { getApiErrorMessage } from "@/lib/api/getApiErrorMessage";
import { useCreateRecoveryCodesMutation, useGetAccountQuery } from "@/redux/services/accountApi";

export default function RecoveryCodesCard() {
  // GET /api/auth/me and POST /api/auth/mfa/recovery-codes
  const { data: account, error: loadError } = useGetAccountQuery();
  const [createRecoveryCodes, { isLoading }] = useCreateRecoveryCodesMutation();

  const [code, setCode] = useState("");
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([]);
  const [error, setError] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isLoading) return;
    setError("");

    if (code.length !== 6) {
      setError("Enter the 6-digit code from your authenticator app.");
      return;
    }

    try {
      const result = await createRecoveryCodes({ code }).unwrap();
      setRecoveryCodes(result.recoveryCodes);
      setCode("");
    } catch (apiError) {
      setError(getApiErrorMessage(apiError));
    }
  }

  return (
    <section className="rounded-xl border border-[#DCE4DC] bg-white p-5 sm:p-6">
      <h2 className="text-base font-semibold text-[#192B20]">Recovery codes</h2>
      <p className="mt-1 text-xs leading-5 text-[#718075]">
        Use one of these to sign in when you don&apos;t have your phone. Each code works once.
      </p>

      <p className="mt-5 rounded-lg border border-[#DCE4DC] bg-[#F7F9F7] px-4 py-3 text-sm text-[#26352B]">
        {loadError
          ? getApiErrorMessage(loadError)
          : account
            ? `Unused recovery codes left: ${account.recoveryCodesLeft}`
            : "Loading..."}
      </p>

      <form onSubmit={handleSubmit} className="mt-4 space-y-4">
        <label className="block">
          <span className="mb-2 block text-xs font-semibold text-[#657469]">
            6-digit code from your authenticator app
          </span>
          <input
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            placeholder="123456"
            required
            value={code}
            onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
            className="h-11 w-full rounded-lg border border-[#DCE4DC] bg-white px-3 text-sm text-[#192B20] outline-none transition focus:border-[#1E5A3B] focus:ring-2 focus:ring-[#1E5A3B]/10"
          />
        </label>

        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}

        <button
          type="submit"
          disabled={isLoading}
          className="h-11 rounded-lg bg-[#1E5A3B] px-5 text-sm font-semibold text-white hover:bg-[#174A31] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isLoading ? "Creating..." : "Get new recovery codes"}
        </button>
      </form>

      {recoveryCodes.length > 0 && (
        <div role="status" className="mt-4 rounded-lg border border-[#C9DFCE] bg-[#EFF7F0] p-4">
          <p className="text-sm font-semibold text-[#1E5A3B]">
            Save these codes now. They are shown only once, and your old codes no longer work.
          </p>
          <ul className="mt-3 grid grid-cols-2 gap-2 font-mono text-sm font-semibold text-[#192B20]">
            {recoveryCodes.map((recoveryCode) => (
              <li key={recoveryCode}>{recoveryCode}</li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}