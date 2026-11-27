import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import type { Request } from 'express';

import type { Role } from '../generated/prisma/enums';
import type { AuthUser, RequestMeta as RequestMetaType } from './auth-user';

export const IS_PUBLIC_KEY = 'isPublic';
export const ROLES_KEY = 'roles';
export const PERMISSIONS_KEY = 'permissions';
export const ALLOW_WITHOUT_MFA_KEY = 'allowWithoutMfa';

/** Route can be called without signing in (e.g. login, forgot password). */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

/**
 * Signed-in route that also works before MFA is set up (e.g. MFA setup itself).
 * Every other protected route needs MFA turned on, because MFA is required for every role.
 */
export const AllowWithoutMfa = () => SetMetadata(ALLOW_WITHOUT_MFA_KEY, true);

/** Only these roles may call the route. Module 2 adds finer permissions. */
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);

/** The signed-in user needs every one of these permissions (Module 2), e.g. @RequirePermissions('users.manage'). */
export const RequirePermissions = (...permissions: string[]) => SetMetadata(PERMISSIONS_KEY, permissions);

/** The signed-in user: `@CurrentUser() user: AuthUser`. */
export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AuthUser =>
    context.switchToHttp().getRequest<Request & { user: AuthUser }>().user,
);

/** IP address and user agent: `@ReqMeta() meta: RequestMeta`. */
export const ReqMeta = createParamDecorator((_data: unknown, context: ExecutionContext): RequestMetaType => {
  const request = context.switchToHttp().getRequest<Request>();
  return {
    ipAddress: request.ip ?? null,
    userAgent: request.headers['user-agent']?.slice(0, 500) ?? null,
  };
});