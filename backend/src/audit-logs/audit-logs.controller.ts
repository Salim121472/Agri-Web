import { Controller, Get, Query } from '@nestjs/common';

import type { AuthUser } from '../common/auth-user';
import { CurrentUser, RequirePermissions } from '../common/decorators';
import { AuditLogsService } from './audit-logs.service';
import { ListAuditLogsQuery } from './dto/audit-logs.dto';

/**
 * Module 19 — Audit Logs. Route: /api/audit-logs. Needs "audit.view" (Owner, Manager).
 * Read only on purpose: entries are written by AuditInterceptor and can never be changed here.
 */
@RequirePermissions('audit.view')
@Controller('audit-logs')
export class AuditLogsController {
  constructor(private readonly auditLogs: AuditLogsService) {}

  /** GET /api/audit-logs?search=&user=&event=&result=&entity=&entityId=&from=&to=&page=&limit= — newest first. */
  @Get()
  list(@Query() query: ListAuditLogsQuery, @CurrentUser() user: AuthUser) {
    return this.auditLogs.list(query, user);
  }
}