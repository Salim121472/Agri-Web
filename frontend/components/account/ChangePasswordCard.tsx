"use client";

import { useState, type FormEvent } from "react";

import { getApiErrorMessage } from "@/lib/api/getApiErrorMessage";
import { useChangePasswordMutation } from "@/redux/services/accountApi";

const emptyForm = { currentPassword: "", newPassword: "", confirmPassword: "" };

const passwordFields = [
  { name: "currentPassword", label: "Current password", autoComplete: "current-password" },
  { name: "newPassword", label: "New password", autoComplete: "new-password" },
  { name: "confirmPassword", label: "Confirm new password", autoComplete: "new-password" },
] as const;

export default function ChangePasswordCard() {
  // POST /api/auth/change-password
  const [changePassword, { isLoading }] = useChangePasswordMutation();

  const [form, setForm] = useState(emptyForm);
  const [showPasswords, setShowPasswords] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isLoading) return;
    setError("");
    setMessage("");

    if (form.newPassword.length < 12) {
      setError("The new password must have at least 12 characters.");
      return;
    }
    if (form.newPassword !== form.confirmPassword) {
      setError("The two new passwords do not match.");
      return;
    }

    try {
      const result = await changePassword({
        currentPassword: form.currentPassword,
        newPassword: form.newPassword,
      }).unwrap();
      setForm(emptyForm);
      setMessage(result.message);
    } catch (apiError) {
      setError(getApiErrorMessage(apiError));
    }
  }

  return (
    <section className="rounded-xl border border-[#DCE4DC] bg-white p-5 sm:p-6">
      <h2 className="text-base font-semibold text-[#192B20]">Change password</h2>
      <p className="mt-1 text-xs leading-5 text-[#718075]">
        Use at least 12 characters. You will be signed out on your other devices.
      </p>

      <form onSubmit={handleSubmit} className="mt-5 space-y-4">
        {passwordFields.map((field) => (
          <label key={field.name} className="block">
            <span className="mb-2 block text-xs font-semibold text-[#657469]">{field.label}</span>
            <input
              type={showPasswords ? "text" : "password"}
              name={field.name}
              autoComplete={field.autoComplete}
              maxLength={128}
              required
              value={form[field.name]}
              onChange={(event) => setForm({ ...form, [field.name]: event.target.value })}
              className="h-11 w-full rounded-lg border border-[#DCE4DC] bg-white px-3 text-sm text-[#192B20] outline-none transition focus:border-[#1E5A3B] focus:ring-2 focus:ring-[#1E5A3B]/10"
            />
          </label>
        ))}

        <label className="flex w-fit items-center gap-2 text-xs text-[#657469]">
          <input
            type="checkbox"
            checked={showPasswords}
            onChange={(event) => setShowPasswords(event.target.checked)}
            className="h-4 w-4 accent-[#1E5A3B]"
          />
          Show passwords
        </label>

        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        {message && (
          <p role="status" className="rounded-lg border border-[#C9DFCE] bg-[#EFF7F0] px-3 py-2 text-sm text-[#1E5A3B]">
            {message}
          </p>
        )}

        <button
          type="submit"
          disabled={isLoading}
          className="h-11 rounded-lg bg-[#1E5A3B] px-5 text-sm font-semibold text-white hover:bg-[#174A31] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isLoading ? "Saving..." : "Change password"}
        </button>
      </form>
    </section>
  );
}