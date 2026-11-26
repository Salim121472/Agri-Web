"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { AuthCard } from "@/components/auth/AuthCard";
import { authInputClassName, authPrimaryButtonClassName } from "@/components/auth/authStyles";
import { getApiErrorMessage } from "@/lib/api/getApiErrorMessage";
import { useForgotPasswordMutation } from "@/redux/services/authApi";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [forgotPassword, { isLoading }] = useForgotPasswordMutation();

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isLoading) return;

    setMessage("");
    setError("");

    try {
      // POST /api/auth/forgot-password — same answer whether or not the email exists.
      const result = await forgotPassword({ email }).unwrap();
      setMessage(result.message);
    } catch (apiError) {
      setError(getApiErrorMessage(apiError));
    }
  };

  return (
    <AuthCard>
        
          <h1 className="text-[26px] font-[600] tracking-tight text-[#17251d] sm:text-[28px]">
            Forgot password
          </h1>

          <p className="mt-3 text-[13px] leading-6 text-[#68766c]">
            Enter your staff email to receive a reset link.
          </p>

          <form onSubmit={handleSubmit} className="mt-8">
            <div>
              <label
                htmlFor="email"
                className="mb-2 block text-[12px] font-semibold text-[#637167]"
              >
                Email
              </label>

              <input
                id="email"
                name="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="staff@agribusiness.pk"
                autoComplete="email"
                required
                className={authInputClassName}
              />
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className={`${authPrimaryButtonClassName} mt-8 sm:w-[210px]`}
            >
              {isLoading ? "Sending..." : "Send reset link"}
            </button>

            {message && (
              <p role="status" className="mt-4 text-[12px] text-[#637167]">
                {message}
              </p>
            )}

            {error && (
              <p role="alert" className="mt-4 text-[12px] text-red-600">
                {error}
              </p>
            )}
          </form>

          <Link
            href="/signin"
            className="mt-11 inline-block text-[12px] font-semibold text-[#176b3a] transition hover:underline"
          >
            Back to sign in
          </Link>
        </AuthCard>
  );
}