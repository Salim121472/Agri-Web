import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';

import { STRICT_THROTTLE } from '../auth/auth.constants';
import type { RequestMeta } from '../common/auth-user';
import { Public, ReqMeta } from '../common/decorators';
import { AcceptInvitationDto } from './dto/users.dto';
import { UsersService } from './users.service';

/**
 * Module 2 — the invited person's side. Public: they are not signed in yet.
 * Kept apart from UsersController, whose routes all need "users.manage".
 */
@Controller('invitations')
export class InvitationsController {
  constructor(private readonly users: UsersService) {}

  /** POST /api/invitations/accept — chooses the password from the emailed link. */
  @Public()
  @Throttle(STRICT_THROTTLE)
  @HttpCode(200)
  @Post('accept')
  accept(@Body() dto: AcceptInvitationDto, @ReqMeta() meta: RequestMeta) {
    return this.users.acceptInvitation(dto, meta);
  }
}