
"use client";

import { useState, type FormEvent } from "react";
import { Eye, EyeOff } from "lucide-react";
import { AuthCard } from "@/components/auth/AuthCard";
import { authPrimaryButtonClassName } from "@/components/auth/authStyles";

export default function ResetPasswordPage() {
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    // Backend integration will be added later.
  };

  return (
   <AuthCard>
     <div className="flex w-full flex-col items-start">
        
          <h1 className="text-[26px] font-[600] tracking-tight text-[#17251d] sm:text-[28px]">
            Set a new password
          </h1>

          <p className="mt-3 text-[13px] leading-6 text-[#68766c]">
            Use at least 12 characters and avoid reused passwords.
          </p>

          <form onSubmit={handleSubmit} className="mt-8 w-full space-y-6">
            {/* New Password */}
            <div>
              <label
                htmlFor="newPassword"
                className="mb-2 block text-[12px] font-semibold text-[#637167]"
              >
                New password
              </label>

              <div className="relative">
                <input
                  id="newPassword"
                  name="newPassword"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  autoComplete="new-password"
                  minLength={12}
                  required
                  className="h-[40px] w-full rounded-[10px] border border-[#d5ded7] bg-white px-3 pr-11 text-[12px] text-[#17251d] outline-none transition focus:border-[#176b3a] focus:ring-2 focus:ring-[#176b3a]/15"
                />

                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={
                    showPassword ? "Hide password" : "Show password"
                  }
                  aria-pressed={showPassword}
                  className="absolute inset-y-0 right-3 flex items-center justify-center text-[#839087] transition hover:text-[#176b3a]"
                >
                  {showPassword ? (
                    <EyeOff size={17} />
                  ) : (
                    <Eye size={17} />
                  )}
                </button>
              </div>
            </div>

            {/* Confirm Password */}
            <div>
              <label
                htmlFor="confirmPassword"
                className="mb-2 block text-[12px] font-semibold text-[#637167]"
              >
                Confirm password
              </label>

              <div className="relative">
                <input
                  id="confirmPassword"
                  name="confirmPassword"
                  type={showConfirmPassword ? "text" : "password"}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••••••"
                  autoComplete="new-password"
                  minLength={12}
                  required
                  className="h-[40px] w-full rounded-[10px] border border-[#d5ded7] bg-white px-3 pr-11 text-[12px] text-[#17251d] outline-none transition focus:border-[#176b3a] focus:ring-2 focus:ring-[#176b3a]/15"
                />

                <button
                  type="button"
                  onClick={() =>
                    setShowConfirmPassword(!showConfirmPassword)
                  }
                  aria-label={
                    showConfirmPassword
                      ? "Hide confirm password"
                      : "Show confirm password"
                  }
                  aria-pressed={showConfirmPassword}
                  className="absolute inset-y-0 right-3 flex items-center justify-center text-[#839087] transition hover:text-[#176b3a]"
                >
                  {showConfirmPassword ? (
                    <EyeOff size={17} />
                  ) : (
                    <Eye size={17} />
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              className={`${authPrimaryButtonClassName} sm:w-[193px]`}
            >
              Reset password
            </button>
          </form>

           </div>
        </AuthCard>
        
  );
}
