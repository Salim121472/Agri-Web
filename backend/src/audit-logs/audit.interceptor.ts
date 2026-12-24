import { CallHandler, ExecutionContext, Injectable, Logger, NestInterceptor } from '@nestjs/common';
import type { Request } from 'express';
import { mergeMap } from 'rxjs';

import type { AuthUser } from '../common/auth-user';
import { PrismaService } from '../prisma/prisma.service';
import { AUDIT_RULES, type AuditRule, type Snapshot } from './audit-rules';
import { AuditLogsService } from './audit-logs.service';

/**
 * Module 19 — writes the audit log. Runs around every request, and only does something for
 * the actions in AUDIT_RULES. The other modules do not know about it.
 *
 * 1. Before the action: loads the old values (for edits).
 * 2. The action runs as always. If it is refused or fails, nothing is written.
 * 3. After it succeeded: loads the new values and saves who did what, old → new.
 */
@Injectable()
export class AuditInterceptor implements NestInterceptor {
  private readonly logger = new Logger('AuditLog');

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogs: AuditLogsService,
  ) {}

  async intercept(context: ExecutionContext, next: CallHandler) {
    const rule = AUDIT_RULES.get(context.getHandler());
    if (!rule) return next.handle();

    const request = context.switchToHttp().getRequest<Request & { user?: AuthUser }>();
    const id = String(request.params.id ?? '');
    const before = await this.snapshot(rule, id);

    return next.handle().pipe(
      mergeMap(async (response: unknown) => {
        await this.write(rule, request, id, before, response);
        return response;
      }),
    );
  }

  /** The action is already saved: a problem while logging must not show the user an error. */
  private async write(rule: AuditRule, request: Request & { user?: AuthUser }, id: string, before: Snapshot | null, response: unknown) {
    try {
      const after = await this.snapshot(rule, id);
      const changes =
        before && after
          ? Object.keys(after)
              .filter((field) => before[field] !== after[field])
              .map((field) => ({ field, from: before[field], to: after[field] }))
          : [];
      // Saved without changing anything.
      if (rule.snapshot && before && after && changes.length === 0) return;

      const entry = await rule.describe({ response, id, changes, prisma: this.prisma });
      await this.auditLogs.record({
        ...entry,
        entity: rule.entity,
        changes: entry.changes ?? changes,
        user: request.user,
        ipAddress: request.ip,
      });
    } catch (error) {
      this.logger.error(`Could not save the audit entry of ${request.method} ${request.path}`, error as Error);
    }
  }

  private async snapshot(rule: AuditRule, id: string) {
    if (!rule.snapshot || !id) return null;
    try {
      return await rule.snapshot(this.prisma, id);
    } catch (error) {
      this.logger.error('Could not load the values for the audit log', error as Error);
      return null;
    }
  }
}