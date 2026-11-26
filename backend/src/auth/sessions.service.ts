import { Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';

import type { RequestMeta } from '../common/auth-user';
import { randomToken, sha256 } from '../common/crypto';
import type { AccessTokenPayload } from '../common/guards/access-token.guard';
import type { Session } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { SecurityEventsService } from '../security-events/security-events.service';
import { AUTH } from './auth.constants';

/** What the controller needs to answer a sign-in or refresh. */
export type IssuedSession = {
  session: Session;
  /** Goes into the httpOnly cookie: "<sessionId>.<secret>". */
  refreshToken: string;
  accessToken: string;
  accessTokenExpiresAt: Date;
};

/**
 * Sessions = signed-in devices (Module 1: session management and forced logout).
 * - Access token: short-lived JWT, kept in memory by the frontend.
 * - Refresh token: random secret in an httpOnly cookie; only its hash is in the database.
 *   It changes on every refresh. If an old one is used again, someone copied it,
 *   so all of that user's sessions are ended.
 */
@Injectable()
export class SessionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly events: SecurityEventsService,
  ) {}

  async create(userId: string, rememberDevice: boolean, meta: RequestMeta): Promise<IssuedSession> {
    const expiresAt = new Date();
    if (rememberDevice) expiresAt.setDate(expiresAt.getDate() + AUTH.rememberDays);
    else expiresAt.setHours(expiresAt.getHours() + AUTH.sessionHours);

    const secret = randomToken();
    const session = await this.prisma.session.create({
      data: {
        userId,
        refreshTokenHash: sha256(secret),
        rememberDevice,
        expiresAt,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      },
    });

    return this.issue(session, secret);
  }

  /** Exchanges the refresh cookie for a new access token (and a new refresh token). */
  async refresh(cookieValue: string | undefined, meta: RequestMeta): Promise<IssuedSession> {
    const [sessionId, secret] = cookieValue?.split('.') ?? [];
    if (!sessionId || !secret) throw new UnauthorizedException('Please sign in.');

    const session = await this.prisma.session.findUnique({
      where: { id: sessionId },
      include: { user: { select: { status: true } } },
    });
    if (!session || session.revokedAt || session.expiresAt <= new Date() || session.user.status !== 'ACTIVE') {
      throw new UnauthorizedException('Your session has ended. Please sign in again.');
    }

    const hash = sha256(secret);

    if (hash === session.refreshTokenHash) {
      const nextSecret = randomToken();
      const updated = await this.prisma.session.update({
        where: { id: session.id },
        data: {
          previousRefreshTokenHash: session.refreshTokenHash,
          refreshTokenHash: sha256(nextSecret),
          rotatedAt: new Date(),
          lastUsedAt: new Date(),
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
      });
      return this.issue(updated, nextSecret);
    }

    // Two tabs refreshed at the same moment: the browser already has the new cookie,
    // so return a new access token without rotating again.
    const withinGrace =
      session.previousRefreshTokenHash === hash &&
      session.rotatedAt &&
      Date.now() - session.rotatedAt.getTime() < AUTH.refreshGraceSeconds * 1000;
    if (withinGrace) return this.issue(session, null);

    // An old refresh token was used again: treat it as stolen.
    await this.revokeAll(session.userId, 'Refresh token reused');
    await this.events.log({
      type: 'REFRESH_TOKEN_REUSED',
      userId: session.userId,
      meta,
      details: { sessionId: session.id },
    });
    throw new UnauthorizedException('Your session has ended. Please sign in again.');
  }

  /** Sign-out: ends the session in the refresh cookie (works even if the access token has expired). */
  async revokeByCookie(cookieValue: string | undefined) {
    const [sessionId, secret] = cookieValue?.split('.') ?? [];
    if (!sessionId || !secret) return null;

    const session = await this.prisma.session.findUnique({ where: { id: sessionId } });
    const hash = sha256(secret);
    if (!session || session.revokedAt || (hash !== session.refreshTokenHash && hash !== session.previousRefreshTokenHash)) {
      return null;
    }

    await this.revoke(session.id, 'Signed out');
    return session;
  }

  async revoke(sessionId: string, reason: string) {
    await this.prisma.session.updateMany({
      where: { id: sessionId, revokedAt: null },
      data: { revokedAt: new Date(), revokedReason: reason },
    });
  }

  /** Ends every session of a user, optionally keeping one (the current device). Returns how many ended. */
  async revokeAll(userId: string, reason: string, exceptSessionId?: string) {
    const result = await this.prisma.session.updateMany({
      where: { userId, revokedAt: null, ...(exceptSessionId ? { id: { not: exceptSessionId } } : {}) },
      data: { revokedAt: new Date(), revokedReason: reason },
    });
    return result.count;
  }

  /** The user's active devices, newest first. */
  async listActive(userId: string, currentSessionId: string) {
    const sessions = await this.prisma.session.findMany({
      where: { userId, revokedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { lastUsedAt: 'desc' },
      select: {
        id: true,
        userAgent: true,
        ipAddress: true,
        rememberDevice: true,
        createdAt: true,
        lastUsedAt: true,
        expiresAt: true,
      },
    });
    return sessions.map((session) => ({ ...session, current: session.id === currentSessionId }));
  }

  /** Ends one of the user's own sessions (e.g. a lost phone). */
  async revokeOwn(userId: string, sessionId: string) {
    const session = await this.prisma.session.findFirst({ where: { id: sessionId, userId, revokedAt: null } });
    if (!session) throw new NotFoundException('Session not found.');
    await this.revoke(session.id, 'Signed out from another device');
  }

  private async issue(session: Session, secret: string | null): Promise<IssuedSession> {
    const payload: AccessTokenPayload = { sub: session.userId, sid: session.id, typ: 'access' };
    const accessToken = await this.jwt.signAsync(payload, { expiresIn: AUTH.accessTokenSeconds });

    return {
      session,
      refreshToken: secret ? `${session.id}.${secret}` : '',
      accessToken,
      accessTokenExpiresAt: new Date(Date.now() + AUTH.accessTokenSeconds * 1000),
    };
  }
}