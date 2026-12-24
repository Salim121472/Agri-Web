import { Controller, Get } from '@nestjs/common';

import { Public } from '../common/decorators';
import { SettingsService } from './settings.service';

/**
 * Module 24 — shop details for the public website (header, footer, contact page, cart).
 * No sign-in needed, read only.
 */
@Controller('public/settings')
export class PublicSettingsController {
  constructor(private readonly settings: SettingsService) {}

  /** GET /api/public/settings — shop name, contact details, stock display and delivery fee. */
  @Public()
  @Get()
  get() {
    return this.settings.getPublic();
  }
}