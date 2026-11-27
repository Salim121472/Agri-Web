import { CanActivate, ExecutionContext, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';

import { PrismaService } from '../../prisma/prisma.service';
import type { AuthUser } from '../auth-user';
import { ALLOW_WITHOUT_MFA_KEY, IS_PUBLIC_KEY } from '../decorators';

export type AccessTokenPayload = {
  sub: string;
  sid: string;
  typ: 'access';
};

/**
 * Runs on every route (registered globally in AppModule) unless the route is @Public().
 * Checks the "Authorization: Bearer <access token>" header, then checks in the database
 * that the session was not ended (sign-out, forced logout) and the account is still active.
 * That database check is what makes a forced logout take effect immediately.
 * MFA is required for every role: until it is turned on, only @AllowWithoutMfa() routes work.
 */
@Injectable()
export class AccessTokenGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext) {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest<Request & { user?: AuthUser }>();
    const [scheme, token] = request.headers.authorization?.split(' ') ?? [];
    if (scheme !== 'Bearer' || !token) throw new UnauthorizedException('Please sign in.');

    let payload: AccessTokenPayload;
    try {
      payload = await this.jwt.verifyAsync<AccessTokenPayload>(token);
    } catch {
      throw new UnauthorizedException('Your session has expired. Please sign in again.');
    }
    if (payload.typ !== 'access') throw new UnauthorizedException('Please sign in.');

    const session = await this.prisma.session.findUnique({
      where: { id: payload.sid },
      include: { user: { select: { id: true, name: true, email: true, role: true, status: true, mfaEnabled: true } } },
    });

    const valid =
      session &&
      session.userId === payload.sub &&
      !session.revokedAt &&
      session.expiresAt > new Date() &&
      session.user.status === 'ACTIVE';

    if (!valid) throw new UnauthorizedException('Your session has ended. Please sign in again.');

    const allowWithoutMfa = this.reflector.getAllAndOverride<boolean>(ALLOW_WITHOUT_MFA_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!session.user.mfaEnabled && !allowWithoutMfa) {
      throw new ForbiddenException('Set up MFA to continue. It is required for every account.');
    }

    request.user = {
      id: session.user.id,
      name: session.user.name,
      email: session.user.email,
      role: session.user.role,
      sessionId: session.id,
    };
    return true;
  }
}