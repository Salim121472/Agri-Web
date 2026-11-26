import type { StaffSecurity } from "@/data/auth/auth";
import type { Permission } from "@/data/auth/permissions";
import type { StaffActivity, StaffRole, StaffUser } from "@/data/users/users";

/*
 * Module 2 API shapes (NestJS /api/users and /api/invitations).
 * They match backend/src/users/users.service.ts and dto/users.dto.ts.
 */

/** GET /api/users/roles — one row per role. */
export type RoleInfo = {
  role: StaffRole;
  summary: string;
  permissions: Permission[];
};

/** GET /api/users/:id */
export type StaffDetailsResponse = {
  user: StaffUser;
  security: StaffSecurity;
  activities: StaffActivity[];
};

/** What the Add / Edit Staff form and the Invite form send. */
export type StaffFormInput = {
  name: string;
  email: string;
  phone: string;
  role: StaffRole;
};

/** PATCH /api/users/:id */
export type UpdateStaffRequest = StaffFormInput & { id: string };

/** PATCH /api/users/:id/status */
export type StaffStatusRequest = {
  id: string;
  status: StaffUser["status"];
};

/** POST /api/invitations/accept */
export type AcceptInvitationRequest = {
  token: string;
  password: string;
};