import { BadRequestException, Injectable } from '@nestjs/common';

import type { AuthUser } from '../common/auth-user';
import { Prisma } from '../generated/prisma/client';
import { localDayRange, localIsoDate, localTime } from '../payments/payments.dates';
import { PrismaService } from '../prisma/prisma.service';
import { hasPermission } from '../users/permissions';
import type { AuditChange } from './audit-rules';
import type { AuditResult, ListAuditLogsQuery } from './dto/audit-logs.dto';
import { SECURITY_EVENT_LABELS } from './security-event-labels';

const DEFAULT_LIMIT = 100;
const MAX_DETAILS = 1000;

type RecordInput = {
  event: string;
  entity: string;
  entityId?: string;
  details: string;
  changes?: AuditChange[];
  user?: Pick<AuthUser, 'id' | 'name'>;
  ipAddress?: string;
};

/** One row of the combined log, as the database returns it. */
type LogRow = {
  id: string;
  createdAt: Date;
  user: string;
  event: string;
  details: string;
  result: AuditResult;
  entity: string;
  entityId: string | null;
  changes: AuditChange[] | null;
  ipAddress: string | null;
};

/**
 * Module 19 — Audit Logs.
 *
 * - Business actions (price changes, stock adjustments, purchase edits, cancellations, returns,
 *   payments, expenses…) are saved in AuditLog by AuditInterceptor, with old and new values.
 * - Account events (logins, role changes, MFA, sessions) already exist in SecurityEvent
 *   (Modules 1 and 2). They are read from there, so nothing is saved twice.
 * - Read only: there is no route that adds, edits or deletes an entry.
 * - Needs "audit.view" (Owner, Manager). Account events and staff details are for the Owner only,
 *   the same as the Users pages.
 */
