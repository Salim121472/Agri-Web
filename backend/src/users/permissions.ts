import type { Role } from '../generated/prisma/enums';

/*
 * Module 2 — Roles & Permissions.
 * The ONE place that decides what each role may do. The API checks these on
 * every request (PermissionsGuard). The frontend receives the same list in the
 * session and only uses it to hide pages and buttons.
 */

export const PERMISSIONS = [
  'products.view',
  'products.manage',
  'products.cost',
  'inventory.view',
  'purchases.view',
  'suppliers.view',
  'customers.view',
  'pos.use',
  'sales.cancel',
  'credit.view',
  'payments.view',
  'returns.view',
  'returns.approve',
  'orders.view',
  'expenses.view',
  'reports.view',
  'reports.financial',
  'audit.view',
  'notifications.view',
  'users.manage',
  'settings.manage',
] as const;

export type Permission = (typeof PERMISSIONS)[number];

export const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  // The Owner has full control.
  OWNER: PERMISSIONS,

  // Runs daily operations; staff and settings stay with the Owner.
  MANAGER: PERMISSIONS.filter((key) => key !== 'users.manage' && key !== 'settings.manage'),

  // Sells and handles customers; no cost prices or financial reports.
  CASHIER: [
    'products.view',
    'customers.view',
    'pos.use',
    'credit.view',
    'returns.view',
    'orders.view',
    'notifications.view',
  ],

  // Manages catalog and stock; no financial data by default.
  INVENTORY_STAFF: ['products.view', 'products.manage', 'inventory.view', 'suppliers.view', 'notifications.view'],

  // Money side of the business.
  ACCOUNTANT: [
    'products.view',
    'products.cost',
    'purchases.view',
    'suppliers.view',
    'customers.view',
    'credit.view',
    'payments.view',
    'expenses.view',
    'reports.view',
    'reports.financial',
    'notifications.view',
  ],
};

/** Short text shown in the staff list ("Access Summary"). */
export const ROLE_SUMMARIES: Record<Role, string> = {
  OWNER: 'All modules',
  MANAGER: 'Operations + reports',
  CASHIER: 'POS + customers',
  INVENTORY_STAFF: 'Products + stock',
  ACCOUNTANT: 'Payments + expenses',
};

export function hasPermission(role: Role, permission: Permission) {
  return ROLE_PERMISSIONS[role].includes(permission);
}