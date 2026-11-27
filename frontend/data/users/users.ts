/*
 * Staff types and role labels (Module 2).
 * Staff records come from the NestJS API (redux/services/usersApi.ts).
 */

export type StaffRole =
  | "Owner"
  | "Manager"
  | "Cashier"
  | "Inventory Staff"
  | "Accountant";

export type StaffStatus = "Active" | "Disabled";

/** One staff member, exactly as GET /api/users sends it. */
export type StaffUser = {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: StaffRole;
  accessSummary: string;
  status: StaffStatus;
  /** true until the person accepts the invitation and chooses a password. */
  invitePending?: boolean;
  createdAt?: string;
};

/** One line of "Activity History" (GET /api/users/:id). */
export type StaffActivity = {
  id: string;
  userId: string;
  action: string;
  date: string;
};

export const roles: StaffRole[] = [
  "Owner",
  "Manager",
  "Cashier",
  "Inventory Staff",
  "Accountant",
];

export const roleSummaries: Record<StaffRole, string> = {
  Owner: "All modules",
  Manager: "Operations + reports",
  Cashier: "POS + customers",
  "Inventory Staff": "Products + stock",
  Accountant: "Payments + expenses",
};

export function getInitials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}