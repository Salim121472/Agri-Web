"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Eye, EyeOff } from "lucide-react";
import { AuthCard } from "@/components/auth/AuthCard";
import { authInputClassName, authPrimaryButtonClassName } from "@/components/auth/authStyles";
import { getApiErrorMessage } from "@/lib/apiError";
import { useAcceptInvitationMutation } from "@/redux/services/usersApi";

/*
 * Module 2 — the invited staff member opens /accept-invite?token=... from the email,
 * chooses a password (POST /api/invitations/accept), then signs in and sets up MFA.
 */
export default function AcceptInvitePage() {
  const [showPassword, setShowPassword] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");

  const token = useSearchParams().get("token");
  const [acceptInvitation, { data, isLoading }] = useAcceptInvitationMutation();

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isLoading || data) return;

    if (!token) {
      setError("This invitation link is invalid. Ask the shop owner to send a new one.");
      return;
    }

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setError("");

    try {
      await acceptInvitation({ token, password }).unwrap();
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  return (
    <AuthCard>
      <h1 className="text-[26px] font-[600] tracking-tight text-[#17251d] sm:text-[28px]">
        Accept invitation
      </h1>

      <p className="mt-3 text-[13px] leading-6 text-[#68766c]">
        Choose a password for your staff account. Use at least 8 characters with a letter and a number.
      </p>

      <form onSubmit={handleSubmit} className="mt-8 w-full space-y-6">
        {[
          { id: "password", label: "Password", value: password, onChange: setPassword },
          { id: "confirmPassword", label: "Confirm password", value: confirmPassword, onChange: setConfirmPassword },
        ].map((field) => (
          <div key={field.id}>
            <label
              htmlFor={field.id}
              className="mb-2 block text-[12px] font-semibold text-[#637167]"
            >
              {field.label}
            </label>

            <div className="relative">
              <input
                id={field.id}
                name={field.id}
                type={showPassword ? "text" : "password"}
                value={field.value}
                onChange={(e) => field.onChange(e.target.value)}
                placeholder="••••••••"
                autoComplete="new-password"
                minLength={8}
                required
                className={`${authInputClassName} pr-11`}
              />

              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                aria-label={showPassword ? "Hide passwords" : "Show passwords"}
                aria-pressed={showPassword}
                className="absolute inset-y-0 right-3 flex items-center justify-center text-[#839087] transition hover:text-[#176b3a]"
              >
                {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </div>
          </div>
        ))}

        {error && (
          <p role="alert" className="text-[12px] text-red-600">
            {error}
          </p>
        )}

        {data && (
          <p role="status" className="text-[12px] text-[#176b3a]">
            {data.message}
          </p>
        )}

        <button
          type="submit"
          disabled={isLoading || Boolean(data)}
          className={`${authPrimaryButtonClassName} sm:w-[193px] disabled:cursor-not-allowed disabled:opacity-60`}
        >
          {isLoading ? "Saving..." : "Set password"}
        </button>
      </form>

      {data && (
        <Link
          href="/signin"
          className="mt-8 inline-block text-[12px] font-semibold text-[#176b3a] transition hover:underline"
        >
          Go to sign in
        </Link>
      )}
    </AuthCard>
  );
}