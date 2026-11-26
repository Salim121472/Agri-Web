"use client";

import { useState, type ChangeEvent, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff } from "lucide-react";
import { getApiErrorMessage } from "@/lib/api/getApiErrorMessage";
import { useRegisterOwnerMutation, useSetupStatusQuery } from "@/redux/services/authApi";

const features = [
    {
        title: "Secure owner account",
        description: "Full access to shop setup and permissions",
    },
    {
        title: "Inventory-ready",
        description: "Products, batches, expiry and purchases",
    },
    {
        title: "Sales + finance",
        description: "POS, credit, expenses and reports",
    },
    {
        title: "Role-based staff access",
        description: "Invite cashier, manager and other staff later",
    },
];

function CheckIcon() {
    return (
        <div className="flex h-5 w-5 items-center justify-center rounded-full bg-white/90 text-[#176b3a]">
            <svg
                xmlns="http://www.w3.org/2000/svg"
                className="h-3.5 w-3.5"
                viewBox="0 0 20 20"
                fill="currentColor"
            >
                <path
                    fillRule="evenodd"
                    d="M16.704 5.29a1 1 0 010 1.42l-7.2 7.2a1 1 0 01-1.414 0l-3.2-3.2a1 1 0 111.414-1.42l2.493 2.494 6.493-6.494a1 1 0 011.414 0z"
                    clipRule="evenodd"
                />
            </svg>
        </div>
    );
}

const emptyForm = {
    firstName: "",
    lastName: "",
    businessName: "",
    phone: "",
    email: "",
    password: "",
    confirmPassword: "",
};

