
"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { AuthCard } from "@/components/auth/AuthCard";
import { authInputClassName, authPrimaryButtonClassName } from "@/components/auth/authStyles";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    // Backend integration will be added later.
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
              className={`${authPrimaryButtonClassName} mt-8 sm:w-[210px]`}
            >
              Send reset link
            </button>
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
