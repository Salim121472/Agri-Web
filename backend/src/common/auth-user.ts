import type { Role } from '../generated/prisma/enums';

/** The signed-in user, attached to every protected request by AccessTokenGuard. */
export type AuthUser = {
  id: string;
  name: string;
  email: string;
  role: Role;
  sessionId: string;
};

/** IP address and browser of the request, saved with sessions and security events. */
export type RequestMeta = {
  ipAddress: string | null;
  userAgent: string | null;
};

/** Role names exactly as the frontend shows them (StaffRole in the Next.js app). */
export const roleLabels: Record<Role, string> = {
  OWNER: 'Owner',
  MANAGER: 'Manager',
  CASHIER: 'Cashier',
  INVENTORY_STAFF: 'Inventory Staff',
  ACCOUNTANT: 'Accountant',
};