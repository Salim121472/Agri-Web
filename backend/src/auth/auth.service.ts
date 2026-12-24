import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as argon2 from 'argon2';

import { roleLabels, type AuthUser, type RequestMeta } from '../common/auth-user';
import { randomToken, sha256 } from '../common/crypto';
import type { User } from '../generated/prisma/client';
import type { AuthTokenType } from '../generated/prisma/enums';
import { MailService } from '../mail/mail.service';
import { PrismaService } from '../prisma/prisma.service';
import { SecurityEventsService } from '../security-events/security-events.service';
import { AUTH } from './auth.constants';
import type {
  ChangePasswordDto,
  LoginDto,
  MfaLoginDto,
  RegisterOwnerDto,
  ResetPasswordDto,
} from './dto/auth.dto';
import { MfaService } from './mfa.service';
import { SessionsService, type IssuedSession } from './sessions.service';

type MfaTokenPayload = { sub: string; typ: 'mfa'; rem: boolean };

/** Same answer for a wrong email and a wrong password, so accounts cannot be guessed. */
const WRONG_LOGIN = 'Incorrect email or password.';

/** Sign-in result: either a session, or "MFA code needed" with a short-lived token. */
export type LoginResult =
  | { mfaRequired: true; mfaToken: string }
  | { mfaRequired: false; issued: IssuedSession; user: User };

