import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import * as argon2 from 'argon2';

import { AUTH } from '../auth/auth.constants';
import { AuthService } from '../auth/auth.service';
import { SessionsService } from '../auth/sessions.service';
import { roleLabels, type AuthUser, type RequestMeta } from '../common/auth-user';
import type { SecurityEvent, User } from '../generated/prisma/client';
import type { Role } from '../generated/prisma/enums';
import { MailService } from '../mail/mail.service';
import { PrismaService } from '../prisma/prisma.service';
import { SecurityEventsService } from '../security-events/security-events.service';
import type { AcceptInvitationDto, InviteStaffDto, UpdateStaffDto, UpdateStaffStatusDto } from './dto/users.dto';
import { ROLE_PERMISSIONS, ROLE_SUMMARIES } from './permissions';

/** "Inventory Staff" → INVENTORY_STAFF (the frontend sends the names it shows). */
const roleFromLabel = Object.fromEntries(Object.entries(roleLabels).map(([role, label]) => [label, role])) as Record<
  string,
  Role
>;

/** Display order on the Users page: Owner first, then the other roles. */
const roleOrder: Role[] = ['OWNER', 'MANAGER', 'CASHIER', 'INVENTORY_STAFF', 'ACCOUNTANT'];

type EventDetails = { byName?: string; by?: string; from?: string; to?: string; role?: string };

/**
 * Module 2 — Users, Roles & Permissions.
 * Staff are created by invitation: the account exists at once (no password),
 * the person opens the emailed link, chooses a password, signs in and sets up MFA.
 * Every change is saved as a security event, which is the staff member's activity history.
 */
