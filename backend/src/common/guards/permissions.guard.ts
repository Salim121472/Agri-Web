import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';

import { hasPermission, type Permission } from '../../users/permissions';
import type { AuthUser } from '../auth-user';
import { PERMISSIONS_KEY } from '../decorators';

/**
 * Module 2. Blocks routes marked @RequirePermissions(...) unless the signed-in
 * role has every listed permission. Runs after AccessTokenGuard (which sets request.user).
 */
@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext) {
    const required = this.reflector.getAllAndOverride<Permission[] | undefined>(PERMISSIONS_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!required || required.length === 0) return true;

    const user = context.switchToHttp().getRequest<Request & { user?: AuthUser }>().user;
    if (!user || !required.every((permission) => hasPermission(user.role, permission))) {
      throw new ForbiddenException('You do not have permission to do this.');
    }
    return true;
  }
}