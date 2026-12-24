import { Body, Controller, Get, Patch } from '@nestjs/common';

import type { AuthUser, RequestMeta } from '../common/auth-user';
import { CurrentUser, ReqMeta, RequirePermissions } from '../common/decorators';
import { UpdateSettingsDto } from './dto/settings.dto';
import { SettingsService } from './settings.service';

/**
 * Module 24 — Settings & Business Profile. All routes start with /api/settings.
 * Every signed-in role can read the settings, because receipts, the product form and
 * online orders use them. Changing them needs "settings.manage" (Owner only).
 */
@Controller('settings')
export class SettingsController {
  constructor(private readonly settings: SettingsService) {}

  /** GET /api/settings — all business settings. */
  @Get()
  get() {
    return this.settings.get();
  }

  /** PATCH /api/settings — change one or more settings. Answers with all settings. */
  @RequirePermissions('settings.manage')
  @Patch()
  update(@Body() dto: UpdateSettingsDto, @CurrentUser() user: AuthUser, @ReqMeta() meta: RequestMeta) {
    return this.settings.update(dto, user, meta);
  }
}