export default function SignupPage() {
    const router = useRouter();
    const [showPassword, setShowPassword] = useState(false);
    const [showConfirmPassword, setShowConfirmPassword] = useState(false);
    const [form, setForm] = useState(emptyForm);
    const [agreed, setAgreed] = useState(false);
    const [error, setError] = useState("");

    // 1. Ask the backend whether the shop already has its owner account.
    const { data: setupStatus } = useSetupStatusQuery();
    const ownerExists = setupStatus?.ownerExists ?? false;

    // 2. The register-owner request (isLoading is true while it is being sent).
    const [registerOwner, { isLoading }] = useRegisterOwnerMutation();

    // Every input has a "name" that matches a key in the form state.
    const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
        setForm({ ...form, [e.target.name]: e.target.value });
    };

    const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        setError("");

        if (form.password !== form.confirmPassword) {
            setError("Passwords do not match.");
            return;
        }
        if (!agreed) {
            setError("Please agree to the Terms of Service and Privacy Policy.");
            return;
        }

        try {
            // 3. Send the form to POST /api/auth/register-owner (confirmPassword stays in the browser).
            await registerOwner({
                firstName: form.firstName,
                lastName: form.lastName,
                businessName: form.businessName,
                phone: form.phone,
                email: form.email,
                password: form.password,
            }).unwrap();

            // 4. Success: go to the "check your inbox" page with the email in the URL.
            router.push(`/verify-email?email=${encodeURIComponent(form.email.trim().toLowerCase())}`);
        } catch (apiError) {
            setError(getApiErrorMessage(apiError));
        }
    };

    return (
        <main className="min-h-screen bg-[#f3f1eb] px-4 py-6 sm:px-6 lg:px-8">
            <div className="mx-auto max-w-7xl">
                {/* Main section */}
                <div className="grid gap-6 lg:grid-cols-[340px_minmax(0,1fr)] xl:grid-cols-[470px_minmax(0,1fr)]">
                    {/* Left card */}

                    <section className="text-center text-[#1d1d1d] min-h-[100px] lg:min-h-[520px] rounded-[16px] lg:rounded-[28px] bg-[#176b3a] lg:p-8 lg:text-left text-white">
                        <h2 className="text-2xl font-extrabold leading-tight sm:text-[24px] xl:text-[36px] lg:leading-[1.1]">
                            Grow your business
                        </h2>

                        <p className="mx-auto mt-3 max-w-sm text-sm leading-6 text-[#707070] lg:mx-0 lg:mt-4 lg:max-w-xs xl:text-[16px] text-white/90">
                            Create the owner account that controls your Agribusiness shop
                            workspace.
                        </p>

                        {/* Features visible only on desktop */}
                        <div className="mt-8 hidden space-y-8 lg:block">
                            {features.map((feature) => (
                                <div key={feature.title} className="flex items-start gap-3">
                                    <CheckIcon />

                                    <div>
                                        <h3 className="text-[15px] font-semibold">
                                            {feature.title}
                                        </h3>

                                        <p className="mt-1 text-[13px] leading-5 text-white/80">
                                            {feature.description}
                                        </p>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </section>

                    {/* Right card */}
                    <section className="rounded-[28px] border border-[#d9d9d4] bg-white p-5 shadow-sm sm:p-8 lg:p-10">
                        <div>
                            <h2 className="text-2xl font-bold text-[#1d1d1d] sm:text-[36px]">
                                Create your account
                            </h2>

                            <p className="mt-1 text-sm text-[#6d6d6d]">
                                Already have an account?
                                <a
                                    href="/signin"
                                    className="ml-1 font-semibold text-[#176b3a] hover:underline"
                                >
                                    Sign in
                                </a>
                            </p>
                        </div>

                        {ownerExists && (
                            <p role="alert" className="mt-4 rounded-xl bg-[#e8f3ea] px-4 py-3 text-sm text-[#176b3a]">
                                This shop is already set up. Please sign in, or ask the owner to invite you.
                            </p>
                        )}

                        <form onSubmit={handleSubmit} className="mt-6 space-y-5">
                            <div className="grid gap-4 md:grid-cols-2">
                                <div>
                                    <label
                                        htmlFor="firstName"
                                        className="mb-2 block text-sm font-semibold text-[#222]"
                                    >
                                        First name
                                    </label>
                                    <input
                                        id="firstName"
                                        name="firstName"
                                        type="text"
                                        value={form.firstName}
                                        onChange={handleChange}
                                        required
                                        placeholder="Muhammad"
                                        className="h-12 w-full rounded-xl border border-[#d8d8d8] bg-white px-4 text-sm outline-none transition focus:border-[#176b3a] focus:ring-2 focus:ring-[#176b3a]/20"
                                    />
                                </div>

                                <div>
                                    <label
                                        htmlFor="lastName"
                                        className="mb-2 block text-sm font-semibold text-[#222]"
                                    >
                                        Last name
                                    </label>
                                    <input
                                        id="lastName"
                                        name="lastName"
                                        type="text"
                                        value={form.lastName}
                                        onChange={handleChange}
                                        required
                                        placeholder="Fayaz"
                                        className="h-12 w-full rounded-xl border border-[#d8d8d8] bg-white px-4 text-sm outline-none transition focus:border-[#176b3a] focus:ring-2 focus:ring-[#176b3a]/20"
                                    />
                                </div>
                            </div>

                            <div className="grid gap-4 md:grid-cols-2">
                                <div>
                                    <label
                                        htmlFor="businessName"
                                        className="mb-2 block text-sm font-semibold text-[#222]"
                                    >
                                        Business / shop name
                                    </label>
                                    <input
                                        id="businessName"
                                        name="businessName"
                                        type="text"
                                        value={form.businessName}
                                        onChange={handleChange}
                                        required
                                        placeholder="Agribusiness"
                                        className="h-12 w-full rounded-xl border border-[#d8d8d8] bg-white px-4 text-sm outline-none transition focus:border-[#176b3a] focus:ring-2 focus:ring-[#176b3a]/20"
                                    />
                                </div>

                                <div>
                                    <label
                                        htmlFor="phone"
                                        className="mb-2 block text-sm font-semibold text-[#222]"
                                    >
                                        Phone number
                                    </label>
                                    <input
                                        id="phone"
                                        name="phone"
                                        type="tel"
                                        value={form.phone}
                                        onChange={handleChange}
                                        required
                                        placeholder="03XX XXXXXXX"
                                        className="h-12 w-full rounded-xl border border-[#d8d8d8] bg-white px-4 text-sm outline-none transition focus:border-[#176b3a] focus:ring-2 focus:ring-[#176b3a]/20"
                                    />
                                </div>
                            </div>

                            <div>
                                <label
                                    htmlFor="email"
                                    className="mb-2 block text-sm font-semibold text-[#222]"
                                >
                                    Email address
                                </label>
                                <input
                                    id="email"
                                    name="email"
                                    type="email"
                                    value={form.email}
                                    onChange={handleChange}
                                    required
                                    placeholder="owner@agribusiness.com"
                                    className="h-12 w-full rounded-xl border border-[#d8d8d8] bg-white px-4 text-sm outline-none transition focus:border-[#176b3a] focus:ring-2 focus:ring-[#176b3a]/20"
                                />
                            </div>

                            <div className="grid gap-4 md:grid-cols-2">
                                {/* Password */}
                                <div>
                                    <label
                                        htmlFor="password"
                                        className="mb-2 block text-sm font-semibold text-[#222]"
                                    >
                                        Password
                                    </label>

                                    <div className="relative">
                                        <input
                                            id="password"
                                            name="password"
                                            value={form.password}
                                            onChange={handleChange}
                                            required
                                            type={showPassword ? "text" : "password"}
                                            placeholder="••••••••"
                                            autoComplete="new-password"
                                            className="h-12 w-full rounded-xl border border-[#d8d8d8] bg-white px-4 pr-12 text-sm outline-none transition focus:border-[#176b3a] focus:ring-2 focus:ring-[#176b3a]/20"
                                        />

                                        <button
                                            type="button"
                                            onClick={() => setShowPassword(!showPassword)}
                                            aria-label={showPassword ? "Hide password" : "Show password"}
                                            aria-pressed={showPassword}
                                            className="absolute inset-y-0 right-4 flex items-center text-[#777] hover:text-[#176b3a]"
                                        >
                                            {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                                        </button>
                                    </div>
                                </div>

                                {/* Confirm Password */}
                                <div>
                                    <label
                                        htmlFor="confirmPassword"
                                        className="mb-2 block text-sm font-semibold text-[#222]"
                                    >
                                        Confirm password
                                    </label>

                                    <div className="relative">
                                        <input
                                            id="confirmPassword"
                                            name="confirmPassword"
                                            value={form.confirmPassword}
                                            onChange={handleChange}
                                            required
                                            type={showConfirmPassword ? "text" : "password"}
                                            placeholder="••••••••"
                                            autoComplete="new-password"
                                            className="h-12 w-full rounded-xl border border-[#d8d8d8] bg-white px-4 pr-12 text-sm outline-none transition focus:border-[#176b3a] focus:ring-2 focus:ring-[#176b3a]/20"
                                        />

                                        <button
                                            type="button"
                                            onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                                            aria-label={
                                                showConfirmPassword ? "Hide confirm password" : "Show confirm password"
                                            }
                                            aria-pressed={showConfirmPassword}
                                            className="absolute inset-y-0 right-4 flex items-center text-[#777] hover:text-[#176b3a]"
                                        >
                                            {showConfirmPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                                        </button>
                                    </div>
                                </div>
                            </div>

                            <p className="-mt-2 text-xs text-[#8b8b8b]">
                                Use 8+ characters with uppercase, lowercase, number and symbol.
                            </p>

                            <label className="flex cursor-pointer items-start gap-3 text-sm text-[#555]">
                                <input
                                    type="checkbox"
                                    checked={agreed}
                                    onChange={(e) => setAgreed(e.target.checked)}
                                    className="mt-1 h-4 w-4 cursor-pointer rounded border-[#cfcfcf] accent-[#176b3a]"
                                />
                                <span>
                                    I agree to the Terms of Service and Privacy Policy.
                                </span>
                            </label>

                            {error && (
                                <p role="alert" className="text-sm text-[#b42318]">
                                    {error}
                                </p>
                            )}

                            <button
                                type="submit"
                                disabled={isLoading || ownerExists}
                                className="h-12 w-full rounded-xl bg-[#176b3a] text-sm font-semibold text-white hover:scale-102 transition-transform duration-200 cursor-pointer disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:scale-100"
                            >
                                {isLoading ? "Creating account..." : "Create account"}
                            </button>

                            <p className="pt-1 text-center text-xs text-[#8b8b8b] sm:text-sm">
                                After signup: verify email → business setup → optional MFA setup
                            </p>
                        </form>
                    </section>
                </div>

                {/* Bottom note */}
                <div className="mt-5 flex flex-col gap-1 text-xs text-[#7b7b7b] sm:flex-row sm:items-center sm:gap-3">
                    <span className="font-semibold text-[#2e2e2e]">Access rule</span>
                    <span>
                        Only the first business owner signs up directly. Staff use
                        invitation links; customers can order without accessing internal
                        shop records.
                    </span>
                </div>
            </div>
        </main>
    );
}