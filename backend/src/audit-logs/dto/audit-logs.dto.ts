import { Transform } from 'class-transformer';
import { IsIn, IsInt, IsISO8601, IsOptional, IsString, Matches, Max, MaxLength, Min } from 'class-validator';

/*
 * Query strings for /api/audit-logs (Module 19). Unknown fields are rejected (see main.ts).
 * There are no request bodies: the audit log cannot be written, edited or deleted from outside.
 */

/** Same words as AuditLogResult in the frontend. */
export const AUDIT_RESULTS = ['Success', 'Blocked', 'Failed'] as const;
export type AuditResult = (typeof AUDIT_RESULTS)[number];

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
/** "" (an empty filter box) is the same as not sent. */
const emptyToUndefined = ({ value }: { value: unknown }) =>
  typeof value === 'string' && value.trim() === '' ? undefined : typeof value === 'string' ? value.trim() : value;
const toNumber = ({ value }: { value: unknown }) => (typeof value === 'string' && value !== '' ? Number(value) : value);

/** GET /api/audit-logs?search=&user=&event=&result=&entity=&entityId=&from=&to=&page=&limit= — all optional. */
export class ListAuditLogsQuery {
  /** Part of the user, event or details. */
  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(100)
  search?: string;

  /** Exact name, from `users` in the answer. */
  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(254)
  user?: string;

  /** Exact event, from `events` in the answer. */
  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(100)
  event?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsIn(AUDIT_RESULTS, { message: `result must be one of: ${AUDIT_RESULTS.join(', ')}.` })
  result?: AuditResult;

  /** The kind of record, e.g. "Product". With entityId: the history of one record. */
  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(60)
  entity?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(60)
  entityId?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @Matches(DATE_ONLY, { message: 'from must look like 2026-12-01.' })
  @IsISO8601({ strict: true }, { message: 'Enter a valid from date.' })
  from?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @Matches(DATE_ONLY, { message: 'to must look like 2026-12-31.' })
  @IsISO8601({ strict: true }, { message: 'Enter a valid to date.' })
  to?: string;

  @IsOptional()
  @Transform(toNumber)
  @IsInt({ message: 'page must be a whole number.' })
  @Min(1)
  @Max(100_000)
  page?: number;

  @IsOptional()
  @Transform(toNumber)
  @IsInt({ message: 'limit must be a whole number.' })
  @Min(1)
  @Max(500)
  limit?: number;
}