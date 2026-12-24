import { Module } from '@nestjs/common';

import { AuditLogsModule } from '../audit-logs/audit-logs.module';
import { PublicSettingsController } from './public-settings.controller';
import { SettingsController } from './settings.controller';
import { SettingsService } from './settings.service';

/**
 * Module 24 — Settings & Business Profile.
 * SettingsService is exported for the public website (Module 20) and later online orders (22, 23).
 */
@Module({
  imports: [AuditLogsModule],
  controllers: [SettingsController, PublicSettingsController],
  providers: [SettingsService],
  exports: [SettingsService],
})
export class SettingsModule {}