@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auth: AuthService,
    private readonly sessions: SessionsService,
    private readonly mail: MailService,
    private readonly events: SecurityEventsService,
  ) {}

  // ─── Read ────────────────────────────────────────────────────────────────

  async list() {
    const users = await this.prisma.user.findMany({ orderBy: { createdAt: 'asc' } });
    return users
      .sort((a, b) => roleOrder.indexOf(a.role) - roleOrder.indexOf(b.role))
      .map((user) => this.toStaff(user));
  }

  /** Profile + sign-in info + activity history for the staff details page. */
  async details(id: string) {
    const user = await this.findOrFail(id);
    const events = await this.prisma.securityEvent.findMany({
      where: { userId: id },
      orderBy: { createdAt: 'desc' },
      take: 30,
    });

    const endedByOthers = events.find(
      (event) => event.type === 'ALL_SESSIONS_REVOKED' && (event.details as EventDetails | null)?.by !== id,
    );

    return {
      user: this.toStaff(user),
      security: {
        lastSignInAt: user.lastLoginAt?.toISOString(),
        revokedAt: endedByOthers?.createdAt.toISOString(),
        mfaEnabled: user.mfaEnabled,
      },
      activities: events.map((event) => ({
        id: event.id,
        userId: id,
        action: this.describe(event),
        date: event.createdAt.toISOString(),
      })),
    };
  }

  /** Every role with its summary and permissions (Roles & Permissions page, Add/Edit Staff form). */
  roles() {
    return roleOrder.map((role) => ({
      role: roleLabels[role],
      summary: ROLE_SUMMARIES[role],
      permissions: ROLE_PERMISSIONS[role],
    }));
  }

  // ─── Invite (Add Staff / Invite Staff) ───────────────────────────────────

  async invite(owner: AuthUser, dto: InviteStaffDto, meta: RequestMeta) {
    await this.assertEmailFree(dto.email);

    const user = await this.prisma.user.create({
      data: {
        name: dto.name,
        email: dto.email,
        phone: dto.phone || null,
        role: roleFromLabel[dto.role],
        // No password yet: it is chosen from the invitation link.
        passwordHash: null,
      },
    });

    await this.events.log({
      type: 'STAFF_INVITED',
      userId: user.id,
      email: user.email,
      meta,
      details: { by: owner.id, byName: owner.name, role: dto.role },
    });
    await this.sendInvitation(user, owner.name);

    return this.toStaff(user);
  }

  async resendInvitation(owner: AuthUser, id: string) {
    const user = await this.findOrFail(id);
    if (user.passwordHash) throw new BadRequestException('This person has already accepted the invitation.');
    if (user.status !== 'ACTIVE') throw new BadRequestException('Activate this account before sending a new invitation.');

    await this.sendInvitation(user, owner.name);
    return { message: `A new invitation was sent to ${user.email}.` };
  }

  /** Public: the invited person chooses a password. Opening the emailed link also verifies the email. */
  async acceptInvitation(dto: AcceptInvitationDto, meta: RequestMeta) {
    const record = await this.auth.useToken(dto.token, 'INVITATION');
    if (!record) throw new BadRequestException('This invitation link is invalid or has expired. Ask the shop owner to send a new one.');

    await this.prisma.user.update({
      where: { id: record.userId },
      data: {
        passwordHash: await argon2.hash(dto.password),
        passwordChangedAt: new Date(),
        emailVerifiedAt: record.user.emailVerifiedAt ?? new Date(),
      },
    });
    await this.events.log({ type: 'INVITATION_ACCEPTED', userId: record.userId, email: record.user.email, meta });

    return { message: 'Your account is ready. Sign in to set up MFA.' };
  }

  // ─── Edit / activate / deactivate ────────────────────────────────────────

  async update(owner: AuthUser, id: string, dto: UpdateStaffDto, meta: RequestMeta) {
    const user = await this.findOrFail(id);
    const newRole = roleFromLabel[dto.role];

    // The Owner role cannot be given away or taken from the Owner.
    if ((newRole === 'OWNER') !== (user.role === 'OWNER')) {
      throw new ForbiddenException('The Owner role cannot be assigned or removed here.');
    }
    if (dto.email !== user.email) await this.assertEmailFree(dto.email);

    const emailChanged = dto.email !== user.email;
    const updated = await this.prisma.user.update({
      where: { id },
      data: { name: dto.name, email: dto.email, phone: dto.phone || null, role: newRole },
    });

    if (newRole !== user.role) {
      // New role = new permissions: end every session so they sign in again with the new access.
      const ended = await this.sessions.revokeAll(id, `Role changed by ${owner.name}`);
      await this.events.log({
        type: 'ROLE_CHANGED',
        userId: id,
        meta,
        details: { by: owner.id, byName: owner.name, from: roleLabels[user.role], to: dto.role, sessionsEnded: ended },
      });
    } else {
      await this.events.log({ type: 'STAFF_UPDATED', userId: id, meta, details: { by: owner.id, byName: owner.name } });
    }

    // Invitation not accepted yet and the email was corrected: the old link stops working
    // (createToken ends older tokens) and a new one goes to the new address.
    if (emailChanged && !updated.passwordHash && updated.status === 'ACTIVE') {
      await this.sendInvitation(updated, owner.name);
    }

    return this.toStaff(updated);
  }

  async setStatus(owner: AuthUser, id: string, dto: UpdateStaffStatusDto, meta: RequestMeta) {
    const user = await this.findOrFail(id);
    if (user.role === 'OWNER') throw new ForbiddenException('The Owner account cannot be deactivated.');
    if (user.id === owner.id) throw new ForbiddenException('You cannot deactivate your own account.');

    const status = dto.status === 'Active' ? 'ACTIVE' : 'DISABLED';
    const updated = await this.prisma.user.update({ where: { id }, data: { status } });

    // A disabled account is signed out everywhere at once.
    if (status === 'DISABLED') await this.sessions.revokeAll(id, `Deactivated by ${owner.name}`);

    await this.events.log({
      type: status === 'ACTIVE' ? 'STAFF_ENABLED' : 'STAFF_DISABLED',
      userId: id,
      meta,
      details: { by: owner.id, byName: owner.name },
    });

    return this.toStaff(updated);
  }

  // ─── Helpers ─────────────────────────────────────────────────────────────

  /** The shape the frontend uses (StaffUser in data/users/users.ts). */
  private toStaff(user: User) {
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone ?? '',
      role: roleLabels[user.role],
      accessSummary: ROLE_SUMMARIES[user.role],
      status: user.status === 'ACTIVE' ? 'Active' : 'Disabled',
      /** true until the person accepts the invitation and chooses a password. */
      invitePending: !user.passwordHash,
      createdAt: user.createdAt.toISOString(),
    };
  }

  private async findOrFail(id: string) {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) throw new NotFoundException('Staff member not found.');
    return user;
  }

  private async assertEmailFree(email: string) {
    if (await this.prisma.user.findUnique({ where: { email } })) {
      throw new ConflictException('A staff member with this email already exists.');
    }
  }

  private async sendInvitation(user: User, ownerName: string) {
    const token = await this.auth.createToken(user.id, 'INVITATION', AUTH.inviteHours * 3_600_000);
    try {
      await this.mail.send({
        to: user.email,
        subject: `You're invited to ${this.mail.appName()}`,
        text: `Hi ${user.name},\n\n${ownerName} invited you to ${this.mail.appName()} as ${roleLabels[user.role]}.\n\nOpen this link to choose your password (valid for ${AUTH.inviteHours} hours):\n${this.mail.frontendLink(`/accept-invite?token=${token}`)}\n\nAfter that, sign in and set up MFA with an authenticator app.`,
      });
    } catch {
      // The staff member is saved, so inviting them again would only say "already exists".
      throw new ServiceUnavailableException(
        'The staff member is saved, but the invitation email could not be sent. Check the email settings, then use "Resend invitation".',
      );
    }
  }

  /** One readable line per event for "Activity History". */
  private describe(event: SecurityEvent) {
    const d = (event.details ?? {}) as EventDetails;
    const by = d.byName ? ` by ${d.byName}` : '';

    switch (event.type) {
      case 'STAFF_INVITED':
        return `Invited as ${d.role ?? 'staff'}${by}`;
      case 'INVITATION_ACCEPTED':
        return 'Accepted the invitation and chose a password';
      case 'STAFF_UPDATED':
        return `Staff profile updated${by}`;
      case 'ROLE_CHANGED':
        return `Role changed from ${d.from} to ${d.to}${by}; sessions ended`;
      case 'STAFF_DISABLED':
        return `Account deactivated${by}`;
      case 'STAFF_ENABLED':
        return `Account activated${by}`;
      case 'ALL_SESSIONS_REVOKED':
        return d.by === event.userId ? 'Signed out on other devices' : `All sessions ended${by}`;
      case 'LOGIN_SUCCESS':
        return 'Signed in';
      case 'LOGIN_FAILED':
        return 'Failed sign-in attempt';
      case 'LOGOUT':
        return 'Signed out';
      case 'MFA_ENABLED':
        return 'Set up MFA';
      case 'PASSWORD_CHANGED':
        return 'Changed password';
      case 'PASSWORD_RESET':
        return 'Reset password';
      default:
        // e.g. ACCOUNT_LOCKED → "Account locked"
        return event.type.charAt(0) + event.type.slice(1).toLowerCase().replace(/_/g, ' ');
    }
  }
}