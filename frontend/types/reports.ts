import type { ReportType } from "@/data/reports/reports";
import type { TrendPoint } from "@/types/charts";

/*
 * Module 17 API shapes (NestJS /api/reports).
 * They match backend/src/reports/report-definitions.ts and reports.service.ts.
 */

export type ReportRow = {
  id: string;
  /** YYYY-MM-DD, or "" when the row has no date. */
  date: string;
  reference: string;
  subject: string;
  category: string;
  amount: number;
  quantity?: number;
  cost?: number;
  expenses?: number;
  status?: string;
};

/** `type` tells the table how to show the value. */
export type ReportColumn = {
  key: keyof ReportRow;
  label: string;
  type: "date" | "text" | "number" | "money";
};

/**
 * How the date filter works for a report:
 * - "row": keeps rows whose date is inside the range
 * - "period": totals are calculated only from records inside the range
 * - "none": a snapshot of today (date filter not used)
 */
export type ReportDateMode = "row" | "period" | "none";

/** The filters on the report screen. Empty = not used. */
export type ReportFilters = {
  from?: string;
  to?: string;
  category?: string;
  search?: string;
};

/** GET /api/reports/:type */
export type ReportQuery = ReportFilters & { type: ReportType };

export type ReportResponse = {
  type: ReportType;
  title: string;
  description: string;
  dateFieldLabel: string;
  dateMode: ReportDateMode;
  categoryLabel: string;
  columns: ReportColumn[];
  from: string | null;
  to: string | null;
  /** Values for the category filter. */
  categories: string[];
  /** Rows before the category and search filters. */
  totalRows: number;
  /** Summary cards of the filtered rows. */
  summary: { label: string; value: string }[];
  rows: ReportRow[];
};

/** GET /api/reports/:type/export */
export type ReportExportRequest = ReportQuery & { format: "xlsx" | "pdf" };

/** GET /api/reports/sales-trend */
export type ReportTrendPoint = TrendPoint & { date: string };