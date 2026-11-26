import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as argon2 from 'argon2';
import { randomBytes } from 'node:crypto';
import { generateSecret, generateURI, verify } from 'otplib';

import type { AuthUser, RequestMeta } from '../common/auth-user';
import { decryptSecret, encryptSecret, sha256 } from '../common/crypto';
import type { User } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { SecurityEventsService } from '../security-events/security-events.service';
import { AUTH } from './auth.constants';

/**
 * Optional MFA for the owner and administrators (Module 1).
 * Works with any authenticator app (Google Authenticator, Microsoft Authenticator, Authy).
 * Setup: start → scan QR (otpauth URL) → confirm a code → recovery codes are shown once.
 */
@Injectable()
export class MfaService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly events: SecurityEventsService,
  ) {}

  private get key() {
    return this.config.getOrThrow<string>('MFA_ENCRYPTION_KEY');
  }

  /** Step 1: creates a new secret. The frontend turns otpauthUrl into a QR code. */
  async startSetup(user: AuthUser) {
    if (!AUTH.mfaRoles.includes(user.role)) {
      throw new ForbiddenException('MFA is available for the owner and administrators.');
    }

    const account = await this.prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    if (account.mfaEnabled) throw new BadRequestException('MFA is already turned on.');

    const secret = generateSecret();
    await this.prisma.user.update({
      where: { id: user.id },
      data: { mfaPendingSecret: encryptSecret(secret, this.key) },
    });

    return {
      secret,
      otpauthUrl: generateURI({ issuer: this.config.get<string>('APP_NAME') ?? 'Agribusiness', label: user.email, secret }),
    };
  }

  /** Step 2: the first code from the app turns MFA on. Returns recovery codes (shown only once). */
  async enable(user: AuthUser, code: string, meta: RequestMeta) {
    const account = await this.prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    if (account.mfaEnabled) throw new BadRequestException('MFA is already turned on.');
    if (!account.mfaPendingSecret) throw new BadRequestException('Start MFA setup first.');

    const step = await this.checkCode(decryptSecret(account.mfaPendingSecret, this.key), code, null);
    if (step === null) throw new BadRequestException('That code is not correct. Check the time on your phone and try again.');

    const recoveryCodes = this.newRecoveryCodes();
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: user.id },
        data: {
          mfaEnabled: true,
          mfaSecret: account.mfaPendingSecret,
          mfaPendingSecret: null,
          mfaLastUsedStep: step,
        },
      }),
      this.prisma.mfaRecoveryCode.deleteMany({ where: { userId: user.id } }),
      this.prisma.mfaRecoveryCode.createMany({
        data: recoveryCodes.map((item) => ({ userId: user.id, codeHash: this.hashRecovery(item) })),
      }),
    ]);

    await this.events.log({ type: 'MFA_ENABLED', userId: user.id, meta });
    return { recoveryCodes };
  }

  /** Turning MFA off needs the password and a current code. */
  async disable(user: AuthUser, password: string, code: string, meta: RequestMeta) {
    const account = await this.prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    if (!account.mfaEnabled) throw new BadRequestException('MFA is not turned on.');
    const passwordOk = account.passwordHash
      ? await argon2.verify(account.passwordHash, password).catch(() => false)
      : false;
    if (!passwordOk) {
      throw new BadRequestException('Your password is not correct.');
    }
    if (!(await this.verifyTotp(account, code))) throw new BadRequestException('That code is not correct.');

    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: user.id },
        data: { mfaEnabled: false, mfaSecret: null, mfaPendingSecret: null, mfaLastUsedStep: null },
      }),
      this.prisma.mfaRecoveryCode.deleteMany({ where: { userId: user.id } }),
    ]);

    await this.events.log({ type: 'MFA_DISABLED', userId: user.id, meta });
  }

  /** New set of recovery codes; the old ones stop working. */
  async regenerateRecoveryCodes(user: AuthUser, code: string, meta: RequestMeta) {
    const account = await this.prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    if (!account.mfaEnabled) throw new BadRequestException('MFA is not turned on.');
    if (!(await this.verifyTotp(account, code))) throw new BadRequestException('That code is not correct.');

    const recoveryCodes = this.newRecoveryCodes();
    await this.prisma.$transaction([
      this.prisma.mfaRecoveryCode.deleteMany({ where: { userId: user.id } }),
      this.prisma.mfaRecoveryCode.createMany({
        data: recoveryCodes.map((item) => ({ userId: user.id, codeHash: this.hashRecovery(item) })),
      }),
    ]);

    await this.events.log({ type: 'MFA_RECOVERY_CODES_REGENERATED', userId: user.id, meta });
    return { recoveryCodes };
  }

  async remainingRecoveryCodes(userId: string) {
    return this.prisma.mfaRecoveryCode.count({ where: { userId, usedAt: null } });
  }

  /** Checks a 6-digit code. A code that was already used cannot be used again. */
  async verifyTotp(account: User, code: string) {
    if (!account.mfaSecret) return false;

    const step = await this.checkCode(decryptSecret(account.mfaSecret, this.key), code, account.mfaLastUsedStep);
    if (step === null) return false;

    await this.prisma.user.update({ where: { id: account.id }, data: { mfaLastUsedStep: step } });
    return true;
  }

  /** Uses up one recovery code. */
  async useRecoveryCode(account: User, recoveryCode: string, meta: RequestMeta) {
    const record = await this.prisma.mfaRecoveryCode.findFirst({
      where: { userId: account.id, usedAt: null, codeHash: this.hashRecovery(recoveryCode) },
    });
    if (!record) return false;

    // updateMany with usedAt: null makes sure the same code cannot be used twice at the same time.
    const { count } = await this.prisma.mfaRecoveryCode.updateMany({
      where: { id: record.id, usedAt: null },
      data: { usedAt: new Date() },
    });
    if (count === 0) return false;

    await this.events.log({
      type: 'MFA_RECOVERY_CODE_USED',
      userId: account.id,
      meta,
      details: { remaining: await this.remainingRecoveryCodes(account.id) },
    });
    return true;
  }

  /** Returns the matched 30-second time step, or null when the code is wrong or already used. */
  private async checkCode(secret: string, code: string, lastUsedStep: number | null) {
    try {
      // Accept the previous/next code too (phone clock a little off).
      const result = await verify({ secret, token: code, epochTolerance: 30 });
      if (!result.valid || !('timeStep' in result)) return null;
      if (lastUsedStep !== null && result.timeStep <= lastUsedStep) return null;
      return result.timeStep;
    } catch {
      return null;
    }
  }

  /** Format: XXXX-XXXX (letters and digits that are easy to read). */
  private newRecoveryCodes() {
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    return Array.from({ length: AUTH.recoveryCodeCount }, () => {
      const chars = Array.from(randomBytes(8), (byte) => alphabet[byte % alphabet.length]).join('');
      return `${chars.slice(0, 4)}-${chars.slice(4)}`;
    });
  }

  private hashRecovery(code: string) {
    return sha256(code.trim().toUpperCase().replace(/[^A-Z0-9]/g, ''));
  }
}