import type { StaffRole } from "@/data/users/users";

/*
 * Role permissions (Module 2).
 * One place that decides what each role can see and do.
 * The backend must enforce the same rules on every API call; the frontend
 * only hides what a role is not allowed to use.
 */

export type Permission =
  | "products.view"
  | "products.manage"
  | "products.cost"
  | "inventory.view"
  | "purchases.view"
  | "suppliers.view"
  | "customers.view"
  | "pos.use"
  | "sales.cancel"
  | "credit.view"
  | "payments.view"
  | "returns.view"
  | "returns.approve"
  | "orders.view"
  | "expenses.view"
  | "reports.view"
  | "reports.financial"
  | "audit.view"
  | "notifications.view"
  | "users.manage"
  | "settings.manage";

/** Rows shown on the Roles & Permissions page, in display order. */
export const permissionList: { key: Permission; label: string }[] = [
  { key: "products.view", label: "View products" },
  { key: "products.manage", label: "Add / edit products and categories" },
  { key: "products.cost", label: "See and change purchase cost prices" },
  { key: "inventory.view", label: "Inventory, batches and stock adjustments" },
  { key: "purchases.view", label: "Purchases" },
  { key: "suppliers.view", label: "Suppliers" },
  { key: "customers.view", label: "Customers" },
  { key: "pos.use", label: "POS / complete sales" },
  { key: "sales.cancel", label: "Cancel completed sales" },
  { key: "credit.view", label: "Credit ledger (udhaar)" },
  { key: "payments.view", label: "Payments and cash" },
  { key: "returns.view", label: "Returns" },
  { key: "returns.approve", label: "Approve or reject returns (stock and refunds)" },
  { key: "orders.view", label: "Online orders" },
  { key: "expenses.view", label: "Expenses" },
  { key: "reports.view", label: "Reports" },
  { key: "reports.financial", label: "Sales, profit and receivable figures" },
  { key: "audit.view", label: "Audit log" },
  { key: "notifications.view", label: "Notifications" },
  { key: "users.manage", label: "Manage staff, roles and sessions" },
  { key: "settings.manage", label: "Business settings" },
];

const allPermissions = permissionList.map((item) => item.key);

export const rolePermissions: Record<StaffRole, Permission[]> = {
  // The Owner has full control.
  Owner: allPermissions,

  // Runs daily operations; staff and settings stay with the Owner.
  Manager: allPermissions.filter(
    (key) => key !== "users.manage" && key !== "settings.manage"
  ),

  // Sells and handles customers; no cost prices or financial reports.
  Cashier: [
    "products.view",
    "customers.view",
    "pos.use",
    "credit.view",
    "returns.view",
    "orders.view",
    "notifications.view",
  ],

  // Manages catalog and stock; no financial data by default.
  "Inventory Staff": [
    "products.view",
    "products.manage",
    "inventory.view",
    "suppliers.view",
    "notifications.view",
  ],

  // Money side of the business.
  Accountant: [
    "products.view",
    "products.cost",
    "purchases.view",
    "suppliers.view",
    "customers.view",
    "credit.view",
    "payments.view",
    "expenses.view",
    "reports.view",
    "reports.financial",
    "notifications.view",
  ],
};

export function hasPermission(role: StaffRole, permission: Permission) {
  return rolePermissions[role].includes(permission);
}

/** Dashboard route segment → permission needed to open it. */
const routePermissions: Record<string, Permission> = {
  products: "products.view",
  inventory: "inventory.view",
  purchases: "purchases.view",
  suppliers: "suppliers.view",
  customers: "customers.view",
  pos: "pos.use",
  "credit-ledger": "credit.view",
  payments: "payments.view",
  returns: "returns.view",
  orders: "orders.view",
  expenses: "expenses.view",
  reports: "reports.view",
  "audit-logs": "audit.view",
  notifications: "notifications.view",
  users: "users.manage",
  settings: "settings.manage",
};

/** Product screens that change data need more than view access. */
const productManageViews = ["new", "edit", "edit-category"];

/** Supplier forms include the opening payable, so view access is not enough (e.g. Inventory Staff). */
const supplierManageViews = ["new", "edit"];

/** Permission needed for a dashboard URL, or null when every signed-in user may open it. */
export function getRequiredPermission(pathname: string, view?: string | null) {
  const segment = pathname.split("/")[2];
  if (!segment) return null;

  if (segment === "products" && view && productManageViews.includes(view)) {
    return "products.manage";
  }

  if (segment === "suppliers" && view && supplierManageViews.includes(view)) {
    return "purchases.view";
  }

  return routePermissions[segment] ?? null;
}

/** Works with plain paths and sidebar links such as "/dashboard/products?view=categories". */
export function canAccessPath(role: StaffRole, href: string) {
  const url = new URL(href, "http://local");
  const permission = getRequiredPermission(url.pathname, url.searchParams.get("view"));
  return permission === null || hasPermission(role, permission);
}