@Injectable()
export class AuditLogsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Used by AuditInterceptor. Later modules (e.g. Settings, Module 24) can call it too. */
  async record(input: RecordInput) {
    await this.prisma.auditLog.create({
      data: {
        userId: input.user?.id ?? null,
        // The name is copied: old entries keep the name the person had at that time.
        userName: input.user?.name ?? 'Unknown',
        event: input.event,
        entity: input.entity,
        entityId: input.entityId || null,
        details: input.details.length > MAX_DETAILS ? `${input.details.slice(0, MAX_DETAILS)}…` : input.details,
        changes: input.changes?.length ? input.changes : undefined,
        ipAddress: input.ipAddress ?? null,
      },
    });
  }

  /** Newest first, one page at a time, with the choices for the User and Event filters. */
  async list(query: ListAuditLogsQuery, user: AuthUser) {
    if (query.from && query.to && query.from > query.to) {
      throw new BadRequestException('From date cannot be later than To date.');
    }

    const page = query.page ?? 1;
    const limit = query.limit ?? DEFAULT_LIMIT;
    const log = this.combinedLog(hasPermission(user.role, 'users.manage'));
    const where = this.filters(query);

    const [rows, [{ count }], [{ count: allEntries }], users, events] = await Promise.all([
      this.prisma.$queryRaw<LogRow[]>`${log} SELECT * FROM log ${where} ORDER BY "createdAt" DESC, id DESC LIMIT ${limit} OFFSET ${(page - 1) * limit}`,
      this.prisma.$queryRaw<{ count: number }[]>`${log} SELECT COUNT(*)::int AS count FROM log ${where}`,
      this.prisma.$queryRaw<{ count: number }[]>`${log} SELECT COUNT(*)::int AS count FROM log`,
      this.prisma.$queryRaw<{ name: string }[]>`${log} SELECT DISTINCT "user" AS name FROM log ORDER BY name`,
      this.prisma.$queryRaw<{ name: string }[]>`${log} SELECT DISTINCT event AS name FROM log ORDER BY name`,
    ]);

    return {
      items: rows.map((row) => this.toClient(row)),
      /** Entries that match the filters. */
      total: count,
      /** Every entry this user may see. */
      allEntries,
      page,
      limit,
      users: users.map((item) => item.name),
      events: events.map((item) => item.name),
    };
  }

  // ─── Helpers ─────────────────────────────────────────────────────────────

  /** WITH log AS (…): business actions, and for the Owner also account events, in the same columns. */
  private combinedLog(isOwner: boolean) {
    const business = Prisma.sql`
      SELECT id, "createdAt", "userName" AS "user", event, details, 'Success' AS result, entity, "entityId", changes, "ipAddress"
      FROM "AuditLog"`;
    if (!isOwner) return Prisma.sql`WITH log AS (${business} WHERE entity <> 'Staff')`;

    const labels = Prisma.join(
      Object.entries(SECURITY_EVENT_LABELS).map(([type, [event, result]]) => Prisma.sql`(${type}, ${event}, ${result})`),
    );
    // "user" is who did it: the Owner for staff changes (details.byName), otherwise the account itself.
    return Prisma.sql`WITH log AS (
      ${business}
      UNION ALL
      SELECT event.id, event."createdAt",
        COALESCE(event.details->>'byName', account.name, 'Unknown') AS "user",
        label.event,
        CONCAT_WS(': ',
          CASE WHEN event.details->>'byName' IS NOT NULL THEN account.name ELSE COALESCE(event.email, account.email) END,
          CASE
            WHEN event.type = 'ROLE_CHANGED' THEN CONCAT(event.details->>'from', ' → ', event.details->>'to')
            WHEN event.type = 'STAFF_INVITED' THEN CONCAT('invited as ', event.details->>'role')
            WHEN event.type = 'ACCOUNT_LOCKED' THEN CONCAT('locked for ', event.details->>'minutes', ' minutes')
            ELSE event.details->>'reason'
          END) AS details,
        label.result, 'Account', event."userId",
        CASE WHEN event.type = 'ROLE_CHANGED'
          THEN jsonb_build_array(jsonb_build_object('field', 'Role', 'from', event.details->'from', 'to', event.details->'to'))
        END,
        event."ipAddress"
      FROM "SecurityEvent" event
      JOIN (VALUES ${labels}) AS label(type, event, result) ON label.type = event.type::text
      LEFT JOIN "User" account ON account.id = event."userId"
    )`;
  }

  private filters(query: ListAuditLogsQuery) {
    const conditions: Prisma.Sql[] = [];
    if (query.user) conditions.push(Prisma.sql`"user" = ${query.user}`);
    if (query.event) conditions.push(Prisma.sql`event = ${query.event}`);
    if (query.result) conditions.push(Prisma.sql`result = ${query.result}`);
    if (query.entity) conditions.push(Prisma.sql`entity = ${query.entity}`);
    if (query.entityId) conditions.push(Prisma.sql`"entityId" = ${query.entityId}`);
    if (query.search) {
      // % and _ are ordinary letters here, not wildcards.
      const text = `%${query.search.replace(/[\\%_]/g, '\\$&')}%`;
      conditions.push(Prisma.sql`CONCAT_WS(' ', "user", event, details) ILIKE ${text}`);
    }
    if (query.from || query.to) {
      const { start, end } = localDayRange(query.from ?? '2000-01-01', query.to ?? '9999-12-30');
      conditions.push(Prisma.sql`"createdAt" >= ${this.utc(start)}::timestamp AND "createdAt" < ${this.utc(end)}::timestamp`);
    }
    return conditions.length ? Prisma.sql`WHERE ${Prisma.join(conditions, ' AND ')}` : Prisma.empty;
  }

  /** The database keeps times in UTC without a zone. */
  private utc(date: Date) {
    return date.toISOString().slice(0, -1);
  }

  /** The shape the frontend uses (AuditLog in data/audit-logs/auditLogs.ts), plus the record and the old/new values. */
  private toClient(row: LogRow) {
    return {
      id: row.id,
      /** Shop's local time: "23 Dec 04:18" for the table, "2026-12-23T04:18" for sorting and dates. */
      time: `${row.createdAt.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })} ${localTime(row.createdAt)}`,
      at: `${localIsoDate(row.createdAt)}T${localTime(row.createdAt)}`,
      user: row.user,
      event: row.event,
      details: row.details,
      result: row.result,
      entity: row.entity,
      entityId: row.entityId,
      changes: row.changes ?? [],
      ipAddress: row.ipAddress,
      createdAt: row.createdAt.toISOString(),
    };
  }
}