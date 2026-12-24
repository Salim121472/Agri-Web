import { Transform } from 'class-transformer';
import { IsIn, IsInt, IsISO8601, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min } from 'class-validator';

import { REPORT_TYPES, type ReportType } from '../report-definitions';

/*
 * Route params and query strings for /api/reports (Module 17).
 * Unknown fields are rejected (see main.ts).
 */

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
/** "" (an empty filter box) is the same as not sent. */
const emptyToUndefined = ({ value }: { value: unknown }) =>
  typeof value === 'string' && value.trim() === '' ? undefined : typeof value === 'string' ? value.trim() : value;

export const EXPORT_FORMATS = ['xlsx', 'pdf'] as const;
export type ExportFormat = (typeof EXPORT_FORMATS)[number];

/** /api/reports/:type */
export class ReportTypeParam {
  @IsIn(REPORT_TYPES, { message: `Report must be one of: ${REPORT_TYPES.join(', ')}.` })
  type: ReportType;
}

/** GET /api/reports/:type?from=&to=&category=&search=&productId=&customerId=&supplierId= — all optional. */
export class ReportQuery {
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

  /** Exact value of the report's category column (payment method, product category, area…). See `categories` in the answer. */
  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(120)
  category?: string;

  /** Part of the name, reference, category or status. */
  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(100)
  search?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsUUID('all', { message: 'Choose a valid product.' })
  productId?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsUUID('all', { message: 'Choose a valid customer.' })
  customerId?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsUUID('all', { message: 'Choose a valid supplier.' })
  supplierId?: string;
}

/** GET /api/reports/:type/export?format=xlsx|pdf&… — the same filters as the report. */
export class ExportReportQuery extends ReportQuery {
  @IsIn(EXPORT_FORMATS, { message: 'format must be xlsx or pdf.' })
  format: ExportFormat;
}

/** GET /api/reports/sales-trend?days= — default 14. */
export class SalesTrendQuery {
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' && value !== '' ? Number(value) : value))
  @IsInt({ message: 'days must be a whole number.' })
  @Min(1)
  @Max(366)
  days?: number;
}