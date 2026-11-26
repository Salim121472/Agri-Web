"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { roles, type StaffRole } from "@/data/users/users";

type InvitationStatus = "Pending" | "Active";

type Invitation = {
  id: string;
  name: string;
  email: string;
  role: StaffRole;
  status: InvitationStatus;
};

const STORAGE_KEY = "agribusiness-demo-invitations-v1";

const initialInvitations: Invitation[] = [
  {
    id: "invite-1",
    name: "Sara Iqbal",
    role: "Accountant",
    email: "sara@agribusiness.pk",
    status: "Pending",
  },
  {
    id: "invite-2",
    name: "Bilal Ahmed",
    role: "Inventory Staff",
    email: "bilal@agribusiness.pk",
    status: "Active",
  },
  {
    id: "invite-3",
    name: "Usman Khan",
    role: "Cashier",
    email: "usman@agribusiness.pk",
    status: "Active",
  },
];

/** Saved invitations, or the demo list. Read in the browser only (see the users page). */
function loadInvitations(): Invitation[] {
  try {
    const stored = sessionStorage.getItem(STORAGE_KEY);
    const parsed: unknown = stored ? JSON.parse(stored) : null;
    return Array.isArray(parsed) ? (parsed as Invitation[]) : initialInvitations;
  } catch {
    return initialInvitations;
  }
}

const inputClass =
  "h-[34px] w-full rounded-[8px] border border-[#DCE3DB] bg-white px-3 text-[12px] text-[#1C2A20] outline-none focus:border-[#287B4B] focus:ring-2 focus:ring-[#287B4B]/10";

export default function InviteStaffView() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<StaffRole>("Cashier");
  const [invitations, setInvitations] =
    useState<Invitation[]>(loadInvitations);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");

    const cleanName = name.trim();
    const cleanEmail = email.trim().toLowerCase();

    if (!cleanName || !cleanEmail) {
      setError("Full name and email are required.");
      return;
    }

    if (
      invitations.some(
        (invite) => invite.email.toLowerCase() === cleanEmail
      )
    ) {
      setError("An invitation already exists for this email.");
      return;
    }

    const invitation: Invitation = {
      id: crypto.randomUUID(),
      name: cleanName,
      email: cleanEmail,
      role,
      status: "Pending",
    };

    const next = [invitation, ...invitations];

    setInvitations(next);
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(next));

    setName("");
    setEmail("");
    setRole("Cashier");

    setMessage(
      "Demo invitation saved as Pending. No email was sent."
    );
  }

  return (
    <div className="w-full">
      {/* Page heading */}
      <div className="mb-[37px]">
        <h1 className="text-[25px] font-semibold tracking-tight text-[#192820]">
          Invite staff
        </h1>
        <p className="mt-1 text-[12px] text-[#6E7B71]">
          Invite team members and assign the minimum role they need.
        </p>
      </div>

      {/* Invitation form */}
      <form onSubmit={handleSubmit}>
        <div className="grid grid-cols-1 gap-5 md:grid-cols-[1.2fr_1.45fr_1fr]">
          <label className="block">
            <span className="mb-[7px] block text-[11px] font-semibold text-[#667368]">
              Full name
            </span>
            <input
              required
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Usman Khan"
              className={inputClass}
            />
          </label>

          <label className="block">
            <span className="mb-[7px] block text-[11px] font-semibold text-[#667368]">
              Email
            </span>
            <input
              required
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="usman@agribusiness.pk"
              className={inputClass}
            />
          </label>

          <label className="block">
            <span className="mb-[7px] block text-[11px] font-semibold text-[#667368]">
              Role
            </span>
            <select
              required
              value={role}
              onChange={(e) =>
                setRole(e.target.value as StaffRole)
              }
              className={inputClass}
            >
              {roles
                .filter((item) => item !== "Owner")
                .map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
            </select>
          </label>
        </div>

        {/* Workflow card */}
        <div className="mt-[28px] min-h-[95px] rounded-[11px] border border-[#DCE4DC] bg-[#F7F9F7] px-[18px] py-[20px]">
          <h2 className="text-[13px] font-semibold text-[#1E2B22]">
            Invitation workflow
          </h2>

          <p className="mt-[10px] text-[11px] leading-relaxed text-[#67756A]">
            1. Admin sends invite → 2. User verifies email →
            3. Creates password → 4. Configures MFA →
            5. Account active
          </p>
        </div>

        {error && (
          <p role="alert" className="mt-4 text-sm text-red-600">
            {error}
          </p>
        )}

        {message && (
          <p role="status" className="mt-4 text-sm text-[#1E5A3B]">
            {message}
          </p>
        )}

        {/* Form buttons */}
        <div className="mt-[21px] flex flex-wrap items-center gap-[13px]">
          <button
            type="submit"
            className="inline-flex h-11 items-center gap-2 rounded-lg border border-[#1E5A3B] bg-white px-4 text-sm font-semibold text-[#1E5A3B] hover:bg-[#1E5A3B] hover:text-white cursor-pointer"
          >
            Send invitation (demo)
          </button>

          <Link
            href="/dashboard/users"
            className="inline-flex h-11 items-center gap-2 rounded-lg border border-[#1E5A3B] bg-white px-4 text-sm font-semibold text-[#1E5A3B] hover:bg-[#1E5A3B] hover:text-white"
          >
            Cancel
          </Link>
        </div>
      </form>

      {/* Invitation table */}
      <div className="mt-[125px] overflow-hidden rounded-[11px] border border-[#DDE5DD] bg-white">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[670px] border-collapse text-left">
            <thead className="bg-[#F6F8F6]">
              <tr>
                {["User", "Role", "Email", "Status"].map(
                  (heading) => (
                    <th
                      key={heading}
                      scope="col"
                      className="px-[11px] py-[12px] text-[11px] font-semibold text-[#6D7B70]"
                    >
                      {heading}
                    </th>
                  )
                )}
              </tr>
            </thead>

            <tbody>
              {invitations.map((invitation) => (
                <tr
                  key={invitation.id}
                  className="border-t border-[#EEF1ED]"
                >
                  <td className="px-[11px] py-[10px] text-[11px] text-[#1D2B22]">
                    {invitation.name}
                  </td>
                  <td className="px-[11px] py-[10px] text-[11px] text-[#1D2B22]">
                    {invitation.role}
                  </td>
                  <td className="px-[11px] py-[10px] text-[11px] text-[#1D2B22]">
                    {invitation.email}
                  </td>
                  <td className="px-[11px] py-[6px]">
                    <span
                      className={`inline-flex min-w-[92px] justify-center rounded-full px-4 py-[6px] text-[10px] font-semibold ${
                        invitation.status === "Active"
                          ? "bg-[#E7F3EA] text-[#205D38]"
                          : "bg-[#FFF2D9] text-[#A66A14]"
                      }`}
                    >
                      {invitation.status}
                    </span>
                  </td>
                </tr>
              ))}

              {invitations.length === 0 && (
                <tr>
                  <td
                    colSpan={4}
                    className="py-10 text-center text-sm text-[#718075]"
                  >
                    No invitations found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}