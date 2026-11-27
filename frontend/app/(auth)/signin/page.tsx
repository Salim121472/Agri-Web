"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, EyeOff } from "lucide-react";

import { getSafeRedirect } from "@/data/auth/auth";
import { useAuthSession } from "@/hooks/useAuthSession";

function getNextPath() {
  return getSafeRedirect(
    new URLSearchParams(window.location.search).get("next")
  );
}

export default function LoginPage() {
  const router = useRouter();
  const { status, signIn } = useAuthSession();

  const [showPassword, setShowPassword] = useState(false);
  const [rememberDevice, setRememberDevice] = useState(false);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  // Already signed in: skip the form and go to the dashboard.
  useEffect(() => {
    if (status === "signed-in") router.replace(getNextPath());
  }, [status, router]);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (pending) return;

    const form = new FormData(e.currentTarget);
    const email = String(form.get("email") ?? "");
    const password = String(form.get("password") ?? "");

    setError("");
    setPending(true);

    // POST /api/auth/login (through useAuthSession → authApi).
    const result = await signIn({ email, password, rememberDevice });

    if (!result.ok) {
      setError(result.error);
      setPending(false);
      return;
    }

    // Password correct, MFA is on: the 6-digit code is asked on the next page.
    if (result.mfaRequired) {
      router.push(`/mfa-challenge?next=${encodeURIComponent(getNextPath())}`);
      return;
    }

    // MFA is required for every role: an account without it sets it up first.
    router.replace(result.session.mfaEnabled ? getNextPath() : "/setup-mfa");
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f3f1eb] px-4 py-8 sm:px-6">
      <div className="grid w-full max-w-[1000px] grid-cols-1 overflow-hidden rounded-[16px] border border-[#e2e4df] bg-white md:grid-cols-[36%_64%]">
        
        {/* Left Green Section */}
        <section className="bg-[#176b3a] px-7 py-8 text-white sm:px-9 md:min-h-[450px] md:px-8 md:py-11">
          <div className="hidden md:block">
            <h2 className="text-[18px] font-[500] tracking-wide">
              AGRIBUSINESS
            </h2>
          </div>

          <div className="text-center md:mt-7 md:text-left">
            <h3 className="text-[22px] font-[600] leading-tight md:text-[22px]">
              Secure shop operations
            </h3>

            <p className="mx-auto mt-3 max-w-[300px] text-[14px] leading-6 text-white/85 md:mx-0">
              Products, stock, POS and finance
            </p>
          </div>
        </section>

        {/* Right Login Section */}
        <section className="flex items-center px-5 py-9 sm:px-10 sm:py-12 md:px-12 lg:px-14">
          <div className="w-full max-w-[370px]">

            {/* Heading */}
            <div>
              <h1 className="text-[27px] font-[600] tracking-tight text-[#1d2520] sm:text-[30px]">
                Welcome back
              </h1>

              <p className="mt-2 text-[13px] text-[#777e79]">
                Sign in to the Agribusiness administration system.
              </p>
            </div>

            {/* Login Form */}
            <form onSubmit={handleSubmit} className="mt-8 space-y-6">

              {/* Email Address */}
              <div>
                <label
                  htmlFor="email"
                  className="mb-2 block text-[13px] font-semibold text-[#29342d]"
                >
                  Email
                </label>

                <input
                  id="email"
                  name="email"
                  type="email"
                  placeholder="kamran@agribusiness.pk"
                  autoComplete="email"
                  required
                  className="h-11 w-full rounded-[9px] border border-[#d7ddd7] bg-white px-3.5 text-[13px] text-[#1d2520] outline-none transition focus:border-[#176b3a] focus:ring-2 focus:ring-[#176b3a]/15"
                />
              </div>

              {/* Password */}
              <div>
                <label
                  htmlFor="password"
                  className="mb-2 block text-[13px] font-semibold text-[#29342d]"
                >
                  Password
                </label>

                <div className="relative">
                  <input
                    id="password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    placeholder="••••••••••••"
                    autoComplete="current-password"
                    required
                    className="h-11 w-full rounded-[9px] border border-[#d7ddd7] bg-white px-3.5 pr-12 text-[13px] text-[#1d2520] outline-none transition focus:border-[#176b3a] focus:ring-2 focus:ring-[#176b3a]/15"
                  />

                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={
                      showPassword ? "Hide password" : "Show password"
                    }
                    aria-pressed={showPassword}
                    className="absolute inset-y-0 right-3 flex items-center justify-center text-[#858d87] transition hover:text-[#176b3a]"
                  >
                    {showPassword ? (
                      <EyeOff size={18} />
                    ) : (
                      <Eye size={18} />
                    )}
                  </button>
                </div>
              </div>

              {/* Remember Device and Forgot Password */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <label className="flex cursor-pointer items-center gap-2 text-[12px] text-[#737a74]">
                  <input
                    type="checkbox"
                    checked={rememberDevice}
                    onChange={(e) =>
                      setRememberDevice(e.target.checked)
                    }
                    className="h-4 w-4 cursor-pointer rounded border-[#cfcfcf] accent-[#176b3a]"
                  />

                  <span>Remember this device</span>
                </label>

                <Link
                  href="/forgot-password"
                  className="text-[12px] font-semibold text-[#176b3a] transition hover:underline"
                >
                  Forgot password?
                </Link>
              </div>

              {error && (
                <p role="alert" className="text-[12px] text-red-600">
                  {error}
                </p>
              )}

              {/* Sign In Button */}
              <button
                type="submit"
                disabled={pending}
                className="flex h-11 w-full items-center justify-center rounded-[9px] bg-[#176b3a] text-[13px] font-semibold text-white hover:scale-102 transition-transform duration-200 cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
              >
                {pending ? "Signing in..." : "Sign in"}
              </button>

              {/* Security Note */}
              <p className="pt-2 text-[12px] text-[#7c837d]">
                Protected with MFA and session monitoring
              </p>
            </form>
          </div>
        </section>
      </div>
    </main>
  );
}