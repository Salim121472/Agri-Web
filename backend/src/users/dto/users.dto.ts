import { Transform } from 'class-transformer';
import { IsEmail, IsIn, IsNotEmpty, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';

/*
 * Request bodies for /api/users (Module 2). Unknown fields are rejected (see main.ts).
 * Roles are sent with the same names the frontend shows ("Cashier", "Inventory Staff", ...).
 */

const normalizeEmail = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toLowerCase() : value;

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

/** Roles the Owner can give to staff. The Owner role is never given away. */
export const STAFF_ROLE_LABELS = ['Manager', 'Cashier', 'Inventory Staff', 'Accountant'] as const;
export type StaffRoleLabel = (typeof STAFF_ROLE_LABELS)[number];

/** "Add Staff" and "Invite Staff": creates the account and emails an invitation link. */
export class InviteStaffDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'Full name is required.' })
  @MaxLength(120)
  name: string;

  @Transform(normalizeEmail)
  @IsEmail({}, { message: 'Enter a valid email address.' })
  @MaxLength(254)
  email: string;

  @IsOptional()
  @Transform(trim)
  @Matches(/^$|^[0-9+()\-\s]{7,20}$/, { message: 'Enter a valid phone number.' })
  phone?: string;

  @IsIn(STAFF_ROLE_LABELS, { message: 'Choose a valid role.' })
  role: StaffRoleLabel;
}

/** "Edit Staff". "Owner" is accepted only for the Owner's own record (the role stays locked). */
export class UpdateStaffDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'Full name is required.' })
  @MaxLength(120)
  name: string;

  @Transform(normalizeEmail)
  @IsEmail({}, { message: 'Enter a valid email address.' })
  @MaxLength(254)
  email: string;

  @IsOptional()
  @Transform(trim)
  @Matches(/^$|^[0-9+()\-\s]{7,20}$/, { message: 'Enter a valid phone number.' })
  phone?: string;

  @IsIn(['Owner', ...STAFF_ROLE_LABELS], { message: 'Choose a valid role.' })
  role: 'Owner' | StaffRoleLabel;
}

/** Deactivate / activate an account. */
export class UpdateStaffStatusDto {
  @IsIn(['Active', 'Disabled'], { message: 'Status must be Active or Disabled.' })
  status: 'Active' | 'Disabled';
}

/** Invited staff choose their password from the emailed link. */
export class AcceptInvitationDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  token: string;

  @IsString()
  @MinLength(8, { message: 'Password must be at least 8 characters.' })
  @MaxLength(128)
  @Matches(/[A-Za-z]/, { message: 'Password must contain a letter.' })
  @Matches(/\d/, { message: 'Password must contain a number.' })
  password: string;
}