@Injectable()
export class AuthService {
  /** Used when the email does not exist, so a wrong email takes as long as a wrong password. */
  private dummyHash: Promise<string> = argon2.hash('not-a-real-password');

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly sessions: SessionsService,
    private readonly mfa: MfaService,
    private readonly mail: MailService,
    private readonly events: SecurityEventsService,
  ) {}

  /** The session object the frontend stores (same shape as AuthSession in the Next.js app). */
  toClientSession(user: Pick<User, 'id' | 'name' | 'email' | 'role' | 'mfaEnabled'>, issued: IssuedSession) {
    return {
      accessToken: issued.accessToken,
      accessTokenExpiresAt: issued.accessTokenExpiresAt.toISOString(),
      session: {
        userId: user.id,
        name: user.name,
        email: user.email,
        role: roleLabels[user.role],
        signedInAt: issued.session.createdAt.toISOString(),
        expiresAt: issued.session.expiresAt.toISOString(),
        rememberDevice: issued.session.rememberDevice,
        /** false → the frontend sends the user to Set up MFA (required for every role). */
        mfaEnabled: user.mfaEnabled,
      },
    };
  }

  // ─── Owner sign-up and email verification ───────────────────────────────

  /** First-time setup. Creates the Owner and the shop name. Closed once any user exists. */
  async registerOwner(dto: RegisterOwnerDto, meta: RequestMeta) {
    if ((await this.prisma.user.count()) > 0) {
      throw new ForbiddenException('This shop is already set up. Ask the owner to add your account.');
    }

    const passwordHash = await argon2.hash(dto.password);
    const user = await this.prisma.$transaction(async (tx) => {
      const owner = await tx.user.create({
        data: {
          name: `${dto.firstName} ${dto.lastName}`,
          email: dto.email,
          phone: dto.phone,
          passwordHash,
          role: 'OWNER',
          passwordChangedAt: new Date(),
        },
      });
      await tx.businessSetting.upsert({
        where: { id: 1 },
        create: { id: 1, shopName: dto.businessName },
        update: { shopName: dto.businessName },
      });
      return owner;
    });

    await this.events.log({ type: 'OWNER_REGISTERED', userId: user.id, email: user.email, meta });
    await this.sendVerificationEmail(user);

    return { message: 'Account created. Check your email to verify your address, then sign in.' };
  }

  async verifyEmail(token: string, meta: RequestMeta) {
    const record = await this.useToken(token, 'EMAIL_VERIFICATION');
    if (!record) throw new BadRequestException('This verification link is invalid or has expired.');

    await this.prisma.user.update({
      where: { id: record.userId },
      data: { emailVerifiedAt: new Date() },
    });
    await this.events.log({ type: 'EMAIL_VERIFIED', userId: record.userId, meta });

    return { message: 'Email verified. You can sign in now.' };
  }

  /** Always answers the same way, whether or not the email exists. */
  async resendVerification(email: string) {
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (user && !user.emailVerifiedAt && user.status === 'ACTIVE') await this.sendVerificationEmail(user);

    return { message: 'If this email needs verifying, a new link has been sent.' };
  }

  // ─── Sign in ─────────────────────────────────────────────────────────────

  async login(dto: LoginDto, meta: RequestMeta): Promise<LoginResult> {
    const user = await this.prisma.user.findUnique({ where: { email: dto.email } });

    if (!user) {
      await this.passwordMatches(await this.dummyHash, dto.password);
      await this.events.log({ type: 'LOGIN_FAILED', email: dto.email, meta, details: { reason: 'unknown email' } });
      throw new UnauthorizedException(WRONG_LOGIN);
    }

    this.assertNotLocked(user);

    // Invited staff who have not chosen a password yet cannot sign in.
    if (!user.passwordHash || !(await this.passwordMatches(user.passwordHash, dto.password))) {
      await this.recordFailure(user, meta, 'wrong password');
      throw new UnauthorizedException(WRONG_LOGIN);
    }

    // Checked after the password, so these messages never reveal anything to a stranger.
    if (user.status !== 'ACTIVE') {
      await this.events.log({ type: 'LOGIN_BLOCKED', userId: user.id, email: user.email, meta, details: { reason: 'disabled' } });
      throw new ForbiddenException('This account is disabled. Please contact the shop owner.');
    }
    if (!user.emailVerifiedAt) {
      await this.events.log({ type: 'LOGIN_BLOCKED', userId: user.id, email: user.email, meta, details: { reason: 'email not verified' } });
      throw new ForbiddenException('Please verify your email first. Check your inbox or request a new link.');
    }

    if (user.mfaEnabled) {
      const payload: MfaTokenPayload = { sub: user.id, typ: 'mfa', rem: dto.rememberDevice ?? false };
      const mfaToken = await this.jwt.signAsync(payload, { expiresIn: AUTH.mfaTokenSeconds });
      return { mfaRequired: true, mfaToken };
    }

    return { mfaRequired: false, user, issued: await this.completeLogin(user, dto.rememberDevice ?? false, meta, 'password') };
  }

  /** Second step for MFA accounts: 6-digit code or a recovery code. */
  async loginWithMfa(dto: MfaLoginDto, meta: RequestMeta) {
    if (!dto.code && !dto.recoveryCode) throw new BadRequestException('Enter your code.');

    let payload: MfaTokenPayload;
    try {
      payload = await this.jwt.verifyAsync<MfaTokenPayload>(dto.mfaToken);
    } catch {
      throw new UnauthorizedException('This sign-in took too long. Please sign in again.');
    }
    if (payload.typ !== 'mfa') throw new UnauthorizedException('Please sign in again.');

    const user = await this.prisma.user.findUnique({ where: { id: payload.sub } });
    if (!user || user.status !== 'ACTIVE' || !user.mfaEnabled) throw new UnauthorizedException('Please sign in again.');
    this.assertNotLocked(user);

    const valid = dto.code
      ? await this.mfa.verifyTotp(user, dto.code)
      : await this.mfa.useRecoveryCode(user, dto.recoveryCode as string, meta);

    if (!valid) {
      await this.recordFailure(user, meta, dto.code ? 'wrong MFA code' : 'wrong recovery code', 'MFA_CHALLENGE_FAILED');
      throw new UnauthorizedException('That code is not correct.');
    }

    return { user, issued: await this.completeLogin(user, payload.rem, meta, dto.code ? 'mfa' : 'recovery code') };
  }

  private async completeLogin(user: User, rememberDevice: boolean, meta: RequestMeta, method: string) {
    await this.prisma.user.update({
      where: { id: user.id },
      data: { failedLoginCount: 0, lockedUntil: null, lastLoginAt: new Date() },
    });
    const issued = await this.sessions.create(user.id, rememberDevice, meta);
    await this.events.log({
      type: 'LOGIN_SUCCESS',
      userId: user.id,
      email: user.email,
      meta,
      details: { method, rememberDevice, sessionId: issued.session.id },
    });
    return issued;
  }

  /** False (never an error) when the password is wrong or the stored hash is damaged. */
  private async passwordMatches(hash: string, password: string) {
    try {
      return await argon2.verify(hash, password);
    } catch {
      return false;
    }
  }

  private assertNotLocked(user: User) {
    if (user.lockedUntil && user.lockedUntil > new Date()) {
      const minutes = Math.ceil((user.lockedUntil.getTime() - Date.now()) / 60_000);
      throw new ForbiddenException(`Too many failed attempts. Try again in ${minutes} minute(s) or reset your password.`);
    }
  }

  /** Counts a failed attempt and locks the account after too many in a row. */
  private async recordFailure(
    user: User,
    meta: RequestMeta,
    reason: string,
    type: 'LOGIN_FAILED' | 'MFA_CHALLENGE_FAILED' = 'LOGIN_FAILED',
  ) {
    const updated = await this.prisma.user.update({
      where: { id: user.id },
      data: { failedLoginCount: { increment: 1 } },
    });
    await this.events.log({ type, userId: user.id, email: user.email, meta, details: { reason, attempt: updated.failedLoginCount } });

    if (updated.failedLoginCount >= AUTH.maxFailedLogins) {
      await this.prisma.user.update({
        where: { id: user.id },
        data: { failedLoginCount: 0, lockedUntil: new Date(Date.now() + AUTH.lockMinutes * 60_000) },
      });
      await this.events.log({ type: 'ACCOUNT_LOCKED', userId: user.id, email: user.email, meta, details: { minutes: AUTH.lockMinutes } });
    }
  }

  // ─── Passwords ───────────────────────────────────────────────────────────

  /** Always answers the same way, whether or not the email exists. */
  async forgotPassword(email: string, meta: RequestMeta) {
    const user = await this.prisma.user.findUnique({ where: { email } });

    if (user && user.status === 'ACTIVE') {
      const token = await this.createToken(user.id, 'PASSWORD_RESET', AUTH.resetPasswordMinutes * 60_000);
      this.mail.sendInBackground({
        to: user.email,
        subject: `Reset your ${this.mail.appName()} password`,
        text: `Hi ${user.name},\n\nOpen this link to choose a new password (valid for ${AUTH.resetPasswordMinutes} minutes):\n${this.mail.frontendLink(`/reset-password?token=${token}`)}\n\nIf you did not ask for this, you can ignore this email.`,
      });
      await this.events.log({ type: 'PASSWORD_RESET_REQUESTED', userId: user.id, email, meta });
    }

    return { message: 'If an account uses this email, a reset link has been sent.' };
  }

  /** Sets a new password and signs the user out everywhere. */
  async resetPassword(dto: ResetPasswordDto, meta: RequestMeta) {
    const record = await this.useToken(dto.token, 'PASSWORD_RESET');
    if (!record) throw new BadRequestException('This reset link is invalid or has expired. Please request a new one.');

    await this.prisma.user.update({
      where: { id: record.userId },
      data: {
        passwordHash: await argon2.hash(dto.password),
        passwordChangedAt: new Date(),
        failedLoginCount: 0,
        lockedUntil: null,
        // Opening the emailed link proves the address belongs to them.
        emailVerifiedAt: record.user.emailVerifiedAt ?? new Date(),
      },
    });
    await this.sessions.revokeAll(record.userId, 'Password reset');
    await this.events.log({ type: 'PASSWORD_RESET', userId: record.userId, meta });

    return { message: 'Password changed. Please sign in with your new password.' };
  }

  /** Signed-in password change. Other devices are signed out; this one stays signed in. */
  async changePassword(current: AuthUser, dto: ChangePasswordDto, meta: RequestMeta) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: current.id } });
    if (!user.passwordHash || !(await this.passwordMatches(user.passwordHash, dto.currentPassword))) {
      throw new BadRequestException('Your current password is not correct.');
    }
    if (dto.currentPassword === dto.newPassword) {
      throw new BadRequestException('The new password must be different from the current one.');
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: await argon2.hash(dto.newPassword), passwordChangedAt: new Date() },
    });
    const ended = await this.sessions.revokeAll(user.id, 'Password changed', current.sessionId);
    await this.events.log({ type: 'PASSWORD_CHANGED', userId: user.id, meta, details: { otherSessionsEnded: ended } });

    return { message: 'Password changed. You were signed out on your other devices.' };
  }

  // ─── Profile and forced logout ───────────────────────────────────────────

  async me(current: AuthUser) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: current.id } });
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      role: roleLabels[user.role],
      emailVerified: Boolean(user.emailVerifiedAt),
      mfaEnabled: user.mfaEnabled,
      mfaRequired: true,
      recoveryCodesLeft: user.mfaEnabled ? await this.mfa.remainingRecoveryCodes(user.id) : 0,
      lastLoginAt: user.lastLoginAt,
    };
  }

  /** Owner ends every session of a staff member (frontend: "Force sign-out"). */
  async forceLogout(owner: AuthUser, userId: string, meta: RequestMeta) {
    const target = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!target) throw new BadRequestException('User not found.');

    const ended = await this.sessions.revokeAll(userId, `Forced sign-out by ${owner.name}`);
    await this.events.log({
      type: 'ALL_SESSIONS_REVOKED',
      userId,
      meta,
      details: { by: owner.id, byName: owner.name, sessionsEnded: ended },
    });

    return { message: `${target.name} was signed out on ${ended} device(s).`, sessionsEnded: ended };
  }

  // ─── One-time email tokens ───────────────────────────────────────────────

  private async sendVerificationEmail(user: User) {
    const token = await this.createToken(user.id, 'EMAIL_VERIFICATION', AUTH.verifyEmailHours * 3_600_000);
    this.mail.sendInBackground({
      to: user.email,
      subject: `Verify your ${this.mail.appName()} email`,
      text: `Hi ${user.name},\n\nOpen this link to verify your email (valid for ${AUTH.verifyEmailHours} hours):\n${this.mail.frontendLink(`/verify-email?token=${token}`)}`,
    });
  }

  /** Creates a new single-use token. Older unused tokens of the same kind stop working. Also used by UsersService (invitations). */
  async createToken(userId: string, type: AuthTokenType, lifetimeMs: number) {
    const token = randomToken();
    await this.prisma.$transaction([
      this.prisma.authToken.updateMany({
        where: { userId, type, usedAt: null },
        data: { usedAt: new Date() },
      }),
      this.prisma.authToken.create({
        data: { userId, type, tokenHash: sha256(token), expiresAt: new Date(Date.now() + lifetimeMs) },
      }),
    ]);
    return token;
  }

  /** Marks a token as used and returns it, or null when it is unknown, used or expired. Also used by UsersService (invitations). */
  async useToken(token: string, type: AuthTokenType) {
    const record = await this.prisma.authToken.findUnique({
      where: { tokenHash: sha256(token) },
      include: { user: true },
    });
    if (!record || record.type !== type || record.usedAt || record.expiresAt <= new Date()) return null;
    if (record.user.status !== 'ACTIVE') return null;

    const { count } = await this.prisma.authToken.updateMany({
      where: { id: record.id, usedAt: null },
      data: { usedAt: new Date() },
    });
    return count === 1 ? record : null;
  }
}