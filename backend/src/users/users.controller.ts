import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';

import type { AuthUser, RequestMeta } from '../common/auth-user';
import { CurrentUser, ReqMeta, RequirePermissions } from '../common/decorators';
import { InviteStaffDto, UpdateStaffDto, UpdateStaffStatusDto } from './dto/users.dto';
import { UsersService } from './users.service';

/** Inviting sends an email: max 10 per minute, enough to add a whole team at once. */
const INVITE_THROTTLE = { default: { limit: 10, ttl: 60_000 } };

/**
 * Module 2 — Users, Roles & Permissions. All routes start with /api/users.
 * Every route needs the "users.manage" permission (only the Owner has it).
 */
@RequirePermissions('users.manage')
@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  /** GET /api/users — all staff for the Users page. */
  @Get()
  list() {
    return this.users.list();
  }

  /** GET /api/users/roles — every role with its permissions. Declared before :id on purpose. */
  @Get('roles')
  roles() {
    return this.users.roles();
  }

  /** GET /api/users/:id — profile, sign-in info and activity history. */
  @Get(':id')
  details(@Param('id', ParseUUIDPipe) id: string) {
    return this.users.details(id);
  }

  /** POST /api/users — Add Staff / Invite Staff. Emails an invitation link. */
  @Throttle(INVITE_THROTTLE)
  @Post()
  invite(@CurrentUser() owner: AuthUser, @Body() dto: InviteStaffDto, @ReqMeta() meta: RequestMeta) {
    return this.users.invite(owner, dto, meta);
  }

  /** PATCH /api/users/:id — Edit Staff (name, email, phone, role). */
  @Patch(':id')
  update(
    @CurrentUser() owner: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateStaffDto,
    @ReqMeta() meta: RequestMeta,
  ) {
    return this.users.update(owner, id, dto, meta);
  }

  /** PATCH /api/users/:id/status — Activate / Deactivate. */
  @Patch(':id/status')
  setStatus(
    @CurrentUser() owner: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateStaffStatusDto,
    @ReqMeta() meta: RequestMeta,
  ) {
    return this.users.setStatus(owner, id, dto, meta);
  }

  /** POST /api/users/:id/resend-invitation — a new link for someone who has not accepted yet. */
  @Throttle(INVITE_THROTTLE)
  @HttpCode(200)
  @Post(':id/resend-invitation')
  resendInvitation(@CurrentUser() owner: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.users.resendInvitation(owner, id);
  }
}