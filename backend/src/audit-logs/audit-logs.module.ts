import { Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';

import { AuditInterceptor } from './audit.interceptor';
import { AuditLogsController } from './audit-logs.controller';
import { AuditLogsService } from './audit-logs.service';

/**
 * Module 19 — Audit Logs. AuditInterceptor watches the sensitive actions of every module
 * (see audit-rules.ts), so the other modules did not have to change.
 * The service is exported for Settings (24).
 */
@Module({
  controllers: [AuditLogsController],
  providers: [AuditLogsService, { provide: APP_INTERCEPTOR, useClass: AuditInterceptor }],
  exports: [AuditLogsService],
})
export class AuditLogsModule {}