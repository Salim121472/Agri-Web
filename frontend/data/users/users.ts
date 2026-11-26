export type StaffRole =
  | "Owner"
  | "Manager"
  | "Cashier"
  | "Inventory Staff"
  | "Accountant";

export type StaffStatus = "Active" | "Disabled";

export type StaffUser = {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: StaffRole;
  accessSummary: string;
  status: StaffStatus;
};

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

export const initialStaffUsers: StaffUser[] = [
  {
    id: "1",
    name: "Kamran Javaid",
    email: "kamran@example.com",
    phone: "0300 1234567",
    role: "Owner",
    accessSummary: "All modules",
    status: "Active",
  },
  {
    id: "2",
    name: "Ali Raza",
    email: "ali@example.com",
    phone: "0312 1234567",
    role: "Manager",
    accessSummary: "Operations + reports",
    status: "Active",
  },
  {
    id: "3",
    name: "Usman Khan",
    email: "usman@example.com",
    phone: "0333 1234567",
    role: "Cashier",
    accessSummary: "POS + customers",
    status: "Active",
  },
  {
    id: "4",
    name: "Bilal Ahmed",
    email: "bilal@example.com",
    phone: "0344 1234567",
    role: "Inventory Staff",
    accessSummary: "Products + stock",
    status: "Active",
  },
  {
    id: "5",
    name: "Sara Iqbal",
    email: "sara@example.com",
    phone: "0301 1234567",
    role: "Accountant",
    accessSummary: "Payments + expenses",
    status: "Disabled",
  },
];

// Demonstration activity history.
export const initialStaffActivities: StaffActivity[] = [
  {
    id: "a1",
    userId: "2",
    action: "Updated product information",
    date: "07 Oct 2026",
  },
  {
    id: "a2",
    userId: "3",
    action: "Completed a POS sale",
    date: "07 Oct 2026",
  },
  {
    id: "a3",
    userId: "4",
    action: "Reviewed inventory",
    date: "06 Oct 2026",
  },
];

export function getInitials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

/*
 * Demo staff storage. localStorage is used so the Users page, sign-in and
 * other open tabs all read the same staff list (for example, a disabled
 * account cannot sign in). Replace with the NestJS users API later.
 */
export const STAFF_STORAGE_KEY = "agribusiness-demo-users-v1";

export function loadStaffUsers(): StaffUser[] {
  if (typeof window === "undefined") return initialStaffUsers;

  try {
    const stored = localStorage.getItem(STAFF_STORAGE_KEY);
    const parsed: unknown = stored ? JSON.parse(stored) : null;
    return Array.isArray(parsed) ? (parsed as StaffUser[]) : initialStaffUsers;
  } catch {
    return initialStaffUsers;
  }
}

export function saveStaffUsers(users: StaffUser[]) {
  localStorage.setItem(STAFF_STORAGE_KEY, JSON.stringify(users));
}